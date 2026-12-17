<div align="center">

# Techouse Website

**Construction. Energy. New possibilities.**

Corporate website and protected content-management workspace for Techouse, built with HTML, CSS and JavaScript, and hosted on Cloudflare Workers with D1.

[Live website](https://techouseph.com) · [Staff back office](https://office.techouseph.com) · [Getting started](#getting-started) · [Releases](RELEASES.md) · [Development workflow](WORKFLOW.md)

**Source version 1.0.1 · Private development repository · Deployed via `deploy/techouse`**

</div>

> **Release status:** Production is served from Cloudflare Workers at <https://techouseph.com> (public site) and <https://office.techouseph.com> (staff back office). Cloudflare Workers Builds deploys updates pushed to `deploy/techouse`; pushes to `main` alone do not deploy automatically.

> **Project status:** The original code-reviewed Stable Build 1 was approved on 3 November 2026. This repository includes the subsequent Cloudflare hosting, performance, public-site and back-office updates; do not label current code as the original archive.

## Contents

- [Current features](#current-features)
- [Included and excluded](#included-and-excluded)
- [Technology and packages](#technology-and-packages)
- [Getting started](#getting-started)
- [Pages and routes](#pages-and-routes)
- [Project structure](#project-structure)
- [Testing and visual fidelity](#testing-and-visual-fidelity)
- [Cloudflare deployment](#cloudflare-deployment)
- [Working across computers with Codex](#working-across-computers-with-codex)
- [Releases and recovery](#releases-and-recovery)
- [Assets and permissions](#assets-and-permissions)

## Current features

### Public website

| Area                | Available now                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Homepage            | Five photographic division panels, approved opening text animation, skip control with duration progress, news ticker, interactive hover expansion, compact/mobile swipe view and About section |
| Business divisions  | Solar Energy, Construction, Prefabricated Buildings (interactive 3D model, process and applications), Real Estate Development (closable from the back office; closed by default) and Elevator Engineering (types/services slideshow and Simple/Detailed planner) |
| Solar planning      | Property/priority questions, monthly and yearly savings estimates (no assumed bill), setup comparisons, satellite/street roof pin map (Google Maps / Geoapify) and inquiry handoff |
| Solar equipment     | Skyworth panel, inverter and battery categories, connected horizontal category slider, adaptive content height, model details and manufacturer datasheets                      |
| Refer & Earn        | Partner program page (`/partnership`) and application form (`/partnership/apply`) with editable referral commission (default 3%) and payout estimator                          |
| Project portfolio   | Residential, commercial and industrial categories, project details, uploaded photos stored individually in D1 and slide-up/slide-out detail dialog with backdrop transitions   |
| Company information | Story-driven About page with timeline chapters, people/office panel and Google Maps office embed; team photographs and leadership details remain pending                       |
| Contact & inquiries | Shared call-options dialog, phone/Viber QR options, calling-app links, quote email verification (when enabled), site-visit booking (built-in D1 calendar or Cal.com embed) and emailed receipts |
| Company updates     | Published post listing and individual update pages, backed by shared content in platform mode                                                                                  |
| Search & routing    | Real public URL paths (`/about`, `/divisions/solar`, `/partnership`, etc.) with per-page metadata, canonicals, Open Graph tags, JSON-LD, `robots.txt` and `sitemap.xml`; legacy `#/` links redirect automatically |
| Usability           | Responsive desktop, widescreen and mobile layouts, keyboard controls and focus states, reduced-motion support, larger-text control and back-to-top navigation                  |

### Protected back office

Served on the dedicated staff origin (`https://office.techouseph.com`); legacy staff URLs on the public host return 404.

- Invite-only account setup with password sign-in, authenticator-based MFA, authenticator replacement, recovery codes, session expiry and sign-out.
- **Account Security:** password, authenticator, email provider & test delivery (Resend), daily inquiry digest, sign-in alerts, password reset and quote-verification switch.
- **Inquiries inbox:** stored in D1 with status (`new`, `contacted`, `qualified`, `won`, `closed`, `spam`), spam screening, team notes, site-visit preference, property pin preview, source attribution and CSV export.
- **Visit calendar:** month/week grid of requested and approved weekday slots with approve/release actions, optional read-only external team calendar feed, and optional Cal.com booking page embed.
- **Website customizer & Contact details:** editable copy, banners, division visibility, elevator photos/logos, opening animation duration, Refer & Earn commission, and password-locked company contact/booking/map settings.
- **Projects, Updates & Solar products:** draft/published editors for projects (per-row photo storage), company updates and Skyworth solar equipment with live preview.
- **Traffic & leads:** cookieless daily visitor counts, sources, tracked UTM link builder, visit-to-inquiry funnel, visitor actions, devices and page status table.
- **TIP desktop assistant:** interactive walkthroughs and search covering back-office workflows.
- **Bug report tab:** staff issue reporting with optional attachment and shared Sent reports log.
- Light, dark and grey office themes; unsaved-change leave guards and stale-save conflict detection.
- D1-backed shared content on Cloudflare; SQLite-backed local development.

The protected CMS supports a defined set of fields. It is not a general drag-and-drop site builder. Some richer editing controls in the older browser-local prototype have not been ported to the protected CMS; see [platform details](platform/README.md).

### Loading and animation improvements

- Exact DM Sans and Manrope variable fonts served from local assets.
- Early homepage image/font loading hints.
- Content-fingerprinted static files with long-lived browser caching; private responses remain uncached.
- Lossless elevator hero conversion and resized solar equipment photography.
- Desktop hover layout containment after intro/arrival playback, preserving the approved animation source, timings and typography transitions.

Performance checks showed reduced rendering work in controlled samples. They do not establish a guaranteed frame rate across devices or browsers.

## Included and excluded

| Included in Git                                   | Kept outside Git                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------- |
| Website HTML/CSS/JavaScript and required assets   | Passwords, authentication keys, recovery codes and provider credentials     |
| Worker, local server and schema migration source  | Local `.data/`, SQLite databases and Cloudflare OAuth state                 |
| Regression tests and local package definition     | Installed dependencies, `.wrangler/` state and generated test output        |
| Current Cloudflare deployment configuration       | Private database recovery archives                                          |
| Setup, workflow, handoff and release records      | Compressed source backup archives; archive checksums/manifests are retained |
| Original code-review report and asset attribution | Contracts, quotations, client presentations and generated diagnostics       |

### Content and functional limits

- Fresh clones seed **13 credited third-party reference projects (4 residential, 6 commercial, 3 industrial)** as presentation references until replaced by verified Techouse projects in the back office.
- Solar calculations are planning illustrations, not quotations, engineering designs or guaranteed bill savings.
- Email alerts, customer receipts, quote verification codes and bug reports require a configured sender and provider API key in Account Security or Worker settings.
- Site-visit booking uses the built-in D1 slot calendar by default; external Cal.com booking requires a configured event link in the back office.
- Visitor counts are cookieless: no IP address is stored, and a visitor is a salted hash that changes daily, so "visitors" means unique visitors per day. Staff, crawlers and draft previews are not counted.
- Phone/Viber actions depend on the user's device, installed apps and number availability.
- Team photos and completed leadership profiles are not supplied yet. The office tab shows the Google map only.
- No payment processing, ecommerce checkout, unrestricted site builder or completed offering/catalogue for every non-solar division is included.
- Public forms include server-side screening and optional email verification, but are not represented as fully spam-proof without external anti-abuse controls.

## Technology and packages

| Component           | Current implementation                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Front end           | HTML, layered CSS, vanilla JavaScript, History API routing (`site/router.js`) for public pages and hash routing for the back office |
| Production server   | Cloudflare Workers; `platform/worker.mjs` with a deployment adapter                                                     |
| Production database | Cloudflare D1 via the `DB` binding (`platform/migrations/0001.sql`–`0010.sql`)                                          |
| Local runtime       | Node.js **24 or later**, built-in HTTP server and `node:sqlite`                                                         |
| Browser tests       | Playwright **1.62.1**, pinned as a development dependency; installed Google Chrome is used by the tests                 |
| Test runner         | Built-in `node:test`                                                                                                    |
| Deployment CLI      | Cloudflare Workers Builds on `deploy/techouse`; Wrangler **4.157.0** for manual deployments                             |
| Typography          | Self-hosted DM Sans and Manrope variable fonts                                                                          |
| Icons, maps & QR    | Local Material Symbols SVG artwork, vendored Leaflet 1.9.4 and vendored QR generation code                              |

There is no React/Vue framework, WordPress installation or front-end bundling requirement. The deployment preparation script refreshes stylesheet/script cache fingerprints; it does not compile the interface.

**Packages:** `platform/package.json` is marked `private`. No Techouse npm package, GitHub Package or container image has been published. Wrangler is an operator tool, not an application runtime dependency. Font, icon, map and QR resources retain their third-party terms.

## Getting started

### 1. Install prerequisites

- Git or GitHub Desktop, signed into an account with access to this private repository.
- Node.js **24+** with npm.
- Google Chrome for the browser regression tests.
- Codex is optional for running the site, but project instructions are included for development assistance.

### 2. Clone the repository

In GitHub Desktop, choose **File → Clone Repository**, select `johnthevid/techouse-website`, and choose a local folder. Alternatively:

```sh
git clone https://github.com/johnthevid/techouse-website.git
cd techouse-website
```

### 3. Install development dependencies and start

From the repository root:

```sh
cd platform
npm install
npm run dev
```

Open:

- Website: <http://127.0.0.1:8787/>
- Back-office sign-in: <http://127.0.0.1:8787/admin>

Keep the terminal running; stop with **Ctrl+C**. Use the platform server for protected back-office work. The older standalone static preview does not provide server authentication or shared CMS persistence.

### 4. Provision a local account, if needed

A fresh clone does not include a local database, password or production account. In another terminal, from `platform/`:

```sh
node invite.mjs your-email@example.com
```

Open the private setup URL written to `platform/.data/setup.url` on that computer while the local server is running. It expires after 30 minutes. Set your password, then sign in and enroll an authenticator. Keep recovery codes in your password manager. Provisioning does not overwrite an existing account.

Do not upload or paste the setup URL, password, authenticator secret or recovery codes into project files or chat.

### Local data is separate

Local development creates a private database and matching authentication key under `platform/.data/`. Each computer starts with its own local state. Git does not transfer that state, and starting the local server does not download the hosted D1 database. Seed/reference content and hosted edits are separate; use the documented platform tools deliberately rather than copying production credentials or replacing database content.

## Pages and routes

Public pages use real URL paths (legacy `/#/...` links redirect automatically). The protected back office runs in hash mode on the staff origin (`https://office.techouseph.com`, or `/admin` and `/office.html` locally).

| Page                   | Route                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Home                   | `/`                                                                                           |
| Division directory     | `/divisions`                                                                                  |
| Solar experience       | `/divisions/solar`                                                                            |
| Other divisions        | `/divisions/construction`, `/divisions/prefabrication`, `/divisions/development`, `/divisions/elevators` |
| Solar equipment        | `/divisions/solar/products/panels`, `/inverters`, `/batteries` under the products prefix      |
| Refer & Earn           | `/partnership`, `/partnership/apply`                                                          |
| About                  | `/about`                                                                                      |
| Project inquiry        | `/inquiry`                                                                                    |
| News and updates       | `/updates`                                                                                    |
| Protected sign-in      | `https://office.techouseph.com/` (locally `/admin`)                                           |
| Protected office shell | `https://office.techouseph.com/office.html#/office/...` (requires a valid session)            |

## Project structure

```text
techouse-website/
├── README.md                 Project overview and setup
├── AGENTS.md                 Root instructions for Codex
├── HANDOFF.md                Current task and deployment context
├── WORKFLOW.md               Multi-device and release workflow
├── CHANGELOG.md              Recorded changes
├── BACKLOG.md                Requested features not built yet
├── RELEASES.md               Release identities and recovery guidance
├── GITHUB_ABOUT.md           Repository About text and suggested topics
├── STABLE_BUILD_1.md         Original approved baseline record
├── site/                     Website, office interface and static assets
│   ├── router.js             Public History API router and back-office hash mode
│   ├── page-meta.js          Per-page search titles, descriptions and breadcrumbs
│   ├── app.js                Shared rendering and page controllers
│   ├── banner.js             Landing content and panel interactions
│   ├── experience.js         Approved intro and experience behavior
│   ├── catalogue.js          Equipment catalogue and category movement
│   ├── hover-performance.css Desktop hover containment
│   └── assets/               Photos, fonts, icons and datasheets
├── platform/
│   ├── worker.mjs            Server routes, authentication and shared content
│   ├── local.mjs             Local HTTP/SQLite adapter
│   ├── invite.mjs            Local invitation provisioning
│   ├── migrations/           Database schema source (0001.sql–0010.sql)
│   ├── seeds/                Development/reference content
│   └── tests/                Functional, security and browser regression tests
├── deployments/techouse-1.0/ Current Worker adapter/configuration and status
├── releases/                 Tracked archive identities and manifests
└── deliverables/             Tracked original code-review and review reports
```

Existing local folders may also contain ignored private archives and client documents. Their presence on the original laptop does not mean they are part of the repository.

For component editing, start with [site/README.md](site/README.md), [design conventions](site/DESIGN_SYSTEM.md) and [site instructions](site/AGENTS.md). Some older prototype notes describe historical behavior; this README and the current deployment records distinguish the protected platform from that prototype.

## Testing and visual fidelity

From `platform/`:

```sh
npm test
```

The test suite spans **42 test files** covering authentication and MFA, sessions, request validation, content persistence and conflict handling, per-row project photos, solar products and calculator behavior, inquiries and email verification, site-visit booking, analytics, TIP walkthroughs, public SEO/routing, responsive browser behavior and cache policy. Browser tests require Chrome and the installed Playwright package.

Recorded baseline visual validation:

- The loading update preserved 16 controlled desktop/mobile screenshots pixel-for-pixel against the original stable baseline.
- The later hover update passed 13 layout comparisons plus live pointer/exit checks. Pixel-identical screenshots are not claimed for that later comparison.
- Hosted password/MFA sign-in and draft-save persistence were separately exercised by the user.

These are recorded checks, not an assertion that every future commit passes automatically. Automated GitHub Actions checks have not been configured.

**Preserve the approved homepage intro.** Typography interpolation, timing, easing and choreography must not change without explicit user instruction. Honor reduced-motion preferences, keyboard access and the existing square-cornered design direction.

## Cloudflare deployment

### Current environment

| Setting                         | Value                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------- |
| Worker                          | `techouse`                                                                      |
| Public website                  | <https://techouseph.com> (`APP_ORIGIN`)                                         |
| Staff back office               | <https://office.techouseph.com> (`OFFICE_ORIGIN`)                               |
| Production deploy branch        | `deploy/techouse` (watched by Cloudflare Workers Builds)                        |
| Static assets                   | `ASSETS`, sourced from `site/`                                                  |
| Shared database                 | D1 database `techouse`, binding `DB`                                            |
| Cookies                         | `COOKIE_SECURE=true` on the hosted site                                         |
| Authentication encryption       | Cloudflare secret `AUTH_KEY`; its value is never committed                      |
| Authoritative deployment config | `deployments/techouse-1.0/wrangler.jsonc` (`wrangler.new.jsonc` on `deploy/techouse`) |

The deployment adapter handles explicit HTML asset routing, per-page metadata, `sitemap.xml`/`robots.txt` and cache response policy. The generic `platform/wrangler.jsonc` is a starting template, not the configuration used for the current hosted release.

### Release an approved code update

Standard releases deploy through **Cloudflare Workers Builds** when approved changes are pushed to `deploy/techouse`:

1. Test and review the change locally and merge the branch into `main`.
2. Push or cherry-pick the approved release onto `deploy/techouse` (preserving the production Wrangler configuration on that branch).
3. Verify that the Cloudflare Workers Build passes for the pushed commit and check live behavior where access allows.

For a manual release instead of Workers Builds, move into the deployment folder before running Wrangler:

```sh
cd deployments/techouse-1.0
npx wrangler@4.157.0 login
npx wrangler@4.157.0 deploy
```

Complete provider sign-in privately. Wrangler runs `refresh-assets.mjs` before upload to regenerate script/style version hashes so cached browsers discover changed files. Always run Wrangler from `deployments/techouse-1.0/` so the custom build resolves correctly.

A normal code release must not re-import projects, reset accounts, replace `AUTH_KEY` or apply remote database migrations automatically. Database changes require their own reviewed migration and recovery plan.

See [deployment status](deployments/techouse-1.0/STATUS.md) and [machine-readable hosting record](deployments/techouse-1.0/hosting-record.json).

## Working across computers with Codex

1. **Start:** Fetch the latest repository changes. Check the branch and local changes before pulling.
2. **Develop:** Create a descriptive branch from `main`. Ask Codex to read `AGENTS.md` and `HANDOFF.md` before editing.
3. **Check:** Run relevant tests and review appearance/behavior.
4. **Handoff:** Update `HANDOFF.md`, commit the work and push the branch before switching computers.
5. **Continue:** On the other device, fetch, select that branch and pull the committed work.
6. **Release:** Merge approved work into `main`, then push to `deploy/techouse` to trigger the Cloudflare production build (honoring any request to hold a release).

Git transfers committed source and project notes. It does not transfer an open chat, unsaved edits, local databases or sign-in credentials. Avoid editing the same shared branch on both computers concurrently. Do not force-push or discard local changes to make the copies match.

Detailed instructions: [WORKFLOW.md](WORKFLOW.md).

## Releases and recovery

- **Original Stable Build 1:** Final, code reviewed, approved 3 November 2026. Its source archive stays unchanged outside Git; checksums and file manifests are tracked.
- **Current Techouse codebase:** Original baseline plus subsequent hosting, performance, public-site and back-office updates.
- **Deployment history:** Recorded in [HANDOFF.md](HANDOFF.md) and [RELEASES.md](RELEASES.md).
- **GitHub Releases/tags:** None created as part of this setup. Do not confuse a Cloudflare Worker version, a local backup archive and a GitHub Release.

Read [RELEASES.md](RELEASES.md) for the version table, baseline checksum and rollback guidance, and [CHANGELOG.md](CHANGELOG.md) for the recorded development history.

GitHub code history complements separate backups. Source archives, hosted data and authentication recovery material need their own secure off-device recovery arrangements. A website code rollback does not roll back D1 content.

## Assets and permissions

This is a private client-development repository; no blanket open-source license is granted by its presence on GitHub. Do not redistribute client branding, content or third-party material without appropriate permission.

Asset attribution and licenses are recorded under:

- [General asset sources](site/assets/SOURCES.md)
- [Reference project sources](site/assets/project-references/SOURCES.md)
- [Skyworth product sources](site/assets/skyworth-products/SOURCES.md)
- [Solar story sources](site/assets/solar-story/SOURCES.md)
- [Font sources and license notes](site/assets/fonts/SOURCES.md)
- [Material icon license](site/assets/icons/LICENSE.txt)

Third-party photos and reference projects remain credited to their original sources. Font/icon/vendor terms continue to apply independently of this repository's private status.
