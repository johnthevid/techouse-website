// Satellite thumbnail of a property pin for the inquiry receipt email. Email clients cannot run
// the site's tile layout, so the email shows the 2×2 Esri World Imagery tiles around the pin with
// the pin drawn on its tile. Tiles are fetched through this worker (/pin-tile/…), signed so the
// route only serves tiles the worker itself put in an email, and the ArcGIS key never leaves it.
import { getContent } from './cms-store.mjs';
import { equal } from './auth.mjs';

const ZOOM = 18;
const TILE = 256;
const IMAGERY = 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/';

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => new Uint8Array(text.match(/../g).map((pair) => parseInt(pair, 16)));

async function sign(env, z, y, x) {
  const key = await crypto.subtle.importKey(
    'raw',
    unhex(env.AUTH_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`pin-tile.${z}.${y}.${x}`));
  return hex(mac).slice(0, 32);
}

async function esriKey(env) {
  const { content } = await getContent(env);
  return content?.settings?.esriKey || '';
}

/** Pixel position of a point at ZOOM in Web Mercator. */
function pixel(lat, lng) {
  const size = TILE * 2 ** ZOOM;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** Email HTML for the satellite thumbnail, or '' when there is no pin or no ArcGIS key. */
export async function pinEmailMap(env, origin, site) {
  if (!site || !Number.isFinite(site.lat) || !Number.isFinite(site.lng) || !env.AUTH_KEY) return '';
  if (!(await esriKey(env))) return '';
  const { x, y } = pixel(site.lat, site.lng);
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  const fx = x - tx * TILE;
  const fy = y - ty * TILE;
  // The 2×2 block whose middle is nearest the pin.
  const col0 = fx < TILE / 2 ? tx - 1 : tx;
  const row0 = fy < TILE / 2 ? ty - 1 : ty;
  const url = async (row, col) =>
    `${origin}/pin-tile/${ZOOM}/${row}/${col}.jpg?s=${await sign(env, ZOOM, row, col)}`;
  const cell = async (row, col) => {
    const src = await url(row, col);
    if (row !== ty || col !== tx)
      return `<td width="${TILE}" height="${TILE}" style="padding:0;line-height:0"><img src="${src}" width="${TILE}" height="${TILE}" alt="" style="display:block;border:0"></td>`;
    // The pin's tile: the tile as the cell background, the pin marker placed on the exact spot.
    const left = Math.min(TILE - 32, Math.max(0, Math.round(fx - 16)));
    const top = Math.min(TILE - 48, Math.max(0, Math.round(fy - 46)));
    return `<td width="${TILE}" height="${TILE}" background="${src}" bgcolor="#dfe4da" valign="top" style="padding:0;line-height:0;background:#dfe4da url('${src}') no-repeat 0 0"><div style="width:${TILE}px;height:${TILE}px;overflow:hidden"><img src="${origin}/assets/pin-marker.png" width="32" height="48" alt="Your pin" style="display:block;border:0;margin:${top}px 0 0 ${left}px"></div></td>`;
  };
  const rows = [];
  for (const row of [row0, row0 + 1])
    rows.push(`<tr>${(await Promise.all([col0, col0 + 1].map((col) => cell(row, col)))).join('')}</tr>`);
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="${TILE * 2}" style="border-collapse:collapse;margin:0 0 6px;max-width:100%">${rows.join('')}</table><p style="margin:0 0 20px;font-size:11px;color:#596752">Satellite view of your pin · Imagery: Esri, Maxar, Earthstar Geographics</p>`;
}

/** GET /pin-tile/{z}/{y}/{x}.jpg?s=… — a signed World Imagery tile, cached at the edge. */
export async function servePinTile(env, request, path) {
  const match = /^\/pin-tile\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.jpg$/.exec(path);
  const sig = new URL(request.url).searchParams.get('s') || '';
  if (!match || !env.AUTH_KEY) return new Response('Not found', { status: 404 });
  const [, z, y, x] = match;
  if (!equal(sig, await sign(env, Number(z), Number(y), Number(x))))
    return new Response('Not found', { status: 404 });
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(new URL(path, request.url).toString());
  const hit = cache && (await cache.match(cacheKey));
  if (hit) return hit;
  const key = await esriKey(env);
  if (!key) return new Response('Not found', { status: 404 });
  const upstream = await fetch(`${IMAGERY}${z}/${y}/${x}?token=${encodeURIComponent(key)}`);
  if (!upstream.ok) return new Response('Imagery unavailable', { status: 502 });
  const response = new Response(request.method === 'HEAD' ? null : await upstream.arrayBuffer(), {
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=2592000, immutable',
    },
  });
  if (cache && request.method === 'GET') await cache.put(cacheKey, response.clone());
  return response;
}
