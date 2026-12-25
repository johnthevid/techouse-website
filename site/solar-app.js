/**
 * PHONE SAVINGS CALCULATOR (600px and narrower). Dex chose "option A" on 19 Dec 2026: on phones the
 * calculator opens full screen and works like an app, one question per screen: property, bill,
 * when electricity is used, how much solar should cover, then the estimate. The inline planner
 * (solar-journey.js, experience.js, divisions.js) stays in the page, hidden on phones, and stays the
 * one source for the inquiry hand-off: "Talk to us" copies the answers into it and presses its button.
 * Desktop and tablet keep the inline planner unchanged.
 */
window.TechouseSolarApp = (() => {
  const PHONE = '(max-width: 600px)';
  const icon = (name, cls) => window.TechouseIcons?.icon(name, cls) || '';
  const currency = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  const peso = (n) => currency.format(n);
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN = 500;
  const MAX = 5000000;
  const STEPS = 4;
  const PROPERTY = [
    ['Residential', 'home', 'Home', 'House, condo or apartment'],
    ['Commercial', 'storefront', 'Business', 'Shop, office, school or clinic'],
    ['Industrial', 'factory', 'Industrial', 'Factory, warehouse or plant'],
  ];
  const USAGE = [
    ['25', 'light_mode', 'Mostly daytime', 'Shop hours, home office'],
    ['50', 'routine', 'Day and night', 'Spread through the day'],
    ['75', 'dark_mode', 'Mostly at night', 'Aircon and lights after dark'],
  ];
  const COVERAGE = [
    ['50', 'power', 'Just the essentials', 'Lights, fans, fridge, Wi‑Fi'],
    ['80', 'electric_bolt', 'Essentials and more', 'Plus aircon and appliances'],
    ['95', 'home', 'Most of my bill', 'Solar as your main power'],
  ];
  const QUICK = [3000, 5000, 8000, 12000, 20000, 50000];

  // Answers live in memory for the visit, like the inline planner's: reopening resumes them.
  let answers = { sector: '', bill: '', nightShare: '', offset: '', scenario: '', rate: '', panel: '' };
  let step = 1;
  let dialog = null;
  let lastCounted = '';
  let afterClose = null;
  let controller = null;

  const host = () => document.querySelector('#solar-estimator');
  const phone = () => matchMedia(PHONE).matches;
  const billValue = () => Number(String(answers.bill).replace(/\D/g, ''));
  const billValid = () => billValue() >= MIN && billValue() <= MAX;
  const done = () => answers.sector && billValid() && answers.nightShare && answers.offset;

  function estimate() {
    const form = host();
    const values = {
      sector: answers.sector,
      bill: String(billValue()),
      nightShare: answers.nightShare,
      offset: answers.offset,
      rate: answers.rate || form?.elements.rate.value || '16',
      panel: answers.panel || form?.elements.panel.value || 'topcon',
      scenario: answers.scenario,
    };
    const result = window.TechouseSolar.calculateEstimate(values);
    const recommended = window.TechouseSolar.recommendedScenario(result.segment, result.nightShare);
    return { values, result, recommended, chosen: result.chosen };
  }

  // ---- Screens ----
  const choiceRows = (name, rows, tag) =>
    `<div class="solar-app-choices" role="radiogroup" aria-labelledby="solar-app-title">${rows
      .map(
        ([value, symbol, title, hint]) =>
          `<button type="button" role="radio" aria-checked="${answers[name] === value}" data-choice="${name}" value="${value}">${icon(symbol)}<span><strong>${title}</strong><small>${hint}</small>${tag?.[0] === value ? `<em>${tag[1]}</em>` : ''}</span></button>`,
      )
      .join('')}</div>`;
  function screen() {
    if (step === 1)
      return `<h2 id="solar-app-title" tabindex="-1">What type of property is this for?</h2>${choiceRows('sector', PROPERTY)}`;
    if (step === 2)
      return `<h2 id="solar-app-title" tabindex="-1">How much is your monthly electricity bill?</h2><label class="solar-app-bill">Amount from a recent bill<span><span aria-hidden="true">₱</span><input name="solar-app-bill" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder="Enter amount" value="${billValue() ? billValue().toLocaleString('en-PH') : ''}" aria-describedby="solar-app-bill-note"></span></label><p class="solar-app-error" role="alert" hidden></p><div class="solar-app-quick"><span>Or tap a close amount</span><div>${QUICK.map((n) => `<button type="button" data-quick="${n}" aria-pressed="${billValue() === n}">${peso(n)}${n === QUICK.at(-1) ? '+' : ''}</button>`).join('')}</div></div><p class="solar-app-note" id="solar-app-bill-note">Round numbers are fine. Any recent bill works.</p>`;
    if (step === 3) {
      const home = answers.sector === 'Residential';
      return `<h2 id="solar-app-title" tabindex="-1">When do you use the most electricity?</h2><p class="solar-app-lead">Tap one to continue.</p>${choiceRows('nightShare', USAGE, home ? ['50', 'Most homes'] : ['25', 'Most businesses'])}`;
    }
    if (step === 4)
      return `<h2 id="solar-app-title" tabindex="-1">How much of your bill should solar take on?</h2><p class="solar-app-lead">Tap one to see your estimate.</p>${choiceRows('offset', COVERAGE, ['80', 'Suggested'])}`;
    return results();
  }
  function results() {
    const { values, result, recommended, chosen } = estimate();
    if (!chosen) return '<h2 id="solar-app-title" tabindex="-1">Please check your answers.</h2>';
    answers.scenario = chosen.id;
    const monthly = Math.round(chosen.savings);
    const share = Math.round((chosen.savings / billValue()) * 100);
    const setups = result.scenarios
      .map(
        (s) =>
          `<button type="button" role="radio" aria-checked="${s.id === chosen.id}" data-scenario="${s.id}"><span><strong>${s.title}</strong>${s.id === recommended ? '<em>Recommended</em>' : ''}</span><b>${peso(Math.round(s.savings))}</b></button>`,
      )
      .join('');
    const lines = chosen.lines.map((l) => `<li><span>${l.shownQty ?? l.qty} ×</span> ${l.label}</li>`).join('');
    return `<div class="solar-app-total"><span>You could save about</span><h2 id="solar-app-title" tabindex="-1" aria-label="${peso(monthly)} a month">${peso(monthly)}<small> a month</small></h2><p>About ${peso(monthly * 12)} a year · about ${share}% of your bill</p></div><div class="solar-app-setups"><span id="solar-app-setup-label">Choose a setup</span><div role="radiogroup" aria-labelledby="solar-app-setup-label">${setups}</div><p>${chosen.id === recommended ? 'Matches how you use electricity. ' : ''}${chosen.summary}</p></div><div class="solar-app-more"><details><summary>What’s included${icon('expand_more')}</summary><ul>${lines}</ul></details><details><summary>System size and electricity rate${icon('expand_more')}</summary><dl><div><dt>Solar capacity</dt><dd>${chosen.kwp.toFixed(2)} kWp${chosen.batteryKwh ? ` + ${+chosen.batteryKwh.toFixed(2)} kWh storage` : ''}</dd></div><div><dt>Panel area</dt><dd>About ${Math.ceil(chosen.panels * 2.7)} m²</dd></div><div><dt>Generation</dt><dd>About ${Math.round(chosen.generation)} kWh a month</dd></div></dl><label>Electricity rate (₱ per kWh)<input name="solar-app-rate" type="number" inputmode="decimal" min="1" max="100" step="0.01" value="${+Number(values.rate).toFixed(4)}"></label><label>Panel technology<select name="solar-app-panel"><option value="topcon"${values.panel === 'topcon' ? ' selected' : ''}>620 W TOPCon</option><option value="bc"${values.panel === 'bc' ? ' selected' : ''}>660 W back-contact (BC)</option></select></label></details><details><summary>How we estimate${icon('expand_more')}</summary><p>Sized from your bill with 4.5 peak sun hours a day, 20% system losses and 30 days a month. Savings are the energy each setup produces at your electricity rate, up to the share of your bill you chose, used on site with no export credits.</p><p>Roof, shade, permits, electrical upgrades, actual tariffs and battery sizing are checked on a site visit. Our team prices the system after that visit.</p></details></div><p class="solar-app-note">Planning estimate only, not a quote or a savings guarantee.</p>`;
  }

  function render(focus = true, direction = 0) {
    const body = dialog.querySelector('.solar-app-body');
    const result = step > STEPS;
    dialog.dataset.step = String(step);
    dialog.querySelector('[data-app-step]').textContent = result ? '' : `${step} of ${STEPS}`;
    dialog.querySelector('.solar-app-title').textContent = result ? 'Your estimate' : 'Savings calculator';
    dialog.querySelector('[data-app-back]').hidden = step === 1;
    dialog.querySelector('[data-app-edit]').hidden = !result;
    dialog.querySelectorAll('.solar-app-progress i').forEach((bar, i) =>
      bar.classList.toggle('is-on', result || i < step),
    );
    dialog.querySelector('.solar-app-progress').hidden = result;
    dialog.querySelector('[data-app-next]').hidden = step !== 2;
    dialog.querySelector('.solar-app-actions').hidden = !result;
    body.innerHTML = `<div class="solar-app-screen">${screen()}</div>`;
    body.scrollTop = 0;
    if (result) {
      const key = JSON.stringify(answers);
      if (key !== lastCounted) window.TechouseAnalytics?.event('estimate');
      lastCounted = key;
    }
    if (direction && !calm())
      body.firstElementChild.animate(
        [
          { opacity: 0, transform: `translateX(${direction * 24}px)` },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 240, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
    if (focus) body.querySelector('#solar-app-title')?.focus({ preventScroll: true });
  }
  function go(next) {
    const direction = next > step ? 1 : -1;
    step = Math.max(1, Math.min(STEPS + 1, next));
    render(true, direction);
  }
  function showBillError() {
    const error = dialog.querySelector('.solar-app-error');
    const input = dialog.querySelector('[name="solar-app-bill"]');
    error.textContent = billValue()
      ? `Enter a monthly bill from ${peso(MIN)} to ${peso(MAX)}.`
      : 'Enter your monthly electricity bill.';
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
  function next() {
    if (step === 2 && !billValid()) return showBillError();
    go(step + 1);
  }

  // ---- Dialog ----
  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'solar-app';
    dialog.setAttribute('aria-labelledby', 'solar-app-heading');
    const contact = window.TechouseContent?.contact?.() || {};
    dialog.innerHTML = `<header class="solar-app-bar"><button type="button" data-app-back aria-label="Previous question">${icon('arrow_back')}</button><h1 class="solar-app-title" id="solar-app-heading">Savings calculator</h1><span data-app-step></span><button type="button" data-app-edit>Edit answers</button><button type="button" data-app-close aria-label="Close the calculator">${icon('close')}</button></header><div class="solar-app-progress" aria-hidden="true">${'<i></i>'.repeat(STEPS)}</div><div class="solar-app-body"></div><footer class="solar-app-footer"><button type="button" class="solar-app-primary" data-app-next>Next${icon('arrow_forward')}</button><div class="solar-app-actions"><a class="solar-app-call" href="${contact.tel || 'tel:'}" aria-label="Call Techouse${contact.phone ? ' at ' + contact.phone : ''}">${icon('call')}</a><button type="button" class="solar-app-primary" data-app-talk>Talk to us about this${icon('arrow_outward')}</button></div></footer>`;
    document.body.append(dialog);
    dialog.addEventListener('click', onClick);
    dialog.addEventListener('input', onInput);
    dialog.addEventListener('change', onChange);
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.name === 'solar-app-bill') {
        e.preventDefault();
        next();
      }
    });
    // Escape and the Android back gesture: one question back, or close from the first.
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      back();
    });
  }
  function onClick(e) {
    const t = e.target;
    const choice = t.closest('[data-choice]');
    if (choice) {
      answers[choice.dataset.choice] = choice.value;
      if (choice.dataset.choice === 'sector') answers.scenario = '';
      choice.parentElement
        .querySelectorAll('[role="radio"]')
        .forEach((b) => b.setAttribute('aria-checked', String(b === choice)));
      // A short pause shows the pressed answer before the next question slides in.
      setTimeout(() => dialog.open && go(step + 1), calm() ? 0 : 160);
      return;
    }
    const quick = t.closest('[data-quick]');
    if (quick) {
      answers.bill = quick.dataset.quick;
      const input = dialog.querySelector('[name="solar-app-bill"]');
      input.value = Number(answers.bill).toLocaleString('en-PH');
      input.removeAttribute('aria-invalid');
      dialog.querySelector('.solar-app-error').hidden = true;
      dialog
        .querySelectorAll('[data-quick]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === quick)));
      return;
    }
    const setup = t.closest('[data-scenario]');
    if (setup) {
      answers.scenario = setup.dataset.scenario;
      refreshResults();
      return;
    }
    if (t.closest('[data-app-next]')) next();
    else if (t.closest('[data-app-back]')) back();
    else if (t.closest('[data-app-edit]')) go(1);
    else if (t.closest('[data-app-close]')) close();
    else if (t.closest('[data-app-talk]')) talk();
  }
  function onInput(e) {
    if (e.target.name === 'solar-app-bill') {
      const digits = e.target.value.replace(/\D/g, '').slice(0, 7);
      answers.bill = digits;
      e.target.value = digits ? Number(digits).toLocaleString('en-PH') : '';
      e.target.removeAttribute('aria-invalid');
      dialog.querySelector('.solar-app-error').hidden = true;
      dialog
        .querySelectorAll('[data-quick]')
        .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.quick) === billValue())));
    }
  }
  function onChange(e) {
    if (e.target.name === 'solar-app-rate' && e.target.validity.valid && Number(e.target.value) > 0) {
      answers.rate = e.target.value;
      refreshResults();
    } else if (e.target.name === 'solar-app-panel') {
      answers.panel = e.target.value;
      refreshResults();
    }
  }
  // Keep open disclosures open while the figures change.
  function refreshResults() {
    const body = dialog.querySelector('.solar-app-body');
    const open = [...body.querySelectorAll('details')].map((d) => d.open);
    const scroll = body.scrollTop;
    body.firstElementChild.innerHTML = results();
    body.querySelectorAll('details').forEach((d, i) => (d.open = open[i]));
    body.scrollTop = scroll;
    body.querySelector(`[data-scenario="${answers.scenario}"]`)?.focus({ preventScroll: true });
  }

  // One history step while open, so the phone's Back button walks back through the questions.
  function open(at) {
    if (!dialog) build();
    if (dialog.open) return;
    step = at || (done() ? STEPS + 1 : answers.sector ? 2 : 1);
    document.documentElement.classList.add('solar-app-open');
    dialog.showModal();
    render();
    history.pushState({ ...(history.state || {}), techouseSolarApp: true }, '');
    if (!calm())
      dialog.animate(
        [
          { opacity: 0, transform: 'translateY(32px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
  }
  function back() {
    if (step > 1) go(step - 1);
    else close();
  }
  function close(then) {
    if (!dialog?.open) return then?.();
    afterClose = then || null;
    dialog.close();
    document.documentElement.classList.remove('solar-app-open');
    syncLaunch();
    if (history.state?.techouseSolarApp) history.back();
    else finishClose();
  }
  function finishClose() {
    const then = afterClose;
    afterClose = null;
    // After the browser has restored this page's scroll for the Back step, so the next page
    // still opens at its top.
    if (then) setTimeout(then, 50);
  }
  function onPopState() {
    if (dialog?.open) {
      // Back inside the calculator: previous question, and stay one step deep in history.
      if (step > 1) {
        go(step - 1);
        history.pushState({ ...(history.state || {}), techouseSolarApp: true }, '');
      } else {
        dialog.close();
        document.documentElement.classList.remove('solar-app-open');
        syncLaunch();
      }
    } else finishClose();
  }

  // "Talk to us": the inline planner builds the hand-off exactly as it does on desktop.
  function talk() {
    const form = host();
    const discovery = document.querySelector('#solar-discovery');
    if (!form || !discovery || !done()) return;
    const sector = discovery.querySelector(`[name="sector"][value="${answers.sector}"]`);
    if (sector) {
      sector.checked = true;
      discovery.dispatchEvent(new Event('change'));
    }
    form.elements.bill.value = String(billValue());
    if (answers.rate) form.elements.rate.value = answers.rate;
    if (answers.panel) form.elements.panel.value = answers.panel;
    form.querySelector(`[name="nightShare"][value="${answers.nightShare}"]`).checked = true;
    form.querySelector(`[name="offset"][value="${answers.offset}"]`).checked = true;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    const scenario = form.querySelector(`[name="scenario"][value="${answers.scenario}"]`);
    if (scenario) {
      scenario.checked = true;
      scenario.dispatchEvent(new Event('change', { bubbles: true }));
    }
    close(() => document.querySelector('#solar-estimate-inquiry')?.click());
  }

  // ---- On the page: a launch card in place of the inline planner on phones ----
  function syncLaunch() {
    const card = document.querySelector('.solar-app-launch');
    if (!card) return;
    const resume = done();
    card
      .querySelectorAll('[data-app-type]')
      .forEach((type) =>
        type.setAttribute(
          'aria-pressed',
          String(type.dataset.appType === (answers.sector || PROPERTY[0][0])),
        ),
      );
    let saved = '';
    if (resume) {
      const { chosen } = estimate();
      if (chosen) saved = peso(Math.round(chosen.savings));
    }
    card.querySelector('[data-app-resume]').hidden = !saved;
    card.querySelector('[data-app-saved]').textContent = saved;
    card.querySelector('[data-app-open] span').textContent = saved ? 'See my estimate' : 'Continue';
    card.querySelector('[data-app-restart]').hidden = !saved;
  }
  function mount() {
    controller?.abort();
    const start = document.querySelector('#solar-start');
    if (!start || !host() || !window.TechouseSolar?.calculateEstimate) return;
    controller = new AbortController();
    const options = { signal: controller.signal };
    if (dialog && !dialog.isConnected) dialog = null;
    if (!answers.rate) answers.rate = host().elements.rate.value;
    start.classList.add('has-solar-app');
    const card = document.createElement('div');
    card.className = 'solar-app-launch';
    card.innerHTML = `<h2>How much could you save?</h2><p class="solar-app-launch-lead" id="solar-app-launch-lead">4 quick questions, about a minute. What type of property is this for?</p><div class="solar-app-launch-types" role="group" aria-labelledby="solar-app-launch-lead">${PROPERTY.map(([value, symbol, title]) => `<button type="button" data-app-type="${value}" aria-pressed="false">${icon(symbol)}<span>${title}</span></button>`).join('')}</div><p class="solar-app-launch-saved" data-app-resume hidden>Your last estimate: <b data-app-saved></b> a month</p><button type="button" class="solar-app-primary pd-gold" data-app-open><span>Continue</span>${icon('arrow_forward')}</button><button type="button" class="solar-app-restart" data-app-restart hidden>Start over</button>`;
    start.querySelector('.solar-planning-pages').before(card);
    card.querySelectorAll('[data-app-type]').forEach((type) =>
      type.addEventListener(
        'click',
        () => {
          if (answers.sector !== type.dataset.appType) answers.scenario = '';
          answers.sector = type.dataset.appType;
          syncLaunch();
        },
        options,
      ),
    );
    // The property is answered on the card, so the calculator opens on the bill.
    card.querySelector('[data-app-open]').addEventListener(
      'click',
      () => {
        answers.sector ||= PROPERTY[0][0];
        open();
      },
      options,
    );
    card.querySelector('[data-app-restart]').addEventListener(
      'click',
      () => {
        answers = { ...answers, sector: '', bill: '', nightShare: '', offset: '', scenario: '' };
        open(1);
      },
      options,
    );
    syncLaunch();
    // The cover's "Let's find your solar savings" opens the calculator straight away on phones.
    document.addEventListener(
      'click',
      (e) => {
        const link = e.target.closest('.cover-copy [data-scroll="solar-start"]');
        if (!link || !phone()) return;
        e.preventDefault();
        e.stopPropagation();
        open();
      },
      { ...options, capture: true },
    );
    window.addEventListener('popstate', onPopState, options);
    // Turning a phone or widening a window past 600px returns to the inline planner.
    matchMedia(PHONE).addEventListener('change', (e) => !e.matches && close(), options);
  }
  return { mount, open, close };
})();
