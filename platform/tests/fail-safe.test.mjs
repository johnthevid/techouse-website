import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import worker from '../worker.mjs';
import { getUserProfile } from '../accounts.mjs';
import { content, fixture } from './helpers.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_MODULE || import.meta.url)('playwright');

const inquiry = {
  name: 'Maria Santos',
  email: 'maria@example.test',
  division: 'construction',
  location: 'Lipa, Batangas',
  requirements: 'A two-storey house on our lot.',
};
const key = 'ab'.repeat(16);
const count = (f, table = 'inquiries') => f.db.prepare(`SELECT count(*) n FROM ${table}`).get().n;
const quiet = (t) => t.mock.method(console, 'error', () => {});

async function saved(t) {
  const f = await fixture(t);
  await f.login();
  const { value } = await f.request('/api/admin/content');
  const put = await f.request('/api/admin/content', 'PUT', {
    content: content('Saved headline'),
    version: value.version,
  });
  assert.equal(put.status, 200);
  return f;
}
// The same database object keeps its last good copy, as one running worker does.
function outage(f) {
  const { prepare, batch } = f.env.DB;
  const down = () => {
    throw Error('database unavailable');
  };
  Object.assign(f.env.DB, { prepare: down, batch: down });
  return () => Object.assign(f.env.DB, { prepare, batch });
}
const get = async (env, path, context) => {
  const response = await worker.fetch(new Request(env.APP_ORIGIN + path), env, context);
  return { status: response.status, text: await response.text() };
};

test('public pages show the last good content while the database is down', async (t) => {
  quiet(t);
  const f = await saved(t);
  assert.match((await get(f.env, '/api/bootstrap.js')).text, /Saved headline/);
  const restore = outage(f);
  for (const path of ['/', '/divisions/solar', '/inquiry', '/updates/post-1'])
    assert.equal((await get(f.env, path)).status, 200, path);
  const boot = await get(f.env, '/api/bootstrap.js');
  assert.equal(boot.status, 200);
  assert.match(boot.text, /Saved headline/);
  assert.doesNotMatch(boot.text, /Private draft|Secret post/);
  assert.equal((await get(f.env, '/updates/no-such-post')).status, 404);
  assert.equal((await f.request('/api/admin/content')).status, 500, 'staff never see a stale copy');
  restore();
  assert.equal((await get(f.env, '/')).status, 200);
});

