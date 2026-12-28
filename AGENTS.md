# Techouse project instructions

- Read README.md, HANDOFF.md and WORKFLOW.md before changing the project.
- Follow site/AGENTS.md and site/DESIGN_SYSTEM.md for presentation changes.
- Preserve the final code-reviewed Stable Build 1 identity. Current code includes later hosting and performance updates; do not label it as the original archive.
- Never change the approved homepage intro typography, timing, easing or choreography without explicit user instructions.
- Never commit credentials, .data, local databases, private archives or Cloudflare login state. Keep production content separate from source control.
- Start by checking the current Git branch and working changes. Preserve uncommitted user work. Do not overwrite it to synchronize devices.
- Before a handoff, update HANDOFF.md with the task, completed work, checks, remaining work and deployment status. Do not record secret values or temporary setup links.
- Phone layouts: follow "Phone layouts" in site/AGENTS.md. Any change to public pages must pass platform/tests/phone-layout-audit.test.mjs (320px and 390px: no overlapping, cut-off or too-small text, no sideways scroll) and be looked at in phone screenshots before pushing.
- Run checks appropriate to the change. State clearly if browser tests could not run.
- Releases are automatic and once a day (see WORKFLOW.md, "Releasing an update"). Before each push, run only the quick tests (unit and edge-case) plus the tests for the part that changed, and push to main only when they pass. The full suite, including all browser and end-to-end tests, runs once a day at 22:00 Asia/Manila in the Daily release workflow (started by the Cloudflare timer in deployments/ci-timer), which deploys only when every test passes; if it fails, fix it that evening before anything goes live. Never push to deploy/techouse by hand.
- Pushes and pull requests must not start CI. Do not add push or pull_request triggers to workflows. Use a workflow's manual "Run workflow" only after the user approves it in their own words.
- Run Wrangler from deployments/techouse-1.0 so its asset-version build uses the correct working directory. Never apply remote database changes as part of an ordinary code deployment.
