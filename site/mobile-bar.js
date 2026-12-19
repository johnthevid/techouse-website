/**
 * Phones: a bar fixed to the bottom of every public page with the two actions people come for,
 * "Call us" and the page's main button (for example "Let's start building" on Construction).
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
    call.innerHTML = `${icons?.icon('call') || ''}<span>Call us</span>`;
    const quote = document.createElement('a');
    quote.className = 'page-action-main';
    quote.href = href;
    quote.innerHTML = `<span></span>${icons?.icon('arrow_outward') || ''}`;
    quote.querySelector('span').textContent = label;
    bar.replaceChildren(call, quote);
  }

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
