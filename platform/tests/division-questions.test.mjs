import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fixture } from './helpers.mjs';
import worker from '../worker.mjs';
import { parseDetails } from '../insights.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const inquiry = (extra = {}) => ({
  name: 'Maria Santos',
  email: 'maria@example.com',
  division: 'elevators',
  location: 'Makati · Metro Manila',
  requirements: 'A bed elevator for our clinic building.',
  ...extra,
});

test('division questions: the server keeps only known answers and stores them per inquiry', async (t) => {
  assert.equal(parseDetails('construction', { roofType: 'metal' }, fail), null);
  assert.deepEqual(parseDetails('solar', { roofType: 'metal', service: 'install' }, fail), {
    roofType: 'metal',
  });
  assert.equal(parseDetails('solar', { roofType: 'thatch' }, fail), null);
  assert.deepEqual(
    parseDetails(
      'elevators',
      {
        service: 'install',
        floors: 6,
        capacity: '1600',
        item: 'bed',
        doors: '2-opposite',
        building: 'castle',
        floors2: 3,
      },
      fail,
    ),
    { service: 'install', capacity: '1600', item: 'bed', doors: '2-opposite', floors: 6 },
  );
  assert.equal(parseDetails('elevators', { floors: 1 }, fail), null);
  assert.equal(parseDetails('elevators', { floors: '6' }, fail), null);
  assert.throws(
    () => parseDetails('elevators', { part: 'x'.repeat(201) }, fail),
    (e) => e.status === 400,
  );

  const f = await fixture(t);
  const sent = await f.request(
    '/api/inquiries',
    'POST',
    inquiry({ details: { service: 'parts', brand: 'hitachi', part: 'Main control board' } }),
  );
  assert.equal(sent.status, 201);
  const roof = await f.request(
    '/api/inquiries',
    'POST',
    inquiry({ email: 'r@example.com', division: 'solar', details: { roofType: 'tile' } }),
  );
  assert.equal(roof.status, 201);
  await f.login();
  const list = (await f.request('/api/admin/inquiries')).value.inquiries;
  assert.deepEqual(list.find((q) => q.id === sent.value.id).details, {
    service: 'parts',
    brand: 'hitachi',
    part: 'Main control board',
  });
  assert.deepEqual(list.find((q) => q.id === roof.value.id).details, { roofType: 'tile' });
  const updated = await f.request('/api/admin/inquiries/update', 'POST', {
    id: roof.value.id,
    status: 'contacted',
  });
  assert.deepEqual(updated.value.inquiry.details, { roofType: 'tile' });
  assert.equal(
    (await f.request('/api/admin/inquiries/delete', 'POST', { id: sent.value.id })).status,
    200,
  );
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM inquiry_details').get().n, 1);

  // Closed division pages are a validated setting.
  const snapshot = await f.request('/api/admin/content');
  const body = structuredClone(snapshot.value.content);
  for (const bad of [['castle'], 'development', ['development', 'development']]) {
    body.settings = { closedDivisions: bad };
    assert.equal(
      (
        await f.request('/api/admin/content', 'PUT', {
          content: body,
          version: snapshot.value.version,
        })
      ).status,
      400,
    );
  }
  body.settings = { closedDivisions: [] };
  assert.equal(
    (
      await f.request('/api/admin/content', 'PUT', {
        content: body,
        version: snapshot.value.version,
      })
    ).status,
    200,
  );
});

async function open(t, f) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (!req.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
    const res = await worker.fetch(
      new Request(req.url(), {
        method: req.method(),
        headers: await req.allHeaders(),
        ...(req.postDataBuffer() ? { body: req.postDataBuffer() } : {}),
      }),
      f.env,
    );
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    });
  });
  return { page, errors, context };
}

