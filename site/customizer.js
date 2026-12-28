/** Browser-local content tools. Text is always rendered as text, never executable markup. */
window.TechouseContent = (() => {
  const key = 'techouse.content.v1';
  const projectDetailFields = [
    ['system', 'System / application', 'e.g. Grid-tied solar'],
    ['monthlySavings', 'Monthly savings (PHP)', 'e.g. ₱18,000'],
    ['roi', 'ROI / payback period', 'e.g. 5.5 years simple payback'],
    ['roofType', 'Roofing type', 'e.g. Long-span metal roofing'],
  ];
  const projectStoryFields = [
    [
      'engineeringChallenges',
      'Engineering challenges & solutions',
      'Describe the site challenge, the solution and the outcome.',
    ],
    ['clientFeedback', 'Client feedback', 'Add an approved client quote or feedback.'],
  ];
  const escape = (v = '') =>
    String(v).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  let data;
  try {
    data = window.TechouseBoot
      ? structuredClone(window.TechouseBoot)
      : JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    data = {};
  }
  data.text ||= {};
  data.images ||= {};
  data.settings ||= {};
  const defaultContact = {
    email: 'techouse889@gmail.com',
    phone: '+63 985 562 6888',
    address: '9F Biglite International Bldg., 35 M. Llanera St., EDSA, Makati, Philippines 1233',
    facebook: 'https://www.facebook.com/profile.php?id=61590728812899',
    tiktok: 'https://www.tiktok.com/@asiatechouse',
    linkedin: 'https://www.linkedin.com/in/techouse-construction-corporation-969516415/',
  };
  function contact() {
    const current = { ...defaultContact, ...data.settings.contact };
    return {
      ...current,
      tel: 'tel:' + current.phone.replace(/[^+\d]/g, ''),
      mapQuery: current.address === defaultContact.address
        ? 'Biglite International Lighting Inc 35 EDSA Makati Philippines'
        : current.address,
    };
  }
  // Refer & Earn commission in percent. Staff change it in Website customizer → Solar calculator.
  const DEFAULT_COMMISSION = 3;
  function commission() {
    const value = data.settings.referralCommission;
    return Number.isFinite(value) && value >= 0.1 && value <= 20 ? value : DEFAULT_COMMISSION;
  }
  const commissionText = () => `${+commission().toFixed(2)}%`;
  // Upgrade only the untouched starter concepts; keep client-created/edited project records.
  const oldTitles = [
    'Residential rooftop concept',
    'Commercial energy concept',
    'Industrial rooftop concept',
  ];
  data.projects ||= [];
  if (!data.portfolioVersion) {
    data.projects = data.projects.filter(
      (p) => !(oldTitles.includes(p.title) && /^sample-[0-2]$/.test(p.id) && p.sample),
    );
    const ids = new Set(data.projects.map((p) => p.id));
    data.projects.push(...window.TechousePortfolioSamples.filter((p) => !ids.has(p.id)));
    data.portfolioVersion = 2;
  }
  // Refresh only the original repeating reference galleries; uploaded client photos stay intact.
  for (const project of data.projects) {
    const reference = window.TechousePortfolioSamples.find(
      (item) => item.id === project.id && item.sector === 'residential',
    );
    if (
      reference &&
      project.reference &&
      project.gallery?.length === 2 &&
      project.gallery[1].caption?.startsWith('Related installation:') &&
      /^assets\/project-references\/res-(qc|paranaque|cavite)\.jpg$/.test(project.gallery[1].src)
    ) {
      project.gallery = structuredClone(reference.gallery);
    }
  }
  const fields = [
    ['home', '.landing-kicker', 'Company promise'],
    ['home', '#landing-title', 'Main question'],
    ['home', '#company-title', 'Heading'],
    ['home', '.company-story p:nth-of-type(1)', 'Story'],
    ['home', '.company-story-close', 'Closing line'],
    ['about', '.page-hero h1', 'Page title'],
    ['about', '.page-hero p', 'Page introduction'],
    ['about', '.content-columns h2', 'Company heading'],
    ['about', '.content-columns > div:first-child p:nth-of-type(1)', 'Company paragraph 1'],
    ['about', '.content-columns > div:first-child p:nth-of-type(2)', 'Company paragraph 2'],
  ];
  const divisions = ['solar', 'construction', 'prefabrication', 'development', 'elevators'];
  // One photo per elevator type for the Elevators page slideshow (saved under images).
  const elevatorTypes = [
    ['passenger', 'Passenger'],
    ['home', 'Home'],
    ['bed', 'Hospital bed'],
    ['cargo', 'Cargo'],
    ['panoramic', 'Panoramic'],
    ['escalator', 'Escalators'],
    ['walkway', 'Moving walkways'],
  ];
  // Brand logos for the Elevators page; PNG keeps a transparent background.
  const brandLogos = [
    ['hitachi', 'Hitachi'],
    ['epss', 'EPSS'],
    ['mitsubishi', 'Shanghai Mitsubishi'],
  ];
  for (const id of divisions)
    for (const [sel, label] of [
      ['h2', 'heading'],
      ['.banner-division-label', 'division label'],
    ])
      fields.push(['home', `[data-banner="${id}"] ${sel}`, `${id}: ${label}`]);
  async function persist(next) {
    if (window.TechouseAdmin) {
      try {
        const saved = await window.TechousePlatform.saveContent(next);
        data = saved;
        return true;
      } catch (error) {
        alert(error.message);
        return false;
      }
    }
    try {
      localStorage.setItem(key, JSON.stringify(next));
      data = next;
      return true;
    } catch {
      alert(
        'Could not save. Browser storage is full or unavailable. Try removing images or using smaller files.',
      );
      return false;
    }
  }
  function imageURL(v) {
    return /^(data:image\/(jpeg|png|webp);base64,|assets\/|\/media\/[a-f0-9]{64}\.)/.test(v || '')
      ? v
      : 'assets/solar.jpg';
  }
  function apply(path) {
    const group = path === '/' ? 'home' : path === '/about' ? 'about' : '';
    for (const [page, selector] of fields)
      if (page === group && Object.hasOwn(data.text, selector))
        document
          .querySelector(selector)
          ?.replaceChildren(document.createTextNode(data.text[selector]));
    if (path === '/')
      for (const id of divisions)
        if (data.images[id]) {
          const host = document.querySelector(`[data-banner="${id}"] .banner-background`);
          if (host) host.innerHTML = `<img src="${imageURL(data.images[id])}" alt="">`;
        }
    window.TechousePortfolio.destroy();
    const section = document.querySelector('#projects');
    // The division comes from the route (#/divisions/<id>...); projects are filtered to it.
    const division = path.startsWith('/divisions/') ? path.split('/')[2] : 'solar';
    if (section)
      window.TechousePortfolio.mount(
        section,
        data.projects.filter((p) => p.status !== 'draft'),
        imageURL,
        division,
      );
    const customizer = document.querySelector('#website-customizer');
    if (customizer) updateCustomizer(customizer, '');
    const form = document.querySelector('#post-form');
    if (form) {
      const select = form.elements.cover;
      if (/^(data:image\/|\/media\/)/.test(form.dataset.upload || '')) return;
      const previous = posts.find((p) => p.id === form.dataset.id);
      if (/^(data:image\/|\/media\/)/.test(previous?.cover || '')) {
        const opt = new Option('Uploaded image', previous.cover, true, true);
        select.add(opt);
      }
      const label = document.createElement('label');
      label.className = 'pg-file';
      label.innerHTML =
        '<span class="button outline">Change photo</span><input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" data-post-upload><small>JPEG, PNG or WebP. Photos are resized for you.</small>';
      select.parentElement.before(label);
    }
  }
  // Elevator photos and logos: a picker of every slot (thumbnail, name, status) and one editor
  // card for the selected slot. office-ui.js wires selection and the live preview.
  function photoPicker() {
    const slot = (key, label, kind) => {
      const empty =
        kind === 'logo'
          ? 'assets/placeholders/no-logo.svg'
          : `assets/elevator-photos/${key.slice('elevator-'.length)}.webp`;
      const src = data.images[key] ? imageURL(data.images[key]) : empty;
      return { key, label, kind, empty, src, set: Boolean(data.images[key]) };
    };
    const slots = [
      ...elevatorTypes.map(([type, label]) => slot('elevator-' + type, label, 'photo')),
      ...brandLogos.map(([brand, label]) => slot('brand-' + brand, label, 'logo')),
    ];
    const status = (s) =>
      s.set
        ? s.kind === 'logo'
          ? 'Your logo'
          : 'Your photo'
        : s.kind === 'logo'
          ? 'Name shown'
          : 'Default photo';
    const row = (s, i) =>
      `<button type="button" class="photo-pick" data-photo-select="${s.key}" aria-pressed="${!i}"><img src="${escape(s.src)}" alt="" data-photo-thumb class="${s.kind === 'logo' ? 'is-logo' : ''}"><span><strong>${s.label}</strong><small data-photo-status>${status(s)}</small></span></button>`;
    const list = (kind, heading) =>
      `<div class="photo-picker-group"><h3>${heading}</h3><div class="photo-picker-list">${slots
        .map((s, i) => (s.kind === kind ? row(s, i) : ''))
        .join('')}</div></div>`;
    const editor = (s, i) =>
      `<div class="content-field photo-editor${s.kind === 'logo' ? ' photo-editor-logo' : ''}" data-photo-editor="${s.key}"${i ? ' hidden' : ''}><label for="banner-upload-${s.key}">${s.label} ${s.kind === 'logo' ? 'logo' : 'elevator photo'}</label><img class="upload-preview${s.kind === 'logo' ? ' upload-preview-logo' : ''}" src="${escape(s.src)}" data-default-image="${s.empty}" alt="${s.label} ${s.kind} preview"><input id="banner-upload-${s.key}" type="file" accept="${s.kind === 'logo' ? 'image/png,image/webp,image/jpeg,.jpg,.jpeg,.png,.webp' : 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif'}" data-banner-upload="${s.key}" data-max-size="${s.kind === 'logo' ? 600 : 1000}"${s.kind === 'logo' ? ' data-format="png"' : ''}><small class="photo-editor-hint">${s.kind === 'logo' ? 'Use the logo file the manufacturer supplied. PNG with a transparent background works best.' : 'A landscape photo of this kind of elevator, ideally one of your own installations.'}</small><label class="restore-image"><input type="checkbox" name="remove-${s.key}"> ${s.kind === 'logo' ? 'Remove logo (show the name)' : 'Remove upload (show the default photo)'}</label></div>`;
    return `<div class="photo-picker" data-photo-picker>${list('photo', 'Elevator types')}${list('logo', 'Brand logos')}<div class="photo-picker-editor">${slots.map(editor).join('')}</div></div>`;
  }
  // Division pages staff have closed for now. The division stays on the homepage, in menus and in
  // inquiries; only its page is replaced by a short "coming soon" note. Until staff save this
  // setting, Real estate development starts closed (client decision, 24 Nov 2026).
  const DEFAULT_CLOSED = ['development'];
  const closedDivisions = () =>
    Array.isArray(data.settings.closedDivisions) ? data.settings.closedDivisions : DEFAULT_CLOSED;
  const divisionNames = {
    solar: 'Solar energy',
    construction: 'Construction',
    prefabrication: 'Prefabricated buildings',
    development: 'Real estate development',
    elevators: 'Elevator engineering',
  };
  const pageFields = () =>
    `<div class="division-page-toggles">${divisions
      .map(
        (id) =>
          `<label class="division-page-toggle" data-division-toggle="${id}"><input type="checkbox" name="open-${id}" data-default-checked="${!DEFAULT_CLOSED.includes(id)}" ${closedDivisions().includes(id) ? '' : 'checked'}><span><strong>${divisionNames[id]}</strong><small data-open-label>${closedDivisions().includes(id) ? 'Closed · visitors see “Coming soon”' : 'Open to visitors'}</small></span></label>`,
      )
      .join('')}</div>`;
  // How long the logo opening plays before the homepage appears. 3.5 s is the approved timing.
  const INTRO_DEFAULT = 3.5;
  function introField() {
    const value = data.settings.introSeconds ?? INTRO_DEFAULT;
    return `<div class="content-field intro-duration-field"><div class="customizer-field-heading"><label for="custom-intro-seconds">Opening animation duration</label><button type="button" data-reset-field="introSeconds" aria-label="Restore default opening animation duration">Restore default</button></div><div class="intro-duration-control"><input id="custom-intro-seconds" name="introSeconds" type="range" min="1" max="5" step="0.5" value="${escape(value)}" data-default="${INTRO_DEFAULT}" aria-describedby="custom-intro-seconds-note"><output for="custom-intro-seconds" data-intro-seconds-output>${escape(value)} s</output></div><small id="custom-intro-seconds-note">How long the logo and company promise play before the homepage appears, from 1 to 5 seconds. The default is ${INTRO_DEFAULT} seconds. Use Replay opening to see it.</small></div>`;
  }
  // Default rate comes from the calculator model; saved settings override it on the public site.
  const defaultRate = () => window.TechouseSolarCalculator?.DEFAULTS.rate ?? 16;
  function rateFields() {
    const rate = data.settings.electricityRate ?? defaultRate();
    const note = data.settings.electricityRateNote || '';
    return `<div class="content-field"><div class="customizer-field-heading"><label for="custom-electricity-rate">Electricity rate (₱ per kWh)</label><button type="button" data-reset-field="electricityRate" aria-label="Restore default electricity rate">Restore default</button></div><input id="custom-electricity-rate" name="electricityRate" type="number" min="1" max="100" step="0.0001" required value="${escape(rate)}" data-default="${escape(defaultRate())}"><small>Use the all-in residential rate from Meralco’s monthly advisory, for example 15.5510.</small></div><div class="content-field"><div class="customizer-field-heading"><label for="custom-electricity-rate-note">Rate source shown to visitors (optional)</label><button type="button" data-reset-field="electricityRateNote" aria-label="Clear rate source">Clear</button></div><input id="custom-electricity-rate-note" name="electricityRateNote" maxlength="120" value="${escape(note)}" data-default="" placeholder="Meralco, November 2026"></div><div class="content-field"><div class="customizer-field-heading"><label for="custom-referral-commission">Refer &amp; Earn commission (%)</label><button type="button" data-reset-field="referralCommission" aria-label="Restore default referral commission">Restore default</button></div><input id="custom-referral-commission" name="referralCommission" type="number" min="0.1" max="20" step="0.01" required value="${escape(commission())}" data-default="${DEFAULT_COMMISSION}"><small>The share of each closed, signed and paid solar project a partner earns. It updates the partner page, the payout estimator and every Refer &amp; Earn banner. Keep it in step with the signed Solar Sales Agency Agreement.</small></div>`;
  }
  // Booking page and map keys change how customers reach Techouse, so they stay behind the password.
  function mapFields() {
    return `${(window.TechouseSettingsLock?.wrap || ((html) => html))(`<div class="content-field"><div class="customizer-field-heading"><label for="custom-google-maps-key">Google Maps API key (optional)</label><button type="button" data-reset-field="googleMapsKey" aria-label="Clear Google Maps API key">Clear</button></div><input id="custom-google-maps-key" name="googleMapsKey" data-default="" autocomplete="off" spellcheck="false" pattern="AIza[0-9A-Za-z_\\-]{35}" maxlength="39" placeholder="AIza…" value="${escape(data.settings.googleMapsKey || '')}"><small>Enables satellite view and roof outlining in solar inquiries, including when Geoapify is configured. Create a browser key with the Maps JavaScript, Places (New) and Maps Static APIs, restricted to this website’s addresses.</small></div><div class="content-field"><label for="custom-geoapify-key">Geoapify API key (optional)</label><input id="custom-geoapify-key" name="geoapifyKey" autocomplete="off" spellcheck="false" maxlength="128" value="${escape(data.settings.geoapifyKey || '')}"><small>Enables the street map for placing a property pin. Restrict this browser key to your website in Geoapify.</small></div><div class="content-field"><div class="customizer-field-heading"><label for="custom-esri-key">ArcGIS API key for satellite view (optional)</label><button type="button" data-reset-field="esriKey" aria-label="Clear ArcGIS API key">Clear</button></div><input id="custom-esri-key" name="esriKey" data-default="" autocomplete="off" spellcheck="false" maxlength="512" value="${escape(data.settings.esriKey || '')}"><small>Shows free Esri satellite photos when visitors pin their roof. Create a key with the Static basemap tiles privilege in a free ArcGIS Location Platform account and restrict it to this website. A Google Maps key, when set, is used instead.</small></div><div class="content-field"><div class="customizer-field-heading"><label for="custom-booking-url">Site visit booking page (optional)</label><button type="button" data-reset-field="bookingUrl" aria-label="Clear booking page">Clear</button></div><input id="custom-booking-url" name="bookingUrl" type="url" data-default="" autocomplete="off" spellcheck="false" maxlength="300" placeholder="https://cal.com/techouse/site-visit" value="${escape(data.settings.bookingUrl || '')}"><small>Paste a Cal.com event link or a Google Calendar appointment schedule link. Customers then book visits there, with confirmations and reminders from that service. Leave it empty to use the built-in visit calendar.</small></div>`, 'Booking page and map keys')}`;
  }
  // Every page staff can edit: its row in the list, and the steps its editor shows.
  const divisionPage = (title, icon, more = [], note = 'Page photo and homepage words') => ({
    title,
    icon,
    note,
    steps: [...more, ['banners', 'Photo'], ['division-pages', 'Visitors']],
    preview: 'division',
  });
  const editPages = {
    homepage: {
      title: 'Homepage',
      icon: 'home',
      note: 'Opening message, panels and introduction',
      steps: [
        ['opening', 'Opening'],
        ['banners', 'Panels'],
        ['landing-about', 'Introduction'],
      ],
      preview: 'opening',
    },
    about: {
      title: 'About',
      icon: 'info',
      note: 'Company story',
      steps: [['about', 'Company story']],
      preview: 'about',
    },
    solar: divisionPage(
      'Solar energy',
      'solar_power',
      [['solar-rate', 'Calculator']],
      'Electricity rate, commission and photo',
    ),
    construction: divisionPage('Construction', 'construction'),
    prefabrication: divisionPage('Prefabrication', 'home_work'),
    elevators: divisionPage(
      'Elevators',
      'elevator',
      [['elevator-photos', 'Types and logos']],
      'Photos and brand logos',
    ),
    development: divisionPage('Real estate', 'real_estate_agent'),
    divisions: {
      title: 'Open and closed pages',
      icon: 'visibility',
      note: 'Which division pages visitors can open',
      steps: [['division-pages', 'Division pages']],
    },
    maps: {
      title: 'Booking and maps',
      icon: 'pin_drop',
      note: 'Visit booking page and map keys',
      steps: [['maps', 'Booking and maps']],
    },
  };
  const pageRoute = (id) => '/office/customizer/' + id;
  function pageList(top, tabs) {
    const icon = (name) => window.TechouseIcons.icon(name);
    const row = ([id, item], i) =>
      `<a class="of-row pg-row" href="#${pageRoute(id)}" data-edit-page="${id}"${i ? '' : ' aria-current="true"'}>${icon(item.icon)}<span class="of-row-text"><strong>${item.title}</strong><span>${divisions.includes(id) && closedDivisions().includes(id) ? 'Visitors see “Coming soon”' : item.note}</span></span>${icon('chevron_right')}</a>`;
    const first = editPages.homepage;
    return `<section class="container admin-shell">${top('Pages', 'Pick the page you want to change.')}${tabs('customizer')}<div class="pg-list"><nav class="of-card" aria-label="Pages you can change">${Object.entries(editPages).map(row).join('')}</nav><section class="of-card pg-look" aria-label="Selected page"><div class="pg-frame" data-page-look><iframe title="The page visitors see" tabindex="-1"></iframe></div><div class="pg-look-foot"><div aria-live="polite"><h2 class="of-title" data-look-title>${first.title}</h2><p class="of-muted" data-look-note>${first.note}</p></div><a class="button" data-look-edit href="#${pageRoute('homepage')}">Edit homepage</a></div></section></div></section>`;
  }
  function page(home, about, top, tabs, pageId = '') {
    if (!pageId) return pageList(top, tabs);
    const current = editPages[pageId];
    const own = divisions.includes(pageId) ? pageId : '';
    const roots = {};
    for (const [name, html] of Object.entries({ home, about })) {
      roots[name] = document.createElement('div');
      roots[name].innerHTML = html;
      roots[name].querySelectorAll('br').forEach((br) => br.replaceWith(' '));
    }
    const groups = [
      {
        id: 'opening',
        title: 'Opening message',
        note: 'The first words visitors read. The promise shows during the logo opening.',
        filter: ([page, selector]) =>
          page === 'home' && !selector.startsWith('[data-banner') && !selector.includes('company'),
      },
      {
        id: 'banners',
        title: own ? 'Photo and homepage words' : 'Division panels',
        note: own
          ? 'The photo shows on this page, on the homepage, in Our divisions and in the About story.'
          : 'Choose a division to edit its photo, headline and label. The photo also shows on that division’s page, in Our divisions and in the About story.',
        filter: ([, selector]) => selector.startsWith('[data-banner'),
      },
      {
        id: 'landing-about',
        title: 'Introduction',
        note: 'The company introduction directly below the panels.',
        filter: ([page, selector]) => page === 'home' && selector.includes('company'),
      },
      {
        id: 'about',
        title: 'Company story',
        note: 'The words on the About page. Its photos are each division’s photo; change those on the division’s page.',
        filter: ([page]) => page === 'about',
      },
      {
        id: 'solar-rate',
        title: 'Solar calculator',
        note: 'The rate the calculator starts with, and the Refer & Earn commission partners see. Update the rate each month from Meralco’s advisory. Visitors can still change it.',
        content: rateFields,
      },
      {
        id: 'maps',
        title: 'Booking and maps',
        note: 'Where visitors book a site visit, and the keys that turn on the maps.',
        content: mapFields,
      },
      {
        id: 'division-pages',
        title: 'Open or closed',
        note: 'A closed page keeps its homepage panel, photo and menu links, but shows “Coming soon” with a way to send an inquiry.',
        content: pageFields,
      },
      {
        id: 'elevator-photos',
        title: 'Elevator photos and logos',
        note: 'Choose a photo or logo to change it. The preview shows it in place.',
        content: photoPicker,
      },
      {
        id: 'images',
        title: 'Panel photos',
        note: '',
        content: () =>
          `<div class="image-editor-grid">${divisions.map((id) => `<div class="content-field"><label for="banner-upload-${id}">${divisionNames[id]} photo</label><img class="upload-preview" src="${imageURL(data.images[id] || 'assets/' + defaultImages[id])}" data-default-image="${escape('assets/' + defaultImages[id])}" alt="${divisionNames[id]} photo preview"><input id="banner-upload-${id}" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" data-banner-upload="${id}"><label class="restore-image"><input type="checkbox" name="remove-${id}"> Use original image</label></div>`).join('')}</div>`,
      },
    ];
    const defaultImages = {
      solar: 'solar.c391b72bc407.jpg',
      construction: 'construction.5154dbc7c67d.jpg',
      prefabrication: 'prefab/prefab-homes.webp',
      development: 'development.c87084358595.jpg',
      elevators: 'Techouse Images/Elevator.b55adcb70afa.webp',
    };
    const textField = ([page, selector, label]) => {
      const original = (roots[page].querySelector(selector)?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      const index = fields.findIndex((f) => f[1] === selector);
      return `<div class="content-field"><div class="customizer-field-heading"><label for="custom-text-${index}">${escape(label.replace(/^[a-z]+: ([a-z])/, (_, first) => first.toUpperCase()))}</label><button type="button" data-reset-field="${escape(selector)}" aria-label="Restore default for ${escape(label)}">Restore default</button></div><textarea id="custom-text-${index}" name="${escape(selector)}" rows="2" maxlength="2000" data-default="${escape(original)}">${escape(data.text[selector] ?? original)}</textarea></div>`;
    };
    // This page's steps come first. The other groups stay in the form, hidden, so saving keeps
    // everything; their tab appears only when they hold a change (after Reset the whole website).
    const steps = [
      ...current.steps,
      ...groups
        .filter((group) => group.id !== 'images' && !current.steps.some(([id]) => id === group.id))
        .map((group) => [group.id, group.title]),
    ];
    const first = steps[0][0];
    const nextStep = (id) => current.steps[current.steps.findIndex(([step]) => step === id) + 1];
    const icon = window.TechouseIcons.icon;
    const panel = (group) => {
      const next = current.steps.some(([id]) => id === group.id) && nextStep(group.id);
      return `<section class="of-step customizer-panel" role="tabpanel" aria-labelledby="customizer-tab-${group.id}" id="customizer-${group.id}" data-step-panel="${group.id}" data-customizer-group="${group.id}"${group.id === first ? '' : ' hidden'}><div class="customizer-section-heading pg-head"><h2 class="of-title">${group.title}</h2><p class="of-muted">${group.note}</p></div>${group.content ? group.content() : fields.filter(group.filter).map(textField).join('') + (group.id === 'opening' ? introField() : '')}<div class="of-actions pg-step-end">${next ? `<button type="button" class="button outline" data-step-next="${next[0]}">Next: ${next[1].toLowerCase()} ${icon('arrow_forward')}</button>` : ''}${group.id === 'maps' ? '' : `<button type="button" class="of-link" data-reset-section="${group.id}">Restore this step’s originals</button>`}</div></section>`;
    };
    return `<section class="container admin-shell">${top(
      current.title,
      'On the website. All changes saved.',
      '<button class="button outline" type="button" data-discard-customizer>Discard</button><button class="button" type="submit" form="website-customizer">Publish</button>',
      { back: ['Pages', '/office/customizer'], form: true },
    )}<form id="website-customizer" class="pg-editor" data-page="${pageId}" data-division="${own}" data-page-preview="${current.preview || ''}"><div class="of-stack"><div class="of-card" data-step-holder><div class="of-steps" role="tablist" aria-label="Steps"${current.steps.length > 1 ? '' : ' data-single'}>${steps
      .map(([id, label], i) => {
        const off = i >= current.steps.length;
        return `<button type="button" role="tab" id="customizer-tab-${id}" aria-controls="customizer-${id}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" data-step="${id}" data-customizer-section="${id}"${off ? ' data-other-page hidden' : ''}>${label}</button>`;
      })
      .join(
        '',
      )}</div>${groups.map(panel).join('')}</div><div class="pg-state"><div><strong id="customizer-save-state">All changes saved</strong><p role="status" id="content-status"></p></div><button type="button" class="of-link draft-review-link" data-review-draft hidden>Review changes</button></div><details class="pg-more"><summary>More</summary><div class="of-actions"><button class="of-link" type="submit" name="action" value="preview">Publish and open the website</button><button class="of-link of-danger" type="button" data-reset-customizer>Restore the whole website’s originals</button></div></details></div></form></section>`;
  }
  function updateCustomizer(form, message = 'Publish when you are ready.') {
    const intro = form.elements.namedItem('introSeconds');
    const introOutput = form.querySelector('[data-intro-seconds-output]');
    if (intro && introOutput) introOutput.textContent = `${intro.value} s`;
    if (message) form.querySelector('#content-status').textContent = message;
    window.TechouseOfficeUI?.refresh();
  }
  function showOpenState(input) {
    input.closest('label').querySelector('[data-open-label]').textContent = input.checked
      ? 'Open to visitors'
      : 'Closed · visitors see “Coming soon”';
  }
  function restoreCustomizerPanel(panel) {
    panel
      .querySelectorAll('textarea, input[data-default]')
      // Locked settings keep their values until staff unlock them.
      .forEach((input) => {
        if (!input.matches(':disabled')) input.value = input.dataset.default;
      });
    panel
      .querySelectorAll('input[data-default-checked]')
      .forEach((input) => {
        input.checked = input.dataset.defaultChecked === 'true';
        showOpenState(input);
      });
    panel.querySelectorAll('[data-banner-upload]').forEach((input) => {
      delete input.dataset.image;
      input.value = '';
      const field = input.closest('.content-field');
      field.querySelector('img').src = field.querySelector('img').dataset.defaultImage;
      field.querySelector('input[type="checkbox"]').checked = true;
    });
  }
  // The address says which view is open: the list, ?new=1 or ?id=<project>. Back returns to the list.
  function projectRoute() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const project = data.projects.find((p) => p.id === params.get('id')) || null;
    return { project, open: !!project || params.has('new') };
  }
  const projectState = (project) =>
    !project
      ? 'New project. Not saved yet.'
      : (project.status === 'draft' ? 'Draft.' : 'On the website.') + ' All changes saved.';
  function projectsPage(top, tabs) {
    const { project, open } = projectRoute();
    const shell = window.TechouseOfficeShell;
    const icon = window.TechouseIcons.icon;
    const list = `<div class="project-manager-browser"${open ? ' hidden' : ''}></div>`;
    const field = (name, label, control, extra = '') =>
      `<label class="of-field"${extra}>${label}${control}</label>`;
    const photos = `<div><h2 class="of-title">Photos</h2><p class="of-muted" data-photo-hint></p></div><div class="oc-photos"><input class="visually-hidden" id="project-upload" type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif" aria-label="Add project photos" data-project-upload><div class="oc-photo-grid" data-project-photos></div></div>`;
    const basics = `${field('title', 'Project title', '<input name="title" required maxlength="160">')}<div class="of-fields-2">${field(
      'division',
      'Division',
      `<select name="division" data-project-division>${Object.entries(
        window.TechousePortfolio.divisions,
      )
        .map(([id, kind]) => `<option value="${id}">${kind.name}</option>`)
        .join('')}</select>`,
    )}${field('sector', 'Category', '<select name="sector"></select>')}${field('location', 'Location', '<input name="location" required maxlength="160">')}${field('capacity', 'System capacity', '<input name="capacity" required maxlength="160">')}</div>${field('description', 'Project description', '<textarea name="description" required maxlength="2500" rows="5"></textarea>')}`;
    const extras = `<div><h2 class="of-title">Extras</h2><p class="of-muted">All optional. Leave out what you don’t know.</p></div><div class="of-fields-2" data-solar-only>${projectDetailFields
      .map(([name, label, hint]) =>
        field(name, label, `<input name="${name}" maxlength="500" placeholder="${escape(hint)}">`),
      )
      .join('')}</div><p class="of-muted" data-solar-only>Visitors see the monthly savings exactly as you type them.</p>${projectStoryFields
      .map(([name, label, hint]) =>
        field(
          name,
          label,
          `<textarea name="${name}" maxlength="2500" rows="4" placeholder="${escape(hint)}"></textarea>`,
        ),
      )
      .join('')}<label class="oc-check"><input type="checkbox" name="sample"><span>This is a sample, not completed company work</span></label>`;
    const editor = `<div class="of-split" data-project-view${open ? '' : ' hidden'}><form class="of-card oc-form" id="project-editor" data-step-holder><input type="hidden" name="projectId"><input type="hidden" name="status" value="draft">${shell.stepTabs(
      [
        ['photos', 'Photos'],
        ['basics', 'Basics'],
        ['extras', 'Extras'],
      ],
      'project-step',
    )}<p class="oc-status" id="project-status" role="status"></p>${shell.stepPanel('project-step', 'photos', photos, { first: true, next: ['basics', 'basics'] })}${shell.stepPanel('project-step', 'basics', basics, { next: ['extras', 'extras'] })}${shell.stepPanel('project-step', 'extras', extras)}</form><aside class="of-stack"><div class="of-preview"><p>As visitors see it</p><div class="of-card oc-visitor"><div class="oc-visitor-photo"><img id="project-image-preview" alt="" hidden><span data-no-photo>No photo yet</span></div><div><strong data-preview-title></strong><span data-preview-line></span><span data-preview-sample hidden>Visitors see this marked “Illustrative sample”.</span></div></div></div>${
      project
        ? `<div class="oc-quiet">${project.status === 'draft' ? '' : `<button type="button" class="of-link" data-unpublish-project>${icon('visibility_off')}Take off the website</button>`}<div data-remove-zone><button type="button" class="of-link of-danger" data-delete-project="${escape(project.id)}">${icon('delete')}Remove project</button></div></div>`
        : ''
    }</aside></div>`;
    const head = open
      ? top(
          project ? escape(project.title) : 'New project',
          projectState(project),
          '<button type="button" class="button outline" data-save-project-draft form="project-editor">Save draft</button><button type="submit" class="button" data-publish-project form="project-editor">Publish</button>',
          { back: ['Projects', '/office/projects'], form: true },
        )
      : top('Projects', 'Finished work shown on the website.');
    return `<section class="container admin-shell">${head}${open ? '' : tabs('projects')}${list}${editor}</section>`;
  }
  // Fills the editor with the project in the address, or readies it for a new one.
  function loadProject(form) {
    const { project } = projectRoute();
    form.reset();
    form.dataset.unsaved = 'false';
    delete form.dataset.image;
    delete form.dataset.gallery;
    form.elements.projectId.value = project?.id || '';
    form.elements.status.value = project?.status || 'draft';
    if (project) {
      for (const name of [
        'title',
        'location',
        'capacity',
        'description',
        ...projectDetailFields.map(([name]) => name),
        ...projectStoryFields.map(([name]) => name),
      ])
        form.elements[name].value = project[name] || '';
      form.elements.division.value = window.TechousePortfolio.divisionOf(project);
      form.elements.sample.checked = project.sample;
      form.dataset.image = project.image;
    }
    syncProjectDivision(form, project?.sector);
  }
  // Division picks the category list and the label of the key fact (capacity, scope, modules...).
  function syncProjectDivision(form, sector) {
    const kind =
      window.TechousePortfolio.divisions[form.elements.division.value] ||
      window.TechousePortfolio.divisions.solar;
    const select = form.elements.sector;
    const keep = sector ?? select.value;
    select.replaceChildren(
      ...Object.entries(kind.sectors).map(([id, label]) => new Option(label, id)),
    );
    select.value = Object.hasOwn(kind.sectors, keep) ? keep : Object.keys(kind.sectors)[0];
    const fact = form.elements.capacity;
    fact.closest('label').firstChild.textContent = kind.fact;
    fact.placeholder = kind.factHint;
    form.querySelectorAll('[data-solar-only]').forEach((el) => {
      el.hidden = form.elements.division.value !== 'solar';
    });
  }
  document.addEventListener('change', (event) => {
    const select = event.target.closest('[data-project-division]');
    if (select) syncProjectDivision(select.form);
  });
  // Resize and compress uploads in the browser; only decoded raster images are accepted. The
  // server keeps each photo in its own row, which holds about 1 MB, so aim well under that.
  // Phones and some browsers report JPEGs as image/jpg, image/pjpeg or with no type at all, and
  // iPhones send HEIC; judge by type or file extension, then let the browser try to decode it.
  const photoFile = (file) =>
    !!file &&
    (/^image\/(jpe?g|pjpeg|png|webp|hei[cf])$/i.test(file.type) ||
      /\.(jpe?g|jfif|png|webp|hei[cf])$/i.test(file.name || ''));
  const UPLOAD_TARGET = 900_000; // data URL characters, about 650 KB of image data
  async function upload(file, maxSize = 1440, format = 'jpeg') {
    if (!photoFile(file))
      throw Error(`“${file?.name || 'This file'}” is not a JPG, PNG, WebP or HEIC photo.`);
    if (file.size > 25 * 1024 * 1024)
      throw Error(
        `“${file.name}” is ${(file.size / 1024 / 1024).toFixed(1)} MB. Choose a photo under 25 MB.`,
      );
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw Error(
        /hei[cf]/i.test(file.type + file.name)
          ? `This browser cannot open HEIC photos like “${file.name}”. Export it as JPG, or upload it from Safari.`
          : `“${file.name}” could not be read as an image. Try saving it again as a JPG.`,
      );
    }
    const canvas = document.createElement('canvas');
    let url = '';
    // Step the size and quality down until the photo fits; ordinary photos fit on the first try.
    for (const [size, quality] of [
      [maxSize, 0.8],
      [maxSize, 0.68],
      [Math.round(maxSize * 0.8), 0.68],
      [Math.round(maxSize * 0.6), 0.62],
    ]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      url = format === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
      if (url.length <= UPLOAD_TARGET) break;
    }
    bitmap.close();
    if (url.length > UPLOAD_TARGET)
      throw Error(
        `“${file.name}” is still ${((url.length * 3) / 4 / 1_000_000).toFixed(1)} MB after resizing; the limit is ${((UPLOAD_TARGET * 3) / 4 / 1_000_000).toFixed(1)} MB per photo. Try a simpler image.`,
      );
    return url;
  }
  document.addEventListener('input', (event) => {
    const form = event.target.closest('#website-customizer');
    if (form) updateCustomizer(form);
  });
  document.addEventListener('click', (event) => {
    const form = document.querySelector('#website-customizer');
    if (!form) return;
    if (event.target.closest('[data-discard-customizer]')) {
      if (form.dataset.saving === 'true') return;
      if (
        window.TechouseOfficeUI?.isDirty() &&
        !confirm('Discard every change you made on this page?')
      )
        return;
      render();
      return;
    }
    const field = event.target.closest('[data-reset-field]');
    if (field) {
      const input = form.elements.namedItem(field.dataset.resetField);
      if (
        input.value !== input.dataset.default &&
        !confirm('Replace what is here with the original?')
      )
        return;
      input.value = input.dataset.default;
      updateCustomizer(form, 'Original restored. Publish to apply.');
    }
    const resetSection = event.target.closest('[data-reset-section]');
    if (resetSection) {
      if (!confirm('Replace everything in this step with the originals?')) return;
      const id = resetSection.dataset.resetSection;
      const panel = document.getElementById('customizer-' + id);
      // A division's own page only resets that division.
      const own = form.dataset.division;
      const part = { banners: 'data-division-editor', 'division-pages': 'data-division-toggle' }[id];
      restoreCustomizerPanel((own && part && panel.querySelector(`[${part}="${own}"]`)) || panel);
      updateCustomizer(form, 'Original wording and photos loaded. Publish to apply.');
    }
    if (event.target.closest('[data-reset-customizer]')) {
      if (!confirm('Replace the wording and photos of every page with the originals?')) return;
      form.querySelectorAll('.customizer-panel').forEach(restoreCustomizerPanel);
      updateCustomizer(
        form,
        'All originals loaded. Publish to apply. Projects and updates are unchanged.',
      );
    }
  });
  document.addEventListener('office-step', (event) => {
    const form = event.target.closest('#website-customizer');
    if (form) updateCustomizer(form, '');
  });
  document.addEventListener('change', async (event) => {
    const input = event.target;
    if (input.matches('.division-page-toggle input')) showOpenState(input);
    if (input.matches('.restore-image input')) {
      const field = input.closest('.content-field'),
        image = field.querySelector('img'),
        uploadInput = field.querySelector('[data-banner-upload]');
      image.src = input.checked
        ? image.dataset.defaultImage
        : uploadInput.dataset.image ||
          data.images[uploadInput.dataset.bannerUpload] ||
          image.dataset.defaultImage;
    }
    // The website never shows an empty text, so an emptied box goes back to its original words.
    if (input.matches('#website-customizer textarea[data-default]') && !input.value.trim()) {
      input.value = input.dataset.default;
      updateCustomizer(input.form, 'Empty text goes back to the original words.');
      return;
    }
    if (!input.matches('[data-banner-upload],[data-project-upload],[data-post-upload]')) return;
    const form = input.closest('form'),
      // form.elements also holds the header buttons tied to this form.
      buttons = [...form.elements].filter((el) =>
        el.matches('button[type="submit"],[data-save-project-draft]'),
      );
    const editorRevision = form.dataset.revision;
    buttons.forEach((b) => (b.disabled = true));
    try {
      if (!input.files.length) return;
      if (
        input.hasAttribute('data-project-upload') &&
        window.TechouseOfficeUI.projectPhotos(form).length + input.files.length > 3
      )
        throw Error('Each project can have up to 3 images. Remove a photo before adding more.');
      // Elevator photos are smaller, so seven of them keep the saved content light.
      const maxSize = Number(input.dataset.maxSize) || 1440;
      const images = await Promise.all(
        [...input.files].map((file) => upload(file, maxSize, input.dataset.format)),
      );
      const image = images[0];
      if (input.hasAttribute('data-banner-upload')) {
        input.dataset.image = image;
        input.parentElement.querySelector('img').src = image;
        input.parentElement.querySelector('input[type=checkbox]').checked = false;
        updateCustomizer(form);
      } else if (input.hasAttribute('data-project-upload')) {
        if (form.dataset.revision !== editorRevision)
          throw Error(
            'The project editor changed during upload. Select the photos again for this project.',
          );
        window.TechouseOfficeUI.addProjectPhotos(form, images);
      } else {
        const select = form.elements.cover;
        select.add(new Option('Uploaded image', image, true, true));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (error) {
      alert(error.message);
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (form.getAttribute('id') === 'website-customizer') {
      event.preventDefault();
      if (form.dataset.saving === 'true') return;
      const next = structuredClone(data);
      for (const [, selector] of fields) {
        const value = form.elements.namedItem(selector).value.trim();
        if (value && value !== form.elements.namedItem(selector).dataset.default)
          next.text[selector] = value;
        else delete next.text[selector];
      }
      const rate = Number(form.elements.namedItem('electricityRate').value);
      const note = form.elements.namedItem('electricityRateNote').value.trim();
      next.settings = data.settings.contact ? { contact: data.settings.contact } : {};
      if (Number.isFinite(rate) && rate > 0 && rate !== defaultRate())
        next.settings.electricityRate = rate;
      if (note) next.settings.electricityRateNote = note;
      const referralCommission = Number(form.elements.namedItem('referralCommission').value);
      if (
        Number.isFinite(referralCommission) &&
        referralCommission > 0 &&
        referralCommission !== DEFAULT_COMMISSION
      )
        next.settings.referralCommission = referralCommission;
      const mapsKey = form.elements.namedItem('googleMapsKey').value.trim();
      if (mapsKey) next.settings.googleMapsKey = mapsKey;
      const geoapifyKey = form.elements.namedItem('geoapifyKey').value.trim();
      if (geoapifyKey) next.settings.geoapifyKey = geoapifyKey;
      const esriKey = form.elements.namedItem('esriKey').value.trim();
      if (esriKey) next.settings.esriKey = esriKey;
      const bookingUrl = form.elements.namedItem('bookingUrl').value.trim();
      if (bookingUrl) next.settings.bookingUrl = bookingUrl;
      const introSeconds = Number(form.elements.namedItem('introSeconds').value);
      if (Number.isFinite(introSeconds) && introSeconds !== INTRO_DEFAULT)
        next.settings.introSeconds = introSeconds;
      // Always saved, so an empty list means "every page open" rather than the default.
      next.settings.closedDivisions = divisions.filter(
        (id) => !form.elements.namedItem('open-' + id).checked,
      );
      for (const id of [
        ...divisions,
        ...elevatorTypes.map(([type]) => 'elevator-' + type),
        ...brandLogos.map(([brand]) => 'brand-' + brand),
      ]) {
        const input = form.querySelector(`[data-banner-upload="${id}"]`);
        if (form.elements.namedItem('remove-' + id).checked) delete next.images[id];
        else if (input.dataset.image) next.images[id] = input.dataset.image;
      }
      // Freeze the submitted fields until the server responds so later edits cannot
      // accidentally become the baseline for a save that did not include them.
      form.dataset.saving = 'true';
      form.inert = true;
      let saved;
      try {
        saved = await persist(next);
      } finally {
        form.dataset.saving = 'false';
        form.inert = false;
      }
      if (saved) {
        window.TechouseSettingsLock?.lock();
        window.TechouseOfficeUI?.markSaved();
        form.querySelector('#customizer-save-state').textContent = 'All changes saved';
        form.querySelector('#content-status').textContent = window.TechouseAdmin
          ? 'Website changes saved online.'
          : 'Website changes saved in this browser.';
        window.TechouseOfficeShell?.note('On the website. All changes saved.');
        if (event.submitter?.value === 'preview')
          location.hash = form.querySelector('#customizer-about:not([hidden])') ? '/about' : '/';
      }
      if (!saved) window.TechouseOfficeShell?.note('Not saved. Try again.');
      form.dispatchEvent(new CustomEvent('techouse:customizer-saved', { detail: { saved } }));
    }
    if (form.getAttribute('id') === 'project-editor') {
      event.preventDefault();
      if (form.dataset.saving === 'true' || !form.reportValidity()) return;
      const values = Object.fromEntries(new FormData(form));
      // Publish shows the project on the website; Save draft and Take off the website hide it.
      values.status = event.submitter?.hasAttribute('data-publish-project') ? 'published' : 'draft';
      const previous = data.projects.find((p) => p.id === values.projectId);
      const gallery = window.TechouseOfficeUI.projectPhotos(form);
      if (gallery.length > 3) {
        document.querySelector('#project-status').textContent =
          'Keep up to 3 project images before saving.';
        return;
      }
      if (values.status === 'published' && !gallery.length) {
        document.querySelector('#project-status').textContent =
          'Add at least one photo before publishing, or save this project as a draft.';
        window.TechouseOfficeShell.openStep(form, 'photos', true);
        return;
      }
      const project = {
        ...previous,
        id: values.projectId || 'project-' + crypto.randomUUID(),
        division: values.division || 'solar',
        sector: values.sector,
        title: values.title.trim(),
        location: values.location.trim(),
        capacity: values.capacity.trim(),
        description: values.description.trim(),
        ...Object.fromEntries(
          [...projectDetailFields, ...projectStoryFields].map(([name]) => [
            name,
            (values[name] || '').trim(),
          ]),
        ),
        sample: !!values.sample,
        status: values.status,
        image: gallery[0]?.src || '',
        gallery,
        reference: !!previous?.reference,
      };
      if (
        ![project.title, project.location, project.capacity, project.description].every(Boolean)
      ) {
        document.querySelector('#project-status').textContent =
          'Please complete the title, location, key fact and project description.';
        window.TechouseOfficeShell.openStep(form, 'basics', true);
        return;
      }
      const next = structuredClone(data);
      next.projects = previous
        ? next.projects.map((p) => (p.id === project.id ? project : p))
        : [project, ...next.projects];
      // Hold the form still while saving, so nothing typed meanwhile is lost.
      form.dataset.saving = 'true';
      form.inert = true;
      window.TechouseOfficeShell.note('Saving…');
      if (await persist(next)) {
        form.dataset.unsaved = 'false';
        TechouseRouter.replace('/office/projects?id=' + encodeURIComponent(project.id));
        window.TechouseOfficeUI.keepProjectStep(form);
        render();
      } else {
        form.dataset.saving = 'false';
        form.inert = false;
        window.TechouseOfficeShell.note('Not saved. Please try again.');
      }
    }
  });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest(
      '[data-edit-project],[data-delete-project],[data-confirm-delete-project],[data-keep-project],[data-new-project]',
    );
    if (!button) return;
    // Removing asks in place first, the same way inquiries and products do.
    if (button.hasAttribute('data-delete-project')) {
      const id = button.dataset.deleteProject;
      const title = data.projects.find((p) => p.id === id)?.title || 'this project';
      const zone = button.closest('[data-remove-zone]');
      zone.innerHTML = `<div class="oc-confirm"><p>Remove “${escape(title)}” from the website? This cannot be undone.</p><button type="button" class="button outline" data-confirm-delete-project="${escape(id)}">Remove project</button><button type="button" class="button outline" data-keep-project="${escape(id)}">Keep project</button></div>`;
      zone.querySelector('[data-keep-project]').focus();
      return;
    }
    if (button.hasAttribute('data-keep-project')) {
      const zone = button.closest('[data-remove-zone]');
      zone.innerHTML = `<button type="button" class="of-link of-danger" data-delete-project="${escape(button.dataset.keepProject)}">${window.TechouseIcons.icon('delete')}Remove project</button>`;
      zone.firstChild.focus();
      return;
    }
    if (button.hasAttribute('data-confirm-delete-project')) {
      const next = structuredClone(data);
      next.projects = next.projects.filter((p) => p.id !== button.dataset.confirmDeleteProject);
      button.disabled = true;
      if (await persist(next)) {
        document.querySelector('#project-editor').dataset.unsaved = 'false';
        TechouseRouter.replace('/office/projects');
        render();
        window.TechouseOfficeShell.note('Project removed.');
      } else button.disabled = false;
      return;
    }
    // Opening a project is a new address, so the unsaved check and the browser's Back both work.
    TechouseRouter.go(
      button.hasAttribute('data-edit-project')
        ? '/office/projects?id=' + encodeURIComponent(button.dataset.editProject)
        : '/office/projects?new=1',
    );
  });
  const previewFrame =
    new URLSearchParams(location.search).has('office-preview') && window.parent !== window;
  function startPreview(renderPage) {
    let previousView = null,
      latestRevision = -1;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('a')) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );
    window.addEventListener('message', (event) => {
      if (
        event.source !== window.parent ||
        event.origin !== location.origin ||
        event.data?.type !== 'techouse-draft-preview'
      )
        return;
      if (!Number.isInteger(event.data.revision) || event.data.revision <= latestRevision) return;
      latestRevision = event.data.revision;
      const draft = event.data.draft;
      if (!draft || typeof draft.text !== 'object' || typeof draft.images !== 'object') return;
      data.text = Object.fromEntries(
        Object.entries(draft.text).filter(
          ([key, value]) => fields.some((field) => field[1] === key) && typeof value === 'string',
        ),
      );
      data.images = Object.fromEntries(
        Object.entries(draft.images).filter(
          ([key, value]) =>
            (divisions.includes(key) || /^(elevator|brand)-[a-z]+$/.test(key)) &&
            typeof value === 'string',
        ),
      );
      const introSeconds = Number(draft.settings?.introSeconds);
      if (Number.isFinite(introSeconds) && introSeconds >= 1 && introSeconds <= 5)
        data.settings.introSeconds = introSeconds;
      if (Array.isArray(draft.settings?.closedDivisions))
        data.settings.closedDivisions = draft.settings.closedDivisions.filter((id) =>
          divisions.includes(id),
        );
      const view = event.data.view || 'opening';
      const url = new URL(location.href);
      // A division's own page, open or closed.
      if (view === 'division' && divisions.includes(event.data.division)) {
        url.hash = '/divisions/' + event.data.division;
        history.replaceState(null, '', url.href);
        renderPage();
        previousView = view;
        document.documentElement.dataset.previewRevision = String(latestRevision);
        return;
      }
      // Elevator photos and logos preview on the Elevators page, at the slot being edited.
      if (view === 'elevator-photos') {
        url.hash = '/divisions/elevators';
        history.replaceState(null, '', url.href);
        renderPage();
        window.TechouseElevators?.focus(event.data.photo);
        previousView = view;
        document.documentElement.dataset.previewRevision = String(latestRevision);
        return;
      }
      url.hash = view === 'about' ? '/about' : '/';
      history.replaceState(null, '', url.href);
      window.techouseIntroStarted = !(event.data.animate && view === 'opening');
      window.TechouseExperience.setCompanyPreview?.(view === 'landing-about' && event.data.animate);
      const rebuild =
        previousView !== view ||
        event.data.animate ||
        document.querySelector('.division-landing.intro-playing');
      if (rebuild) renderPage();
      else {
        const group = view === 'about' ? 'about' : 'home';
        for (const [page, selector] of fields) {
          if (page !== group || !Object.hasOwn(data.text, selector)) continue;
          const node = document.querySelector(selector);
          if (node && node.textContent !== data.text[selector])
            node.textContent = data.text[selector];
        }
        if (group === 'home')
          for (const id of divisions) {
            const background = document.querySelector(`[data-banner="${id}"] .banner-background`);
            const src = imageURL(data.images[id]);
            if (!background) continue;
            // Both layers must use the same image after upload, reset or preview edits.
            background.querySelectorAll('img').forEach((image) => {
              if (image.getAttribute('src') !== src) image.src = src;
            });
          }
      }
      previousView = view;
      document.documentElement.dataset.previewRevision = String(latestRevision);
      if (view === 'landing-about') {
        const section = document.querySelector('#company');
        if (section) window.scrollTo({ top: section.offsetTop, behavior: 'instant' });
      }
      if (view === 'banners') {
        document.querySelectorAll('[data-banner]').forEach((banner) => {
          const selected = banner.dataset.banner === event.data.division;
          banner.style.outline = selected ? '4px solid #e5bf78' : '';
          banner.style.outlineOffset = '-4px';
          banner.style.opacity = selected ? '1' : '.65';
        });
      }
    });
    window.parent.postMessage(
      { type: 'techouse-preview-ready' },
      location.origin === 'null' ? '*' : location.origin,
    );
  }
  return {
    syncProjectDivision,
    imageURL,
    apply,
    page,
    projectsPage,
    loadProject,
    snapshot: () => structuredClone(data),
    commission,
    commissionText,
    // Back office → Solar products saves the whole catalogue list through the same content save.
    // Throws with a readable message so the editor can show it inline.
    async saveProducts(products) {
      const next = { ...structuredClone(data), products };
      if (window.TechouseAdmin) {
        data = await window.TechousePlatform.saveContent(next);
        return;
      }
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        throw Error('This browser could not save the catalogue. Try smaller images.');
      }
      data = next;
    },
    contact,
    async saveContact(contactDetails) {
      const next = structuredClone(data);
      next.settings.contact = contactDetails;
      data = await window.TechousePlatform.saveContent(next);
    },
    isClosed: (id) => closedDivisions().includes(id),
    pageTitle: (id) => (Object.hasOwn(editPages, id) ? editPages[id].title : ''),
    closedDivisions: () => [...closedDivisions()],
    customizationSnapshot: () => structuredClone({ text: data.text, images: data.images }),
    previewFrame,
    startPreview,
  };
})();

// Protect an unfinished project when selecting another record or refreshing.
document.addEventListener('input', (event) => {
  const editor = event.target.closest('#project-editor');
  if (editor) {
    editor.dataset.unsaved = 'true';
    window.TechouseOfficeShell?.note('Not saved yet.');
  }
});
window.addEventListener('beforeunload', (event) => {
  if (document.querySelector('#project-editor')?.dataset.unsaved === 'true') {
    event.preventDefault();
    event.returnValue = '';
  }
});
window.addEventListener(
  'hashchange',
  (event) => {
    if (document.querySelector('#project-editor')?.dataset.unsaved !== 'true') return;
    if (confirm('Discard your unsaved project changes and leave this page?')) return;
    history.replaceState(null, '', event.oldURL);
    event.stopImmediatePropagation();
  },
  true,
);
