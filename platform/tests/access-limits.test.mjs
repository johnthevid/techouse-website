import test from 'node:test';
import assert from 'node:assert/strict';
import { content, credentials, fixture } from './helpers.mjs';
import worker, { totp } from '../worker.mjs';
import { knownDevice, network, rememberDevice } from '../auth.mjs';

const from = (address) =>
  network(new Request('https://x.test', { headers: { 'cf-connecting-ip': address } }));
const post = (env, path, data, address, headers = {}) =>
  worker.fetch(
    new Request(env.APP_ORIGIN + path, {
      method: 'POST',
      headers: {
        Origin: env.APP_ORIGIN,
        'Content-Type': 'application/json',
        'cf-connecting-ip': address,
        ...headers,
      },
      body: JSON.stringify(data),
    }),
    env,
  );
const partner = (number, name = 'Ana Cruz') => ({
  topic: 'partnership',
  name,
  phone: '0917' + (1000000 + number),
  location: 'Cebu',
  requirements: 'I would like to join the partner program please',
});
const project = (email) => ({
  division: 'solar',
  name: 'Ana Cruz',
  email,
  location: 'Cebu',
  requirements: 'Solar for my home please',
});
const fill = (db, id, count) =>
  crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)).then((digest) =>
    db
      .prepare('INSERT OR REPLACE INTO limits(id,count,expires) VALUES(?,?,?)')
      .run(Buffer.from(digest).toString('hex'), count, Date.now() + 3600000),
  );
async function withCodes(t) {
  const f = await fixture(t);
  const real = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, options) => {
    sent.push(String(options?.body || url));
    return new Response('{}');
  };
  t.after(() => (globalThis.fetch = real));
  Object.assign(f.env, { RESEND_API_KEY: 'k', MAIL_FROM: 'a@example.test', INQUIRY_OTP_ENABLED: 'true' });
  f.db.prepare("INSERT INTO mail_settings VALUES(1,'resend','a@example.test',0)").run();
  f.db.prepare('INSERT INTO inquiry_email_settings VALUES(1,1)').run();
  return { ...f, sent };
}

test('limits count one IPv6 network as one visitor', () => {
  assert.equal(from('203.0.113.9'), '203.0.113.9');
  assert.equal(from('::ffff:203.0.113.9'), '203.0.113.9');
  assert.equal(from('2001:db8:1:1::5'), from('2001:0DB8:0001:0001:ffff:1:2:3'));
  assert.equal(from('2001:db8::5'), from('2001:db8:0:0:9::'));
  assert.notEqual(from('2001:db8:1:1::5'), from('2001:db8:1:2::5'));
  assert.equal(from('::1'), '0:0:0:0::/64');
});

test('inquiries still arrive, marked unverified, once the daily codes are used up', async (t) => {
  const { env, db, sent } = await withCodes(t);
  const ip = '203.0.113.7';
  assert.equal((await post(env, '/api/inquiries', project('ana@example.test'), ip)).status, 403);
  await fill(db, 'inquiry-email-send-all', 75);
  const send = await post(env, '/api/inquiry/otp/send', { email: 'ana@example.test' }, ip);
  assert.equal(send.status, 200);
  assert.deepEqual(await send.json(), { unverified: true });
  assert.equal(sent.length, 0);
  const saved = await post(env, '/api/inquiries', project('ana@example.test'), ip);
  assert.equal(saved.status, 201);
  const row = db.prepare('SELECT status,note FROM inquiries').get();
  assert.equal(row.status, 'new');
  assert.match(row.note, /not verified/);
  assert.ok(!sent.some((body) => body.includes('ana@example.test')), 'no receipt to an unverified address');
});

test('one network cannot use the whole daily allowance of codes', async (t) => {
  const { env, db } = await withCodes(t);
  await fill(db, 'inquiry-email-send-day:203.0.113.7', 20);
  const own = await post(env, '/api/inquiry/otp/send', { email: 'a@example.test' }, '203.0.113.7');
  assert.deepEqual(await own.json(), { unverified: true });
  const other = await post(env, '/api/inquiry/otp/send', { email: 'b@example.test' }, '203.0.113.8');
  assert.ok((await other.json()).challenge);
});

