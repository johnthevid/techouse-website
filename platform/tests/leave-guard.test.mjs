import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture, credentials } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

test('office forms ask to save, discard or keep editing before leaving', async (t) => {
  const f = await fixture(t);
  await f.login();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const [name, value] = f.getCookie().split('=');
  await ctx.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
  await ctx.route('**/*', async (route) => {
    const r = route.request();
    if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(new Request(r.url(), { method: r.method(), headers: await r.allHeaders(), ...(r.postDataBuffer() ? { body: r.postDataBuffer() } : {}) }), f.env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const hash = () => new URL(page.url()).hash;
  const open = () => page.locator('#leave-guard-dialog[open]');

  const unlock = async () => {
    await page.locator('[data-settings-unlock]').click();
    await page.locator('#settings-unlock-password').fill(credentials.password);
    await page.locator('#settings-unlock-dialog [type="submit"]').click();
    await page.locator('#public-contact-phone:enabled').waitFor();
  };
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/contact');
  const phone = page.locator('#public-contact-phone');
  await unlock();
  await phone.click();
  // Untouched forms never ask.
  await page.locator('a[href="#/office/customizer"]').first().click();
  await page.waitForURL('**#/office/customizer');
  assert.equal(await open().count(), 0);

  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/contact');
  await unlock();
  await phone.click();
  await phone.fill('+63 900 000 0000');
  await page.locator('a[href="#/office/inquiries"]').first().click();
  await open().waitFor();
  assert.equal(hash(), '#/office/contact');
  await page.locator('[data-leave-keep]').click();
  assert.equal(await phone.inputValue(), '+63 900 000 0000');
  await page.locator('a[href="#/office/inquiries"]').first().click();
  await page.locator('[data-leave-save]').click();
  await page.waitForURL('**#/office/inquiries');
  const saved = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  assert.equal(saved.settings.contact.phone, '+63 900 000 0000');

  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/bug-report');
  await page.locator('#bug-title').click();
  await page.locator('#bug-title').fill('Something broke');
  await page.locator('a[href="#/office/customizer"]').first().click();
  await open().waitFor();
  await page.locator('[data-leave-discard]').click();
  await page.waitForURL('**#/office/customizer');

  // Team notes save by themselves after a pause, and leaving before that still asks.
  f.db
    .prepare(
      'INSERT INTO inquiries(id,created,updated,status,division,name,email,location,requirements) VALUES(?,?,?,?,?,?,?,?,?)',
    )
    .run('TH-NOTE-1', Date.now(), Date.now(), 'new', 'solar', 'Note client', 'note@example.test', 'Makati', 'Quote');
  const stored = () => f.db.prepare("SELECT note FROM inquiries WHERE id='TH-NOTE-1'").get().note || '';
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/inquiries');
  await page.reload();
  await page.locator('.oh-rows [data-select-inquiry="TH-NOTE-1"]').click();
  await page.waitForFunction(() => !document.querySelector('.oh-rows [data-fresh]'));
  const note = page.locator('#ix-note-text');
  await note.fill('Called at noon.');
  await page.waitForFunction(() => document.querySelector('.ix-save-state')?.textContent === 'Note saved.');
  assert.equal(stored(), 'Called at noon.');
  await note.fill('Do not keep this.');
  await page.locator('a[href="#/office/calendar"]').first().click();
  await open().waitFor();
  await page.waitForTimeout(1300);
  assert.equal(stored(), 'Called at noon.', 'nothing is saved while the question is open');
  await page.locator('[data-leave-discard]').click();
  await page.waitForURL('**#/office/calendar');
  await page.waitForTimeout(1300);
  assert.equal(stored(), 'Called at noon.');
  assert.deepEqual(errors, []);
});
