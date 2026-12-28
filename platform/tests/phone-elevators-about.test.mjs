// Phones: the Elevators page's photo boxes, swipe cards and rows, and the About page's colour blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';

const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

async function open(t, f, width = 390) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const r = route.request();
    if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(
      new Request(r.url(), { method: r.method(), headers: await r.allHeaders() }),
      f.env,
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  return { page, errors };
}

test('elevators on a phone: a photo box opens its questions and hands over to the inquiry', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/divisions/elevators');
  await page.waitForSelector('.ev-service');
  assert.equal(await page.locator('.ev-service-photo:visible').count(), 4);
  assert.match(await page.locator('.ev-service').nth(1).innerText(), /^Repair and maintenance/);

  // Every type is a card in a row that scrolls sideways, with the next one peeking in.
  const swipe = page.locator('.ev-swipe');
  const total = await swipe.locator('> li').count();
  assert.equal(total, 7);
  assert.match(await page.locator('.ev-swipe-note').innerText(), new RegExp(`Swipe to see all ${total}`));
  const next = await swipe.locator('> li').nth(1).boundingBox();
  assert.ok(next.x < 370 && next.x + next.width > 390, 'the next card peeks in');
  await swipe.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.ev-swipe').scrollLeft > 0);
  assert.equal(await page.locator('.ev-tabs').isVisible(), false);

  // Service rows open one at a time, and their action opens the planner on that service.
  const rows = page.locator('.ev-phone .pd-folds > details');
  assert.equal(await rows.count(), 4);
  await rows.nth(0).locator('summary').click();
  await rows.nth(3).locator('summary').click();
  assert.equal(await page.locator('.ev-phone .pd-folds > details[open]').count(), 1);
  await rows.nth(3).locator('[data-start-service="parts"]').click();
  assert.equal(await page.locator('[data-ev-form="parts"]').isVisible(), true);
  await page.locator('[data-step-panel="2"] [data-go-step="1"]').click();

  await page.locator('.ev-service[data-service="install"]').click();
  const form = page.locator('[data-ev-form="install"]');
  assert.equal(await form.isVisible(), true);
  await form.locator('label[data-value="residential"]').click();
  await page.locator('[data-send]').click();
  await page.waitForSelector('#inquiry-form .inquiry-elevator:not([hidden]) dl', { state: 'attached' });
  assert.match(
    await page.locator('.inquiry-elevator').textContent(),
    /New installation.*Residential/s,
  );
  assert.deepEqual(errors, []);
});

test('about on a phone: colour blocks, rows and tabs, and staff wording still shows', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/about');
  await page.waitForSelector('.about-chapter');
  assert.equal(await page.locator('.about-drawing:visible').count(), 4);
  for (const gone of ['.breadcrumb', '.cta-band', '.about-chapter-photo', '.partner-promo'])
    assert.equal(await page.locator(`#main ${gone}:visible`).count(), 0, gone);
  await page.locator('.about-beliefs summary').nth(2).click();
  assert.match(await page.locator('.about-beliefs details[open]').innerText(), /realistic sun hours/);
  await page.locator('[data-about-tab="2"]').click();
  assert.equal(await page.locator('#about-people-panel-2 iframe').isVisible(), true);
  assert.equal(await page.locator('#about-people-panel-0').isVisible(), false);
  assert.match(await page.locator('.about-partner').innerText(), /You earn 3% within 7 days/);
  assert.equal(await page.locator('.about-short').isVisible(), true);

  // An introduction written in the back office takes the place of the short default line.
  await f.login();
  const { value } = await f.request('/api/admin/content');
  const content = structuredClone(value.content);
  content.text = { ...content.text, '.page-hero p': 'Our own words.' };
  const saved = await f.request('/api/admin/content', 'PUT', { content, version: value.version });
  assert.equal(saved.status, 200);
  await page.reload();
  await page.waitForSelector('.about-chapter');
  assert.equal(await page.locator('.about-introduction > p').innerText(), 'Our own words.');
  assert.equal(await page.locator('.about-introduction > p').isVisible(), true);
  assert.equal(await page.locator('.about-short').isVisible(), false);
  assert.deepEqual(errors, []);
});
