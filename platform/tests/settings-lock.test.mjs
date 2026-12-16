import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, credentials } from './helpers.mjs';

test('company settings need a password unlock, enforced on the server', async (t) => {
  const f = await fixture(t);
  await f.login();
  const current = async () => (await f.request('/api/admin/content')).value;
  const withPhone = (content, phone) => ({
    ...content,
    settings: { ...content.settings, contact: { ...(content.settings?.contact || {}), email: 'hello@example.test', phone, address: 'Makati' } },
  });
  let { content, version } = await current();
  // Changing contact details without an unlock is refused.
  let put = await f.request('/api/admin/content', 'PUT', { content: withPhone(content, '+63 900 000 0001'), version });
  assert.equal(put.status, 403);
  // Other edits still save without one.
  put = await f.request('/api/admin/content', 'PUT', { content: { ...content, text: { '#landing-title': 'Hi' } }, version });
  assert.equal(put.status, 200);
  ({ content, version } = await current());
  // A wrong password does not unlock.
  assert.equal((await f.request('/api/admin/settings/unlock', 'POST', { password: 'nope' })).status, 401);
  const unlock = await f.request('/api/admin/settings/unlock', 'POST', { password: credentials.password });
  assert.equal(unlock.status, 200);
  put = await f.request('/api/admin/content', 'PUT', { content: withPhone(content, '+63 900 000 0002'), version }, { headers: { 'X-Settings-Unlock': unlock.value.token } });
  assert.equal(put.status, 200);
  assert.equal(put.value.content.settings.contact.phone, '+63 900 000 0002');
  // A forged or expired token is refused, and so are booking page and key changes.
  ({ content, version } = await current());
  const [, signature] = unlock.value.token.split('.');
  for (const token of [`${Date.now() - 1000}.${signature}`, `${Date.now() + 60000}.${'0'.repeat(64)}`])
    assert.equal(
      (await f.request('/api/admin/content', 'PUT', { content: { ...content, settings: { ...content.settings, bookingUrl: 'https://cal.com/techouse/visit' } }, version }, { headers: { 'X-Settings-Unlock': token } })).status,
      403,
    );
  // The public site shows the saved contact details.
  const pub = await f.request('/api/bootstrap.js');
  assert.match(String(pub.value), /\+63 900 000 0002/);
  const actions = f.db.prepare('SELECT action FROM audit').all().map((r) => r.action);
  assert.ok(actions.includes('settings_unlocked'));
  assert.ok(actions.includes('settings_changed:contact'));
});