test('elevator planner: two steps, a layout per service, answers carried to the inquiry', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/elevators');
  await page.waitForSelector('#elevator-start [data-ev-plan]');
  // Step 1 offers four services; step 2 is locked until one is chosen.
  assert.equal(await page.locator('.ev-service').count(), 4);
  assert.equal(await page.locator('.ev-progress [data-go-step="2"]').isDisabled(), true);
  assert.equal(await page.locator('[data-step-panel="2"]').isVisible(), false);

  // Each service opens in Simple mode: two or three plain questions.
  await page.locator('.ev-service[data-service="install"]').click();
  const visibleRows = () => page.locator('[data-ev-form="install"] .ev-row:visible').count();
  assert.equal(await visibleRows(), 3);
  assert.equal(
    await page.locator('[data-ev-form="install"] [data-q="floors"] label').innerText(),
    'How many floors?',
  );
  // Detailed adds the rest in the same ledger; an answer given in Simple stays.
  await page.locator('[data-ev-form="install"] label[data-value="residential"]').click();
  await page.locator('.ev-mode [data-mode="detailed"]').click();
  assert.equal(await visibleRows(), 9);
  assert.equal(
    await page.locator('[data-ev-form="install"] input[value="residential"]').isChecked(),
    true,
  );
  // "What is a machine room?" explains itself on tap.
  const tip = page.locator('[data-ev-form="install"] [data-q="machineRoom"] .ev-tip');
  assert.equal(await tip.locator('.ev-tip-text').isVisible(), false);
  await tip.locator('.ev-tip-button').click();
  assert.equal(await tip.locator('.ev-tip-text').isVisible(), true);
  assert.match(await tip.locator('.ev-tip-text').textContent(), /room, usually on the roof/);
  await page.keyboard.press('Escape');
  await page.mouse.move(0, 0);
  assert.equal(await tip.locator('.ev-tip-text').isVisible(), false);
  await page.locator('[data-step-panel="2"] [data-go-step="1"]').click();

  // Parts: the 7-day promise and text fields.
  await page.locator('.ev-service[data-service="parts"]').click();
  assert.equal(await page.locator('[data-ev-form="parts"]').isVisible(), true);
  assert.match(
    await page.locator('[data-ev-form="parts"] .ev-promise').textContent(),
    /as little as 7 days/,
  );
  assert.equal(await page.locator('[data-ev-form="install"]').isVisible(), false);
  // Maintenance: a stopped elevator shows the call-now note.
  await page.locator('[data-step-panel="2"] [data-go-step="1"]').click();
  await page.locator('.ev-service[data-service="maintenance"]').click();
  assert.equal(await page.locator('[data-urgent]').isVisible(), false);
  await page.locator('[data-ev-form="maintenance"] label[data-value="stopped"]').click();
  assert.equal(await page.locator('[data-urgent]').isVisible(), true);
  assert.match(
    await page.locator('[data-ev-form="maintenance"] [data-q="floors"] label').textContent(),
    /does it serve/,
  );

  // New installation: the spec sheet, including machine room or machine-room-less.
  await page.locator('[data-step-panel="2"] [data-go-step="1"]').click();
  await page.locator('.ev-service[data-service="install"]').click();
  const form = page.locator('[data-ev-form="install"]');
  await form.locator('[data-q="building"] label[data-value="commercial"]').click();
  await form.locator('[data-q="elevatorType"] label[data-value="bed"]').click();
  await form.locator('#ev-install-floors').fill('5');
  await form.locator('[data-q="floors"] [data-step="1"]').click();
  await form.locator('[data-q="capacity"] label[data-value="1600"]').click();
  await form.locator('[data-q="item"] label[data-value="bed"]').click();
  await form.locator('[data-q="doors"] label[data-value="2-opposite"]').click();
  await form.locator('[data-q="machineRoom"] label[data-value="without"]').click();
  await form.locator('[data-q="shaft"] label[data-value="building"]').click();
  await form.locator('[data-q="timeline"] label[data-value="6m"]').click();
  const summary = await page.locator('.ev-summary').textContent();
  assert.match(summary, /Machine roomMachine-room-less/);
  assert.match(summary, /Floors served6 floors/);
  await page.locator('[data-send]').click();

  // The inquiry shows the answers with a way back; the size field gives way to them.
  await page.waitForSelector('#inquiry-form .inquiry-elevator:not([hidden]) dl');
  assert.match(await page.locator('.inquiry-elevator').textContent(), /Elevator typeHospital bed/);
  assert.equal(await page.locator('#inquiry-capacity').isVisible(), false);
  assert.match(
    await page.inputValue('#inquiry-requirements'),
    /new elevator installation for a commercial building with 6 floors/,
  );
  // Solar asks for the roof type instead; other divisions ask neither.
  await page.selectOption('#inquiry-division', 'solar');
  assert.equal(await page.locator('#inquiry-roof').isVisible(), true);
  assert.equal(await page.locator('.inquiry-elevator').isVisible(), false);
  await page.selectOption('#inquiry-division', 'construction');
  assert.equal(await page.locator('#inquiry-roof').isVisible(), false);
  await page.selectOption('#inquiry-division', 'elevators');
  // The untouched starting sentence was cleared when the visitor left Elevators.
  assert.equal(await page.inputValue('#inquiry-requirements'), '');
  await page.fill('#inquiry-requirements', 'A bed elevator for our clinic building.');
  await page.fill('#inquiry-name', 'Maria Santos');
  await page.fill('#inquiry-email', 'maria@example.com');
  await page.fill('#inquiry-location', 'Makati · Metro Manila');
  const answer = page.waitForResponse((r) => r.url().endsWith('/api/inquiries'));
  await page.locator('#inquiry-form [type="submit"]').click();
  assert.equal((await answer).status(), 201);
  await page.waitForSelector('.success');
  const row = f.db.prepare('SELECT data FROM inquiry_details').get();
  assert.deepEqual(JSON.parse(row.data), {
    service: 'install',
    building: 'commercial',
    elevatorType: 'bed',
    capacity: '1600',
    item: 'bed',
    doors: '2-opposite',
    machineRoom: 'without',
    shaft: 'building',
    timeline: '6m',
    floors: 6,
  });

  // Staff see the answers in the inbox.
  await f.login();
  const [name, value] = f.getCookie().split('=');
  await page.context().addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
  const id = f.db.prepare('SELECT inquiry_id FROM inquiry_details').get().inquiry_id;
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/inquiries?id=' + encodeURIComponent(id));
  await page.waitForSelector('.ix-facts');
  const facts = await page.locator('.ix-facts').first().textContent();
  assert.match(facts, /Service neededNew installation/);
  assert.match(facts, /Machine roomMachine-room-less/);
  assert.match(facts, /Car entrancesTwo, front and back/);
  assert.deepEqual(errors, []);
});

