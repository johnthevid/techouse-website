/** Same back-office UI; the server session, CSRF token and content version authorize every save. */
document.documentElement.classList.add('platform-office');
window.TechousePlatform = (() => {
  let pending = false;
  // Password-confirmed unlock for company settings; the server checks it on every save.
  let unlock = null;
  const unlockedNow = () => Boolean(unlock && unlock.expires > Date.now());
  // Sign-in lasts an hour. If it ended and staff signed in again in another tab, pick that sign-in
  // up and send once more, so what they typed here can still be saved.
  async function request(url, options = {}) {
    const send = () =>
      fetch(url, {
        ...options,
        headers: { ...options.headers, 'X-CSRF-Token': window.TechouseAdmin.csrf },
      });
    let response = await send();
    if (![401, 403].includes(response.status)) return response;
    const active = await fetch('/api/auth/session', { cache: 'no-store' });
    if (active.ok) {
      const { csrf } = await active.json();
      if (csrf && csrf !== window.TechouseAdmin.csrf) {
        window.TechouseAdmin.csrf = csrf;
        response = await send();
      }
    } else if (active.status === 401 && options.body) signInAgain();
    return response;
  }
  function signInAgain() {
    let modal = document.querySelector('#sign-in-again');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'sign-in-again';
      modal.className = 'office-dialog';
      modal.setAttribute('aria-labelledby', 'sign-in-again-title');
      modal.innerHTML =
        '<div class="office-dialog-heading"><div><h2 id="sign-in-again-title">You were signed out</h2></div></div><p>Your words are still on this page. Sign in on the new tab, then come back here and save again.</p><div class="office-dialog-actions"><button type="button" class="button outline" data-close>Not now</button><a class="button" href="/admin" target="_blank" rel="noopener" data-close>Sign in on a new tab</a></div>';
      modal.onclick = (event) => event.target.closest('[data-close]') && modal.close();
      document.body.append(modal);
    }
    if (!modal.open) modal.showModal();
  }
  async function unlockSettings(password) {
    const response = await request('/api/admin/settings/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const value = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(value.error || 'Could not confirm your password.');
    unlock = value;
    return value;
  }
  const lockSettings = () => {
    unlock = null;
  };
  async function saveContent(next) {
    if (pending) throw Error('A save is already in progress. Please wait.');
    pending = true;
    try {
      const response = await request('/api/admin/content', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(unlockedNow() ? { 'X-Settings-Unlock': unlock.token } : {}),
        },
        body: JSON.stringify({
          content: { ...next, posts: window.TechouseBoot.posts },
          version: window.TechouseAdmin.version,
        }),
      });
      const value = await response.json();
      if (response.status === 409)
        throw Error(
          'Someone else saved a change first. Your words are still here: copy them, reload the page, then paste them in.',
        );
      if (response.status === 401)
        throw Error('You were signed out. Your words are still here. Sign in again, then save.');
      if (!response.ok) throw Error(value.error || 'Could not save online.');
      window.TechouseAdmin.version = value.version;
      window.TechouseBoot = structuredClone(value.content);
      return value.content;
    } finally {
      pending = false;
    }
  }
  async function savePosts(posts) {
    const old = window.TechouseBoot.posts;
    window.TechouseBoot.posts = posts;
    try {
      await saveContent(window.TechouseContent.snapshot());
    } catch (error) {
      window.TechouseBoot.posts = old;
      throw error;
    }
  }
  document.addEventListener('click', async (event) => {
    if (!event.target.closest('[data-secure-signout]')) return;
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.TechouseAdmin.csrf },
      body: '{}',
    });
    if (response.ok) location.href = '/admin';
  });
  return { request, saveContent, savePosts, unlockSettings, lockSettings, settingsUnlocked: unlockedNow };
})();
