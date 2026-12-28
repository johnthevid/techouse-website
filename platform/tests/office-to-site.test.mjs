import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { credentials, fixture } from './helpers.mjs';
import worker from '../worker.mjs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url);
const { chromium } = require('playwright');

// The back office and the public website share one database. Staff work in one browser and a
// signed-out visitor looks at the public pages in another.
async function twoBrowsers(t, f) {
  await f.login();
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  t.after(() => browser.close());
  const errors = [];
  const open = async (signedIn, viewport) => {
    const context = await browser.newContext({ viewport });
    if (signedIn) {
      const [name, value] = f.getCookie().split('=');
      await context.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
    }
    await context.route('**/*', async (route) => {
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
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => dialog.accept());
    return page;
  };
  const staff = await open(true, { width: 1440, height: 1000 });
  const visitor = await open(false, { width: 1440, height: 1000 });
  return {
    staff,
    visitor,
    errors,
    office: async (route) => {
      await staff.goto(f.env.APP_ORIGIN + '/office.html#' + route);
      await staff.reload();
    },
    visit: async (path) => {
      await visitor.goto(f.env.APP_ORIGIN + path);
      await visitor.reload();
      await visitor.locator('#main').waitFor();
    },
    // Everything the server hands a visitor, whether or not a page shows it.
    sent: async () =>
      (await worker.fetch(new Request(f.env.APP_ORIGIN + '/api/bootstrap.js'), f.env)).text(),
  };
}

test('what staff publish reaches visitors, and drafts do not', async (t) => {
  const f = await fixture(t);
  const { staff, visitor, errors, office, visit, sent } = await twoBrowsers(t, f);
  const saved = () =>
    staff.waitForResponse(
      (r) => r.url().endsWith('/api/admin/content') && r.request().method() === 'PUT' && r.ok(),
    );
  const save = async (button) => {
    await Promise.all([saved(), button.click()]);
    // The screen catches up after the server answers: updates return to the list, the rest say so.
    await staff.waitForFunction(
      () =>
        location.hash === '#/office/posts' ||
        /All changes saved|Saved/.test(
          document.querySelector('[data-view-note]')?.textContent,
        ),
    );
  };

  // Updates: a draft stays private, publishing shows it, moving it back hides it.
  await office('/office/new');
  const postStep = (id) => staff.locator(`#post-form [data-step="${id}"]`).click();
  await postStep('headline');
  await staff.locator('#post-form [name="title"]').fill('Rooftop turnover in Batangas');
  await staff.locator('#post-form [name="summary"]').fill('A short introduction for visitors.');
  await postStep('text');
  await staff.locator('#post-form [name="body"]').fill('The full story for visitors.');
  await postStep('extras');
  await staff.locator('#post-form [name="sample"]').selectOption('false');
  await save(staff.getByRole('button', { name: 'Save draft', exact: true }));
  assert.doesNotMatch(await sent(), /Rooftop turnover/);
  await visit('/updates');
  assert.equal(await visitor.getByText('Rooftop turnover in Batangas').count(), 0);
  const { id } = JSON.parse(
    f.db.prepare('SELECT body FROM content WHERE id=1').get().body,
  ).posts.find((post) => post.title === 'Rooftop turnover in Batangas');
  await office('/office/edit/' + id);
  await save(staff.getByRole('button', { name: 'Publish', exact: true }));
  await visit('/updates');
  await visitor.getByText('Rooftop turnover in Batangas').first().waitFor();
  await visit('/updates/' + id);
  await visitor.getByText('The full story for visitors.').first().waitFor();
  await office('/office/edit/' + id);
  await save(staff.getByRole('button', { name: 'Move to drafts', exact: true }));
  assert.doesNotMatch(await sent(), /Rooftop turnover/);

  // Projects.
  await office('/office/projects');
  await staff.locator('[data-new-project]').click();
  const projectStep = (step) => staff.locator(`#project-editor [data-step="${step}"]`).click();
  await projectStep('basics');
  const field = (name) => staff.locator(`#project-editor [name="${name}"]`);
  await field('title').fill('Laguna rooftop array');
  await field('location').fill('Laguna');
  await field('capacity').fill('12 kWp');
  await field('description').fill('A finished rooftop for visitors to see.');
  await save(staff.locator('[data-save-project-draft]'));
  assert.doesNotMatch(await sent(), /Laguna rooftop array/);
  // A project needs a photo before visitors can see it.
  const photo = Buffer.from(
    await staff.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
      canvas.getContext('2d').fillRect(0, 0, 800, 600);
      return canvas.toDataURL('image/jpeg').split(',')[1];
    }),
    'base64',
  );
  await staff
    .locator('#project-upload')
    .setInputFiles({ name: 'roof.jpg', mimeType: 'image/jpeg', buffer: photo });
  await staff.locator('[data-project-photos] img').first().waitFor({ state: 'attached' });
  await save(staff.locator('[data-publish-project]'));
  assert.match(await sent(), /Laguna rooftop array/);
  await visit('/divisions/solar');
  await visitor.getByText('Laguna rooftop array').first().waitFor({ state: 'attached' });

  // Products.
  await office('/office/products');
  await staff.locator('[data-pick-product="builtin-1"]').click();
  await staff.locator('[data-product-form] [data-step="basics"]').click();
  await staff.locator('[data-product-form] [name="title"]').fill('Visitor test panel');
  await save(staff.locator('[data-publish-product]'));
  await visit('/divisions/solar/products/panels');
  await visitor.getByText('Visitor test panel').locator('visible=true').first().waitFor();
  await office('/office/products');
  await staff.locator('[data-pick-product="builtin-1"]').click();
  await save(staff.locator('[data-save-product-draft]'));
  assert.doesNotMatch(await sent(), /Visitor test panel/);
  await visit('/divisions/solar/products/panels');
  assert.equal(await visitor.getByText('Visitor test panel').count(), 0);

  // Page wording and closing a division page.
  const publish = staff.locator('button[form="website-customizer"][type="submit"]');
  await office('/office/customizer/about');
  const intro = staff.locator('#website-customizer textarea:visible').first();
  await intro.fill('About us, edited by staff');
  await save(publish);
  await visit('/about');
  await visitor.getByText('About us, edited by staff').first().waitFor();
  await office('/office/customizer/divisions');
  await staff.locator('[name="open-elevators"]').uncheck();
  await save(publish);
  assert.match(await sent(), /"closedDivisions":\[[^\]]*"elevators"/);
  await visit('/divisions/elevators');
  const closed = await visitor.locator('#main').innerText();
  await office('/office/customizer/divisions');
  await staff.locator('[name="open-elevators"]').check();
  await save(publish);
  await visit('/divisions/elevators');
  assert.notEqual(await visitor.locator('#main').innerText(), closed);
  assert.deepEqual(errors, []);
});

