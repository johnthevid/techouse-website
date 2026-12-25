import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';

const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');
// Phones show the inquiry form in steps (site/inquiry-steps.js); wider screens have no Continue.
const nextInquiryStep = async (page) => {
  const next = page.locator('[data-inquiry-next]');
  if (await next.isVisible()) await next.click();
};

test('Send inquiry opens verification and submits with the corrected email', async (t) => {
  const { db, env } = await fixture(t);
  Object.assign(env, {
    INQUIRY_OTP_ENABLED: 'true',
    MAIL_FROM: 'alerts@example.test',
    RESEND_API_KEY: 'fixture',
  });
  db.prepare("INSERT INTO mail_settings VALUES(1,'resend','office@example.test',0)").run();
  const emails = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    emails.push(JSON.parse(options.body));
    return new Response('{}', { status: 201 });
  });

  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.clock.install();
  let rejectFirstSubmission = true;
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().startsWith(env.APP_ORIGIN)) return route.abort();
    if (rejectFirstSubmission && new URL(request.url()).pathname === '/api/inquiries' && request.method() === 'POST') {
      rejectFirstSubmission = false;
      await route.fulfill({ status: 400, json: { error: 'We could not read the property pin. Remove it and try again.' } });
      return;
    }
    const response = await worker.fetch(new Request(request.url(), {
      method: request.method(),
      headers: await request.allHeaders(),
      ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
    }), env);
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(env.APP_ORIGIN + '/#/inquiry?division=construction');
  const form = page.locator('#inquiry-form');
  await form.locator('[name="name"]').fill('Sample Customer');
  await form.locator('[name="email"]').fill('typo@example.test');
  await nextInquiryStep(page);
  await form.locator('[name="location"]').fill('Quezon City');
  await nextInquiryStep(page);
  await form.locator('[name="requirements"]').fill('Please quote a small office renovation.');
  assert.equal(await page.getByRole('dialog', { name: 'Check your inbox' }).count(), 0);
  assert.equal(emails.length, 0);
  await form.getByRole('button', { name: 'Send inquiry' }).click();

  const dialog = page.getByRole('dialog', { name: 'Check your inbox' });
  await dialog.getByText(/Code sent/).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Resend code' }).isDisabled(), true);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM inquiries').get().count, 0);
  // Advance the browser cooldown and expire the fixture rate-limit window.
  db.prepare('UPDATE limits SET expires=0').run();
  await page.clock.fastForward(60000);
  await dialog.getByRole('button', { name: 'Resend code' }).click();
  await dialog.getByText(/Code sent/).waitFor();
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await dialog.getByLabel('Corrected email address').fill('customer@example.test');
  await dialog.getByRole('button', { name: 'Send code to this address' }).click();
  await dialog.getByText(/Code sent/).waitFor();
  assert.deepEqual(emails.map((email) => email.to[0]), ['typo@example.test', 'typo@example.test', 'customer@example.test']);
  const code = emails[2].text.match(/\b\d{6}\b/)[0];
  await dialog.getByLabel('Verification code').fill(code);
  await dialog.getByRole('button', { name: 'Verify and send inquiry' }).click();
  await form.getByRole('alert').getByText(/could not read the property pin/).waitFor();
  assert.equal(emails.length, 3);
  await form.getByRole('button', { name: 'Send inquiry' }).click();
  await page.locator('.success').waitFor();
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(db.prepare('SELECT email, requirements FROM inquiries').all().map(row => ({ ...row })), [
    { email: 'customer@example.test', requirements: 'Please quote a small office renovation.' },
  ]);
  // Three codes, the team's alert (no customer details), then the customer's ticket.
  assert.equal(emails.length, 5);
  assert.match(emails[3].subject, /New inquiry/);
  assert.doesNotMatch(emails[3].text, /customer@example.test|office renovation/);
  assert.equal(emails[4].to[0], 'customer@example.test');
  assert.match(emails[4].text, /Please quote a small office renovation/);
});

test('Send inquiry goes through without a code when none are left today', async (t) => {
  const { db, env } = await fixture(t);
  Object.assign(env, { INQUIRY_OTP_ENABLED: 'true', MAIL_FROM: 'alerts@example.test', RESEND_API_KEY: 'fixture' });
  db.prepare("INSERT INTO mail_settings VALUES(1,'resend','office@example.test',0)").run();
  const emails = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    emails.push(JSON.parse(options.body));
    return new Response('{}', { status: 201 });
  });
  db.prepare('INSERT INTO limits(id,count,expires) VALUES(?,75,?)').run(
    createHash('sha256').update('inquiry-email-send-all').digest('hex'),
    Date.now() + 3600000,
  );
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().startsWith(env.APP_ORIGIN)) return route.abort();
    const response = await worker.fetch(new Request(request.url(), {
      method: request.method(),
      headers: await request.allHeaders(),
      ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
    }), env);
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(env.APP_ORIGIN + '/#/inquiry?division=construction');
  const form = page.locator('#inquiry-form');
  await form.locator('[name="name"]').fill('Sample Customer');
  await form.locator('[name="email"]').fill('customer@example.test');
  await nextInquiryStep(page);
  await form.locator('[name="location"]').fill('Quezon City');
  await nextInquiryStep(page);
  await form.locator('[name="requirements"]').fill('Please quote a small office renovation.');
  await form.getByRole('button', { name: 'Send inquiry' }).click();
  await page.locator('.success').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.match(db.prepare('SELECT note FROM inquiries').get().note, /not verified/);
  assert.ok(!emails.some((email) => [email.to].flat().includes('customer@example.test')));
});