test('elevator page: types and services share one tabbed section, brands close it', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/elevators');
  await page.waitForSelector('#elevator-range');
  assert.match(
    await page.locator('#elevator-range > .section-heading h2').textContent(),
    /Every elevator,\s*every service\./,
  );
  const typesTab = page.locator('#ev-tab-types');
  const servicesTab = page.locator('#ev-tab-services');
  assert.equal(await typesTab.getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#ev-panel-services').isVisible(), false);
  for (const [tab, id, count] of [
    [typesTab, 'types', 7],
    [servicesTab, 'services', 4],
  ]) {
    await tab.click();
    const show = page.locator(`[data-ev-slides="${id}"]`);
    assert.equal(await show.isVisible(), true);
    assert.equal(await show.locator('[data-slide]').count(), count);
    assert.equal(await show.locator('.ev-slide-photo').count(), count);
    for (let i = 0; i < count; i++) {
      await show.locator(`[data-slide-go="${i}"]`).click();
      await show.locator(`[data-slide-art="${i}"] img`).evaluate((img) => img.decode());
    }
    await show.locator('[data-slide-go="0"]').click();
    await show.locator('[data-slide-next]').click();
    assert.equal(await show.locator('[data-slide-number]').textContent(), '2');
    await show.locator(`[data-slide-go="${count - 1}"]`).click();
    await show.locator('[data-slide-next]').click();
    assert.equal(await show.locator('[data-slide-number]').textContent(), '1');
  }
  // Arrow keys move between the tabs.
  await servicesTab.focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await typesTab.getAttribute('aria-selected'), 'true');
  // Brands sit at the bottom of the section.
  assert.deepEqual(await page.locator('#elevator-range .ev-brand-name').allTextContents(), [
    'Hitachi',
    'EPSS',
    'Shanghai Mitsubishi',
  ]);
  // A service slide opens the planner on that service.
  await servicesTab.click();
  await page.locator('[data-ev-slides="services"] [data-slide-go="3"]').click();
  await page.locator('[data-ev-slides="services"] [data-start-service="parts"]').click();
  assert.equal(await page.locator('[data-ev-form="parts"]').isVisible(), true);
  assert.deepEqual(errors, []);
});

