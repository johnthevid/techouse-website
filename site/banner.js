/**
 * Landing-page copy and five-banner interactions.
 * copy = division headings/hooks; html() = landing/About markup; mount() = hover, return animation, and scroll behavior.
 */
'use strict';
window.TechouseBanner = (() => {
  let teardown = () => {};
  // EDITABLE COPY: display labels may change; object keys must match app.js division ids.
  const copy = {
    solar: { title: 'Power your<br> tomorrow.', cta: 'Let’s start saving' },
    construction: { title: 'Build your<br> next chapter.', cta: 'Let’s start building' },
    prefabrication: { title: 'Rethink<br> your space.', cta: 'Let’s start creating' },
    development: {
      title: 'Shape your<br> next address.',
      cta: 'Let’s start shaping possibilities',
    },
    elevators: { title: 'Rise to new<br> possibilities.', cta: 'Let’s start elevating' },
  };
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  // News ticker: the latest published updates scroll between the logo and the header actions.
  // It sits inside the action group so it appears with them after the approved intro.
  function ticker(news = []) {
    const items = news.slice(0, 6);
    if (!items.length) return '';
    const date = (value) => {
      const d = new Date(value);
      return Number.isFinite(+d)
        ? d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })
        : '';
    };
    // The track holds two identical halves and slides by one half, so it loops without a jump.
    // Each half repeats the headlines until it is wider than the header (one or two posts would
    // otherwise leave a blank stretch); only the first copy of each headline is read or tabbed to.
    const repeat = Math.ceil(6 / items.length);
    const entries = Array.from({ length: repeat }, (_, round) =>
      items.map((p) => ({ p, copy: round > 0 })),
    ).flat();
    const list = (hidden) =>
      `<ul class="news-ticker-list"${hidden ? ' aria-hidden="true"' : ''}>${entries
        .map(
          ({ p, copy }) =>
            `<li${copy && !hidden ? ' aria-hidden="true"' : ''}><a href="/updates/${encodeURIComponent(p.id)}"${hidden || copy ? ' tabindex="-1"' : ''}><span class="news-ticker-date">${esc(date(p.createdAt || p.updatedAt))}</span>${esc(p.title)}</a></li>`,
        )
        .join('')}</ul>`;
    return `<div class="news-ticker" role="region" aria-label="Latest news" style="--news-duration:${entries.length * 9}s"><div class="news-ticker-track">${list(false)}${list(true)}</div></div>`;
  }
  function header(brand, arrow, news = []) {
    const feed = ticker(news);
    return `<div class="banner-nav${feed ? ' has-news' : ''}"><a href="#company" class="banner-company-link" aria-label="About Techouse">${brand}</a><div class="banner-nav-right">${feed}<a class="header-call" href="${window.TechouseContent.contact().tel}" aria-label="Call Techouse at ${esc(window.TechouseContent.contact().phone)}">${window.TechouseIcons.icon('call')}<span>Call us</span></a><a class="partner-header-cta" href="/partnership">${window.TechouseIcons.icon('handshake')}<span>Refer &amp; Earn</span></a><a class="banner-global-quote" href="/inquiry">Request a quote ${arrow}</a></div></div>`;
  }
  // Phones: photo rows to the next pages, in place of the About button (hidden on larger screens).
  function companyLinks() {
    const rows = [
      ['/about', 'about', 'From elevators to rooftops', 'How five divisions became one team.'],
      ['/partnership', 'refer', `Refer and earn ${window.TechouseContent.commissionText()}`, 'Know someone going solar?'],
      ['/updates', 'development', 'News and updates', 'Projects and ideas.'],
    ];
    return `<nav class="company-links" aria-label="More from Techouse">${rows
      .map(
        ([href, image, title, text]) =>
          `<a href="${href}"><img src="assets/phone-menu/${image}.webp" alt="" loading="lazy"><span><strong>${title}</strong><small>${text}</small></span>${window.TechouseIcons.icon('arrow_forward')}</a>`,
      )
      .join('')}</nav>`;
  }
  // LANDING MARKUP: intro, banners, About section, and right-edge About cue.
  function html(divisions, art, arrow) {
    return `<section class="division-landing" aria-labelledby="landing-title"><div class="landing-intro"><h1 id="landing-title">What are you <br> building next?</h1><span class="landing-kicker" hidden>We bring the newest technology to the Philippines.</span></div><div class="division-banners" aria-label="Explore Techouse business divisions">${divisions
      .map((d) => {
        const c = copy[d.id];
        const divisionIcon = window.TechouseIcons.icon(
          {
            solar: 'solar_power',
            construction: 'construction',
            prefabrication: 'shapes',
            development: 'real_estate_agent',
            elevators: 'elevator',
          }[d.id],
        );
        return `<section class="division-banner banner-${d.id}" data-banner="${d.id}" aria-labelledby="banner-title-${d.id}"><div class="banner-background" aria-hidden="true">${(window.TechouseDivisionImage?.(d.id).src || (d.image ? 'assets/' + d.image : '')) ? `<img src="${window.TechouseDivisionImage?.(d.id).src || 'assets/' + d.image}" alt="" ${d.id === 'solar' ? 'fetchpriority="high"' : ''}>` : `<div class="elevator-backdrop">${art}</div>`}</div><div class="banner-shade"></div><button class="banner-trigger" aria-label="Explore ${d.short}"></button><div class="banner-content"><div class="banner-copy-block"><div class="banner-title-row"><h2 id="banner-title-${d.id}">${c.title}</h2><span class="banner-plus" aria-hidden="true">+</span></div><p class="banner-division-label">${divisionIcon}<span>${d.short}</span></p><a class="banner-cta" href="/divisions/${d.id}">${c.cta} ${arrow}</a></div>${d.id === 'solar' ? `<a class="banner-scroll-cue" href="#company" aria-label="Scroll down to learn about Techouse"><span class="banner-scroll-icon" aria-hidden="true">${window.TechouseIcons.icon('arrow_downward')}</span><span class="banner-scroll-label" aria-hidden="true">About Techouse</span></a>` : ''}</div><span class="banner-load-status" aria-hidden="true">Techouse · Loading image</span></section>`;
      })
      .join(
        '',
      )}</div></section><section class="landing-company" id="company" aria-labelledby="company-title"><div class="company-intro"><h2 id="company-title">New ways to build.<br> More ways forward.</h2><div class="company-story"><p>Every project starts with a possibility. A roof that could generate energy. A space ready for a new purpose. A building ready for its next chapter.</p><p class="company-story-close">Techouse brings the newest technology to the Philippines.</p><a class="button" href="/about">More about Techouse ↗</a></div></div>${companyLinks()}</section>`;
  }
  function mount(returningHome = false) {
    teardown();
    const host = document.querySelector('.division-landing');
    if (!host) return;
    const panels = [...host.querySelectorAll('.division-banner')];
    // Identical geometry: grayscale base below, color photo fading above.
    panels.forEach((panel) => {
      const background = panel.querySelector('.banner-background');
      const color = background?.querySelector('img');
      if (!color || background.querySelector('.banner-grayscale-base')) return;
      const base = color.cloneNode();
      base.classList.add('banner-grayscale-base');
      base.alt = '';
      base.setAttribute('aria-hidden', 'true');
      color.classList.add('banner-color-layer');
      background.prepend(base);
    });
    const media = matchMedia(
      '(width < 800px), (hover: none), (max-width: 1100px) and (height < 600px) and (orientation: landscape)',
    );
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let scrollFrame = 0;
    const stopScroll = () => cancelAnimationFrame(scrollFrame);
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      window.addEventListener(type, stopScroll, { ...options, passive: true });
    function scrollToCompany() {
      stopScroll();
      const target = document.querySelector('#company');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        target.scrollIntoView({ behavior: 'instant' });
        return;
      }
      const start = scrollY;
      const end = Math.min(
        start + target.getBoundingClientRect().top,
        document.documentElement.scrollHeight - innerHeight,
      );
      const began = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - began) / 850);
        const eased = 1 - Math.pow(1 - progress, 4);
        scrollTo({ top: start + (end - start) * eased, behavior: 'instant' });
        if (progress < 1) scrollFrame = requestAnimationFrame(tick);
      };
      scrollFrame = requestAnimationFrame(tick);
    }
    document.querySelectorAll('.banner-company-link,.banner-scroll-cue').forEach((link) =>
      link.addEventListener(
        'click',
        (event) => {
          event.preventDefault();
          scrollToCompany();
          document.querySelector('#company-title').setAttribute('tabindex', '-1');
          document.querySelector('#company-title').focus({ preventScroll: true });
        },
        options,
      ),
    );
    let awaitingFreshMovement = false;
    let lastPointer = null;
    let activationPointer = null;
    const resetPointer = () => {
      lastPointer = null;
      activationPointer = null;
      awaitingFreshMovement = true;
    };
    window.addEventListener('blur', resetPointer, options);
    document.addEventListener('visibilitychange', resetPointer, options);
    host.addEventListener('pointerenter', resetPointer, options);
    host.addEventListener(
      'intro-ready',
      () => {
        resetPointer();
      },
      options,
    );
    function state(panel, open) {
      if (panel.classList.contains('is-open') === open) return;
      panel.classList.toggle('is-open', open);
    }
    // Intro playback blocks expansion; intro-ready requires fresh pointer movement afterward.
    function desktopOpen(panel) {
      if (
        host.classList.contains('banner-departing') ||
        host.classList.contains('intro-playing') ||
        host.classList.contains('banners-arriving')
      )
        return;
      panels.forEach((p) => state(p, p === panel));
      host.classList.toggle('has-expanded', !!panel);
    }

    const compactScene = document.createElement('div');
    compactScene.className = 'compact-banner-scene';
    compactScene.setAttribute('aria-hidden', 'true');
    const sceneImages = panels.map((panel) => {
      const source = panel.querySelector('.banner-color-layer');
      if (!source) return null;
      const image = source.cloneNode();
      image.className = 'compact-scene-image';
      image.alt = '';
      compactScene.append(image);
      return image;
    });
    host.prepend(compactScene);
    let compactFrame = 0;
    let compactIndex = 0;
    let compactScroll = scrollY;
    let compactSettlesAt = 0;
    function compactOpen(index) {
      compactIndex = index;
      sceneImages.forEach((image, i) => image?.classList.toggle('is-active', i === index));
      panels.forEach((panel, i) => {
        state(panel, i === index);
        panel.querySelector('.banner-trigger').setAttribute('aria-expanded', String(i === index));
      });
      compactSettlesAt = performance.now() + 620;
    }
    function followCompactScroll() {
      if (!media.matches || compactFrame) return;
      compactFrame = requestAnimationFrame(() => {
        compactFrame = 0;
        if (scrollY <= 12) {
          compactScroll = scrollY;
          if (compactIndex !== 0) compactOpen(0);
          return;
        }
        const delta = scrollY - compactScroll;
        compactScroll = scrollY;
        if (Math.abs(delta) < 2 || performance.now() < compactSettlesAt) return;
        const focusLine = innerHeight * 0.5;
        const bounds = host.getBoundingClientRect();
        if (bounds.bottom < focusLine || bounds.top > focusLine) return;
        let nearest = compactIndex;
        let distance = Infinity;
        panels.forEach((panel, index) => {
          const r = panel.getBoundingClientRect();
          const gap = Math.abs((r.top + r.bottom) / 2 - focusLine);
          if (gap < distance) {
            distance = gap;
            nearest = index;
          }
        });
        // Advance only in the user's scroll direction and one story at a time.
        // Reflow from expanding a row must not pull selection back the other way.
        if (delta > 0 && nearest > compactIndex) compactOpen(compactIndex + 1);
        if (delta < 0 && nearest < compactIndex) compactOpen(compactIndex - 1);
      });
    }
    window.addEventListener('scroll', followCompactScroll, { ...options, passive: true });
    function setup() {
      panels.forEach((p) => {
        state(p, false);
        delete p.dataset.manual;
      });
      host.classList.remove('has-expanded');
      compactScroll = scrollY;
      if (media.matches) compactOpen(0);
      else
        panels.forEach((panel) =>
          panel.querySelector('.banner-trigger').removeAttribute('aria-expanded'),
        );
      const cue = host.querySelector('.banner-scroll-cue');
      if (cue) {
        if (media.matches) host.append(cue);
        else panels[0].querySelector('.banner-content').append(cue);
      }
    }
    panels.forEach((panel) => {
      // Panel edges move during expansion. Activate from real pointer movement below,
      // not pointerenter events synthesized when a panel slides underneath the cursor.
      panel.addEventListener(
        'focusin',
        () => {
          if (media.matches) {
            if (panel.querySelector('.banner-cta:focus') && !panel.classList.contains('is-open'))
              compactOpen(panels.indexOf(panel));
          } else desktopOpen(panel.querySelector('.banner-scroll-cue:focus') ? null : panel);
        },
        options,
      );
      panel.querySelectorAll('.banner-trigger, .banner-cta').forEach((action) =>
        action.addEventListener(
          'click',
          (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (
              media.matches &&
              action.classList.contains('banner-trigger') &&
              !panel.classList.contains('is-open')
            ) {
              compactOpen(panels.indexOf(panel));
              return;
            }
            window.TechouseDivisions.enter(panel);
          },
          options,
        ),
      );
    });
    host.addEventListener(
      'pointermove',
      (event) => {
        if (
          media.matches ||
          event.pointerType === 'touch' ||
          host.classList.contains('intro-playing') ||
          host.classList.contains('banners-arriving')
        )
          return;
        // Compare viewport coordinates: movementX can jump on window re-entry.
        // Moving flex-panel boundaries must not select a different image by themselves.
        const point = { x: event.clientX, y: event.clientY };
        if (!lastPointer) {
          lastPointer = point;
          return;
        }
        const distance = Math.hypot(point.x - lastPointer.x, point.y - lastPointer.y);
        if (distance < 3) return;
        if (awaitingFreshMovement && distance < 8) return;
        lastPointer = point;
        awaitingFreshMovement = false;
        const bottom = host.getBoundingClientRect().bottom;
        if (point.y >= bottom - 112 || event.target.closest('.banner-scroll-cue')) {
          desktopOpen(null);
          return;
        }
        const panel = event.target.closest('.division-banner');
        if (!panel || panel.classList.contains('is-open')) return;
        if (
          activationPointer &&
          Math.hypot(point.x - activationPointer.x, point.y - activationPointer.y) < 16
        )
          return;
        const bounds = panel.getBoundingClientRect();
        if (point.x < bounds.left + 8 || point.x > bounds.right - 8) return;
        activationPointer = point;
        desktopOpen(panel);
      },
      options,
    );
    host.querySelector('.division-banners').addEventListener(
      'pointerleave',
      () => {
        resetPointer();
        if (!media.matches && !panels.some((p) => p.contains(document.activeElement)))
          desktopOpen(null);
      },
      options,
    );
    host.addEventListener(
      'focusout',
      (event) => {
        if (
          !media.matches &&
          event.relatedTarget &&
          !host.contains(event.relatedTarget) &&
          !host.querySelector('.division-banners:hover')
        )
          desktopOpen(null);
      },
      options,
    );
    host.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          if (media.matches) {
            // Keyboard has no pointer position here; only the scroll cue closes everything.
            if (event.target.closest('.banner-scroll-cue')) {
              desktopOpen(null);
              return;
            }
            const panel = event.target.closest('.division-banner');
            if (panel) {
              panel.dataset.manual = 'true';
              state(panel, false);
              panel.querySelector('.banner-trigger').focus();
            }
          } else desktopOpen(null);
        }
      },
      options,
    );
    media.addEventListener('change', setup);
    setup();
    // Quiet desktop showcase; never run offscreen, over a dialog or for reduced motion.
    let idleTimer,
      showcaseTimer,
      showcaseIndex = 0,
      previousPanel = null;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const eligible = () =>
      !media.matches &&
      !motion.matches &&
      !document.hidden &&
      document.hasFocus() &&
      scrollY < host.offsetHeight * 0.25 &&
      !document.querySelector('dialog[open]') &&
      !host.classList.contains('intro-playing') &&
      !host.classList.contains('banners-arriving');
    function stopShowcase() {
      clearTimeout(idleTimer);
      clearTimeout(showcaseTimer);
      if (host.hasAttribute('data-idle-show')) {
        host.removeAttribute('data-idle-show');
        desktopOpen(previousPanel);
        resetPointer();
      }
    }
    function armShowcase() {
      stopShowcase();
      if (eligible())
        idleTimer = setTimeout(() => {
          if (!eligible()) return;
          previousPanel = panels.find((panel) => panel.classList.contains('is-open')) || null;
          host.setAttribute('data-idle-show', '');
          showcaseIndex = 0;
          const advance = () => {
            if (!eligible()) {
              stopShowcase();
              return;
            }
            desktopOpen(panels[showcaseIndex++ % panels.length]);
            showcaseTimer = setTimeout(advance, 3800);
          };
          advance();
        }, 30000);
    }
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'])
      window.addEventListener(type, armShowcase, { ...options, passive: true, capture: true });
    window.addEventListener('blur', stopShowcase, options);
    window.addEventListener('focus', armShowcase, options);
    document.addEventListener('visibilitychange', armShowcase, options);
    host.addEventListener('intro-ready', armShowcase, options);
    motion.addEventListener('change', armShowcase, options);
    armShowcase();
    // RETURN TRANSITION: the logo and banners re-enter when navigating home from another route.
    const arrivalAnimations = [];
    if (returningHome && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      host.classList.add('banners-arriving');
      panels.forEach((panel, i) =>
        arrivalAnimations.push(
          panel.animate([{ transform: 'translateY(-110vh)' }, { transform: 'translateY(0)' }], {
            duration: 950,
            delay: i * 70,
            easing: 'cubic-bezier(.22,.75,.2,1)',
            fill: 'backwards',
          }),
        ),
      );
      const logo = document.querySelector('.banner-nav .brand-logo');
      if (logo)
        arrivalAnimations.push(
          logo.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 750,
            delay: 350,
            easing: 'ease-out',
            fill: 'backwards',
          }),
        );
      const intro = host.querySelector('.landing-intro');
      arrivalAnimations.push(
        intro.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 550,
          delay: 650,
          fill: 'backwards',
        }),
      );
      Promise.all(arrivalAnimations.map((a) => a.finished))
        .then(() => {
          host.classList.remove('banners-arriving');
          window.TechouseDivisions.clearPreviousPage();
        })
        .catch(() => {
          if (host.isConnected) window.TechouseDivisions.clearPreviousPage();
        });
    }
    // Phones get their own hero (mobile-home.js), built from these banners.
    window.TechouseMobileHome?.mount(host);
    // Touch tablets get the five panels opened by tapping (tablet-home.js).
    window.TechouseTabletHome?.mount(host);
    teardown = () => {
      stopShowcase();
      cancelAnimationFrame(compactFrame);
      compactScene.remove();
      stopScroll();
      arrivalAnimations.forEach((a) => a.cancel());
      controller.abort();
      media.removeEventListener('change', setup);
      window.TechouseMobileHome?.destroy();
      window.TechouseTabletHome?.destroy();
    };
  }
  return { html, header, mount, destroy: () => teardown() };
})();
