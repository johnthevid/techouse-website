import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import { credentials, fixture } from './helpers.mjs';

test('admin mail settings, test digest, daily deduplication and MFA-preserving password reset', async (t) => {
  const f = await fixture(t);
  const messages = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'manual');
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
  assert.equal(messages[0].subject, 'Techouse Construction | Email delivery test');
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
  assert.match(messages[1].html, /alt="Techouse Construction"/);
  assert.match(messages[1].html, /Daily inquiry summary/);
  assert.match(messages[1].html, /Review inquiries/);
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

test('back office can select Brevo and send a transactional test email', async (t) => {
  const f = await fixture(t);
  await f.login();
  Object.assign(f.env, { MAIL_FROM: 'alerts@example.test', BREVO_API_KEY: 'fixture-key' });
  const provider = await f.request('/api/admin/mail');
  assert.equal(provider.value.ready.brevo, true);
  assert.equal(
    (
      await f.request('/api/admin/mail', 'PUT', {
        provider: 'brevo',
        recipient: 'office@example.test',
        password: credentials.password,
      })
    ).status,
    200,
  );

  const send = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(options.headers['api-key'], 'fixture-key');
    const { htmlContent, ...payload } = JSON.parse(options.body);
    assert.match(htmlContent, /techouse-logo-horizontal\.png/);
    assert.deepEqual(payload, {
      sender: { email: 'alerts@example.test' },
      to: [{ email: 'office@example.test' }],
      subject: 'Techouse Construction | Email delivery test',
      textContent: `Techouse Construction sent this message to verify email delivery from the Back Office.\n\nNo inquiry was created and no action is required.\n\nOpen the Back Office\n${new URL('/office.html#/office/inquiries', f.env.APP_ORIGIN)}`,
    });
    return new Response('{}', { status: 201 });
  });
  assert.equal((await f.request('/api/admin/mail/test', 'POST', {})).status, 200);
  assert.equal(send.mock.callCount(), 1);
});

test('staff can save encrypted provider credentials and test different inboxes independently of the digest', async (t) => {
  const f = await fixture(t);
  await f.login();
  const secret = 're_test_mail_key';
  const settings = {
    provider: 'resend',
    recipient: 'office@example.test',
    password: credentials.password,
    sender: 'alerts@notify.example.test',
    apiKey: secret,
  };
  assert.equal((await f.request('/api/admin/mail', 'PUT', { ...settings, password: 'wrong' })).status, 403);
  assert.equal((await f.request('/api/admin/mail', 'PUT', settings)).status, 200);
  const stored = f.db.prepare('SELECT encrypted_key FROM mail_connections').get().encrypted_key;
  assert.ok(stored && !stored.includes(secret));
  const initial = (await f.request('/api/admin/mail')).value;
  assert.equal(initial.connections.resend.keySource, 'backoffice');
  assert.equal(initial.connections.resend.lastTest, null);
  assert.doesNotMatch(JSON.stringify(initial), /re_test_mail_key|encrypted_key/);

  const sent = [];
  let upstreamStatus = 201;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.headers.Authorization, 'Bearer ' + secret);
    sent.push(JSON.parse(options.body));
    return new Response('{}', { status: upstreamStatus });
  });
  for (const recipient of ['preview@gmail.test', 'preview@outlook.test']) {
    const test = await f.request('/api/admin/mail/test', 'POST', { recipient });
    assert.equal(test.status, 200);
    assert.equal(test.value.test.status, 'accepted');
    assert.equal(test.value.test.recipient, recipient);
    assert.deepEqual(sent.at(-1).to, [recipient]);
    assert.equal(sent.at(-1).from, settings.sender);
  }
  assert.equal((await f.request('/api/admin/mail')).value.recipient, settings.recipient);

  upstreamStatus = 429;
  const limited = await f.request('/api/admin/mail/test', 'POST', { recipient: 'preview@third.test' });
  assert.equal(limited.status, 502);
  assert.match(limited.value.error, /quota/);
  assert.equal((await f.request('/api/admin/mail')).value.connections.resend.lastTest.status, 'limited');

  assert.equal((await f.request('/api/admin/mail', 'PUT', {
    ...settings, apiKey: 're_new_key', sender: '',
  })).status, 200);
  const rotated = (await f.request('/api/admin/mail')).value.connections.resend;
  assert.equal(rotated.lastTest, null);
  assert.equal(rotated.sender, settings.sender);
  assert.equal(rotated.ready, true);

  assert.equal((await f.request('/api/admin/mail', 'PUT', {
    provider: 'resend', recipient: settings.recipient, password: settings.password, useWorkerSettings: true,
  })).status, 200);
  assert.equal((await f.request('/api/admin/mail')).value.connections.resend.ready, false);
});

