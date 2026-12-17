/** Media storage backed by Cloudflare R2 (env.MEDIA) with transparent D1 fallback.
 *
 * When env.MEDIA is bound (Cloudflare R2 in production, filesystem R2 adapter in local dev/tests),
 * binary image and PDF bytes live in R2 while D1 `media` tracks only tiny metadata rows (data='')
 * for fast garbage collection. When env.MEDIA is absent, images fall back to per-row D1 storage.
 */
import { Buffer } from 'node:buffer';

export const MEDIA_LIMIT = 1_400_000; // base64 characters (~1 MB) for inline data-URI uploads
export const DIRECT_IMAGE_LIMIT = 10 * 1024 * 1024; // 10 MB for direct binary image uploads to R2
export const DIRECT_PDF_LIMIT = 25 * 1024 * 1024; // 25 MB for PDF datasheet uploads to R2

export const dataImage = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const mediaRef = /^\/media\/[a-f0-9]{64}\.(jpg|png|webp)$/;
export const mediaPdfRef = /^\/media\/[a-f0-9]{64}\.pdf$/;

const MEDIA_TABLE =
  'CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)';

const mediaExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const extToMime = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

const sha256Hex = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

/** Sniffs magic bytes for supported upload formats to prevent MIME spoofing. */
export function sniffMediaType(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return 'image/png';
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  )
    return 'image/webp';
  // PDF: %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  )
    return 'application/pdf';
  return null;
}

const query = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);

/** Persists raw bytes under a content-addressed key in R2 (preferred) or D1 fallback. */
export async function putMediaObject(env, type, bytes, now = Date.now()) {
  const ext = mediaExtensions[type];
  if (!ext) throw Object.assign(new Error('Unsupported media type.'), { status: 415 });
  const id = await sha256Hex(bytes);
  const key = `${id}.${ext}`;
  await query(env, MEDIA_TABLE).run();
  if (env.MEDIA) {
    await env.MEDIA.put(key, bytes, {
      httpMetadata: { contentType: type },
      customMetadata: { createdAt: String(now) },
    });
    // Store only a tiny metadata row in D1 (empty data) so pruning stays fast and D1 stays small.
    await query(
      env,
      'INSERT INTO media(id,type,data,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET type=excluded.type, data=excluded.data, created_at=excluded.created_at',
      id,
      type,
      '',
      now,
    ).run();
  } else {
    if (type === 'application/pdf')
      throw Object.assign(new Error('PDF datasheet uploads require Cloudflare R2 media storage.'), {
        status: 503,
      });
    const b64 = Buffer.from(bytes).toString('base64');
    await query(
      env,
      'INSERT INTO media(id,type,data,created_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET created_at=excluded.created_at',
      id,
      type,
      b64,
      now,
    ).run();
  }
  return { id, key, url: `/media/${key}`, type, size: bytes.byteLength };
}

/** Moves every uploaded (data URL) photo in validated content into R2 (or D1 fallback) and puts a
 * /media/<sha256>.<ext> address in its place. Identical photos share one object. */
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
    const b64 = value.slice(value.indexOf(',') + 1);
    const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    const stored = await putMediaObject(env, type, bytes, now);
    found.set(value, stored.url);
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

/** Removes media objects no saved content uses any more. A day's grace keeps cached pages working. */
export async function pruneMedia(env, body, now = Date.now()) {
  const used = [...new Set([...body.matchAll(/\/media\/([a-f0-9]{64})\./g)].map((m) => m[1]))];
  try {
    const stale = await query(
      env,
      'SELECT id, type FROM media WHERE created_at<? AND id NOT IN (SELECT value FROM json_each(?))',
      now - 86400000,
      JSON.stringify(used),
    ).all();
    const rows = stale?.results || [];
    if (!rows.length) return;
    if (env.MEDIA) {
      for (const row of rows) {
        const ext = mediaExtensions[row.type];
        if (ext) {
          try {
            await env.MEDIA.delete(`${row.id}.${ext}`);
          } catch {}
        }
      }
    }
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

/** Serves /media/<sha256>.<ext> from R2 first, falling back to legacy D1 rows if present. */
export async function serveMedia(env, path, method) {
  const match = path.match(/^\/media\/([a-f0-9]{64})\.(jpg|png|webp|pdf)$/);
  if (!match) return new Response('Not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const [, id, ext] = match;
  const key = `${id}.${ext}`;
  const expectedType = extToMime[ext];

  if (env.MEDIA) {
    const obj = await env.MEDIA.get(key);
    if (obj) {
      const bytes = new Uint8Array(await obj.arrayBuffer());
      const contentType = obj.httpMetadata?.contentType || expectedType;
      const headers = {
        'Content-Type': contentType,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      };
      if (ext === 'pdf') headers['Content-Disposition'] = `inline; filename="${key}"`;
      return new Response(method === 'HEAD' ? null : bytes, { headers });
    }
  }

  let row = null;
  try {
    row = await query(env, 'SELECT type, data FROM media WHERE id=?', id).first();
  } catch (error) {
    if (!/no such table/i.test(String(error?.message))) throw error;
  }
  if (!row || !row.data)
    return new Response('Not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const bytes = new Uint8Array(Buffer.from(row.data, 'base64'));
  return new Response(method === 'HEAD' ? null : bytes, {
    headers: {
      'Content-Type': row.type || expectedType,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Handles authenticated direct binary uploads to POST /api/admin/media. */
export async function uploadMediaRoute(request, env, { session, csrf, fail, json, audit }) {
  const active = await session(request, env, 'admin');
  csrf(request, active);
  const declared = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() || '';
  if (!Object.hasOwn(mediaExtensions, declared))
    fail(415, 'Upload a JPEG, PNG, WebP image or PDF datasheet.');
  const limit = declared === 'application/pdf' ? DIRECT_PDF_LIMIT : DIRECT_IMAGE_LIMIT;
  const reader = request.body?.getReader();
  let size = 0;
  const chunks = [];
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        fail(413, `File too large. The limit is ${Math.round(limit / (1024 * 1024))} MB.`);
      }
      chunks.push(value);
    }
  }
  if (!size) fail(400, 'Upload a non-empty file.');
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  const sniffed = sniffMediaType(bytes);
  if (sniffed !== declared)
    fail(400, 'The file contents do not match its declared JPEG, PNG, WebP or PDF format.');
  const stored = await putMediaObject(env, declared, bytes);
  await audit(env, active.email, `media_uploaded:${stored.key}`);
  return json(
    {
      url: stored.url,
      type: stored.type,
      size: stored.size,
      storage: env.MEDIA ? 'r2' : 'd1',
    },
    201,
  );
}
