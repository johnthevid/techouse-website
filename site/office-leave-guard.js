/**
 * Unsaved-change protection for back-office forms that save on their own: Contact details, Bug
 * report, the post editor and inquiry team notes. Leaving with edits (another office page, another
 * inquiry, reload or close) asks first and offers Save, Discard or Keep editing, matching the
 * customizer, project and product editors, which keep their own guards.
 */
window.TechouseLeaveGuard = (() => {
  const FORMS = '#office-contact-form, #office-bug-report, #post-form, form[data-inquiry-note]';
  const LABELS = {
    'office-contact-form': 'contact details',
    'office-bug-report': 'bug report',
    'post-form': 'update',
  };
  const baselines = new WeakMap();
  let leaving = false;
  const snapshot = (form) =>
    JSON.stringify(
      [...form.elements]
        .filter((el) => el.name && !['submit', 'button', 'reset'].includes(el.type))
        .map((el) => [
          el.name,
          el.type === 'file'
            ? el.files?.length || 0
            : el.type === 'checkbox' || el.type === 'radio'
              ? el.checked
              : el.value,
        ]),
    );
  // The saved state is taken before the first edit: when a field first gets focus or input.
  const remember = (event) => {
    const form = event.target.closest?.(FORMS);
    if (form && !baselines.has(form)) baselines.set(form, snapshot(form));
  };
  document.addEventListener('focusin', remember, true);
  document.addEventListener('pointerdown', remember, true);
  const isDirty = (form) =>
    form.isConnected && baselines.has(form) && snapshot(form) !== baselines.get(form);
  const dirtyForm = () => [...document.querySelectorAll(FORMS)].find(isDirty);
  function markSaved(form) {
    if (form) baselines.set(form, snapshot(form));
  }
  // A successful send that clears the form (Bug report) also counts as saved.
  document.addEventListener('reset', (event) => {
    if (event.target.matches?.(FORMS)) setTimeout(() => markSaved(event.target));
  });

  function dialog() {
    let modal = document.querySelector('#leave-guard-dialog');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'leave-guard-dialog';
      modal.className = 'office-dialog';
      modal.setAttribute('aria-labelledby', 'leave-guard-title');
      document.body.append(modal);
    }
    return modal;
  }
  function ask(form, go) {
    const what = form.matches('[data-inquiry-note]') ? 'team note' : LABELS[form.id] || 'changes';
    const modal = dialog();
    modal.innerHTML = `<div class="office-dialog-heading"><div><h2 id="leave-guard-title">Save your ${what} before leaving?</h2></div></div><p>You have changes that are not saved yet. Save them, discard them, or keep editing.</p><p class="leave-guard-status" role="status" aria-live="polite"></p><div class="office-dialog-actions"><button type="button" class="button outline" data-leave-keep>Keep editing</button><button type="button" class="button outline" data-leave-discard>Discard changes</button><button type="button" class="button" data-leave-save>Save changes</button></div>`;
    modal.onclick = async (event) => {
      if (event.target.closest('[data-leave-keep]')) return modal.close();
      if (event.target.closest('[data-leave-discard]')) {
        modal.close();
        markSaved(form);
        return go();
      }
      if (!event.target.closest('[data-leave-save]')) return;
      const status = modal.querySelector('.leave-guard-status');
      if (!form.checkValidity()) {
        modal.close();
        form.reportValidity();
        return;
      }
      modal.querySelectorAll('button').forEach((button) => (button.disabled = true));
      status.textContent = 'Saving…';
      // Each form keeps its own save; the guard only presses it and waits for it to finish.
      const before = snapshot(form);
      form.requestSubmit(
        // form.elements also finds buttons on the view, outside the form.
        [...form.elements].find((el) => el.matches('[data-leave-save-button]')) || undefined,
      );
      const saved = await waitForSave(form, before);
      if (saved) {
        modal.close();
        return go();
      }
      status.textContent =
        form.querySelector('[role="status"]')?.textContent ||
        document.querySelector('.ix-save-state')?.textContent ||
        'The changes could not be saved. Try again, or keep editing.';
      modal.querySelectorAll('button').forEach((button) => (button.disabled = false));
    };
    modal.addEventListener('cancel', () => modal.close(), { once: true });
    modal.showModal();
    modal.querySelector('[data-leave-keep]').focus();
  }
  // Saved when the form left the page, was cleared, or reports success in its status line.
  async function waitForSave(form, before) {
    const ok = /saved|accepted|published/i;
    for (let i = 0; i < 80; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (!form.isConnected || !isDirty(form)) return true;
      const status = (
        form.querySelector('[role="status"]') || document.querySelector('.ix-save-state')
      )?.textContent;
      if (status && ok.test(status) && snapshot(form) === before) {
        markSaved(form);
        return true;
      }
      if (status && /fail|could not|error|invalid|check|choose|add /i.test(status) && i > 2)
        return false;
    }
    return false;
  }

  window.addEventListener(
    'hashchange',
    (event) => {
      if (leaving) return;
      const form = dirtyForm();
      if (!form) return;
      event.stopImmediatePropagation();
      const target = location.href;
      history.replaceState(null, '', event.oldURL);
      ask(form, () => {
        leaving = true;
        location.href = target;
        setTimeout(() => (leaving = false));
      });
    },
    true,
  );
  window.addEventListener('beforeunload', (event) => {
    if (!dirtyForm()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  return { markSaved, isDirty: () => Boolean(dirtyForm()) };
})();
