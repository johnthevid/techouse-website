# Changelog

Recorded milestones for the Techouse website. Dates use the project's Asia/Manila calendar. These entries describe completed work; they are not retroactively created Git tags or GitHub Releases.

## 18 Dec 2026 — Reset visitor analytics from Traffic & leads

- Added a password-confirmed **Reset visitor analytics** section on **Traffic & leads** (system admin only) that clears recorded page views and visitor events while keeping projects, inquiries, updates, solar products, settings, and accounts intact.

## 18 Dec 2026 — Simpler bug report tab with direct delivery to dex@dexite.dev

- Bug reports now default to `dex@dexite.dev` and display the destination email address right at the top of the form and in the sent confirmation.
- Simplified the form to just **Title**, **What happened?**, optional **Page or screen**, and optional screenshot/PDF attachment.

## 17 Dec 2026 — Project photos no longer fail as "too large"

- Uploaded photos are stored one per database row and served from `/media/…`, instead of all inside the single website-content row (about 1.9 MB for every photo on the site together). Older inline photos move out on the next save; unused ones are removed after a day.
- Photos are resized and compressed in the browser until each is under about 650 KB; phone files named `.JPG`, reported as `image/jpg` or with no type are accepted, and HEIC works where the browser can open it.
- Errors now name the file and the actual limit.

## 16 Dec 2026 — Real page addresses for search

- Every public page has its own address (`/partnership`, `/divisions/solar` …) with its own title, description and canonical link; old `#/` links still work.
- Sitemap and robots.txt list all public pages; homepage carries Organization and WebSite structured data.

## 16 Dec 2026 — Client meeting revisions

- Refer & Earn commission is now 3% (was 5%) on the partner page, its earnings calculator, the solar-page promo, menus and footer.
- Solar estimate "What's included" lists installation as one lot (1 × Installation) instead of one per panel; pricing is unchanged.

## 16 Dec 2026 — Back-office fixes from the issue list

- Password-locked company settings, unsaved-change protection on every office form, opening animation duration setting.
- Simpler Traffic & leads page; one photo per division everywhere; consistent delete styling; dark-mode section highlight; Overview arrow hover fix.
- TIP: navigation as a step, 18 guides, synonym-aware search.

## 13 Dec 2026 — Reliability, Cal.com booking and guided TIP

- TIP asks before starting a walkthrough and guides with a dimmed spotlight, numbered target and animated transitions.
- Optional Cal.com (or Google Calendar) booking page for site visits, with the built-in calendar as fallback.
- Error logging, isolated daily jobs, per-network login lockout, smaller solar product images.

## Unreleased — Solar products editor (merged into main 25 Nov 2026)

- Back office tab "Solar products": edit, reorder, draft, add and delete the Skyworth catalogue (names, capacity, specifications, image upload or bundled image, datasheet file or link) with a live preview. Saved into the content record; the built-in catalogue remains the default until the first save.
- Right panel tabs: Add product, Edit product and Page preview; each form keeps its own unsaved draft.
- Page preview tab beside Edit product: the real category page with unsaved edits, at computer or phone width.
- Fix: back office theme buttons now work in the local workspace and the static demo, not only on the signed-in office page.
- The public catalogue now escapes product text and handles missing images, datasheets and empty categories. Content saves over 1.9 MB are refused before they hit the database row limit.

## Unreleased — About page story and header alignment (25 Nov 2026)

- About page retold in order: opening, prologue, four timeline chapters ending in the five divisions, what we hold to, the people and office, then the next step.
- Homepage header: the logo's visible edge lines up with the headline and its wordmark with the header buttons.

## Unreleased — Elevators: own photos, merged section, brand logos (24 Nov 2026)

- Elevator types and services share one section ("Every elevator, every service.") with two tabs over one slideshow; brands close it as a row.
- Staff upload a photo per elevator type and each brand's logo in the back office (Website customizer, Elevator photos and logos); drawings and names show until they do.

## Unreleased — Elevators form: Simple and Detailed (24 Nov 2026)

