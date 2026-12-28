import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// December 2026 mobile audit: phone layouts must be built for the phone, not squeezed from desktop.
test('phones: no sideways scroll, selectors clear of the bar, and no zoom-on-tap fields', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const open = async (width, height, route) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    t.after(() => context.close());
    const page = await context.newPage();
    await page.route('**/*', async (r) => {
      const req = r.request();
      if (!req.url().startsWith(f.env.APP_ORIGIN)) return r.abort();
      const res = await worker.fetch(
        new Request(req.url(), { headers: await req.allHeaders() }),
        f.env,
      );
      await r.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: Buffer.from(await res.arrayBuffer()),
      });
    });
    await page.goto(f.env.APP_ORIGIN + route);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    return page;
  };

  // The narrowest common phone: no page is wider than the screen (the Elevators call to action was).
  for (const route of [
    '/#/divisions/elevators',
    '/#/divisions/construction',
    '/#/divisions/solar/products/panels',
    '/#/inquiry?division=solar',
  ]) {
    const page = await open(320, 568, route);
    await page.waitForSelector('#main h1');
    await page.evaluate(() => scrollTo(0, 900));
    await page.waitForTimeout(300);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      320,
      `${route} fits 320px`,
    );
  }

  // Homepage: the division selectors sit above the fixed bar, with names inside their buttons.
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
  ]) {
    const page = await open(width, height, '/');
    await page.waitForSelector('.mh-pick button');
    await page.waitForTimeout(400);
    const layout = await page.evaluate(() => {
      const bar = document.querySelector('.mh-bar').getBoundingClientRect().top;
      const buttons = [...document.querySelectorAll('.mh-pick button')];
      const inside = buttons.every((button) => {
        const range = document.createRange();
        range.selectNodeContents(button.querySelector('.mh-pick-name'));
        const b = button.getBoundingClientRect();
        return [...range.getClientRects()].every(
          (l) => l.left >= b.left - 1 && l.right <= b.right + 1 && l.bottom <= bar + 1,
        );
      });
      const chapter = document.querySelector('.mh-chapter.is-on').getBoundingClientRect();
      const headline = document.querySelector('.landing-intro h1').getBoundingClientRect();
      return { inside, clear: chapter.top > headline.bottom };
    });
    assert.deepEqual(layout, { inside: true, clear: true }, `homepage at ${width}×${height}`);
  }

  // Touch screens: typed or picked text is at least 16px, so iOS Safari never zooms on tap.
  const solar = await open(390, 844, '/#/divisions/solar');
  await solar.waitForSelector('select[data-address-area]', { state: 'attached' });
  const small = await solar.evaluate(() =>
    [...document.querySelectorAll('input:not([type=checkbox],[type=radio],[type=file]), select, textarea')]
      .filter((e) => e.getBoundingClientRect().width > 0)
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => e.outerHTML.slice(0, 80)),
  );
  assert.deepEqual(small, []);
});
