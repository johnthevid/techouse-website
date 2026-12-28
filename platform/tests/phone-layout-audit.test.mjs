import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
import { phoneLayoutProblems } from './phone-layout-check.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// Phone layout rule (site/AGENTS.md, "Phone layouts"): every public page, with its folded
// sections open, is checked on a 320px and a 390px phone for sideways scroll, text over text,
// text cut off and print too small to read. Add new public pages to PAGES.
const PAGES = [
  '/',
  '/divisions',
  '/divisions/solar',
  '/divisions/construction',
  '/divisions/prefabrication',
  '/divisions/development',
  '/divisions/elevators',
  '/divisions/solar/products/panels',
  '/divisions/solar/products/inverters',
  '/divisions/solar/products/batteries',
  '/about',
  '/updates',
  '/updates/post-1',
  '/partnership',
  '/partnership/apply',
  '/inquiry?division=solar',
  '/divisions/solar/projects/savings',
  '/divisions/construction/projects/fit-out',
];
// Long names and every optional field, so cards are tested at their fullest.
const project = (id, title, division, sector, extra = {}) => ({
  id,
  title,
  location: 'White Plains, Quezon City',
  capacity: '9.6 kWp',
  description: 'A rooftop system with a description long enough to wrap over several lines.',
  status: 'published',
  sample: false,
  division,
  sector,
  image: 'assets/solar.jpg',
  gallery: [],
  ...extra,
});

test('phones: no public page overlaps, cuts off or shrinks its text', async (t) => {
  const f = await fixture(t);
  await f.login();
  const initial = await f.request('/api/admin/content');
  const content = initial.value.content;
  content.projects = [
    project('short', 'Ayala Westgrove', 'solar', 'residential'),
    project('savings', 'Oakville Street – White Plains Extension', 'solar', 'residential', {
      monthlySavings: '16000',
    }),
    project('fit-out', 'Three-storey commercial building fit-out', 'construction', 'commercial'),
  ];
  content.posts = [
    {
      id: 'post-1',
      title: 'Techouse completes a 9.6 kWp rooftop system in White Plains',
      summary: 'A short summary of the project for the news list.',
      body: 'Body text. '.repeat(40),
      status: 'published',
      cover: 'assets/solar.jpg',
    },
  ];
  const saved = await f.request('/api/admin/content', 'PUT', {
    content,
    version: initial.value.version,
  });
  assert.equal(saved.status, 200);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const found = [];
  for (const width of [320, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    t.after(() => context.close());
    await context.route('**/*', async (r) => {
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
    for (const route of PAGES) {
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      if (process.env.DEBUG) console.log('page', width, route);
      await page.goto(f.env.APP_ORIGIN + route);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.waitForSelector('#main *', { state: 'attached' });
      await page.waitForTimeout(400);
      // Open every folded section the way a visitor does (a tap on its heading, so accordions
      // run their own opening code), then scroll through once so late-loading parts are drawn.
      await page.evaluate(async () => {
        for (const summary of document.querySelectorAll('#main details:not([open]) > summary')) {
          if (summary.getClientRects().length) summary.click();
        }
        await new Promise((r) => setTimeout(r, 600));
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 30));
        }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(300);
      for (const p of await page.evaluate(phoneLayoutProblems))
        found.push(`${width}px ${route}: ${p.kind} | ${p.where || p.detail} | ${p.text || ''}`);
      await page.close();
    }
  }
  assert.deepEqual(found, [], 'phone layout problems:\n' + found.join('\n'));
});
