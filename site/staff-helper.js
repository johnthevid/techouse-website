/** TIP staff guide. Runs in the browser; sends no data and never saves on the user’s behalf. */
window.TechouseStaffHelper = (() => {
  const desktop = matchMedia('(min-width: 901px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (name) => window.TechouseIcons.icon(name);
  // Each guide: the page it runs on, words people use for it (synonyms included), the kind of task
  // (add, edit or delete) and the steps. A step is [title, instruction, element to highlight].
  const guides = {
    projects: {
      name: 'Add a project',
      route: '/office/projects',
      action: 'add',
      words: 'project story portfolio case reference job work showcase',
      steps: [
        ['Start a separate project', 'Click Add project to give your new project a place of its own.', '[data-new-project]', 'Add project button'],
        ['Add project facts and photos', 'Go through Photos, Basics and Extras. If you’re using a reference project, keep it labelled as an example.', '#project-editor'],
        ['Review and save', 'Still working on it? Choose Save draft. When it’s ready for visitors, choose Publish.', '[data-publish-project]'],
      ],
    },
    'project-edit': {
      name: 'Edit or remove a project',
      route: '/office/projects',
      action: 'edit delete',
      words: 'project story portfolio case reference job work showcase unpublish draft',
      steps: [
        ['Find the project', 'Search the list, or filter it by division or status.', '.managed-project-list, #project-library-search'],
        ['Edit it', 'Click the project to open it, change what you need, then publish.', '[data-edit-project]', 'project'],
        ['Or remove it', 'Choose Remove project, then confirm. This can’t be undone. To hide it for now, choose Take off the website instead.', '[data-delete-project]'],
      ],
    },
    'products-add': {
      name: 'Add a solar product',
      route: '/office/products',
      action: 'add',
      words: 'product solar panel module inverter battery storage equipment catalogue catalog skyworth item datasheet',
      steps: [
        ['Start a product', 'Choose Add a product.', '[data-new-product]', 'Add button'],
        ['Fill in the details', 'Pick the category, then add the name, specifications, an image and the datasheet if you have one.', '[data-product-form]'],
        ['Save it', 'Save a draft while it’s being checked, or publish it to show it on the solar equipment pages. See the page shows it in place first.', '[data-publish-product]'],
      ],
    },
    'products-edit': {
      name: 'Edit a solar product',
      route: '/office/products',
      action: 'edit',
      words: 'product solar panel module inverter battery storage equipment catalogue catalog skyworth item datasheet price spec specification order reorder image',
      steps: [
        ['Choose the product', 'Click it in the list. Search or filter to narrow it down. Change order sets the order on the website.', '.oc-groups'],
        ['Change the details', 'Edit the name, specifications, image or datasheet in the form.', '[data-product-form]'],
        ['Save it', 'Publish to update the solar equipment pages. See the page shows the change in place first.', '[data-publish-product]'],
      ],
    },
    'products-delete': {
      name: 'Delete a solar product',
      route: '/office/products',
      action: 'delete',
      words: 'product solar panel module inverter battery storage equipment catalogue catalog skyworth item',
      steps: [
        ['Choose the product', 'Click the product you want to remove.', '[data-pick-product]', 'product'],
        ['Remove it', 'Choose Remove product, then confirm. To hide it for now instead, choose Take off the website.', '[data-delete-product]'],
      ],
    },
    inquiries: {
      name: 'Review inquiries',
      route: '/office/inquiries',
      action: 'edit',
      words: 'inquiry customer lead request message quote status note follow spreadsheet export download csv',
      steps: [
        ['Find the request', 'Try searching by name, email or location. You can also narrow the list with the filters.', '[data-inquiry-search]'],
        ['Open the inquiry', 'Open the request to see what the customer needs. You can change its status or leave a note for the team.', '[data-inquiry-list]'],
      ],
    },
    'inquiry-delete': {
      name: 'Delete an inquiry',
      route: '/office/inquiries',
      action: 'delete',
      words: 'inquiry customer lead request message spam',
      steps: [
        ['Open the inquiry', 'Find the request in the list and open it.', '[data-inquiry-list]'],
        ['Delete it', 'Choose Delete inquiry at the bottom, then Delete for good. This can’t be undone; for spam, setting the status to Spam keeps a record instead.', '[data-delete-stored-inquiry]'],
      ],
    },
    calendar: {
      name: 'Manage visit requests',
      route: '/office/calendar',
      action: 'edit',
      words: 'visit calendar slot booking appointment schedule site survey inspection',
      steps: [
        ['Choose a date', 'Pick a day in Month or Week view to see its visits.', '.oh-grid'],
        ['Review the visit', 'If the team can make it, confirm the visit and let the customer know. If plans change, free up the time so someone else can book it.', '[data-calendar-agenda]'],
      ],
    },
    posts: {
      name: 'Publish an update',
      route: '/office/posts',
      action: 'add edit',
      words: 'post update news article blog announcement publish',
      steps: [
        ['Write an update', 'Choose Write an update. To change an existing one, click its row instead.', 'a[href="#/office/new"]', 'Write an update button'],
        ['Write and publish', 'Go through the photo, headline and text, then publish or save it as a draft.', '#post-form'],
      ],
    },
    'posts-delete': {
      name: 'Delete an update',
      route: '/office/posts',
      action: 'delete',
      words: 'post update news article blog announcement',
      steps: [
        ['Find the update', 'Search or filter the list, then click the update to open it.', '#post-rows'],
        ['Remove it', 'Choose Remove update, then confirm. A published update also disappears from the website.', '[data-delete-post]'],
      ],
    },
    contact: {
      name: 'Edit public contact details',
      route: '/office/contact',
      action: 'edit',
      words: 'contact phone number viber address office email social facebook linkedin tiktok map',
      steps: [
        ['Unlock the details', 'Choose Edit and enter your sign-in password. The details stay unlocked for 10 minutes.', '[data-settings-unlock]', 'Edit button'],
        ['Update the public details', 'Edit the public email, phone and Viber number, office address or social links. The footer, call buttons and office map use these details.', '#office-contact-form'],
        ['Save and check the site', 'When the details are approved, save them; they lock again. Then choose View website to check the footer and contact links.', '[data-sensitive-save]'],
      ],
    },
    text: {
      name: 'Change website text',
      route: '/office/customizer/homepage',
      action: 'edit',
      words: 'text wording words copy headline title paragraph about promise question customize customizer',
      steps: [
        ['Find the section you want to edit', 'Pick the step with the wording you’d like to change. About and the division pages have their own entry under Pages.', '#website-customizer .of-steps'],
        ['Review the changes', 'Take a look at the preview. Once the wording is approved, publish it.', '.office-view-actions'],
      ],
    },
    photos: {
      name: 'Change a division photo',
      route: '/office/customizer/homepage',
      action: 'edit add delete',
      words: 'image photo picture banner division cover background logo elevator',
      steps: [
        ['Open Division banners', 'Choose Division banners. Each division has one photo, used on the homepage, its division page, Our divisions and the About story.', '[data-customizer-section="banners"]', 'Division banners section'],
        ['Pick the division and upload', 'Choose the division in the preview, then upload a new photo or remove yours to go back to the default.', '.division-edit-tabs, [data-image-select]'],
        ['Save your changes', 'Check the preview, then save.', '.office-view-actions'],
      ],
    },
    intro: {
      name: 'Change the opening animation',
      route: '/office/customizer/homepage',
      action: 'edit',
      words: 'opening intro animation duration length speed seconds logo promise splash',
      steps: [
        ['Open Opening message', 'Choose Opening message.', '[data-customizer-section="opening"]', 'Opening message section'],
        ['Set the duration', 'Move the slider from 1 to 5 seconds. Replay intro animation previews it.', '#custom-intro-seconds'],
        ['Save your changes', 'Save to use the new duration on the website.', '.office-view-actions'],
      ],
    },
    'division-pages': {
      name: 'Open or close a division page',
      route: '/office/customizer/divisions',
      action: 'edit',
      words: 'division page open close closed coming soon hide show enable disable construction prefabrication development elevators',
      steps: [
        ['Switch a page on or off', 'Untick a division to show “Coming soon” instead of its page, then save.', '.division-page-toggles'],
      ],
    },
    'solar-rate': {
      name: 'Update the electricity rate',
      route: '/office/customizer/solar',
      action: 'edit',
      words: 'electricity rate meralco kwh calculator solar tariff price',
      steps: [
        ['Enter the new rate', 'Use the all-in residential rate from Meralco’s monthly advisory, and say where it came from.', '#custom-electricity-rate'],
        ['Save your changes', 'Save to update the calculator on the website.', '.office-view-actions'],
      ],
    },
    traffic: {
      name: 'Check traffic and make a tracked link',
      route: '/office/traffic',
      action: 'add',
      words: 'traffic visitor visit analytics stats statistics lead source campaign tracked link utm ad facebook',
      steps: [
        ['Read the headlines', 'Visits, inquiries and the division with the most interest for the period you pick at the top.', '.ix-headlines'],
        ['Open More details', 'Campaigns, devices and page status are here, with the tracked link maker for posts and ads.', '.rp-more'],
      ],
    },
    bugs: {
      name: 'Report a problem',
      route: '/office/bug-report',
      action: 'add',
      words: 'bug broken error problem issue report not working glitch',
      steps: [
        ['Describe the issue', 'Give it a short title and describe what happened. Add the page name or a screenshot if it helps.', '#office-bug-report'],
        ['Check the report history', 'Once email delivery is accepted, open Sent reports to find the reference and see or add a status update.', '#office-bug-history'],
      ],
    },
  };
  // The first topics shown; the rest are a click away.
  const featured = ['projects', 'products-add', 'inquiries', 'posts', 'contact', 'text'];
  // Staff who are not administrators cannot do these, so TIP does not offer them.
  if (window.TechouseAdmin?.role === 'staff') {
    delete guides.contact;
    delete guides['inquiry-delete'];
    featured.splice(featured.indexOf('contact'), 1, 'calendar');
  }
  // Words people use for the same thing, mapped to one form before matching.
  const synonyms = {
    create: 'add', new: 'add', upload: 'add', insert: 'add', put: 'add', make: 'add', publish: 'add', write: 'add',
    remove: 'delete', erase: 'delete', trash: 'delete', drop: 'delete', discard: 'delete', get: '',
    change: 'edit', modify: 'edit', fix: 'edit', rename: 'edit', replace: 'edit', update: 'edit', set: 'edit', manage: 'edit', reorder: 'edit',
    panels: 'panel', modules: 'module', inverters: 'inverter', batteries: 'battery', products: 'product',
    pictures: 'picture', photos: 'photo', images: 'image', pic: 'photo', projects: 'project',
    inquiries: 'inquiry', enquiry: 'inquiry', enquiries: 'inquiry', leads: 'lead', customers: 'customer',
    posts: 'post', updates: 'update', news: 'news', visits: 'visit', visitors: 'visitor', bookings: 'booking',
  };
  const stop = new Set('how do i a an the to can my on in of for is it what where please me you with and or we our this that there here want need help like show tip'.split(' '));
  const tokens = (text) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !stop.has(w))
      .flatMap((w) => {
        const base = w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
        return [w, base, synonyms[w], synonyms[base]].filter(Boolean);
      });
  // Score each guide by the words it shares with the question, and whether the task matches.
  function search(question) {
    const words = new Set(tokens(question));
    const asked = ['add', 'edit', 'delete'].filter((a) => words.has(a));
    return Object.entries(guides)
      .map(([id, g]) => {
        const vocab = new Set(tokens(g.words + ' ' + g.name));
        let score = 0;
        const verb = (w) => ['add', 'edit', 'delete'].includes(w) || ['add', 'edit', 'delete'].includes(synonyms[w]);
        for (const w of words) if (vocab.has(w) && !verb(w)) score += 2;
        if (!score) return [id, 0];
        for (const a of asked) score += g.action.includes(a) ? 3 : -2;
        return [id, score];
      })
      .filter(([, score]) => score > 0)
      .sort((x, y) => y[1] - x[1]);
  }
  let host,
    avatar,
    panel,
    tour,
    offer,
    overview = false,
    step = 0,
    open = false,
    ring,
    observer,
    raf,
    disposeAvatar,
    closing,
    steps = [],
    showAll = false,
    suggestions = [],
    answer = '';
  const ease = 'cubic-bezier(.22,1,.36,1)';
  const still = () => reducedMotion.matches;
  function esc(v) {
    return String(v).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  }
  function active() {
    return desktop.matches && !!window.TechouseAdmin && /^#\/office(?:[/?]|$)/.test(location.hash);
  }
  function clearRing() {
    if (!ring) return;
    const old = ring;
    ring = null;
    if (still()) return old.remove();
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out' }).finished.then(
      () => old.remove(),
      () => old.remove(),
    );
  }
  function menu() {
    const ids = showAll ? Object.keys(guides) : featured;
    const topic = (id) => `<button data-guide="${id}">${esc(guides[id].name)} ${icon('arrow_outward')}</button>`;
    return `<div class="staff-helper-welcome"><h2 tabindex="-1">What are you working on?</h2><p>Pick a task, or ask me a question.</p></div><div class="staff-helper-topics">${ids
      .map(topic)
      .join('')}</div>${
      showAll
        ? ''
        : `<button class="staff-helper-link" data-helper="all">Show all ${Object.keys(guides).length} guides</button>`
    }<form id="staff-helper-question"><label for="staff-helper-input">Or tell me what you need help with</label><div><input id="staff-helper-input" maxlength="400" placeholder="How do I add a project?" autocomplete="off" required><button type="submit" aria-label="Ask TIP">${icon('arrow_forward')}</button></div></form><p role="status" class="staff-helper-answer">${esc(answer)}</p>${
      suggestions.length
        ? `<div class="staff-helper-topics staff-helper-suggestions">${suggestions.map(topic).join('')}</div>`
        : ''
    }`;
  }
  // Ask before taking over the screen: the person chooses a guided walkthrough or a short summary.
  function offerScreen() {
    const guide = guides[offer];
    const list = planSteps(offer)
      .map(
        ([title, text]) =>
          `<li><strong>${esc(title)}</strong>${overview ? `<span>${esc(text)}</span>` : ''}</li>`,
      )
      .join('');
    return `<div class="staff-helper-step-label">${esc(guide.name)}</div><h2 tabindex="-1">${
      overview ? 'Here’s how it goes' : 'Want me to show you, step by step?'
    }</h2><p>${
      overview
        ? 'Follow these when you’re ready. I can still point things out on screen if you’d like.'
        : `I’ll highlight where to look at each step, starting with where to click. It takes ${planSteps(offer).length} steps.`
    }</p><ol class="staff-helper-overview">${list}</ol><div class="staff-helper-offer-actions"><button class="button" data-helper="accept">${
      overview ? 'Show me on screen' : 'Yes, show me'
    }</button>${overview ? '' : '<button data-helper="overview">Just list the steps</button>'}</div><button class="staff-helper-link" data-helper="decline">Back to topics</button>`;
  }
  function tourScreen() {
    const guide = guides[tour],
      current = steps[step];
    const dots = steps
      .map((_, i) => `<span class="${i < step ? 'done' : i === step ? 'current' : ''}"></span>`)
      .join('');
    return `<div class="staff-helper-step-label">${esc(guide.name)} · Step ${step + 1} of ${steps.length}</div><div class="staff-helper-progress" aria-hidden="true">${dots}</div><h2 tabindex="-1">${esc(current[0])}</h2><p>${esc(current[1])}</p><p class="staff-helper-target-note" role="status"></p><div class="staff-helper-tour-actions"><button data-helper="back" ${step === 0 ? 'disabled' : ''}>Back</button><button class="button" data-helper="next">${step === steps.length - 1 ? 'Finish guide' : 'Next step'}</button></div><button class="staff-helper-link" data-helper="end">Exit guide</button>`;
  }
  // Ask TIP lives in the office menu, so nothing floats over the page.
  const openers = () => document.querySelectorAll('[data-ask-tip]');
  function render(direction = 0) {
    if (!host) return;
    openers().forEach((button) => button.setAttribute('aria-expanded', String(open)));
    host.classList.toggle('is-touring', open && !!tour);
    if (!open) {
      cancelAnimationFrame(raf);
      clearRing();
      if (panel.hidden) return;
      const done = () => {
        if (open) return;
        panel.hidden = true;
        panel.replaceChildren();
        resetPosition();
      };
      if (still()) return done();
      closing?.cancel();
      closing = panel.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(12px) scale(.96)' },
        ],
        { duration: 180, easing: 'ease-in' },
      );
      closing.finished.then(done, () => {});
      return;
    }
    closing?.cancel();
    const entering = panel.hidden;
    panel.hidden = false;
    panel.innerHTML = `<header><strong>${tour ? 'Guided walkthrough' : 'Need a hand?'}</strong><button type="button" data-helper="close" aria-label="Close TIP">${icon('close')}</button></header><div class="staff-helper-content">${
      tour ? tourScreen() : offer ? offerScreen() : menu()
    }</div>`;
    panel.querySelector('header').prepend(avatar);
    if (!tour) {
      clearRing();
      resetPosition();
    }
    if (!still()) {
      if (entering)
        panel.animate(
          [
            { opacity: 0, transform: 'translateY(16px) scale(.96)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 260, easing: ease },
        );
      else
        panel.querySelector('.staff-helper-content').animate(
          [
            { opacity: 0, transform: `translateX(${direction * 14}px)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 240, easing: ease },
        );
    }
    updateHighlight(true, true);
  }
  function resetPosition() {
    panel.classList.remove('is-anchored');
    for (const key of ['left', 'right', 'top', 'bottom']) panel.style.removeProperty(key);
  }
  // Place the spotlight on the step's control. A guided step glides there; scrolling tracks instantly.
  function highlight(scroll = false, animate = false) {
    if (!open || !tour || !active()) return clearRing();
    // Native modal dialogs stay above the helper. Allow the user to finish or cancel them first.
    if (document.querySelector('dialog[open]')) return clearRing();
    const current = steps[step];
    const el = [...document.querySelectorAll(current[2])].find((node) => node.getClientRects().length);
    const note = panel.querySelector('.staff-helper-target-note');
    if (!el || !el.getClientRects().length) {
      clearRing();
      resetPosition();
      if (note)
        note.textContent =
          'I can’t highlight that control right now. You can still follow the instructions or go to the next step.';
      return;
    }
    if (scroll) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight) {
        el.scrollIntoView({ block: 'center', behavior: still() ? 'instant' : 'smooth' });
        // The scroll listener keeps the spotlight attached while the page moves.
      }
    }
    const r = el.getBoundingClientRect();
    const left = Math.max(0, r.left - 6);
    const top = Math.max(0, r.top - 6);
    const right = Math.min(innerWidth, r.right + 6);
    const bottom = Math.min(innerHeight, r.bottom + 6);
    if (right <= left || bottom <= top) {
      if (note) note.textContent = 'Scroll to bring that control into view.';
      return;
    }
    if (note)
      note.textContent = current[3]
        ? `Click the highlighted ${current[3]} to continue.`
        : 'Look for the highlighted area.';
    const fresh = !ring;
    if (fresh) {
      ring = document.createElement('div');
      ring.className = 'staff-helper-highlight';
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<span class="staff-helper-badge"></span>';
      document.body.append(ring);
    }
    ring.classList.toggle('is-tracking', !animate || fresh || still());
    ring.querySelector('.staff-helper-badge').textContent = String(step + 1);
    ring.classList.toggle('badge-inside', top < 16 || left < 16);
    Object.assign(ring.style, {
      left: left + 'px',
      top: top + 'px',
      width: right - left + 'px',
      height: bottom - top + 'px',
    });
    if (!still() && (fresh || animate)) {
      if (fresh)
        ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
      // A single pulse once the spotlight lands draws the eye to the new target.
      ring.classList.remove('is-pulsing');
      void ring.offsetWidth;
      ring.classList.add('is-pulsing');
    }
    // Put the guide beside the highlighted control where space allows, otherwise use a screen corner.
    const w = panel.offsetWidth,
      h = panel.offsetHeight;
    let x = r.right + 22;
    if (x + w > innerWidth - 16) x = r.left - w - 22;
    if (x < 16) x = innerWidth - w - 16;
    let y = Math.max(16, Math.min(r.top, innerHeight - h - 16));
    if (x < r.right && x + w > r.left && y < r.bottom && y + h > r.top)
      y = r.top >= h + 24 ? r.top - h - 12 : Math.max(16, innerHeight - h - 16);
    panel.classList.toggle('is-tracking', !animate || still());
    panel.classList.add('is-anchored');
    panel.style.left = x + 'px';
    panel.style.top = y + 'px';
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  }
  function updateHighlight(scroll = false, animate = false) {
    cancelAnimationFrame(raf);
    if (open) raf = requestAnimationFrame(() => highlight(scroll, animate));
  }
  function focusStep() {
    panel.querySelector('h2')?.focus({ preventScroll: true });
  }
  function close() {
    open = false;
    tour = offer = null;
    overview = false;
    showAll = false;
    suggestions = [];
    answer = '';
    render();
    openers()[0]?.focus({ preventScroll: true });
  }
  const onRoute = (route) => location.hash.split('?')[0] === '#' + route;
  // The menu entry that leads to a page: Website and Settings open first, then the page inside.
  function pathTo(route) {
    const link = (to, label, selector = `a[href="#${to}"]`) => ({ to, label, selector });
    const website = link('/office/customizer', 'Website', '.office-menu-nav [data-tab="website"]');
    const settings = link('/office/settings', 'Settings', '.office-menu-nav [data-tab="settings"]');
    const parts = { projects: 'Projects', products: 'Products', posts: 'Updates' };
    const [, , part, page] = route.split('/');
    if (page) return [website, link(route, 'this page in the list')];
    if (parts[part])
      return [
        website,
        link(route, parts[part], `:is(.office-nav-parts, .office-parts) a[href="#${route}"]`),
      ];
    if (part === 'contact') return [settings, link(route, 'Contact details')];
    if (part === 'bug-report') return [settings, link(route, 'Report a problem')];
    const label = document
      .querySelector(`.office-menu-nav a[href="#${route}"] .office-nav-label`)
      ?.textContent.trim();
    return [link(route, label || 'the page')];
  }
  // TIP never jumps pages: when the guide's page isn't open, the first steps are its menu links.
  function planSteps(id) {
    const guide = guides[id];
    if (onRoute(guide.route)) return guide.steps;
    let path = pathTo(guide.route);
    const seen = [...document.querySelectorAll(path.at(-1).selector)].some((el) => el.getClientRects().length);
    if (seen || onRoute(path[0].to)) path = path.slice(-1);
    return [
      ...path.map(({ to, label, selector }) => [
        `Open ${label}`,
        `Click ${label}. I’ll carry on once the page opens.`,
        selector,
        label,
        to,
      ]),
      ...guide.steps,
    ];
  }
  function propose(id) {
    if (!Object.hasOwn(guides, id)) return;
    offer = id;
    overview = false;
    answer = '';
    suggestions = [];
    open = true;
    render(1);
    focusStep();
  }
  function start(id) {
    if (!Object.hasOwn(guides, id)) return;
    tour = id;
    offer = null;
    overview = false;
    step = 0;
    steps = planSteps(id);
    answer = '';
    open = true;
    render(1);
    focusStep();
  }
  function mount() {
    if (!active()) {
      if (!host) return;
      observer.disconnect();
      disposeAvatar();
      host.remove();
      cancelAnimationFrame(raf);
      ring?.remove();
      ring = null;
      host = panel = tour = offer = null;
      open = false;
      answer = '';
      return;
    }
    if (host) {
      const reached = () =>
        steps[step]?.[4] && (onRoute(steps[step][4]) || onRoute(guides[tour].route));
      if (tour && reached()) {
        // The person clicked the highlighted link: move on to the next step.
        while (reached()) step++;
        render(1);
        focusStep();
      } else if (tour && !steps[step]?.[4] && !onRoute(guides[tour].route)) {
        tour = null;
        render();
      } else updateHighlight(Boolean(tour));
      return;
    }

    host = document.createElement('aside');
    host.id = 'staff-helper';
    host.setAttribute('aria-label', 'TIP staff guidance');
    host.innerHTML = `<section id="staff-helper-panel" role="region" aria-label="TIP staff helper" hidden></section>`;
    document.body.append(host);
    panel = host.querySelector('#staff-helper-panel');
    avatar = document.createElement('canvas');
    avatar.width = avatar.height = 112;
    avatar.className = 'staff-helper-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    disposeAvatar = window.TechouseTipAvatar.mount(avatar);
    panel.addEventListener('click', (event) => {
      const topic = event.target.closest('[data-guide]');
      if (topic) return propose(topic.dataset.guide);
      const action = event.target.closest('[data-helper]')?.dataset.helper;
      if (action === 'close') return close();
      if (action === 'all') {
        showAll = true;
        render();
        panel.querySelectorAll('[data-guide]')[featured.length]?.focus({ preventScroll: true });
        return;
      }
      if (offer) {
        if (action === 'accept') return start(offer);
        if (action === 'overview') overview = true;
        else if (action === 'decline') offer = null;
        else return;
        render(action === 'decline' ? -1 : 1);
        if (offer) focusStep();
        else panel.querySelector('[data-guide]')?.focus({ preventScroll: true });
        return;
      }
      if (!tour) return;
      let direction = 1;
      if (action === 'next' && steps[step]?.[4] && !onRoute(steps[step][4])) {
        const note = panel.querySelector('.staff-helper-target-note');
        if (note) note.textContent = `Click the highlighted ${steps[step][3]} first. That’s the step.`;
        return;
      }
      if (action === 'back' && steps[step - 1]?.[4]) return;
      if (action === 'next' && step + 1 < steps.length) step++;
      else if (action === 'back' && step > 0) {
        step--;
        direction = -1;
      } else if (action === 'next' || action === 'end') {
        tour = null;
        direction = -1;
      } else return;
      render(direction);
      if (tour) focusStep();
      else panel.querySelector('[data-guide]')?.focus({ preventScroll: true });
    });
    panel.addEventListener('submit', (event) => {
      if (event.target.id !== 'staff-helper-question') return;
      event.preventDefault();
      const question = panel.querySelector('#staff-helper-input').value.trim().toLowerCase();
      if (!question) return;
      const security = /password|authenticator|otp|2fa|two factor|security|verification|sign in|login|email notif/.test(question);
      const results = security ? [] : search(question);
      suggestions = [];
      // A clear winner starts the offer; close scores show the best few to choose from.
      if (results.length && (results.length === 1 || results[0][1] - results[1][1] >= 2))
        return propose(results[0][0]);
      if (results.length) {
        suggestions = results.slice(0, 3).map(([id]) => id);
        answer = 'Here are the closest guides. Pick one:';
      } else
        answer = security
          ? window.TechouseAdmin?.role === 'staff'
            ? 'Open Settings in the menu to change your password or authenticator. A system administrator manages the email settings.'
            : 'Open Settings in the menu to change your password, authenticator, email notifications or customer email checks.'
          : 'I couldn’t match that to a guide yet. Try other words, like “add solar product”, or show all guides.';
      render();
      panel.querySelector('#staff-helper-input')?.focus({ preventScroll: true });
    });
    observer = new MutationObserver(() => updateHighlight());
    observer.observe(document.querySelector('#main'), { childList: true, subtree: true });
  }
  // In-page “click this” steps move on by themselves once the person clicks the highlighted control.
  document.addEventListener(
    'click',
    (event) => {
      const current = tour && steps[step];
      if (!current?.[3] || current[4] || host?.contains(event.target)) return;
      if (!event.target.closest?.(current[2])) return;
      setTimeout(() => {
        if (!tour || steps[step] !== current || step + 1 >= steps.length) return;
        step++;
        render(1);
        focusStep();
      }, 120);
    },
    true,
  );
  document.addEventListener('click', (event) => {
    if (!host || !event.target.closest?.('[data-ask-tip]')) return;
    if (open) return close();
    open = true;
    render();
    panel.querySelector('button').focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open || document.querySelector('dialog[open]')) return;
    if (!host?.contains(document.activeElement)) return;
    event.preventDefault();
    close();
  });
  desktop.addEventListener('change', mount);
  window.addEventListener('resize', () => updateHighlight());
  document.addEventListener('scroll', () => updateHighlight(), true);
  return { mount };
})();
