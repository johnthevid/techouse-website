/** Public health address: which database migrations and which release are live. The daily release reads it. */
import { query } from './auth.mjs';
import release from './release.mjs';

// Add each new file in platform/migrations here (health.test.mjs checks that the lists match).
export const MIGRATIONS = [
  '0001.sql',
  '0002.sql',
  '0003.sql',
  '0004.sql',
  '0005.sql',
  '0006.sql',
  '0007.sql',
  '0008.sql',
  '0009.sql',
  '0010.sql',
  '0011.sql',
  '0012.sql',
];

export async function healthRoute(request, env) {
  let applied = [];
  try {
    const { results } = await query(env, 'SELECT name FROM d1_migrations ORDER BY name').all();
    applied = results.map((row) => row.name);
  } catch (error) {
    console.error('Health check could not read the database', error);
  }
  const ok = MIGRATIONS.every((name) => applied.includes(name));
  const state = { ok, schema: applied.at(-1) ?? null, required: MIGRATIONS.at(-1), release };
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(state), {
    status: ok ? 200 : 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
