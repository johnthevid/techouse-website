# Techouse site conventions

- Read README.md and DESIGN_SYSTEM.md before changing components.
- Material Design 3 is the main reference for future UI components and interaction states.
- Use the self-hosted Material Symbols Outlined system in icons.js for standard interface icons.
- Keep cards, action buttons, dialogs, selection tiles, and text fields square-cornered. Do not introduce rounded Material pills/cards by default.
- Preserve the approved banner hover and intro behavior unless the user requests a change.
- Keep decorative icons hidden from assistive technology; label icon-only controls.
- Respect reduced motion and maintain keyboard access.
- On the hosted platform, inquiries and site-visit preferences are stored for staff (`platform/insights.mjs`); the static demo keeps them browser-local and must say so. Email alerts and receipts are sent only when a sender is set up in Account security: do not promise one elsewhere, and do not imply completed projects.
- Visitor counting (`analytics.js`) is cookieless and skips staff, crawlers and draft previews. Do not add cookies, IP storage or third-party trackers without the user’s approval.
- Phone layouts (Dex, 21 Dec 2026): every page and section is designed for phones, not squeezed from desktop. Before pushing any change to public pages, check it at 320px and 390px wide with folded sections open, and look at the screenshots:
  - No text on top of other text, no text cut off, and no sideways scroll outside an intended swipe row.
  - Build phone layouts from the approved phone design (`phone-design.css` and the page's `phone-*.css`, see DESIGN_SYSTEM.md); no card may squeeze its text into a narrow column.
  - Short labels such as "1 / 3", tab names with counts and button text stay on one line; on narrow phones drop the less important word, never let it wrap or collide.
  - Readable print: body text, list items and values at least 13px (aim for 14-16px), captions and labels at least 12px.
  - Long real-world content (long project names, every optional field filled) must still fit.
  - `platform/tests/phone-layout-audit.test.mjs` checks every public page for these at both widths with `platform/tests/phone-layout-check.mjs`; add new public pages to its PAGES list and keep it passing. Put a phone fix in the page's `phone-*.css` file under a comment that says why.
- Format edited files with the existing Prettier configuration; do not reorder stylesheet/script layers casually.

- The homepage intro text animation is user-approved. Do not change its typography interpolation, timing, easing, or choreography without an explicit user instruction to change the animation. Requested skip controls/progress may be edited independently.

- The current approved baseline is **Stable Build 1 — Final, Code Reviewed**, confirmed on 3 November 2026. Use `../STABLE_BUILD_1.md` and `../releases/stable-build-1.json` as the release authority. Earlier pre-review archives are backups only. Preserve the reviewed baseline when implementing future changes.
