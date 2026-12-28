import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { MIGRATIONS } from '../health.mjs';
import release from '../release.mjs';
import { fixture } from './helpers.mjs';

const newest = MIGRATIONS.at(-1);

test('the health list matches the files in platform/migrations', async () => {
  const files = await readdir(new URL('../migrations/', import.meta.url));
  assert.deepEqual(MIGRATIONS, files.filter((name) => name.endsWith('.sql')).sort());
});

test('health reports the schema and release, and nothing else', async (t) => {
  const f = await fixture(t);
  const { response, status, value } = await f.request('/api/health');
  assert.equal(status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(value, { ok: true, schema: newest, required: newest, release });
  const head = await f.request('/api/health', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.value, '');
});

test('health answers 503 when a migration is missing, newest or earlier', async (t) => {
  const f = await fixture(t);
  f.db.prepare('DELETE FROM d1_migrations WHERE name=?').run(MIGRATIONS.at(-3));
  const gap = await f.request('/api/health');
  assert.equal(gap.status, 503);
  assert.deepEqual(gap.value, { ok: false, schema: newest, required: newest, release });
  f.db.prepare('DELETE FROM d1_migrations WHERE name=?').run(newest);
  const behind = await f.request('/api/health');
  assert.equal(behind.status, 503);
  assert.equal(behind.value.schema, MIGRATIONS.at(-2));
});

test('health hides the reason when the database is down', async (t) => {
  t.mock.method(console, 'error', () => {});
  const f = await fixture(t);
  f.env.DB = {
    prepare() {
      throw new Error('private detail');
    },
  };
  const { status, value } = await f.request('/api/health');
  assert.equal(status, 503);
  assert.deepEqual(value, { ok: false, schema: null, required: newest, release });
});

test('health is not served on the office address', async (t) => {
  const f = await fixture(t);
  f.env.OFFICE_ORIGIN = f.env.APP_ORIGIN;
  f.env.APP_ORIGIN = 'https://public.example.test';
  const { default: worker } = await import('../worker.mjs');
  const at = (origin) => worker.fetch(new Request(origin + '/api/health'), f.env);
  assert.equal((await at(f.env.OFFICE_ORIGIN)).status, 404);
  assert.equal((await at(f.env.APP_ORIGIN)).status, 200);
});
