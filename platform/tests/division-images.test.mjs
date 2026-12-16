import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

test('one division photo shows on the banner, directory, division page and About story', async (t) => {
  const f = await fixture(t);
  const content = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  content.images.prefabrication = photo;
  f.db.prepare('UPDATE content SET body=? WHERE id=1').run(JSON.stringify(content));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.route('**/*', async (route) => {
    const r = route.request();
    if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(new Request(r.url(), { method: r.method(), headers: await r.allHeaders() }), f.env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  const srcs = (sel) => page.$$eval(sel, (list) => list.map((i) => i.getAttribute('src')));
  await page.goto(f.env.APP_ORIGIN + '/');
  await page.waitForSelector('[data-banner="prefabrication"] .banner-background img');
  assert.ok((await srcs('[data-banner="prefabrication"] .banner-background img')).every((s) => s === photo));
  await page.goto(f.env.APP_ORIGIN + '/#/divisions');
  await page.waitForSelector('.directory-card');
  assert.ok((await srcs('a[href="#/divisions/prefabrication"] .directory-image img')).includes(photo));
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/prefabrication');
  await page.waitForSelector('.division-cover img');
  assert.deepEqual(await srcs('.division-cover img'), [photo]);
  await page.goto(f.env.APP_ORIGIN + '/#/about');
  await page.waitForSelector('.about-chapter-photo img');
  assert.ok((await srcs('.about-chapter-photo img')).includes(photo));
  // A division without an upload falls back to the same default everywhere.
  const solar = await page.evaluate(() => window.TechouseDivisionImage('solar'));
  assert.equal(solar.saved, false);
  assert.ok((await srcs('.about-chapter-photo img')).includes(solar.src));
});
