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

test('a rush of unverified requests is kept but cannot hide real inquiries', async (t) => {
  const f = await fixture(t);
  await f.login();
  const first = await (await post(f.env, '/api/inquiries', partner(1, 'Genuine Person'), '203.0.113.5')).json();
  for (let i = 0; i < 32; i++)
    assert.equal(
      (await post(f.env, '/api/inquiries', partner(100 + i), `2001:db8:1:${i.toString(16)}::1`)).status,
      201,
    );
  const count = (status) =>
    f.db.prepare('SELECT COUNT(*) AS n FROM inquiries WHERE status=?').get(status).n;
  assert.equal(count('new'), 30);
  assert.equal(count('spam'), 3);
  const columns = 'created,updated,status,topic,division,name,email,phone,location,requirements,token';
  const insert = f.db.prepare(
    `INSERT INTO inquiries(id,${columns}) SELECT ?,${columns} FROM inquiries WHERE status='spam' LIMIT 1`,
  );
  for (let i = 0; i < 1100; i++) insert.run('S' + i);
  const { inquiries } = (await f.request('/api/admin/inquiries')).value;
  assert.ok(inquiries.some((item) => item.id === first.id));
  assert.equal(inquiries.length, 330);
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
