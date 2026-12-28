/** Authentication, cryptography, session, CSRF, rate-limit and request helpers.
 * Extracted from platform/worker.mjs so security primitives stay isolated and auditable.
 */
import { scrypt } from 'node:crypto';

const encoder = new TextEncoder();

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });

export const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

export const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

export const unhex = (value) => Uint8Array.from(value.match(/../g) || [], (x) => parseInt(x, 16));

export const random = (length = 32) => hex(crypto.getRandomValues(new Uint8Array(length)));

export const hash = async (value) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

export function equal(a, b) {
  const x = encoder.encode(String(a)),
    y = encoder.encode(String(b));
  let mismatch = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) mismatch |= (x[i] || 0) ^ (y[i] || 0);
  return mismatch === 0;
}

export async function passwordHash(password, salt = random(16)) {
  const derived = await new Promise((resolve, reject) =>
    scrypt(
      password,
      unhex(salt),
      32,
      { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
  return `scrypt$16384$8$5$${salt}$${hex(derived)}`;
}

export async function verifyPassword(password, stored) {
  const parts = stored.split('$');
  return (
    parts.length === 6 &&
    parts.slice(0, 4).join('$') === 'scrypt$16384$8$5' &&
    equal(await passwordHash(password, parts[4]), stored)
  );
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(bytes) {
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  return bits
    .match(/.{1,5}/g)
    .map((v) => alphabet[parseInt(v.padEnd(5, '0'), 2)])
    .join('');
}

function decode32(secret) {
  const bits = [...secret].map((v) => alphabet.indexOf(v).toString(2).padStart(5, '0')).join('');
  return Uint8Array.from((bits.match(/.{8}/g) || []).map((v) => parseInt(v, 2)));
}

export async function totp(secret, step) {
  const key = await crypto.subtle.importKey(
    'raw',
    decode32(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
  const offset = bytes.at(-1) & 15;
  return String((new DataView(bytes.buffer).getUint32(offset) & 0x7fffffff) % 1000000).padStart(
    6,
    '0',
  );
}

export async function seal(text, env, decrypt = false) {
  const key = await crypto.subtle.importKey('raw', unhex(env.AUTH_KEY), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  if (decrypt) {
    const [iv, payload] = text.split('.');
    return new TextDecoder().decode(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(iv) }, key, unhex(payload)),
    );
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${hex(iv)}.${hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(text)))}`;
}

export const query = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);

export async function audit(env, actor, action) {
  await query(
    env,
    'INSERT INTO audit(time,actor,action) VALUES(?,?,?)',
    Date.now(),
    actor,
    action,
  ).run();
}

export async function rate(env, id, max, seconds = 900) {
  const now = Date.now();
  const record = await query(
    env,
    `INSERT INTO limits(id,count,expires) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=CASE WHEN expires<? THEN 1 ELSE count+1 END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING count`,
    await hash(id),
    now + seconds * 1000,
    now,
    now,
  ).first();
  if (record.count > max) fail(429, 'Too many attempts. Please try again later.');
}

/** The network a request comes from, for limits. One IPv6 connection owns a whole /64 block of
 * addresses, so the block counts as one visitor; an IPv4 address counts as itself. */
export function network(request) {
  const address = (request.headers.get('cf-connecting-ip') || 'local').toLowerCase();
  if (!address.includes(':')) return address;
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1];
  const [head, tail] = address.split('::');
  const groups = head ? head.split(':') : [];
  const rest = tail ? tail.split(':') : [];
  if (tail !== undefined) groups.push(...Array(Math.max(0, 8 - groups.length - rest.length)).fill('0'), ...rest);
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

/** The wider /48 block around an IPv6 address, which one customer line can own; '' for IPv4. */
export const wideNetwork = (request) => {
  const near = network(request);
  return near.includes(':') ? near.split(':').slice(0, 3).join(':') + '::/48' : '';
};

/** True while a limit used with rate() has already turned a request away. */
export async function overLimit(env, id, max) {
  const record = await query(
    env,
    'SELECT count FROM limits WHERE id=? AND expires>=?',
    await hash(id),
    Date.now(),
  ).first();
  return Boolean(record && record.count > max);
}

/** Body limit for routes anyone can call without signing in: small, so an anonymous caller
 * cannot make the worker buffer and parse megabytes before any rate limit or validation. */
export const PUBLIC_BODY_LIMIT = 64_000;

export async function body(request, limit = 5_000_000) {
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') fail(415, 'Send JSON.');
  const reader = request.body?.getReader();
  let size = 0,
    chunks = [];
  if (reader)
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        fail(413, `Request too large. The limit is ${limit / 1_000_000} MB.`);
      }
      chunks.push(value);
    }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  let value;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    fail(400, 'Invalid JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Send a JSON object.');
  return value;
}

export function cookie(env, token, maxAge) {
  return `${env.COOKIE_SECURE === 'false' ? 'techouse_session' : '__Host-techouse_session'}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${env.COOKIE_SECURE === 'false' ? '' : '; Secure'}`;
}

export async function session(request, env, kind) {
  const name = env.COOKIE_SECURE === 'false' ? 'techouse_session' : '__Host-techouse_session';
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='))
    ?.slice(name.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) fail(401, 'Please sign in.');
  const record = await query(
    env,
    'SELECT * FROM sessions WHERE id=? AND expires>?',
    await hash(token),
    Date.now(),
  ).first();
  if (!record || (kind && record.kind !== kind)) fail(401, 'Please complete sign-in.');
  return record;
}

export async function issue(env, email, kind, secret = null, expectedMfa = null) {
  const token = random(),
    csrf = random();
  const age = kind === 'admin' ? 3600 : 300;
  const inserted = await query(
    env,
    `INSERT INTO sessions(id,email,kind,csrf,expires,secret,created)
     SELECT ?,?,?,?,?,?,? WHERE ? IS NULL OR EXISTS (SELECT 1 FROM users WHERE email=? AND mfa=?)`,
    await hash(token),
    email,
    kind,
    csrf,
    Date.now() + age * 1000,
    secret,
    Date.now(),
    expectedMfa,
    email,
    expectedMfa,
  ).run();
  if (!inserted.meta.changes) fail(409, 'The authenticator changed. Sign in again.');
  return { token, csrf, age };
}

export async function authenticatorChallenge(env, email, stage, extra = {}) {
  const secret = stage === 'enroll' ? base32(crypto.getRandomValues(new Uint8Array(20))) : null;
  const s = await issue(env, email, stage, secret ? await seal(secret, env) : null);
  return json(
    {
      ...extra,
      stage,
      csrf: s.csrf,
      ...(secret
        ? {
            secret,
            uri: `otpauth://totp/Techouse:${encodeURIComponent(email)}?secret=${secret}&issuer=Techouse&algorithm=SHA1&digits=6&period=30`,
          }
        : {}),
    },
    200,
    { 'Set-Cookie': cookie(env, s.token, s.age) },
  );
}