test('elevator photos: staff upload one per type and it replaces the default photo', async (t) => {
  const f = await fixture(t);
  await f.login();
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const snapshot = await f.request('/api/admin/content');
  const body = structuredClone(snapshot.value.content);
  body.images = { ...body.images, 'elevator-castle': png };
  assert.equal(
    (
      await f.request('/api/admin/content', 'PUT', {
        content: body,
        version: snapshot.value.version,
      })
    ).status,
    400,
  );
  body.images = { ...snapshot.value.content.images, 'elevator-bed': png, 'brand-epss': png };
  assert.equal(
    (
      await f.request('/api/admin/content', 'PUT', {
        content: body,
        version: snapshot.value.version,
      })
    ).status,
    200,
  );
  const { page, errors, context } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/elevators');
  await page.waitForSelector('[data-ev-slides="types"]');
  const photo = page.locator('[data-ev-slides="types"] [data-slide-art="2"] img.ev-slide-photo');
  assert.equal(await photo.count(), 1);
  assert.equal(await photo.getAttribute('alt'), 'Hospital bed elevator');
  assert.equal(
    await page.locator('[data-ev-slides="types"] [data-slide-art="0"] img').getAttribute('src'),
    'assets/elevator-photos/passenger.webp',
  );
  // An uploaded brand logo replaces the name; the others keep their names.
  assert.equal(await page.locator('#elevator-brands img.ev-brand-logo[alt="EPSS"]').count(), 1);
  assert.deepEqual(await page.locator('#elevator-brands .ev-brand-name').allTextContents(), [
    'Hitachi',
    'Shanghai Mitsubishi',
  ]);
  // The back office offers an upload for each elevator type.
  const [name, value] = f.getCookie().split('=');
  await context.addCookies([{ name, value, url: f.env.APP_ORIGIN }]);
  await page.goto(f.env.APP_ORIGIN + '/office.html#/office/customizer/elevators');
  await page.locator('[data-customizer-section="elevator-photos"]').click();
  assert.equal(
    await page.locator('#customizer-elevator-photos [data-banner-upload^="elevator-"]').count(),
    7,
  );
  assert.equal(
    await page
      .locator('#customizer-elevator-photos [data-banner-upload^="brand-"][data-format="png"]')
      .count(),
    3,
  );
  // The picker shows each slot's status and opens one editor at a time.
  assert.match(
    await page.locator('[data-photo-select="elevator-bed"]').textContent(),
    /Your photo/,
  );
  assert.match(
    await page.locator('[data-photo-select="elevator-home"]').textContent(),
    /Default photo/,
  );
  await page.locator('[data-photo-select="brand-hitachi"]').click();
  assert.equal(await page.locator('[data-photo-editor="brand-hitachi"]').isVisible(), true);
  assert.equal(await page.locator('[data-photo-editor="elevator-passenger"]').isVisible(), false);
  assert.match(
    await page.locator('.preview-panel-heading h3').textContent(),
    /Elevators page: Hitachi/,
  );
  // The back office has no transition animations.
  assert.equal(
    await page
      .locator('.photo-pick')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration),
    '0s',
  );
  assert.deepEqual(errors, []);
});

test('homepage news ticker: latest published updates between the logo and the actions', async (t) => {
  const f = await fixture(t);
  await f.login();
  const snapshot = await f.request('/api/admin/content');
  const body = structuredClone(snapshot.value.content);
  body.posts = [
    {
      id: 'hitachi-makati',
      title: 'Three Hitachi elevators for Makati',
      summary: 'News.',
      body: 'News.',
      division: 'elevators',
      status: 'published',
      sample: false,
      cover: 'architecture.jpg',
      createdAt: '2026-12-09T12:00:00+08:00',
      updatedAt: '2026-12-15T09:00:00+08:00',
    },
    {
      id: 'draft-one',
      title: 'Draft only',
      summary: 'Draft.',
      body: 'Draft.',
      division: 'solar',
      status: 'draft',
      sample: false,
      cover: 'architecture.jpg',
    },
  ];
  assert.equal(
    (
      await f.request('/api/admin/content', 'PUT', {
        content: body,
        version: snapshot.value.version,
      })
    ).status,
    200,
  );
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/');
  await page.waitForSelector('.banner-nav.has-news .news-ticker');
  const links = page.locator('.news-ticker-list:not([aria-hidden]) li:not([aria-hidden]) a');
  assert.equal(await links.count(), 1);
  // The post's own date, not its last edit or any other date.
  assert.match(await links.first().textContent(), /^Dec 9\s*Three Hitachi elevators for Makati$/);
  // One post still fills the strip: each half of the loop repeats it six times.
  assert.deepEqual(
    await page
      .locator('.news-ticker-list')
      .evaluateAll((lists) => lists.map((l) => l.children.length)),
    [6, 6],
  );
  // This browser asks for reduced motion: the strip stands still, shows the headline once and
  // scrolls sideways instead.
  assert.equal(
    await page.locator('.news-ticker-track').evaluate((el) => getComputedStyle(el).animationName),
    'none',
  );
  assert.equal(await page.locator('.news-ticker li:visible').count(), 1);
  assert.equal(
    await page.locator('.news-ticker').evaluate((el) => getComputedStyle(el).overflowX),
    'auto',
  );
  // The repeats are tabbed past; only the first copy is a link for keyboards.
  assert.equal(await page.locator('.news-ticker a:not([tabindex="-1"])').count(), 1);
  assert.equal(await links.first().getAttribute('href'), '/updates/hitachi-makati');
  // 60% white, so it informs without competing with the header actions.
  assert.equal(
    await links.first().evaluate((a) => getComputedStyle(a).color),
    'rgba(255, 255, 255, 0.6)',
  );
  // The post page shows the same post date.
  await page.goto(f.env.APP_ORIGIN + '/updates/hitachi-makati');
  await page.waitForSelector('.article .post-meta');
  assert.match(await page.locator('.article .post-meta').textContent(), /Dec 9, 2026/);
  assert.deepEqual(errors, []);
});

