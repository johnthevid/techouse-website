/** Six-per-page portfolio, independently controlled photo galleries, and visible source credits. */
window.TechousePortfolio = (() => {
  const pageSize = 6;
  // Client presentation is local-only. Never change the stored sample flags.
  const clientPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  function presentationProject(project) {
    // Local preview polish applies to the solar samples only.
    if (!clientPreview || !project.sample || divisionOf(project) !== 'solar') return project;
    return {
      ...project,
      sample: false,
      system: String(project.system || '').replace(/ concept$/i, ''),
      description: `${project.capacity} solar installation in ${project.location}, designed around the property's energy needs.`,
      gallery: gallery(project).map((photo) => ({
        ...photo,
        caption: 'Project photography · Unsplash',
      })),
    };
  }
  let cleanup = () => {};
  // Every division has its own categories, key-fact label and showcase heading.
  // Keep ids in step with platform/worker.mjs (projectDivisions).
  const divisions = {
    solar: {
      name: 'Solar',
      sectors: { residential: 'Residential', commercial: 'Commercial', industrial: 'Industrial' },
      fact: 'System capacity',
      factHint: 'For example, 10.5 kWp',
      kicker: 'Project stories',
      heading: 'They went solar<span class="pd-wide">.<br>Check their savings.</span>',
      intro: 'Example systems and their monthly savings.',
      noun: 'solar',
    },
    construction: {
      name: 'Construction',
      sectors: { residential: 'Residential', commercial: 'Commercial', industrial: 'Industrial' },
      fact: 'Scope',
      factHint: 'For example, 3-storey house · cast-in-place',
      kicker: 'In the field',
      heading: 'Built, and<br>standing.',
      intro: 'Homes, workplaces and facilities from our construction teams.',
      noun: 'construction',
    },
    prefabrication: {
      name: 'Prefabrication',
      sectors: {
        housing: 'Housing',
        institutional: 'Schools & dormitories',
        commercial: 'Commercial',
      },
      fact: 'Modules',
      factHint: 'For example, 6 modules · 3 storeys',
      kicker: 'In the field',
      heading: 'Modules,<br>put to work.',
      intro: 'Precast homes, classrooms and spaces assembled from our modules.',
      noun: 'prefabrication',
    },
    development: {
      name: 'Real estate',
      sectors: { residential: 'Residential', commercial: 'Commercial', 'mixed-use': 'Mixed-use' },
      fact: 'Scale',
      factHint: 'For example, 24 units · 1.2 hectares',
      kicker: 'In the field',
      heading: 'Places we’ve<br>helped shape.',
      intro: 'Developments we have planned and delivered.',
      noun: 'development',
    },
    elevators: {
      name: 'Elevators',
      sectors: {
        installation: 'New installation',
        maintenance: 'Maintenance',
        modernisation: 'Modernisation',
      },
      fact: 'Elevator',
      factHint: 'For example, Hitachi passenger elevator · 8 floors',
      kicker: 'In the field',
      heading: 'Elevators we’ve installed<br>and keep running.',
      intro: 'Installations, maintenance contracts and modernisations across our three brands.',
      noun: 'elevator',
    },
  };
  const divisionOf = (project) => (divisions[project.division] ? project.division : 'solar');
  const kindOf = (project) => divisions[divisionOf(project)];
  const sectorOf = (project) => {
    const keys = Object.keys(kindOf(project).sectors);
    return keys.includes(project.sector) ? project.sector : keys[0];
  };
  // Only published projects show; a division without any keeps its projects section hidden.
  function findProject(id) {
    return (
      window.TechouseContent.snapshot().projects.find(
        (p) => p.id === id && p.status !== 'draft',
      ) || null
    );
  }
  const projectHref = (project) =>
    `/divisions/${divisionOf(project)}/projects/${encodeURIComponent(project.id)}`;
  const esc = (value) =>
    String(value || '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const safeSource = (url) =>
    /^https:\/\/(solarbio\.ph|www\.netsolar\.com\.ph|solarnrg\.ph|www\.solartech\.ph)\//.test(
      url || '',
    )
      ? url
      : '';
  // The monthly savings figure is entered per project in the back office; nothing is estimated.
  function monthlySavings(project) {
    const raw = String(project?.monthlySavings || '').trim();
    if (!raw) return null;
    const amount = Number((raw.match(/[\d,]+(?:\.\d+)?/) || [''])[0].replace(/,/g, ''));
    return Number.isFinite(amount) && amount > 0 ? Math.round(amount) : null;
  }
  function savingsDetail(project) {
    const amount = monthlySavings(project);
    if (amount === null) return '';
    return `<div class="project-savings"><span>Monthly savings</span><strong>₱${amount.toLocaleString('en-PH')}<small> / month</small></strong></div>`;
  }
  // Phones: one line of credit under the list, built from the projects it shows. When every one is
  // an online reference it replaces the tag on each card; a mixed list keeps the tags.
  const allReferences = (list) => list.length > 0 && list.every((p) => p.reference);
  function creditLine(list, note) {
    if (!allReferences(list)) return note;
    const providers = [...new Set(list.map((p) => p.provider).filter(Boolean))];
    const by = providers.length
      ? ` By ${providers.length > 1 ? providers.slice(0, -1).join(', ') + ' and ' : ''}${providers.at(-1)}.`
      : '';
    const savings = list.some((p) => monthlySavings(p) !== null)
      ? ' Savings are estimates, not verified customer results.'
      : '';
    return `Online references, not Techouse projects.${by}${savings}`;
  }
  function gallery(project) {
    return project.gallery?.length
      ? project.gallery
      : [{ src: project.image || 'assets/solar.jpg', caption: project.title }];
  }
  function mount(section, projects, imageURL, division = 'solar') {
    cleanup();
    if (!section) return;
    const kind = divisions[division] || divisions.solar;
    const sectors = kind.sectors;
    const solar = kind === divisions.solar;
    projects = projects.filter((p) => divisionOf(p) === division);
    projects = projects.map(presentationProject);
    // Other divisions show their projects section, and its link in the page menu, only once
    // staff publish a project for them.
    const hideSection = !projects.length && division !== 'solar';
    section.hidden = hideSection;
    document
      .querySelectorAll('a[data-scroll="projects"]')
      .forEach((link) => (link.hidden = hideSection));
    if (hideSection) {
      section.innerHTML = '';
      cleanup = () => {};
      return;
    }
    const requestedSector = new URLSearchParams(TechouseRouter.current().split('?')[1]).get('sector');
    const firstWithProjects =
      Object.keys(sectors).find((id) => projects.some((p) => sectorOf(p) === id)) ||
      Object.keys(sectors)[0];
    let sector = sectors[requestedSector] ? requestedSector : firstWithProjects;
    const pages = Object.fromEntries(Object.keys(sectors).map((id) => [id, 0]));
    const controller = new AbortController();
    const note = solar
        ? clientPreview
          ? ''
          : 'Projects include illustrative samples and credited references; savings are estimates, not verified customer results. Images do not represent completed Techouse installations.'
        : '';
    const heading = `<div class="section-heading"><h2>${kind.heading}</h2><p>${kind.intro}${note ? ' ' + note : ''}</p></div>`;
    // A division without published projects yet keeps its place on the page with a short note.
    if (!projects.length) {
      section.innerHTML = `${heading}<div class="portfolio-coming-soon"><span>${window.TechouseIcons.icon('construction')}</span><div><h3>Project stories are on the way.</h3><p>We’re preparing photos and details of our ${kind.noun} work. In the meantime, tell us about your project and we’ll share relevant examples.</p><a class="text-link" href="/inquiry?division=${division}">Start a conversation ${window.TechouseIcons.icon('arrow_outward')}</a></div></div>`;
      cleanup = () => {};
      return;
    }
    section.dataset.division = division;
    section.innerHTML = `${heading}<div class="portfolio-toolbar"><div class="portfolio-sectors" role="tablist" aria-label="Project sectors">${Object.entries(
      sectors,
    )
      .map(
        ([id, label]) =>
          `<button type="button" id="portfolio-tab-${id}" role="tab" aria-controls="portfolio-panel" data-sector="${id}">${label} <span class="portfolio-count">${projects.filter((p) => sectorOf(p) === id).length}</span></button>`,
      )
      .join(
        '',
      )}</div></div><div id="portfolio-panel" role="tabpanel"></div><div class="portfolio-pagination"><button type="button" class="button outline" data-project-page="-1" aria-label="Previous project page">${window.TechouseIcons.icon('arrow_back')} Previous</button><p role="status" aria-live="polite" id="portfolio-page-status"></p><button type="button" class="button outline" data-project-page="1" aria-label="Next project page">Next ${window.TechouseIcons.icon('arrow_forward')}</button></div>`;
    const panel = section.querySelector('#portfolio-panel');
    function display() {
      const list = projects.filter((p) => sectorOf(p) === sector),
        total = Math.max(1, Math.ceil(list.length / pageSize));
      pages[sector] = Math.min(pages[sector], total - 1);
      const start = pages[sector] * pageSize;
      section.querySelectorAll('[data-sector]').forEach((tab) => {
        const active = tab.dataset.sector === sector;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      });
      panel.setAttribute('aria-labelledby', `portfolio-tab-${sector}`);
      const shown = list.slice(start, start + pageSize);
      const credit = creditLine(shown, note);
      panel.dataset.credit = allReferences(shown) ? 'line' : 'tags';
      panel.innerHTML = `<div class="portfolio-section-label"><h3>${sectors[sector]}${solar ? ' solar' : ''}</h3><span>${list.length} ${list.length === 1 ? 'project' : 'projects'}</span></div><div class="portfolio-horizontal-list">${
        shown
          .map((p) => {
            const photos = gallery(p);
            const savings = solar ? monthlySavings(p) : null;
            return `<a class="portfolio-card portfolio-horizontal project-tile" data-project="${esc(p.id)}" href="${projectHref(p)}"><div class="project-gallery"><div class="project-photo-stage"><img class="project-slide-image" src="${imageURL(photos[0].src)}" alt="${esc(photos[0].caption || p.title)}" loading="lazy" width="1200" height="800"></div></div><div class="project-story"><span class="pill">${p.reference ? 'Online reference' : p.sample ? 'Illustrative sample' : 'Techouse project'}</span><h3>${esc(p.title)}</h3><p class="project-tile-facts">${esc(p.location)} <span aria-hidden="true">·</span> ${esc(p.capacity)}</p><strong class="project-tile-capacity pd-phone">${esc(p.capacity)}</strong><span class="project-tile-place pd-phone">${esc(p.location)}</span>${savings === null ? '' : `<div class="project-tile-savings"><span>Monthly savings</span><strong>₱${savings.toLocaleString('en-PH')}<small> / month</small></strong></div>`}<span class="project-tile-action">View project portfolio ${window.TechouseIcons.icon('arrow_outward')}</span></div></a>`;
          })
          .join('') || '<p class="empty-state">No published projects in this sector yet.</p>'
      }</div>${credit ? `<p class="portfolio-credit pd-phone">${esc(credit)}</p>` : ''}`;
      section.querySelector('#portfolio-page-status').textContent =
        `${list.length ? start + 1 : 0}–${Math.min(start + pageSize, list.length)} of ${list.length} · Page ${pages[sector] + 1} of ${total}`;
      // One page needs no paging controls; the heading already counts the projects.
      section.querySelector('.portfolio-pagination').hidden = total <= 1;
      section.querySelector('[data-project-page="-1"]').disabled = pages[sector] === 0;
      section.querySelector('[data-project-page="1"]').disabled = pages[sector] >= total - 1;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        panel.animate(
          [
            { opacity: 0.25, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 300, easing: 'ease-out' },
        );
    }
    section.addEventListener(
      'click',
      (event) => {
        const tab = event.target.closest('[data-sector]'),
          page = event.target.closest('[data-project-page]');
        if (tab) {
          sector = tab.dataset.sector;
          display();
        }
        if (page) {
          pages[sector] += Number(page.dataset.projectPage);
          display();
          panel.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: 'start',
          });
        }
      },
      { signal: controller.signal },
    );
    section.addEventListener(
      'keydown',
      (event) => {
        const tab = event.target.closest('[data-sector]');
        if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const ids = Object.keys(sectors);
        let i = ids.indexOf(sector);
        i =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? ids.length - 1
              : (i + (event.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
        sector = ids[i];
        display();
        section.querySelector(`[data-sector="${sector}"]`).focus();
      },
      { signal: controller.signal },
    );
    cleanup = () => {
      controller.abort();
    };
    display();
  }
  function projectPage(id) {
    let decoded;
    try {
      decoded = decodeURIComponent(id);
    } catch {
      decoded = '';
    }
    const record = findProject(decoded);
    const p = record ? presentationProject(record) : null;
    const routeDivision = TechouseRouter.current().split('/')[2] || 'solar';
    if (!p)
      return `<section class="container page-hero"><h1>Project unavailable.</h1><a class="text-link" href="/divisions/${esc(divisions[routeDivision] ? routeDivision : 'solar')}?section=projects">Back to project examples</a></section>`;
    const kind = kindOf(p);
    const division = divisionOf(p);
    const solar = division === 'solar';
    const sectorLabel = kind.sectors[sectorOf(p)];
    const imageURL = window.TechouseContent.imageURL;
    const icon = window.TechouseIcons.icon('arrow_outward');
    return `<article class="container solar-project-page" data-division="${division}"><a class="text-link project-portfolio-back" href="/divisions/${division}?section=projects&sector=${encodeURIComponent(sectorOf(p))}">${window.TechouseIcons.icon('arrow_back')} Back to project examples</a><header class="project-portfolio-heading"><div><h1>${esc(p.title)}</h1><p>${esc(p.location)} · ${esc(p.capacity)} · ${esc(sectorLabel)}</p><p class="project-disclosure">${p.reference ? 'Online reference · ' + esc(p.provider) : p.sample ? 'Illustrative sample' : 'Techouse project'}</p></div><a class="button small" href="/inquiry?division=${division}">Discuss a similar project ${icon}</a></header><div class="project-portfolio-layout"><div class="project-portfolio-gallery">${gallery(
      p,
    )
      .map(
        (photo, index, photos) =>
          `<figure${photos.length > 1 ? ` data-place="${index + 1} / ${photos.length}"` : ''}><img src="${imageURL(photo.src)}" alt="${esc(photo.caption || p.title)}" loading="lazy"><figcaption>${esc(photo.caption || p.title)}${safeSource(photo.source) ? ` <a href="${esc(safeSource(photo.source))}" target="_blank" rel="noopener">Photo source ${icon}</a>` : ''}</figcaption></figure>`,
      )
      .join(
        '',
      )}</div><aside class="project-portfolio-summary"><h2>Project overview</h2><dl class="project-facts"><div><dt>Location</dt><dd>${esc(p.location)}</dd></div><div><dt>${solar ? 'Capacity' : esc(kind.fact)}</dt><dd>${esc(p.capacity)}</dd></div><div><dt>${solar ? 'Application' : 'Category'}</dt><dd>${esc(p.system || sectorLabel + (solar ? ' solar' : ''))}</dd></div></dl>${solar ? savingsDetail(p) : ''}<h3>About this project</h3><p>${esc(p.description)}</p>${p.sample ? `<p class="project-sample-note">Illustrative example, not completed Techouse work.</p>` : ''}${safeSource(p.source) ? `<a class="text-link" href="${esc(safeSource(p.source))}" target="_blank" rel="noopener">Reference: ${esc(p.provider)} ${icon}</a>` : ''}</aside></div></article>`;
  }
  // Phones: the opened project as one card of facts, with the projects beside it as tabs.
  // Only facts that are filled in show; the savings row always does, for solar.
  function phoneProject(project) {
    const kind = kindOf(project);
    const division = divisionOf(project);
    const solar = division === 'solar';
    const siblings = window.TechouseContent.snapshot().projects.filter(
      (p) =>
        p.status !== 'draft' && divisionOf(p) === division && sectorOf(p) === sectorOf(project),
    );
    const town = (p) => String(p.location || '').split(',')[0].trim();
    // Two projects in one town are told apart by their titles.
    const label = (p) =>
      town(p) && siblings.filter((other) => town(other) === town(p)).length === 1
        ? town(p)
        : p.title;
    const tabs =
      siblings.length > 1
        ? `<div class="project-phone-tabs" role="group" aria-label="${esc(kind.sectors[sectorOf(project)])} projects">${siblings
            .map(
              (p) =>
                `<button type="button" data-open-project="${esc(p.id)}" aria-pressed="${p.id === project.id}">${esc(label(p))}</button>`,
            )
            .join('')}</div>`
        : '';
    const savings = monthlySavings(project);
    const rows = [
      ['Location', project.location],
      ...(solar ? [] : [[kind.fact, project.capacity]]),
      [solar ? 'System' : 'Category', project.system || kind.sectors[sectorOf(project)]],
      ['Installed by', project.reference ? project.provider : ''],
      ...(solar
        ? [
            [
              'Monthly savings',
              savings === null ? 'To be confirmed' : `₱${savings.toLocaleString('en-PH')} / month`,
            ],
            ['Return on investment / payback', project.roi],
            ['Roofing type', project.roofType],
          ]
        : []),
    ].filter(([, value]) => value);
    const status = project.reference
      ? 'This is an online reference, not a Techouse project.'
      : project.sample
        ? 'Illustrative example, not completed Techouse work.'
        : '';
    const notes = [status, solar ? project.previewAssumptions : ''].filter(Boolean);
    const stories = [
      ['About this project', project.description],
      ['Engineering challenges & solutions', project.engineeringChallenges],
      ['Client feedback', project.clientFeedback],
    ].filter(([, text]) => text);
    const source = safeSource(project.source);
    return `<div class="project-phone pd-phone">${tabs}<div class="project-phone-card"><div class="project-phone-head"><h2>${esc(project.title)}</h2>${solar && project.capacity ? `<strong>${esc(project.capacity)}</strong>` : ''}</div><dl>${rows.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${notes.map((text) => `<p>${esc(text)}</p>`).join('')}</div>${stories.length ? `<div class="project-phone-stories">${stories.map(([title, text]) => `<details><summary>${esc(title)}${window.TechouseIcons.icon('expand_more')}</summary><p>${esc(text)}</p></details>`).join('')}</div>` : ''}${source ? `<a class="project-phone-source" href="${esc(source)}" target="_blank" rel="noopener">See the original project</a>` : ''}</div><div class="project-phone-ask pd-phone"><a href="/inquiry?division=${division}">Ask about a ${solar ? 'system' : 'project'} like this</a></div>`;
  }
  function projectDetails(project) {
    const story = `<h3>Engineering challenges & solutions</h3><p>${esc(project.engineeringChallenges || (project.sample ? 'This is a planning example. No completed engineering work is claimed.' : 'Project engineering notes have not been added yet.'))}</p><h3>Client feedback</h3><p>${esc(project.clientFeedback || (project.sample ? 'No client testimonial — this is an illustrative project.' : 'Client feedback has not been published.'))}</p>`;
    if (divisionOf(project) !== 'solar')
      return `<section class="project-extra-details">${story}</section>`;
    const rows = [
      [
        'Monthly savings',
        monthlySavings(project) === null
          ? 'To be confirmed after a site assessment'
          : `₱${monthlySavings(project).toLocaleString('en-PH')} / month`,
      ],
      ['Return on investment / payback', project.roi || 'To be confirmed after a site assessment'],
      ['Roofing type', project.roofType || 'To be confirmed during the roof survey'],
    ];
    return `<section class="project-extra-details"><h3>Investment & property</h3>${project.previewAssumptions ? `<p class="project-assumption-note">${esc(project.previewAssumptions)}</p>` : ''}<dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><h3>Engineering challenges & solutions</h3><p>${esc(project.engineeringChallenges || (project.sample ? 'This is a planning example. No completed engineering work is claimed; roof loading, mounting and cable routes would be reviewed during design.' : 'Project engineering notes have not been added yet.'))}</p><h3>Client feedback</h3><p>${esc(project.clientFeedback || (project.sample ? 'No client testimonial — this is an illustrative project.' : 'Client feedback has not been published.'))}</p></section>`;
  }
  async function closeProject() {
    const dialog = document.querySelector('#project-detail-dialog');
    if (!dialog || dialog.dataset.closing) return;
    dialog.dataset.closing = 'true';
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && dialog.open) {
      const current = getComputedStyle(dialog).transform;
      const opacity = getComputedStyle(dialog).opacity;
      dialog.getAnimations().forEach((animation) => animation.cancel());
      dialog.classList.add('project-closing');
      await dialog
        .animate(
          [
            { opacity, transform: current },
            { opacity: 1, transform: 'translateY(100dvh)' },
          ],
          { duration: 400, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' },
        )
        .finished.catch(() => {});
    }
    dialog.close();
  }
  function fillProject(dialog, id) {
    // projectPage handles malformed URL encoding as an unavailable project.
    let decoded;
    try {
      decoded = decodeURIComponent(id);
    } catch {
      decoded = '';
    }
    const record = findProject(decoded);
    const project = record && presentationProject(record);
    const title = project ? `${esc(kindOf(project).name)} projects` : 'Projects';
    dialog.innerHTML = `<p class="project-phone-title pd-phone">${title}</p><button type="button" class="project-dialog-close" aria-label="Close project details">${window.TechouseIcons.icon('close')}<span class="pd-phone">Close</span></button>${projectPage(id)}`;
    dialog.querySelector('.project-portfolio-back')?.remove();
    if (project)
      dialog
        .querySelector('.solar-project-page')
        ?.insertAdjacentHTML('beforeend', projectDetails(project) + phoneProject(project));
  }
  // Many projects scroll sideways in the tabs: bring the open one into view.
  function centreTab(dialog) {
    const tab = dialog.querySelector('[data-open-project][aria-pressed="true"]');
    if (!tab) return null;
    const row = tab.parentElement;
    const gap = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += gap - (row.clientWidth - tab.offsetWidth) / 2;
    return tab;
  }
  function openProject(id, origin) {
    document.querySelector('#project-detail-dialog')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'project-detail-dialog';
    dialog.setAttribute('aria-label', 'Project details');
    fillProject(dialog, id);
    // Phones: the tabs change the project in place, without closing the dialog.
    dialog.addEventListener('click', (event) => {
      if (event.target.closest('.project-dialog-close')) return closeProject();
      const tab = event.target.closest('[data-open-project]');
      if (!tab || tab.getAttribute('aria-pressed') === 'true') return;
      const at = dialog.querySelector('.solar-project-page').scrollTop;
      fillProject(dialog, encodeURIComponent(tab.dataset.openProject));
      dialog.querySelector('.solar-project-page').scrollTop = at;
      centreTab(dialog)?.focus({ preventScroll: true });
    });
    document.body.append(dialog);
    document.documentElement.classList.add('project-dialog-open');
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (
          event.clientX < r.left ||
          event.clientX > r.right ||
          event.clientY < r.top ||
          event.clientY > r.bottom
        )
          closeProject();
      }
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeProject();
    });
    dialog.addEventListener(
      'close',
      () => {
        document.documentElement.classList.remove('project-dialog-open');
        dialog.remove();
      },
      { once: true },
    );
    dialog.showModal();
    centreTab(dialog);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.animate([{ transform: 'translateY(100dvh)' }, { transform: 'translateY(0)' }], {
        duration: 520,
        easing: 'cubic-bezier(.22,1,.36,1)',
      });
    }
    dialog.querySelector('.project-dialog-close').focus({ preventScroll: true });
  }
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="/divisions/"][href*="/projects/"]');
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    openProject(link.getAttribute('href').split('/')[4], link);
  });
  window.addEventListener('hashchange', closeProject);
  return {
    divisions,
    divisionOf,
    mount,
    projectPage,
    openProject,
    savingsDetail,
    presentationProject,
    destroy: () => cleanup(),
  };
})();
