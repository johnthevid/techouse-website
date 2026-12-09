import test from 'node:test';
import assert from 'node:assert/strict';
import { credentials, fixture } from './helpers.mjs';

test('quote requests require single-use email verification and get a receipt', async (t) => {
  const f = await fixture(t);
  Object.assign(f.env, {
    INQUIRY_OTP_ENABLED: 'true',
    MAIL_FROM: 'alerts@example.test',
    RESEND_API_KEY: 'fake',
  });
  f.db.prepare("INSERT INTO mail_settings VALUES(1,'resend','office@example.test',0)").run();
  const messages = [];
  let rejectTicket = false;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const email = JSON.parse(options.body);
    messages.push(email);
    return new Response('{}', { status: rejectTicket ? 500 : 201 });
  });
  const quote = {
    division: 'solar',
    name: 'Sample customer',
    email: 'customer@example.test',
    location: 'Quezon City',
    requirements: 'A residential solar quote',
    phone: '+63 912 345 6789',
    capacity: '10 kW',
    details: { roofType: 'metal' },
  };
  assert.equal((await f.request('/api/inquiries', 'POST', quote)).status, 403);

  async function verify(email) {
    const sent = await f.request('/api/inquiry/otp/send', 'POST', { email });
    assert.equal(sent.status, 201);
    assert.deepEqual(messages.at(-1).to, [email]);
    const code = messages.at(-1).text.match(/\b\d{6}\b/)[0];
    const check = { email, challenge: sent.value.challenge, code };
    const result = await f.request('/api/inquiry/otp/verify', 'POST', check);
    assert.equal(result.status, 200);
    assert.equal((await f.request('/api/inquiry/otp/verify', 'POST', check)).status, 400);
    return result.value.proof;
  }

  const emailProof = await verify(quote.email);
  assert.equal(
    (
      await f.request('/api/inquiries', 'POST', {
        ...quote,
        email: 'different@example.test',
        emailProof,
      })
    ).status,
    403,
  );
  const rejectedPin = await f.request('/api/inquiries', 'POST', {
    ...quote,
    emailProof,
    site: { lat: 14.072, lng: 120.633, roof: [[14.072, 120.633]] },
  }, { headers: { "cf-connecting-ip": "192.0.2.10" } });
  assert.equal(rejectedPin.status, 400);
  const saved = await f.request('/api/inquiries', 'POST', { ...quote, emailProof });
  assert.equal(saved.status, 201);
  assert.equal(saved.value.ticketEmailed, true);
  assert.ok(messages.at(-1).text.includes(saved.value.id));
  assert.match(messages.at(-1).html, /Your inquiry has been received/);
  assert.match(messages.at(-1).html, /What happens next/);
  assert.match(messages.at(-1).html, /Project requirements/);
  for (const detail of [
    quote.name, quote.email, quote.phone, quote.location, quote.capacity, quote.requirements,
    'Roof type: metal', 'contact you shortly',
  ]) assert.ok(messages.at(-1).text.includes(detail), detail);
  assert.deepEqual(messages.at(-1).to, [quote.email]);
  assert.equal((await f.request('/api/inquiries', 'POST', { ...quote, emailProof })).status, 403);

  const email = 'second@example.test';
  const secondProof = await verify(email);
  rejectTicket = true;
  const second = await f.request('/api/inquiries', 'POST', {
    ...quote,
    division: 'construction',
    email,
    emailProof: secondProof,
  });
  assert.equal(second.status, 201);
  assert.equal(second.value.ticketEmailed, false);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS total FROM inquiries').get().total, 2);

  rejectTicket = false;
  const spamEmail = 'spam@example.test';
  const spamProof = await verify(spamEmail);
  const beforeSpam = messages.length;
  const spam = await f.request('/api/inquiries', 'POST', {
    ...quote,
    name: 'Test User',
    email: spamEmail,
    emailProof: spamProof,
    requirements: 'Buy backlinks at https://example.test/service',
  });
  assert.equal(spam.status, 201);
  assert.equal(messages.length, beforeSpam);
  assert.equal(
    f.db.prepare('SELECT status FROM inquiries WHERE id=?').get(spam.value.id).status,
    'spam',
  );
});

test('an authenticated admin can turn inquiry verification on and off', async (t) => {
  const f = await fixture(t);
  const path = '/api/admin/inquiry-verification';
  const change = (required, password = credentials.password, options) =>
    f.request(path, 'PUT', { required, password }, options);
  assert.equal((await f.request(path)).status, 401);
  await f.login();
  assert.equal((await f.request(path)).value.required, false);
  assert.equal(
    (await change(true, credentials.password, { headers: { 'X-CSRF-Token': '' } })).status,
    403,
  );
  Object.assign(f.env, { MAIL_FROM: 'onboarding@resend.dev', RESEND_API_KEY: 'fake' });
  f.db.prepare("INSERT INTO mail_settings VALUES(1,'resend','office@example.test',0)").run();
  assert.equal((await change(true)).status, 409);
  f.env.MAIL_FROM = 'alerts@example.test';
  assert.deepEqual((await change(true)).value, { required: true });
  assert.match((await f.request('/api/bootstrap.js')).value, /TechouseInquiryOtp=true/);

  f.env.INQUIRY_OTP_ENABLED = 'true';
  const quote = {
    division: 'solar',
    name: 'Sample',
    email: 'sample@example.test',
    location: 'Quezon City',
    requirements: 'A residential solar quote',
  };
  assert.equal((await f.request('/api/inquiries', 'POST', quote)).status, 403);
  assert.deepEqual((await change(false)).value, { required: false });
  assert.match((await f.request('/api/bootstrap.js')).value, /TechouseInquiryOtp=false/);
  assert.equal(
    (await f.request('/api/inquiry/otp/send', 'POST', { email: quote.email })).status,
    404,
  );
  assert.equal((await f.request('/api/inquiries', 'POST', quote)).status, 201);
});
