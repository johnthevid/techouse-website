# How Techouse works

One page to read before changing the system. Details live in the files it names.

## Parts

| Part | Where | What it does |
| --- | --- | --- |
| Browser code | `site/` | Plain HTML, CSS and JavaScript. No framework and no build step except cache versions. |
| Server | `platform/worker.mjs` | One Cloudflare Worker for the public site (`techouseph.com`) and the staff office (`office.techouseph.com`). |
| Hosting adapter | `deployments/techouse-1.0/` | Wrangler configuration, cache versions and asset routing. |
| Database | D1, binding `DB` | Content, inquiries, visits, accounts, analytics. Schema in `platform/migrations/`. |
| Photos | R2, binding `MEDIA` | Uploaded images. |
| Local copy | `platform/local.mjs` | The same Worker on Node with SQLite in `platform/.data/`. |

## Who owns what

| Subject | Server file |
| --- | --- |
| Sign-in, sessions, passwords, authenticator | `auth.mjs` |
| Staff accounts and roles | `accounts.mjs` |
| Projects, updates, site settings | `cms-store.mjs` |
| Published content for visitors | `public-content.mjs` |
| Page titles, sitemap, search data | `public-pages.mjs` |
| Inquiries, visits, visitor counts | `insights.mjs` |
| Bug reports, page and API routing | `worker.mjs` |
| Quote verification codes and customer receipts | `inquiry-email.mjs` |
| Sending email | `mail.mjs` |
| Solar products | `products.mjs`, with defaults in `site/catalogue.js` |
| Database and release status | `health.mjs` |

## Rules that keep it reliable

1. **An accepted inquiry is always confirmed.** The browser sends a random key with each set of answers. The same key returns the first inquiry instead of a second one. Browser storage is a convenience, never a requirement.
2. **Changes that belong together go in one `DB.batch`.** D1 runs a batch as one transaction.
3. **Public pages fail soft.** They use the last good copy of the content, then the built-in defaults. Draft previews and staff pages show the error instead.
4. **Access fails closed.** A missing role or profile means staff. One exception: while no administrator is stored at all, the first account ever created is the owner.
5. **Anything under `site/` is public**, including data inside scripts. Prices, tiers and private notes do not belong there.

## From change to live site

`main` is the only source. Each night at 22:00 Manila the Daily release tests it, checks that production has every migration, publishes to `deploy/techouse`, and confirms through `/api/health` that the new release is live. Steps and failure handling: [WORKFLOW.md](../WORKFLOW.md).

Migrations are applied by hand, only with Dex's approval, before the release that needs them. Each one is recorded in `d1_migrations`.
