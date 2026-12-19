import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// December 2026 phone polish (site/phone-polish.css): the section bar names a section that is on
// the page, catalogue small print is readable, and Back to top stays off the form's Send button.
test('phones: section name, readable catalogue print and no Back to top over forms', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const open = async (width, height, route) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 900,
      hasTouch: width < 900,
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
    await page.waitForSelector('#main *');
    await page.waitForTimeout(400);
    return page;
  };
  const sectionName = (page) =>
    page.evaluate(() => {
      const label = document.querySelector('.division-subnav-toggle [data-subnav-current]');
      return { text: label.textContent, width: label.getBoundingClientRect().width };
    });

  // With no published projects the Projects section is hidden, and closed prefab tabs are inert:
  // neither may be named as the section in view.
  for (const [route, first] of [
    ['/divisions/elevators', 'Get started'],
    ['/divisions/construction', 'Your project'],
    ['/divisions/prefabrication', '3D module'],
  ]) {
    const page = await open(320, 568, route);
    await page.evaluate(() => {
      document.querySelector('.division-wrap .division-section').scrollIntoView();
      scrollBy(0, 4);
    });
    await page.waitForTimeout(300);
    const name = await sectionName(page);
    assert.equal(name.text, first, route + ' names its first section');
    assert.ok(name.width > 40, route + ' shows the section name on a 320px phone');
  }

  const catalogue = await open(390, 844, '/divisions/solar/products/panels');
  const print = await catalogue.evaluate(() =>
    [
      '.catalogue-product-kicker',
      '.catalogue-tabs a',
      '.catalogue-image-reference',
      '.catalogue-footnote p',
    ].map((selector) => [
      selector,
      parseFloat(getComputedStyle(document.querySelector(selector)).fontSize),
    ]),
  );
  for (const [selector, size] of print) assert.ok(size >= 12, selector + ' is ' + size + 'px');
  assert.equal(
    await catalogue.evaluate(() => document.documentElement.scrollWidth),
    390,
    'catalogue does not scroll sideways',
  );

  for (const route of ['/inquiry', '/partnership/apply']) {
    const page = await open(390, 844, route);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    assert.equal(
      await page.evaluate(() => {
        const button = document.querySelector('.back-to-top');
        return !!button && getComputedStyle(button).display !== 'none' && !button.hidden;
      }),
      false,
      route + ' has no floating Back to top on a phone',
    );
  }

  // Desktop keeps its layout: the labelled Back to top still appears on the inquiry page.
  const desktop = await open(1280, 800, '/inquiry');
  await desktop.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await desktop.waitForTimeout(500);
  assert.equal(
    await desktop.evaluate(() => getComputedStyle(document.querySelector('.back-to-top')).display),
    'flex',
  );
});