- Each elevator service opens in Simple mode (two or three plain questions); Detailed shows every question. Answers carry over when switching.
- Questions are rearranged into one ledger: the question on the left, the answer on the right.
- The machine-room drawings in the form are replaced by a "What is a machine room?" tooltip.

## Unreleased — Elevators page rebuild and homepage news ticker (24 Nov 2026)

- Elevators page: a two-step planner. Step 1 picks one of four services; step 2 shows that service's own form (spec sheet with machine room or machine-room-less, triage, diagnosis, parts request) beside a request summary and inquiry button. Slideshows of elevator types (drawn car floor plans), services (a shaft drawing marking the parts each service touches) and brands, then projects.
- Inquiry form: shows the planner answers with "Change answers"; the server accepts the new answers.
- Homepage header: the latest news scrolls between the logo and the actions at 60% white on a soft dark band; Call us, Refer & Earn and Request a quote are more compact.

## Unreleased — Approval meeting follow-ups (24 Nov 2026)

- Solar inquiries ask an optional roof type. Elevator inquiries ask optional elevator questions (service, building type, floors, size, largest item, car entrances, brand, part); the Elevators page opens with the same questions and hands the answers to the form. Answers are stored in a new `inquiry_details` table (migration 0004, additive) and shown in the back office and CSV.
- Elevators page: six service cards (install, maintain, repair, replace, modernise, parts) and the hard-to-find parts offer ("in as little as 7 days").
- Back office: Website customizer → Division pages closes a division's page while keeping it on the homepage and in menus. Real estate development starts closed.
- New `BACKLOG.md`; editing solar products from the back office is queued there.

## Unreleased — Traffic, leads and stored inquiries (merged into main 23 Nov 2026)

- Inquiries are stored on the server (D1, migration `0002.sql`) instead of only in the visitor's browser, with their source (search, social, paid, campaign tags, referring site and first page). Site-visit preferences are attached to the inquiry. Public copy says the request was sent; the static demo keeps its demo wording.
- Back office: new Inquiries inbox (status, notes, contact buttons, source, CSV download, "not opened" count on the tab) and a Traffic & leads report (visitors, page views, inquiries, per-day chart, sources, campaigns with a tracked-link builder, funnel, actions, devices, page status with script errors and a file check). Overview shows visitors and inquiries for the last 7 days.
- Partner applications from the Be a partner page are stored on the server too and appear in the Inquiries inbox as "Partner application" (Partners filter); traffic stats count them apart from project inquiries.
- Fixed back office mismatches: inquiry counts came from the staff member's own browser, so real visitors' requests never appeared; the Projects card said only Solar was available; the projects page title said "Solar project stories"; deleting a post in the hosted office said "removed from this browser's sample"; dark-theme footer text was about 2:1 contrast.

## Unreleased — Solar Calculator

- Solar inquiries can carry an optional property pin ("I'm at the property" GPS, or a pin placed on a Google satellite map with address search) and roof outline (tap the corners; live area and panel estimate). The back office shows a satellite image with the pin and outline, the coordinates and their source, the roof area, Open in Google Maps and Copy coordinates; the CSV export adds both. Stored in a new `inquiry_sites` table (migration 0003, additive); the server validates Philippine bounds and recomputes the roof area. The Google Maps browser key is a back-office setting; without one, only the GPS option shows. The Content-Security-Policy adds Google's documented Maps sources.

- Phone equipment ranges (Solar panels, Inverters, Battery storage) become compact rows with a small photo and "View all models"; the open specifications section drops from 2,035px to 1,125px and the link no longer overlaps the image note. The Skyworth partner box takes a full hairline instead of a one-sided bar.

- "Use my location" names the real municipality and province (e.g. Nasugbu · Batangas) from about 4,400 Philippine places bundled with the site (GeoNames, CC BY 4.0); the position never leaves the browser. The phone section menu's items slide in one after another and leave together. Phone project examples become compact rows (photo, name, place, savings); the savings tint loses its one-sided bar; paging hides when there is one page. The two optional guides become one list with icons and turning chevrons.

