import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, credentials } from './helpers.mjs';
import { passwordHash } from '../worker.mjs';
import { getUserProfile } from '../accounts.mjs';

test('public routes refuse oversized bodies before parsing them', async (t) => {
  const f = await fixture(t);
  const padding = 'x'.repeat(200_000);
  const login = await f.request('/api/auth/login', 'POST', { ...credentials, padding });
  assert.equal(login.status, 413);
  const inquiry = await f.request('/api/inquiries', 'POST', { name: 'A', padding });
  assert.equal(inquiry.status, 413);
  const collect = await f.request('/api/collect', 'POST', { type: 'view', path: '/', padding }, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  assert.equal(collect.status, 413);
  const visit = await f.request('/api/inquiries/visit', 'POST', { id: 'x', padding });
  assert.equal(visit.status, 413);
  // Normal-size sign-in still works.
  assert.equal((await f.request('/api/auth/login', 'POST', credentials)).status, 200);
});

test('only the first account is promoted to system admin when no profile names one', async (t) => {
  const f = await fixture(t);
  f.db.prepare('INSERT INTO users(email,password) VALUES(?,?)').run(
    'later@example.test',
    await passwordHash('Another test-only password 1234'),
  );
  f.db.prepare('DELETE FROM user_profiles').run();
  // The later account asks first: it must stay staff.
  assert.equal((await getUserProfile(f.env, 'later@example.test')).role, 'staff');
  assert.equal((await getUserProfile(f.env, credentials.email)).role, 'system_admin');
});

test('a sign-in half done for a removed account fails cleanly', async (t) => {
  const f = await fixture(t);
  await f.request('/api/auth/login', 'POST', credentials);
  f.db.prepare('DELETE FROM users WHERE email=?').run(credentials.email);
  const verify = await f.request('/api/auth/verify', 'POST', { code: '000000' });
  assert.equal(verify.status, 401);
});

test('pin tiles reject a wrong signature', async (t) => {
  const f = await fixture(t);
  const tile = await f.request('/pin-tile/18/1/1.jpg?s=' + '0'.repeat(32));
  assert.equal(tile.status, 404);
});
