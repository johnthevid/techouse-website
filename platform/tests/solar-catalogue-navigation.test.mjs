import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

test('Solar equipment navigation, official imagery and responsive catalogue', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const response = await worker.fetch(
      new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar');
  await page.waitForSelector('.solar-subnav-call', { state: 'attached' });
  assert.deepEqual(
    await page.evaluate(() => {
      const host = document.createElement('div');
      host.innerHTML = window.TechouseSolarExtras.confirmationMarkup(
        3300,
        'DEMO-REFERENCE-TEST',
        true,
      );
      return [...host.querySelectorAll('.modal-actions > *')].map((el) => ({
        siteVisit: el.hasAttribute('data-request-visit'),
        reference: el.dataset.inquiryId,
      }));
    }),
    [{ siteVisit: true, reference: 'DEMO-REFERENCE-TEST' }],
  );
  await page.waitForFunction(
    () => !document.querySelector('.division-subnav').classList.contains('solar-call-visible'),
  );
  assert.equal(await page.locator('#solar-technical').evaluate((el) => el.open), false);
  await page.locator('[data-scroll="solar-technical"]').click();
  await page.waitForFunction(() => document.querySelector('#solar-technical').open);
  await page.waitForFunction(
    () =>
      document.querySelector('#products').getBoundingClientRect().top >=
        document.querySelector('.division-subnav').getBoundingClientRect().bottom &&
      document.querySelector('#products').getBoundingClientRect().top < 300,
  );
  assert.equal(await page.locator('.solar-subnav-call').evaluate((el) => el.inert), false);
  assert.equal(await page.locator('.solar-subnav-call').getAttribute('href'), 'tel:+639855626888');
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.solar-subnav-call').inert);
  await page.locator('.discovery-progress [data-step="1"]').click();
  assert.equal(await page.locator('#solar-estimator input[name="offset"]:checked').count(), 0);
  await page.locator('.solar-usage-choices label:has(input[value="50"])').click();
  await page.locator('.solar-coverage-choices label:has(input[value="95"])').click();
  assert.equal(
    await page.locator('#solar-estimator input[name="offset"]:checked').inputValue(),
    '95',
  );
  await page.locator('.discovery-progress [data-step="0"]').click();
  await page.locator('#solar-discovery').scrollIntoViewIfNeeded();
  assert.match(await page.locator('.discovery-story-photo').getAttribute('alt'), /home interior/);
  await page.locator('.discovery-story-photo').evaluate((img) => img.decode());
  // Step 1 icons and the location button.
  assert.equal(await page.locator('#solar-discovery .solar-choice-icon').count(), 3);
  assert.equal(await page.locator('.solar-locate').isVisible(), true);
  await page.locator('[data-next]').click();
  await page.locator('[data-change="nightShare"]').click();
  await page.locator('.solar-usage-choices label:has(input[value="75"])').click();
  assert.equal(
    await page.locator('#solar-estimator input[name="nightShare"]:checked').inputValue(),
    '75',
  );
  for (const [category, count] of [
    ['panels', 3],
    ['inverters', 4],
    ['batteries', 3],
  ]) {
    await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar/products/' + category);
    await page.waitForSelector('.catalogue-refined');
    assert.equal(await page.locator('.catalogue-product').count(), count);
    if (category === 'panels')
      assert.equal(await page.locator('.catalogue-capacity').first().textContent(), '620 W');
    if (category === 'inverters')
      assert.deepEqual(await page.locator('.catalogue-product h2').allTextContents(), [
        'SWH Single Phase Hybrid G2',
        'SWH Single Phase Hybrid SR',
        'SWH Three Phase Hybrid Inverter (HV)',
        'SWH Three Phase Hybrid G2',
      ]);
    assert.deepEqual(await page.locator('.catalogue-tab-count').allTextContents(), ['3', '4', '3']);
    assert.equal(await page.locator('.catalogue-partnership').count(), 1);
    const row = await page
      .locator('.catalogue-product')
      .evaluateAll((cards) =>
        cards
          .slice(0, 3)
          .map((card) => ({
            top: card.getBoundingClientRect().top,
            height: card.getBoundingClientRect().height,
          })),
      );
    assert.ok(
      row.every((card) => Math.abs(card.top - row[0].top) < 2 && card.height < 470),
      'Three compact products must share the desktop row',
    );
    for (const image of await page.locator('.catalogue-product img').all()) {
      assert.match(await image.getAttribute('src'), /^assets\/(solar-models|skyworth-products)\/.*\.(png|jpg|webp)$/);
      await image.evaluate((el) => {
        el.loading = 'eager';
        return el.decode();
      });
    }
    for (const href of await page
      .locator('.catalogue-actions a[target="_blank"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
      const response = await f.request('/' + href);
      assert.equal(response.status, 200, 'Datasheet must exist: ' + href);
      assert.equal(response.response.headers.get('content-type'), 'application/pdf');
    }
    assert.equal(await page.locator('a.catalogue-image, .catalogue-image a').count(), 0);
    const catalogueUrl = page.url();
    await page.locator('.catalogue-image').first().click();
    assert.equal(page.url(), catalogueUrl);
    assert.equal(page.context().pages().length, 1);
    await page.screenshot({ path: '/tmp/refined-' + category + '.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    // Phones show one model at a time, chosen by its buttons, with every fact from its record.
    const chips = page.locator('.catalogue-models button');
    assert.equal(await chips.count(), count);
    for (let i = 0; i < count; i++) {
      await chips.nth(i).click();
      assert.equal(await chips.nth(i).getAttribute('aria-pressed'), 'true');
      const shown = page.locator('.catalogue-product:visible');
      assert.equal(await shown.count(), 1);
      assert.equal(
        await shown.locator('h2').innerText(),
        await page.locator('.catalogue-product h2').nth(i).textContent(),
      );
      const { specs, boxes } = await shown.evaluate((el) => ({
        specs: [...el.querySelectorAll('.model-specifications li')].map((li) => li.textContent),
        boxes: [...el.querySelectorAll('.catalogue-spec-boxes dd')].map((dd) => dd.textContent),
      }));
      assert.equal(boxes.length, specs.length);
      for (const value of boxes) assert.ok(specs.some((spec) => spec.includes(value)), value);
      await shown.locator('img').evaluate((img) => {
        img.loading = 'eager';
        return img.decode();
      });
      assert.equal(await shown.getByText('View datasheet').isVisible(), true);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.screenshot({ path: '/tmp/refined-mobile-' + category + '.png' });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar');
  // Phone: no section bar. Two boxes side by side open the guides full width below them, one at a
  // time.
  await page.waitForSelector('.solar-guide-boxes');
  assert.equal(await page.locator('.division-subnav').isVisible(), false);
  const boxes = page.locator('.solar-guide-boxes button');
  assert.deepEqual(await boxes.allInnerTexts(), ['Understand your options', 'See the equipment']);
  const [left, right] = [await boxes.nth(0).boundingBox(), await boxes.nth(1).boundingBox()];
  assert.ok(left.y === right.y && left.x + left.width < right.x, 'The boxes sit side by side');
  // The boxes follow the guides' own open and close events, which arrive just after the click.
  const expanded = (...states) =>
    page.waitForFunction(
      (wanted) =>
        [...document.querySelectorAll('.solar-guide-boxes button')]
          .map((button) => button.getAttribute('aria-expanded'))
          .join() === wanted,
      states.join(),
    );
  await boxes.nth(0).click();
  await expanded(true, false);
  assert.equal(await page.locator('#solar-options').isVisible(), true);
  await boxes.nth(1).click();
  await expanded(false, true);
  assert.equal(await page.locator('#solar-options').isVisible(), false);
  assert.equal(await page.locator('#solar-technical').evaluate((el) => el.open), true);
  const panel = await page.locator('#solar-technical').boundingBox();
  const pair = await page.locator('.solar-guide-boxes').boundingBox();
  assert.ok(Math.abs(panel.width - pair.width) < 1 && panel.y >= pair.y + pair.height);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // Phones: "Call us" lives in the bottom action bar, so the section bar does not repeat it.
  assert.equal(await page.locator('.solar-subnav-call').isVisible(), false);
  assert.equal(await page.locator('#header .page-header-call').isVisible(), true);
  assert.equal(
    await page.locator('#header .page-header-call').getAttribute('href'),
    'tel:+639855626888',
  );
  await page.screenshot({ path: '/tmp/refined-solar-mobile.png' });
  await page.locator('.solar-learning').evaluate((el) => {
    el.closest('details').open = true;
  });
  await page.locator('[data-forward]').click();
  await page.locator('[data-forward]').click();
  await page.locator('.panel-choice-guide summary').click();
  assert.equal(await page.locator('.panel-choice-guide').evaluate((el) => el.open), true);
  assert.equal(await page.locator('.panel-choice-content dt').count(), 3);
  await page.locator('.panel-choice-guide').screenshot({ path: '/tmp/panel-choice-mobile.png' });
  await page.locator('#solar-technical').evaluate((el) => {
    el.open = false;
  });
  await page.locator('[data-forward]').click();
  await page.waitForFunction(() => document.querySelector('#solar-technical').open);
  assert.match(await page.locator('[data-forward]').textContent(), /View equipment/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  // Category switches share a track and must not rebuild or vertically move the page.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar/products/panels');
  await page.waitForSelector('.catalogue-tabs');
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => scrollTo(0, 120));
  const categoryHeights = {};
  for (const category of ['inverters', 'batteries', 'panels']) {
    const before = await page.evaluate(() => ({
      y: scrollY,
      top: document.querySelector('.catalogue-tabs').getBoundingClientRect().top,
    }));
    await page.locator('.catalogue-tabs a[href$="/' + category + '"]').click();
    const samples = await page.evaluate(async () => {
      const results = [];
      for (let i = 0; i < 8; i++) {
        await new Promise(requestAnimationFrame);
        results.push({
          y: scrollY,
          top: document.querySelector('.catalogue-tabs').getBoundingClientRect().top,
          gaps: [...document.querySelectorAll('.catalogue-slide-track')].map((track) => {
            const [a, b] = track.children;
            return b.getBoundingClientRect().left - a.getBoundingClientRect().right;
          }),
        });
      }
      return results;
    });
    assert.ok(
      samples.some((sample) => sample.gaps.length === 2),
      'Both sections must use connected tracks',
    );
    for (const sample of samples) {
      assert.equal(sample.y, before.y);
      assert.equal(sample.top, before.top);
      assert.ok(
        sample.gaps.every((gap) => Math.abs(gap) < 1),
        'Category edges must stay joined',
      );
    }
    await page.waitForFunction(() => !document.querySelector('.catalogue-slide-track'));
    categoryHeights[category] = await page
      .locator('.catalogue-products')
      .evaluate((element) => element.getBoundingClientRect().height);
  }
  assert.ok(
    categoryHeights.inverters > categoryHeights.panels + 200,
    'Shorter categories must release unused space below the grid',
  );
  assert.ok(categoryHeights.inverters > categoryHeights.batteries + 200);
  await page.locator('.catalogue-tabs a[href$="/inverters"]').click();
  await page.locator('.catalogue-tabs a[href$="/batteries"]').click();
  await page.waitForFunction(() => !document.querySelector('.catalogue-slide-track'));
  assert.equal(await page.locator('.catalogue-product').count(), 3);
  assert.equal(await page.locator('#catalogue-title').count(), 1);
  assert.equal(await page.evaluate(() => scrollY), 120);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.evaluate(() => scrollTo(0, 100));
  // Pressed in the page, so the driver does not scroll the tab out from under the header first.
  await page.locator('.catalogue-tabs a[href$="/panels"]').evaluate((tab) => tab.click());
  assert.equal(await page.evaluate(() => scrollY), 100);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.equal(await page.locator('.catalogue-slide-track').count(), 0);
  assert.deepEqual(errors, []);
});
