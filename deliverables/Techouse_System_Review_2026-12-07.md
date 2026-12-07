# Techouse website code review and system test report

7 December 2026, Philippine time

Reviewed and tested the website and its back office from GitHub `main` at `e88a10d`. This revision includes the previously released mobile audit. The review covered public routing and responsive behavior, the solar planner and catalogue, inquiry and site-visit handling, staff authentication and content management, and the Cloudflare asset and deployment configuration.

## Findings and fixes

| Severity | Finding | Resolution and verification |
| --- | --- | --- |
| Medium | The inquiry, property pin and division answers were written separately. A failed detail write could return an error while leaving an incomplete inquiry in the inbox. | Grouped the writes into one database batch. A regression test forces the final insert to fail, checks that the inquiry and pin roll back, and verifies that resubmission saves all three records. |
| Medium | The Worker sent a one-year immutable cache header for any 12-digit hexadecimal JS or CSS version, including old hashes that could now serve new bytes. | The asset build generates the active path-to-hash mapping. The Worker gives the immutable header only to matching linked code versions. Checks compare the mapping with the actual file contents and verify the cache policy for current, stale, missing and private resources. |

The optional inquiry email verification proof is still consumed before database persistence. If storage fails while verification is enabled, visitors may need a fresh code before retrying. The rollback test covers inquiry records and their associated data.

## Verification

- **67 of 67 automated checks passed** on Node 24.22.3 and headless Google Chrome 158. Playwright was pointed at the Chrome binary already installed in the workspace.
- Browser coverage included phone widths from 320 to 430 pixels, homepage navigation and intro, calculator and catalogue flows, partner applications, inquiry and site-visit flows, and signed-in CMS publishing.
- Platform checks covered password and authenticator flows, session and private-route protections, draft visibility, conflicting saves, inquiry verification and calendar behavior. Tests used isolated databases and mocked external mail and calendar calls.
- JavaScript syntax checks, the Git whitespace check and the Wrangler 4.157.0 deployment dry run passed. Wrangler bundled the Worker and read 275 static assets.

## Deployment

The Cloudflare deploy attempt stopped at authentication. This environment has no Cloudflare credential, and its network policy returned HTTP 403 for the Cloudflare API and both hosted site addresses. The reviewed release still needs to be published and smoke-tested on the official domain. No production database migration or data change was performed.

Hosted staff sign-in, real mail delivery, and physical-device Safari testing remain unverified. The existing staff bug-report migration and mail settings are tracked separately in the handoff.