- Phone solar section bar: the three section links collapse into one menu button that names the section in view and opens them as a dropdown; the bar drops from 119px to 56px. Desktop unchanged (the bar stays pinned to the top once the page scrolls past the solar banner).

- Make the price and "Let's talk" the focus of the estimate: savings, payback, system size, the reason and the pricing note move into "See savings, payback and system size". Setup cards show name, price and monthly savings; the summary, payback and parts list move into "What's included".

- Step 2 asks its two questions one at a time: an answered question folds into a one-line summary with Change, the next slides in, and the estimate appears once both are answered (no Calculate button; nothing pre-selected, a "Suggested" tag instead). Step 1 adds Material icons to the property types, hides the photo on phones, and adds "Use my location", which fills the nearest listed city on the device (coordinates never leave the browser). The Worker's Permissions-Policy now allows geolocation for the site's own origin only.

- Make the solar planner two steps: property type and optional location, then the estimate (bill, daily use, coverage). Redesign the result card: setup name with why it fits, the price, then savings, payback and system size in one row. Sentence-case labels in the result and setup comparison; restore the comparison's side padding.

- Simplify the calculator to one typed value. Step 2 asks "When do you use the most electricity?" (Mostly during the day / Day and night / Mostly at night) in place of the goal question; step 3 asks for the monthly bill and "How much of your bill should solar take on?" (Just the essentials / Essentials and more / Most of my bill). The two sliders are gone; the electricity rate and panel type move into an optional "Fine-tune" disclosure. Homes always use residential pricing; businesses switch to C&I above 24 kWp. Coverage choices recalculate a showing result immediately.

- Fix the recommended setup ignoring evening usage: when 50% or more of use is after sunset, the calculator now recommends the setup with a battery sized to that night use (residential "Day + night", C&I storage). C&I daytime-only systems now shrink with the night share (workbook cell E33), and C&I storage hours rise above 3 when night use needs more.

- Merge the homepage refinement (simplified homepage and banners, brand opening, mobile revamp, three-step solar planner, Construction page) with the secure back office and Solar Calculator; retire the About page's unused second-panel CMS fields.

- Replace the sample solar budget estimator with a Solar Calculator ported from the Techouse sales workbook: panel-count sizing, automatic inverter/battery selection and Techouse price-list ranges (A0–A2 residential/SME, T4–T6 C&I).
- Compare residential setups (daytime, day + 50% night, day + night) or C&I setups (daytime, daytime + 3-hour storage) side by side; the selected setup and equipment carry into the inquiry.
- Make the calculator's electricity rate editable in the back office (Website customizer → Solar calculator), with an optional source note shown to visitors.
- Show the electricity rate beside the monthly bill to compact the estimator; trim result-panel notes.
- Add a day/night electricity-use slider that sizes batteries and updates setup prices.
- Redesign the phone estimator: stacked bill and rate, tighter spacing, swipeable setup comparison.
- Add model unit tests; not deployed.

## 1.0.1 — 4 November 2026

