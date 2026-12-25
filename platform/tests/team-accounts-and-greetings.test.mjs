import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import worker, { totp } from '../worker.mjs';
import { credentials, fixture } from './helpers.mjs';

const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

test('system admin can register office staff, enforce role boundaries, rename, and remove accounts', async (t) => {
  const f = await fixture(t);
  await f.login();

  // Existing admin is promoted to system_admin with default display name Dex.
  const sysSession = await f.request('/api/auth/session');
  assert.equal(sysSession.status, 200);
  assert.equal(sysSession.value.role, 'system_admin');
  assert.equal(sysSession.value.name, 'Dex');

  const sysBoot = await (
    await worker.fetch(
      new Request(f.env.APP_ORIGIN + '/api/admin/bootstrap.js', {
        headers: { Cookie: f.getCookie() },
      }),
      f.env,
    )
  ).text();
  assert.match(sysBoot, /"name":"Dex"/);
  assert.match(sysBoot, /"role":"system_admin"/);

  // Invite a new office staff account named Techouse.
  const staffEmail = 'office@example.test';
  const staffPassword = 'Office-staff-password-with-28-chars!';
  const invited = await f.request('/api/admin/accounts/invite', 'POST', {
    email: staffEmail,
    name: 'Techouse',
    role: 'staff',
    password: credentials.password,
  });
  assert.equal(invited.status, 201);
  assert.equal(invited.value.name, 'Techouse');
  assert.equal(invited.value.role, 'staff');
  const tokenMatch = invited.value.setupUrl.match(/#setup=([a-f0-9]{64})$/);
  assert.ok(tokenMatch, 'setupUrl carries a 64-hex setup token');

  // Pending invitation appears in GET /api/admin/accounts.
  const listBefore = await f.request('/api/admin/accounts');
  assert.equal(listBefore.status, 200);
  assert.equal(listBefore.value.accounts.length, 1);
  assert.equal(listBefore.value.invitations.length, 1);
  assert.equal(listBefore.value.invitations[0].email, staffEmail);

  // Office staff completes setup using the one-time token.
  const setupRes = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/setup', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenMatch[1], password: staffPassword }),
    }),
    f.env,
  );
  assert.equal(setupRes.status, 200);

  // Sign in as office staff (login + MFA enroll).
  const staffLogin = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/login', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: staffEmail, password: staffPassword }),
    }),
    f.env,
  );
  assert.equal(staffLogin.status, 200);
  const staffCookie1 = staffLogin.headers.get('set-cookie').split(';')[0];
  const staffLoginBody = await staffLogin.json();
  const code = await totp(staffLoginBody.secret, Math.floor(Date.now() / 30000));
  const staffVerify = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/verify', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        'Content-Type': 'application/json',
        Cookie: staffCookie1,
        'X-CSRF-Token': staffLoginBody.csrf,
      },
      body: JSON.stringify({ code }),
    }),
    f.env,
  );
  assert.equal(staffVerify.status, 200);
  const staffCookie = staffVerify.headers.get('set-cookie').split(';')[0];
  const staffCsrf = (await staffVerify.json()).csrf;

  // Staff session carries name Techouse and role staff.
  const staffSession = await (
    await worker.fetch(
      new Request(f.env.APP_ORIGIN + '/api/auth/session', { headers: { Cookie: staffCookie } }),
      f.env,
    )
  ).json();
  assert.equal(staffSession.name, 'Techouse');
  assert.equal(staffSession.role, 'staff');

  // Staff is forbidden (403) from viewing or inviting team accounts.
  const staffList = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/accounts', { headers: { Cookie: staffCookie } }),
    f.env,
  );
  assert.equal(staffList.status, 403);

  const staffInviteAttempt = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/admin/accounts/invite', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        'Content-Type': 'application/json',
        Cookie: staffCookie,
        'X-CSRF-Token': staffCsrf,
      },
      body: JSON.stringify({ email: 'other@example.test', name: 'Other', password: staffPassword }),
    }),
    f.env,
  );
  assert.equal(staffInviteAttempt.status, 403);

  // System admin cannot remove themselves, but can rename & remove staff.
  const selfDelete = await f.request('/api/admin/accounts', 'DELETE', {
    email: credentials.email,
    password: credentials.password,
  });
  assert.equal(selfDelete.status, 400);

  const renamed = await f.request('/api/admin/accounts/profile', 'PATCH', {
    email: staffEmail,
    name: 'Techouse Office',
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.value.name, 'Techouse Office');

  const removed = await f.request('/api/admin/accounts', 'DELETE', {
    email: staffEmail,
    password: credentials.password,
  });
  assert.equal(removed.status, 200);
});