test('a worker that just started uses the copy in the cache, then the built-in defaults', async (t) => {
  quiet(t);
  const f = await saved(t);
  const store = new Map();
  globalThis.caches = {
    default: {
      put: async (name, response) => void store.set(name, await response.text()),
      match: async (name) => (store.has(name) ? new Response(store.get(name)) : undefined),
    },
  };
  t.after(() => delete globalThis.caches);
  const jobs = [];
  await get(f.env, '/', { waitUntil: (job) => jobs.push(job) });
  await Promise.all(jobs);
  assert.equal(store.size, 1);
  const down = () => {
    throw Error('database unavailable');
  };
  const env = { ...f.env, DB: { prepare: down, batch: down } };
  assert.match((await get(env, '/api/bootstrap.js')).text, /Saved headline/);
  store.clear();
  const bare = { ...env, DB: { prepare: down, batch: down } };
  assert.equal((await get(bare, '/')).status, 200);
  assert.match((await get(bare, '/api/bootstrap.js')).text, /window\.TechouseBoot=\{/);
  assert.equal((await get(bare, '/updates/post-1')).status, 503, 'the post may exist');
});

test('an account without stored roles gets the lowest role', async (t) => {
  const f = await fixture(t);
  f.db.exec('DROP TABLE user_profiles');
  assert.equal((await getUserProfile(f.env, 'admin@example.test')).role, 'staff');
});

test('the inbox reports a failed read of pins and answers', async (t) => {
  quiet(t);
  const f = await fixture(t);
  await f.login();
  assert.equal((await f.request('/api/inquiries', 'POST', inquiry)).status, 201);
  assert.equal((await f.request('/api/admin/inquiries')).status, 200);
  f.db.exec('ALTER TABLE inquiry_details RENAME TO moved');
  assert.equal((await f.request('/api/admin/inquiries')).status, 500);
});

test('deletes are complete or not done at all', async (t) => {
  quiet(t);
  const f = await fixture(t);
  await f.login();
  await f.request('/api/auth/session');
  const { id } = (await f.request('/api/inquiries', 'POST', inquiry)).value;
  f.db.prepare("INSERT INTO inquiry_details(inquiry_id,data) VALUES(?,'{}')").run(id);
  f.db.exec("CREATE TRIGGER stop BEFORE DELETE ON inquiry_details BEGIN SELECT RAISE(ABORT,'stop'); END");
  assert.equal((await f.request('/api/admin/inquiries/delete', 'POST', { id })).status, 500);
  assert.equal(count(f), 1);
  f.db.exec('DROP TRIGGER stop');
  assert.equal((await f.request('/api/admin/inquiries/delete', 'POST', { id })).status, 200);
  assert.equal(count(f) + count(f, 'inquiry_details'), 0);
  assert.equal((await f.request('/api/admin/inquiries/delete', 'POST', { id })).status, 404);
});

test('a repeated inquiry returns the first reference', async (t) => {
  const f = await fixture(t);
  const first = await f.request('/api/inquiries', 'POST', { ...inquiry, key });
  const again = await f.request('/api/inquiries', 'POST', { ...inquiry, key });
  assert.equal(first.status, 201);
  assert.equal(again.status, 200);
  assert.deepEqual(
    [again.value.id, again.value.token, again.value.createdAt],
    [first.value.id, first.value.token, first.value.createdAt],
  );
  assert.equal(count(f), 1);
  const other = await f.request('/api/inquiries', 'POST', { ...inquiry, key: 'cd'.repeat(16) });
  assert.notEqual(other.value.id, first.value.id);
  // Pages loaded before this change send no key; malformed keys are ignored.
  assert.equal((await f.request('/api/inquiries', 'POST', { ...inquiry, key: 'x' })).status, 201);
  assert.equal(count(f), 3);
});

test('the same request sent twice at once is saved once', async (t) => {
  const f = await fixture(t);
  const { batch } = f.env.DB;
  f.env.DB.batch = async (statements) => {
    await new Promise((done) => setTimeout(done, 20));
    return batch.call(f.env.DB, statements);
  };
  const partner = { ...inquiry, topic: 'partnership', phone: '0917 555 0123', key };
  const replies = await Promise.all([1, 2, 3].map(() => f.request('/api/inquiries', 'POST', partner)));
  assert.deepEqual(replies.map((reply) => reply.status).sort(), [200, 200, 201]);
  assert.equal(new Set(replies.map((reply) => reply.value.id)).size, 1);
  assert.equal(count(f), 1);
});

test('during an outage the newest copy wins', async (t) => {
  quiet(t);
  const f = await saved(t);
  await get(f.env, '/');
  const { version } = (await f.request('/api/admin/content')).value;
  const copy = { content: content('Newer headline'), otp: false };
  globalThis.caches = {
    default: { put: async () => {}, match: async () => Response.json({ copy, version: version + 1 }) },
  };
  t.after(() => delete globalThis.caches);
  outage(f);
  assert.match((await get(f.env, '/api/bootstrap.js')).text, /Newer headline/);
});

for (const [name, block] of [
  ['full', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }],
  ['blocked', () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } })],
])
  test(`with browser storage ${name}, a sent inquiry is confirmed once and can book a visit`, async (t) => {
    const f = await fixture(t);
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    t.after(() => browser.close());
    const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(block);
    let lost = 0;
    await page.route('**/*', async (route) => {
      const request = route.request();
      if (!request.url().startsWith(f.env.APP_ORIGIN)) return route.abort();
      const response = await worker.fetch(
        new Request(request.url(), {
          method: request.method(),
          headers: await request.allHeaders(),
          ...(request.method() === 'POST' ? { body: request.postDataBuffer() } : {}),
        }),
        f.env,
      );
      // The inquiry is saved, but its reply is lost the first time and cut off the second time.
      if (request.url().endsWith('/api/inquiries') && ++lost < 3)
        return lost === 1 ? route.abort() : route.fulfill({ status: 200, body: '{"id":"TH-' });
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
    await page.goto(f.env.APP_ORIGIN + '/inquiry');
    await page.selectOption('#inquiry-form [name=division]', 'construction');
    for (const field of ['name', 'email', 'location', 'requirements'])
      await page.locator(`#inquiry-form [name=${field}]`).fill(inquiry[field]);
    const submit = page.locator('#inquiry-form [type=submit]');
    await submit.click();
    await page.locator('#inquiry-form .form-error:visible').waitFor();
    assert.equal(count(f), 1);
    await submit.click();
    await page.getByText('We could not confirm your request').first().waitFor();
    await submit.click();
    await page.locator('.success').first().waitFor();
    const { id } = f.db.prepare('SELECT id FROM inquiries').get();
    assert.match(await page.locator('.success').first().textContent(), new RegExp(id));
    assert.equal(count(f), 1, 'the retry did not save a second inquiry');
    const visit = await page.evaluate((inquiryId) => {
      const day = new Date(Date.now() + 8 * 3600000 + 86400000);
      while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
      return window.TechouseVisits.adapter
        .request({ inquiryId, date: day.toISOString().slice(0, 10), time: '09:00' })
        .then((record) => record.status, (error) => error.message);
    }, id);
    assert.equal(visit, 'reserved');
    await page.goto(f.env.APP_ORIGIN + '/');
    await page.waitForTimeout(500);
    await page.evaluate(() => document.dispatchEvent(new FocusEvent('focusin')));
    assert.deepEqual(errors, []);
  });
