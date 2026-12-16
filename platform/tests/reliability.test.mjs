import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture, credentials } from './helpers.mjs';
import worker, { bookingUrl } from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

test('booking page links accept only Cal.com and Google Calendar schedules', () => {
  for (const good of [
    'https://cal.com/techouse/site-visit',
    'https://cal.com/techouse',
    'https://app.cal.com/techouse/site-visit',
    'https://calendar.google.com/calendar/appointments/schedules/AcZssZ1abc-DEF',
    'https://calendar.google.com/calendar/u/0/appointments/schedules/AcZssZ1abc',
  ])
    assert.ok(bookingUrl(good), good);
  for (const bad of [
    'http://cal.com/techouse/site-visit',
    'https://cal.com.evil.test/techouse',
    'https://evil.test/cal.com/techouse',
    'https://user:pass@cal.com/techouse',
    'https://cal.com:8443/techouse',
    'javascript:alert(1)',
    'https://calendar.google.com/calendar/r',
    'https://cal.com/a/b/c',
    'https://cal.com/' + 'a'.repeat(300),
    42,
  ])
    assert.equal(bookingUrl(bad), '', String(bad));
});

test('staff save a booking link and the server rejects other sites', async (t) => {
  const f = await fixture(t);
  await f.login();
  await f.unlockSettings();
  const snapshot = await f.request('/api/admin/content');
  const body = structuredClone(snapshot.value.content);
  body.settings = { bookingUrl: 'https://evil.test/book' };
  const put = (content, version) => f.request('/api/admin/content', 'PUT', { content, version });
  assert.equal((await put(body, snapshot.value.version)).status, 400);
  body.settings = { bookingUrl: 'https://cal.com/techouse/site-visit#top' };
  assert.equal((await put(body, snapshot.value.version)).status, 200);
  const saved = await f.request('/api/admin/content');
  assert.equal(saved.value.content.settings.bookingUrl, 'https://cal.com/techouse/site-visit');
  const page = await f.request('/');
  assert.match(page.response.headers.get('content-security-policy'), /frame-src[^;]*https:\/\/cal\.com/);
});

test('malformed request bodies return clear client errors', async (t) => {
  const f = await fixture(t);
  const send = (body) =>
    f.request('/api/auth/login', 'POST', body);
  const broken = await send('{not json');
  assert.equal(broken.status, 400);
  assert.equal(broken.value.error, 'Invalid JSON.');
  const list = await send('[]');
  assert.equal(list.status, 400);
  assert.equal(list.value.error, 'Send a JSON object.');
});

test('an outsider cannot lock a staff account from another network', async (t) => {
  const f = await fixture(t);
  const attempt = (ip, password) =>
    f.request('/api/auth/login', 'POST', { email: credentials.email, password }, {
      headers: { 'cf-connecting-ip': ip },
    });
  for (let i = 0; i < 8; i++) assert.equal((await attempt('203.0.113.9', 'wrong password')).status, 401);
  assert.equal((await attempt('203.0.113.9', 'wrong password')).status, 429);
  assert.equal((await attempt('198.51.100.4', credentials.password)).status, 200);
});

test('one failing daily job does not stop the others', async (t) => {
  const f = await fixture(t);
  f.db.prepare('INSERT INTO limits(id,count,expires) VALUES(?,?,?)').run('stale', 1, 1);
  const original = f.env.DB.prepare.bind(f.env.DB);
  const env = {
    ...f.env,
    DB: {
      ...f.env.DB,
      prepare(sql) {
        if (sql.startsWith('DELETE FROM sessions')) throw Error('simulated outage');
        return original(sql);
      },
      batch: f.env.DB.batch?.bind(f.env.DB),
    },
  };
  const logged = [];
  const error = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  t.after(() => (console.error = error));
  await assert.rejects(worker.scheduled({ scheduledTime: Date.now() }, env), /sessions/);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM limits WHERE id='stale'").get().n, 0);
  assert.ok(logged.some((line) => line.includes('Scheduled job failed sessions')));
});

test('Cal.com booking replaces the built-in visit calendar when configured', async (t) => {
  const f = await fixture(t);
  const content = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  content.settings = { ...(content.settings || {}), bookingUrl: 'https://cal.com/techouse/site-visit' };
  f.db.prepare('UPDATE content SET body=? WHERE id=1').run(JSON.stringify(content));
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const response = await worker.fetch(
      new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/#/inquiry?division=solar');
  await page.waitForSelector('#inquiry-form');
  await page.waitForFunction(() => window.TechouseContent?.snapshot().settings?.bookingUrl);
  await page.evaluate(async () => {
    const response = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        division: 'solar',
        name: 'Visit tester',
        email: 'visit@example.test',
        location: 'Demo city',
        requirements: 'Testing the booking page.',
      }),
    });
    const sent = await response.json();
    const q = { id: sent.id, token: sent.token, createdAt: sent.createdAt, solarSavings: 3000, name: 'Visit tester', email: 'visit@example.test' };
    localStorage.setItem('techouse.sample.inquiries.v1', JSON.stringify([q]));
    window.TechouseVisits.setInquiry(q);
    document.querySelector('#inquiry-form-area').innerHTML =
      `<div class="success">${window.TechouseSolarExtras.confirmationMarkup(q.solarSavings, q.id)}</div>`;
    window.TechouseSolarExtras.afterInquiry('solar', q.solarSavings, q.id);
  });
  await page.locator('#modal [data-request-visit]').click();
  const frame = page.locator('#modal .visit-booking-frame iframe');
  await frame.waitFor({ state: 'attached' });
  const src = new URL(await frame.getAttribute('src'));
  assert.equal(src.origin + src.pathname, 'https://cal.com/techouse/site-visit');
  assert.equal(src.searchParams.get('embed'), 'true');
  assert.equal(src.searchParams.get('name'), 'Visit tester');
  assert.equal(src.searchParams.get('email'), 'visit@example.test');
  assert.match(src.searchParams.get('notes'), /^Techouse inquiry /);
  assert.equal(await page.locator('#modal .visit-calendar').count(), 0);
  assert.equal(await page.locator('#modal a[href^="https://cal.com/"][target=_blank]').count(), 1);
  await page.locator('#modal [data-cancel-visit]').click();
  await page.waitForSelector('#modal .visit-card', { state: 'detached' });
  assert.equal(await page.locator('#modal [data-request-visit]').isVisible(), true);
  assert.deepEqual(errors, []);
});
