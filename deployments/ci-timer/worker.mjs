/**
 * Techouse CI timer.
 *
 * Cloudflare cron triggers fire on time, GitHub's scheduled workflows often
 * start hours late. At 22:00 Asia/Manila (14:00 UTC) this worker starts the
 * "Daily release" GitHub Actions workflow on main. It has no web address.
 *
 * Secret: GITHUB_TOKEN, a fine-grained token for johnthevid/techouse-website
 * with "Actions: Read and write" only.
 */
const DISPATCH_URL =
  'https://api.github.com/repos/johnthevid/techouse-website/actions/workflows/daily-release.yml/dispatches';

export async function startDailyRelease(env, fetchImpl = fetch) {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN secret is not set');
  const response = await fetchImpl(DISPATCH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'User-Agent': 'techouse-ci-timer',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ ref: 'main', inputs: { source: 'timer' } }),
  });
  if (!response.ok) {
    throw new Error(`GitHub refused the run (${response.status}): ${await response.text()}`);
  }
  console.log('Started the Daily release workflow on main.');
}

export default {
  async scheduled(_controller, env) {
    await startDailyRelease(env);
  },
};
