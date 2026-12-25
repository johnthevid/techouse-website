import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

// December 2026 (phone-polish.css, solar page block): on phones the project cards, the lesson
// pager and the technical reference must not overlap or squeeze their text.
const project = (id, title, location, capacity, extra = {}) => ({
  id,
  title,
  location,
  capacity,
  description: 'Rooftop system.',
  status: 'published',
  sample: false,
  division: 'solar',
  sector: 'residential',
  image: 'assets/solar.jpg',
  gallery: [],
  ...extra,
});
const overlaps = (a, b) =>
  a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

test('phones: solar project cards, lesson pager and technical reference do not overlap', async (t) => {
  const f = await fixture(t);
  await f.login();
  const initial = await f.request('/api/admin/content');
  const content = initial.value.content;
  content.projects = [
    project('a', 'Ayala Westgrove', 'Silang, Cavite', '9.92 kWp'),
    project('c', 'Oakville Street – White Plains', 'White Plains, Quezon City', '9.6 kWp', {
      monthlySavings: '16000',
    }),
  ];
  const saved = await f.request('/api/admin/content', 'PUT', {
    content,
    version: initial.value.version,
  });
  assert.equal(saved.status, 200);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  for (const width of [320, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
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
    await page.goto(f.env.APP_ORIGIN + '/divisions/solar');
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.waitForSelector('#projects .project-tile');
    await page.evaluate(() =>
      document.querySelectorAll('details.solar-optional-guide').forEach((d) => (d.open = true)),
    );
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect().toJSON();
      const tiles = [...document.querySelectorAll('#projects .project-tile')].map((tile) => ({
        tile: box(tile),
        photo: box(tile.querySelector('.project-gallery')),
        story: box(tile.querySelector('.project-story')),
        parts: [...tile.querySelector('.project-story').children].map(box),
      }));
      const counter = document.querySelector('.learning-controls > span');
      const lineHeight = parseFloat(getComputedStyle(counter).lineHeight) || 20;
      const panelTech = [...document.querySelectorAll('.solar-panel-tech .construction-type')].map(
        box,
      );
      return {
        tiles,
        counterHeight: counter.getBoundingClientRect().height,
        lineHeight,
        panelTech,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });
    assert.equal(r.scrollWidth, width, width + 'px: no sideways scroll');
    for (const tile of r.tiles) {
      assert.ok(tile.story.top >= tile.photo.bottom - 1, width + 'px: card text sits under its photo');
      for (let i = 0; i < tile.parts.length; i++)
        for (let j = i + 1; j < tile.parts.length; j++)
          assert.ok(!overlaps(tile.parts[i], tile.parts[j]), width + 'px: card lines do not overlap');
    }
    assert.ok(r.counterHeight < r.lineHeight * 1.5, width + 'px: "1 / 3" stays on one line');
    assert.equal(r.panelTech.length, 2);
    assert.ok(r.panelTech[1].top >= r.panelTech[0].bottom, width + 'px: panel technologies stack');
    assert.ok(r.panelTech[0].right <= width, width + 'px: panel technology card fits');
  }
});
