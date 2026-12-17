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

1. Test the update locally and review its changes and visual behavior.
2. Push the completed update to `main` and `deploy/techouse` under the user's standing approval. Honor any request to hold an individual release. Preserve the production Wrangler configuration on the deploy branch.
3. Cloudflare Workers Builds deploys `deploy/techouse` to the live Techouse domains. Verify that the build passes for the pushed commit. For a manual release, use authenticated, pinned Wrangler from `deployments/techouse-1.0/` with the production configuration. Keep credentials outside the repository.
4. Verify the live behavior where access allows and record unresolved production checks in HANDOFF.md.

## Baseline and database notes

The original Stable Build 1 archive remains immutable. A future Git tag for that baseline must point to the exact recovered archive source, not the current post-baseline code. Database backups and schema migrations require separate handling; reverting website code does not revert database changes.
