/**
 * Phones (600px and narrower): the inquiry form is split into three short steps, like the partner
 * application: About you, Your project, Details. Each step checks its own fields before moving
 * on, and the last step carries the Send button. Wider screens keep the single-page form.
 *
 * Nothing is moved out of the form or renamed, so the pin, the division questions and sending
 * work exactly as before; fields outside the current step are only hidden.
 */
(() => {
  const STAGES = [
    ['You', 'About you'],
    ['Project', 'Your project'],
    ['Details', 'Project details'],
  ];
  const ABOUT = ['name', 'company', 'email', 'phone'];
  const phone = matchMedia('(max-width: 600px)');
  const icon = (name) => window.TechouseIcons?.icon(name) || '';

  // "Prefer to talk?": the phone number and email as two large cards. They copy the links beside
  // the form, so they follow the contact details set in the back office.
  function contactCards(aside) {
    if (!aside) return null;
    const cards = document.createElement('div');
    cards.className = 'inquiry-talk';
    const heading = document.createElement('h2');
    heading.textContent = 'Prefer to talk?';
    cards.append(heading);
    for (const [scheme, name, text] of [
      ['tel:', 'call', 'Call the team directly.'],
      ['mailto:', 'mail', 'Send plans, photos or a short brief.'],
    ]) {
      const link = aside.querySelector(`a[href^="${scheme}"]`);
      if (!link) continue;
      const card = document.createElement('a');
      card.href = link.getAttribute('href');
      card.innerHTML = `<i aria-hidden="true">${icon(name)}</i><span><b></b><small>${text}</small></span>${icon('arrow_forward')}`;
      card.querySelector('b').textContent = link.textContent;
      cards.append(card);
    }
    return { aside, cards };
  }

  function mount(form) {
    const area = form?.closest('#inquiry-form-area');
    const grid = form?.querySelector('.field-grid');
    const submit = form?.querySelector('.form-actions button[type="submit"]');
    if (!area || !grid || !submit || area.querySelector('.inquiry-steps')) return;

    const marks = document.createElement('ol');
    marks.className = 'partner-apply-steps inquiry-steps';
    marks.setAttribute('aria-label', 'Inquiry progress');
    marks.innerHTML = STAGES.map(([name], i) => `<li><span>${i + 1}</span>${name}</li>`).join('');
    const title = document.createElement('h3');
    title.className = 'inquiry-step-title';
    title.tabIndex = -1;
    const actions = document.createElement('div');
    actions.className = 'partner-apply-actions inquiry-step-actions';
    actions.innerHTML = `<button type="button" class="partner-apply-back" aria-label="Back">${icon('arrow_back')}<span>Back</span></button><button type="button" class="button" data-inquiry-next>Continue ${icon('arrow_forward')}</button>`;
    const talk = contactCards(area.parentElement.querySelector('.contact-aside'));
    const [back, next] = actions.children;
    const home = submit.parentElement;
    const last = STAGES.length - 1;
    let current = 0;
    let on = false;

    // Which step a field belongs to: contact details first, the written brief last, and
    // everything about the project (division, location, pin, division questions, size) between.
    const stageOf = (node) => {
      const names = [...node.querySelectorAll('input, select, textarea')].map((el) => el.name);
      if (node.matches?.('input, select, textarea')) names.push(node.name);
      if (names.some((name) => ABOUT.includes(name))) return 0;
      if (names.includes('requirements')) return last;
      return 1;
    };
    const fields = () => [...grid.children];
    const tail = () => [...form.querySelectorAll(':scope > .form-note, :scope > .form-actions')];
    const show = () => {
      fields().forEach((field) => field.classList.toggle('inquiry-step-off', stageOf(field) !== current));
      tail().forEach((node) => node.classList.toggle('inquiry-step-off', current !== last));
      [...marks.children].forEach((mark, i) => {
        mark.classList.toggle('done', i < current);
        if (i === current) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
      });
      title.textContent = STAGES[current][1];
      back.hidden = current === 0;
      next.hidden = current === last;
      submit.hidden = current !== last;
    };
    const go = (index, focus = true) => {
      const direction = index > current ? 1 : -1;
      current = Math.max(0, Math.min(last, index));
      show();
      if (!focus) return;
      const top = area.getBoundingClientRect().top + scrollY - 84;
      scrollTo({ top: Math.max(0, top), behavior: 'instant' });
      title.focus({ preventScroll: true });
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        grid.animate(
          [
            { opacity: 0, transform: `translateX(${direction * 16}px)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' },
        );
    };
    const valid = () =>
      fields()
        .filter((field) => stageOf(field) === current)
        .flatMap((field) => [...field.querySelectorAll('input, select, textarea')])
        .every((el) => el.reportValidity());

    const start = () => {
      on = true;
      area.classList.add('is-stepped');
      area.prepend(marks, title);
      form.append(actions);
      actions.append(submit);
      talk?.aside.append(talk.cards);
      go(0, false);
    };
    const stop = () => {
      on = false;
      area.classList.remove('is-stepped');
      marks.remove();
      title.remove();
      home.prepend(submit);
      actions.remove();
      talk?.cards.remove();
      submit.hidden = false;
      form.querySelectorAll('.inquiry-step-off').forEach((node) => node.classList.remove('inquiry-step-off'));
    };
    const sync = () => {
      if (!form.isConnected) return phone.removeEventListener('change', sync);
      if (phone.matches !== on) (phone.matches ? start : stop)();
    };

    const trail = window.TechouseRouter.steps({
      area,
      form,
      active: () => on,
      current: () => current,
      go,
      complete: (step) =>
        fields()
          .filter((field) => stageOf(field) === step)
          .flatMap((field) => [...field.querySelectorAll('input, select, textarea')])
          .every((el) => el.checkValidity()),
    });
    next.addEventListener('click', () => valid() && trail.forward());
    back.addEventListener('click', trail.back);
    // Enter in a text field moves to the next step instead of sending early.
    form.addEventListener('keydown', (event) => {
      if (!on || event.key !== 'Enter' || current === last) return;
      if (!event.target.matches('input, select')) return;
      event.preventDefault();
      next.click();
    });
    // A field that fails the final check on an earlier step brings that step back into view.
    form.addEventListener(
      'invalid',
      (event) => {
        if (!on) return;
        const field = fields().find((node) => node.contains(event.target));
        if (field && stageOf(field) !== current) go(stageOf(field));
      },
      true,
    );
    // Division questions appear as the division changes; keep them on their own step.
    new MutationObserver(() => on && show()).observe(grid, { childList: true });
    phone.addEventListener('change', sync);
    sync();
  }

  window.TechouseInquirySteps = { mount };
})();
