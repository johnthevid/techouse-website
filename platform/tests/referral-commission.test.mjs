import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker, { validateContent } from '../worker.mjs';
import { pageHtml } from '../public-pages.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

const base = { text: {}, images: {}, projects: [], posts: [] };

test('referral commission setting accepts 0.1% to 20%', () => {
  for (const [input, saved] of [
    [3, 3],
    [2.5, 2.5],
    [0.1, 0.1],
    [20, 20],
    [4.255, 4.26],
  ])
    assert.deepEqual(validateContent({ ...base, settings: { referralCommission: input } }).settings, {
      referralCommission: saved,
    });
  for (const referralCommission of [0, 0.05, 25, '3', NaN, null])
    assert.throws(() => validateContent({ ...base, settings: { referralCommission } }), /commission/);
});

test('partner page listing follows the saved commission, 3% by default', async () => {
  const shell = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
  const title = (content) => pageHtml(shell, { path: '/partnership', content }).html.match(/<title>([^<]*)/)[1];
  assert.equal(title({}), 'Refer &amp; earn 3% · Be a partner · Techouse Construction');
  assert.equal(
    title({ settings: { referralCommission: 2.5 } }),
    'Refer &amp; earn 2.5% · Be a partner · Techouse Construction',
  );
  const apply = pageHtml(shell, { path: '/partnership/apply', content: { settings: { referralCommission: 4 } } }).html;
  assert.match(apply, /earn 4% on every paid project/);
  // No page copy keeps a hardcoded rate.
  for (const file of ['partner.js', 'app.js', 'mobile-home.js', 'page-meta.js']) {
    const source = await readFile(new URL('../../site/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\b3%|0\.03\b/, file);
  }
});

test('partner page, banners and estimator use the commission staff set', async (t) => {
  const f = await fixture(t);
  f.db
    .prepare('INSERT OR REPLACE INTO content (id, body, version) VALUES (1, ?, 1)')
    .run(JSON.stringify({ ...base, portfolioVersion: 2, settings: { referralCommission: 2.5 } }));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (!req.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(new Request(req.url(), { method: req.method(), headers: await req.allHeaders() }), f.env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  await page.goto(f.env.APP_ORIGIN + '/partnership');
  await page.locator('.partner-cover h1').waitFor();
  assert.equal(await page.locator('.partner-cover h1').textContent(), 'Refer solar.Earn 2.5%.');
  assert.equal(await page.title(), 'Refer & earn 2.5% · Be a partner · Techouse Construction');
  assert.match(await page.locator('.footer-partner-link').textContent(), /Refer & earn 2\.5%/);
  await page.locator('#partner-value').fill('2000000');
  await page.locator('#partner-count').fill('3');
  await page.waitForFunction(() => document.querySelector('#partner-total').textContent === '₱150,000');
  assert.equal(await page.locator('#partner-sum').textContent(), '2.5% of 3 projects at ₱2,000,000');
  assert.match(await page.locator('.partner-termsheet').textContent(), /Commission2\.5%/);
  await page.goto(f.env.APP_ORIGIN + '/divisions/solar');
  await page.locator('.partner-promo-figure-led').waitFor();
  assert.match(await page.locator('.partner-promo-amount').textContent(), /₱12,500/);
  assert.match(await page.locator('.partner-promo-terms').textContent(), /2\.5% of a ₱500,000 system/);
  assert.deepEqual(errors, []);
});
