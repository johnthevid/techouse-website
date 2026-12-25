import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

// The reported case: the site already held about 1.6 MB of photos, and adding a project with
// ordinary phone JPGs failed as "too large". JPG photos of real scenes compress far less than
// simple PNG graphics, which is why PNGs still seemed to work.
test('staff add a project with three phone JPGs to a site that already has photos', async (t) => {
  const f = await fixture(t);
  const initial = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  initial.images = {
    solar: 'data:image/jpeg;base64,' + randomBytes(420_000).toString('base64'),
    construction: 'data:image/jpeg;base64,' + randomBytes(420_000).toString('base64'),
  };
  f.db.prepare('UPDATE content SET body=? WHERE id=1').run(JSON.stringify(initial));
  await f.login();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const [name, value] = f.getCookie().split('=');
  await context.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
  const page = await context.newPage();
  const alerts = [];
  page.on('dialog', (d) => {
    alerts.push(d.message());
    d.accept();
  });
  await page.route('**/*', async (route) => {
    const r = route.request();
    if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const response = await worker.fetch(
      new Request(r.url(), {
        method: r.method(),
        headers: await r.allHeaders(),
        ...(r.postDataBuffer() ? { body: r.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/projects');
  await page.locator('[data-new-project]').click();
  await page.waitForSelector('#project-editor');
  // Detailed 4000 x 3000 "photos", as a phone takes them.
  const photos = await page.evaluate(async () => {
    const out = [];
    for (let n = 0; n < 3; n++) {
      const canvas = new OffscreenCanvas(4000, 3000);
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(4000, 3000);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = (Math.random() * 120 + (i % 16000) / 160) | 0;
        img.data[i] = v;
        img.data[i + 1] = (v * 0.8) | 0;
        img.data[i + 2] = 255 - v;
        img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      out.push(btoa(s));
    }
    return out;
  });
  await page.locator('#project-editor [data-project-upload]').setInputFiles(
    photos.map((b64, i) => ({
      // Phones name files .JPG and some browsers report image/jpg or no type at all.
      name: `IMG_000${i}.JPG`,
      mimeType: ['image/jpeg', 'image/jpg', ''][i],
      buffer: Buffer.from(b64, 'base64'),
    })),
  );
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('#project-editor').dataset.gallery || '[]').length === 3,
  );
  assert.deepEqual(alerts, []);
  // Each resized photo stays well under the per-photo limit.
  for (const photo of JSON.parse(await page.locator('#project-editor').getAttribute('data-gallery')))
    assert.ok(photo.src.startsWith('data:image/jpeg') && photo.src.length <= 900_000);
  await page.locator('#project-editor [data-step="basics"]').click();
  for (const [field, text] of Object.entries({
    title: 'Phone photo project',
    location: 'Cavite',
    capacity: '8 kWp',
    description: 'Rooftop solar with phone photos.',
  }))
    await page.locator(`#project-editor [name="${field}"]`).fill(text);
  await page.locator('#project-editor [data-step="extras"]').click();
  await page.locator('#project-editor [name="sample"]').uncheck();
  const save = page.waitForResponse(
    (r) => r.url().includes('/api/admin/content') && r.request().method() === 'PUT',
  );
  await page.locator('[data-publish-project]').click();
  const response = await save;
  assert.equal(response.status(), 200, JSON.stringify(alerts));
  const stored = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  const added = stored.projects.find((p) => p.title === 'Phone photo project');
  assert.equal(added.gallery.length, 3);
  for (const photo of added.gallery) assert.match(photo.src, /^\/media\/[a-f0-9]{64}\.jpg$/);
  // The older inline banner photos moved out too, so the shared record is now small.
  assert.match(stored.images.solar, /^\/media\//);
  assert.ok(JSON.stringify(stored).length < 50_000);
  // After saving, the editor stays on the saved project.
  await page.waitForURL('**#/office/projects?id=' + added.id);
  assert.equal(added.status, 'published');
  assert.match(await page.locator('[data-view-note]').textContent(), /On the website. All changes saved./);
  // Unsaved edits ask first; the browser's Back then returns to the list.
  await page.locator('#project-editor [data-step="basics"]').click();
  await page.locator('#project-editor [name="title"]').fill('Changed, not saved');
  assert.equal(await page.locator('[data-view-note]').textContent(), 'Not saved yet.');
  await page.goBack();
  await page.waitForSelector('.managed-project-list [data-edit-project]');
  assert.equal(await page.locator('#project-editor').isVisible(), false);
  assert.match(alerts.join(' '), /Discard your unsaved project changes/);
  // Take off the website keeps the project as a draft; removing asks first.
  await page.locator(`[data-edit-project="${added.id}"]`).click();
  await page.locator('[data-unpublish-project]').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-view-note]')?.textContent.startsWith('Draft.'),
  );
  const body = () => JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  assert.equal(body().projects.find((p) => p.id === added.id).status, 'draft');
  await page.locator('[data-delete-project]').click();
  await page.locator('[data-keep-project]').click();
  assert.equal(await page.locator('[data-delete-project]').count(), 1);
  await page.locator('[data-publish-project]').click();
  await page.waitForFunction(() =>
    document.querySelector('[data-view-note]')?.textContent.startsWith('On the website.'),
  );
  // Visitors see the photos.
  await page.goto(f.env.APP_ORIGIN + '/divisions/solar/projects/' + added.id);
  await page.waitForSelector('#project-detail-dialog[open] img[src^="/media/"]');
  const loaded = await page
    .locator('#project-detail-dialog img[src^="/media/"]')
    .first()
    .evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    });
  assert.equal(loaded, 1440);
});
