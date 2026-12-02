import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import { credentials, fixture } from './helpers.mjs';

test('admin mail settings, test digest, daily deduplication and MFA-preserving password reset', async (t) => {
  const f = await fixture(t);
  const messages = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    messages.push(JSON.parse(options.body));
    return new Response('{}', { status: 200 });
  });
  Object.assign(f.env, { MAIL_FROM: 'alerts@example.test', RESEND_API_KEY: 'fixture-key' });
  assert.equal((await f.request('/api/admin/mail')).status, 401);
  const { second } = await f.login();
  const originalCookie = f.getCookie();
  const settings = {
    provider: 'resend',
    recipient: 'office@example.test',
    password: credentials.password,
  };
  assert.equal((await f.request('/api/admin/mail', 'PUT', settings)).status, 200);
  assert.equal((await f.request('/api/admin/mail/test', 'POST', {})).status, 200);
  assert.equal(messages[0].subject, 'Techouse test inquiry digest');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n, 0);

  const run = Date.UTC(2026, 11, 3, 4);
  f.db.prepare('UPDATE mail_settings SET since=0').run();
  await worker.scheduled({ scheduledTime: run }, f.env);
  assert.equal(messages.length, 1);
  f.db
    .prepare(
      "INSERT INTO inquiries(id,created,updated,division,name,email,location,requirements) VALUES('test',?,?,'solar','Private name','private@example.test','','')",
    )
    .run(run - 86400000, run - 86400000);
  await worker.scheduled({ scheduledTime: run }, f.env);
  await worker.scheduled({ scheduledTime: run }, f.env);
  assert.equal(messages.length, 2);
  assert.match(messages[1].text, /1 new inquiry/);
  assert.doesNotMatch(messages[1].text, /Private name|private@example.test/);

  const unknown = await f.request('/api/auth/forgot-password', 'POST', {
    email: 'unknown@example.test',
  });
  const known = await f.request('/api/auth/forgot-password', 'POST', { email: credentials.email });
  assert.deepEqual(known.value, unknown.value);
  assert.equal(messages.length, 3);
  assert.deepEqual(messages[2].to, [credentials.email]);
  const token = messages[2].text.match(/#reset=([0-9a-f]{64})/)[1];
  const password = 'A replacement password for fixture only';
  assert.equal(
    (await f.request('/api/auth/reset-password', 'POST', { token, password })).status,
    200,
  );
  assert.equal(
    (await f.request('/api/auth/reset-password', 'POST', { token, password })).status,
    400,
  );
  assert.equal(
    (
      await f.request('/api/auth/session', 'GET', undefined, {
        headers: { Cookie: originalCookie },
      })
    ).status,
    401,
  );
  assert.equal(
    (await f.request('/api/auth/login', 'POST', { ...credentials, password })).value.stage,
    'mfa',
  );
  assert.equal(messages.at(-1).subject, 'Your Techouse password was reset');
  assert.equal(
    (await f.request('/api/auth/verify', 'POST', { code: second.value.recoveryCodes[0] })).status,
    200,
  );
  assert.equal(messages.at(-1).subject, 'New Techouse sign-in');
  assert.deepEqual(messages.at(-1).to, [credentials.email]);
});