- Approved GitHub source release from `update/1.0.1`, then separately deployed to Cloudflare on 4 November 2026 as Worker `8676aa74-6c27-4155-a000-7de006d6d1ea`. Ten hosted browser check groups passed; no database/content changes.
- System/component review passed 19 checks; fixed restored-visit lookup, calendar keyboard focus and cross-tab form-loss edge cases. Inquiry styling extracted into `inquiry.css` without changing cascade order.
- Hide header/mobile/footer project-entry links on every inquiry division variant.
- Show annual potential savings (monthly estimate × 12), with assumptions retained.
- Compact paired visit calendar, coordinated shell resizing, side entrance, downward calendar exit and upward ticket entrance; reduced-motion supported.
- Hide visit actions while choosing and after saving; cancellation restores the action with a recommendation.
- Add ticket link to solar project examples; these remain credited reference projects.
- Add official Facebook/TikTok footer links; LinkedIn pending, Instagram omitted.
- Add tiny pre-blurred previews for 105 bundled content images (~24 KB script); keep original image URLs and lazy loading. Uploaded/external images are not covered by the bundled preview map.
- Compressed the saved-request banner and restored torn-edge/perforated ticket styling while retaining the green visual anchor.
- Added a blurred repeat-inquiry prompt before inquiry navigation: cancel, view saved requests or continue with estimate context preserved.
- Returning visits show confirmation and tickets; selecting a ticket expands its compact details inline alongside a sector slideshow (2/3 and 1/3 on desktop), with a separate new-inquiry action.
- Made saved inquiries immediately visible as selectable overview cards with location/date/status previews, one selected state, a connected compact detail panel and structured site-visit summary.
- Redesigned returning inquiry hierarchy with a branded primary request card, compact history, structured facts and horizontal project slides.
- Corrected inquiry/slideshow grid containment, responsive stacking, saved-reference styling and returning-visitor spacing.
- Sector-matched project slideshow now occupies the saved inquiry sidebar, with accessible controls and detail/portfolio links.
- Returning visitors see compact saved inquiry history and can explicitly start another inquiry for any division; saved visit status is restored.
- Corrected transparent image previews to white and clear the preview layer once the original loads.
- Scheduling and inquiry delivery remain browser-local demonstrations.

## 4 November 2026 — GitHub and cross-device documentation

- Initial source checkpoint `30fffe5` pushed to `johnthevid/techouse-website` using GitHub Desktop.
- Added root ignore rules, Codex instructions, local setup, handoff and manual-release workflow.
- Expanded repository documentation with feature/limitation inventory, package information, About metadata and release/recovery guidance.
- Private local state, credentials, compressed backups and client documents remain excluded.
- GitHub automatic deployment and automated Actions checks are not configured.

## 4 November 2026 — Desktop hover rendering

- Added desktop-only banner layout containment after intro/arrival playback.
- Kept the original intro/banner script and stylesheet bytes unchanged; no timing, easing or typography transition changes.
- Retained layout containment after comparing baseline and alternative compositing approaches. Limited throttled samples showed approximately 21% lower layout work and 20% lower raster work; this is not a device-independent FPS claim.
- Passed 13 layout comparisons and five live pointer activation/exit checks. The website regression suite passed all 12 groups.
- Worker version: `9be19ffd-8de2-4e61-b43c-ca5e9f7ac46f`.

## 4 November 2026 — Font, image and cache loading

- Self-hosted the exact approved variable font files and added loading hints.
- Added content-fingerprinted cache URLs and immutable caching for versioned static assets, with private responses kept uncached.
- Converted the elevator hero to a pixel-identical lossless WebP; total hero asset bytes fell by approximately 19%.
- Added cache regression coverage and pre-deploy cache-version generation.
- Passed 12 regression groups and 16 controlled pixel-identical screenshot comparisons.
- Worker version: `6121f911-614f-4073-9049-23c0c2cf428e`.

## 3–4 November 2026 — Initial Cloudflare hosting and verification

- Published Techouse 1.0 to the temporary personal-account workers.dev address.
- Added explicit HTML routing for the sign-in and office shells using a deployment adapter.
- Configured D1, secure hosted cookies and a private authentication secret.
- Imported 13 credited reference projects; did not transfer local administrator credentials or browser-local inquiries.
- User verified hosted password setup, MFA, draft persistence and sign-out/sign-in.
- Routing-corrected Worker version: `d305807d-c5a2-456f-9a07-1e382fbebf96`.

## 3 November 2026 — Stable Build 1, final code reviewed

- Approved the final reviewed baseline after cleanup and regression/visual checks.
- Review included save-and-leave handling, shared solar-estimate handoff, malformed route handling, validation and local recovery safeguards, and removal of obsolete code.
- Passed 11 test groups and 16 controlled visual comparisons.
- Preserved the approved intro, banner behavior and CSS during the review.
- Saved the final immutable source archive and its SHA-256/file manifest. Older pre-review archives remain historical backups.

See [RELEASES.md](RELEASES.md) for exact identities and recovery boundaries.
