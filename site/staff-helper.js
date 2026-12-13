/** TIP staff guide. Runs in the browser; sends no data and never saves on the user’s behalf. */
window.TechouseStaffHelper = (() => {
  const desktop = matchMedia('(min-width: 1024px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (name) => window.TechouseIcons.icon(name);
  const guides = {
    projects: {
      name: 'Add a project',
      route: '/office/projects',
      match: /project|portfolio/,
      steps: [
        ['Start a separate project', 'Click Add project to give your new project a place of its own.', '[data-new-project]'],
        ['Add project facts and photos', 'Tell the story with approved details and photos. If you’re using a reference project, keep it labelled as an example.', '#project-editor'],
        ['Review and save', 'Still working on it? Keep it in Draft. When it’s ready for visitors, choose Published and save.', '#project-editor button[type="submit"]'],
      ],
    },
    inquiries: {
      name: 'Review inquiries',
      route: '/office/inquiries',
      match: /inquir|customer|lead/,
      steps: [
        ['Find the request', 'Try searching by name, email or location. You can also narrow the list with the filters.', '[data-inquiry-search]'],
        ['Open the inquiry', 'Open the request to see what the customer needs. You can change its status or leave a note for the team.', '.ix-list-wrap'],
      ],
    },
    calendar: {
      name: 'Manage visit requests',
      route: '/office/calendar',
      match: /visit|calendar|slot|booking/,
      steps: [
        ['Choose a date', 'Pick a day in Month or Week view. I’ll point you to the visits listed below the calendar.', '.visit-calendar-grid'],
        ['Review the visit', 'If the team can make it, approve the visit and let the customer know. If plans change, release the slot to make it available again.', '[data-calendar-agenda]'],
      ],
    },
    contact: {
      name: 'Edit public contact details',
      route: '/office/contact',
      match: /contact|phone|viber|address|social|facebook|linkedin|tiktok|public email/,
      steps: [
        ['Update the public details', 'Edit the public email, phone and Viber number, office address or social links. The footer, call buttons and office map use these details.', '#office-contact-form'],
        ['Save and check the site', 'When the details are approved, save them. Then choose View website to check the footer and contact links.', '#office-contact-form button[type="submit"]'],
      ],
    },
    bugs: {
      name: 'Report a bug',
      route: '/office/bug-report',
      match: /bug|broken|error|report/,
      steps: [
        ['Describe the issue', 'Tell us where you were, what you did, and what happened. A screenshot helps if the issue is hard to describe.', '#office-bug-report'],
        ['Check the report history', 'Once email delivery is accepted, open Sent reports to find the reference and see or add a status update.', '#office-bug-history'],
      ],
    },
    text: {
      name: 'Change website text or images',
      route: '/office/customizer',
      match: /text|image|photo|word|page|banner|customiz/,
      steps: [
        ['Find the section you want to edit', 'Pick the section with the wording or image you’d like to change.', '#website-customizer .customizer-sidebar'],
        ['Review the changes', 'Take a look at the draft preview. Once the wording or image is approved, save your changes.', '.customizer-savebar'],
      ],
    },
  };
  let host,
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
    return `<div class="staff-helper-welcome"><h2 tabindex="-1">What are you working on?</h2><p>Pick a task, or ask me a question.</p></div><div class="staff-helper-topics">${Object.entries(
      guides,
    )
      .map(([id, g]) => `<button data-guide="${id}">${esc(g.name)} ${icon('arrow_outward')}</button>`)
      .join(
        '',
      )}</div><form id="staff-helper-question"><label for="staff-helper-input">Or tell me what you need help with</label><div><input id="staff-helper-input" maxlength="400" placeholder="How do I add a project?" autocomplete="off" required><button type="submit" aria-label="Ask TIP">${icon('arrow_forward')}</button></div></form><p role="status" class="staff-helper-answer">${esc(answer)}</p>`;
  }
  // Ask before taking over the screen: the person chooses a guided walkthrough or a short summary.
  function offerScreen() {
    const guide = guides[offer];
    const steps = guide.steps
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
        : `I’ll open the right page and highlight where to look at each step. It takes ${guide.steps.length} steps.`
    }</p><ol class="staff-helper-overview">${steps}</ol><div class="staff-helper-offer-actions"><button class="button" data-helper="accept">${
      overview ? 'Show me on screen' : 'Yes, show me'
    }</button>${overview ? '' : '<button data-helper="overview">Just list the steps</button>'}</div><button class="staff-helper-link" data-helper="decline">Back to topics</button>`;
  }
  function tourScreen() {
    const guide = guides[tour],
      current = guide.steps[step];
    const dots = guide.steps
      .map((_, i) => `<span class="${i < step ? 'done' : i === step ? 'current' : ''}"></span>`)
      .join('');
    return `<div class="staff-helper-step-label">${esc(guide.name)} · Step ${step + 1} of ${guide.steps.length}</div><div class="staff-helper-progress" aria-hidden="true">${dots}</div><h2 tabindex="-1">${esc(current[0])}</h2><p>${esc(current[1])}</p><p class="staff-helper-target-note" role="status"></p><div class="staff-helper-tour-actions"><button data-helper="back" ${step === 0 ? 'disabled' : ''}>Back</button><button class="button" data-helper="next">${step === guide.steps.length - 1 ? 'Finish guide' : 'Next step'}</button></div><button class="staff-helper-link" data-helper="end">Exit guide</button>`;
  }
  function render(direction = 0) {
    if (!host) return;
    host.querySelector('.staff-helper-launcher').setAttribute('aria-expanded', String(open));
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
    const current = guides[tour].steps[step];
    const el = document.querySelector(current[2]);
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
    if (note) note.textContent = 'Look for the highlighted area.';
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
    render();
    host.querySelector('.staff-helper-launcher').focus({ preventScroll: true });
  }
  function propose(id) {
    if (!Object.hasOwn(guides, id)) return;
    offer = id;
    overview = false;
    answer = '';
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
    answer = '';
    open = true;
    const target = '#' + guides[id].route;
    if (location.hash.split('?')[0] !== target) location.hash = target;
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
      if (tour && location.hash.split('?')[0] !== '#' + guides[tour].route) {
        tour = null;
        render();
      } else updateHighlight(Boolean(tour));
      return;
    }

    host = document.createElement('aside');
    host.id = 'staff-helper';
    host.setAttribute('aria-label', 'TIP staff guidance');
    host.innerHTML = `<button type="button" class="staff-helper-launcher" aria-label="Open TIP staff helper" aria-expanded="false" aria-controls="staff-helper-panel"><canvas aria-hidden="true" width="112" height="112"></canvas><span class="staff-helper-greeting" aria-hidden="true">Hi, I’m TIP. Need a hand?</span></button><section id="staff-helper-panel" role="region" aria-label="TIP staff helper" hidden></section>`;
    document.body.append(host);
    panel = host.querySelector('#staff-helper-panel');
    const launcher = host.querySelector('.staff-helper-launcher');
    const avatar = launcher.querySelector('canvas');
    disposeAvatar = window.TechouseTipAvatar.mount(avatar);
    let press;
    launcher.addEventListener('click', () => {
      if (!still()) {
        press?.cancel();
        press = avatar.animate(
          [{ transform: 'scale(.88)' }, { transform: 'scale(1.08)', offset: 0.58 }, { transform: 'none' }],
          { duration: 250, easing: 'ease-out' },
        );
      }
      if (open) close();
      else {
        open = true;
        render();
        panel.querySelector('button').focus();
      }
    });
    panel.addEventListener('click', (event) => {
      const topic = event.target.closest('[data-guide]');
      if (topic) return propose(topic.dataset.guide);
      const action = event.target.closest('[data-helper]')?.dataset.helper;
      if (action === 'close') return close();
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
      if (action === 'next' && step + 1 < guides[tour].steps.length) step++;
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
      const security = /password|authenticator|otp|security|verification|email notif/.test(question);
      const removal = /delet|remov/.test(question);
      const match = !security && !removal && Object.entries(guides).find(([, guide]) => guide.match.test(question));
      if (match) return propose(match[0]);
      answer = security
        ? 'Open Account Security to manage your password, authenticator, email notifications or quote verification.'
        : 'I couldn’t match that to a guide yet. Try asking a different way, or pick a task above.';
      panel.querySelector('.staff-helper-answer').textContent = answer;
    });
    observer = new MutationObserver(() => updateHighlight());
    observer.observe(document.querySelector('#main'), { childList: true, subtree: true });
  }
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
