import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture, credentials } from './helpers.mjs';
import worker, { totp } from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');
test('F3 browser login, enrollment, CMS publishing, public site and mobile', async (t) => {
  const f = await fixture(t);
  const initialContent = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body);
  initialContent.projects = [
    {
      id: 'theme-project',
      title: 'Theme test project',
      sector: 'residential',
      location: 'Quezon City',
      capacity: '6 kWp',
      description: 'An illustrative project used for browser theme checks.',
      image: 'assets/solar.jpg',
      gallery: [{ src: 'assets/solar.jpg', caption: 'Illustrative solar photo' }],
      status: 'published',
      sample: true,
    },
  ];
  f.db.prepare('UPDATE content SET body=? WHERE id=1').run(JSON.stringify(initialContent));
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  let rejectNextContentSave = false;
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (!req.url().startsWith(f.env.APP_ORIGIN)) {
      await route.abort();
      return;
    }
    if (
      rejectNextContentSave &&
      req.url().endsWith('/api/admin/content') &&
      req.method() === 'PUT'
    ) {
      rejectNextContentSave = false;
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Test conflict: retry your save.' }),
      });
      return;
    }
    const response = await worker.fetch(
      new Request(req.url(), {
        method: req.method(),
        headers: await req.allHeaders(),
        ...(req.postDataBuffer() ? { body: req.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: response.status,
      // Signing in sets two cookies; Playwright takes them one per line.
      headers: {
        ...Object.fromEntries(response.headers),
        ...(response.headers.has('set-cookie')
          ? { 'set-cookie': response.headers.getSetCookie().join('\n') }
          : {}),
      },
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  await page.goto(f.env.APP_ORIGIN + '/admin');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: '/tmp/techouse-login-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: '/tmp/techouse-login-mobile.png' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(f.env.APP_ORIGIN + '/admin?layout=setup#setup=layout-preview');
  await page.locator('#setup').waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert((await page.locator('#setup .button').boundingBox()).y < 580);
  await page.goto(f.env.APP_ORIGIN + '/admin');
  await page.locator('#login').waitFor();
  assert((await page.locator('#login .auth-primary').boundingBox()).y < 580);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.auth-password-toggle').click();
  assert.equal(await page.locator('#login-password').getAttribute('type'), 'text');
  await page.locator('.auth-password-toggle').click();
  await page.locator('#login [name=email]').fill(credentials.email);
  await page.locator('#login [name=password]').fill(credentials.password);
  await page.locator('#login button[type=submit]').click();
  await page.locator('#mfa-qr').waitFor({ state: 'visible' });
  assert(
    await page.locator('#mfa-qr').evaluate(
      (canvas) =>
        canvas.width > 200 &&
        canvas
          .getContext('2d')
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((v, i) => i % 4 === 0 && v === 0),
    ),
  );
  assert(await page.locator('#use-recovery').isHidden());
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: '/tmp/techouse-authenticator-desktop.png' });
  const secret = await page.locator('#secret').textContent();
  await page.locator('#mfa [name=code]').fill(await totp(secret, Math.floor(Date.now() / 30000)));
  await page.locator('#mfa button[type=submit], #mfa button:not([type])').click();
  await page.locator('#recovery').waitFor({ state: 'visible' });
  const replacementRecovery = (await page.locator('#recovery-codes').innerText()).trim().split('\n')[0];
  await page.locator('#saved-codes').click();
  await page.waitForURL('**/office.html#/office');
  await page.waitForSelector('.office-header-title');
  assert.equal(await page.locator('#header [data-secure-signout]').count(), 1);
  assert.equal(await page.locator('.admin-disclosure [data-secure-signout]').count(), 0);
  await page.waitForSelector('.office-dashboard');
  await page.setViewportSize({ width: 320, height: 640 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const officeMenu = page.getByRole('button', { name: 'Menu', exact: true });
  await officeMenu.click();
  assert.equal(await officeMenu.getAttribute('aria-expanded'), 'true');
  assert(await page.locator('.office-header-controls [data-secure-signout]').isVisible());
  assert.equal(await page.locator('.office-menu-nav a[aria-current]').innerText(), 'Overview');
  await page.locator('.office-menu-nav [data-tab="inquiries"]').focus();
  await page.keyboard.press('Escape');
  assert.equal(await officeMenu.getAttribute('aria-expanded'), 'false');
  assert(await officeMenu.evaluate((button) => button === document.activeElement));
  await officeMenu.click();
  await page.locator('.office-menu-nav [data-tab="inquiries"]').click();
  await page.waitForURL('**/office.html#/office/inquiries');
  assert.equal(await officeMenu.getAttribute('aria-expanded'), 'false');
  await officeMenu.click();
  await page.locator('.office-menu-nav [data-tab="calendar"]').click();
  await page.waitForURL('**/office.html#/office/calendar');
  await page.locator('.visit-calendar-day').first().waitFor();
  assert.equal(await page.locator('.visit-calendar-grid th').count(), 7);
  assert(await page.locator('.visit-calendar-day').count() >= 28);
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.visit-calendar-day').length === 7);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const week = await page.locator('[data-calendar-range]').innerText();
  const manilaToday = new Date(Date.now() + 8 * 3600000);
  const daysUntilMonday = ((8 - manilaToday.getUTCDay()) % 7) || 7;
  const visitDate = new Date(+manilaToday + daysUntilMonday * 86400000).toISOString().slice(0, 10);
  const reserved = {
    date: visitDate,
    time: '11:00',
    timezone: 'Asia/Manila',
    status: 'reserved',
    requestedAt: new Date().toISOString(),
  };
  f.db
    .prepare(
      'INSERT INTO inquiries(id,created,updated,topic,division,name,email,location,requirements,visit) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .run(
      'TEST-VISIT',
      Date.now(),
      Date.now(),
      'project',
      'solar',
      'Visit test',
      'calendar@example.test',
      'Quezon City',
      'Test reservation',
      JSON.stringify(reserved),
    );
  await page.getByRole('button', { name: 'Next week' }).click();
  assert.notEqual(await page.locator('[data-calendar-range]').innerText(), week);
  await page.locator(`[data-calendar-date="${visitDate}"]`).click();
  const slot = page.locator('.visit-calendar-entry').filter({ hasText: 'Visit test' });
  await slot.getByRole('button', { name: 'Approve visit' }).click();
  await slot.getByText('Approved', { exact: false }).waitFor();
  page.once('dialog', (dialog) => dialog.accept());
  await slot.getByRole('button', { name: 'Release slot' }).click();
  await slot.waitFor({ state: 'detached' });
  f.db.prepare('DELETE FROM inquiries WHERE id=?').run('TEST-VISIT');
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  await page.waitForSelector('.office-dashboard');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-theme-choice="dark"]').click();
  assert.equal(
    await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(24, 34, 31)',
  );
  await page.reload();
  await page.waitForSelector('.office-dashboard');
  assert.equal(
    await page.locator('[data-theme-choice="dark"]').getAttribute('aria-pressed'),
    'true',
  );
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/new');
  await page.waitForSelector('.editor-aside');
  assert.equal(
    await page.locator('.editor-aside').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(38, 57, 47)',
  );
  assert.equal(
    await page
      .locator('#header .brand-logo')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgba(0, 0, 0, 0)',
  );
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/posts');
  await page.waitForSelector('.table-heading');
  assert.equal(
    await page.locator('.table-heading').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(38, 57, 47)',
  );
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  await page.waitForSelector('.office-dashboard');
  await page.locator('[data-theme-choice="grey"]').click();
  assert.equal(
    await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(222, 223, 223)',
  );
  await page.locator('[data-theme-choice="light"]').click();
  assert.equal(await page.locator('.office-helper, .helper-tour').count(), 0);
  // Inquiries come from the shared database for signed-in staff.
  // This browser also keeps its own sent-request history, used later by the public inquiry flow.
  await page.evaluate(() =>
    localStorage.setItem(
      'techouse.sample.inquiries.v1',
      JSON.stringify([
        {
          id: 'TEST-INQ-1',
          name: 'Test customer',
          email: 'test@example.test',
          location: 'Quezon City',
          division: 'solar',
          requirements: 'Test property inquiry',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'TEST-INQ-2',
          name: 'Reviewed customer',
          email: 'reviewed@example.test',
          location: 'Makati',
          division: 'solar',
          requirements: 'Test reviewed inquiry',
          createdAt: new Date().toISOString(),
          reviewedAt: new Date().toISOString(),
        },
      ]),
    ),
  );
  const insertInquiry = f.db.prepare(
    'INSERT INTO inquiries(id,created,updated,seen,status,division,name,email,location,requirements) VALUES(?,?,?,?,?,?,?,?,?,?)',
  );
  insertInquiry.run(
    'TH-TEST-1',
    Date.now(),
    Date.now(),
    null,
    'new',
    'solar',
    'Test customer',
    'test@example.test',
    'Quezon City',
    'Test property inquiry',
  );
  insertInquiry.run(
    'TH-TEST-2',
    Date.now() - 1000,
    Date.now(),
    Date.now(),
    'contacted',
    'solar',
    'Reviewed customer',
    'reviewed@example.test',
    'Makati',
    'Test reviewed inquiry',
  );
  await page.reload();
  await page.waitForSelector('.ix-latest-list');
  await page.locator('[data-theme-choice="dark"]').click();
  assert.equal(
    await page
      .locator('.ix-latest-list a')
      .first()
      .evaluate((el) => getComputedStyle(el).color),
    'rgb(237, 242, 234)',
  );
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/inquiries');
  await page.waitForSelector('.ix-list .ix-row');
  assert.equal(
    await page.locator('.ix-list-wrap').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(34, 49, 42)',
  );
  await page.locator('[data-theme-choice="light"]').click();
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office');
  await page.waitForFunction(
    () => document.querySelector('[data-stat="awaiting"]')?.textContent === '1',
  );
  assert.equal(await page.locator('[data-stat="recent"]').textContent(), '2');
  assert.match(
    await page.locator('.office-menu-nav [data-tab="inquiries"] .tab-count').innerText(),
    /^1\s+not opened/,
  );
  assert.equal(await page.locator('.office-three-tasks > article').count(), 3);
  await page.locator('.ix-latest-list a').first().click();
  await page.waitForSelector('.ix-detail h2');
  assert.equal(await page.locator('.ix-detail h2').textContent(), 'Test customer');
  await page.waitForFunction(() => !document.querySelector('.office-menu-nav .tab-count'));
  assert.ok(f.db.prepare("SELECT seen FROM inquiries WHERE id='TH-TEST-1'").get().seen);
  await page.locator('[data-inquiry-status]').selectOption('qualified');
  await page.waitForFunction(() =>
    document.querySelector('.ix-save-state')?.textContent.includes('Qualified'),
  );
  assert.equal(
    f.db.prepare("SELECT status FROM inquiries WHERE id='TH-TEST-1'").get().status,
    'qualified',
  );
  await page.locator('#ix-note-text').fill('Quote sent.');
  await page.locator('[data-inquiry-note] button').click();
  await page.waitForFunction(
    () => document.querySelector('.ix-save-state')?.textContent === 'Note saved.',
  );
  assert.equal(
    f.db.prepare("SELECT note FROM inquiries WHERE id='TH-TEST-1'").get().note,
    'Quote sent.',
  );
  await page.locator('[data-inquiry-view="contacted"]').click();
  assert.equal(await page.locator('.ix-list .ix-row').count(), 1);
  await page.locator('[data-inquiry-view="all"]').click();
  await page.locator('[data-inquiry-search]').fill('makati');
  assert.equal(await page.locator('.ix-list .ix-row').count(), 1);
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/traffic');
  await page.waitForSelector('.ix-stats');
  assert.equal(await page.locator('.ix-pages tbody tr').count(), 13);

  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/posts');
  await page.waitForSelector('.post-table');
  assert(
    await page.evaluate(
      () =>
        Math.abs(document.querySelector('#footer').getBoundingClientRect().bottom - innerHeight) <
        2,
    ),
  );

  assert.equal(await page.locator('#header .office-header-title').textContent(), 'Back office');
  assert.equal(
    await page.locator('#header .nav-actions, #header .nav-links, #header .reading-size').count(),
    0,
  );
  assert.equal(await page.locator('#footer .footer-top').count(), 0);
  assert((await page.locator('#footer').textContent()).includes('Website content management'));

  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/projects');
  await page.waitForSelector('#project-editor');
  await page.locator('[data-theme-choice="dark"]').click();
  assert.equal(
    await page
      .locator('.project-mode-header')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(41, 61, 49)',
  );
  assert.equal(
    await page
      .locator('.project-manager-browser')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(24, 34, 31)',
  );
  assert.equal(
    await page
      .locator('#project-editor .content-field')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgba(0, 0, 0, 0)',
  );
  assert.equal(
    await page
      .locator('.managed-project-row')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(32, 54, 43)',
  );
  assert.equal(
    await page
      .locator('.managed-project-actions [data-edit-project]')
      .first()
      .evaluate((el) => getComputedStyle(el).color),
    'rgb(217, 234, 220)',
  );
  assert.equal(
    await page
      .locator('.office-sector-tabs [aria-pressed="true"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(51, 94, 69)',
  );
  const inactiveStatus = page.locator('.office-status-tabs button[aria-pressed="false"]').first();
  const statusColors = await inactiveStatus.evaluate((el) => [
    getComputedStyle(el).backgroundColor,
    getComputedStyle(el).color,
  ]);
  await inactiveStatus.hover();
  assert.deepEqual(
    await inactiveStatus.evaluate((el) => [
      getComputedStyle(el).backgroundColor,
      getComputedStyle(el).color,
    ]),
    statusColors,
  );
  await page.locator('#header .office-signout').hover();
  assert.equal(
    await page.locator('#header .office-signout').evaluate((el) => getComputedStyle(el).color),
    'rgb(24, 34, 31)',
  );
  await page.screenshot({ path: '/tmp/unified-project-library-dark.png' });
  assert.equal(
    await page
      .locator('.project-photo-manager')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(41, 61, 49)',
  );
  await page.locator('[data-theme-choice="light"]').click();
  await page.locator('#project-editor input[name="title"]').fill('Unsaved project regression');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('.project-browser-heading [data-new-project]').click();
  assert.equal(
    await page.locator('#project-editor input[name="title"]').inputValue(),
    'Unsaved project regression',
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('.project-browser-heading [data-new-project]').click();
  assert.equal(await page.locator('#project-editor input[name="title"]').inputValue(), '');
  await page.locator('[data-edit-project="theme-project"]').click();
  const projectDetails = {
    system: 'Grid-tied solar',
    monthlySavings: '₱18,000',
    roi: '5.5 years simple payback',
    roofType: 'Long-span metal roofing',
    engineeringChallenges: 'Designed mounting around existing roof penetrations.',
    clientFeedback: 'Clear communication throughout the project.',
  };
  for (const [name, value] of Object.entries(projectDetails))
    await page.locator(`#project-editor [name="${name}"]`).fill(value);
  const projectSave = page.waitForResponse(
    (response) =>
      response.url().includes('/api/admin/content') && response.request().method() === 'PUT',
  );
  await page.locator('#project-editor button[type="submit"]').click();
  assert.equal((await projectSave).status(), 200);
  await page.waitForFunction(
    () => document.querySelector('#project-editor input[name="projectId"]')?.value === '',
  );
  await page.locator('[data-edit-project="theme-project"]').click();
  for (const [name, value] of Object.entries(projectDetails))
    assert.equal(await page.locator(`#project-editor [name="${name}"]`).inputValue(), value);
  const storedProject = JSON.parse(
    f.db.prepare('SELECT body FROM content WHERE id=1').get().body,
  ).projects.find((project) => project.id === 'theme-project');
  for (const [name, value] of Object.entries(projectDetails))
    assert.equal(storedProject[name], value);
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar/projects/theme-project');
  await page.waitForSelector('#project-detail-dialog[open]');
  const portfolioText = await page.locator('#project-detail-dialog').textContent();
  for (const value of Object.values(projectDetails)) assert(portfolioText.includes(value));
  await page.getByRole('button', { name: 'Close project details' }).click();
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/customizer');
  await page.waitForSelector('#website-customizer');
  await page.locator('[data-theme-choice="dark"]').click();
  assert.equal(
    await page
      .locator('.banner-preview-panel')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(34, 49, 42)',
  );
  assert.equal(
    await page.locator('.preview-toolbar').evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgb(34, 49, 42)',
  );
  assert.equal(
    await page.locator('.preview-help').evaluate((el) => getComputedStyle(el).color),
    'rgb(186, 201, 189)',
  );
  assert.equal(
    await page
      .locator('.banner-image-selector button')
      .last()
      .evaluate((el) => getComputedStyle(el).color),
    'rgb(231, 238, 232)',
  );
  await page.locator('[data-theme-choice="light"]').click();
  assert.equal(
    await page
      .locator(
        'textarea[name*="intro-step"],textarea[name*="banner-hook"],textarea[name*="banner-description"]',
      )
      .count(),
    0,
  );
  assert.equal(
    await page
      .locator('textarea')
      .evaluateAll(
        (nodes) => nodes.filter((node) => node.name.includes('.banner-division-label')).length,
      ),
    5,
  );
  await page.locator('[data-customizer-section="banners"]').click();
  await page
    .locator('textarea[name$=".banner-division-label"]')
    .first()
    .fill('Solar energy preview label');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.banner-preview-viewport iframe')
        ?.contentDocument?.querySelector('[data-banner="solar"] .banner-division-label')
        ?.textContent === 'Solar energy preview label',
  );
  await page.locator('[data-customizer-section="opening"]').click();
  await page.locator('textarea[name="#landing-title"]').fill('A shared title from the secure CMS');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.banner-preview-viewport iframe')
        ?.contentDocument?.querySelector('#landing-title')?.textContent ===
      'A shared title from the secure CMS',
  );
  await page.evaluate(
    () =>
      (document
        .querySelector('.banner-preview-viewport iframe')
        .contentDocument.querySelector('#landing-title').dataset.previewTest = 'stable'),
  );
  await page.evaluate(() => {
    const input = document.querySelector('[data-banner-upload="solar"]');
    input
      .closest('.content-field')
      .querySelector('img')
      .setAttribute('src', 'assets/construction.jpg');
    document
      .querySelector('#website-customizer textarea')
      .dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => {
    const photos = [
      ...document
        .querySelector('.banner-preview-viewport iframe')
        .contentDocument.querySelectorAll('[data-banner="solar"] .banner-background > img'),
    ];
    return (
      photos.length === 2 &&
      photos.every((img) => img.getAttribute('src') === 'assets/construction.jpg')
    );
  });
  await page.evaluate(() => {
    const input = document.querySelector('[data-banner-upload="solar"]');
    input.closest('.content-field').querySelector('img').setAttribute('src', 'assets/solar.jpg');
    document
      .querySelector('#website-customizer textarea')
      .dispatchEvent(new Event('input', { bubbles: true }));
  });

  await page.locator('textarea[name="#landing-title"]').fill('Latest unsaved preview text');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.banner-preview-viewport iframe')
        .contentDocument.querySelector('#landing-title').textContent ===
      'Latest unsaved preview text',
  );
  assert.equal(
    await page.evaluate(
      () =>
        document
          .querySelector('.banner-preview-viewport iframe')
          .contentDocument.querySelector('#landing-title').dataset.previewTest,
    ),
    'stable',
  );
  await page.locator('textarea[name="#landing-title"]').fill('A shared title from the secure CMS');
  await page.waitForFunction(
    () =>
      document
        .querySelector('.banner-preview-viewport iframe')
        .contentDocument.querySelector('#landing-title').textContent ===
      'A shared title from the secure CMS',
  );
  await page.locator('button[type="submit"]:not([value])').click();
  await page.waitForFunction(() =>
    document.querySelector('#content-status').textContent.includes('saved online'),
  );
  // Solar calculator rate: staff update Meralco's monthly rate in the customizer.
  await page.locator('[data-customizer-section="solar-rate"]').click();
  await page.locator('input[name="electricityRate"]').fill('15.551');
  await page.locator('input[name="electricityRateNote"]').fill('Meralco, November 2026');
  // Refer & Earn commission sits in the same section; 3% is the default.
  assert.equal(await page.locator('input[name="referralCommission"]').inputValue(), '3');
  await page.locator('input[name="referralCommission"]').fill('2.5');
  if (process.env.TECHOUSE_SHOT)
    await page.locator('#customizer-solar-rate').screenshot({ path: process.env.TECHOUSE_SHOT });
  await page.locator('button[type="submit"]:not([value])').click();
  await page.waitForFunction(
    () => document.querySelector('#customizer-save-state').textContent === 'All changes saved',
  );
  assert.deepEqual(
    JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).settings,
    {
      electricityRate: 15.551,
      electricityRateNote: 'Meralco, November 2026',
      referralCommission: 2.5,
      // Division pages: Real estate development starts closed (client decision, 24 Nov 2026).
      closedDivisions: ['development'],
    },
  );
  await page.locator('[data-customizer-section="opening"]').click();
  // Review actions wait for the server; a rejected save keeps the draft and dialog open.
  await page.locator('textarea[name=".landing-kicker"]').fill('Saved through the changes review');
  await page.locator('.office-menu-nav a[href="#/office/projects"]').click();
  await page.waitForSelector('#draft-review-dialog[open]');
  rejectNextContentSave = true;
  page.once('dialog', (dialog) => dialog.accept());
  const rejected = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/content') && response.request().method() === 'PUT',
  );
  await page.locator('[data-save-leave]').click();
  assert.equal((await rejected).status(), 409);
  await page.waitForFunction(() => !document.querySelector('[data-save-leave]').disabled);
  assert.equal(await page.locator('#draft-review-dialog[open]').count(), 1);
  assert.ok(page.url().endsWith('#/office/customizer'));
  await page.locator('[data-save-leave]').click();
  await page.waitForURL('**/office.html#/office/projects');
  await page.waitForSelector('#project-editor');
  assert.equal(
    JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).text[
      '.landing-kicker'
    ],
    'Saved through the changes review',
  );
  assert.equal(
    JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).text[
      '[data-banner="solar"] .banner-division-label'
    ],
    'Solar energy preview label',
  );
  await page.goto(f.env.APP_ORIGIN + '/');
  await page.waitForSelector('#landing-title');
  assert.equal(
    await page.locator('#landing-title').textContent(),
    'A shared title from the secure CMS',
  );
  if (await page.locator('.skip-intro').isVisible()) await page.locator('.skip-intro').click();
  await page.waitForFunction(
    () => !document.querySelector('.division-landing')?.classList.contains('intro-playing'),
  );
  const panel = await page.locator('.division-banner').nth(1).boundingBox();
  await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height * 0.8);
  await page.mouse.move(panel.x + panel.width / 2 + 12, panel.y + panel.height * 0.8);
  await page.waitForFunction(
    () => document.querySelectorAll('.division-banner.is-open').length === 1,
  );
  const selected = await page.locator('.division-banner.is-open').getAttribute('data-banner');
  await page.waitForTimeout(900);
  assert.equal(
    await page.locator('.division-banner.is-open').getAttribute('data-banner'),
    selected,
  );
  await page.evaluate(() => {
    location.hash = '/about';
  });
  await page.waitForSelector('.content-columns');
  await page.evaluate(() => {
    location.hash = '/';
  });
  await page.waitForSelector('.previous-page-snapshot');
  await page.evaluate(() => {
    location.hash = '/office';
  });
  await page.waitForURL('**/office.html#/office');
  await page.waitForSelector('.admin-tabs', { state: 'attached' });
  assert.equal(await page.locator('.previous-page-snapshot').count(), 0);
  for (const route of [
    '/about',
    '/divisions',
    '/divisions/solar',
    '/divisions/construction',
    '/divisions/prefabrication',
    '/divisions/development',
    '/divisions/elevators',
    '/updates',
    '/inquiry?division=solar',
  ]) {
    await page.goto(f.env.APP_ORIGIN + '/#' + route);
    await page.waitForSelector('#main h1');
  }
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar');
  await page.locator('.discovery-progress [data-step="1"]').click();
  await page.waitForSelector('#solar-estimator');
  assert.equal(await page.inputValue('#solar-estimator input[name="rate"]'), '15.551');
  assert.match(await page.locator('[data-rate-note]').textContent(), /Meralco, November 2026/);
  // The remaining expectations use the workbook's default rate.
  assert.equal(await page.locator('[data-rate-summary]').textContent(), '₱15.55/kWh');
  await page.locator('.solar-fine-tune summary').click();
  await page.locator('#solar-estimator input[name="rate"]').fill('16');
  // Nothing is pre-selected: the questions come one at a time and the estimate follows the second.
  assert.equal(await page.locator('[data-question="offset"]').isVisible(), false);
  assert.equal(
    await page.locator('.solar-suggest:not([hidden])').first().textContent(),
    'Suggested for homes',
  );
  await page.locator('.solar-usage-choices label:has(input[value="50"])').click();
  assert.equal(await page.locator('[data-answer="nightShare"] b').textContent(), 'Day and night');
  await page.locator('.solar-coverage-choices label:has(input[value="80"])').click();
  // No bill is assumed: with both answers but an empty bill, the estimate asks for the bill.
  assert.equal(await page.inputValue('#solar-estimator input[name="bill"]'), '');
  await page.waitForSelector('#estimate-result .estimate-ready');
  assert.match(await page.locator('#estimate-result').textContent(), /Enter your monthly electricity bill/);
  assert.equal(await page.locator('.estimate-economics').count(), 0);
  await page.locator('#solar-estimator input[name="bill"]').fill('6000');
  // Monthly savings and the next step lead; yearly savings and system size open on request.
  // No project cost is estimated on the public page.
  await page.waitForSelector('#estimate-result .animated-price');
  assert.equal(await page.locator('.estimate-economics').isVisible(), false);
  assert.equal(await page.locator('#solar-estimate-inquiry').isVisible(), true);
  assert.equal(await page.locator('#estimate-result h3').getAttribute('aria-label'), '₱4,285 a month');
  assert.doesNotMatch(await page.locator('#estimator').textContent(), /budget|Payback/i);
  await page.locator('.estimate-more > summary').click();
  assert.equal(await page.locator('.estimate-economics').isVisible(), true);
  // Setup cards show name and monthly savings; their parts list opens on request.
  assert.equal(
    await page.locator('.solar-scenario:has(input:checked) .solar-scenario-more ul').isVisible(),
    false,
  );
  // A home used day and night, "Essentials and more": the recommended setup stores half of the
  // evening use.
  assert.equal(await page.locator('[data-scenario-title]').textContent(), 'Day + 50% of night');
  assert.equal(
    await page.locator('.solar-scenario:has(input:checked) em').textContent(),
    'Recommended',
  );
  assert.match(
    await page.locator('.solar-scenario:has(input:checked)').textContent(),
    /5\.12 kWh battery/,
  );
  assert.equal(await page.locator('.estimate-economics dd').nth(0).textContent(), '₱51,420');
  assert.equal(await page.locator('.estimate-economics dd').nth(1).textContent(), 'About 71%');
  assert.equal(
    await page.locator('.estimate-economics dd').nth(2).textContent(),
    '2.48 kWp + 5.12 kWh storage',
  );
  // Changing an answer recalculates straight away.
  await page.locator('[data-change="offset"]').click();
  await page.locator('.solar-coverage-choices label:has(input[value="50"])').click();
  await page.waitForFunction(
    () => document.querySelector('.estimate-economics dd')?.textContent === '₱38,568',
  );
  assert(!(await page.locator('#estimate-result').textContent()).includes('NaN'));
  // A bill below the minimum swaps the estimate for a note on what to enter.
  await page.locator('#solar-estimator input[name="bill"]').fill('100');
  await page.waitForSelector('#estimate-result .estimate-ready');
  assert.match(await page.locator('#estimate-result').textContent(), /from ₱500/);
  assert.equal(await page.locator('.estimate-economics').count(), 0);
  // A valid bill brings the estimate back with the same answers.
  await page.locator('#solar-estimator input[name="bill"]').fill('6000');
  await page.waitForFunction(
    () => document.querySelector('.estimate-economics dd')?.textContent === '₱38,568',
  );
  await page.locator('#solar-estimate-inquiry').click();
  await page.locator('#repeat-inquiry-dialog [data-existing-action="view"]').click();
  await page.waitForSelector('#saved-inquiry-history');
  await page.locator('#saved-inquiry-history > a').click();
  await page.locator('#repeat-inquiry-dialog [data-existing-action="continue"]').click();
  await page.waitForSelector('#inquiry-form');
  assert.equal(await page.locator('#inquiry-form').getAttribute('data-solar-savings'), '3214');
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/solar/projects/%');
  await page.waitForSelector('#project-detail-dialog[open]');
  assert.match(await page.locator('#project-detail-dialog').textContent(), /Project unavailable/);
  await page.getByRole('button', { name: 'Close project details' }).click();
  await page.goto(f.env.APP_ORIGIN + '/#/office');
  await page.waitForURL('**/office.html#/office');
  await page.waitForSelector('.admin-tabs', { state: 'attached' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: '/tmp/techouse-restored-office-mobile.png',
    fullPage: true,
  });

  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    true,
  );
  for (const width of [390, 1299]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ['light', 'dark', 'grey']) {
      for (const section of [
        'office',
        'office/posts',
        'office/new',
        'office/projects',
        'office/customizer',
        'office/inquiries',
        'office/traffic',
        'office/products',
      ]) {
        await page.goto(f.env.APP_ORIGIN + '/office.html#/' + section);
        await page.waitForSelector('.admin-shell');
        if (width === 390) await officeMenu.click();
        await page.locator('[data-theme-choice="' + theme + '"]').click();
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          'Overflow: ' + section + ' ' + theme + ' ' + width,
        );
        if (width === 390) await officeMenu.click();
      }
    }
  }
  await page.locator('.office-menu-nav').getByRole('link', { name: 'Account security' }).click();
  await page.waitForSelector('#account-security');
  await page.setViewportSize({ width: 1440, height: 1100 });
  const settings = page.getByRole('tablist', { name: 'Account security settings' });
  assert.equal(await settings.getByRole('tab').count(), 5);
  await settings.getByRole('tab', { name: 'Password', exact: true }).press('ArrowRight');
  await page.getByRole('tabpanel', { name: 'Authenticator' }).waitFor();
  await settings.getByRole('tab', { name: 'Email notifications' }).click();
  await page.getByRole('tabpanel', { name: 'Email notifications' }).waitFor();
  await settings.getByRole('tab', { name: 'Email notifications' }).press('End');
  await page.getByRole('tabpanel', { name: 'Team accounts' }).waitFor();
  await settings.getByRole('tab', { name: 'Quote verification' }).click();
  await page.getByRole('tabpanel', { name: 'Quote verification' }).waitFor();
  assert.equal(await page.getByRole('tabpanel').count(), 1);
  const verification = page.locator('#inquiry-verification-settings');
  const required = verification.getByRole('checkbox');
  const verificationResult = page.locator('#inquiry-verification-result');
  await required.check();
  assert.match(await verificationResult.textContent(), /Unsaved change/);
  await verification.locator('[name="password"]').fill(credentials.password);
  await verification.getByRole('button', { name: 'Save verification setting' }).click();
  await page.waitForFunction(() => document.querySelector('#inquiry-verification-result').textContent.includes('Save could not be confirmed'));
  assert.equal(await required.isChecked(), false);
  assert.match(await verificationResult.textContent(), /Configure an email provider and sender/);

  Object.assign(f.env, { MAIL_FROM: 'no-reply@example.test', RESEND_API_KEY: 'fixture-key' });
  f.db.prepare("INSERT INTO mail_settings VALUES(1,'resend','office@example.test',0)").run();
  await required.check();
  await verification.locator('[name="password"]').fill(credentials.password);
  await verification.getByRole('button', { name: 'Save verification setting' }).click();
  await page.waitForFunction(() => document.querySelector('#inquiry-verification-result').textContent.startsWith('Saved.'));
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await page.waitForURL('**/office.html#/office');
  await page.goto(f.env.APP_ORIGIN + '/admin#security');
  await settings.getByRole('tab', { name: 'Quote verification' }).click();
  await page.waitForFunction(() => document.querySelector('#inquiry-verification-settings [name="required"]').checked);
  assert.match(await verificationResult.textContent(), /Email codes are required/);
  const deliveries = [];
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url !== 'https://api.resend.com/emails') return originalFetch(url, options);
    deliveries.push(JSON.parse(options.body));
    return Response.json({});
  });
  await settings.getByRole('tab', { name: 'Email notifications' }).click();
  const mail = page.getByRole('tabpanel', { name: 'Email notifications' });
  await mail.getByLabel('Sender email').fill('alerts@notify.example.test');
  await mail.getByLabel('New API key').fill('re_fixture_key');
  await mail.getByLabel('Current password').fill(credentials.password);
  await mail.getByRole('button', { name: 'Save email settings' }).click();
  await page.getByText('Email settings saved.', { exact: true }).waitFor();
  assert.equal(await mail.getByLabel('New API key').inputValue(), '');
  await mail.getByLabel('Test recipient').fill('separate-inbox@example.test');
  await mail.getByRole('button', { name: 'Send test email' }).click();
  await page.getByText('The provider accepted the test. Check separate-inbox@example.test.').waitFor();
  assert.deepEqual(deliveries.at(-1).to, ['separate-inbox@example.test']);
  assert.equal(await mail.getByLabel('Inquiry digest destination').inputValue(), 'office@example.test');
  await page.reload();
  await settings.getByRole('tab', { name: 'Email notifications' }).click();
  await mail.getByText(/Last test accepted by the provider/).waitFor();
  await settings.getByRole('tab', { name: 'Email notifications' }).press('Home');
  await page.getByRole('tabpanel', { name: 'Password' }).waitFor();
  assert.equal(await page.locator('#change-password input').count(), 4);
  await page.screenshot({ path: '/tmp/techouse-account-security-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: '/tmp/techouse-account-security-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 320, height: 640 });
  for (const tab of await settings.getByRole('tab').all()) {
    await tab.click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  assert.deepEqual(errors, []);
  await page.screenshot({
    path: '/tmp/techouse-secure-cms-mobile.png',
    fullPage: true,
  });
  await settings.getByRole('tab', { name: 'Authenticator' }).click();
  const replacement = page.locator('#remove-mfa');
  await replacement.locator('[name=password]').fill(credentials.password);
  await replacement.locator('[name=code]').fill(replacementRecovery);
  await replacement.getByRole('checkbox').check();
  await replacement.getByRole('button', { name: 'Disconnect and set up replacement' }).click();
  await page.locator('#mfa-qr').waitFor();
  assert.match(await page.locator('#notice').textContent(), /replacement app/);
  assert(await page.locator('#login').isHidden());
  const replacementSecret = await page.locator('#secret').textContent();
  assert.notEqual(replacementSecret, secret);
  await page.locator('#auth-code').fill(await totp(replacementSecret, Math.floor(Date.now() / 30000)));
  await page.locator('#mfa button[type=submit]').click();
  await page.locator('#recovery').waitFor();
  await page.locator('#saved-codes').click();
  await page.waitForURL('**/office.html#/office');
});
