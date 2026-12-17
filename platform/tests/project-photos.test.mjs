import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import worker from '../worker.mjs';
import { fixture } from './helpers.mjs';

// Photos used to live inside the one shared content row (about 1.9 MB), so a few projects filled
// it and the next upload failed as "too large". Each photo now has its own row in the media table.
const photo = (bytes = 450_000) => 'data:image/jpeg;base64,' + randomBytes(bytes).toString('base64');
const project = (id, gallery) => ({
  id,
  title: 'Project ' + id,
  location: 'Cavite',
  capacity: '10 kWp',
  description: 'Rooftop solar',
  sector: 'residential',
  status: 'published',
  sample: false,
  image: gallery[0],
  gallery: gallery.map((src) => ({ src, caption: '' })),
});

test('several projects with three normal photos each save and are served from /media', async (t) => {
  const f = await fixture(t);
  await f.login();
  let current = (await f.request('/api/admin/content')).value;
  // Five projects x three photos of ~450 KB: about 9 MB of photos, far past the old row limit.
  for (let i = 1; i <= 5; i++) {
    const gallery = [photo(), photo(), photo()];
    const saved = await f.request('/api/admin/content', 'PUT', {
      content: { ...current.content, projects: [project('p' + i, gallery), ...current.content.projects] },
      version: current.version,
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.value).slice(0, 200));
    current = saved.value;
    const added = current.content.projects[0];
    assert.match(added.image, /^\/media\/[a-f0-9]{64}\.jpg$/);
    assert.equal(added.image, added.gallery[0].src, 'the cover reuses the first photo');
    // The served photo is byte-for-byte the upload.
    const served = await worker.fetch(new Request(f.env.APP_ORIGIN + added.gallery[1].src), f.env);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'image/jpeg');
    assert.match(served.headers.get('cache-control'), /immutable/);
    assert.equal(
      Buffer.from(await served.arrayBuffer()).toString('base64'),
      gallery[1].slice(gallery[1].indexOf(',') + 1),
    );
  }
  const row = f.db.prepare('SELECT length(body) AS size FROM content WHERE id=1').get();
  assert.ok(row.size < 50_000, `content row stays small (${row.size})`);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM media').get().n, 15);
  // Visitors' bootstrap carries addresses, not photo data.
  const boot = await (await worker.fetch(new Request(f.env.APP_ORIGIN + '/api/bootstrap.js'), f.env)).text();
  assert.match(boot, /\/media\/[a-f0-9]{64}\.jpg/);
  assert.doesNotMatch(boot, /data:image\/jpeg/);
  // Unknown or malformed media addresses are 404s.
  for (const path of ['/media/' + 'a'.repeat(64) + '.jpg', '/media/../content'])
    assert.equal((await worker.fetch(new Request(f.env.APP_ORIGIN + path), f.env)).status, 404);
});

test('a photo over the per-photo limit is refused with the actual limit', async (t) => {
  const f = await fixture(t);
  await f.login();
  const current = (await f.request('/api/admin/content')).value;
  const big = photo(1_200_000);
  const result = await f.request('/api/admin/content', 'PUT', {
    content: { ...current.content, projects: [project('big', [big])] },
    version: current.version,
  });
  assert.equal(result.status, 413);
  assert.match(result.value.error, /1\.2 MB after resizing; the limit is 1\.1 MB per photo/);
});

test('photos no project uses any more are removed after a day', async (t) => {
  const f = await fixture(t);
  await f.login();
  let current = (await f.request('/api/admin/content')).value;
  const first = await f.request('/api/admin/content', 'PUT', {
    content: { ...current.content, projects: [project('a', [photo(1000), photo(1000)])] },
    version: current.version,
  });
  current = first.value;
  const kept = current.content.projects[0].gallery[0];
  f.db.prepare('UPDATE media SET created_at=0').run();
  const second = await f.request('/api/admin/content', 'PUT', {
    content: {
      ...current.content,
      projects: [{ ...current.content.projects[0], gallery: [kept] }],
    },
    version: current.version,
  });
  assert.equal(second.status, 200);
  assert.deepEqual(
    f.db.prepare('SELECT id FROM media').all().map((r) => '/media/' + r.id + '.jpg'),
    [kept.src],
  );
});
