/**
 * The frame every back-office screen shares: the left menu (a bottom bar on phones), the nature
 * view with the page title, and the step tabs used by the editors. Account security uses it too.
 */
window.TechouseOfficeShell = (() => {
  const icon = (name) => window.TechouseIcons.icon(name);
  const esc = (value = '') =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const WEBSITE = [
    ['customizer', 'Pages', '/office/customizer'],
    ['projects', 'Projects', '/office/projects'],
    ['products', 'Products', '/office/products'],
    ['posts', 'Updates', '/office/posts'],
  ];
  const SETTINGS = ['settings', 'contact', 'bug-report', 'security'];
  // Which menu entry a screen belongs to.
  function sectionOf(active) {
    if (WEBSITE.some(([id]) => id === active)) return 'website';
    return SETTINGS.includes(active) ? 'settings' : active;
  }
  const base = () => (/office\.html$|\/$/.test(location.pathname) ? '' : '/office.html');
  const logo = `<img class="office-logo" src="/assets/techouse-logo-horizontal.png" alt="Techouse" width="2172" height="724">`;
  const siteLink = () => esc(window.TechouseAdmin?.publicOrigin || '/');

  function menu(active) {
    const section = sectionOf(active);
    const link = (id, label, path, name, extra = '') =>
      `<a href="${base()}#${path}" data-tab="${id}"${extra}${section === id ? ' aria-current="page"' : ''}>${icon(name)}<span class="office-nav-label">${label}</span></a>`;
    const parts = WEBSITE.map(
      ([id, label, path]) =>
        `<a href="${base()}#${path}" data-tab="${id}"${active === id ? ' aria-current="page"' : ''}><span class="office-nav-label">${label}</span></a>`,
    ).join('');
    const more = ['traffic', 'settings'].includes(section);
    return `<div class="office-side"><a class="office-side-logo" href="${base()}#/office" aria-label="Techouse back office, home">${logo}</a><nav class="office-menu-nav" id="office-section-nav" aria-label="Back office">
      ${link('dashboard', 'Home', '/office', 'home')}
      ${link('inquiries', 'Inquiries', '/office/inquiries', 'inbox')}
      ${link('calendar', 'Visits', '/office/calendar', 'calendar_month')}
      <hr>
      ${link('website', 'Website', '/office/customizer', 'language')}
      <div class="office-nav-parts" role="group" aria-label="Website"${section === 'website' ? '' : ' hidden'}>${parts}</div>
      <hr>
      ${link('traffic', 'Reports', '/office/traffic', 'bar_chart', ' data-wide')}
      ${link('settings', 'Settings', '/office/settings', 'settings', ' data-wide')}
      <a class="office-nav-more" href="${base()}#/office/settings" data-tab="more"${more ? ' aria-current="page"' : ''}>${icon('more_horiz')}<span class="office-nav-label">More</span></a>
    </nav><div class="office-side-foot"><hr>
      <a href="${siteLink()}" target="_blank" rel="noopener">${icon('open_in_new')}<span class="office-nav-label">View site</span></a>
      ${window.TechouseStaffHelper ? `<button type="button" data-ask-tip>${icon('help')}<span class="office-nav-label">Ask TIP</span></button>` : ''}
      ${window.TechouseAdmin || active === 'security' ? `<button type="button" class="office-nav-signout" data-secure-signout>${icon('logout')}<span class="office-nav-label">Sign out</span></button>` : ''}
    </div></div>`;
  }

  /**
   * Page top. `title` and `description` are HTML, so escape saved text first.
   * action: buttons shown on the view (on phones, a bar at the bottom when `form` is true)
   * back: [label, route] for editors; home: the taller view; form: hides the phone menu
   */
  function top(title, description, action = '', { back, home, form } = {}) {
    const name = esc(window.TechouseAdmin?.name || 'Menu');
    const backLink = back
      ? `<a class="office-back" href="${base()}#${back[1]}">${icon('arrow_back')}<span>${esc(back[0])}</span></a>`
      : '';
    return `<header class="office-view"${home ? ' data-home' : ''}${form ? ' data-form' : ''}><div class="office-view-photo" aria-hidden="true"></div><div class="office-view-inner">${backLink}<div class="office-view-text"><h1>${title}</h1><p data-view-note>${description}</p></div>${action ? `<div class="office-view-actions">${action}</div>` : ''}</div></header>
    <div class="office-bar">${backLink || `<a class="office-bar-logo" href="${base()}#/office" aria-label="Techouse back office, home">${logo}</a>`}<details class="office-account"><summary>${name}${icon('expand_more')}</summary><div>
      <a href="${siteLink()}" target="_blank" rel="noopener">${icon('open_in_new')}View website</a>
      ${window.TechouseAdmin ? `<button type="button" data-secure-signout>${icon('logout')}Sign out</button>` : ''}
    </div></details></div>`;
  }
  // The Website's four parts as tabs in the page, where the menu is too narrow to open.
  function websiteTabs(active) {
    if (sectionOf(active) !== 'website') return '';
    return `<nav class="office-parts" aria-label="Website">${WEBSITE.map(
      ([id, label, path]) =>
        `<a href="${base()}#${path}"${active === id ? ' aria-current="page"' : ''}>${label}</a>`,
    ).join('')}</nav>`;
  }

  /**
   * Step tabs for editors. steps: [[id, label], ...]. Put each step's fields in stepPanel().
   * Fields stay in the form while their step is hidden, so every step is always saved.
   */
  const stepTabs = (steps, prefix) =>
    `<div class="of-steps" role="tablist" aria-label="Steps" data-steps="${prefix}">${steps
      .map(
        ([id, label], i) =>
          `<button type="button" role="tab" id="${prefix}-tab-${id}" aria-controls="${prefix}-${id}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}" data-step="${id}">${label}</button>`,
      )
      .join('')}</div>`;
  const stepPanel = (prefix, id, body, { next, first = false } = {}) =>
    `<section class="of-step" role="tabpanel" id="${prefix}-${id}" aria-labelledby="${prefix}-tab-${id}" data-step-panel="${id}"${first ? '' : ' hidden'}>${body}${next ? `<div class="of-step-next"><button type="button" class="button outline" data-step-next="${next[0]}">Next: ${next[1]} ${icon('arrow_forward')}</button></div>` : ''}</section>`;
  const holderOf = (el) => el.closest('[data-step-holder]');
  function openStep(holder, id, focus = false) {
    if (!holder) return;
    const tabs = [...holder.querySelectorAll('.of-steps [data-step]')];
    if (!tabs.some((tab) => tab.dataset.step === id)) return;
    for (const tab of tabs) {
      const on = tab.dataset.step === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus({ preventScroll: true });
    }
    holder.querySelectorAll('[data-step-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.stepPanel !== id;
    });
    holder.dispatchEvent(new CustomEvent('office-step', { bubbles: true, detail: { id } }));
  }
  document.addEventListener('click', (event) => {
    const tab = event.target.closest('.of-steps [data-step]');
    if (tab) return openStep(holderOf(tab), tab.dataset.step);
    const next = event.target.closest('[data-step-next]');
    if (next) {
      const holder = holderOf(next);
      openStep(holder, next.dataset.stepNext, true);
      const y = holder.getBoundingClientRect().top;
      const pinned = document.querySelector('.office-view')?.getBoundingClientRect().bottom || 0;
      if (y < pinned) window.scrollBy({ top: y - pinned - 60, behavior: 'instant' });
      return;
    }
    const account = document.querySelector('.office-account[open]');
    if (account && (!account.contains(event.target) || event.target.closest('.office-account div')))
      account.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const account = document.querySelector('.office-account[open]');
      if (account) {
        account.open = false;
        account.querySelector('summary').focus();
      }
    }
    const tab = event.target.closest?.('.of-steps [data-step]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...tab.parentElement.children].filter((item) => !item.hidden);
    const at = tabs.indexOf(tab);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[event.key];
    openStep(holderOf(tab), tabs[(to + tabs.length) % tabs.length].dataset.step, true);
  });
  // A required field in a hidden step cannot show its message, so open that step first.
  let reporting = false;
  document.addEventListener(
    'invalid',
    (event) => {
      const panel = event.target.closest?.('[data-step-panel][hidden]');
      if (!panel || reporting) return;
      event.preventDefault();
      reporting = true;
      openStep(holderOf(panel), panel.dataset.stepPanel);
      requestAnimationFrame(() => {
        event.target.reportValidity();
        reporting = false;
      });
    },
    true,
  );

  /** Holds a form still while it saves; its header buttons too. */
  function freeze(form, on) {
    form.inert = on;
    for (const button of form.elements)
      if (button.type === 'submit') button.disabled = on;
  }
  // Enter in a one-line field must never publish or unpublish by accident.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !event.target.matches?.('input')) return;
    const form = event.target.form;
    if (form?.matches('[data-step-holder]') || form?.querySelector('[data-step-holder]'))
      event.preventDefault();
  });

  /** One quiet line under the title: saved, not saved yet, failed. */
  function note(text) {
    const line = document.querySelector('[data-view-note]');
    if (line && line.textContent !== text) line.textContent = text;
  }
  /** Draws the menu for a screen. scene: 'lake' or 'hills'. */
  function mount(active, scene) {
    document.body.classList.add('office-shell');
    document.body.dataset.officeScene =
      scene || (['dashboard', 'inquiries'].includes(active) ? 'lake' : 'hills');
    document.querySelector('#header').innerHTML = menu(active);
    window.TechouseLook?.apply?.();
  }
  function unmount() {
    document.body.classList.remove('office-shell');
  }
  return { mount, unmount, top, websiteTabs, stepTabs, stepPanel, openStep, freeze, note, sectionOf };
})();