export const UNLOCK_SECONDS = 600;

async function signature(env, text) {
  const key = await crypto.subtle.importKey(
    'raw',
    unhex(env.AUTH_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(text)));
}

export const unlockSignature = (env, sessionId, expires) =>
  signature(env, `unlock.${sessionId}.${expires}`);

// A browser that completed a full sign-in is remembered for 90 days. It still needs the password
// and authenticator; it only has its own attempt limit instead of the one shared by everyone.
const DEVICE_SECONDS = 90 * 86400;
const deviceCookie = (env) =>
  env.COOKIE_SECURE === 'false' ? 'techouse_device' : '__Host-techouse_device';

export async function rememberDevice(env, email) {
  const value = `${Date.now() + DEVICE_SECONDS * 1000}.${random(16)}`;
  const signed = `${value}.${await signature(env, `device.${email}.${value}`)}`;
  return `${deviceCookie(env)}=${signed}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DEVICE_SECONDS}${env.COOKIE_SECURE === 'false' ? '' : '; Secure'}`;
}

/** The remembered browser's id for this account, or '' when it is not remembered. */
export async function knownDevice(request, env, email) {
  const prefix = deviceCookie(env) + '=';
  const value = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  const match = /^(\d{1,16})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(value || '');
  if (!match || Number(match[1]) < Date.now()) return '';
  const [, expires, id, given] = match;
  return equal(given, await signature(env, `device.${email}.${expires}.${id}`)) ? id : '';
}

export async function unlocked(request, env, record) {
  const [expires, signature] = String(request.headers.get('x-settings-unlock') || '').split('.');
  if (!/^\d+$/.test(expires || '') || Number(expires) < Date.now() || !signature) return false;
  return equal(signature, await unlockSignature(env, record.id, expires));
}

export function origin(request, expected) {
  if (request.headers.get('origin') !== expected) fail(403, 'Request origin rejected.');
}

export function csrf(request, record) {
  if (!equal(request.headers.get('x-csrf-token') || '', record.csrf))
    fail(403, 'Reload the page and try again.');
}