test('a remembered browser can sign in while the shared account limit is reached', async (t) => {
  const f = await fixture(t);
  const { second } = await f.login();
  const cookies = second.response.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.match(cookies[1], /techouse_device=.*HttpOnly; SameSite=Strict/);
  const device = cookies[1].split(';')[0];
  await fill(f.db, 'login-account:' + credentials.email, 60);
  const signIn = (ip, headers, password = credentials.password) =>
    post(f.env, '/api/auth/login', { ...credentials, password }, ip, headers);
  assert.equal((await signIn('203.0.113.1')).status, 429);
  const known = await signIn('203.0.113.1', { Cookie: device });
  assert.equal(known.status, 200);
  assert.ok(!(await known.json()).secret, 'the authenticator is still required');
  assert.equal((await signIn('203.0.113.2', { Cookie: device.slice(0, -1) + (device.endsWith('0') ? '1' : '0') })).status, 429);
  // The browser has its own limit across networks.
  const statuses = [];
  for (let i = 0; i < 11; i++)
    statuses.push((await signIn('198.51.100.' + i, { Cookie: device }, 'wrong')).status);
  assert.equal(statuses.at(-1), 429);
  // It belongs to one account.
  const request = new Request('https://x.test', { headers: { Cookie: device } });
  assert.ok(await knownDevice(request, f.env, credentials.email));
  assert.equal(await knownDevice(request, f.env, 'other@example.test'), '');
  f.env.COOKIE_SECURE = 'true';
  assert.match(await rememberDevice(f.env, credentials.email), /^__Host-techouse_device=.*; Secure$/);
});

test('a flood of one kind of request cannot hide or relabel the others', async (t) => {
  const f = await fixture(t);
  await f.login();
  const genuine = await (
    await post(f.env, '/api/inquiries', project('ana@example.test'), '203.0.113.5')
  ).json();
  const columns = 'created,updated,status,topic,division,name,email,phone,location,requirements,token';
  const copy = (id, status) =>
    f.db
      .prepare(
        `INSERT INTO inquiries(id,${columns}) SELECT ?,created+1000,updated,?,'partnership',division,name,email,phone,location,requirements,token FROM inquiries WHERE id=?`,
      )
      .run(id, status, genuine.id);
  for (let i = 0; i < 1100; i++) copy('P' + i, 'new');
  for (let i = 0; i < 400; i++) copy('S' + i, 'spam');
  const { inquiries } = (await f.request('/api/admin/inquiries')).value;
  assert.ok(inquiries.some((item) => item.id === genuine.id));
  assert.equal(inquiries.length, 1 + 1000 + 300);
  const late = await (await post(f.env, '/api/inquiries', partner(1), '203.0.113.6')).json();
  assert.equal(f.db.prepare('SELECT status FROM inquiries WHERE id=?').get(late.id).status, 'new');
});

test('a wider IPv6 block has its own, looser inquiry limit', async (t) => {
  const { env } = await fixture(t);
  const statuses = [];
  for (let i = 1; i <= 41; i++)
    statuses.push((await post(env, '/api/inquiries', partner(i), `2001:db8:1:${i.toString(16)}::1`)).status);
  assert.equal(statuses.filter((status) => status === 201).length, 40);
  assert.equal(statuses.at(-1), 429);
  assert.equal((await post(env, '/api/inquiries', partner(99), '2001:db8:2:1::1')).status, 201);
  assert.equal((await post(env, '/api/inquiries', partner(98), '203.0.113.5')).status, 201);
});

test('the email provider running out does not turn customers away; other failures still do', async (t) => {
  const { env } = await withCodes(t);
  const ip = '203.0.113.7';
  globalThis.fetch = async () => new Response('{}', { status: 500 });
  assert.equal((await post(env, '/api/inquiry/otp/send', { email: 'a@example.test' }, ip)).status, 502);
  assert.equal((await post(env, '/api/inquiries', project('a@example.test'), ip)).status, 403);
  globalThis.fetch = async () => new Response('{}', { status: 429 });
  const send = await post(env, '/api/inquiry/otp/send', { email: 'b@example.test' }, ip);
  assert.deepEqual(await send.json(), { unverified: true });
  assert.equal((await post(env, '/api/inquiries', project('b@example.test'), ip)).status, 201);
});