test('an inquiry and a visit request from the website arrive in the back office', async (t) => {
  const f = await fixture(t);
  const { staff, visitor, errors, office, visit } = await twoBrowsers(t, f);
  await visit('/inquiry?division=solar');
  const form = visitor.locator('#inquiry-form');
  await form.locator('[name="name"]').fill('Visitor <b>Reyes</b>');
  await form.locator('[name="email"]').fill('visitor@example.test');
  await form.locator('[name="phone"]').fill('09171234567');
  await form.locator('[name="location"]').fill('Lipa City');
  await form.locator('[name="requirements"]').fill('A small warehouse extension.');
  await Promise.all([
    visitor.waitForResponse((r) => r.url().endsWith('/api/inquiries') && r.status() < 300),
    form.locator('button[type="submit"]').click(),
  ]);
  await visitor.locator('#modal [data-request-visit]').click();
  const card = visitor.locator('.visit-card');
  await card.waitFor();
  if (!(await card.locator('[data-date]:enabled').count()))
    await card.locator('[data-month="1"]').click();
  await card.locator('[data-date]:enabled').first().click();
  await card.locator('[name="time"]:enabled').first().check();
  await Promise.all([
    visitor.waitForResponse((r) => r.url().endsWith('/api/inquiries/visit') && r.ok()),
    card.locator('[type="submit"]').click(),
  ]);
  const row = f.db.prepare('SELECT id,visit FROM inquiries').get();
  const booked = JSON.parse(row.visit);

  // Home puts it first, Inquiries has the words, Visits has the day.
  await office('/office');
  await staff.locator('[data-home-first]').getByText('Visitor <b>Reyes</b>').first().waitFor();
  await office('/office/inquiries?id=' + row.id);
  await staff.locator('#ix-detail-name').waitFor();
  assert.equal(await staff.locator('#ix-detail-name').textContent(), 'Visitor <b>Reyes</b>');
  await staff.getByText('A small warehouse extension.').first().waitFor();
  await office('/office/calendar');
  const entry = staff.locator(`[data-visit-entry="${row.id}"]`);
  await entry.getByRole('button', { name: 'Confirm visit' }).click();
  await staff.getByText('Visit confirmed. Call or email to tell them.').waitFor();
  assert.ok(JSON.parse(f.db.prepare('SELECT visit FROM inquiries').get().visit).approvedAt);

  // The booked time is no longer offered to other visitors until staff free it up.
  const offered = async () =>
    (await f.request('/api/inquiries/visit?date=' + booked.date)).value.available;
  assert.ok(!(await offered()).includes(booked.time));
  await staff.locator(`.oh-day[data-calendar-date="${booked.date}"]`).click();
  await entry.getByText('confirmed').first().waitFor();
  await entry.getByRole('button', { name: 'Free up this time' }).click();
  await entry.waitFor({ state: 'detached' });
  assert.ok((await offered()).includes(booked.time));
  assert.deepEqual(errors, []);
});

