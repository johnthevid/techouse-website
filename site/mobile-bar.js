/**
 * Phones: a bar fixed to the bottom of every public page with what people come for: "Call",
 * the page's main button (for example "Let's start building" on Construction) and "Menu", which
 * opens the site menu as a sheet from the bottom so it is in reach wherever the page is scrolled.
 * The homepage has its own bar (mobile-home.js); the inquiry form and partner application are
 * the action themselves, so they get none. mobile-first.css decides when the bar shows.
 * It copies the header's main button, so each division keeps its own wording and link.
 */
(() => {
  const skip = () =>
    document.body.classList.contains('landing') ||
    document.body.classList.contains('office-page') ||
    document.body.classList.contains('inquiry-page') ||
    document.body.classList.contains('partner-apply-page');

  let bar = null;
  let last = '';

  function sync() {
    if (!document.body) return;
    if (!bar) {
      bar = document.createElement('nav');
      bar.className = 'page-action-bar';
      bar.setAttribute('aria-label', 'Quick actions');
      document.body.append(bar);
    }
    const off = skip();
    document.documentElement.classList.toggle('has-page-action-bar', !off);
    if (off) {
      bar.hidden = true;
      return;
    }
    const contact = window.TechouseContent?.contact?.() || {};
    const main = document.querySelector('#header .nav-actions > a.button');
    const href = main?.getAttribute('href') || '/inquiry';
    const label = (main?.textContent || 'Get a quote').trim() || 'Get a quote';
    const icons = window.TechouseIcons;
    const key = [contact.tel, href, label].join('|');
    bar.hidden = false;
    if (key === last) return;
    last = key;
    const call = document.createElement('a');
    call.className = 'page-action-call';
    call.href = contact.tel || 'tel:';
    if (contact.phone) call.setAttribute('aria-label', `Call Techouse at ${contact.phone}`);
    call.innerHTML = `${icons?.icon('call') || ''}<span>Call</span>`;
    const quote = document.createElement('a');
    quote.className = 'page-action-main';
    quote.href = href;
    quote.innerHTML = `<span></span>${icons?.icon('arrow_outward') || ''}`;
    quote.querySelector('span').textContent = label;
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'page-action-menu';
    menu.setAttribute('aria-haspopup', 'dialog');
    menu.innerHTML = `${icons?.icon('menu') || ''}<span>Menu</span>`;
    menu.addEventListener('click', openSheet);
    bar.replaceChildren(call, quote, menu);
  }

  // The menu sheet copies the header's links when it opens, so it always matches the header.
  let sheet = null;
  function openSheet() {
    const nav = document.getElementById('site-nav');
    if (!nav) return;
    if (!sheet) {
      sheet = document.createElement('dialog');
      sheet.className = 'page-menu-sheet';
      sheet.setAttribute('aria-label', 'Menu');
      document.body.append(sheet);
      sheet.addEventListener('click', (event) => {
        // A tap on the dimmed page (the dialog itself), a link or Close shuts the sheet.
        if (event.target === sheet || event.target.closest('a, [data-close-sheet]')) sheet.close();
      });
    }
    const icons = window.TechouseIcons;
    const row = (link) => {
      const a = document.createElement('a');
      a.href = link.getAttribute('href');
      a.textContent = link.textContent.trim();
      if (link.getAttribute('aria-current') === 'page' || link.classList.contains('active'))
        a.setAttribute('aria-current', 'page');
      if (link.getAttribute('aria-disabled') === 'true') a.setAttribute('aria-disabled', 'true');
      return a;
    };
    const divisions = [...nav.querySelectorAll('.division-menu-branch li a')].map(row);
    const pages = [...nav.querySelectorAll(':scope > a:not(.nav-division-directory, .mobile-inquiry)')].map(row);
    const home = document.createElement('a');
    home.href = '/';
    home.textContent = 'Home';
    const head = document.createElement('div');
    head.className = 'page-menu-head';
    head.innerHTML = `<strong>Menu</strong><button type="button" data-close-sheet>${icons?.icon('close') || ''}<span>Close</span></button>`;
    const group = (title, links) => {
      const section = document.createElement('div');
      section.className = 'page-menu-group';
      if (title) {
        const heading = document.createElement('span');
        heading.textContent = title;
        section.append(heading);
      }
      section.append(...links);
      return section;
    };
    // Divisions fold behind one row, so the whole menu fits a phone screen without scrolling.
    const fold = document.createElement('details');
    fold.className = 'page-menu-fold';
    const summary = document.createElement('summary');
    summary.textContent = 'Our divisions';
    fold.append(summary, ...divisions);
    sheet.replaceChildren(head, group('', [fold, ...pages, home]));
    if (!sheet.open) sheet.showModal();
  }
  window.addEventListener('hashchange', () => sheet?.open && sheet.close());

  // Hide the bar while someone types, so it never sits on top of the field or the keyboard.
  document.addEventListener('focusin', (event) => {
    if (event.target.matches?.('input:not([type=checkbox], [type=radio], [type=button], [type=submit]), select, textarea'))
      document.documentElement.classList.add('is-typing');
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const active = document.activeElement;
      if (!active?.matches?.('input, select, textarea')) document.documentElement.classList.remove('is-typing');
    }, 0);
  });

  const start = () => {
    sync();
    const header = document.getElementById('header');
    if (header) new MutationObserver(() => sync()).observe(header, { childList: true, subtree: true });
    new MutationObserver(() => sync()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('hashchange', () => setTimeout(sync, 0));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
