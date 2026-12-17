/** CMS validation and normalized D1 storage (cms_projects, cms_posts, cms_products, cms_settings).
 *
 * Keeps a compact compatibility mirror in `content(id=1)` (with binary media stored in R2)
 * so existing tools, tests and deployments before migration 0011 continue working seamlessly.
 */
import { validateProducts } from './products.mjs';
import { validMailAddress } from './mail.mjs';
import { fail, hash, query } from './auth.mjs';
import { MEDIA_LIMIT, dataImage, mediaRef } from './media.mjs';

export const SENSITIVE_SETTINGS = ['contact', 'bookingUrl', 'googleMapsKey', 'geoapifyKey', 'esriKey'];

export function sensitiveChanged(before = {}, after = {}) {
  return SENSITIVE_SETTINGS.filter(
    (key) => JSON.stringify(before?.[key] ?? null) !== JSON.stringify(after?.[key] ?? null),
  );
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
  const calCom =
    ['cal.com', 'app.cal.com'].includes(url.hostname) && /^\/[\w.-]+(\/[\w.-]+)?\/?$/.test(url.pathname);
  const google =
    url.hostname === 'calendar.google.com' &&
    /^\/calendar\/(u\/\d\/)?appointments\/schedules\/[\w-]+\/?$/.test(url.pathname);
  if (!calCom && !google) return '';
  url.hash = '';
  return url.href;
}

function text(value, limit = 5000) {
  if (typeof value !== 'string' || value.length > limit) fail(400, 'Invalid or oversized text.');
  return value;
}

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
    if (!divisions.includes(key) && !elevatorPhotos.includes(key)) fail(400, 'Unknown banner.');
    content.images[key] = image(value);
  }
  if (input.settings !== undefined) {
    const settings = input.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings))
      fail(400, 'Invalid settings.');
    for (const key of Object.keys(settings))
      if (
        ![
          'electricityRate',
          'electricityRateNote',
          'referralCommission',
          'googleMapsKey',
          'geoapifyKey',
          'esriKey',
          'bookingUrl',
          'closedDivisions',
          'contact',
          'introSeconds',
        ].includes(key)
      )
        fail(400, 'Unknown setting.');
    content.settings = {};
    if (settings.electricityRate !== undefined) {
      const rate = settings.electricityRate;
      if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 1 || rate > 100)
        fail(400, 'Electricity rate must be between 1 and 100 PHP per kWh.');
      content.settings.electricityRate = Math.round(rate * 10000) / 10000;
    }
    if (settings.referralCommission !== undefined) {
      const percent = settings.referralCommission;
      if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0.1 || percent > 20)
        fail(400, 'Referral commission must be between 0.1% and 20%.');
      content.settings.referralCommission = Math.round(percent * 100) / 100;
    }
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
    if (settings.esriKey !== undefined) {
      if (typeof settings.esriKey !== 'string' || !/^[A-Za-z0-9._-]{20,512}$/.test(settings.esriKey))
        fail(400, 'Enter a valid ArcGIS API key.');
      content.settings.esriKey = settings.esriKey;
    }
    if (settings.bookingUrl !== undefined) {
      const url = bookingUrl(settings.bookingUrl);
      if (!url) fail(400, 'Enter a Cal.com or Google Calendar booking page link.');
      content.settings.bookingUrl = url;
    }
    if (settings.contact !== undefined) {
      const contact = settings.contact;
      const socialDomains = { facebook: 'facebook.com', tiktok: 'tiktok.com', linkedin: 'linkedin.com' };
      if (
        !contact ||
        typeof contact !== 'object' ||
        Array.isArray(contact) ||
        Object.keys(contact).some(
          (key) => !['email', 'phone', 'address', ...Object.keys(socialDomains)].includes(key),
        )
      )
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
          try {
            url = new URL(value);
          } catch {}
          if (
            !url ||
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            !(url.hostname === domain || url.hostname.endsWith('.' + domain))
          )
            fail(400, `Enter an HTTPS link on ${domain}.`);
        }
        content.settings.contact[key] = value;
      }
    }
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

const isMissingTable = (error) => /no such table/i.test(String(error?.message));