test('a verified code survives a refusal by the inquiry limit', async (t) => {
  const { env, db, sent } = await withCodes(t);
  const email = 'ana@example.test';
  const { challenge } = await (
    await post(env, '/api/inquiry/otp/send', { email }, '203.0.113.7')
  ).json();
  const code = JSON.parse(sent[0]).text.match(/\b\d{6}\b/)[0];
  const { proof } = await (
    await post(env, '/api/inquiry/otp/verify', { email, challenge, code }, '203.0.113.7')
  ).json();
  await fill(db, 'inquiry-ip:203.0.113.7', 6);
  const data = { ...project(email), emailProof: proof };
  assert.equal((await post(env, '/api/inquiries', data, '203.0.113.7')).status, 429);
  assert.equal((await post(env, '/api/inquiries', data, '203.0.113.8')).status, 201);
});

test('one IPv6 network shares the hourly inquiry limit', async (t) => {
  const { env } = await fixture(t);
  const statuses = [];
  for (let i = 1; i <= 7; i++)
    statuses.push((await post(env, '/api/inquiries', partner(i), `2001:db8:1:1::${i}`)).status);
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 201, 429]);
});

test('staff cannot delete inquiries or change company settings; the system admin can', async (t) => {
  const f = await fixture(t);
  const role = (value) =>
    f.db
      .prepare('INSERT OR REPLACE INTO user_profiles(email,name,role) VALUES(?,?,?)')
      .run(credentials.email, 'Test', value);
  role('staff');
  await f.login();
  const { id } = await (await post(f.env, '/api/inquiries', partner(1), '203.0.113.5')).json();
  const refused = await f.request('/api/admin/inquiries/delete', 'POST', { id });
  assert.equal(refused.status, 403);
  assert.match(refused.value.error, /Closed or Spam/);
  assert.equal((await f.unlockSettings()).status, 403);

  const next = content();
  next.settings = {
    contact: { email: 'new@example.test', phone: '+639170000000', address: 'Cebu', facebook: '', tiktok: '', linkedin: '' },
  };
  const save = async (body) => {
    const { version } = (await f.request('/api/admin/content')).value;
    return f.request('/api/admin/content', 'PUT', { content: body, version });
  };
  const blocked = await save(next);
  assert.equal(blocked.status, 403);
  assert.match(blocked.value.error, /system administrator/);
  assert.equal((await save(content('Staff edit'))).status, 200, 'other content stays editable');

  // An older page is told to reload instead of being refused for settings it did not touch.
  const { version } = (await f.request('/api/admin/content')).value;
  const stale = await f.request('/api/admin/content', 'PUT', { content: next, version: version - 1 });
  assert.equal(stale.status, 409);

  // Saves landing at the same moment do not get around the check, on either route.
  const other = content('Harmless');
  for (let round = 0; round < 15; round++)
    for (const route of ['/api/admin/content', '/api/admin/cms/settings']) {
      const now = (await f.request('/api/admin/content')).value.version;
      const results = await Promise.all([
        f.request('/api/admin/content', 'PUT', { content: other, version: now }),
        ...Array.from({ length: 6 }, () =>
          f.request(route, 'PUT', { content: next, settings: next.settings, version: now + 1 }),
        ),
      ]);
      assert.ok(results.slice(1).every(({ status }) => status === 403 || status === 409));
      const stored = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
      assert.notEqual(stored.settings?.contact?.email, 'new@example.test');
    }

  role('system_admin');
  assert.equal((await f.unlockSettings()).status, 200);
  assert.equal((await save(next)).status, 200);
  assert.equal((await f.request('/api/admin/inquiries/delete', 'POST', { id })).status, 200);
  assert.ok(f.db.prepare('SELECT 1 FROM audit WHERE action=?').get('inquiry_deleted:' + id));
});

test('a system admin signs in with the authenticator after the change', async (t) => {
  const f = await fixture(t);
  const { secret } = await f.login();
  f.db.prepare('DELETE FROM limits').run();
  await f.request('/api/auth/login', 'POST', credentials);
  const code = await totp(secret, Math.floor(Date.now() / 30000) + 1);
  assert.equal((await f.request('/api/auth/verify', 'POST', { code })).status, 200);
});
