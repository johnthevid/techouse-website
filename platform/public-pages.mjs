/**
 * Public pages on real paths (/partnership, /divisions/solar). Every page is the same app shell
 * (site/index.html); this module gives each one its own title, description, canonical address
 * and structured data in the HTML the server sends, so search engines see them without running
 * the app. It also writes robots.txt and sitemap.xml for the official domain.
 */
import '../site/page-meta.js';

const meta = globalThis.TechousePageMeta;
// Must match publicPath in site/router.js.
const publicPath = /^\/(?:(?:divisions|about|updates|partnership|inquiry)(?:\/[^.]*)?)?$/;
const DEFAULT_CLOSED = ['development'];

export const normalPath = (path) => (path === '/index.html' ? '/' : path.replace(/\/+$/, '') || '/');
export const isPublicPath = (path) => path === '/index.html' || publicPath.test(normalPath(path));
// Extensionless addresses that are not pages show the app's "not found" page with a 404.
export const isPageLike = (path) => !/\.[a-z0-9]+$/i.test(path) && !path.startsWith('/api/');

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const jsonLd = (value) =>
  `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, '\\u003c')}</script>`;

function closedDivisions(content) {
  const list = content?.settings?.closedDivisions;
  return Array.isArray(list) ? list : DEFAULT_CLOSED;
}
const decode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
};

/** What a path shows: its listing, or null when there is no such page (404). */
export function describe(path, content) {
  const at = normalPath(path);
  const parts = at.split('/');
  if (parts[1] === 'divisions' && parts[2] && closedDivisions(content).includes(parts[2])) {
    const listing = meta.lookup('/divisions/' + parts[2]);
    return listing && { ...listing, title: `${listing.trail.at(-1).name} · Coming soon · ${meta.brand}`, indexable: false };
  }
  const known = meta.lookup(at, content?.settings);
  if (known) return { ...known, indexable: true };
  const brand = meta.brand;
  if (/^\/updates\/[^/]+$/.test(at)) {
    const post = (content?.posts || []).find((p) => p?.id === decode(parts[2]));
    if (!post) return null;
    return {
      path: at,
      title: `${post.title} · ${brand}`,
      description: String(post.summary || meta.lookup('/updates').description).slice(0, 300),
      trail: [{ path: '/updates', name: 'News and updates' }, { path: at, name: post.title }],
      indexable: !post.sample,
    };
  }
  if (/^\/divisions\/[a-z-]+\/projects\/[^/]+$/.test(at)) {
    const division = meta.lookup('/divisions/' + parts[2]);
    const project = (content?.projects || []).find((p) => p?.id === decode(parts[4]));
    if (!division || !project) return null;
    return {
      path: at,
      title: `${project.title || 'Project'} · ${division.trail.at(-1).name} · ${brand}`,
      description: String(project.summary || project.description || division.description).slice(0, 300),
      trail: [...division.trail, { path: at, name: project.title || 'Project' }],
      indexable: true,
    };
  }
  return null;
}

/** The app shell for one page. `official` is the canonical origin when this is the live domain. */
export function pageHtml(html, { path, content, official }) {
  const page = describe(path, content);
  const listing = page || {
    title: `Page not found · ${meta.brand}`,
    description: meta.lookup('/').description,
    trail: [],
    indexable: false,
  };
  // Relative asset links in the shell must resolve from the site root on nested paths.
  let out = html.replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />\n    <base href="/" />');
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(listing.title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${escapeHtml(listing.description)}" />`,
  );
  if (official && page?.indexable) {
    const url = official + (page.path === '/' ? '/' : page.path);
    const data =
      page.path === '/'
        ? {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebSite',
                '@id': official + '/#website',
                name: 'Techouse PH',
                alternateName: 'Techouse Construction',
                url: official + '/',
                publisher: { '@id': official + '/#organization' },
              },
              {
                '@type': 'Organization',
                '@id': official + '/#organization',
                name: 'Techouse Construction',
                alternateName: 'Techouse PH',
                url: official + '/',
                logo: official + '/assets/techouse-logo-horizontal.png',
                description: meta.lookup('/').description,
                areaServed: { '@type': 'Country', name: 'Philippines' },
              },
            ],
          }
        : {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [{ path: '/', name: 'Home' }, ...page.trail].map((item, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: item.name,
              item: official + item.path,
            })),
          };
    out = out.replace(
      '<meta name="robots" content="noindex,nofollow,noarchive" />',
      `<link rel="canonical" href="${escapeHtml(url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Techouse Construction" />
    <meta property="og:title" content="${escapeHtml(listing.title)}" />
    <meta property="og:description" content="${escapeHtml(listing.description)}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    ${jsonLd(data)}`,
    );
  }
  return { html: out, found: Boolean(page) };
}

export const robotsTxt = (origin) =>
  `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;

export function sitemapXml(origin, content) {
  const closed = closedDivisions(content);
  const paths = meta.sitemap.filter((path) => !closed.includes(path.split('/')[2]));
  for (const post of content?.posts || [])
    if (post?.id && !post.sample) paths.push('/updates/' + encodeURIComponent(post.id));
  const urls = paths
    .map((path) => `<url><loc>${escapeHtml(origin + path)}</loc></url>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`;
}
