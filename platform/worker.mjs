import { Buffer } from 'node:buffer';
/** Cloudflare Worker: all publishing requires password + TOTP, an opaque session and CSRF.
 * Never place encryption keys, passwords, or MFA secrets in public assets or browser storage.
 */
import { scrypt } from 'node:crypto';
import { validateProducts } from './products.mjs';
import { calendarView } from './calendar-view.mjs';
import { isPageLike, isPublicPath, pageHtml, robotsTxt, sitemapXml } from './public-pages.mjs';
import { insightsRoute, pruneInsights } from './insights.mjs';
import { encryptMailKey, mailConnection, mailProviders, mailSettings, sendMail, sendInquiryDigest, validMailAddress } from './mail.mjs';
import {
  inquiryEmailReadiness,
  inquiryEmailRequired,
  inquiryEmailRoute,
  inquiryEmailSettings,
} from './inquiry-email.mjs';
const encoder = new TextEncoder();
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (value) => Uint8Array.from(value.match(/../g) || [], (x) => parseInt(x, 16));
const random = (length = 32) => hex(crypto.getRandomValues(new Uint8Array(length)));
const hash = async (value) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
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
async function verifyPassword(password, stored) {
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
async function seal(text, env, decrypt = false) {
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
const query = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
async function audit(env, actor, action) {
  await query(
    env,
    'INSERT INTO audit(time,actor,action) VALUES(?,?,?)',
    Date.now(),
    actor,
    action,
  ).run();
}
async function rate(env, id, max, seconds = 900) {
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
async function body(request, limit = 5_000_000) {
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
function cookie(env, token, maxAge) {
  return `${env.COOKIE_SECURE === 'false' ? 'techouse_session' : '__Host-techouse_session'}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${env.COOKIE_SECURE === 'false' ? '' : '; Secure'}`;
}
async function session(request, env, kind) {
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
async function issue(env, email, kind, secret = null, expectedMfa = null) {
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
async function authenticatorChallenge(env, email, stage, extra = {}) {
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
// Company settings that change how customers reach Techouse (contact details, booking page and map
// keys) stay locked until staff re-enter their password. The unlock is a short-lived token signed
// with AUTH_KEY and bound to the session, so it needs no database change and ends at sign-out.
export const SENSITIVE_SETTINGS = ['contact', 'bookingUrl', 'googleMapsKey', 'geoapifyKey', 'esriKey'];
const UNLOCK_SECONDS = 600;
async function unlockSignature(env, sessionId, expires) {
  const key = await crypto.subtle.importKey(
    'raw',
    unhex(env.AUTH_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(`unlock.${sessionId}.${expires}`)));
}
async function unlocked(request, env, record) {
  const [expires, signature] = String(request.headers.get('x-settings-unlock') || '').split('.');
  if (!/^\d+$/.test(expires || '') || Number(expires) < Date.now() || !signature) return false;
  return equal(signature, await unlockSignature(env, record.id, expires));
}
export function sensitiveChanged(before = {}, after = {}) {
  return SENSITIVE_SETTINGS.filter(
    (key) => JSON.stringify(before?.[key] ?? null) !== JSON.stringify(after?.[key] ?? null),
  );
}
function origin(request, expected) {
  if (request.headers.get('origin') !== expected) fail(403, 'Request origin rejected.');
}
function csrf(request, record) {
  if (!equal(request.headers.get('x-csrf-token') || '', record.csrf))
    fail(403, 'Reload the page and try again.');
}
const selectors = [
  '.landing-kicker',
  '#landing-title',
  '#company-title',
  '.company-story p:nth-of-type(1)',
  '.company-story-close',
  '.page-hero h1',
  '.page-hero p',
  '.content-columns h2',
  '.content-columns > div:first-child p:nth-of-type(1)',
  '.content-columns > div:first-child p:nth-of-type(2)',
];
const divisions = ['solar', 'construction', 'prefabrication', 'development', 'elevators'];
for (const id of divisions)
  for (const sel of ['h2', '.banner-division-label'])
    selectors.push(`[data-banner="${id}"] ${sel}`);
// Project categories per division; keep in step with site/portfolio.js (divisions).
const projectDivisions = {
  solar: ['residential', 'commercial', 'industrial'],
  construction: ['residential', 'commercial', 'industrial'],
  prefabrication: ['housing', 'institutional', 'commercial'],
  development: ['residential', 'commercial', 'mixed-use'],
  elevators: ['installation', 'maintenance', 'modernisation'],
};
// Retired homepage fields are accepted only to clean older saved drafts on their next save.
const retiredSelectors = new Set([
  '.company-intro p:nth-of-type(1)',
  '.company-intro p:nth-of-type(2)',
  '.landing-invitation .intro-step:first-child',
  '.landing-invitation .intro-step:last-child',
  // The About page's second panel was replaced by the People / Office tabs.
  '.scope-panel .scope-label',
  '.scope-panel p:nth-of-type(1)',
  '.scope-panel p:nth-of-type(2)',
  ...divisions.flatMap((id) =>
    ['.banner-hook', '.banner-description'].map((sel) => `[data-banner="${id}"] ${sel}`),
  ),
]);
const elevatorPhotos = [
  ...['passenger', 'home', 'bed', 'cargo', 'panoramic', 'escalator', 'walkway'].map(
    (id) => 'elevator-' + id,
  ),
  // Brand logos staff upload for the Elevators page (supplied by the manufacturers).
  ...['hitachi', 'epss', 'mitsubishi'].map((id) => 'brand-' + id),
];
export function bookingUrl(value) {
  if (typeof value !== 'string' || value.length > 300) return '';
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
  const calCom = ['cal.com', 'app.cal.com'].includes(url.hostname) && /^\/[\w.-]+(\/[\w.-]+)?\/?$/.test(url.pathname);
  const google =
    url.hostname === 'calendar.google.com' && /^\/calendar\/(u\/\d\/)?appointments\/schedules\/[\w-]+\/?$/.test(url.pathname);
  if (!calCom && !google) return '';
  url.hash = '';
  return url.href;
}
function text(value, limit = 5000) {
  if (typeof value !== 'string' || value.length > limit) fail(400, 'Invalid or oversized text.');
  return value;
}
// Uploaded photos are kept one per row in the media table (see storeMedia), not inside the
// shared content record, so their total size no longer counts against that record's row limit.
// One photo still has to fit in one D1 row: about 1 MB once resized, which the browser ensures.
export const MEDIA_LIMIT = 1_400_000; // base64 characters, about 1 MB of image data
const dataImage = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const mediaRef = /^\/media\/[a-f0-9]{64}\.(jpg|png|webp)$/;
const megabytes = (characters) => ((characters * 3) / 4 / 1_000_000).toFixed(1);
function image(value) {
  if (typeof value !== 'string') fail(400, 'Use a local asset or JPEG, PNG or WebP image.');
  if (value.startsWith('data:') && value.length > MEDIA_LIMIT)
    fail(
      413,
      `This photo is ${megabytes(value.length)} MB after resizing; the limit is ${megabytes(MEDIA_LIMIT)} MB per photo. Try a smaller photo.`,
    );
  text(value, MEDIA_LIMIT);
  if (!value || (/^assets\/[a-zA-Z0-9_./ -]+$/.test(value) && !value.includes('..'))) return value;
  if (mediaRef.test(value) || dataImage.test(value)) return value;
  fail(400, 'Use a local asset or JPEG, PNG or WebP image.');
}
const MEDIA_TABLE =
  'CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)';
const mediaExtensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
/** Moves every uploaded (data URL) photo in validated content into the media table and puts a
 * /media/<sha256>.<ext> address in its place. Identical photos share one row. */
export async function storeMedia(env, content) {
  const found = new Map();
  const visit = (value) => {
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v)]));
    if (typeof value === 'string' && dataImage.test(value)) {
      if (!found.has(value)) found.set(value, null);
      return { media: value };
    }
    return value;
  };
  const marked = visit(content);
  if (!found.size) return content;
  await query(env, MEDIA_TABLE).run();
  const now = Date.now();
  for (const value of found.keys()) {
    const type = value.slice(5, value.indexOf(';'));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    const id = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    await query(
      env,
      'INSERT INTO media(id,type,data,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET created_at=excluded.created_at',
      id,
      type,
      value.slice(value.indexOf(',') + 1),
      now,
    ).run();
    found.set(value, `/media/${id}.${mediaExtensions[type]}`);
  }
  const restore = (value) => {
    if (Array.isArray(value)) return value.map(restore);
    if (value && typeof value === 'object') {
      if (Object.keys(value).length === 1 && typeof value.media === 'string' && found.has(value.media))
        return found.get(value.media);
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restore(v)]));
    }
    return value;
  };
  return restore(marked);
}
/** Removes photos no saved content uses any more. A day's grace keeps cached pages working. */
async function pruneMedia(env, body, now = Date.now()) {
  const used = [...new Set([...body.matchAll(/\/media\/([a-f0-9]{64})\./g)].map((m) => m[1]))];
  try {
    await query(
      env,
      'DELETE FROM media WHERE created_at<? AND id NOT IN (SELECT value FROM json_each(?))',
      now - 86400000,
      JSON.stringify(used),
    ).run();
  } catch (error) {
    if (!/no such table/i.test(String(error?.message))) throw error;
  }
}
async function serveMedia(env, path, method) {
  const match = path.match(/^\/media\/([a-f0-9]{64})\.(jpg|png|webp)$/);
  let row = null;
  if (match)
    try {
      row = await query(env, 'SELECT type,data FROM media WHERE id=?', match[1]).first();
    } catch (error) {
      if (!/no such table/i.test(String(error?.message))) throw error;
    }
  if (!row) return new Response('Not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const binary = atob(row.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(method === 'HEAD' ? null : bytes, {
    headers: {
      'Content-Type': row.type,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
// A stored timestamp from the editor: a short parseable date, not more than a day ahead.
const validStamp = (v) =>
  typeof v === 'string' &&
  v.length <= 40 &&
  !Number.isNaN(Date.parse(v)) &&
  Date.parse(v) <= Date.now() + 864e5;
export function validateContent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'Invalid content.');
  const content = {
    text: {},
    images: {},
    projects: [],
    posts: [],
    portfolioVersion: 2,
  };
  for (const field of ['text', 'images'])
    if (
      input[field] !== undefined &&
      (!input[field] || typeof input[field] !== 'object' || Array.isArray(input[field]))
    )
      fail(400, 'Invalid content fields.');
  for (const [key, value] of Object.entries(input.text || {})) {
    if (retiredSelectors.has(key)) {
      text(value);
      continue;
    }
    if (!selectors.includes(key)) fail(400, 'Unknown text field.');
    content.text[key] = text(value);
  }
  for (const [key, value] of Object.entries(input.images || {})) {
    // Division banners, plus one photo per elevator type on the Elevators page.
    if (!divisions.includes(key) && !elevatorPhotos.includes(key)) fail(400, 'Unknown banner.');
    content.images[key] = image(value);
  }
  // Solar Calculator settings: the default electricity rate staff update from Meralco's advisory.
  if (input.settings !== undefined) {
    const settings = input.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings))
      fail(400, 'Invalid settings.');
    for (const key of Object.keys(settings))
      if (
        !['electricityRate', 'electricityRateNote', 'referralCommission', 'googleMapsKey', 'geoapifyKey', 'esriKey', 'bookingUrl', 'closedDivisions', 'contact', 'introSeconds'].includes(
          key,
        )
      )
        fail(400, 'Unknown setting.');
    content.settings = {};
    if (settings.electricityRate !== undefined) {
      const rate = settings.electricityRate;
      if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 1 || rate > 100)
        fail(400, 'Electricity rate must be between 1 and 100 PHP per kWh.');
      content.settings.electricityRate = Math.round(rate * 10000) / 10000;
    }
    // Refer & Earn commission in percent, shown on the partner page, banners and payout estimator.
    if (settings.referralCommission !== undefined) {
      const percent = settings.referralCommission;
      if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0.1 || percent > 20)
        fail(400, 'Referral commission must be between 0.1% and 20%.');
      content.settings.referralCommission = Math.round(percent * 100) / 100;
    }
    // Homepage opening length in seconds, in half-second steps.
    if (settings.introSeconds !== undefined) {
      const seconds = settings.introSeconds;
      if (
        typeof seconds !== 'number' ||
        !Number.isFinite(seconds) ||
        seconds < 1 ||
        seconds > 5 ||
        Math.round(seconds * 2) !== seconds * 2
      )
        fail(400, 'Opening animation duration must be 1 to 5 seconds, in half-second steps.');
      content.settings.introSeconds = seconds;
    }
    if (settings.electricityRateNote !== undefined)
      content.settings.electricityRateNote = text(settings.electricityRateNote, 120);
    // Browser key for the solar inquiry's property map. It is public by design; restrict it to the
    // site's addresses in Google Cloud. Only the key format is accepted here.
    if (settings.googleMapsKey !== undefined) {
      if (
        typeof settings.googleMapsKey !== 'string' ||
        !/^AIza[0-9A-Za-z_-]{35}$/.test(settings.googleMapsKey)
      )
        fail(400, 'Enter a Google Maps API key (it starts with AIza).');
      content.settings.googleMapsKey = settings.googleMapsKey;
    }
    if (settings.geoapifyKey !== undefined) {
      if (
        typeof settings.geoapifyKey !== 'string' ||
        !/^[a-zA-Z0-9_-]{16,128}$/.test(settings.geoapifyKey)
      )
        fail(400, 'Enter a valid Geoapify API key.');
      content.settings.geoapifyKey = settings.geoapifyKey;
    }
    // ArcGIS Location Platform key for Esri satellite imagery on the property pin map.
    if (settings.esriKey !== undefined) {
      if (typeof settings.esriKey !== 'string' || !/^[A-Za-z0-9._-]{20,512}$/.test(settings.esriKey))
        fail(400, 'Enter a valid ArcGIS API key.');
      content.settings.esriKey = settings.esriKey;
    }
    // Public booking page for site visits (Cal.com or a Google Calendar appointment schedule).
    if (settings.bookingUrl !== undefined) {
      const url = bookingUrl(settings.bookingUrl);
      if (!url) fail(400, 'Enter a Cal.com or Google Calendar booking page link.');
      content.settings.bookingUrl = url;
    }
    if (settings.contact !== undefined) {
      const contact = settings.contact;
      const socialDomains = { facebook: 'facebook.com', tiktok: 'tiktok.com', linkedin: 'linkedin.com' };
      if (!contact || typeof contact !== 'object' || Array.isArray(contact) ||
          Object.keys(contact).some((key) => !['email', 'phone', 'address', ...Object.keys(socialDomains)].includes(key)))
        fail(400, 'Invalid public contact details.');
      const email = text(contact.email, 254).trim();
      const phone = text(contact.phone, 40).trim();
      const address = text(contact.address, 300).trim();
      if (!validMailAddress(email) || !/^[a-z0-9._+%-]+@[a-z0-9.-]+$/i.test(email))
        fail(400, 'Enter a valid public email address.');
      if (!/^\+[\d ()-]+$/.test(phone) || !/^\+[1-9]\d{6,14}$/.test(phone.replace(/[^+\d]/g, '')))
        fail(400, 'Enter an international phone number starting with + and the country code.');
      if (!address) fail(400, 'Enter the office address.');
      content.settings.contact = { email, phone, address };
      for (const [key, domain] of Object.entries(socialDomains)) {
        const value = text(contact[key] ?? '', 500).trim();
        if (value) {
          let url;
          try { url = new URL(value); } catch {}
          if (!url || url.protocol !== 'https:' || url.username || url.password ||
              !(url.hostname === domain || url.hostname.endsWith('.' + domain)))
            fail(400, `Enter an HTTPS link on ${domain}.`);
        }
        content.settings.contact[key] = value;
      }
    }
    // Division pages closed to visitors for now (the division itself stays listed).
    if (settings.closedDivisions !== undefined) {
      const closed = settings.closedDivisions;
      if (
        !Array.isArray(closed) ||
        closed.some((id) => !divisions.includes(id)) ||
        new Set(closed).size !== closed.length
      )
        fail(400, 'Unknown division in the closed pages list.');
      content.settings.closedDivisions = closed;
    }
  }
  for (const type of ['projects', 'posts']) {
    if (!Array.isArray(input[type]) || input[type].length > 100) fail(400, 'Too many entries.');
    const ids = new Set();
    content[type] = input[type].map((p) => {
      if (
        !p ||
        typeof p !== 'object' ||
        Array.isArray(p) ||
        typeof p.id !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,100}$/.test(p.id) ||
        ids.has(p.id)
      )
        fail(400, 'Each entry needs a unique valid ID.');
      ids.add(p.id);
      if (!['draft', 'published'].includes(p.status)) fail(400, 'Invalid publication status.');
      const row = {
        id: p.id,
        title: text(p.title, 200),
        status: p.status,
        sample: Boolean(p.sample),
        image: image(p.image || ''),
        cover: image(
          ['architecture.jpg', 'solar.jpg', 'construction.jpg', 'development.jpg'].includes(p.cover)
            ? 'assets/' + p.cover
            : p.cover || '',
        ),
        createdAt:
          typeof p.createdAt === 'string' &&
          p.createdAt.length <= 40 &&
          !Number.isNaN(Date.parse(p.createdAt))
            ? p.createdAt
            : new Date().toISOString(),
        // Keep each entry's own last-edit time, so saving one post does not re-date the rest.
        updatedAt: validStamp(p.updatedAt) ? p.updatedAt : new Date().toISOString(),
      };
      for (const key of [
        'location',
        'capacity',
        'system',
        'projectCost',
        'roi',
        'annualMaintenance',
        'roofType',
        'engineeringChallenges',
        'clientFeedback',
        'previewAssumptions',
        'description',
        'summary',
        'body',
        'division',
        'provider',
        'source',
        'photoSource',
      ])
        if (p[key] !== undefined) row[key] = text(p[key], key === 'body' ? 20000 : 5000);
      for (const key of ['source', 'photoSource'])
        if (row[key] && !/^https:\/\//.test(row[key])) fail(400, 'Reference links must use HTTPS.');
      if (type === 'projects') {
        // Each division has its own categories; older records have no division (solar).
        const division = p.division === undefined ? 'solar' : p.division;
        if (!Object.hasOwn(projectDivisions, division)) fail(400, 'Invalid division.');
        if (!projectDivisions[division].includes(p.sector)) fail(400, 'Invalid sector.');
        row.division = division;
        row.sector = p.sector;
        row.reference = Boolean(p.reference);
        if (p.gallery !== undefined && !Array.isArray(p.gallery))
          fail(400, 'Invalid project gallery.');
        if (p.gallery?.length > 3) fail(400, 'Maximum three images per project.');
        row.gallery = (p.gallery || []).map((g) => {
          if (!g || typeof g !== 'object' || Array.isArray(g)) fail(400, 'Invalid project photo.');
          return {
            src: image(g.src),
            caption: text(g.caption || ''),
            source: /^https:\/\//.test(g.source || '') ? text(g.source) : '',
          };
        });
      }
      return row;
    });
  }
  if (input.products !== undefined)
    content.products = validateProducts(input.products, { text, image, fail });
  return content;
}
async function getContent(env, published = false) {
  const row = await query(env, 'SELECT * FROM content WHERE id=1').first();
  const value = row
    ? JSON.parse(row.body)
    : { text: {}, images: {}, projects: [], posts: [], portfolioVersion: 2 };
  if (published)
    for (const type of ['posts', 'projects', 'products'])
      if (Array.isArray(value[type]))
        value[type] = value[type].filter((p) => p.status === 'published');
  return { content: value, version: row?.version || 0 };
}
async function notifyAccount(env, context, email, subject, message) {
  const delivery = (async () => {
    const settings = await mailSettings(env, query);
    if (settings?.connection.fingerprint)
      await sendMail(settings.connection, email, subject, message);
  })().catch(() => console.error('Techouse account notification failed.'));
  if (context?.waitUntil) context.waitUntil(delivery);
  else await delivery;
}

