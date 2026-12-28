/** Phone layout check, shared by tests/phone-layout-audit.test.mjs and by hand:
 *   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.js node --test tests/phone-layout-audit.test.mjs
 * Runs inside the page (page.evaluate(phoneLayoutProblems)) and returns what a phone visitor would
 * see as broken: sideways scroll, text drawn over other text, text cut off at the screen edge
 * or by a box, labels spilling out of their button, and print too small to read (under 12px, or under 13px for paragraphs, list
 * items and values). Fixed and sticky bars are skipped (they sit over content on purpose), and so are
 * swipe rows (overflow-x: auto), where cards past the edge are meant to be scrolled to. */
export function phoneLayoutProblems() {
  const width = document.documentElement.clientWidth;
  const problems = [];
  const name = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 3; e = e.parentElement) {
      const cls = [...e.classList].slice(0, 2).join('.');
      parts.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls ? '.' + cls : ''));
    }
    return parts.join(' > ');
  };
  const style = (el) => getComputedStyle(el);
  const layered = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = style(e);
      if (s.position === 'fixed' || s.position === 'sticky') return true;
      if (e.matches('dialog:not([open]), [hidden], [aria-hidden="true"], .sr-only, .visually-hidden'))
        return true;
    }
    return false;
  };
  const shown = (el) => {
    // A closed fold keeps its hidden text's old positions; only its heading is on screen.
    const fold = el.closest('details:not([open])');
    if (fold && !el.closest('summary')?.parentElement?.isSameNode(fold)) return false;
    for (let e = el; e; e = e.parentElement) {
      const s = style(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
      if (s.clipPath && s.clipPath !== 'none' && /inset\(50%|circle\(0/.test(s.clipPath)) return false;
    }
    return true;
  };
  const inSwipeRow = (el) => {
    for (let e = el.parentElement; e; e = e.parentElement) {
      const s = style(e);
      if (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) return e;
    }
    return null;
  };
  if (document.documentElement.scrollWidth > width + 1)
    problems.push({
      kind: 'sideways-scroll',
      detail: `page is ${document.documentElement.scrollWidth}px wide on a ${width}px screen`,
    });

  // Every visible line of text, with the element that owns it.
  const lines = [];
  const walker = document.createTreeWalker(document.getElementById('main') || document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    if (!el || el.closest('script, style, noscript, svg, option') || layered(el) || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.height < 2) continue;
      lines.push({ el, r, text: node.textContent.trim().slice(0, 40) });
    }
    const size = parseFloat(style(el).fontSize);
    const body = el.closest('p, li, dd');
    if (size > 0 && (size < 12 || (body && size < 13)))
      problems.push({ kind: 'small-text', where: name(el), text: size + 'px: ' + node.textContent.trim().slice(0, 30) });
  }

  // Text cut off: past the screen edge (outside swipe rows), wider than its own box (a button
  // label spilling out of the button), or past the edge of any box that hides overflow.
  for (const { el, r, text } of lines) {
    if (inSwipeRow(el)) continue;
    if (r.right > width + 1 || r.left < -1) {
      problems.push({ kind: 'off-screen', where: name(el), text });
      continue;
    }
    let own = el;
    while (own.parentElement && style(own).display === 'inline') own = own.parentElement;
    const o = own.getBoundingClientRect();
    if (r.left < o.left - 2 || r.right > o.right + 2) {
      problems.push({ kind: 'spills-out', where: name(el), text });
      continue;
    }
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = style(e);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      if (s.textOverflow === 'ellipsis') break;
      const b = e.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) break;
      if (r.right > b.right + 2 || r.left < b.left - 2 || r.bottom > b.bottom + 4 || r.top < b.top - 4) {
        problems.push({ kind: 'cut-off', where: name(el), text });
        break;
      }
    }
  }

  // A line's box is the font's full height; display type set tight (line-height under 1) lets
  // neighbouring boxes touch while the letters stay apart, so only the middle of each line counts.
  const core = (r) => ({ left: r.left, right: r.right, width: r.width, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2, height: r.height * 0.6 });
  const overlap = (a, b) => {
    a = core(a);
    b = core(b);
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w <= 0 || h <= 0) return 0;
    return (w * h) / Math.min(a.width * a.height, b.width * b.height);
  };
  const seen = new Set();
  lines.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom; j++) {
      const a = lines[i],
        b = lines[j];
      if (a.el === b.el) continue;
      if (overlap(a.r, b.r) < 0.25) continue;
      const key = name(a.el) + '|' + name(b.el);
      if (seen.has(key)) continue;
      seen.add(key);
      problems.push({ kind: 'text-overlap', where: name(a.el) + '  ×  ' + name(b.el), text: a.text + ' / ' + b.text });
    }
  }
  return problems;
}