/** Reads from normalized cms_* tables when synced, falling back seamlessly to content(id=1). */
export async function getContent(env, published = false) {
  const row = await query(env, 'SELECT * FROM content WHERE id=1').first();
  const bodyText = row?.body || '';
  const version = row?.version || 0;

  let value = null;
  if (row) {
    try {
      const meta = await query(env, 'SELECT version, synced_hash FROM cms_meta WHERE id=1').first();
      if (meta && meta.version === version && meta.synced_hash && meta.synced_hash === (await hash(bodyText))) {
        const [projRes, postRes, prodRes, setRes] = await Promise.all([
          query(
            env,
            published
              ? "SELECT data FROM cms_projects WHERE status='published' ORDER BY position ASC"
              : 'SELECT data FROM cms_projects ORDER BY position ASC',
          ).all(),
          query(
            env,
            published
              ? "SELECT data FROM cms_posts WHERE status='published' ORDER BY position ASC"
              : 'SELECT data FROM cms_posts ORDER BY position ASC',
          ).all(),
          query(
            env,
            published
              ? "SELECT data FROM cms_products WHERE status='published' ORDER BY position ASC"
              : 'SELECT data FROM cms_products ORDER BY position ASC',
          ).all(),
          query(env, 'SELECT key, value FROM cms_settings').all(),
        ]);
        const settingsMap = Object.fromEntries(
          (setRes?.results || []).map((r) => [r.key, JSON.parse(r.value)]),
        );
        value = {
          text: settingsMap.text || {},
          images: settingsMap.images || {},
          projects: (projRes?.results || []).map((r) => JSON.parse(r.data)),
          posts: (postRes?.results || []).map((r) => JSON.parse(r.data)),
          portfolioVersion: settingsMap.portfolioVersion ?? 2,
        };
        if (settingsMap.settings !== undefined) value.settings = settingsMap.settings;
        if (settingsMap.hasProducts)
          value.products = (prodRes?.results || []).map((r) => JSON.parse(r.data));
      }
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }
  }

  if (!value) {
    value = row
      ? JSON.parse(bodyText)
      : { text: {}, images: {}, projects: [], posts: [], portfolioVersion: 2 };
    if (published)
      for (const type of ['posts', 'projects', 'products'])
        if (Array.isArray(value[type]))
          value[type] = value[type].filter((p) => p.status === 'published');
  }
  return { content: value, version };
}

/** Atomically saves validated content into normalized cms_* tables and updates content(id=1). */
export async function saveContent(env, value, expectedVersion) {
  const serialized = JSON.stringify(value);
  const size = new TextEncoder().encode(serialized).length;
  if (size > 1_900_000)
    fail(
      413,
      `The website text is too large to save (${(size / 1_000_000).toFixed(1)} MB; the limit is 1.9 MB). Shorten some descriptions or posts, then try again.`,
    );

  const result = await query(
    env,
    'UPDATE content SET body=?,version=version+1 WHERE id=1 AND version=?',
    serialized,
    Number(expectedVersion),
  ).run();
  if (!result.meta.changes) fail(409, 'Content changed elsewhere. Reload before saving.');

  const now = Date.now();
  const nextVersion = Number(expectedVersion) + 1;
  const syncedHash = await hash(serialized);

  // Sync normalized per-entity tables atomically (gracefully skipped if migration 0011 is not yet applied).
  try {
    const statements = [
      query(env, 'DELETE FROM cms_projects'),
      query(env, 'DELETE FROM cms_posts'),
      query(env, 'DELETE FROM cms_products'),
      query(env, 'DELETE FROM cms_settings'),
    ];
    for (let i = 0; i < (value.projects || []).length; i++) {
      const p = value.projects[i];
      statements.push(
        query(
          env,
          'INSERT INTO cms_projects(id,position,status,data,updated_at) VALUES(?,?,?,?,?)',
          p.id,
          i,
          p.status,
          JSON.stringify(p),
          now,
        ),
      );
    }
    for (let i = 0; i < (value.posts || []).length; i++) {
      const p = value.posts[i];
      statements.push(
        query(
          env,
          'INSERT INTO cms_posts(id,position,status,data,updated_at) VALUES(?,?,?,?,?)',
          p.id,
          i,
          p.status,
          JSON.stringify(p),
          now,
        ),
      );
    }
    if (Array.isArray(value.products)) {
      for (let i = 0; i < value.products.length; i++) {
        const p = value.products[i];
        statements.push(
          query(
            env,
            'INSERT INTO cms_products(id,category,position,status,data,updated_at) VALUES(?,?,?,?,?,?)',
            p.id,
            p.category,
            i,
            p.status,
            JSON.stringify(p),
            now,
          ),
        );
      }
    }
    const settingRows = [
      ['text', value.text || {}],
      ['images', value.images || {}],
      ['portfolioVersion', value.portfolioVersion ?? 2],
      ['hasProducts', Array.isArray(value.products)],
    ];
    if (value.settings !== undefined) settingRows.push(['settings', value.settings]);
    for (const [k, v] of settingRows) {
      statements.push(
        query(
          env,
          'INSERT INTO cms_settings(key,value,updated_at) VALUES(?,?,?)',
          k,
          JSON.stringify(v),
          now,
        ),
      );
    }
    statements.push(
      query(
        env,
        'INSERT INTO cms_meta(id,version,synced_hash,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version, synced_hash=excluded.synced_hash, updated_at=excluded.updated_at',
        nextVersion,
        syncedHash,
        now,
      ),
    );
    await env.DB.batch(statements);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }

  return serialized;
}
