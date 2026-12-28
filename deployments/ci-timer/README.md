# Techouse CI timer

A tiny Cloudflare Worker with no web address. Every day at 22:00 Asia/Manila
(cron `0 14 * * *`, UTC) it starts the **Daily release** GitHub Actions
workflow on `main`, because GitHub's own schedule often starts hours late.
GitHub's schedule stays in the workflow as a fallback and does nothing when
this timer's run passed, failed or is still going.

## One-time setup

1. On GitHub, create a fine-grained personal access token
   (Settings → Developer settings → Fine-grained tokens): repository access
   *Only select repositories* → `techouse-website`, permission
   **Actions: Read and write**, nothing else. Note its expiry date.
2. From this folder, signed in to Cloudflare:

   ```sh
   npx wrangler@4 deploy
   npx wrangler@4 secret put GITHUB_TOKEN   # paste the token
   ```

3. Check: Cloudflare dashboard → Workers → `techouse-ci-timer` → Settings →
   Triggers shows the cron, and after 22:00 Manila the GitHub Actions tab shows a
   run named "Daily release (timer)".

When the token expires, create a new one and run the `secret put` command
again. Until then the GitHub schedule fallback still runs, only late.