test('staff bug reports use the configured private inbox and include validated attachments', async (t) => {
  const f = await fixture(t);
  const endpoint = '/api/admin/bug-report';
  const report = {
    id: '12345678-1234-4123-8123-123456789012',
    title: 'Calendar heading wraps',
    page: 'Visit calendar',
    steps: 'Open the calendar on a phone.',
    expected: 'The heading fits beside the controls.',
    actual: 'The title wraps onto a third line.',
    attachment: { name: 'calendar.pdf', content: Buffer.from('%PDF-1.4\n').toString('base64') },
  };
  assert.equal((await f.request(endpoint, 'POST', report)).status, 401);
  await f.login();
  assert.equal((await f.request(endpoint, 'POST', report)).status, 503);
  Object.assign(f.env, {
    BUG_REPORT_TO: 'developer@example.test',
    MAIL_FROM: 'alerts@example.test',
    RESEND_API_KEY: 'fixture-key',
  });
  const saved = await f.request('/api/admin/mail', 'PUT', {
    provider: 'resend',
    recipient: 'digest@example.test',
    password: credentials.password,
  });
  assert.equal(saved.status, 200);
  const mail = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.ok(options.headers['Idempotency-Key']);
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload.to, ['developer@example.test']);
    assert.match(payload.text, /admin@example.test/);
    assert.match(payload.text, /The title wraps/);
    assert.deepEqual(payload.attachments, [{ filename: 'calendar.pdf', content: report.attachment.content }]);
    return new Response('{}', { status: 200 });
  });
  assert.equal((await f.request(endpoint, 'POST', report, { headers: { 'X-CSRF-Token': 'wrong' } })).status, 403);
  assert.equal((await f.request(endpoint, 'POST', { ...report, attachment: { name: 'bad.png', content: 'AAAA' } })).status, 400);
  const sent = await f.request(endpoint, 'POST', { ...report, recipient: 'arbitrary@example.test' });
  assert.equal(sent.status, 201);
  assert.match(sent.value.reference, /^TH-BUG-/);
  assert.equal(mail.mock.callCount(), 1);
  const reference = sent.value.reference;
  assert.equal((await f.request(endpoint, 'POST', report)).status, 200);
  assert.equal(mail.mock.callCount(), 1);
  assert.equal((await f.request(endpoint, 'POST', { ...report, title: 'Changed' })).status, 409);
  const history = await f.request(endpoint);
  assert.equal(history.value.reports.length, 1);
  assert.equal(history.value.reports[0].status, 'submitted');
  const update = await f.request(endpoint + '/update', 'POST', {
    reference,
    status: 'in_progress',
    note: 'Reproduced on a phone.',
  });
  assert.equal(update.status, 201);
  const detail = await f.request(endpoint + '?reference=' + reference);
  assert.equal(detail.value.report.attachment_name, 'calendar.pdf');
  assert.equal(detail.value.updates[0].note, 'Reproduced on a phone.');
  assert.equal((await f.request(endpoint)).value.reports[0].status, 'in_progress');
  assert.equal(history.value.deliveryReady, true);
  assert.equal(history.value.recipient, 'developer@example.test');
  f.db.exec('DROP TABLE bug_report_updates');
  const unavailable = await f.request(endpoint);
  assert.equal(unavailable.status, 503);
  assert.match(unavailable.value.error, /database setup/);
  assert.equal((await f.request(endpoint, 'POST', report)).status, 503);
});

test('simple bug reports default to dex@dexite.dev and only require title and actual details', async (t) => {
  const f = await fixture(t);
  const endpoint = '/api/admin/bug-report';
  await f.login();
  Object.assign(f.env, {
    MAIL_FROM: 'alerts@example.test',
    RESEND_API_KEY: 'fixture-key',
  });
  const saved = await f.request('/api/admin/mail', 'PUT', {
    provider: 'resend',
    recipient: 'digest@example.test',
    password: credentials.password,
  });
  assert.equal(saved.status, 200);

  const before = await f.request(endpoint);
  assert.equal(before.status, 200);
  assert.equal(before.value.deliveryReady, true);
  assert.equal(before.value.recipient, 'dex@dexite.dev');

  const mail = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload.to, ['dex@dexite.dev']);
    assert.match(payload.text, /What happened\nSave button did not respond\./);
    assert.doesNotMatch(payload.text, /Steps to reproduce/);
    return new Response('{}', { status: 200 });
  });

  const missingDetails = await f.request(endpoint, 'POST', {
    id: '22345678-1234-4123-8123-123456789012',
    title: 'Missing details',
  });
  assert.equal(missingDetails.status, 400);

  const sent = await f.request(endpoint, 'POST', {
    id: '22345678-1234-4123-8123-123456789012',
    title: 'Save button stuck',
    actual: 'Save button did not respond.',
  });
  assert.equal(sent.status, 201);
  assert.equal(sent.value.recipient, 'dex@dexite.dev');
  assert.equal(mail.mock.callCount(), 1);

  const detail = await f.request(endpoint + '?reference=' + sent.value.reference);
  assert.equal(detail.status, 200);
  assert.equal(detail.value.report.page, '');
  assert.equal(detail.value.report.actual, 'Save button did not respond.');
});