test('division pages: Real estate development starts closed and staff can open it', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/development');
  await page.waitForSelector('.division-coming-soon');
  assert.match(await page.locator('h1').textContent(), /coming soon/);
  // Links stay visible but explain instead of opening the page.
  await page.goto(f.env.APP_ORIGIN + '/#/divisions');
  const link = page.locator('main a[href="/divisions/development"]').first();
  assert.equal(await link.getAttribute('aria-disabled'), 'true');
  await link.click({ force: true });
  assert.match(await page.locator('#toast').textContent(), /coming soon/);
  assert.match(page.url(), /\/divisions$/);
  // Other division pages are unaffected.
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/elevators');
  await page.waitForSelector('#elevator-start');

  // Staff open the page from Website customizer → Division pages.
  await f.login();
  const snapshot = await f.request('/api/admin/content');
  const body = structuredClone(snapshot.value.content);
  body.settings = { closedDivisions: [] };
  assert.equal(
    (
      await f.request('/api/admin/content', 'PUT', {
        content: body,
        version: snapshot.value.version,
      })
    ).status,
    200,
  );
  await page.goto(f.env.APP_ORIGIN + '/');
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/development');
  await page.waitForSelector('#development-start');
  assert.equal(await page.locator('.division-coming-soon').count(), 0);
  assert.deepEqual(errors, []);
});

