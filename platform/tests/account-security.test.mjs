import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, credentials } from './helpers.mjs';
import { totp } from '../worker.mjs';
test('password change and MFA removal require reauthentication and revoke sessions', async (t) => {
  const f = await fixture(t);
  const { second } = await f.login();
  const newPassword = 'A different private password for fixture only';
  const recovery = second.value.recoveryCodes;
  assert.equal(
    (
      await f.request('/api/auth/password', 'POST', {
        password: 'incorrect',
        newPassword,
        code: recovery[0],
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await f.request('/api/auth/password', 'POST', {
        password: credentials.password,
        newPassword,
        code: recovery[0],
      })
    ).status,
    200,
  );
  assert.equal((await f.request('/api/admin/content')).status, 401);
  assert.equal((await f.request('/api/auth/login', 'POST', credentials)).status, 401);
  assert.equal(
    (
      await f.request('/api/auth/login', 'POST', {
        email: credentials.email,
        password: newPassword,
      })
    ).value.stage,
    'mfa',
  );
  assert.equal((await f.request('/api/auth/verify', 'POST', { code: recovery[1] })).status, 200);
  const originalSession = f.getCookie();
  const replacement = await f.request('/api/auth/mfa/remove', 'POST', {
    password: newPassword,
    code: recovery[2],
  });
  assert.equal(replacement.status, 200);
  assert.equal(replacement.value.stage, 'enroll');
  assert.match(replacement.value.uri, /^otpauth:\/\/totp\//);
  assert.equal((await f.request('/api/admin/content')).status, 401);
  assert.equal(
    (await f.request('/api/admin/content', 'GET', undefined, {
      headers: { Cookie: originalSession },
    })).status,
    401,
  );
  assert.equal(f.db.prepare('SELECT mfa FROM users').get().mfa, null);
  assert.equal((await f.request('/api/auth/verify', 'POST', { code: recovery[3] })).status, 401);

  const code = await totp(replacement.value.secret, Math.floor(Date.now() / 30000));
  const enrolled = await f.request('/api/auth/verify', 'POST', { code });
  assert.equal(enrolled.status, 200);
  assert.equal(enrolled.value.recoveryCodes.length, 8);
  assert.equal((await f.request('/api/admin/content')).status, 200);
});
test('restored office shell and bootstrap are private', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request('/office.html')).status, 302);
  assert.equal((await f.request('/api/admin/bootstrap.js')).status, 401);
  await f.login();
  const boot = await f.request('/api/admin/bootstrap.js');
  assert.equal(boot.status, 200);
  assert(boot.value.includes('TechouseAdmin'));
  assert(boot.response.headers.get('cache-control').includes('no-store'));
  const office = await f.request('/office.html');
  assert.equal(office.status, 200);
  assert(office.value.includes('/secure-office.js'));
});
