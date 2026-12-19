import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fixture } from './helpers.mjs';
import hostedWorker from '../../deployments/techouse-1.0/worker-entry.mjs';

test('Hosted caching reuses fingerprinted assets and keeps private responses uncached', async (t) => {
  const f = await fixture(t);
  const fetch = (path) => hostedWorker.fetch(new Request(f.env.APP_ORIGIN + path), f.env);
  const banner = await readFile(new URL('../../site/banner.js', import.meta.url));
  const version = createHash('sha256').update(banner).digest('hex').slice(0, 12);
  const versioned = await fetch('/banner.js?v=' + version);
  assert.equal(versioned.status, 200);
  assert.equal(versioned.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const manifest = JSON.parse(
    await readFile(
      new URL('../../deployments/techouse-1.0/asset-manifest.json', import.meta.url),
      'utf8',
    ),
  );
  for (const path of [
    '/assets/fonts/' + manifest.fonts[0].file,
    '/assets/' + manifest.heroImages.elevators.file,
  ]) {
    const response = await fetch(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  }
  assert.equal(
    (await fetch('/banner.js')).headers.get('cache-control'),
    'public, max-age=0, must-revalidate',
  );
  assert.equal(
    (await fetch('/banner.js?v=0123456789ab')).headers.get('cache-control'),
    'public, max-age=0, must-revalidate',
  );
  for (const path of [
    '/api/bootstrap.js?v=0123456789ab',
    '/api/admin/content',
    '/api/admin/bootstrap.js',
    '/admin',
    '/office.html',
  ]) {
    const response = await fetch(path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
  }
  const home = await fetch('/');
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('cache-control'), 'no-cache');
  assert.ok((await home.text()).includes('/api/bootstrap.js'));
  const missing = await fetch('/missing-asset.js?v=0123456789ab');
  assert.equal(missing.status, 404);
  assert.ok(!missing.headers.get('cache-control')?.includes('immutable'));
});

test('Only the official Techouse homepage is indexable', async (t) => {
  const { env } = await fixture(t);
  env.APP_ORIGIN = 'https://techouseph.com';
  const read = async (url) => {
    const response = await hostedWorker.fetch(new Request(url), env);
    assert.equal(response.status, 200);
    return response.text();
  };
  const official = await read('https://techouseph.com/');
  assert.match(official, /rel="canonical" href="https:\/\/techouseph\.com\/"/);
  assert.doesNotMatch(official, /name="robots" content="noindex/);
  assert.match(official, /"name":"Techouse PH"/);
  assert.match(official, /rel="icon" href="assets\/techouse-construction-favicon\.svg"/);
  assert.match(await read('https://techouseph.com/assets/techouse-construction-favicon.svg'), /<svg/);
  assert.match(await read('https://techouseph.com/robots.txt'), /Sitemap: https:\/\/techouseph\.com\/sitemap\.xml/);
  assert.match(await read('https://techouseph.com/sitemap.xml'), /<loc>https:\/\/techouseph\.com\/<\/loc>/);
  assert.match(official, /"@type":"Organization"/);

  // Each public page has its own address, listing and canonical tag in the HTML sent.
  const partner = await read('https://techouseph.com/partnership');
  assert.match(partner, /<base href="\/" \/>/);
  assert.match(partner, /<title>Refer &amp; earn 3% · Be a partner · Techouse Construction<\/title>/);
  assert.match(partner, /rel="canonical" href="https:\/\/techouseph\.com\/partnership"/);
  assert.match(partner, /"@type":"BreadcrumbList"/);
  assert.doesNotMatch(partner, /noindex/);
  const solar = await read('https://techouseph.com/divisions/solar/');
  assert.match(solar, /rel="canonical" href="https:\/\/techouseph\.com\/divisions\/solar"/);
  assert.match(solar, /<title>Solar energy solutions · Techouse Construction<\/title>/);
  // A division staff keep closed is not indexed and stays out of the sitemap.
  assert.match(await read('https://techouseph.com/divisions/development'), /noindex/);
  const sitemap = await read('https://techouseph.com/sitemap.xml');
  assert.match(sitemap, /<loc>https:\/\/techouseph\.com\/partnership<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/techouseph\.com\/divisions\/solar<\/loc>/);
  assert.doesNotMatch(sitemap, /development/);
  assert.match(await read('https://techouseph.com/robots.txt'), /Disallow: \/api\//);
  const missing = await hostedWorker.fetch(new Request('https://techouseph.com/no-such-page'), env);
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /noindex/);
  const redirect = await hostedWorker.fetch(new Request('https://www.techouseph.com/?source=search'), env);
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('Location'), 'https://techouseph.com/?source=search');

  assert.match(await read('https://techouse.johndavidceasar.workers.dev/'), /noindex,nofollow/);
  assert.match(await read('https://techouseph.com/admin'), /noindex,nofollow/);
});

test('script permissions are scoped to the public map and first-party staff code', async (t) => {
  const { env } = await fixture(t);
  for (const path of ['/', '/index.html', '/admin', '/admin.html', '/office.html', '/api/admin/content']) {
    const response = await hostedWorker.fetch(new Request(env.APP_ORIGIN + path), env);
    const scripts = response.headers.get('content-security-policy').match(/script-src ([^;]+)/)[1];
    const expected = path === '/' || path === '/index.html'
      ? "'self' https://maps.googleapis.com https://maps.gstatic.com"
      : "'self'";
    assert.equal(scripts, expected, path);
  }
});

test('a nested unknown address still loads the app from the site root', async (t) => {
  const { env } = await fixture(t);
  const response = await hostedWorker.fetch(new Request(env.APP_ORIGIN + '/division/solar'), env);
  assert.equal(response.status, 404);
  assert.match(await response.text(), /<base href="\/" \/>/);
  // base-uri 'none' would block the <base> tag and every relative script and style would 404.
  assert.match(response.headers.get('content-security-policy'), /base-uri 'self'/);
  for (const path of ['/office.html', '/api/admin/content']) {
    const other = await hostedWorker.fetch(new Request(env.APP_ORIGIN + path), env);
    assert.match(other.headers.get('content-security-policy'), /base-uri 'none'/, path);
  }
});