test('contact details and panel photos reach visitors, and time running out keeps typed words', async (t) => {
  const f = await fixture(t);
  const { staff, visitor, errors, office, visit } = await twoBrowsers(t, f);
  await staff.clock.install();
  await office('/office/contact');
  const unlock = async () => {
    await staff.locator('[data-settings-unlock]').click();
    await staff.locator('#settings-unlock-password').fill(credentials.password);
    await staff.getByRole('button', { name: 'Unlock', exact: true }).click();
    await staff.locator('#settings-unlock-dialog').waitFor({ state: 'hidden' });
  };
  const phone = staff.locator('#public-contact-phone');
  await unlock();
  await phone.fill('+63 900 000 0042');
  await staff.clock.fastForward(601000);
  await staff.getByText('Your 10 minutes are up.').waitFor();
  assert.equal(await phone.isDisabled(), true);
  assert.equal(await phone.inputValue(), '+63 900 000 0042');
  await staff.clock.setSystemTime(Date.now());
  await unlock();
  assert.equal(await phone.inputValue(), '+63 900 000 0042');
  await Promise.all([
    staff.waitForResponse((r) => r.request().method() === 'PUT' && r.ok()),
    staff.getByRole('button', { name: 'Save contact details' }).click(),
  ]);
  await visit('/about');
  assert.ok(await visitor.locator('a[href="tel:+639000000042"]').count());

  await office('/office/customizer/solar');
  await staff.locator('[data-customizer-section="banners"]').click();
  const before = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).images
    ?.solar;
  const photo = Buffer.from(
    await staff.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 600 });
      canvas.getContext('2d').fillRect(0, 0, 800, 600);
      return canvas.toDataURL('image/jpeg').split(',')[1];
    }),
    'base64',
  );
  await staff
    .locator('[data-banner-upload="solar"]')
    .setInputFiles({ name: 'panel.jpg', mimeType: 'image/jpeg', buffer: photo });
  await staff.getByText('Not saved yet.').waitFor();
  await Promise.all([
    staff.waitForResponse((r) => r.request().method() === 'PUT' && r.ok()),
    staff.locator('button[form="website-customizer"][type="submit"]').click(),
  ]);
  const image = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).images
    .solar;
  assert.notEqual(image, before);
  await visit('/');
  const shown = visitor.locator('[data-banner="solar"] img').first();
  await shown.waitFor({ state: 'attached' });
  assert.ok((await shown.getAttribute('src')).endsWith(image));
  assert.deepEqual(errors, []);
});

