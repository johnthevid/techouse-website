# Working across computers

## One-time setup on another computer

Clone the private GitHub repository, open that folder in Codex, and follow README.md for local setup. Sign in to GitHub separately on each device; do not copy tokens or Cloudflare OAuth files through the repository. Cloudflare sign-in is needed only when performing authorized hosting operations.

## Starting work

Ask Codex to read AGENTS.md and HANDOFF.md and check `git status` and the current branch. With no uncommitted work, fetch the latest GitHub changes and update the intended branch with a fast-forward pull. If there are local changes or diverged commits, preserve and reconcile them before editing. Do not reset or force-push to make the copies match.

Keep `main` for approved code. Create focused branches (such as `feature/homepage-intro`, `fix/contact-layout` or task branches) from `main`, test and review them, then merge them back into `main` via pull request. Use `deploy/techouse` for live Cloudflare production releases. Work on one computer at a time on a shared task unless separate branches are deliberately used.

## Footer build stamp

Every page footer shows the branch, version and when the site files last changed, for example `Branch feature/homepage-intro · Version 1.0.1 (build 66) · Updated Nov 23, 2026, 5:06 AM PHT`. The branch is left out on `main`. `node deployments/techouse-1.0/refresh-assets.mjs` writes it to `site/build-info.js`; run it after editing site files and after a merge, then commit the result. It only rewrites the stamp when the branch or a linked script or stylesheet changed, and the version comes from `platform/package.json`.

## Before changing computers

Update HANDOFF.md, review the changed files, commit them with an accurate message, then push the branch to GitHub. Unfinished work can be saved as a clearly labeled work-in-progress commit on that branch. Confirm that the push succeeded before shutting down.

On the other computer, fetch, switch to the same branch and pull the saved changes. GitHub transfers committed code and notes; uncommitted files, local databases and chat history are not part of that transfer.

## Releasing an update

1. Before each push, run only the quick tests (unit and edge-case tests) plus the tests for the part that changed, for example `node --test tests/<area>*.test.mjs` in `platform/`, and review the change. Push to `main` only when they pass. Pushes and pull requests do not start CI. The full suite, with every browser and end-to-end test, runs once a day in the Daily release.
2. The **Daily release** workflow (`.github/workflows/daily-release.yml`) runs at 22:00 Asia/Manila (14:00 UTC) as the day's wrap-up check. A Cloudflare cron worker (`deployments/ci-timer/`) starts it on time; GitHub's own schedule is only a late fallback that does nothing when the timer's run passed, failed or is still going. A running release is never cancelled; a later run waits for it. It skips itself when `main` has not changed, or changed only in documentation, since the last release. Otherwise it builds the release tree (main's files plus the deploy-only files listed in `deployments/techouse-1.0/deploy-overlay.txt`, taken from `deployments/techouse-1.0/live-files/` when a copy is there, with fresh asset versions), runs the full test suite on it, checks that the production database is ready, and only then pushes it to `deploy/techouse` with a `Released-From: <main commit>` trailer.
   - Database check: the workflow reads `https://techouseph.com/api/health`. If production misses a migration, the release stops and names it. The workflow never applies migrations: apply the file by hand, make sure it is recorded in `d1_migrations`, then release again. If the site cannot read its database, the release stops. If the health address gives no answer, the release stops only when it adds a new migration.
   - A new file in `platform/migrations` must also be added to the list in `platform/health.mjs`.
3. Cloudflare Workers Builds deploys `deploy/techouse` to the live Techouse domains. The workflow then waits up to about 8 minutes for the health address to show the new release and for the homepage to load. Never push that branch by hand.
4. A failed run opens a GitHub issue assigned to the user. It says whether nothing was deployed (failing tests or a database that is not ready) or the code was pushed but the live check failed. In the second case, check the Cloudflare build: the next daily release does not retry the same commit. Fix it that evening.
5. Urgent fixes: the workflow's "Run workflow" button (with "force" if main has not changed) is used only after the user approves it in their own words.
6. Verify the live behavior where access allows and record unresolved production checks in HANDOFF.md.

## Baseline and database notes

The original Stable Build 1 archive remains immutable. A future Git tag for that baseline must point to the exact recovered archive source, not the current post-baseline code. Database backups and schema migrations require separate handling; reverting website code does not revert database changes.
