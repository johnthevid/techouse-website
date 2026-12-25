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
    // The December 2026 phone design has no section bar; wider touch screens still show it.
    assert.equal(name.width, 0, route + ' has no section bar on a phone');
    await page.setViewportSize({ width: 660, height: 800 });
    await page.waitForTimeout(300);
    assert.ok((await sectionName(page)).width > 40, route + ' shows the section name at 660px');
  }

  const catalogue = await open(390, 844, '/divisions/solar/products/panels');
  const print = await catalogue.evaluate(() =>
    [
      '.catalogue-product-kicker',
      '.catalogue-tabs a',
      '.catalogue-pictured',
      '.catalogue-spec-boxes dt',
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

// Compact inquiry forms on phones: shorter page, fields still easy to tap and 16px (no iOS zoom).
test('phones: inquiry forms are compact and still easy to tap', async (t) => {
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
    await page.waitForSelector('#main form');
    await page.waitForTimeout(400);
    return page;
  };
  const measure = (page) =>
    page.evaluate(() => {
      const input = document.querySelector('#main form .field > input');
      const field = input.closest('.field');
      const style = getComputedStyle(input);
      return {
        input: input.getBoundingClientRect().height,
        field: field.getBoundingClientRect().height,
        font: parseFloat(style.fontSize),
        page: document.documentElement.scrollHeight,
        wide: document.documentElement.scrollWidth,
      };
    });

  for (const [route, tallest] of [
    ['/inquiry', 2150],
    ['/inquiry?division=solar', 2550],
    ['/partnership/apply', 1750],
  ]) {
    for (const width of [320, 390]) {
      const page = await open(width, 844, route);
      const m = await measure(page);
      assert.ok(m.input >= 44 && m.input <= 48, `${route} at ${width}: input is ${m.input}px tall`);
      assert.ok(m.field <= 74, `${route} at ${width}: a field takes ${m.field}px`);
      assert.equal(m.font, 16, route + ' keeps 16px text in fields');
      assert.equal(m.wide, width, route + ' does not scroll sideways');
      if (width === 390) assert.ok(m.page <= tallest, `${route}: page is ${m.page}px tall`);
    }
  }
  // The partner application's first step and its Continue button fit one phone screen.
  const apply = await open(390, 844, '/partnership/apply');
  const next = await apply.evaluate(
    () => document.querySelector('.partner-apply-actions .button:not([hidden])').getBoundingClientRect().bottom,
  );
  assert.ok(next <= 844, 'Continue is on the first screen, bottom at ' + next);

  // Desktop keeps its roomier fields.
  const desktop = await open(1280, 800, '/inquiry');
  assert.ok((await measure(desktop)).input >= 50);
});

// Phones: the inquiry form is three steps like the partner application (site/inquiry-steps.js).
test('phones: inquiry form is split into steps and desktop keeps one page', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route('**/*', async (r) => {
    const req = r.request();
    if (!req.url().startsWith(f.env.APP_ORIGIN)) return r.abort();
    const res = await worker.fetch(new Request(req.url(), { headers: await req.allHeaders() }), f.env);
    await r.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/inquiry?division=solar');
  await page.waitForSelector('.inquiry-steps');
  const step = () =>
    page.evaluate(() => document.querySelector('.inquiry-step-title').textContent);
  const visible = (selector) => page.locator(selector).isVisible();

  assert.equal(await step(), 'About you');
  assert.equal(await visible('#inquiry-name'), true);
  assert.equal(await visible('#inquiry-division'), false);
  assert.equal(await visible('#inquiry-form button[type="submit"]'), false);
  // A step does not let you past its own required fields.
  await page.locator('[data-inquiry-next]').click();
  assert.equal(await step(), 'About you');
  await page.fill('#inquiry-name', 'Juan Dela Cruz');
  await page.fill('#inquiry-email', 'juan@example.com');
  await page.locator('[data-inquiry-next]').click();
  assert.equal(await step(), 'Your project');
  assert.equal(await visible('#inquiry-name'), false);
  assert.equal(await visible('#inquiry-division'), true);
  assert.equal(await visible('.property-pin'), true, 'solar questions sit on the project step');
  await page.fill('#inquiry-location', 'Lipa, Batangas');
  await page.locator('[data-inquiry-next]').click();
  assert.equal(await step(), 'Project details');
  assert.equal(await visible('#inquiry-requirements'), true);
  assert.equal(await visible('#inquiry-form button[type="submit"]'), true);
  assert.equal(await visible('[data-inquiry-next]'), false);
  await page.locator('.inquiry-step-actions .partner-apply-back').click();
  assert.equal(await step(), 'Your project');
  assert.equal(await page.inputValue('#inquiry-location'), 'Lipa, Batangas');

  // Wider screens show the whole form on one page, with what was typed kept.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.inquiry-steps').count(), 0);
  for (const selector of ['#inquiry-name', '#inquiry-division', '#inquiry-requirements'])
    assert.equal(await visible(selector), true, selector + ' shows on desktop');
  assert.equal(await visible('#inquiry-form .form-actions button[type="submit"]'), true);
  assert.equal(await page.inputValue('#inquiry-name'), 'Juan Dela Cruz');
});

