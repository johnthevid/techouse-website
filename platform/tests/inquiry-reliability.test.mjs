import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import worker, { passwordHash, totp } from '../worker.mjs';
import { credentials, fixture } from './helpers.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);

const visitor = { 'User-Agent': 'Mozilla/5.0 (iPhone)', 'CF-Connecting-IP': '203.0.113.7' };
const inquiry = {
  name: 'Maria Santos',
  email: 'maria@example.test',
  division: 'construction',
  location: 'Lipa, Batangas',
  requirements: 'A two-storey house on our lot.',
};
const send = (f, data) => f.request('/api/inquiries', 'POST', data, { headers: visitor });

async function withMail(t, respond = () => 200) {
  const f = await fixture(t);
  const messages = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const status = respond();
    if (status === 200) messages.push(JSON.parse(options.body));
    return new Response('{}', { status });
  });
  Object.assign(f.env, { MAIL_FROM: 'alerts@example.test', RESEND_API_KEY: 'fixture-key' });
  await f.login();
  const saved = await f.request('/api/admin/mail', 'PUT', {
    provider: 'resend',
    recipient: 'office@example.test',
    password: credentials.password,
  });
  assert.equal(saved.status, 200);
  return { f, messages };
}

test('email settings belong to the system administrator', async (t) => {
  const f = await fixture(t);
  await f.login();
  await f.request('/api/auth/session');
  f.db.prepare('INSERT INTO users(email,password) VALUES(?,?)').run('staff@example.test', await passwordHash(credentials.password));
  f.db.prepare("INSERT INTO user_profiles(email,name,role,created_at) VALUES('staff@example.test','Staff','staff',0)").run();
  const call = async (path, method, data, session = {}) => {
    const response = await worker.fetch(
      new Request(f.env.APP_ORIGIN + path, {
        method,
        headers: {
          Origin: f.env.APP_ORIGIN,
          'Content-Type': 'application/json',
          ...(session.cookie ? { Cookie: session.cookie } : {}),
          ...(session.csrf ? { 'X-CSRF-Token': session.csrf } : {}),
        },
        ...(data ? { body: JSON.stringify(data) } : {}),
      }),
      f.env,
    );
    const cookie = response.headers.get('set-cookie')?.split(';')[0] || session.cookie;
    const value = await response.json();
    return { status: response.status, value, session: { cookie, csrf: value.csrf || session.csrf } };
  };
  const first = await call('/api/auth/login', 'POST', { email: 'staff@example.test', password: credentials.password });
  const { session } = await call(
    '/api/auth/verify',
    'POST',
    { code: await totp(first.value.secret, Math.floor(Date.now() / 30000)) },
    first.session,
  );
  assert.equal((await call('/api/auth/session', 'GET', null, session)).value.role, 'staff');
  const settings = { provider: 'resend', recipient: 'x@example.test', password: credentials.password };
  for (const [path, method, data] of [
    ['/api/admin/mail', 'GET'],
    ['/api/admin/mail', 'PUT', settings],
    ['/api/admin/mail/test', 'POST', {}],
    ['/api/admin/inquiry-verification', 'GET'],
    ['/api/admin/inquiry-verification', 'PUT', { required: false, password: credentials.password }],
  ])
    assert.equal((await call(path, method, data, session)).status, 403, `${method} ${path}`);
  assert.equal((await f.request('/api/admin/mail', 'PUT', settings)).status, 200);
});

test('mistakes do not use up the inquiry limit, and a full limit points to the phone', async (t) => {
  const f = await fixture(t);
  for (let i = 0; i < 10; i++) assert.equal((await send(f, { ...inquiry, email: 'maria@' })).status, 400);
  for (let i = 0; i < 6; i++)
    assert.equal((await send(f, { ...inquiry, email: `maria${i}@example.test` })).status, 201);
  const full = await send(f, { ...inquiry, email: 'maria7@example.test' });
  assert.equal(full.status, 429);
  assert.match(full.value.error, /call or email the team/);
});

test('phone numbers accept common formats and refuse ones nobody can call', async (t) => {
  const f = await fixture(t);
  assert.equal((await send(f, { ...inquiry, phone: '(0917) 555 0123' })).status, 201);
  assert.equal((await send(f, { ...inquiry, phone: '+63 917 555 0123' })).status, 201);
  assert.equal((await send(f, { ...inquiry, phone: '1------' })).status, 400);
  const partner = await send(f, { ...inquiry, topic: 'partnership', email: '', phone: '123' });
  assert.equal(partner.status, 400);
  assert.doesNotMatch(partner.value.error, /leave it blank/);
});