async function route(request, env, context) {
  const url = new URL(request.url),
    path = url.pathname;
  if (!env.AUTH_KEY || !/^[a-f0-9]{64}$/.test(env.AUTH_KEY))
    fail(503, 'Server security configuration is incomplete.');
  const read = ['GET', 'HEAD'].includes(request.method);
  const staffApi = /^\/api\/(?:admin|auth)(?:\/|$)/.test(path);
  const signInPage = ['/admin', '/admin/', '/admin.html'].includes(path);
  const onOffice = env.OFFICE_ORIGIN === url.origin;
  if (env.OFFICE_ORIGIN && !onOffice) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(path);
    } catch {
      fail(400, 'Invalid URL.');
    }
    if (/^\/(?:admin|office|staff)(?:\.html)?(?:\/|$)|^\/api\/(?:admin|auth)(?:\/|$)/i.test(decodedPath))
      return json({ error: 'Not found.' }, 404, { 'Cache-Control': 'no-store' });
  }
  const officialOrigin = 'https://techouseph.com';
  const officialSite = env.APP_ORIGIN === officialOrigin;
  const onOfficialSite = officialSite && url.origin === officialOrigin;
  if (officialSite && read && url.hostname === 'www.techouseph.com') {
    const canonical = new URL(officialOrigin);
    canonical.pathname = path === '/index.html' ? '/' : path;
    canonical.search = url.search;
    return Response.redirect(canonical, 301);
  }
  if (onOfficialSite && read && path === '/robots.txt') {
    return new Response(request.method === 'HEAD' ? null : robotsTxt(officialOrigin), {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  if (onOfficialSite && read && path === '/sitemap.xml') {
    const { content } = await getContent(env, true);
    return new Response(request.method === 'HEAD' ? null : sitemapXml(officialOrigin, content), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }
  if (onOffice && read && (path === '/' || path === '/index.html'))
    return Response.redirect(new URL('/admin', url), 302);
  if (request.method === 'OPTIONS') return new Response(null, { status: 405 });
  if (read && path.startsWith('/media/')) return serveMedia(env, path, request.method);
  if (path.startsWith('/api/') && !read)
    origin(request, staffApi ? env.OFFICE_ORIGIN || env.APP_ORIGIN : env.APP_ORIGIN);
  if (onOffice && path.startsWith('/api/') && !staffApi) fail(404, 'Not found.');
  if (
    request.method === 'POST' &&
    ['/api/inquiry/otp/send', '/api/inquiry/otp/verify'].includes(path)
  )
    return inquiryEmailRoute(request, env, path.split('/').at(-1), {
      query,
      rate,
      body,
      fail,
      json,
    });
  if (path === '/api/bootstrap.js' && request.method === 'GET') {
    const { content } = await getContent(env, true);
    return new Response(
      `window.TechouseBoot=${JSON.stringify(content).replace(/</g, '\\u003c')};window.TechouseInquiryOtp=${await inquiryEmailRequired(env, query)};window.TechouseOfficeSeparate=${Boolean(env.OFFICE_ORIGIN)};`,
      { headers: { 'Content-Type': 'application/javascript' } },
    );
  }
  if (path === '/api/auth/setup' && request.method === 'POST') {
    await rate(env, 'setup:' + (request.headers.get('cf-connecting-ip') || 'local'), 10);
    const input = await body(request);
    if (
      typeof input.token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.token) ||
      typeof input.password !== 'string' ||
      input.password.length < 16 ||
      input.password.length > 256
    )
      fail(400, 'Use the one-time setup link and a password of 16–256 characters.');
    const digest = await hash(input.token);
    const invite = await query(
      env,
      'SELECT email FROM invitations WHERE token=? AND expires>?',
      digest,
      Date.now(),
    ).first();
    if (!invite) fail(403, 'Setup link is invalid or expired.');
    const result = await query(
      env,
      'INSERT OR IGNORE INTO users(email,password) SELECT email,? FROM invitations WHERE token=? AND expires>?',
      await passwordHash(input.password),
      digest,
      Date.now(),
    ).run();
    if (!result.meta.changes) fail(409, 'This account has already been created.');
    await query(env, 'DELETE FROM invitations WHERE token=?', digest).run();
    await audit(env, invite.email, 'account_provisioned');
    return json({ email: invite.email });
  }
  if (path === '/api/auth/forgot-password' && request.method === 'POST') {
    await rate(
      env,
      'password-reset-ip:' + (request.headers.get('cf-connecting-ip') || 'local'),
      12,
      3600,
    );
    const input = await body(request);
    const email =
      typeof input.email === 'string' ? input.email.trim().toLowerCase().slice(0, 254) : '';
    try {
      await rate(env, 'password-reset-email:' + email, 3, 3600);
    } catch (error) {
      if (error.status !== 429) throw error;
      return json({ ok: true });
    }
    const reset = async () => {
      const user = await query(
        env,
        'SELECT email FROM users WHERE email=? AND mfa IS NOT NULL',
        email,
      ).first();
      const settings = await mailSettings(env, query);
      if (!user || !settings?.connection.fingerprint) return;
      const token = random();
      const digest = await hash(token);
      const now = Date.now();
      const inserted = await query(
        env,
        'INSERT INTO password_resets(email,token,expires) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET token=excluded.token,expires=excluded.expires WHERE expires<=? RETURNING email',
        email,
        digest,
        now + 30 * 60000,
        now,
      ).first();
      if (!inserted) return;
      try {
        await sendMail(
          settings.connection,
          email,
          'Reset your Techouse password',
          `This link expires in 30 minutes. You will still need your authenticator to sign in. If you did not request a reset, ignore this email.\n${new URL('/admin#reset=' + token, env.OFFICE_ORIGIN || env.APP_ORIGIN)}`,
        );
      } catch (error) {
        await query(env, 'DELETE FROM password_resets WHERE token=?', digest).run();
        throw error;
      }
    };
    const delivery = reset().catch(() => console.error('Techouse password reset email failed.'));
    if (context?.waitUntil) context.waitUntil(delivery);
    else await delivery;
    return json({ ok: true });
  }
  if (path === '/api/auth/reset-password' && request.method === 'POST') {
    await rate(
      env,
      'password-reset-submit:' + (request.headers.get('cf-connecting-ip') || 'local'),
      12,
      3600,
    );
    const input = await body(request);
    if (
      typeof input.token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(input.token) ||
      typeof input.password !== 'string' ||
      input.password.length < 16 ||
      input.password.length > 256
    )
      fail(400, 'Use a valid reset link and a password of 16 to 256 characters.');
    const digest = await hash(input.token);
    const record = await query(
      env,
      'SELECT email FROM password_resets WHERE token=? AND expires>?',
      digest,
      Date.now(),
    ).first();
    if (!record) fail(400, 'This reset link is invalid or expired.');
    // The database trigger consumes the link and revokes sessions in the same update.
    const updated = await query(
      env,
      'UPDATE users SET password=? WHERE email=? AND mfa IS NOT NULL AND EXISTS (SELECT 1 FROM password_resets WHERE email=users.email AND token=? AND expires>?)',
      await passwordHash(input.password),
      record.email,
      digest,
      Date.now(),
    ).run();
    if (!updated.meta.changes) fail(400, 'This reset link is invalid or expired.');
    await audit(env, record.email, 'password_reset');
    await notifyAccount(
      env,
      context,
      record.email,
      'Your Techouse password was reset',
      'Your password was reset and existing sessions were signed out. Contact your Techouse administrator if this was unexpected.',
    );
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(env, '', 0) });
  }
  if (path === '/api/admin/inquiry-verification') {
    const active = await session(request, env, 'admin');
    const settings = await inquiryEmailSettings(env, query);
    if (request.method === 'GET') {
      const blockedReason = !settings.available
        ? 'Apply the inquiry verification settings migration before changing this setting.'
        : await inquiryEmailReadiness(env, query);
      return json({ ...settings, blockedReason });
    }
    if (request.method !== 'PUT') fail(405, 'Method not allowed.');
    csrf(request, active);
    if (!settings.available) fail(409, 'Apply the inquiry verification settings migration first.');
    await rate(env, 'inquiry-verification-settings:' + active.email, 5);
    const { required, password } = await body(request);
    if (typeof required !== 'boolean') fail(400, 'Choose whether to require email verification.');
    const user = await query(env, 'SELECT password FROM users WHERE email=?', active.email).first();
    if (
      typeof password !== 'string' ||
      password.length > 256 ||
      !(await verifyPassword(password, user.password))
    )
      fail(403, 'Confirm your current password.');
    if (required) {
      const blockedReason = await inquiryEmailReadiness(env, query);
      if (blockedReason) fail(409, blockedReason);
    }
    await query(
      env,
      'INSERT INTO inquiry_email_settings(id,required) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET required=excluded.required',
      Number(required),
    ).run();
    await audit(env, active.email, required ? 'inquiry_otp_enabled' : 'inquiry_otp_disabled');
    return json({ required });
  }
  const isBugReport = path === '/api/admin/bug-report' || path === '/api/admin/bug-report/update';
  let bugReportActor;
  if (isBugReport) {
    bugReportActor = await session(request, env, 'admin');
    if (request.method === 'POST') csrf(request, bugReportActor);
    const { count } = await query(
      env,
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name IN ('bug_reports','bug_report_updates')",
    ).first();
    if (count !== 2) fail(503, 'Bug reports are unavailable until the database setup is complete.');
  }
  if (path === '/api/admin/bug-report' && request.method === 'GET') {
    const reference = url.searchParams.get('reference');
    if (reference) {
      const report = await query(
        env,
        `SELECT id, reference, reporter, title, page, steps, expected, actual, attachment_name, sent_at
         FROM bug_reports WHERE reference=? AND sent_at IS NOT NULL`,
        reference,
      ).first();
      if (!report) fail(404, 'Bug report not found.');
      const { results: updates } = await query(
        env,
        'SELECT author, status, note, created_at FROM bug_report_updates WHERE report_id=? ORDER BY id DESC LIMIT 100',
        report.id,
      ).all();
      return json({ report, updates });
    }
    const cursor = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
    if (!Number.isSafeInteger(cursor) || cursor < 1) fail(400, 'Invalid report list cursor.');
    const { results } = await query(
      env,
      `SELECT r.id, r.reference, r.title, r.page, r.sent_at,
         COALESCE((SELECT u.status FROM bug_report_updates u WHERE u.report_id=r.id ORDER BY u.id DESC LIMIT 1), 'submitted') AS status
       FROM bug_reports r WHERE r.sent_at IS NOT NULL AND r.id<?
       ORDER BY r.id DESC LIMIT 21`,
      cursor,
    ).all();
    const reports = results.slice(0, 20);
    const recipient = env.BUG_REPORT_TO?.trim();
    const deliveryReady = validMailAddress(recipient) &&
      Boolean((await mailSettings(env, query))?.connection.fingerprint);
    return json({ reports, next: results.length > 20 ? reports.at(-1).id : null, deliveryReady });
  }
  if (path === '/api/admin/bug-report/update' && request.method === 'POST') {
    const active = bugReportActor;
    const { reference, status, note } = await body(request);
    if (typeof reference !== 'string' || !['submitted', 'acknowledged', 'in_progress', 'resolved'].includes(status) ||
        typeof note !== 'string' || !note.trim() || note.trim().length > 2000)
      fail(400, 'Choose a status and enter an update of up to 2,000 characters.');
    await rate(env, 'bug-report-update:' + active.email, 30, 3600);
    const update = await query(
      env,
      `INSERT INTO bug_report_updates(report_id,author,status,note,created_at)
       SELECT id,?,?,?,? FROM bug_reports WHERE reference=? AND sent_at IS NOT NULL
       RETURNING author,status,note,created_at`,
      active.email, status, note.trim(), Date.now(), reference,
    ).first();
    if (!update) fail(404, 'Bug report not found.');
    return json({ update }, 201);
  }
  if (path === '/api/admin/bug-report' && request.method === 'POST') {
    const active = bugReportActor;
    const input = await body(request);
    const { id } = input;
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
      fail(400, 'The report reference is invalid.');
    const fields = [
      ['title', 'Title', 120],
      ['page', 'Page or screen', 300],
      ['steps', 'Steps to reproduce', 2000],
      ['expected', 'Expected result', 1200],
      ['actual', 'Actual result', 2000],
    ];
    const details = fields.map(([key, label, max]) => {
      const value = typeof input[key] === 'string' ? input[key].trim() : '';
      if (!value || value.length > max) fail(400, `Enter ${label.toLowerCase()} (up to ${max} characters).`);
      return `${label}\n${value}`;
    });

    let attachment;
    if (input.attachment) {
      const { name, content } = input.attachment;
      if (
        typeof name !== 'string' || name.length > 120 ||
        typeof content !== 'string' || content.length > 2796204 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(content) || content.length % 4
      ) fail(400, 'Attach one PNG, JPEG, WebP or PDF file up to 2 MB.');
      const bytes = Buffer.from(content, 'base64');
      const ext = name.toLowerCase().split('.').at(-1);
      const head = bytes.subarray(0, 12);
      const type =
        ext === 'png' && head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
          ? 'image/png'
          : ['jpg', 'jpeg'].includes(ext) && head.subarray(0, 3).toString('hex') === 'ffd8ff'
            ? 'image/jpeg'
            : ext === 'webp' && head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP'
              ? 'image/webp'
              : ext === 'pdf' && head.toString('ascii', 0, 5) === '%PDF-'
                ? 'application/pdf'
                : null;
      if (!type || bytes.length > 2 * 1024 * 1024)
        fail(400, 'Attach one PNG, JPEG, WebP or PDF file up to 2 MB.');
      attachment = { filename: name.replace(/[^a-z0-9._ -]/gi, '_'), content, type };
    }

    const reference = 'TH-BUG-' + id.toUpperCase();
    const payloadHash = await hash(JSON.stringify([details, attachment]));
    const prior = await query(
      env, 'SELECT reporter,payload_hash,sent_at FROM bug_reports WHERE reference=?', reference,
    ).first();
    if (prior && (prior.reporter !== active.email || prior.payload_hash !== payloadHash))
      fail(409, 'This report reference belongs to another submission.');
    if (prior?.sent_at) return json({ reference }, 200);
    const recipient = env.BUG_REPORT_TO?.trim();
    const settings = await mailSettings(env, query);
    if (!validMailAddress(recipient) || !settings?.connection.fingerprint)
      fail(503, 'Bug report email is not configured. Contact your site administrator.');

    await rate(env, 'bug-report:' + active.email, 5, 3600);
    const attempt = Date.now();
    const claim = await query(
      env,
      `INSERT INTO bug_reports(reference,reporter,title,page,steps,expected,actual,attachment_name,payload_hash,attempt_at)
       VALUES(?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(reference) DO UPDATE SET attempt_at=excluded.attempt_at
       WHERE bug_reports.reporter=excluded.reporter AND bug_reports.payload_hash=excluded.payload_hash
         AND bug_reports.sent_at IS NULL AND (bug_reports.attempt_at IS NULL OR bug_reports.attempt_at<?)
       RETURNING id`,
      reference, active.email, input.title.trim(), input.page.trim(), input.steps.trim(),
      input.expected.trim(), input.actual.trim(), attachment?.filename ?? null, payloadHash, attempt,
      attempt - 30000,
    ).first();
    if (!claim) fail(409, 'This report is already being processed. Wait a moment and try again.');
    try {
      await sendMail(
        settings.connection,
        recipient,
        `[${reference}] ${input.title.trim().replace(/[\r\n]+/g, ' ')}`,
        [`Reference: ${reference}\nReported by: ${active.email}`, ...details].join('\n\n'),
        await hash(active.email + ':' + reference),
        attachment,
      );
    } catch {
      await query(env, 'UPDATE bug_reports SET attempt_at=NULL WHERE id=? AND attempt_at=?', claim.id, attempt).run();
      fail(502, 'The email provider could not confirm delivery. Your report is still in the form. Try again.');
    }
    await query(env, 'UPDATE bug_reports SET sent_at=?, attempt_at=NULL WHERE id=? AND attempt_at=?', Date.now(), claim.id, attempt).run();
    return json({ reference }, 201);
  }
  if (path === '/api/admin/mail' || path === '/api/admin/mail/test') {
    const active = await session(request, env, 'admin');
    if (path.endsWith('/test') && request.method === 'POST') {
      csrf(request, active);
      await rate(env, 'mail-test:' + active.email, 3, 3600);
      const { recipient: testRecipient } = await body(request);
      const settings = await mailSettings(env, query);
      const connection = settings?.connection;
      if (!connection?.fingerprint)
        fail(409, 'Save a configured email provider first.');
      const recipient = testRecipient === undefined ? settings.recipient : testRecipient;
      if (!validMailAddress(recipient)) fail(400, 'Enter one valid test email address.');
      const at = Date.now();
      let status = 'accepted';
      try {
        await sendMail(
          connection,
          recipient,
          'Techouse Construction | Email delivery test',
          `Techouse Construction sent this message to verify email delivery from the Back Office.\n\nNo inquiry was created and no action is required.\n\nOpen the Back Office\n${new URL('/office.html#/office/inquiries', env.OFFICE_ORIGIN || env.APP_ORIGIN)}`,
        );
      } catch (error) {
        console.warn('Techouse email test failed', {
          provider: settings.provider,
          httpStatus: Number.isInteger(error.providerStatus) ? error.providerStatus : null,
          reason: error.providerStatus ? 'provider_response' :
            error.name === 'TimeoutError' || error.name === 'AbortError' ? 'timeout' : 'request_error',
        });
        status = error.providerStatus === 429
          ? 'limited'
          : error.providerStatus === 401 || error.providerStatus === 403
            ? 'rejected'
            : 'failed';
      }
      if (connection.canConfigure)
        await query(
          env,
          `INSERT INTO mail_connections(provider,test_fingerprint,test_at,test_recipient,test_status)
           VALUES(?,?,?,?,?) ON CONFLICT(provider) DO UPDATE
           SET test_fingerprint=excluded.test_fingerprint,test_at=excluded.test_at,
               test_recipient=excluded.test_recipient,test_status=excluded.test_status
           WHERE mail_connections.test_at IS NULL OR mail_connections.test_at<=excluded.test_at`,
          settings.provider, connection.fingerprint, at, recipient, status,
        ).run();
      if (status !== 'accepted') {
        const messages = {
          limited: 'The provider rate limit or sending quota blocked this test.',
          rejected: 'The provider rejected the test. Check the API key, verified sender and allowed recipients.',
          failed: 'The provider did not accept the test. Try again or check the provider logs.',
        };
        return json({ error: messages[status], test: { at, recipient, status } }, 502);
      }
      await audit(env, active.email, 'mail_test_sent');
      return json({ ok: true, test: { at, recipient, status } });
    }
    if (path === '/api/admin/mail' && request.method === 'PUT') {
      csrf(request, active);
      await rate(env, 'mail-settings:' + active.email, 5, 900);
      const { provider, recipient, password, sender, apiKey, useWorkerSettings } = await body(request);
      const user = await query(
        env,
        'SELECT password FROM users WHERE email=?',
        active.email,
      ).first();
      if (
        typeof password !== 'string' ||
        password.length > 256 ||
        !(await verifyPassword(password, user.password))
      )
        fail(403, 'Confirm your current password.');
      if (!mailProviders.includes(provider) || !validMailAddress(recipient))
        fail(400, 'Choose a provider and enter one valid destination email.');
      if (sender !== undefined && sender !== '' && !validMailAddress(sender))
        fail(400, 'Enter a valid sender email address.');
      if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length > 512 || /[^!-~]/.test(apiKey)))
        fail(400, 'Enter a valid provider API key.');
      if (useWorkerSettings !== undefined && typeof useWorkerSettings !== 'boolean')
        fail(400, 'Choose whether to use the Worker settings.');
      if (useWorkerSettings && (sender || apiKey))
        fail(400, 'Clear the sender and API key fields to switch to the Worker settings.');
      const saveSettings = query(
        env,
        'INSERT INTO mail_settings(id,provider,recipient,since) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET provider=excluded.provider,recipient=excluded.recipient',
        provider,
        recipient,
        Date.now(),
      );
      if (sender || apiKey || useWorkerSettings) {
        const connection = await mailConnection(env, query, provider);
        if (!connection.canConfigure) fail(409, 'Apply the mail connection migration first.');
        const saveConnection = useWorkerSettings
          ? query(
              env,
              'UPDATE mail_connections SET sender=NULL,encrypted_key=NULL,test_fingerprint=NULL,test_at=NULL,test_recipient=NULL,test_status=NULL WHERE provider=?',
              provider,
            )
          : query(
              env,
              `INSERT INTO mail_connections(provider,sender,encrypted_key) VALUES(?,?,?)
               ON CONFLICT(provider) DO UPDATE SET
                 sender=COALESCE(excluded.sender,mail_connections.sender),
                 encrypted_key=COALESCE(excluded.encrypted_key,mail_connections.encrypted_key),
                 test_fingerprint=NULL,test_at=NULL,test_recipient=NULL,test_status=NULL`,
              provider,
              sender || null,
              apiKey ? encryptMailKey(env, provider, apiKey) : null,
            );
        await env.DB.batch([saveConnection, saveSettings]);
      } else {
        await saveSettings.run();
      }
      await audit(env, active.email, 'mail_settings_changed');
      return json({ ok: true });
    }
    if (path === '/api/admin/mail' && request.method === 'GET') {
      const settings = await mailSettings(env, query);
      const connections = await Promise.all(mailProviders.map(async (provider) => {
        const connection = settings?.provider === provider
          ? settings.connection
          : await mailConnection(env, query, provider);
        return [provider, {
          sender: connection.from,
          keySource: connection.keySource,
          ready: Boolean(connection.fingerprint),
          canConfigure: connection.canConfigure,
          lastTest: connection.lastTest,
        }];
      }));
      return json({
        provider: settings?.provider || 'resend',
        recipient: settings?.recipient || '',
        ready: Object.fromEntries(connections.map(([provider, connection]) => [provider, connection.ready])),
        connections: Object.fromEntries(connections),
      });
    }
    fail(405, 'Method not allowed.');
  }
  if (path === '/api/auth/login' && request.method === 'POST') {
    const input = await body(request);
    const email = String(input.email || '')
      .toLowerCase()
      .trim();
    const address = request.headers.get('cf-connecting-ip') || 'local';
    await rate(env, 'login-ip:' + address, 30);
    // Lock an account per network address, so an outsider guessing passwords cannot lock staff
    // out. The wider per-account cap still slows guessing spread across many addresses.
    await rate(env, 'login-user:' + address + ':' + email, 8);
    await rate(env, 'login-account:' + email, 60);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', email).first();
    const dummy = 'scrypt$16384$8$5$00000000000000000000000000000000$' + '0'.repeat(64);
    if (typeof input.password !== 'string' || input.password.length > 256)
      fail(401, 'Invalid sign-in details.');
    const valid = await verifyPassword(input.password, user?.password || dummy);
    if (!valid || !user) {
      await audit(env, 'anonymous', 'login_failed');
      fail(401, 'Invalid sign-in details.');
    }
    await audit(env, email, 'password_verified');
    return authenticatorChallenge(env, email, user.mfa ? 'mfa' : 'enroll');
  }
  if (path === '/api/auth/verify' && request.method === 'POST') {
    const s = await session(request, env);
    if (!['mfa', 'enroll'].includes(s.kind)) fail(403, 'Sign in again.');
    csrf(request, s);
    const attempt = await query(
      env,
      'UPDATE sessions SET attempts=attempts+1 WHERE id=? AND attempts<5 RETURNING attempts',
      s.id,
    ).first();
    if (!attempt) fail(429, 'Too many verification attempts. Sign in again.');
    // The per-session cap resets with each new password sign-in, so also cap
    // second-factor guesses per account to slow TOTP guessing with a known password.
    await rate(env, 'mfa-user:' + s.email, 20, 3600);
    const input = await body(request);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', s.email).first();
    const expectedMfa = s.kind === 'enroll' ? s.secret : user?.mfa;
    if (!expectedMfa) fail(401, 'Sign in again to set up your authenticator.');
    const secret = await seal(expectedMfa, env, true);
    const now = Math.floor(Date.now() / 30000);
    let step = -1;
    for (const n of [now - 1, now, now + 1])
      if (n > user.last_step && equal(input.code || '', await totp(secret, n))) step = n;
    let recovery = null;
    if (step < 0 && s.kind === 'mfa' && typeof input.code === 'string') {
      const codes = JSON.parse(user.recovery);
      const digest = await hash(input.code.trim());
      if (codes.includes(digest)) recovery = codes.filter((v) => v !== digest);
    }
    if (step < 0 && !recovery) fail(401, 'Invalid or already-used code.');
    let recoveryCodes;
    if (s.kind === 'enroll') {
      recoveryCodes = Array.from({ length: 8 }, () => random(12));
      const result = await query(
        env,
        'UPDATE users SET mfa=?,last_step=?,recovery=? WHERE email=? AND mfa IS NULL',
        s.secret,
        step,
        JSON.stringify(await Promise.all(recoveryCodes.map(hash))),
        s.email,
      ).run();
      if (!result.meta.changes) fail(409, 'Authenticator already enrolled. Sign in again.');
    } else {
      const result = recovery
        ? await query(
            env,
            'UPDATE users SET recovery=? WHERE email=? AND recovery=? AND mfa=?',
            JSON.stringify(recovery),
            s.email,
            user.recovery,
            expectedMfa,
          ).run()
        : await query(
            env,
            'UPDATE users SET last_step=? WHERE email=? AND last_step<? AND mfa=?',
            step,
            s.email,
            step,
            expectedMfa,
          ).run();
      if (!result.meta.changes) fail(401, 'Code already used.');
    }
    await query(
      env,
      'DELETE FROM sessions WHERE email=? AND EXISTS (SELECT 1 FROM users WHERE email=? AND mfa=?)',
      s.email,
      s.email,
      expectedMfa,
    ).run();
    const full = await issue(env, s.email, 'admin', null, expectedMfa);
    await audit(env, s.email, 'mfa_login');
    await notifyAccount(
      env,
      context,
      s.email,
      'New Techouse sign-in',
      'Your Techouse account signed in after authenticator verification. Contact your administrator if this was unexpected.',
    );
    return json({ csrf: full.csrf, ...(recoveryCodes ? { recoveryCodes } : {}) }, 200, {
      'Set-Cookie': cookie(env, full.token, full.age),
    });
  }
  if (path === '/api/auth/session' && request.method === 'GET') {
    const s = await session(request, env, 'admin');
    return json({ email: s.email, csrf: s.csrf });
  }
  if (['/api/auth/password', '/api/auth/mfa/remove'].includes(path) && request.method === 'POST') {
    const active = await session(request, env, 'admin');
    csrf(request, active);
    await rate(env, 'account-security:' + active.email, 5);
    const input = await body(request);
    const user = await query(env, 'SELECT * FROM users WHERE email=?', active.email).first();
    if (
      typeof input.password !== 'string' ||
      input.password.length > 256 ||
      !(await verifyPassword(input.password, user.password))
    )
      fail(401, 'Re-verification failed.');
    const secret = await seal(user.mfa, env, true);
    const now = Math.floor(Date.now() / 30000);
    let step = -1;
    for (const n of [now - 1, now, now + 1])
      if (n > user.last_step && equal(input.code || '', await totp(secret, n))) step = n;
    let recovery = JSON.parse(user.recovery);
    if (step < 0) {
      const digest = await hash(String(input.code || '').trim());
      if (!recovery.includes(digest))
        fail(401, 'Use a fresh authenticator code or unused recovery code.');
      recovery = recovery.filter((x) => x !== digest);
    }
    const remove = path.endsWith('/remove');
    if (
      !remove &&
      (typeof input.newPassword !== 'string' ||
        input.newPassword.length < 16 ||
        input.newPassword.length > 256 ||
        input.newPassword === input.password)
    )
      fail(400, 'Choose a different password with 16–256 characters.');
    const result = await query(
      env,
      'UPDATE users SET password=?,mfa=?,last_step=?,recovery=? WHERE email=? AND password=? AND last_step=? AND recovery=?',
      remove ? user.password : await passwordHash(input.newPassword),
      remove ? null : user.mfa,
      remove ? -1 : Math.max(step, user.last_step),
      remove ? '[]' : JSON.stringify(recovery),
      user.email,
      user.password,
      user.last_step,
      user.recovery,
    ).run();
    if (!result.meta.changes) fail(409, 'Account changed. Sign in and try again.');
    await query(env, 'DELETE FROM sessions WHERE email=?', user.email).run();
    await audit(env, user.email, remove ? 'mfa_removed' : 'password_changed');
    if (remove)
      return authenticatorChallenge(env, user.email, 'enroll', {
        ok: true,
        reenroll: true,
        email: user.email,
      });
    return json({ ok: true, reenroll: false }, 200, {
      'Set-Cookie': cookie(env, '', 0),
    });
  }
  if (path === '/api/admin/bootstrap.js' && request.method === 'GET') {
    const active = await session(request, env, 'admin');
    const saved = await getContent(env);
    const payload = JSON.stringify({
      email: active.email,
      csrf: active.csrf,
      ...(env.OFFICE_ORIGIN ? { publicOrigin: env.APP_ORIGIN } : {}),
      version: saved.version,
    }).replace(/</g, '\\u003c');
    return new Response(
      `window.TechouseAdmin=${payload};window.TechouseBoot=${JSON.stringify(saved.content).replace(/</g, '\\u003c')};`,
      { headers: { 'Content-Type': 'application/javascript' } },
    );
  }
  if (path === '/office.html') {
    try {
      await session(request, env, 'admin');
    } catch {
      return Response.redirect(new URL('/admin', url).href, 302);
    }
    const asset = await env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
    const html = (await asset.text()).replace(
      '<script src="icons.js',
      '<script src="/platform-mode.js"></script><script src="/api/admin/bootstrap.js"></script><script src="/secure-office.js" defer></script><script src="icons.js',
    );
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
  if (path === '/api/auth/logout' && request.method === 'POST') {
    const s = await session(request, env);
    csrf(request, s);
    await query(env, 'DELETE FROM sessions WHERE id=?', s.id).run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie(env, '', 0) });
  }
  if (path === '/api/admin/settings/unlock' && request.method === 'POST') {
    const active = await session(request, env, 'admin');
    csrf(request, active);
    await rate(env, 'settings-unlock:' + active.email, 5);
    const input = await body(request);
    const user = await query(env, 'SELECT password FROM users WHERE email=?', active.email).first();
    if (
      !user ||
      typeof input.password !== 'string' ||
      input.password.length > 256 ||
      !(await verifyPassword(input.password, user.password))
    ) {
      await audit(env, active.email, 'settings_unlock_failed');
      fail(401, 'That password is not correct.');
    }
    const expires = Math.min(Date.now() + UNLOCK_SECONDS * 1000, active.expires);
    await audit(env, active.email, 'settings_unlocked');
    return json({ token: `${expires}.${await unlockSignature(env, active.id, expires)}`, expires });
  }
  if (path === '/api/admin/content') {
    const s = await session(request, env, 'admin');
    if (request.method === 'GET') return json(await getContent(env));
    if (request.method === 'PUT') {
      csrf(request, s);
      // Room for three new photos alongside older content that still carries photos inline.
      const input = await body(request, 12_000_000);
      const value = await storeMedia(env, validateContent(input.content));
      const stored = await query(env, 'SELECT body FROM content WHERE id=1').first();
      const changed = sensitiveChanged(
        stored ? JSON.parse(stored.body).settings : {},
        value.settings,
      );
      if (changed.length && !(await unlocked(request, env, s)))
        fail(403, 'Confirm your password to change company settings, then save again.');
      // D1 stores the whole record in one row (about 2 MB at most); refuse before the database does.
      // Photos live in the media table, so only text counts here.
      const size = new TextEncoder().encode(JSON.stringify(value)).length;
      if (size > 1_900_000)
        fail(
          413,
          `The website text is too large to save (${(size / 1_000_000).toFixed(1)} MB; the limit is 1.9 MB). Shorten some descriptions or posts, then try again.`,
        );
      const result = await query(
        env,
        'UPDATE content SET body=?,version=version+1 WHERE id=1 AND version=?',
        JSON.stringify(value),
        Number(input.version),
      ).run();
      if (!result.meta.changes) fail(409, 'Content changed elsewhere. Reload before saving.');
      await pruneMedia(env, JSON.stringify(value));
      await audit(env, s.email, 'content_saved');
      if (changed.length) await audit(env, s.email, 'settings_changed:' + changed.join(','));
      return json(await getContent(env));
    }
    fail(405, 'Method not allowed.');
  }
  if (path === '/api/admin/calendar')
    return calendarView(request, env, { session, rate, json, fail });
  const insight = await insightsRoute(request, env, path, {
    query,
    rate,
    body,
    fail,
    json,
    hash,
    session,
    csrf,
    audit,
    equal,
  });
  if (insight) return insight;
  if (path.startsWith('/api/')) fail(404, 'Not found.');
  if (!['GET', 'HEAD'].includes(request.method)) fail(405, 'Method not allowed.');
  if (signInPage) {
    const asset = await env.ASSETS.fetch(new Request(new URL('/admin.html', url), request));
    if (!onOffice || !asset.ok || request.method === 'HEAD') return asset;
    const html = (await asset.text()).replace('href="/"', `href="${new URL('/', env.APP_ORIGIN).href}"`);
    return new Response(html, { status: asset.status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  // Public pages (/, /partnership, /divisions/solar …) all serve the app shell with their own
  // title, description and canonical address; other extensionless addresses get it with a 404.
  const publicPage = !onOffice && isPublicPath(path);
  if (publicPage || (isPageLike(path) && !onOffice)) {
    const shell = await env.ASSETS.fetch(new Request(new URL('/index.html', url)));
    if (!shell.ok) return shell;
    const { content } = publicPage ? await getContent(env, true) : { content: null };
    const page = pageHtml(await shell.text(), {
      path: publicPage ? path : '/not-found',
      content,
      official: onOfficialSite ? officialOrigin : '',
    });
    const html = page.html.replace(
      '<script src="icons.js',
      '<script src="/platform-mode.js"></script><script src="/api/bootstrap.js"></script><script src="icons.js',
    );
    const headers = new Headers(shell.headers);
    // The HTML differs per page, so the shell file's validators do not describe it.
    headers.delete('ETag');
    headers.delete('Last-Modified');
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'no-cache');
    return new Response(request.method === 'HEAD' ? null : html, {
      status: page.found ? 200 : 404,
      headers,
    });
  }
  const asset = await env.ASSETS.fetch(request);
  return asset;
}
export default {
  async fetch(request, env, context) {
    let response;
    try {
      response = await route(request, env, context);
    } catch (error) {
      if (!error.status) console.error('Unhandled request error', request.method, new URL(request.url).pathname, error);
      response = json(
        {
          error: error.status ? error.message : 'Server error. Please try again.',
        },
        error.status || 500,
      );
    }
    const headers = new Headers(response.headers);
    if (env.OFFICE_ORIGIN === new URL(request.url).origin)
      headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    const pathname = new URL(request.url).pathname;
    const publicPage = isPublicPath(pathname);
    const scriptSources = publicPage
      ? "'self' https://maps.googleapis.com https://maps.gstatic.com"
      : "'self'";
    headers.set(
      'Content-Security-Policy',
      // Google Maps (solar inquiry property pin) needs its documented script, image, data and
      // worker sources; everything else stays on this origin.
      `default-src 'self'; script-src ${scriptSources}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://maps.geoapify.com https://static-map-tiles-api.arcgis.com https://*.googleapis.com https://*.gstatic.com *.google.com *.googleusercontent.com; connect-src 'self' https://*.googleapis.com *.google.com https://*.gstatic.com data: blob:; worker-src blob:; frame-src 'self' *.google.com https://cal.com https://app.cal.com; object-src 'none'; base-uri ${publicPage ? "'self'" : "'none'"}; form-action 'self'; frame-ancestors 'self'`,
    );
    if (env.COOKIE_SECURE !== 'false') headers.set('Strict-Transport-Security', 'max-age=31536000');
    if (
      new URL(request.url).pathname.startsWith('/api/') ||
      new URL(request.url).pathname.startsWith('/admin') ||
      new URL(request.url).pathname === '/office.html'
    )
      headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  },
  async scheduled(event, env) {
    const now = Date.now();
    // Run each daily job on its own, so one failure does not skip the rest (such as the digest).
    const failures = [];
    const step = async (name, job) => {
      try {
        await job();
      } catch (error) {
        console.error('Scheduled job failed', name, error);
        failures.push(name);
      }
    };
    await step('sessions', () => query(env, 'DELETE FROM sessions WHERE expires<?', now).run());
    await step('limits', () => query(env, 'DELETE FROM limits WHERE expires<?', now).run());
    await step('audit', () => query(env, 'DELETE FROM audit WHERE time<?', now - 90 * 86400000).run());
    await step('insights', () => pruneInsights(env, query, now));
    await step('inquiry codes', async () => {
      if (await inquiryEmailRequired(env, query))
        await query(env, 'DELETE FROM inquiry_email_codes WHERE expires<=?', now).run();
    });
    await step('digest', async () => {
      const settings = await mailSettings(env, query);
      if (settings?.connection.fingerprint) {
        await query(env, 'DELETE FROM password_resets WHERE expires<?', now).run();
        await sendInquiryDigest(env, query, event?.scheduledTime ?? now, settings);
      }
    });
    if (failures.length) throw Error('Scheduled jobs failed: ' + failures.join(', '));
  },
};
