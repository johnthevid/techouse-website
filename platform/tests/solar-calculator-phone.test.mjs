import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// Phones get a one-column calculator (solar-calculator-phone.css); desktop keeps its layout.
test('Solar calculator reads as one column on phones and keeps the desktop layout', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  for (const width of [390, 1440]) {
    const phone = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: 800 },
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
    await page.waitForSelector('.solar-planning-pages');
    // Step 1: property types are full-width rows on phones, three tiles on desktop.
    const tiles = await page
      .locator('#solar-discovery .solar-choices label')
      .evaluateAll((labels) => labels.map((l) => Math.round(l.getBoundingClientRect().left)));
    assert.equal(new Set(tiles).size, phone ? 1 : 3);
    await page.locator('[data-next]').click();
    await page.locator('#solar-estimator input[name="bill"]').fill('8000');
    await page.locator('.solar-usage-choices label:has(input[value="50"])').click();
    await page.locator('.solar-coverage-choices label:has(input[value="80"])').click();
    await page.waitForSelector('#estimate-result .animated-price');
    // The rate summary keeps its spaces ("Using ₱16/kWh"), on every screen.
    const gap = await page
      .locator('.solar-fine-tune summary b')
      .evaluate((b) => parseFloat(getComputedStyle(b).marginLeft));
    assert.ok(gap > 0);
    const cards = await page
      .locator('.solar-scenario')
      .evaluateAll((list) => list.map((c) => c.getBoundingClientRect().toJSON()));
    assert.equal(cards.length, 3);
    if (phone) {
      // Setups stack: same left edge, each below the last, none off screen, no swipe hint.
      assert.ok(cards.every((c) => Math.abs(c.left - cards[0].left) < 1 && c.right <= width));
      assert.ok(cards[1].top > cards[0].bottom && cards[2].top > cards[1].bottom);
      assert.equal(await page.locator('.solar-swipe-hint').isVisible(), false);
      // Answered questions and controls stay tappable.
      for (const selector of [
        '.solar-answer button',
        '#solar-estimate-inquiry',
        '.solar-fine-tune summary',
        '.estimate-notes summary span',
      ]) {
        const box = await page.locator(selector).first().boundingBox();
        assert.ok(box.height >= 44, `${selector} is ${box.height}px tall`);
      }
      // The first estimate is on screen without hunting for it.
      const top = await page
        .locator('#estimate-result')
        .evaluate((el) => el.getBoundingClientRect().top);
      assert.ok(top >= 0 && top < 800 * 0.6);
    } else {
      assert.ok(Math.abs(cards[0].top - cards[1].top) < 40 && cards[1].left > cards[0].right);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
});
