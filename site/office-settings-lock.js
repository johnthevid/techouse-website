/**
 * Company settings (contact details, booking page and map keys) are read-only until staff confirm
 * their password. Unlocking lasts ten minutes or until the next save, then the fields lock again.
 * When the ten minutes run out, typed changes stay in the locked fields until staff unlock and save.
 * The server refuses changes to these settings without the unlock, so this is not only cosmetic.
 */
window.TechouseSettingsLock = (() => {
  let timer;
  const enabled = () => Boolean(window.TechouseAdmin && window.TechousePlatform?.unlockSettings);
  // Only a system administrator may change these; staff can read them. The server enforces it.
  const staffOnly = () => window.TechouseAdmin?.role === 'staff';
  // Markup for a locked group. `fields` is the inner HTML; `what` names it for screen readers.
  function wrap(fields, what) {
    const locked = enabled();
    if (locked && staffOnly())
      return `<div class="settings-lock" data-locked="true"><p class="settings-lock-state">${icon('lock')}<span>Only a system administrator can change these.</span></p></div><fieldset class="settings-lock-fields" data-what="${what}" disabled>${fields}</fieldset>`;
    return `<div class="settings-lock" data-settings-lock data-locked="${locked}"${locked ? '' : ' hidden'}><p class="settings-lock-state">${icon('lock')}<span aria-live="polite">${locked ? `${what} are locked. Editing needs your password.` : ''}</span></p><button type="button" class="button outline small" data-settings-unlock aria-label="Edit ${what.toLowerCase()}">Edit</button><button type="button" class="button outline small" data-settings-relock hidden>Cancel editing</button></div><fieldset class="settings-lock-fields" data-sensitive-fields data-what="${what}"${locked ? ' disabled' : ''}>${fields}</fieldset>`;
  }
  const icon = (name) => window.TechouseIcons?.icon(name) || '';
  const groups = () => [...document.querySelectorAll('[data-sensitive-fields]')];
  const values = (fields) =>
    JSON.stringify([...fields.querySelectorAll('[name]')].map((input) => [input.name, input.value]));
  const changed = (fields) => Boolean(fields.dataset.saved && fields.dataset.saved !== values(fields));
  function setLocked(locked, { restore = false, expired = false } = {}) {
    for (const fields of groups()) {
      const bar = fields.previousElementSibling;
      if (!bar?.matches('[data-settings-lock]')) continue;
      if (locked && restore && fields.dataset.saved)
        for (const [name, value] of JSON.parse(fields.dataset.saved)) {
          const input = fields.querySelector(`[name="${CSS.escape(name)}"]`);
          if (input) input.value = value;
        }
      const waiting = locked && expired && changed(fields);
      // Unlocking again after time ran out: Cancel still goes back to what was saved.
      if (!locked && !fields.dataset.waiting) fields.dataset.saved = values(fields);
      if (waiting) fields.dataset.waiting = 'true';
      else if (locked) delete fields.dataset.waiting;
      fields.disabled = locked;
      bar.dataset.locked = String(locked);
      bar.querySelector('[data-settings-unlock]').hidden = !locked;
      bar.querySelector('[data-settings-relock]').hidden = locked;
      bar.querySelector('.settings-lock-state span').textContent = waiting
        ? 'Your 10 minutes are up. Your changes are still here, but not saved. Choose Edit and enter your password to go on.'
        : locked
        ? `${fields.dataset.what} are locked. Editing needs your password.`
        : 'Unlocked for 10 minutes. Saving locks them again.';
      fields.closest('form')?.querySelectorAll('[data-sensitive-save]').forEach((b) => (b.hidden = locked));
      // Let the customizer and leave guard notice restored values.
      if (restore) fields.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function lock(options = {}) {
    clearTimeout(timer);
    window.TechousePlatform?.lockSettings?.();
    if (enabled()) setLocked(true, options);
  }
  function dialog() {
    let modal = document.querySelector('#settings-unlock-dialog');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'settings-unlock-dialog';
      modal.className = 'office-dialog';
      modal.setAttribute('aria-labelledby', 'settings-unlock-title');
      document.body.append(modal);
    }
    modal.innerHTML = `<form method="dialog" data-settings-unlock-form><div class="office-dialog-heading"><div><h2 id="settings-unlock-title">Confirm it’s you</h2></div></div><p>These settings change how customers reach Techouse. Enter your sign-in password to edit them.</p><div class="field"><label for="settings-unlock-password">Password</label><input id="settings-unlock-password" name="password" type="password" autocomplete="current-password" required maxlength="256"></div><p class="settings-unlock-error" role="alert"></p><div class="office-dialog-actions"><button type="button" class="button outline" data-settings-unlock-cancel>Cancel</button><button type="submit" class="button">Unlock</button></div></form>`;
    return modal;
  }
  function ask() {
    const modal = dialog();
    const form = modal.querySelector('form');
    const error = modal.querySelector('.settings-unlock-error');
    modal.querySelector('[data-settings-unlock-cancel]').onclick = () => modal.close();
    form.onsubmit = async (event) => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      error.textContent = '';
      try {
        const { expires } = await window.TechousePlatform.unlockSettings(form.elements.password.value);
        modal.close();
        setLocked(false);
        clearTimeout(timer);
        timer = setTimeout(() => lock({ expired: true }), Math.max(0, expires - Date.now()));
        document.querySelector('[data-sensitive-fields] input')?.focus();
      } catch (problem) {
        error.textContent = problem.message;
        form.elements.password.select();
      } finally {
        submit.disabled = false;
      }
    };
    modal.showModal();
    form.elements.password.focus();
  }
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-settings-unlock]')) ask();
    if (
      event.target.closest('[data-settings-relock]') &&
      (!groups().some(changed) || confirm('Discard the changes you made to these settings?'))
    )
      lock({ restore: true });
  });
  // Leaving the page locks the settings again.
  window.addEventListener('hashchange', () => lock());
  return { wrap, lock, enabled };
})();
