import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

test('Partner page and application flow', async (t) => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      const req = route.request();
      if (!req.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
      const res = await worker.fetch(
        new Request(req.url(), {
          method: req.method(),
          headers: await req.allHeaders(),
          ...(req.postDataBuffer() ? { body: req.postDataBuffer() } : {}),
        }),
        f.env,
      );
      await route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers),
        body: Buffer.from(await res.arrayBuffer()),
      });
    });

    // Partner page: calculator and slideshow.
    await page.goto(f.env.APP_ORIGIN + '/#/partnership');
    const nav = page.getByRole('navigation', { name: 'Partner sections' });
    const menu = nav.locator('.division-subnav-toggle');
    const questionsLink = nav.getByRole('link', { name: 'Questions' });
    if (width === 390) {
      // Phones: no section bar; quick choices drive the same sum as the sliders.
      assert.equal(await nav.isVisible(), false);
      assert.equal(await page.locator('#partner-value').isVisible(), false);
      const total = (text) =>
        page.waitForFunction(
          (want) => document.querySelector('#partner-total').textContent === want,
          text,
        );
      await total('₱30,000');
      const pressed = () => page.locator('.partner-quick [aria-pressed="true"]').allTextContents();
      assert.deepEqual(await pressed(), ['₱500k', '2']);
      const values = page.getByRole('group', { name: 'Project value' });
      const counts = page.getByRole('group', { name: 'Projects you refer' });
      await values.getByRole('button', { name: '₱1M' }).click();
      await counts.getByRole('button', { name: '5' }).click();
      await total('₱150,000');
      assert.deepEqual(await pressed(), ['₱1M', '5']);
      assert.equal(
        await page.locator('#partner-sum').textContent(),
        '3% of 5 projects at ₱1,000,000',
      );
      await values.getByRole('button', { name: '₱300k' }).click();
      await counts.getByRole('button', { name: '1' }).click();
      await total('₱9,000');
      assert.match(await page.locator('.partner-note').innerText(), /^Illustration only\./);

      // The seven steps, the fine print and the questions are rows that open.
      assert.equal(await page.locator('.partner-slides').isVisible(), false);
      for (const [rows, count] of [
        ['.partner-steps details', 7],
        ['.partner-fine-rows details', 5],
        ['#partner-questions details', 5],
      ]) {
        const all = page.locator(rows);
        assert.equal(await all.count(), count);
        for (const row of await all.all()) {
          assert.equal(await row.locator('p').isVisible(), false);
          await row.locator('summary').click();
          assert.equal(await row.locator('p').isVisible(), true);
        }
      }
      // The phone rows carry the same legal wording as the wide layout.
      const wording = await page.evaluate(() => {
        const text = (selector) =>
          [...document.querySelectorAll(selector)].map((el) => el.textContent.trim());
        return {
          wide: text('.partner-fine dt, .partner-fine dd, .partner-fine > p').sort(),
          phone: text(
            '.partner-fine-rows summary, .partner-fine-rows details p, .partner-fine-rows > p',
          ).sort(),
        };
      });
      assert.deepEqual(wording.phone, wording.wide);

      // "You" and "Techouse" are tabs over one card.
      const cards = page.locator('.partner-role');
      const tabs = page.locator('[data-partner-roles] button');
      assert.equal(await cards.nth(0).isVisible(), true);
      assert.equal(await cards.nth(1).isVisible(), false);
      await tabs.nth(1).click();
      assert.equal(await tabs.nth(1).getAttribute('aria-pressed'), 'true');
      assert.equal(await cards.nth(0).isVisible(), false);
      assert.equal(await cards.nth(1).isVisible(), true);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
      );
    } else {
      assert.equal(await menu.isVisible(), false);
      assert.equal(await questionsLink.isVisible(), true);
      assert.equal(await page.locator('.pd-phone:visible').count(), 0, 'phone parts stay hidden');
      await page.locator('#partner-value').fill('2000000');
      await page.locator('#partner-count').fill('3');
      await page.waitForFunction(
        () => document.querySelector('#partner-total').textContent === '₱180,000',
      );
      assert.equal(
        await page.locator('#partner-sum').textContent(),
        '3% of 3 projects at ₱2,000,000',
      );
      await page.locator('[data-slide-next]').click();
      assert.equal(await page.locator('[data-slide-number]').textContent(), '2');
      await page.locator('[data-slide-go="6"]').click();
      assert.equal(await page.locator('[data-next-label]').textContent(), 'Start again');
      assert.equal(await page.locator('[data-slide-image]:not([hidden])').count(), 1);
    }
    assert.equal(await page.locator('#header .header-call').count(), 0);

    // Application: each step validates before moving on.
    await page.locator('.partner-cover .button').click();
    await page.waitForURL(/\/partnership\/apply$/);
    const current = () => page.locator('.partner-apply-steps [aria-current="step"]').textContent();
    await page.locator('[data-apply-next]').click();
    assert.match(await current(), /About you/);
    await page.locator('#pa-name').fill('Maria Santos');
    await page.locator('#pa-phone').fill('0917 555 0123');
    await page.locator('#pa-location').fill('Lipa, Batangas');
    await page.locator('[data-apply-next]').click();
    assert.match(await current(), /Your network/);
    await page.locator('[data-apply-next]').click();
    assert.match(await current(), /Your network/, 'a role is required');
    await page.locator('.partner-choice', { hasText: 'Electrician or contractor' }).click();
    await page.locator('.partner-choice', { hasText: 'Homeowners' }).click();
    await page.locator('[data-apply-next]').click();
    assert.match(await current(), /Review/);
    assert.equal(
      await page.evaluate(() => document.activeElement.textContent),
      'Review',
      'focus moves to the step heading',
    );
    await page.locator('.partner-apply-submit').click();
    assert.equal(await page.locator('.partner-apply-done').count(), 0, 'agreements are required');
    for (const box of await page.locator('.partner-agree input').all()) await box.check();
    await page.locator('.partner-apply-submit').click();
    await page.locator('.partner-apply-done').waitFor();
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('techouse.sample.inquiries.v1')).at(-1),
    );
    assert.equal(saved.topic, 'partnership');
    assert.equal(saved.company, '');
    assert.match(saved.requirements, /Role: Electrician or contractor/);
    // On the hosted site the application also reaches the team's inbox.
    const stored = f.db.prepare('SELECT topic, phone FROM inquiries WHERE id=?').get(saved.id);
    assert.equal(stored?.topic, 'partnership');
    assert.ok(saved.token);

    // A partner application is not a project inquiry.
    await page.goto(f.env.APP_ORIGIN + '/#/inquiry');
    assert.equal(await page.locator('#saved-inquiry-history').count(), 0);
    await page.goto(f.env.APP_ORIGIN + '/#/inquiry?topic=partnership');
    await page.waitForURL(/\/partnership\/apply$/);

    assert.deepEqual(errors, []);
    await page.evaluate(() => localStorage.clear());
  }
});
