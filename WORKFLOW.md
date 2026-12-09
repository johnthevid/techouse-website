# Working across computers

## One-time setup on another computer

Clone the private GitHub repository, open that folder in Codex, and follow README.md for local setup. Sign in to GitHub separately on each device; do not copy tokens or Cloudflare OAuth files through the repository. Cloudflare sign-in is needed only when performing authorized hosting operations.

## Starting work

Ask Codex to read AGENTS.md and HANDOFF.md and check `git status` and the current branch. With no uncommitted work, fetch the latest GitHub changes and update the intended branch with a fast-forward pull. If there are local changes or diverged commits, preserve and reconcile them before editing. Do not reset or force-push to make the copies match.

Use `develop` for integration of the official client website, starting from the reviewed 1.0.1 source. Preserve `demo/1.0.1` as the demo snapshot; do not develop or deploy new changes from that branch. Create focused branches such as `feature/homepage-intro` or `fix/contact-layout` from `develop`, then review and merge them back into `develop`. Keep `main` for approved code. Work on one computer at a time on a shared task unless separate branches are deliberately used.

## Footer build stamp

Every page footer shows the branch, version and when the site files last changed, for example `Branch unslop · Version 1.0.1 (build 66) · Updated Nov 23, 2026, 5:06 AM PHT`. The branch is left out on `main`. `node deployments/techouse-1.0/refresh-assets.mjs` writes it to `site/build-info.js`; run it after editing site files and after a merge, then commit the result. It only rewrites the stamp when the branch or a linked script or stylesheet changed, and the version comes from `platform/package.json`.

## Before changing computers

Update HANDOFF.md, review the changed files, commit them with an accurate message, then push the branch to GitHub. Unfinished work can be saved as a clearly labeled work-in-progress commit on that branch. Confirm that the push succeeded before shutting down.

On the other computer, fetch, switch to the same branch and pull the saved changes. GitHub transfers committed code and notes; uncommitted files, local databases and chat history are not part of that transfer.

## Releasing an update

1. Test the update locally and review its changes and visual behavior.
2. Push the completed update to `main` and `deploy/techouse` under the user's standing approval. Honor any request to hold an individual release. Preserve the production Wrangler configuration on the deploy branch.
3. Cloudflare Workers Builds deploys `deploy/techouse` to the live Techouse domains. Verify that the build passes for the pushed commit. For a manual release, use authenticated, pinned Wrangler from `deployments/techouse-1.0/` with the production configuration. Keep credentials outside the repository.
4. Verify the live behavior where access allows and record unresolved production checks in HANDOFF.md.

## Presentation demo

The public presentation demo is the `techouse-cleaned` Worker (https://techouse-cleaned.johndavidceasar.workers.dev). Deploy it only from the `demo/cleaned-solar` branch, which holds the current site plus the demo Worker files (`cleaned-demo.mjs`, `wrangler.cleaned.jsonc`, `CLEANED-DEMO.md`). Merge `main` into that branch first, then from `deployments/techouse-1.0/` run `npx wrangler@4.157.0 deploy --config wrangler.cleaned.jsonc`. Do not deploy the demo from a feature branch or a mix of branches, and do not merge the demo Worker files into `main`. Its build refreshes asset versions; `platform/tests/asset-versions.test.mjs` fails if committed versions are stale.

The original Stable Build 1 archive remains immutable. A future Git tag for that baseline must point to the exact recovered archive source, not the current post-baseline code. Database backups and schema migrations require separate handling; reverting website code does not revert database changes.
