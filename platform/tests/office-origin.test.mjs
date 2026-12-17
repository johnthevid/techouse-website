import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { credentials, fixture } from './helpers.mjs';
import worker, { totp } from '../worker.mjs';

test('the staff origin isolates sign-in and office APIs from the public site', async (t) => {
  const { env } = await fixture(t);
  env.OFFICE_ORIGIN = 'https://office.techouseph.com';
  env.APP_ORIGIN = 'https://techouseph.com';
  env.COOKIE_SECURE = 'true';
  const office = env.OFFICE_ORIGIN;
  const publicSite = env.APP_ORIGIN;
  const fetch = (host, path, options) => worker.fetch(new Request(host + path, options), env);

  const homepage = await fetch(publicSite, '/');
  assert.equal(homepage.status, 200);
  assert.match(await homepage.text(), /rel="canonical"/);
  for (const host of [publicSite, 'https://techouse.example.workers.dev']) {
    for (const path of ['/admin?source=bookmark', '/admin.html', '/office.html', '/office/', '/staff', '/staff/', '/%61dmin.html']) {
      const legacy = await fetch(host, path);
      assert.equal(legacy.status, 404, host + path);
      assert.equal(legacy.headers.get('Location'), null);
      assert.equal(legacy.headers.get('Cache-Control'), 'no-store');
    }
  }
  assert.equal((await fetch(office, '/')).headers.get('Location'), office + '/admin');
  assert.equal((await fetch(office, '/office.html')).headers.get('Location'), office + '/admin');
  const signIn = await fetch(office, '/admin');
  const signInHtml = await signIn.text();
  assert.match(signInHtml, /href="https:\/\/techouseph.com\/">Back to website/);
  assert.match(signInHtml, /rel="icon" href="\/assets\/techouse-construction-favicon\.svg"/);
  assert.match(signIn.headers.get('X-Robots-Tag'), /noindex/);

  const post = (origin, body, cookie) => ({
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal((await fetch(publicSite, '/api/auth/login', post(publicSite, credentials))).status, 404);
  assert.equal((await fetch(office, '/api/auth/login', post(publicSite, credentials))).status, 403);
  assert.equal((await fetch(office, '/api/admin/bootstrap.js')).status, 401);
  const publicBootstrap = await fetch(publicSite, '/api/bootstrap.js');
  assert.equal(publicBootstrap.status, 200);
  assert.match(await publicBootstrap.text(), /window.TechouseOfficeSeparate=true/);
  assert.equal((await fetch(office, '/api/inquiries', post(office, {}))).status, 403);

  const login = await fetch(office, '/api/auth/login', post(office, credentials));
  assert.equal(login.status, 200);
  const cookie = login.headers.get('Set-Cookie').split(';')[0];
  const { secret, csrf } = await login.json();
  const code = await totp(secret, Math.floor(Date.now() / 30000));
  const challenge = post(office, { code }, cookie);
  challenge.headers['X-CSRF-Token'] = csrf;
  const verify = await fetch(office, '/api/auth/verify', challenge);
  assert.equal(verify.status, 200);
  const session = verify.headers.get('Set-Cookie');
  assert.match(session, /^__Host-techouse_session=/);
  assert.doesNotMatch(session, /Domain=/i);
  const options = { headers: { Cookie: session.split(';')[0] } };
  assert.equal((await fetch(publicSite, '/api/admin/bootstrap.js', options)).status, 404);
  assert.equal((await fetch(office, '/office.html', options)).status, 200);
  assert.match(await (await fetch(office, '/api/admin/bootstrap.js', options)).text(), /"publicOrigin":"https:\/\/techouseph.com"/);
});

test('the campaign link builder shares the public hostname from the office subdomain', async (t) => {
  const { env } = await fixture(t);
  env.OFFICE_ORIGIN = 'https://office.techouseph.com';
  env.APP_ORIGIN = 'https://techouseph.com';
  env.COOKIE_SECURE = 'true';
  const office = env.OFFICE_ORIGIN;
  const post = (path, body, headers = {}) => worker.fetch(new Request(office + path, {
    method: 'POST',
    headers: { Origin: office, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  }), env);
  const login = await post('/api/auth/login', credentials);
  assert.equal(login.status, 200);
  const { secret, csrf } = await login.json();
  const verify = await post('/api/auth/verify', { code: await totp(secret, Math.floor(Date.now() / 30000)) }, {
    Cookie: login.headers.get('Set-Cookie').split(';')[0],
    'X-CSRF-Token': csrf,
  });
  assert.equal(verify.status, 200);
  const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const [name, value] = verify.headers.get('Set-Cookie').split(';')[0].split('=');
  await context.addCookies([{ name, value, url: office, secure: true }]);
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (![office, env.APP_ORIGIN].includes(new URL(request.url()).origin)) return route.abort();
    const response = await worker.fetch(new Request(request.url(), {
      method: request.method(),
      headers: await request.allHeaders(),
      ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
    }), env);
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  const page = await context.newPage();
  await page.goto(office + '/office.html#/office/traffic');
  await page.locator('.ix-more > summary').click();
  await page.locator('.ix-builder summary').click();
  const builder = page.locator('[data-link-builder]');
  await builder.getByLabel('Page').selectOption('/divisions/solar');
  await builder.getByLabel('Type').selectOption('paid');
  await builder.getByLabel('Campaign name').fill('December Solar');
  const expected = env.APP_ORIGIN + '/divisions/solar?utm_source=facebook&utm_medium=paid&utm_campaign=december-solar';
  assert.equal(await builder.locator('output').textContent(), expected);
  await builder.getByRole('button', { name: 'Copy link' }).click();
  await builder.getByRole('button', { name: 'Copied' }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
});
