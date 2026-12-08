# Techouse website and repository security review

7 December 2026 · Source baseline `90cf74d`

## Findings

| Finding | Impact | Patch and evidence |
| --- | --- | --- |
| Overbroad browser script permissions | Every Worker page, including staff pages, trusted scripts from whole Google domain families and blob URLs. This weakened the browser's containment if another defect introduced an unwanted script. | Staff pages and API responses now permit only same-origin scripts. The public application additionally permits the two Google Maps script hosts. Regression checks inspect the policy on six routes. |
| Inexact JSON media-type validation | The API accepted lookalike types such as `application/jsonp` and rejected valid mixed-case JSON media types. The parser still required valid JSON and the origin check still applied. | The parser checks the exact normalized media type. Tests cover rejection of a lookalike and acceptance of a mixed-case type with a charset parameter. |

## Coverage and evidence

- Reviewed the Worker request boundary, staff sessions, origin and CSRF controls, inquiry handling, attachment validation, outbound mail and calendar requests, local provisioning, static asset exposure, and staff rendering of inquiry and map data.
- Inspected the tracked file inventory and searched for common private-key and token formats. Selected private-key, AWS access-key ID and GitHub token patterns were also checked across locally available Git history. These checks found no matches. Pattern scans cannot identify every credential.
- npm audit reported zero known advisories for the platform dependency tree and the Stageshow tool's lockfile. The platform tree was resolved in a temporary directory. Vendored browser assets, including Leaflet, are outside npm audit coverage.
- The full suite passed 68 of 69 checks on its first run. The inquiry slideshow position assertion failed once. The complete failing test passed on an isolated rerun without changes. The intermittent slideshow behavior remains unconfirmed.
- The focused security and hosted-response checks passed. Wrangler 4.157.0 bundled the patched Worker and 275 assets in a deployment dry run.
- Verification used isolated databases and headless Chrome. Live Google Maps loading with a production key, provider-side API key restrictions, deployed headers, production account permissions, and production data were outside the verified scope.

## Remaining exposure

Staff password sign-in has an account-wide attempt limit. Repeated attempts can temporarily prevent the account holder from reaching MFA. Changing this control requires balancing staff availability against distributed password guessing. The public map's browser keys also rely on provider-side domain and API restrictions.

The patches are approved for main. Production protection depends on releasing the patched Worker.
