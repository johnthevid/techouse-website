/**
 * Phones: a bar fixed to the bottom of every public page with two actions: the page's main
 * button (for example "Let's start building" on Construction) and "Menu", which opens the site
 * menu as a sheet from the bottom so it is in reach wherever the page is scrolled. "Call" sits
 * at the top right of the header in place of the header's own Menu button.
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

  // The page's main button, as the header words it.
  function mainAction() {
    const main = document.querySelector('#header .nav-actions > a.button');
    return {
      href: main?.getAttribute('href') || '/inquiry',
      label: (main?.textContent || 'Get a quote').trim() || 'Get a quote',
    };
  }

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
    const { href, label } = mainAction();
    const icons = window.TechouseIcons;
    const key = [contact.tel, href, label].join('|');
    bar.hidden = false;
    // Call sits at the top right of the header, where the header's own Menu button was; the
    // header is redrawn on every page change, so put it back whenever it is missing.
    const actions = document.querySelector('#header .nav-actions');
    let call = actions?.querySelector('.page-header-call');
    if (actions && !call) {
      call = document.createElement('a');
      call.className = 'page-header-call';
      actions.append(call);
    }
    if (call && call.getAttribute('href') !== (contact.tel || 'tel:')) {
      call.href = contact.tel || 'tel:';
      if (contact.phone) call.setAttribute('aria-label', `Call Techouse at ${contact.phone}`);
      call.innerHTML = `${icons?.icon('call') || ''}<span>Call</span>`;
    }
    if (key === last) return;
    last = key;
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
    bar.replaceChildren(quote, menu);
  }

  // The menu sheet copies the header's links when it opens, so it always matches the header.
  // Divisions show as photos; Solar opens into one panel with its own three links.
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
        const link = event.target.closest('a[href]');
        if (link) {
          // Leave the sheet's history step first, then go, so Back from the next page is one step.
          // Phone numbers open the phone app, so they keep their normal behaviour.
          const href = link.getAttribute('href');
          if (history.state?.techouseSheet && href.startsWith('/')) {
            event.preventDefault();
            pendingLink = href;
          }
          closeSheet();
        } else if (event.target.closest('[data-close-sheet]') || outside(sheet, event)) closeSheet();
      });
      // Escape and the Android back gesture close it with the same slide down.
      sheet.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeSheet();
      });
      dragToDismiss(sheet);
    }
    const { icon } = window.TechouseIcons;
    const contact = window.TechouseContent.contact();
    const path = window.TechouseRouter.current().split('?')[0];
    const escape = (text) => {
      const span = document.createElement('span');
      span.textContent = text;
      return span.innerHTML.replaceAll('"', '&quot;');
    };
    const here = (link) => link.getAttribute('aria-current') === 'page' || link.classList.contains('active');
    const divisions = [...nav.querySelectorAll('.division-menu-branch li a[href^="/divisions/"]')].map((link) => {
      const id = link.getAttribute('href').split('/').pop();
      return { id, label: link.textContent.trim(), current: here(link), closed: window.TechouseContent.isClosed(id) };
    });
    const tiles = window.TechouseMobileHome.tiles;
    const solar = divisions.find(({ id, closed }) => id === 'solar' && !closed);
    const products = '/divisions/solar/products/';
    const solarLinks = [
      ['/divisions/solar?section=calculator', 'Savings calculator'],
      ['/divisions/solar?section=projects', 'Solar projects'],
      [products + 'panels', 'Panels, inverters and batteries', path.startsWith(products)],
    ];
    const solarPanel = solar
      ? `<div class="pm-solar" role="group" aria-label="${escape(solar.label)}">${tiles([solar])}<div class="pm-solar-links">${solarLinks
          .map(
            ([href, text, current]) =>
              `<a href="${href}"${current ? ' aria-current="page"' : ''}><span>${text}</span>${icon('arrow_forward')}</a>`,
          )
          .join('')}</div></div>`
      : '';
    const pages = [...nav.querySelectorAll(':scope > a:not(.nav-division-directory, .mobile-inquiry)')].map(
      (link) =>
        `<a href="${escape(link.getAttribute('href'))}"${here(link) ? ' aria-current="page"' : ''}>${escape(link.textContent.trim())}</a>`,
    );
    const main = mainAction();
    sheet.innerHTML = `<div class="page-menu-head"><strong>Menu</strong><button type="button" data-close-sheet>${icon('close')}<span>Close</span></button></div>${solarPanel}<div class="pm-tiles">${tiles(divisions.filter((d) => d !== solar))}</div><div class="page-menu-pages"><a href="/">Home</a>${pages.join('')}</div><div class="pm-foot"><a class="pm-foot-main" href="${escape(main.href)}">${escape(main.label)}</a><a class="pm-foot-call" href="${contact.tel}" aria-label="Call Techouse at ${escape(contact.phone)}">${icon('call')}<span>Call</span></a></div>`;
    if (!sheet.open) {
      sheet.classList.remove('is-closing');
      sheet.style.transform = '';
      sheet.showModal();
      // One history step, so the phone's Back button closes the sheet instead of leaving the page.
      history.pushState({ ...(history.state || {}), techouseSheet: true }, '');
    }
  }

  let pendingLink = '';
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A tap counts as outside when it lands on the dimmed page around a dialog.
  function outside(dialog, event) {
    if (event.target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return (
      event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom
    );
  }
  // The sheet always leaves the same way: it slides down, whatever closed it.
  function closeSheet(fromHistory = false) {
    if (!sheet?.open || sheet.classList.contains('is-closing')) return;
    const finish = () => {
      if (!sheet.classList.contains('is-closing')) return;
      sheet.classList.remove('is-closing');
      sheet.style.transform = '';
      sheet.close();
    };
    sheet.classList.add('is-closing');
    if (calm()) finish();
    else {
      sheet.addEventListener('animationend', finish, { once: true });
      setTimeout(finish, 320);
    }
    if (!fromHistory && history.state?.techouseSheet) history.back();
    else if (fromHistory) followPending();
  }
  function followPending() {
    const href = pendingLink;
    pendingLink = '';
    if (!href) return;
    // Already there, for example "Solar projects" tapped twice: only the scroll is left to do.
    if (href === window.TechouseRouter.current()) scrollToSection(true);
    else window.TechouseRouter.go(href);
  }
  // Solar's own script scrolls to Projects when the page opens; the calculator is handled here.
  const SECTIONS = { calculator: '#solar-start', projects: '#projects' };
  function scrollToSection(again = false) {
    const [path, query] = window.TechouseRouter.current().split('?');
    const section = new URLSearchParams(query).get('section');
    if (path !== '/divisions/solar' || !(section === 'calculator' || (again && SECTIONS[section]))) return;
    requestAnimationFrame(() =>
      document.querySelector(SECTIONS[section])?.scrollIntoView({ behavior: 'instant' }),
    );
  }
  window.addEventListener('popstate', () => {
    if (sheet?.open && !sheet.classList.contains('is-closing')) closeSheet(true);
    else followPending();
  });
  window.addEventListener('hashchange', () => {
    if (!sheet?.open) return;
    sheet.classList.remove('is-closing');
    sheet.close();
  });

  // Dragging the sheet's top edge down follows the finger; past a third of the way it closes.
  function dragToDismiss(dialog) {
    let start = null;
    dialog.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('.page-menu-head') || event.target.closest('button')) return;
      start = { y: event.clientY, t: performance.now(), id: event.pointerId };
      dialog.setPointerCapture?.(event.pointerId);
    });
    dialog.addEventListener('pointermove', (event) => {
      if (!start || event.pointerId !== start.id) return;
      const dy = Math.max(0, event.clientY - start.y);
      dialog.style.transform = `translateY(${dy}px)`;
    });
    const end = (event) => {
      if (!start || event.pointerId !== start.id) return;
      const dy = Math.max(0, event.clientY - start.y);
      const speed = dy / Math.max(1, performance.now() - start.t);
      start = null;
      if (dy > dialog.offsetHeight / 3 || (dy > 24 && speed > 0.5)) {
        dialog.style.setProperty('--sheet-from', `${dy}px`);
        closeSheet();
      } else dialog.style.transform = '';
    };
    dialog.addEventListener('pointerup', end);
    dialog.addEventListener('pointercancel', end);
  }

  // Every other pop-up behaves the same way on a touch screen: a tap outside closes it.
  document.addEventListener('click', (event) => {
    if (!matchMedia('(hover: none) and (pointer: coarse), (max-width: 600px)').matches) return;
    const dialog = event.target;
    if (dialog instanceof HTMLDialogElement && dialog.open && dialog !== sheet && outside(dialog, event)) {
      if (dialog.requestClose) dialog.requestClose();
      else dialog.close();
      return;
    }
    // The header's drop-down menu too.
    const opened = document.querySelector('#header .menu-button[aria-expanded="true"]');
    if (opened && !event.target.closest('#site-nav, .menu-button') && matchMedia('(max-width: 900px)').matches)
      opened.click();
  });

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
    scrollToSection();
    window.addEventListener('hashchange', () =>
      setTimeout(() => {
        sync();
        scrollToSection();
      }, 0),
    );
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