test('division pages: own call to action in the header and section bar; menu on narrow screens', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.goto(f.env.APP_ORIGIN + '/');
  assert.match(await page.locator('.banner-prefabrication .banner-background img').first().getAttribute('src'), /prefab-homes\.webp/);
  for (const route of ['/divisions', '/divisions/prefabrication', '/divisions/solar/products/panels']) {
    await page.goto(f.env.APP_ORIGIN + '/#' + route);
    const menu = page.getByRole('button', { name: 'Open menu' });
    await menu.waitFor();
    const nav = page.locator('#site-nav');
    assert.equal(await nav.isVisible(), false);
    await menu.click();
    assert.equal(await nav.isVisible(), true);
    assert.equal(await nav.getByRole('link', { name: 'Our divisions' }).evaluate((link) => link === document.activeElement), true);
    await page.keyboard.press('Escape');
    assert.equal(await nav.isVisible(), false);
    assert.equal(await menu.evaluate((button) => button === document.activeElement), true);
  }
  for (const [id, label] of [
    ['construction', 'Let’s start building'],
    ['prefabrication', 'Let’s start forming'],
    ['elevators', 'Let’s start elevating'],
  ]) {
    await page.goto(f.env.APP_ORIGIN + '/#/divisions/' + id);
    await page.waitForSelector('.construction-subnav .division-subnav-cta', { state: 'attached' });
    const header = page.locator('#header .nav-actions a.button');
    const actions = await page.locator('#header .nav-actions > :is(.header-call, .button, .menu-button)').evaluateAll(
      (controls) => controls.map((control) => {
        const rect = control.getBoundingClientRect();
        return { top: rect.top, height: rect.height };
      }).filter(({ height }) => height),
    );
    assert.equal(actions.length, 3);
    assert.ok(actions.every(({ top, height }) => top === actions[0].top && height === 44));
    assert.match(await header.textContent(), new RegExp(label));
    assert.equal(await header.getAttribute('href'), '/inquiry?division=' + id);
    const bar = page.locator('.construction-subnav .division-subnav-cta');
    assert.equal(await bar.getAttribute('href'), '/inquiry?division=' + id);
    // The bar button appears once the header's button has scrolled away.
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await bar.waitFor({ state: 'hidden' });
    await page.evaluate(() => scrollTo(0, 2000));
    await page.waitForFunction(() =>
      document.querySelector('.construction-subnav').classList.contains('has-cta'),
    );
  }
  // Narrow screens: a menu button names the section and opens the links as a list.
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto(f.env.APP_ORIGIN + '/');
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/construction');
  const toggle = page.locator('.division-subnav-toggle');
  await toggle.waitFor();
  assert.equal(await page.locator('.division-subnav-links a').first().isVisible(), false);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.division-subnav-links a').first().isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  // Phones have no section bar: the pages are short and Menu is in the bottom bar.
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.division-subnav').isVisible(), false);
  for (const id of ['', '/construction', '/elevators']) {
    await page.goto(f.env.APP_ORIGIN + '/#/divisions' + id);
    await page.locator(id ? `[data-division-page="${id.slice(1)}"]` : '.division-directory').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    // Phones: Call sits at the top right of the header and Menu is in the bottom bar.
    assert.equal(await page.locator('#header .menu-button').isVisible(), false);
    assert.equal(await page.locator('#header .page-header-call').isVisible(), true);
    await page.locator('.page-action-menu').click();
    // The four open divisions are photo links; the page being read is marked.
    const divisions = page.locator('.page-menu-sheet .pm-tile');
    assert.equal(await divisions.count(), 5);
    assert.equal(await page.locator('.page-menu-sheet a.pm-tile').count(), 4);
    assert.deepEqual(
      await divisions.evaluateAll((tiles) =>
        tiles.filter((tile) => tile.getAttribute('aria-current') === 'page').map((tile) => tile.getAttribute('href')),
      ),
      id ? ['/divisions' + id] : [],
    );
    await page.keyboard.press('Escape');
    await page.locator('.page-menu-sheet').waitFor({ state: 'hidden' });
    if (!id) {
      // Phones: photo boxes, the icon left of the division name, a closed division says so.
      const boxes = page.locator('.division-directory > .directory-card');
      assert.equal(await page.locator('.directory-projects').isVisible(), false);
      assert.equal(await page.locator('.breadcrumb').isVisible(), false);
      const seen = await boxes.evaluateAll((cards) =>
        cards
          .filter((card) => card.getClientRects().length)
          .map((card) => {
            const box = card.getBoundingClientRect();
            const icon = card.querySelector('.directory-box-copy > svg').getBoundingClientRect();
            const name = card.querySelector('.directory-box-copy strong').getBoundingClientRect();
            const photo = card.querySelector('.directory-image img').getBoundingClientRect();
            return {
              href: card.getAttribute('href'),
              top: box.top,
              left: box.left,
              text: card.querySelector('.directory-box-copy').textContent.trim(),
              wide: box.width > 300,
              iconLeft: icon.right <= name.left && icon.top < name.bottom && icon.bottom > name.top,
              filled: photo.width === box.width && photo.height === box.height,
            };
          })
          .sort((x, y) => x.top - y.top || x.left - y.left),
      );
      assert.deepEqual(
        seen.map(({ href, wide }) => [href, wide]),
        [
          ['/divisions/solar', true],
          ['/divisions/construction', false],
          ['/divisions/prefabrication', false],
          ['/divisions/elevators', true],
          ['/divisions/development', false],
          ['/partnership', false],
        ],
      );
      assert.ok(seen.every(({ iconLeft, filled }) => iconLeft && filled));
      assert.match(seen[4].text, /Coming soon/);
      assert.match(seen[5].text, /Refer and earn 3%/);
      // Larger screens keep the solar projects card.
      await page.setViewportSize({ width: 1000, height: 900 });
      const solarProjects = page.locator('.directory-projects');
      assert.equal(await solarProjects.isVisible(), true);
      assert.equal(await page.locator('.directory-refer').isVisible(), false);
      assert.equal(await solarProjects.getAttribute('href'), '/divisions/solar?section=projects');
      assert.equal(await solarProjects.locator('.directory-projects-intro svg').count(), 1);
      assert.equal(await solarProjects.locator('.directory-projects-intro').textContent(), '');
      await page.setViewportSize({ width: 390, height: 844 });
    }
  }
  assert.deepEqual(errors, []);
});

