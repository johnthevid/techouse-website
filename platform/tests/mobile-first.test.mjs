import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// December 2026 mobile-first pass: a bottom action bar (main button, Menu), Call at the top right on every phone
// page, a short division banner, and no bot-trap field showing on the inquiry form.
test('phones: bottom action bar, short division banner and hidden bot trap', async (t) => {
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
    await page.waitForSelector('#main :is(h1, h2)');
    await page.waitForTimeout(400);
    return page;
  };

  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    const page = await open(width, height, '/divisions/construction');
    const state = await page.evaluate(() => {
      const bar = document.querySelector('.page-action-bar').getBoundingClientRect();
      const main = document.querySelector('.page-action-main');
      const label = main.querySelector('span');
      const call = document.querySelector('#header .page-header-call');
      const callBox = call.getBoundingClientRect();
      return {
        barBottom: Math.round(bar.bottom),
        barLeft: bar.left,
        barWidth: bar.width,
        callHref: call.getAttribute('href'),
        callHeight: call.getBoundingClientRect().height,
        mainHref: main.getAttribute('href'),
        mainHeight: main.getBoundingClientRect().height,
        labelFits: label.scrollWidth <= label.clientWidth,
        headerButtons: [...document.querySelectorAll('#header .nav-actions > :is(a, button)')]
          .filter((el) => el.getClientRects().length)
          .map((el) => el.className),
        callRight: innerWidth - callBox.right,
        callTop: callBox.top,
        barItems: [...document.querySelector('.page-action-bar').children].map((el) => el.className),
        cover: document.querySelector('.division-cover').getBoundingClientRect().height,
        sideways: document.documentElement.scrollWidth > innerWidth,
      };
    });
    assert.equal(state.barBottom, height, `bar sits on the bottom edge at ${width}px`);
    assert.equal(state.barLeft, 0);
    assert.equal(state.barWidth, width);
    assert.equal(state.callHref, 'tel:+639855626888');
    assert.match(state.mainHref, /^\/inquiry\?division=construction/);
    assert.ok(state.callHeight >= 44 && state.mainHeight >= 44, 'bar buttons are thumb-sized');
    assert.equal(state.labelFits, true, `bar button wording fits at ${width}px`);
    assert.deepEqual(state.headerButtons, ['page-header-call'], 'the header shows only Call');
    assert.ok(state.callRight >= 0 && state.callRight <= 24 && state.callTop < 40, 'Call is top right');
    assert.deepEqual(state.barItems, ['page-action-main', 'page-action-menu'], 'two actions in the bar');
    assert.ok(state.cover <= 0.75 * height + 140, `banner leaves room for content (${state.cover}px)`);
    assert.equal(state.sideways, false);
  }

  // Menu in the bar opens the site menu as a sheet from the bottom, wherever the page is scrolled.
  const menuPage = await open(390, 844, '/divisions/construction');
  await menuPage.evaluate(() => scrollTo(0, 1500));
  await menuPage.locator('.page-action-menu').click();
  const sheet = menuPage.locator('.page-menu-sheet');
  assert.equal(await sheet.isVisible(), true);
  assert.deepEqual(
    await sheet.locator('a').evaluateAll((links) =>
      links.map((a) => a.textContent.replaceAll('\u00ad', '').trim()),
    ),
    [
      'Solar energyLower your electricity bills.',
      'Savings calculator',
      'Solar projects',
      'Panels, inverters and batteries',
      'ConstructionYou are here',
      'Prefabrication',
      'Elevator engineering',
      'Home',
      'About Techouse',
      'News',
      'Be a partner',
      'Let’s start building',
      'Call',
    ],
  );
  // Divisions show at once as photos; one that is not open yet says so and is not a link.
  assert.equal(await sheet.getByRole('link', { name: 'Solar energy' }).isVisible(), true);
  assert.equal(await sheet.getByRole('link', { name: 'About Techouse' }).isVisible(), true);
  assert.match(await sheet.locator('div.pm-tile.is-closed').innerText(), /Real estate development\s+Coming soon/);
  // The whole menu fits this screen without scrolling.
  assert.equal(await sheet.evaluate((el) => el.scrollHeight <= el.clientHeight), true);
  assert.equal(
    await sheet.locator('[aria-current="page"]').getAttribute('href'),
    '/divisions/construction',
  );
  assert.ok(
    await sheet.locator('a').evaluateAll((links) =>
      links.every((a) => a.getBoundingClientRect().height >= 44),
    ),
  );
  await menuPage.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  // App behaviour: a tap outside the sheet and the Back button both close it, staying on the page.
  await menuPage.locator('.page-action-menu').click();
  await sheet.waitFor();
  await menuPage.mouse.click(195, 60);
  await sheet.waitFor({ state: 'hidden' });
  await menuPage.locator('.page-action-menu').click();
  await sheet.waitFor();
  await menuPage.goBack();
  await sheet.waitFor({ state: 'hidden' });
  assert.match(menuPage.url(), /\/divisions\/construction$/);
  assert.equal(await menuPage.locator('[data-division-page="construction"]').count(), 1);
  // Content sits in cards on the toned page, each with its own surface and shadow.
  for (const card of ['.build-types > .pd-box', '.build-method:not([hidden])', '.construction-process ol', '.pd-folds'])
    assert.ok(
      await menuPage.locator(card).first().evaluate((el) => {
        const style = getComputedStyle(el);
        return (
          style.boxShadow !== 'none' &&
          style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
          style.backgroundColor !== getComputedStyle(document.body).backgroundColor
        );
      }),
      card,
    );
  // Two ways we build: one card at a time, swapped by its tab.
  const method = menuPage.locator('.build-method');
  assert.deepEqual(await method.evaluateAll((cards) => cards.map((c) => c.getClientRects().length > 0)), [true, false]);
  await menuPage.getByRole('button', { name: 'On your site' }).click();
  assert.deepEqual(await method.evaluateAll((cards) => cards.map((c) => c.getClientRects().length > 0)), [false, true]);
  assert.equal(await menuPage.getByRole('button', { name: 'On your site' }).getAttribute('aria-pressed'), 'true');
  await menuPage.locator('.page-action-menu').click();
  await sheet.getByRole('link', { name: 'About Techouse' }).click();
  await menuPage.waitForSelector('.about-chapter');
  await sheet.waitFor({ state: 'hidden' });
  // One Back from the next page returns to the page the menu was opened on.
  await menuPage.goBack();
  await menuPage.waitForSelector('[data-division-page="construction"]');
  await menuPage.goForward();
  await menuPage.waitForSelector('.about-chapter');
  // Solar's own links open its page at the right place, also when it is already open.
  for (const [name, target] of [
    ['Savings calculator', '#solar-start'],
    ['Solar projects', '#projects'],
    ['Solar projects', '#projects'],
    ['Savings calculator', '#solar-start'],
  ]) {
    await menuPage.locator('.page-action-menu').click();
    await sheet.getByRole('link', { name }).click();
    await sheet.waitFor({ state: 'hidden' });
    await menuPage.waitForFunction((selector) => {
      const section = document.querySelector(selector);
      return section && Math.abs(section.getBoundingClientRect().top) < 160;
    }, target);
    await menuPage.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
  assert.equal(await menuPage.evaluate(() => location.pathname), '/divisions/solar');
  await menuPage.locator('.page-action-menu').click();
  await sheet.getByRole('link', { name: 'About Techouse' }).click();
  await menuPage.waitForSelector('.about-chapter');
  assert.equal(await menuPage.locator('.page-action-main').getAttribute('href'), '/inquiry');

  // All divisions: the division list comes before the partner note.
  const directory = await open(390, 844, '/divisions');
  assert.ok(
    await directory.evaluate(
      () =>
        document.querySelector('.division-directory').getBoundingClientRect().top <
        document.querySelector('.partner-strip-directory').getBoundingClientRect().top,
    ),
  );

  // Prefab module: the 3D model leads, its storey buttons follow, then its sizes in boxes.
  const prefab = await open(390, 844, '/divisions/prefabrication');
  await prefab.waitForSelector('[data-module-3d] canvas');
  assert.ok((await prefab.locator('.m3d-stage').boundingBox()).height >= 250);
  assert.equal(await prefab.locator('details.prefab-module-specs').isVisible(), false);
  assert.equal(await prefab.locator('.module-boxes > div').count(), 4);
  assert.equal(await prefab.locator('.module-boxes dt').first().isVisible(), true);
  assert.match(await prefab.locator('.module-boxes').textContent(), /7\.2 × 3\.6 m.*3 storeys.*15 cm, 12 cm.*3,000–5,000/);
  const prefabWide = await open(1366, 800, '/divisions/prefabrication');
  await prefabWide.waitForSelector('[data-module-3d] canvas');
  assert.equal(await prefabWide.locator('details.prefab-module-specs').evaluate((d) => d.open), true);
  assert.equal(await prefabWide.locator('.prefab-module-specs dt').first().isVisible(), true);
  assert.equal(await prefabWide.locator('.module-boxes').isVisible(), false);

  // Touch screens: no accidental text highlight or double-tap zoom; fields stay editable.
  assert.deepEqual(
    await prefab.evaluate(() => ({
      body: getComputedStyle(document.body).userSelect,
      touch: getComputedStyle(document.documentElement).touchAction,
    })),
    { body: 'none', touch: 'manipulation' },
  );
  assert.equal(await prefabWide.evaluate(() => getComputedStyle(document.body).userSelect), 'auto');

  // The inquiry form is the action itself: no bar, and the bot trap never shows.
  const inquiry = await open(390, 844, '/inquiry');
  assert.equal(await inquiry.locator('.page-action-bar').isVisible(), false);
  assert.equal(
    await inquiry.locator('#inquiry-name').evaluate((el) => getComputedStyle(el).userSelect),
    'text',
  );
  assert.equal(
    await inquiry.locator('.form-trap').evaluate((el) => el.getBoundingClientRect().right <= 0),
    true,
  );

  // The homepage keeps its own bar.
  const home = await open(390, 844, '/');
  assert.equal(await home.locator('.page-action-bar').isVisible(), false);

  // Larger screens: no bar, header buttons stay.
  const desktop = await open(1366, 800, '/divisions/construction');
  assert.equal(await desktop.locator('.page-action-bar').isVisible(), false);
  assert.equal(await desktop.locator('#header .nav-actions > a.button').isVisible(), true);
});
