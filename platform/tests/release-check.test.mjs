import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLive, checkSchema } from '../../.github/scripts/release-check.mjs';

const site = 'https://site.example.test';
const health = (value, status = value.ok ? 200 : 503) => () => Response.json(value, { status });
const html = () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } });
const offline = () => {
  throw new TypeError('fetch failed');
};
const migrations = ['0001.sql', '0002.sql', '0003.sql'];

const schema = (answer, previous = migrations) =>
  checkSchema({ site, migrations, previous, fetchImpl: async () => answer(), sleep: async () => {} });

test('a production database behind the release stops it and names the missing migrations', async () => {
  const result = await schema(health({ ok: true, schema: '0001.sql' }));
  assert.equal(result.level, 'fail');
  assert.match(result.message, /Missing: 0002\.sql, 0003\.sql\./);
  assert.equal((await schema(health({ ok: false, schema: '0003.sql' }))).level, 'fail', 'gap in the record');
  assert.equal((await schema(health({ ok: true, schema: '0003.sql' }))).level, 'pass');
  assert.equal((await schema(health({ ok: true, schema: '0004.sql' }))).level, 'pass');
});

test('an unknown production database stops only a release that adds a migration', async () => {
  const answers = {
    'older release': () => new Response('{"error":"Not found."}', { status: 404 }),
    blocked: () => new Response('<html>', { status: 403 }),
    network: offline,
  };
  for (const [name, answer] of Object.entries(answers)) {
    assert.equal((await schema(answer)).level, 'warn', name);
    const stopped = await schema(answer, migrations.slice(0, 2));
    assert.equal(stopped.level, 'fail', name);
    assert.match(stopped.message, /adds 0003\.sql,/, name);
  }
  const down = await schema(health({ ok: false, schema: null }));
  assert.equal(down.level, 'fail', 'the site cannot read its database');
});

// Runs the live check on a fake clock. `answers` are the health answers in order; the last repeats.
async function live(answers, home = html) {
  let time = 0;
  let calls = 0;
  const result = await checkLive({
    site,
    release: 'abc1234',
    now: () => time,
    sleep: async (ms) => void (time += ms),
    fetchImpl: async (url) =>
      url.endsWith('/api/health') ? answers[Math.min(calls++, answers.length - 1)]() : home(),
  });
  return { ...result, seconds: time / 1000 };
}
const ready = health({ ok: true, schema: '0003.sql', release: 'abc1234' });
const older = health({ ok: true, schema: '0003.sql', release: '0000000' });

test('the live check waits for the new release', async () => {
  const result = await live([offline, older, older, ready]);
  assert.equal(result.level, 'pass');
  assert.equal(result.seconds, 60);
});

test('the live check fails when the release, database or homepage is wrong', async () => {
  const stuck = await live([older]);
  assert.equal(stuck.level, 'fail');
  assert.match(stuck.message, /another release/);
  assert.equal(stuck.seconds, 480);
  const database = await live([health({ ok: false, schema: null, release: 'abc1234' })]);
  assert.equal(database.level, 'fail');
  assert.match(database.message, /database is not ready/);
  const home = await live([ready], () => new Response('', { status: 500 }));
  assert.equal(home.level, 'fail');
  assert.match(home.message, /homepage answered 500/);
  assert.equal((await live([ready], () => Response.json({}))).level, 'fail', 'homepage is not HTML');
  assert.equal((await live([offline])).level, 'fail');
});

test('the live check only warns when the site always refuses the runner', async () => {
  const refused = () => new Response('', { status: 403 });
  assert.equal((await live([refused])).level, 'warn');
  assert.equal((await live([refused, older, refused])).level, 'fail');
});

test('the command compares the release tree with the last release and reports a failure', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'techouse-release-'));
  let answer = { ok: true, schema: '0002.sql' };
  const server = createServer((req, res) => {
    res.writeHead(answer ? 200 : 404);
    res.end(JSON.stringify(answer || {}));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(async () => {
    server.close();
    await rm(folder, { recursive: true, force: true });
  });
  const git = (...args) =>
    execFileSync('git', ['-C', folder, '-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args]);
  await mkdir(join(folder, 'platform/migrations'), { recursive: true });
  await writeFile(join(folder, 'platform/migrations/0001.sql'), '');
  git('init', '-q');
  git('add', '-A');
  git('commit', '-qm', 'Last release');
  await writeFile(join(folder, 'platform/migrations/0002.sql'), '');
  git('add', '-A');
  const run = () =>
    new Promise((done) =>
      execFile(
        process.execPath,
        [fileURLToPath(new URL('../../.github/scripts/release-check.mjs', import.meta.url)), 'schema', folder],
        {
          env: {
            ...process.env,
            LIVE_SITE: `http://127.0.0.1:${server.address().port}`,
            GITHUB_STEP_SUMMARY: join(folder, 'summary.md'),
            RUNNER_TEMP: folder,
          },
        },
        (error, stdout) => done({ code: error?.code ?? 0, stdout }),
      ),
    );
  assert.equal((await run()).code, 0);
  answer = { ok: true, schema: '0001.sql' };
  const behind = await run();
  assert.equal(behind.code, 1);
  assert.match(behind.stdout, /Missing: 0002\.sql/);
  assert.equal(await readFile(join(folder, 'release-check.md'), 'utf8'), behind.stdout);
  assert.ok((await readFile(join(folder, 'summary.md'), 'utf8')).endsWith(behind.stdout));
});

const workflow = await readFile(new URL('../../.github/workflows/daily-release.yml', import.meta.url), 'utf8');

test('the release workflow never cancels a run and never starts on a push', () => {
  assert.match(workflow, /cancel-in-progress: false/);
  assert.doesNotMatch(workflow, /^\s+(?:push|pull_request)\w*:/m);
});

const noJq = spawnSync('jq', ['--version']).error && 'jq is not installed';
test('the fallback skips only when a timer run finished or is still going', { skip: noJq }, () => {
  const filter = workflow.match(/--jq '([^']+)'/)[1];
  const count = (status, conclusion, title = 'Daily release (timer)') =>
    Number(
      execFileSync('jq', [filter], {
        input: JSON.stringify({ workflow_runs: [{ display_title: title, status, conclusion }] }),
        encoding: 'utf8',
      }),
    );
  for (const [status, conclusion] of [
    ['completed', 'success'],
    ['completed', 'failure'],
    ['in_progress', null],
    ['queued', null],
  ])
    assert.equal(count(status, conclusion), 1, conclusion || status);
  for (const conclusion of ['cancelled', 'timed_out', 'startup_failure'])
    assert.equal(count('completed', conclusion), 0, conclusion);
  assert.equal(count('completed', 'success', 'Daily release (manual)'), 0);
});