test('browser: system admin sees Team accounts tab and 30 personalized greetings; staff sees Techouse greeting without Team accounts tab', async (t) => {
  const f = await fixture(t);
  await f.login();

  // Create office staff account via API.
  const staffEmail = 'office@example.test';
  const staffPassword = 'Office-staff-password-with-28-chars!';
  const inv = await f.request('/api/admin/accounts/invite', 'POST', {
    email: staffEmail,
    name: 'Techouse',
    role: 'staff',
    password: credentials.password,
  });
  const token = inv.value.setupUrl.match(/#setup=([a-f0-9]{64})$/)[1];
  await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/setup', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password: staffPassword }),
    }),
    f.env,
  );

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());

  async function openWithCookie(cookieHeader) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const [name, value] = cookieHeader.split('=');
    await context.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
    const page = await context.newPage();
    await page.route('**/*', async (route) => {
      const r = route.request();
      if (!r.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
      const response = await worker.fetch(
        new Request(r.url(), {
          method: r.method(),
          headers: await r.allHeaders(),
          ...(r.postDataBuffer() ? { body: r.postDataBuffer() } : {}),
        }),
        f.env,
      );
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    return { context, page };
  }

  // 1. System admin (Dex): sees Team accounts tab and Dex greeting + 30 unique greetings.
  const sys = await openWithCookie(f.getCookie());
  await sys.page.goto(f.env.APP_ORIGIN + '/admin#security');
  await sys.page.waitForSelector('#security-tab-accounts:not([hidden])');
  await sys.page.click('#security-tab-accounts');
  await sys.page.waitForSelector('#team-accounts-list .team-account-row');

  // Settings links to this tab directly; signed in, the page uses the shared menu.
  await sys.page.goto(f.env.APP_ORIGIN + '/office.html#/office/settings');
  await sys.page.getByRole('link', { name: 'Team accounts' }).click();
  await sys.page.waitForSelector('#security-tab-accounts[aria-selected="true"]');
  assert.equal(await sys.page.locator('#security-pane-accounts').isVisible(), true);
  assert.equal(await sys.page.locator('.office-menu-nav').isVisible(), true);

  await sys.page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  await sys.page.waitForSelector('#office-overview-live h1');
  const dexHeading = await sys.page.locator('#office-overview-live h1').textContent();
  assert.match(dexHeading, /^Good (morning|afternoon|evening), Dex$/, `Expected a greeting for Dex, got: ${dexHeading}`);

  const greetingCount = await sys.page.evaluate(() => {
    const all = Object.values(window.TechouseGreetings.bands).flat();
    return { total: all.length, unique: new Set(all).size };
  });
  assert.equal(greetingCount.total, 30);
  assert.equal(greetingCount.unique, 30);
  await sys.context.close();

  // 2. Office staff (Techouse): Team accounts tab stays hidden, Overview greets Techouse.
  const l1 = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/login', {
      method: 'POST',
      headers: { Origin: f.env.APP_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: staffEmail, password: staffPassword }),
    }),
    f.env,
  );
  const c1 = l1.headers.get('set-cookie').split(';')[0];
  const b1 = await l1.json();
  const code = await totp(b1.secret, Math.floor(Date.now() / 30000));
  const l2 = await worker.fetch(
    new Request(f.env.APP_ORIGIN + '/api/auth/verify', {
      method: 'POST',
      headers: {
        Origin: f.env.APP_ORIGIN,
        'Content-Type': 'application/json',
        Cookie: c1,
        'X-CSRF-Token': b1.csrf,
      },
      body: JSON.stringify({ code }),
    }),
    f.env,
  );
  const staffCookie = l2.headers.get('set-cookie').split(';')[0];

  const staff = await openWithCookie(staffCookie);
  await staff.page.goto(f.env.APP_ORIGIN + '/admin#security');
  await staff.page.waitForSelector('#account-security:not([hidden])');
  assert.equal(await staff.page.locator('#security-tab-accounts').isHidden(), true);

  await staff.page.goto(f.env.APP_ORIGIN + '/admin#security-accounts');
  await staff.page.waitForSelector('#security-tab-password[aria-selected="true"]');
  assert.equal(await staff.page.locator('#security-pane-accounts').isHidden(), true);
  await staff.page.goto(f.env.APP_ORIGIN + '/office.html#/office/settings');
  await staff.page.getByRole('link', { name: /^Your password/ }).waitFor();
  assert.equal(await staff.page.getByRole('link', { name: 'Team accounts' }).count(), 0);

  await staff.page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  await staff.page.waitForSelector('#office-overview-live h1');
  const staffHeading = await staff.page.locator('#office-overview-live h1').textContent();
  assert.match(staffHeading, /^Good (morning|afternoon|evening), Techouse$/, `Expected a greeting for Techouse, got: ${staffHeading}`);
  await staff.context.close();
});
