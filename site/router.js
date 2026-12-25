/**
 * Page addresses. The public site uses real paths (/partnership, /divisions/solar) so search
 * engines see each page on its own URL. The back office (office.html) keeps #/office routes.
 *
 * TechouseRouter.current() gives the route as "/path?query" in either mode, go() navigates and
 * replace() rewrites the address without navigating. Page scripts still listen for "hashchange":
 * in path mode the router fires it after each navigation, so they work unchanged.
 * Old links such as /#/partnership are rewritten to /partnership before anything renders.
 */
(() => {
  const officeHash = /^#\/office(?:[/?]|$)/;
  const hashMode =
    location.protocol === 'file:' ||
    location.pathname === '/office.html' ||
    officeHash.test(location.hash);
  // Public pages served as HTML documents by the server, without a file extension.
  const publicPath = /^\/(?:(?:divisions|about|updates|partnership|inquiry)(?:\/[^.]*)?)?$/;

  const toPath = (destination) => {
    let value = String(destination || '/');
    if (value.startsWith('#')) value = value.slice(1);
    if (!value.startsWith('/')) value = '/' + value;
    return value;
  };
  const pathMode = () =>
    '/' === location.pathname || '/index.html' === location.pathname
      ? '/' + location.search
      : location.pathname.replace(/\/+$/, '') + location.search;
  const current = () => (hashMode ? toPath(location.hash.slice(1) || '/') : pathMode());

  if (!hashMode) {
    if (location.pathname === '/index.html') history.replaceState(history.state, '', '/' + location.search + location.hash);
    if (/^#\//.test(location.hash)) {
      // Legacy hash link: keep both query strings, hash values win.
      const [path, query = ''] = location.hash.slice(1).split('?');
      const params = new URLSearchParams(location.search);
      new URLSearchParams(query).forEach((value, key) => params.set(key, value));
      history.replaceState(history.state, '', (path || '/') + (params.size ? '?' + params : ''));
    }
  }

  let last = current();
  const announce = (oldURL) => {
    last = current();
    const event = new HashChangeEvent('hashchange', { oldURL, newURL: location.href });
    window.dispatchEvent(event);
  };
  function go(destination, { replace = false } = {}) {
    const path = toPath(destination);
    if (hashMode) {
      if (replace) location.replace('#' + path);
      else location.hash = path;
      return;
    }
    if (path === current()) return;
    const oldURL = location.href;
    history[replace ? 'replaceState' : 'pushState'](null, '', path);
    announce(oldURL);
  }
  function replace(destination) {
    const path = toPath(destination);
    history.replaceState(history.state, '', hashMode ? '#' + path : path);
    last = current();
  }
  function push(destination) {
    const path = toPath(destination);
    history.pushState(null, '', hashMode ? '#' + path : path);
    last = current();
  }
  const isPublic = (path) => publicPath.test(path.split('?')[0].replace(/\/+$/, '') || '/');

  if (!hashMode) {
    // Native hashchange only means an in-page anchor moved; the page itself did not change.
    window.addEventListener('hashchange', (event) => {
      if (!event.isTrusted) return;
      event.stopImmediatePropagation();
      // An old-style "#/page" address set on this page still opens that page.
      if (/^#\//.test(location.hash)) {
        history.replaceState(history.state, '', toPath(location.hash));
        if (current() !== last) announce(event.oldURL);
      }
    });
    window.addEventListener('popstate', () => {
      if (current() !== last) announce(location.href);
    });
  }

  // Links: same-site page links navigate in place; "#section" links scroll on the current page.
  window.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (link.target && link.target !== '_self') ||
      link.hasAttribute('download')
    )
      return;
    const href = link.getAttribute('href');
    if (href.startsWith('#') && !href.startsWith('#/')) {
      if (hashMode) return;
      // With <base href="/">, a bare fragment would otherwise load the homepage.
      event.preventDefault();
      const target = href.length > 1 && document.getElementById(decodeURIComponent(href.slice(1)));
      target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    let url;
    try {
      url = new URL(link.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin) return;
    const path = href.startsWith('#/') ? toPath(href) : url.pathname + url.search;
    if (!href.startsWith('#/') && !isPublic(url.pathname)) return;
    event.preventDefault();
    go(path);
  });

  /**
   * Forms split into steps: each Continue adds a browser history entry, so the phone's own Back
   * goes to the previous step with every answer kept instead of leaving the page.
   */
  function steps({ area, form, active = () => true, current: at, go: show, complete }) {
    const stepOf = (state) => Number(state?.techouseFormStep) || 0;
    const onPop = (event) => {
      if (!area.isConnected) return window.removeEventListener('popstate', onPop);
      const target = stepOf(event.state);
      if (!form.isConnected) {
        // Sent: leave the form's page in one press instead of walking back through its steps.
        window.removeEventListener('popstate', onPop);
        if (!area.querySelector('form')) history.go(-target - 1);
        return;
      }
      if (!active() || target === at()) return;
      // The browser's Forward button must not skip a step that is not filled in.
      for (let step = at(); step < target; step++) if (!complete(step)) return;
      show(target);
    };
    window.addEventListener('popstate', onPop);
    return {
      forward() {
        const next = at() + 1;
        history.pushState({ ...(history.state || {}), techouseFormStep: next }, '');
        show(next);
      },
      back() {
        if (stepOf(history.state) === at() && at() > 0) history.back();
        else show(at() - 1);
      },
    };
  }

  window.TechouseRouter = { current, go, replace, push, steps, isPublic, hashMode };
})();
