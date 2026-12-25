/** Published content for the public pages, with a fallback while the database cannot be read:
 * first the last good copy (this instance, then Cloudflare's cache), then the built-in defaults.
 * Staff pages and saves never use it; they must see the real state or an error. */
import { getContent } from './cms-store.mjs';
import { query } from './auth.mjs';
import { inquiryEmailRequired } from './inquiry-email.mjs';

const KEEP_SECONDS = 7 * 86400;
const REFRESH_MS = 3600000;
// One copy per database, so nothing is shared between environments.
const copies = new WeakMap();
const cacheKey = (env) => new URL('/last-good-content.json', env.APP_ORIGIN).href;
const edgeCache = () => globalThis.caches?.default;

async function keep(env, copy, version) {
  const previous = copies.get(env.DB);
  const current = previous?.version === version && previous.copy.otp === copy.otp;
  const fresh = current && Date.now() - previous.stored < REFRESH_MS;
  copies.set(env.DB, { copy, version, stored: fresh ? previous.stored : Date.now() });
  if (fresh) return;
  await edgeCache()?.put(
    cacheKey(env),
    new Response(JSON.stringify({ copy, version }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${KEEP_SECONDS}` },
    }),
  );
}

/** Returns { content, otp, defaults }. `defaults` is true when no saved copy was available. */
export async function publicContent(env, context) {
  let live;
  try {
    const { content, version } = await getContent(env, true);
    live = { copy: { content, otp: await inquiryEmailRequired(env, query) }, version };
  } catch (error) {
    console.error('Public content is unavailable; using the last good copy', error);
  }
  if (live) {
    const job = keep(env, live.copy, live.version).catch((error) =>
      console.error('The last good copy could not be kept', error),
    );
    if (context?.waitUntil) context.waitUntil(job);
    else await job;
    return { ...live.copy, defaults: false };
  }
  // Another instance may have seen a newer version, so the newest copy wins.
  let last = copies.get(env.DB);
  try {
    const shared = await (await edgeCache()?.match(cacheKey(env)))?.json();
    if (shared?.copy && !(last?.version >= shared.version)) last = shared;
  } catch {}
  if (last) return { ...last.copy, defaults: false };
  return {
    content: { text: {}, images: {}, projects: [], posts: [], portfolioVersion: 2 },
    otp: true,
    defaults: true,
  };
}
