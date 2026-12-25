# Decisions

Newest first. Add an entry when a choice would surprise the next person. Do not edit old entries; add a new one that replaces them.

## 25 December 2026: the release checks the database but never changes it

A release once shipped code that needed tables production did not have. The nightly run now reads `/api/health` and stops when a migration is missing. Applying it stays a manual, approved step, because a wrong schema change is harder to undo than a late release.

## 25 December 2026: public pages use the last good content when the database fails

A visitor is better served by slightly old content than by an error. The copy is kept in memory and in Cloudflare's cache for up to seven days. Staff pages never use it.

## 25 December 2026: one catalogue, taken from `main`

Production kept its own `site/catalogue.js`, so tests and the live site used different products. On `deploy/techouse` only the Wrangler configuration, the release id and the generated cache versions still differ.

## 25 December 2026: no prices in the public calculator

The page shows sizing and savings only, so its script holds nothing else. Quotations are prepared by the team.

## 22 December 2026: no rewrite

The architecture review kept the plain JavaScript site and the single Worker. Repairs come first, then large files are split one at a time, each step with Dex's approval.

## 22 December 2026: full tests and release once a day

Pushes and pull requests start no CI, to stay within the free GitHub Actions minutes. The full suite runs at 22:00 Manila and releases only when it passes.
