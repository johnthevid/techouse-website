import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

async function open(browser, f, width, height = 800) {
  const phone = width <= 600;
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    hasTouch: phone,
    isMobile: phone,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (!req.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(
      new Request(req.url(), { headers: await req.allHeaders() }),
      f.env,
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/divisions/solar');
  await page.waitForSelector('#solar-start.has-solar-app');
  return { page, errors };
}

// Dex chose "option A" (19 Dec 2026): on phones the calculator is full screen, one question per screen.
test('Phone savings calculator runs full screen, one question at a time, into the inquiry', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  for (const width of [320, 390]) {
    const { page, errors } = await open(browser, f, width);
    const app = page.locator('dialog.solar-app');
    // The page shows a short launch card instead of the inline planner.
    assert.equal(await page.locator('.solar-planning-pages').isVisible(), false);
    assert.equal(await page.locator('[data-app-open]').innerText(), 'Start');
    // The cover's button opens the calculator straight away.
    await page.locator('.cover-copy [data-scroll="solar-start"]').click();
    await app.waitFor();
    assert.equal(await app.getAttribute('data-step'), '1');
    assert.equal(await page.locator('[data-app-step]').innerText(), '1 of 4');
    const box = await app.boundingBox();
    assert.ok(box.width === width && box.height === 800, 'fills the screen');
    // Tapping an answer moves on; no Next button on answer screens.
    assert.equal(await page.locator('[data-app-next]').isVisible(), false);
    await page.locator('[data-choice="sector"][value="Residential"]').click();
    await page.waitForFunction(() => document.querySelector('.solar-app').dataset.step === '2');
    // The bill must be entered before going on.
    await page.locator('[data-app-next]').click();
    assert.match(await page.locator('.solar-app-error').innerText(), /Enter your monthly/);
    await page.locator('[name="solar-app-bill"]').fill('120');
    await page.locator('[data-app-next]').click();
    assert.match(await page.locator('.solar-app-error').innerText(), /from ₱500/);
    await page.locator('[data-quick="8000"]').click();
    assert.equal(await page.locator('[name="solar-app-bill"]').inputValue(), '8,000');
    await page.locator('[data-app-next]').click();
    // Homes see "Most homes" on day and night use.
    assert.equal(
      await page.locator('[data-choice="nightShare"][value="50"] em').innerText(),
      'Most homes',
    );
    await page.locator('[data-choice="nightShare"][value="50"]').click();
    await page.locator('[data-choice="offset"][value="80"]').click();
    await page.waitForFunction(() => document.querySelector('.solar-app').dataset.step === '5');
    // The estimate: monthly savings first, the recommended setup chosen, three setups to compare.
    assert.equal(
      await page.locator('#solar-app-title').getAttribute('aria-label'),
      '₱5,357 a month',
    );
    assert.equal(await page.locator('[data-scenario]').count(), 3);
    assert.equal(
      await page.locator('[data-scenario][aria-checked="true"]').getAttribute('data-scenario'),
      'partial',
    );
    await page.locator('[data-scenario="full"]').click();
    assert.equal(
      await page.locator('#solar-app-title').getAttribute('aria-label'),
      '₱6,428 a month',
    );
    await page.locator('[data-scenario="partial"]').click();
    for (const selector of ['[data-app-talk]', '.solar-app-call', '[data-app-close]', '[data-app-edit]']) {
      const b = await page.locator(selector).boundingBox();
      assert.ok(b.height >= 44 && b.x + b.width <= width + 0.5, `${selector} fits and is tappable`);
    }
    assert.equal(
      await page.locator('.solar-app-body').evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    // The phone's Back button goes back one question and keeps the calculator open.
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('.solar-app').dataset.step === '4');
    assert.equal(await app.evaluate((d) => d.open), true);
    assert.equal(
      await page.locator('[data-choice="offset"][value="80"]').getAttribute('aria-checked'),
      'true',
    );
    await page.locator('[data-choice="offset"][value="80"]').click();
    // Closing keeps the answers; the launch card offers the last estimate.
    await page.locator('[data-app-close]').click();
    assert.equal(await app.evaluate((d) => d.open), false);
    assert.match(await page.locator('.solar-app-launch-saved').innerText(), /₱5,357/);
    await page.locator('[data-app-open]').click();
    assert.equal(await app.getAttribute('data-step'), '5');
    // "Talk to us" carries the estimate into the inquiry, opened at its top.
    await page.locator('[data-app-talk]').click();
    await page.waitForURL('**/inquiry?division=solar&estimate=1');
    await page.waitForSelector('.solar-prefill-note');
    assert.equal(await page.locator('#inquiry-form').getAttribute('data-solar-savings'), '5357');
    const requirements = await page.locator('#inquiry-form [name="requirements"]').inputValue();
    assert.match(requirements, /Monthly bill: ₱8,000/);
    assert.match(requirements, /Setup: Day \+ 50% of night/);
    assert.equal(await app.evaluate((d) => d.open), false);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('Desktop keeps the inline solar planner', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const { page, errors } = await open(browser, f, 1440);
  assert.equal(await page.locator('.solar-app-launch').isVisible(), false);
  assert.equal(await page.locator('.solar-planning-pages').isVisible(), true);
  // The cover's button still scrolls to the planner rather than opening a full-screen calculator.
  await page.locator('.cover-copy [data-scroll="solar-start"]').click();
  assert.equal(await page.locator('dialog.solar-app[open]').count(), 0);
  await page.locator('[data-next]').click();
  await page.locator('#solar-estimator input[name="bill"]').fill('8000');
  await page.locator('.solar-usage-choices label:has(input[value="50"])').click();
  await page.locator('.solar-coverage-choices label:has(input[value="80"])').click();
  await page.waitForSelector('#estimate-result .animated-price');
  // The rate summary keeps its spaces ("Using ₱16/kWh").
  const gap = await page
    .locator('.solar-fine-tune summary b')
    .evaluate((b) => parseFloat(getComputedStyle(b).marginLeft));
  assert.ok(gap > 0);
  const cards = await page
    .locator('.solar-scenario')
    .evaluateAll((list) => list.map((c) => c.getBoundingClientRect().toJSON()));
  assert.equal(cards.length, 3);
  assert.ok(Math.abs(cards[0].top - cards[1].top) < 40 && cards[1].left > cards[0].right);
  assert.deepEqual(errors, []);
  await page.close();
});
