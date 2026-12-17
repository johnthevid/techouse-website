import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import { fixture, content } from './helpers.mjs';

// Minimal valid 1x1 PNG bytes (magic bytes + IHDR/IDAT/IEND).
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf8');

test('POST /api/admin/media stores images and PDFs in R2 with magic-byte validation', async (t) => {
  const f = await fixture(t);

  // Unauthenticated upload is rejected.
  const anon = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/media', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'image/png' },
      body: PNG_BYTES,
    }),
    f.env,
  );
  assert.equal(anon.status, 401);

  await f.login();

  // Spoofed content-type (plain text claiming to be PNG) is rejected.
  const spoofed = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/media', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        Cookie: f.getCookie(),
        'X-CSRF-Token': f.getCsrf(),
        'Content-Type': 'image/png',
      },
      body: Buffer.from('not actually a png file at all'),
    }),
    f.env,
  );
  assert.equal(spoofed.status, 400);

  // Valid PNG upload stores binary in R2 and keeps D1 metadata row empty of base64 data.
  const pngRes = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/media', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        Cookie: f.getCookie(),
        'X-CSRF-Token': f.getCsrf(),
        'Content-Type': 'image/png',
      },
      body: PNG_BYTES,
    }),
    f.env,
  );
  assert.equal(pngRes.status, 201);
  const pngBody = await pngRes.json();
  assert.equal(pngBody.storage, 'r2');
  assert.match(pngBody.url, /^\/media\/[a-f0-9]{64}\.png$/);

  const d1Row = f.db.prepare('SELECT data, type FROM media WHERE id=?').get(pngBody.url.slice(7, 71));
  assert.equal(d1Row.type, 'image/png');
  assert.equal(d1Row.data, '', 'binary bytes live in R2, not in D1');

  const servedPng = await worker.fetch(new Request(f.env.APP_ORIGIN + pngBody.url), f.env);
  assert.equal(servedPng.status, 200);
  assert.equal(servedPng.headers.get('content-type'), 'image/png');
  assert.match(servedPng.headers.get('cache-control'), /immutable/);
  assert.deepEqual(Buffer.from(await servedPng.arrayBuffer()), PNG_BYTES);

  // Valid PDF datasheet upload works and is accepted in solar products.
  const pdfRes = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/media', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        Cookie: f.getCookie(),
        'X-CSRF-Token': f.getCsrf(),
        'Content-Type': 'application/pdf',
      },
      body: PDF_BYTES,
    }),
    f.env,
  );
  assert.equal(pdfRes.status, 201);
  const pdfBody = await pdfRes.json();
  assert.match(pdfBody.url, /^\/media\/[a-f0-9]{64}\.pdf$/);

  const servedPdf = await worker.fetch(new Request(f.env.APP_ORIGIN + pdfBody.url), f.env);
  assert.equal(servedPdf.status, 200);
  assert.equal(servedPdf.headers.get('content-type'), 'application/pdf');
  assert.deepEqual(Buffer.from(await servedPdf.arrayBuffer()), PDF_BYTES);

  // Solar product accepts the R2 PDF URL.
  const current = (await f.request('/api/admin/content')).value;
  const savedProduct = await f.request('/api/admin/cms/products', 'PUT', {
    products: [
      {
        id: 'panel-r2-test',
        category: 'panels',
        status: 'published',
        title: 'Skyworth 620W Test',
        image: pngBody.url,
        pdf: pdfBody.url,
      },
    ],
    version: current.version,
  });
  assert.equal(savedProduct.status, 200);
  assert.equal(savedProduct.value.content.products[0].pdf, pdfBody.url);
});

test('media storage falls back transparently to D1 when env.MEDIA is unbound', async (t) => {
  const f = await fixture(t);
  const envNoR2 = { ...f.env, MEDIA: undefined };
  await f.login();

  const res = await worker.fetch(
    new Request(envNoR2.APP_ORIGIN + '/api/admin/media', {
      method: 'POST',
      headers: {
        Origin: envNoR2.APP_ORIGIN,
        Cookie: f.getCookie(),
        'X-CSRF-Token': f.getCsrf(),
        'Content-Type': 'image/png',
      },
      body: PNG_BYTES,
    }),
    envNoR2,
  );
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.storage, 'd1');

  const served = await worker.fetch(new Request(envNoR2.APP_ORIGIN + body.url), envNoR2);
  assert.equal(served.status, 200);
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), PNG_BYTES);
});

test('normalized D1 CMS tables sync on save and support granular per-section updates', async (t) => {
  const f = await fixture(t);
  await f.login();
  const initial = (await f.request('/api/admin/content')).value;
  const sample = content('Normalized CMS');
  const saved = await f.request('/api/admin/content', 'PUT', {
    content: sample,
    version: initial.version,
  });
  assert.equal(saved.status, 200);

  // Verify normalized tables hold individual rows.
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM cms_projects').get().n, 2);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM cms_posts').get().n, 2);
  assert.ok(f.db.prepare('SELECT count(*) AS n FROM cms_settings').get().n >= 3);

  // Granular update to projects leaves posts and text untouched.
  const updatedProjects = await f.request('/api/admin/cms/projects', 'PUT', {
    projects: [
      {
        id: 'only-project',
        title: 'Granular Solar Project',
        division: 'solar',
        sector: 'commercial',
        status: 'published',
        sample: false,
        image: 'assets/solar.jpg',
        gallery: [],
      },
    ],
    version: saved.value.version,
  });
  assert.equal(updatedProjects.status, 200);
  assert.equal(updatedProjects.value.content.projects.length, 1);
  assert.equal(updatedProjects.value.content.projects[0].title, 'Granular Solar Project');
  assert.equal(updatedProjects.value.content.posts.length, 2, 'posts preserved');
  assert.equal(updatedProjects.value.content.text['#landing-title'], 'Normalized CMS', 'text preserved');
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM cms_projects').get().n, 1);

  // Granular sensitive settings update still enforces password unlock.
  const locked = await f.request('/api/admin/cms/settings', 'PUT', {
    settings: { bookingUrl: 'https://cal.com/techouse/site-visit' },
    version: updatedProjects.value.version,
  });
  assert.equal(locked.status, 403);
});

test('public index.html omits office-only scripts and styles while /office.html includes them', async (t) => {
  const f = await fixture(t);
  const pubRes = await worker.fetch(new Request(f.env.APP_ORIGIN + '/'), f.env);
  assert.equal(pubRes.status, 200);
  const pubHtml = await pubRes.text();
  for (const officeOnly of [
    'office-insights.js',
    'office-products.js',
    'office-ui.js',
    'staff-helper.js',
    'office-insights.css',
    'office-products.css',
    'staff-helper.css',
  ]) {
    assert.ok(!pubHtml.includes(officeOnly), `public HTML should not load ${officeOnly}`);
  }

  await f.login();
  const officeRes = await f.request('/office.html');
  assert.equal(officeRes.status, 200);
  for (const officeOnly of [
    'office-insights.js',
    'office-products.js',
    'office-ui.js',
    'staff-helper.js',
    'office-insights.css',
    'office-products.css',
    'staff-helper.css',
  ]) {
    assert.ok(officeRes.value.includes(officeOnly), `office.html should load ${officeOnly}`);
  }
});
