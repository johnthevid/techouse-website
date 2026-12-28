/**
 * Compact homepage: a photo per division with its chapter (title, label) over it, five division
 * tabs below, and right under them Call us plus the selected division's button. Tabs and buttons
 * read as one joined bar on the first screen; the buttons stay fixed to the bottom of the screen
 * for the whole homepage. The photo strip can be swiped between divisions.
 * Built from the rendered division banners, so CMS banner text and images carry over.
 * The approved intro is untouched: chapter and selectors follow its reveal phases in CSS.
 */
'use strict';
window.TechouseMobileHome = (() => {
  const COMPACT =
    '(width < 600px), (width < 800px) and (hover: hover), (height < 600px) and (hover: none), (max-width: 1100px) and (height < 600px) and (orientation: landscape) and (hover: hover)';
  const SHORT = {
    solar: 'Solar',
    construction: 'Build',
    prefabrication: 'Prefab',
    development: 'Real estate',
    elevators: 'Elevators',
  };
  // Icon, photo focus and one-line description used only by the phone layouts.
  const PHONE = {
    solar: { icon: 'solar_power', focus: '50% 50%', about: 'Lower your electricity bills.' },
    construction: { icon: 'construction', focus: '60% 90%' },
    prefabrication: { icon: 'home_work', focus: '50% 80%' },
    development: { icon: 'real_estate_agent', focus: '50% 50%' },
    elevators: { icon: 'elevator', focus: '40% 50%' },
  };
  const phoneIcon = (id) => window.TechouseIcons.icon(PHONE[id]?.icon || 'arrow_forward');
  // The focus belongs to the standard photo; a photo uploaded by staff is centred.
  const focus = (id) =>
    window.TechouseDivisionImage?.(id).saved ? '' : ` style="object-position:${PHONE[id]?.focus || '50% 50%'}"`;
  let teardown = () => {};
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (text) =>
    String(text).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );

  function read(host) {
    return [...host.querySelectorAll('.division-banner')].map((panel) => {
      const id = panel.dataset.banner;
      const img = panel.querySelector(
        '.banner-background img.banner-color-layer, .banner-background img',
      );
      return {
        id,
        title: panel.querySelector('.banner-title-row h2')?.innerHTML || '',
        label: panel.querySelector('.banner-division-label span')?.textContent || '',
        icon: panel.querySelector('.banner-division-label svg')?.outerHTML || '',
        cta: panel.querySelector('.banner-cta')?.childNodes[0]?.textContent.trim() || '',
        href: panel.querySelector('.banner-cta')?.getAttribute('href') || `/divisions/${id}`,
        image: img ? img.currentSrc || img.src : '',
        closed: Boolean(window.TechouseContent?.isClosed?.(id)),
      };
    });
  }

  function markup(items) {
    return `<div class="mh" data-mobile-home>
      <div class="mh-stage"><div class="mh-photos" aria-hidden="true">${items.map((d, i) => `<div class="mh-photo">${d.image ? `<img src="${esc(d.image)}" alt=""${focus(d.id)} draggable="false" ${i ? '' : 'fetchpriority="high"'} decoding="async">` : ''}</div>`).join('')}</div><div class="mh-shade" aria-hidden="true"></div></div>
      <div class="mh-chapters" aria-live="polite">${items
        .map(
          (d, i) =>
            `<div class="mh-chapter ${i ? 'is-after' : 'is-on'}" ${i ? 'aria-hidden="true" inert' : ''}><h2 class="mh-title">${d.title}</h2><p class="mh-label">${phoneIcon(d.id)}<span>${esc(d.label)}</span></p></div>`,
        )
        .join('')}</div>
      <nav class="mh-pick" aria-label="Choose a division">${items
        .map(
          (d, i) =>
            `<button type="button" data-index="${i}" aria-pressed="${!i}" aria-label="${esc(d.label)}">${phoneIcon(d.id)}<span class="mh-pick-name">${esc(SHORT[d.id] || d.label)}</span></button>`,
        )
        .join('')}</nav>
    </div>`;
  }

  // Call us and the selected division's button stay at the bottom of the screen on the whole
  // phone homepage: one clear next step, which follows the division being shown.
  function barMarkup() {
    return `<div class="mh-bar" data-mobile-home-bar><a class="mh-bar-call" href="${window.TechouseContent.contact().tel}" aria-label="Call us">${window.TechouseIcons.icon('call')}<span>Call us</span></a><a class="mh-bar-quote mh-cta"><span></span>${window.TechouseIcons.icon('arrow_forward')}</a></div>`;
  }

  /**
   * One division as a photo with its name, for the homepage menu and the menu sheet
   * (mobile-bar.js). A closed division comes without a link and says "Coming soon".
   */
  function tile({ id, label, closed, current }) {
    const photo = window.TechouseDivisionImage?.(id) || {};
    const src = photo.saved ? photo.src : `assets/phone-menu/${id}.webp`;
    const note = closed ? 'Coming soon' : current ? 'You are here' : PHONE[id]?.about || '';
    // Soft hyphens let the two long single words break in the narrowest boxes.
    const name = esc(label).replace('Prefabrication', 'Prefab&shy;rication').replace('Construction', 'Construc&shy;tion');
    const body = `<img src="${esc(src)}" alt=""${focus(id)} decoding="async"><span class="pm-tile-copy">${phoneIcon(id)}<span><strong>${name}</strong>${note ? `<small>${note}</small>` : ''}</span><i class="pm-tile-next">${window.TechouseIcons.icon('arrow_forward')}</i></span>`;
    return closed
      ? `<div class="pm-tile is-closed" data-division="${esc(id)}">${body}</div>`
      : `<a class="pm-tile" data-division="${esc(id)}" href="/divisions/${esc(id)}"${current ? ' aria-current="page"' : ''}>${body}</a>`;
  }
  // Divisions still to come go last.
  const tiles = (items) =>
    [...items.filter((d) => !d.closed), ...items.filter((d) => d.closed)].map(tile).join('');

  function menuMarkup(items) {
    const { icon } = window.TechouseIcons;
    const contact = window.TechouseContent.contact();
    const next = icon('arrow_forward');
    return `<div class="mh-menu" id="mh-menu" aria-hidden="true" inert><nav class="mh-menu-list" aria-label="Main navigation"><div class="pm-tiles">${tiles(items)}</div><div class="mh-menu-pages"><a href="/about">About Techouse ${next}</a><a href="/updates">News ${next}</a><a href="/partnership">Be a partner, earn ${window.TechouseContent.commissionText()} ${next}</a></div></nav><div class="pm-foot"><a class="pm-foot-main" href="/inquiry">Start a project</a><a class="pm-foot-call" href="${contact.tel}" aria-label="Call Techouse at ${esc(contact.phone)}">${icon('call')}<span>Call</span></a></div></div>`;
  }

  function mount(host, restoreIndex) {
    teardown();
    if (!host) return;
    const media = matchMedia(COMPACT);
    const compact = media.matches;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const focusIndex = (target) => {
      // Focus can also land on the document itself, which has no closest().
      const element = target instanceof Element ? target : null;
      const panel = element?.closest('.division-banner, .tp-panel');
      const pick = element?.closest('.mh-pick button');
      if (pick) return Number(pick.dataset.index);
      if (panel?.matches('.tp-panel')) return Number(panel.dataset.index);
      if (panel && !element.closest('.banner-scroll-cue'))
        return [...host.querySelectorAll('.division-banner')].indexOf(panel);
      return -1;
    };
    let focused = focusIndex(document.activeElement);
    document.addEventListener(
      'focusin',
      (event) => {
        focused = focusIndex(event.target);
      },
      options,
    );
    document.addEventListener(
      'focusout',
      () => {
        // CSS can hide the focused control before the media query change is delivered.
        if (media.matches === compact) focused = -1;
      },
      options,
    );
    if (restoreIndex >= 0) {
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (
          controller.signal.aborted ||
          (active !== document.body && focusIndex(active) !== restoreIndex)
        )
          return;
        const selectors = compact
          ? '.mh-pick button'
          : host.classList.contains('tp-active')
            ? '.tp-hit'
            : '.banner-trigger';
        host.querySelectorAll(selectors)[restoreIndex]?.focus({ preventScroll: true });
      });
    }
    media.addEventListener('change', () => mount(host, focused), options);
    teardown = () => controller.abort();
    if (!compact) return;
    const items = read(host);
    if (items.length < 2) return;
    host.insertAdjacentHTML('beforeend', markup(items));
    const hero = host.querySelector('[data-mobile-home]');
    const stage = hero.querySelector('.mh-stage');
    const track = hero.querySelector('.mh-photos');
    const chapters = [...hero.querySelectorAll('.mh-chapter')];
    const picks = [...hero.querySelectorAll('.mh-pick button')];
    const last = items.length - 1;
    let on = 0;
    document.body.insertAdjacentHTML('beforeend', barMarkup());
    const bar = document.querySelector('[data-mobile-home-bar]');
    const action = bar.querySelector('.mh-cta');
    document.documentElement.classList.add('mh-has-bar');

    const place = (offset = 0, instant = false) => {
      track.classList.toggle('is-dragging', instant);
      track.style.transform = `translate3d(calc(${-on * 100}% + ${offset}px), 0, 0)`;
    };
    const show = (i) => {
      i = Math.max(0, Math.min(last, i));
      const changed = i !== on;
      on = i;
      place();
      chapters.forEach((c, k) => {
        c.style.transform = '';
        c.style.opacity = '';
        if (!changed) return;
        c.className = `mh-chapter ${k === i ? 'is-on' : k < i ? 'is-before' : 'is-after'}`;
        c.toggleAttribute('inert', k !== i);
        c.setAttribute('aria-hidden', String(k !== i));
      });
      picks.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      // A closed division has no page to open yet: its button turns into a plain "Coming soon".
      const { closed, href, cta } = items[i];
      if (closed) action.removeAttribute('href');
      else action.setAttribute('href', href);
      action.classList.toggle('is-closed', closed);
      action.querySelector('span').textContent = closed ? 'Coming soon' : cta;
    };
    hero.querySelector('.mh-pick').addEventListener(
      'click',
      (event) => {
        const button = event.target.closest('button');
        if (button) show(Number(button.dataset.index));
      },
      options,
    );

    // Swipe: the photo strip follows the finger and settles on release; the chapter drifts
    // with it and fades. Vertical drags still scroll the page (touch-action: pan-y).
    let start = null;
    let moved = false;
    const width = () => stage.clientWidth || innerWidth;
    stage.parentElement.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button > 0 || event.target.closest('.mh-pick')) return;
        start = { x: event.clientX, y: event.clientY, t: performance.now(), id: event.pointerId };
        moved = false;
      },
      options,
    );
    addEventListener(
      'pointermove',
      (event) => {
        if (!start || event.pointerId !== start.id) return;
        let dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (!moved) {
          if (Math.abs(dx) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) {
            start = null;
            return;
          }
          moved = true;
        }
        if ((on === 0 && dx > 0) || (on === last && dx < 0)) dx *= 0.35;
        place(dx, true);
        const share = Math.min(1, Math.abs(dx) / width());
        const chapter = chapters[on];
        chapter.style.transition = 'none';
        chapter.style.transform = `translateX(${dx * 0.35}px)`;
        chapter.style.opacity = String(1 - share * 1.4);
      },
      options,
    );
    const release = (event) => {
      if (!start || (event && event.pointerId !== start.id)) return;
      const dx = event ? event.clientX - start.x : 0;
      const speed = dx / Math.max(1, performance.now() - start.t);
      start = null;
      const chapter = chapters[on];
      chapter.style.transition = '';
      if (!moved) return;
      const step = width() * 0.2;
      show(dx < -step || speed < -0.5 ? on + 1 : dx > step || speed > 0.5 ? on - 1 : on);
    };
    addEventListener('pointerup', release, options);
    addEventListener('pointercancel', release, options);
    // A drag must not also follow the chapter's link.
    hero.addEventListener(
      'click',
      (event) => {
        if (moved && event.target.closest('.mh-chapter')) {
          event.preventDefault();
          event.stopPropagation();
          moved = false;
        }
      },
      { capture: true, signal: controller.signal },
    );
    hero.addEventListener('dragstart', (event) => event.preventDefault(), options);
    hero.addEventListener(
      'keydown',
      (event) => {
        if (!event.target.closest('.mh-pick')) return;
        const next =
          event.key === 'ArrowRight' ? on + 1 : event.key === 'ArrowLeft' ? on - 1 : null;
        if (next === null) return;
        event.preventDefault();
        show(next);
        picks[on].focus();
      },
      options,
    );
    addEventListener('resize', () => place(), options);
    show(restoreIndex >= 0 ? restoreIndex : 0);

    // Menu: the bars turn into a close mark and a panel drops in.
    const actions = document.querySelector('#header .banner-nav-right');
    let menuButton = null;
    let menu = null;
    if (actions) {
      menuButton = document.createElement('button');
      menuButton.type = 'button';
      menuButton.className = 'mh-menu-button';
      menuButton.setAttribute('aria-label', 'Open menu');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-controls', 'mh-menu');
      menuButton.innerHTML =
        '<span class="mh-bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="menu-word" aria-hidden="true"></span>';
      actions.append(menuButton);
      document.body.insertAdjacentHTML('beforeend', menuMarkup(items));
      menu = document.querySelector('#mh-menu');
      const setMenu = (open) => {
        if (open && scrollY > 0) {
          // Opening further down the page: return to the top first, then open and lock
          scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
          let done = false;
          const go = () => {
            if (done) return;
            done = true;
            removeEventListener('scrollend', go);
            scrollTo({ top: 0, behavior: 'instant' });
            setMenu(true);
          };
          addEventListener('scrollend', go, options);
          setTimeout(go, 700);
          return;
        }
        document.documentElement.classList.toggle('mh-menu-open', open);
        menu.toggleAttribute('inert', !open);
        menu.setAttribute('aria-hidden', String(!open));
        menuButton.setAttribute('aria-expanded', String(open));
        menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        if (open) menu.querySelector('a')?.focus({ preventScroll: true });
      };
      menuButton.addEventListener(
        'click',
        () => setMenu(!document.documentElement.classList.contains('mh-menu-open')),
        options,
      );
      menu.addEventListener(
        'click',
        (event) => {
          if (event.target.closest('a')) setMenu(false);
        },
        options,
      );
      addEventListener(
        'keydown',
        (event) => {
          if (
            event.key === 'Escape' &&
            document.documentElement.classList.contains('mh-menu-open')
          ) {
            setMenu(false);
            menuButton.focus();
          }
        },
        options,
      );
    }

    teardown = () => {
      controller.abort();
      document.documentElement.classList.remove('mh-menu-open', 'mh-has-bar');
      hero.remove();
      bar?.remove();
      menuButton?.remove();
      menu?.remove();
      teardown = () => {};
    };
  }

  // read() is shared with tablet-home.js, which builds the tablet panels from the same banners.
  return { mount, read, tiles, destroy: () => teardown() };
})();
