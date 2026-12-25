/**
 * Asks the live site which database migration and release it runs. Used by daily-release.yml.
 * It only reads: database migrations are always applied by hand.
 *
 * node release-check.mjs schema <release-dir>   before publishing: is the database ready?
 * node release-check.mjs live <release>         after publishing: is this release live?
 *
 * Needs LIVE_SITE. The result goes to the step summary, and a failure also to
 * $RUNNER_TEMP/release-check.md for the issue report.
 */
import { appendFile, readdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIGRATION = /^\d{4}[\w-]*\.sql$/;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const options = () => ({
  headers: { 'User-Agent': 'techouse-release-check' },
  signal: AbortSignal.timeout(15_000),
});

/** The health answer, or { problem } when the site gave none. `refused` means a 403. */
export async function readHealth(site, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(site + '/api/health', options());
    const body = await response.json().catch(() => null);
    if (typeof body?.ok !== 'boolean' || !('schema' in body))
      return { problem: `the health address answered ${response.status}`, refused: response.status === 403 };
    return body;
  } catch (error) {
    return { problem: `the health address could not be reached (${error.cause?.code || error.name})` };
  }
}

/** Compares production's newest migration with the release tree's. `previous` is the last release's list. */
export async function checkSchema({ site, migrations, previous, fetchImpl, sleep = wait, attempts = 3 }) {
  let health;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (attempt > 1) await sleep(10_000);
    health = await readHealth(site, fetchImpl);
    if (MIGRATION.test(health.schema)) break;
  }
  const byHand = 'Apply it by hand to the production database, then run the release again.';
  if (MIGRATION.test(health.schema)) {
    const missing = migrations.filter((name) => name > health.schema);
    if (missing.length)
      return {
        level: 'fail',
        message: `The production database is behind this release. Missing: ${missing.join(', ')}. ${byHand}`,
      };
    if (!health.ok)
      return {
        level: 'fail',
        message: `The production database has ${health.schema}, but an earlier migration is not recorded in d1_migrations. Check that list by hand, then run the release again.`,
      };
    return { level: 'pass', message: `The production database is ready (${health.schema}).` };
  }
  if (!health.problem)
    return {
      level: 'fail',
      message: 'The site could not read its production database, so the release was stopped. Check the database, then run the release again.',
    };
  const reason = health.problem;
  const added = migrations.filter((name) => !previous.includes(name));
  if (added.length)
    return {
      level: 'fail',
      message: `Could not tell which migrations production has: ${reason}. This release adds ${added.join(', ')}, so it was stopped. Check the production database by hand.`,
    };
  return {
    level: 'warn',
    message: `Could not tell which migrations production has: ${reason}. This release adds none, so it continued.`,
  };
}

/** Polls until the new release answers, its database is ready and the homepage loads. */
export async function checkLive({ site, release, fetchImpl = fetch, sleep = wait, now = Date.now }) {
  const deadline = now() + 8 * 60_000;
  let problem;
  let refusedOnly = true;
  for (let first = true; first || now() < deadline; first = false) {
    if (!first) await sleep(20_000);
    const health = await readHealth(site, fetchImpl);
    if (!health.refused) refusedOnly = false;
    if (health.problem) problem = health.problem;
    else if (health.release !== release) problem = 'the site still runs another release';
    else if (!health.ok) problem = 'the new release is live, but its database is not ready';
    else {
      try {
        const home = await fetchImpl(site + '/', options());
        await home.body?.cancel();
        if (home.status === 200 && home.headers.get('content-type')?.startsWith('text/html'))
          return { level: 'pass', message: `Release ${release} is live and healthy.` };
        problem = `the new release is live, but the homepage answered ${home.status}`;
      } catch (error) {
        problem = `the new release is live, but the homepage could not be reached (${error.name})`;
      }
    }
  }
  if (refusedOnly)
    return {
      level: 'warn',
      message: `Release ${release} was pushed, but the site refused the check (403), so it is not confirmed live. Open the site to check.`,
    };
  return { level: 'fail', message: `Release ${release} was not confirmed live after 8 minutes: ${problem}.` };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, value] = process.argv.slice(2);
  const { LIVE_SITE: site, GITHUB_STEP_SUMMARY: summary, RUNNER_TEMP: temp } = process.env;
  if (!site || !value || !['schema', 'live'].includes(mode))
    throw new Error('Usage: LIVE_SITE=<origin> release-check.mjs schema <release-dir> | live <release>');
  let result;
  if (mode === 'live') result = await checkLive({ site, release: value });
  else {
    const sql = (names) => names.filter((name) => name.endsWith('.sql')).sort();
    // HEAD in the release tree is still the previous release until the publish step commits.
    const tree = execFileSync('git', ['-C', value, 'ls-tree', '--name-only', 'HEAD:platform/migrations'], {
      encoding: 'utf8',
    });
    result = await checkSchema({
      site,
      migrations: sql(await readdir(join(value, 'platform/migrations'))),
      previous: sql(tree.split('\n')),
    });
  }
  const text = (result.level === 'warn' ? 'Warning: ' : '') + result.message + '\n';
  process.stdout.write(text);
  if (summary) await appendFile(summary, text);
  if (result.level === 'fail') {
    if (temp) await writeFile(join(temp, 'release-check.md'), text);
    process.exitCode = 1;
  }
}
