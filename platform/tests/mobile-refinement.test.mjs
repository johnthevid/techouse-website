import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture, solarAppEstimate } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

test('Compact touch homepage keeps one focused story and landscape calculator retains working results', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  for (const [width, height] of [
    [375, 667],
    [768, 1024],
    [812, 375],
    [1024, 768],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    t.after(() => page.close());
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
    await page.goto(f.env.APP_ORIGIN + '/');
    if (width === 768) {
      await page.setViewportSize({ width, height: 500 });
      await page.waitForSelector('[data-mobile-home]');
      assert.equal(await page.locator('.compact-banner-scene').isVisible(), false);
      await page.setViewportSize({ width, height });
      await page.waitForSelector('[data-tablet-home]');
      assert.equal(await page.locator('[data-mobile-home]').count(), 0);
    }
    // Phones and short touch viewports: one chapter over a swipeable photo strip, then one joined bar: five
    // division tabs with Call us and the division's button right under them, and a menu
    const phone = width < 600 || height < 600;
    if (phone) {
      await page.waitForSelector('[data-mobile-home]');
      const picks = page.locator('.mh-pick button');
      assert.equal(await picks.count(), 5);
      assert.deepEqual(await page.locator('.mh-pick-name').allInnerTexts(), [
        'Solar', 'Build', 'Prefab', 'Real estate', 'Elevators',
      ]);
      assert.equal(await picks.nth(1).getAttribute('aria-label'), 'Construction');
      if (width === 375) {
        for (const narrow of [320, 390, width]) {
          await page.setViewportSize({ width: narrow, height });
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const fits = await picks.evaluateAll((buttons) =>
            buttons.every((button) => {
              const label = button.querySelector('.mh-pick-name');
              const range = document.createRange();
              range.selectNodeContents(label);
              const bounds = button.getBoundingClientRect();
              return [...range.getClientRects()].every(
                (line) =>
                  line.left >= bounds.left - 1 &&
                  line.right <= bounds.right + 1 &&
                  line.bottom <= bounds.bottom + 1,
              );
            }),
          );
          assert.equal(fits, true, `Selector labels fit at ${narrow}px`);
        }
      }
      const tops = await picks.evaluateAll(
        (els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size,
      );
      assert.equal(tops, 1);
      if (width < 600) {
        // The tabs share the width equally and the two buttons touch them, edge to edge.
        const joined = await page.evaluate(() => {
          const box = (el) => el.getBoundingClientRect();
          const tabs = [...document.querySelectorAll('.mh-pick button')].map(box);
          const bar = box(document.querySelector('.mh-bar'));
          const [call, main] = [...document.querySelectorAll('.mh-bar a')].map(box);
          return {
            equal: tabs.every((tab) => Math.abs(tab.width - innerWidth / 5) < 1),
            touching: tabs.every((tab) => Math.abs(tab.bottom - bar.top) < 1),
            atBottom: Math.abs(bar.bottom - innerHeight) < 1,
            split: Math.abs(call.width / innerWidth - 0.4) < 0.01 && Math.abs(main.right - innerWidth) < 1,
          };
        });
        assert.deepEqual(joined, { equal: true, touching: true, atBottom: true, split: true });
      }
      assert.equal(await page.locator('#header .header-call').isVisible(), false);
      assert.deepEqual(
        await page
          .locator('.mh-bar a')
          .evaluateAll((els) => els.map((el) => [el.textContent.trim(), el.getAttribute('href')])),
        [
          ['Call us', 'tel:+639855626888'],
          ['Let’s start saving', '/divisions/solar'],
        ],
      );
      // One main button: the banner itself carries none, and the bar's follows the division.
      assert.equal(await page.locator('.mh-chapter .mh-cta, .mh-chapter a').count(), 0);
      await picks.nth(1).click();
      await page.waitForFunction(() =>
        document.querySelectorAll('.mh-chapter')[1].classList.contains('is-on'),
      );
      assert.equal(await picks.nth(1).getAttribute('aria-pressed'), 'true');
      // Swiping the photo left moves to the next division
      await page.waitForFunction(
        () => !document.querySelector('.division-landing').classList.contains('intro-playing'),
      );
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const stage = await page.locator('.mh-stage').boundingBox();
      const y = stage.y + stage.height * 0.45;
      await page.mouse.move(stage.x + stage.width - 40, y);
      await page.mouse.down();
      for (let x = stage.x + stage.width - 40; x > stage.x + 40; x -= 30)
        await page.mouse.move(x, y);
      await page.mouse.up();
      await page.waitForFunction(() =>
        document.querySelectorAll('.mh-chapter')[2].classList.contains('is-on'),
      );
      assert.equal(await picks.nth(2).getAttribute('aria-pressed'), 'true');
      await page.mouse.move(stage.x + 40, y);
      await page.mouse.down();
      for (let x = stage.x + 40; x < stage.x + stage.width - 40; x += 30)
        await page.mouse.move(x, y);
      await page.mouse.up();
      await page.waitForFunction(() =>
        document.querySelectorAll('.mh-chapter')[1].classList.contains('is-on'),
      );
      assert.equal(await picks.nth(1).getAttribute('aria-pressed'), 'true');
      await page.locator('.mh-menu-button').click();
      assert.equal(await page.locator('.mh-menu-button').getAttribute('aria-expanded'), 'true');
      assert.deepEqual(
        await page
          .locator('.mh-menu a')
          .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
        [
          '/divisions/solar',
          '/divisions/construction',
          '/divisions/prefabrication',
          '/divisions/elevators',
          '/about',
          '/updates',
          '/partnership',
          '/inquiry',
          'tel:+639855626888',
        ],
      );
      const menu = page.locator('.mh-menu');
      assert.equal(await menu.getByRole('link', { name: 'Construction' }).isVisible(), true);
      assert.equal(await menu.getByRole('link', { name: 'Be a partner, earn 3%' }).count(), 1);
      // A division that is not open yet is shown, without a link.
      assert.match(await menu.locator('.pm-tile.is-closed').innerText(), /Real estate development\s+Coming soon/);
      assert.equal(await menu.locator('a.is-closed').count(), 0);
      await page.keyboard.press('Escape');
      await page.locator('.mh-pick button[data-index="0"]').click();
      await page.waitForFunction(() =>
        document.querySelectorAll('.mh-chapter')[0].classList.contains('is-on'),
      );
      assert.equal(await page.locator('.mh-bar .mh-cta').getAttribute('href'), '/divisions/solar');
      await page.locator('.mh-pick button[data-index="1"]').click();
      await page.waitForFunction(
        () => document.querySelector('.mh-bar .mh-cta').getAttribute('href') === '/divisions/construction',
      );
      assert.equal(await page.locator('.mh-bar .mh-cta').innerText(), 'Let’s start building');
      // Real estate is closed: the button says so and leads nowhere.
      await page.locator('.mh-pick button[data-index="3"]').click();
      assert.equal(await page.locator('.mh-bar .mh-cta').innerText(), 'Coming soon');
      assert.equal(await page.locator('.mh-bar .mh-cta').getAttribute('href'), null);
      await page.locator('.mh-pick button[data-index="0"]').click();
      await page.locator('.mh-bar .mh-cta').click();
      await page.waitForURL('**/divisions/solar');
    } else {
      // Touch tablets: five panels, tap to open, X to close, the open panel's button navigates
      await page.waitForSelector('[data-tablet-home]');
      assert.equal(await page.locator('.division-banners').isVisible(), false);
      assert.equal(await page.locator('.tp-panel').count(), 5);
      assert.equal(await page.locator('.tp-panel.is-open').count(), 0);
      await page.locator('.tp-panel[data-index="1"] .tp-hit').click();
      assert.equal(
        await page.locator('.tp-panel[data-index="1"]').getAttribute('class'),
        'tp-panel is-open',
      );
      assert.match(page.url(), /^https?:\/\/[^/]+\/$/);
      await page.locator('.tp-panel[data-index="3"] .tp-hit').click();
      assert.equal(await page.locator('.tp-panel.is-open').getAttribute('data-index'), '3');
      await page.locator('.tp-panel.is-open .tp-close').click();
      assert.equal(await page.locator('.tp-panel.is-open').count(), 0);
      await page.locator('.tp-panel[data-index="0"] .tp-hit').click();
      await page.locator('.tp-panel.is-open .tp-cta').click();
      await page.waitForURL('**/divisions/solar');
    }
    if (width <= 600) {
      // Phones: the calculator opens full screen, one question at a time.
      await solarAppEstimate(page);
      assert.equal(await page.locator('[data-app-talk]').isVisible(), true);
      assert.equal(
        await page.locator('.solar-app-total').evaluate((el) => el.innerText.includes('null')),
        false,
      );
      await page.locator('[data-app-close]').click();
    } else {
      await page.locator('.discovery-progress [data-step="1"]').click();
      await page.locator('#solar-estimator [name="bill"]').fill('6000');
      await page.locator('.solar-usage-choices label:has(input[value="50"])').click();
      await page.locator('.solar-coverage-choices label:has(input[value="80"])').click();
      assert.equal(await page.locator('#solar-estimate-inquiry').isVisible(), true);
      assert.equal(
        await page.locator('#estimate-result').evaluate((el) => el.innerText.includes('null')),
        false,
      );
    }
    if (width > height) {
      const tops = await page
        .locator('#solar-estimator')
        .evaluate((el) => [...el.children].map((child) => child.getBoundingClientRect().top));
      assert.ok(Math.abs(tops[0] - tops[1]) < 2);
    }
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true,
    );
    assert.deepEqual(errors, []);
  }
});