test('the team is emailed about each inquiry and visit without customer details', async (t) => {
  const { f, messages } = await withMail(t);
  const saved = await send(f, inquiry);
  assert.equal(saved.status, 201);
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].to, ['office@example.test']);
  assert.match(messages[0].subject, new RegExp('New inquiry · ' + saved.value.id));
  assert.doesNotMatch(JSON.stringify(messages[0]), /Maria|maria@/);
  let day = new Date(Date.now() + 8 * 3600000 + 86400000);
  while ([0, 6].includes(day.getUTCDay())) day = new Date(day.getTime() + 86400000);
  const date = day.toISOString().slice(0, 10);
  const visit = await f.request(
    '/api/inquiries/visit',
    'POST',
    { id: saved.value.id, token: saved.value.token, date, time: '09:00' },
    { headers: visitor },
  );
  assert.equal(visit.status, 200);
  assert.match(messages[1].subject, /Site visit requested/);
  assert.match(messages[1].text, new RegExp(date));
});

test('an email failure never fails the inquiry, and the alert does not delay the answer', async (t) => {
  let status = 200;
  const { f } = await withMail(t, () => status);
  status = 500;
  t.mock.method(console, 'error', () => {});
  assert.equal((await send(f, inquiry)).status, 201);
  const jobs = [];
  const response = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/inquiries', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'application/json', ...visitor },
      body: JSON.stringify({ ...inquiry, email: 'other@example.test' }),
    }),
    f.env,
    { waitUntil: (job) => jobs.push(job) },
  );
  assert.equal(response.status, 201);
  assert.equal(jobs.length, 1);
  await Promise.all(jobs);
});

test('a day whose summary failed is sent on the next run, once', async (t) => {
  let status = 200;
  const { f, messages } = await withMail(t, () => status);
  f.db.prepare('UPDATE mail_settings SET since=0').run();
  const noon = Date.UTC(2026, 11, 8, 4);
  f.db
    .prepare("INSERT INTO inquiries(id,created,updated,division,name,email,location,requirements) VALUES('a',?,?,'solar','','','','')")
    .run(noon - 86400000, noon - 86400000);
  status = 500;
  t.mock.method(console, 'error', () => {});
  await assert.rejects(worker.scheduled({ scheduledTime: noon }, f.env));
  assert.equal(messages.length, 0);
  status = 200;
  await worker.scheduled({ scheduledTime: noon + 86400000 }, f.env);
  await worker.scheduled({ scheduledTime: noon + 2 * 86400000 }, f.env);
  assert.equal(messages.length, 1);
  assert.match(messages[0].subject, /2026-12-07/);
});

test('the phone Back button returns to the previous form step with answers kept', async (t) => {
  const { chromium } = require('playwright');
  const f = await fixture(t);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('**/*', async (route) => {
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
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  // Inquiry form: arrive from another page, like a visitor.
  await page.goto(f.env.APP_ORIGIN + '/divisions/construction');
  await page.evaluate(() => window.TechouseRouter.go('/inquiry?division=construction'));
  await page.fill('[name="name"]', 'Maria Santos');
  await page.fill('[name="email"]', 'maria@example.test');
  await page.fill('[name="phone"]', '123');
  await page.click('[data-inquiry-next]');
  assert.equal(await page.isVisible('[name="phone"]'), true, 'a wrong number is caught on step 1');
  await page.fill('[name="phone"]', '(0917) 555 0123');
  await page.click('[data-inquiry-next]');
  await page.fill('[name="location"]', 'Lipa');
  await page.goBack();
  await page.waitForSelector('[name="name"]', { state: 'visible' });
  assert.match(page.url(), /\/inquiry/);
  assert.equal(await page.inputValue('[name="name"]'), 'Maria Santos');
  await page.goForward();
  await page.waitForSelector('[name="location"]', { state: 'visible' });
  assert.equal(await page.inputValue('[name="location"]'), 'Lipa');
  await page.click('[data-inquiry-next]');
  await page.fill('[name="requirements"]', 'A two-storey house on our lot.');
  await page.click('.partner-apply-back');
  await page.waitForSelector('[name="location"]', { state: 'visible' });
  await page.click('[data-inquiry-next]');
  await page.click('#inquiry-form button[type="submit"]');
  await page.waitForSelector('#inquiry-form-area .success');
  await page.goBack();
  await page.waitForURL(/\/divisions\/construction/);

  // Partner application.
  await page.evaluate(() => window.TechouseRouter.go('/partnership/apply'));
  await page.fill('#pa-name', 'Jose Cruz');
  await page.fill('#pa-phone', '0917 555 0123');
  await page.fill('#pa-location', 'Quezon City');
  await page.click('[data-apply-next]');
  await page.waitForSelector('[data-step="1"]', { state: 'visible' });
  await page.goBack();
  await page.waitForSelector('#pa-name', { state: 'visible' });
  assert.equal(await page.inputValue('#pa-name'), 'Jose Cruz');
  assert.deepEqual(errors, []);
});