test('prefab shows the supplier imagery and keeps the interactive module on desktop and mobile', async (t) => {
  const f = await fixture(t);
  const { page, errors } = await open(t, f);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(f.env.APP_ORIGIN + '/#/divisions/prefabrication');
  const hero = page.locator('.prefab-cover-image img');
  assert.match(await hero.getAttribute('src'), /prefab-homes\.webp$/);
  await hero.evaluate((img) => img.decode());
  const canvas = page.locator('[data-module-3d] canvas');
  await canvas.waitFor();
  const stack = page.getByRole('button', { name: 'Stack to 3 storeys' });
  await stack.click();
  assert.equal(await page.locator('[data-m3d-stack]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.prefab-module-specs dt').count(), 8);
  assert.equal(await page.locator('.prefab-supplier-figure figcaption').count(), 0);
  await page.locator('.prefab-supplier-figure img').evaluate((img) => {
    img.loading = 'eager';
    return img.decode();
  });
  await page.setViewportSize({ width: 3072, height: 1080 });
  const wide = await page.locator('.prefab-content').boundingBox();
  assert.equal(wide.width, 1280);
  assert.equal(wide.x, (3072 - 1280) / 2);
  assert.equal(await page.locator('.cover-copy h1').evaluate((h) => getComputedStyle(h).fontSize), '84px');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  // Phones: their own drawing keeps the storeys chosen on the larger screen, with a button for each.
  const storeys = (n) => page.locator(`[data-m3d-storeys="${n}"]`);
  assert.equal(await page.locator('[data-m3d-stack]').isVisible(), false);
  assert.equal(await page.locator('.m3d-stage').count(), 1);
  assert.equal(await storeys(3).getAttribute('aria-pressed'), 'true');
  const drawing = () => canvas.evaluate((c) => c.toDataURL());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const three = await drawing();
  await page.waitForTimeout(300);
  assert.equal(await drawing(), three, 'no automatic turning under reduced motion');
  await storeys(1).click();
  assert.equal(await storeys(1).getAttribute('aria-pressed'), 'true');
  assert.equal(await storeys(3).getAttribute('aria-pressed'), 'false');
  const one = await drawing();
  assert.notEqual(one, three);
  await canvas.press('ArrowRight');
  const keyed = await drawing();
  assert.notEqual(keyed, one, 'arrow keys turn the model');
  await canvas.scrollIntoViewIfNeeded();
  const at = await canvas.boundingBox();
  await page.mouse.move(at.x + 100, at.y + 100);
  await page.mouse.down();
  await page.mouse.move(at.x + 200, at.y + 100, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await drawing(), keyed, 'a drag turns the model');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await canvas.scrollIntoViewIfNeeded();
  const before = await drawing();
  await page.waitForTimeout(500);
  assert.notEqual(await drawing(), before, 'the model turns by itself');
  // One page without tabs: every part follows the one before, and nothing is inert.
  assert.equal(await page.getByRole('tab').count(), 0);
  const tops = await page.evaluate(() =>
    ['#prefab-specs', '#prefab-made', '#prefab-uses', '#prefab-delivery', '.construction-brief', '.division-next'].map(
      (part) => document.querySelector(part).getBoundingClientRect(),
    ).map(({ top, left, width }) => ({ top, left, width })),
  );
  assert.ok(tops.every(({ top }, i) => !i || top > tops[i - 1].top), 'sections run down the page');
  assert.ok(tops.every(({ left, width }) => left >= 0 && left + width <= 390));
  assert.equal(await page.locator('.prefab-content [inert]').count(), 0);
  assert.equal(await page.locator('.division-cover .cover-copy > .button').isVisible(), false);
  // The page foot: a photo tile per other division, its icon left of the name.
  const tiles = page.locator('.division-next > div > a');
  assert.equal(await tiles.count(), 4);
  assert.ok(await tiles.evaluateAll((links) => links.every((a) => a.querySelector('img').getBoundingClientRect().width === a.getBoundingClientRect().width)));
  assert.equal(await page.locator('.division-next .back-divisions').isVisible(), false);
  await page.locator('.page-action-main').click();
  await page.waitForURL('**/inquiry?division=prefabrication');
  assert.deepEqual(errors, []);
});