test('words typed by staff survive a colleague, a slow photo and an ended sign-in', async (t) => {
  const f = await fixture(t);
  const { staff, errors, office, sent } = await twoBrowsers(t, f);
  f.db
    .prepare(
      'INSERT INTO inquiries(id,created,updated,seen,status,division,name,email,location,requirements) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .run('TH-NOTE', Date.now(), Date.now(), Date.now(), 'new', 'solar', 'Note test', 'note@example.test', 'Pasig', 'Roof.');
  const note = () => f.db.prepare("SELECT note FROM inquiries WHERE id='TH-NOTE'").get().note;

  // Opened but still New: Home keeps it in view.
  await office('/office');
  await staff.locator('[data-home-first]').getByText('Note test').waitFor();

  // A colleague's note is never overwritten by the one that saves itself.
  await office('/office/inquiries?id=TH-NOTE');
  const box = staff.locator('#ix-note-text');
  await box.waitFor();
  f.db.prepare("UPDATE inquiries SET note='Colleague: called at 9.' WHERE id='TH-NOTE'").run();
  await box.fill('Mine: quote sent.');
  await staff.getByText('A colleague changed this note too.').waitFor();
  assert.equal(note(), 'Colleague: called at 9.');
  assert.equal(await box.inputValue(), 'Colleague: called at 9.\n\nMine: quote sent.');
  await box.press('End');
  await box.pressSequentially(' Done.');
  await staff.getByText('Note saved.').waitFor();
  assert.equal(note(), 'Colleague: called at 9.\n\nMine: quote sent. Done.');

  // New projects are real work unless staff say otherwise.
  await office('/office/projects');
  await staff.locator('[data-new-project]').click();
  assert.equal(await staff.locator('#project-editor [name="sample"]').isChecked(), false);

  // Publish waits for a photo that is still being prepared.
  await office('/office/products');
  await staff.locator('[data-pick-product="builtin-1"]').click();
  await staff.locator('[data-product-form] [data-step="photo"]').click();
  await staff.evaluate(() => {
    const real = HTMLCanvasElement.prototype.toDataURL;
    const bitmap = window.createImageBitmap;
    window.createImageBitmap = async (...args) => {
      await new Promise((done) => setTimeout(done, 1500));
      return bitmap(...args);
    };
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise((done) => setTimeout(done, 1500));
      return decode.call(this);
    };
    window.testPhoto = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 700, height: 500 });
      canvas.getContext('2d').fillRect(0, 0, 700, 500);
      return real.call(canvas, 'image/jpeg').split(',')[1];
    };
  });
  const photo = Buffer.from(await staff.evaluate(() => window.testPhoto()), 'base64');
  await staff
    .locator('[data-product-image]')
    .setInputFiles({ name: 'panel.jpg', mimeType: 'image/jpeg', buffer: photo });
  await Promise.all([
    staff.waitForResponse((r) => r.request().method() === 'PUT' && r.ok()),
    staff.locator('[data-publish-product]').click(),
  ]);
  await staff.getByText('Saved “').first().waitFor();
  const products = JSON.parse(f.db.prepare('SELECT body FROM content WHERE id=1').get().body).products;
  assert.match(products.find((p) => p.id === 'builtin-1').image, /^\/media\//);

  // The sign-in ends while an update is being written, then starts again in another tab.
  await office('/office/new');
  await staff.locator('#post-form [data-step="headline"]').click();
  await staff.locator('#post-form [name="title"]').fill('Written before signing out');
  await staff.locator('#post-form [name="summary"]').fill('Still here.');
  await staff.locator('#post-form [data-step="text"]').click();
  await staff.locator('#post-form [name="body"]').fill('Nothing is lost.');
  const active = f.db.prepare('SELECT * FROM sessions').get();
  f.db.prepare('UPDATE sessions SET expires=1').run();
  await staff.getByRole('button', { name: 'Publish', exact: true }).click();
  await staff.locator('#sign-in-again[open]').waitFor();
  assert.equal(await staff.locator('#post-form [name="body"]').inputValue(), 'Nothing is lost.');
  await staff.getByRole('button', { name: 'Not now' }).click();
  f.db.prepare('UPDATE sessions SET expires=?,csrf=?').run(active.expires, 'a'.repeat(64));
  await staff.getByRole('button', { name: 'Publish', exact: true }).click();
  await staff.waitForURL('**#/office/posts');
  assert.match(await sent(), /Written before signing out/);

  // Messages stay readable at night.
  await office('/office/settings');
  await staff.locator('[data-look-choice="night"]').click();
  const [ink, page] = await staff
    .locator('#toast')
    .evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  assert.deepEqual([ink, page], ['rgb(20, 33, 48)', 'rgb(241, 245, 247)']);
  assert.deepEqual(errors, []);
});

test('staff who are not administrators are not offered what only an administrator may do', async (t) => {
  const f = await fixture(t);
  const { staff, errors, office } = await twoBrowsers(t, f);
  f.db
    .prepare(
      'INSERT INTO inquiries(id,created,updated,seen,status,division,name,email,location,requirements) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .run('TH-ROLE', Date.now(), Date.now(), Date.now(), 'new', 'solar', 'Role test', 'role@example.test', 'Pasig', 'Roof.');
  const remove = staff.locator('[data-delete-stored-inquiry]');
  await office('/office/inquiries?id=TH-ROLE');
  await staff.locator('#ix-detail-name').waitFor();
  assert.equal(await remove.count(), 1);

  f.db.prepare("UPDATE user_profiles SET role='staff'").run();
  await office('/office/inquiries?id=TH-ROLE');
  await staff.locator('#ix-detail-name').waitFor();
  assert.equal(await remove.count(), 0);
  for (const route of ['/office/contact', '/office/customizer/maps']) {
    await office(route);
    await staff.getByText('Only a system administrator can change these.').waitFor();
    assert.equal(await staff.locator('[data-settings-unlock]').count(), 0);
    assert.ok(await staff.locator('.settings-lock-fields input').first().isDisabled());
  }
  assert.equal(await staff.locator('[data-sensitive-save]:visible').count(), 0);
  await staff.locator('[data-ask-tip]').click();
  await staff.locator('[data-helper="all"]').click();
  assert.equal(await staff.locator('[data-guide="contact"], [data-guide="inquiry-delete"]').count(), 0);
  await office('/office/settings');
  await staff.getByText('Your password', { exact: true }).waitFor();
  assert.equal(await staff.locator('a[href="/admin#security-email"], a[href="/admin#security-verification"]').count(), 0);
  await staff.goto(f.env.APP_ORIGIN + '/admin#security-email');
  await staff.locator('#security-tab-password:visible').waitFor();
  for (const name of ['accounts', 'email', 'verification'])
    assert.ok(await staff.locator('#security-tab-' + name).isHidden());
  assert.deepEqual(errors, []);
});
