/**
 * Solar catalogue data and category templates.
 * Staff edit products in Back office → Solar products (content.products). Until the first save,
 * the built-in records below are shown; they are also the back office's starting list.
 */
window.TechouseCatalogue = (() => {
  const builtIn = [
    {
      category: 'panels',
      title: 'QM210RTHCD Series',
      capacity: '620–640 W',
      subtitle: 'N-type bifacial modules',
      specs: [
        'Up to 23.7% module efficiency',
        '2382 × 1134 × 30 mm',
        '32.5 kg',
        '80% ± 5% bifaciality',
      ],
      image: 'assets/skyworth-products/module-g12r.png',
      websiteModel: 'G12R SERIES',
      imageSource: 'https://www.skyworth-pv.com/product/pv-module/modules/g12r-series',
      pdf: 'assets/Solar Documents/Skyworth Materials/Solar Panels/QM210RTHCD-620-640W-66-High Efficiency Series.pdf',
    },
    {
      category: 'panels',
      title: 'QM210NTHCD Series',
      capacity: '710–730 W',
      subtitle: 'High Efficiency Series-66',
      specs: [
        'Up to 23.6% module efficiency',
        '2384 × 1303 × 33 mm',
        '37.9 kg',
        '80% ± 5% bifaciality',
      ],
      image: 'assets/skyworth-products/module-g12.png',
      websiteModel: 'G12 SERIES',
      imageSource: 'https://www.skyworth-pv.com/product/pv-module/modules/g12-series',
      pdf: 'assets/Solar Documents/Skyworth Materials/Solar Panels/QM210NTHCD-710-730W-66-High Efficiency Series.pdf',
    },
    {
      category: 'panels',
      title: 'QM192AFCD BC Series',
      capacity: '650–685 W',
      subtitle: 'Back-contact modules',
      specs: [
        '24.1–25.4% module efficiency',
        '2382 × 1134 × 30 mm',
        '32.2 kg',
        '144 cells (72 × 2)',
      ],
      image: 'assets/skyworth-products/module-m10.png',
      websiteModel: 'M10 SERIES',
      imageSource: 'https://www.skyworth-pv.com/product/pv-module/modules/m10-series',
      pdf: 'assets/Solar Documents/Skyworth Materials/Solar Panels/QM192AFCD-650-685-72-BC Module.pdf',
    },
    {
      category: 'inverters',
      title: 'SWH Single Phase Hybrid G2',
      capacity: '3–12 kW',
      subtitle: 'Low-voltage hybrid inverter',
      specs: [
        '3 / 3.6 / 5 / 6 / 8 / 10 / 12 kW models',
        'IP66 ingress protection',
        'Up to 6 units in parallel operation',
        '20 A maximum DC input per string',
      ],
      image: 'assets/skyworth-products/hybrid-lv.png',
      websiteModel: 'SWH 3–6KL-S1',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/residential-ess/svh-3-6kl-s1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Inverters/SWH3-12KW--T1-G2 Single Phase Hybrid Inverter (LV).pdf',
    },
    {
      category: 'inverters',
      title: 'SWH Single Phase Hybrid SR',
      capacity: '3.6–6 kW',
      subtitle: 'Low-voltage hybrid inverter',
      specs: [
        'SWH3600L-S1-SR to SWH6000L-S1-SR',
        '48 V rated battery voltage',
        'IP65 ingress protection',
        '97.5% maximum efficiency',
      ],
      image: 'assets/skyworth-products/hybrid-lv.png',
      websiteModel: 'SWH 3–6KL-S1',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/residential-ess/svh-3-6kl-s1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Inverters/SWH3.6-6 kW  SR Single-phase Hybrid Inverter (Low Voltage).pdf',
    },
    {
      category: 'inverters',
      title: 'SW Three Phase On-grid',
      capacity: '30 / 40 / 50 kW',
      subtitle: 'Commercial on-grid inverter',
      specs: [
        'SW030KTL-T1-G2 / SW040KTL-T1-G2 / SW050KTL-T1-G2',
        '2 / 3 / 4 MPPTs respectively',
        'Up to 98.7% maximum efficiency',
        'IP66 ingress protection',
      ],
      image: 'assets/skyworth-products/ongrid-30-50.png',
      websiteModel: 'SW030–050 KTL-T1-G2',
      imageSource: 'https://www.skyworth-pv.com/product/pv-inverter/business/sw030-050-ktl-t1-g2',
      pdf: 'assets/Solar Documents/Skyworth Materials/Inverters/SW30-50  kW Three-Phase On-grid Inverter.pdf',
    },
    {
      category: 'inverters',
      title: 'SW Three Phase On-grid',
      capacity: '75–125 kW',
      subtitle: 'Large commercial on-grid inverter',
      specs: [
        '75 / 100 / 110 / 125 kW models',
        '8 or 10 MPPTs, depending on model',
        'Up to 99.0% maximum efficiency',
        'IP66 ingress protection',
      ],
      image: 'assets/skyworth-products/ongrid-40-60.png',
      websiteModel: 'SW40–60KTL-T1',
      imageSource: 'https://www.skyworth-pv.com/product/pv-inverter/business/sw40-60ktl-t1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Inverters/SW75-125kW-Three Phase On-grid Inverter.pdf',
    },
    {
      category: 'inverters',
      title: 'SWH Three Phase Hybrid G2',
      capacity: '50–100 kW',
      subtitle: 'High-voltage hybrid inverter',
      specs: [
        '50 / 75 / 80 / 99.99 / 100 kW nominal models',
        'Dual independent battery inputs',
        'IP66 ingress protection',
        'Backup switching requires the specified STS equipment',
      ],
      image: 'assets/skyworth-products/hybrid-hv.png',
      websiteModel: 'SVH 29–50KH-T1',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/c-i-ess/swh-29-50kh-t1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Inverters/SWH50-100KH-T1-G2（HV).pdf',
    },
    {
      category: 'batteries',
      title: 'SWR Low Voltage Battery',
      capacity: '5.12 / 10.49 / 16.07 kWh',
      subtitle: 'Lithium battery energy storage',
      specs: [
        'SWR5.12-L2-SW-SA / SWR10.49-L2-SW-SA / SWR16.07-L2-SW-SA',
        '51.2 V rated voltage · LFP chemistry',
        'IP30 protection',
        'Wall or floor mounting',
      ],
      image: 'assets/skyworth-products/battery-hv.png',
      websiteModel: 'SWR5.12–20.48-H1',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/residential-ess/svr-5-20k-h1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Batteries/SWR 5.1210.4916.07 kWh.pdf',
    },
    {
      category: 'batteries',
      title: 'SWR Residential Storage',
      capacity: '5 kWh usable',
      subtitle: 'Residential PV & battery solutions',
      specs: [
        'SWR5.12-H1-GS / SWR5.12-L1-GW / SWR5.12-L2-GR',
        'LFP chemistry',
        'High- and low-voltage options',
        'Protection and mounting vary by model; see brochure',
      ],
      image: 'assets/skyworth-products/battery-hv.png',
      websiteModel: 'SWR5.12–20.48-H1',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/residential-ess/svr-5-20k-h1',
      pdf: 'assets/Solar Documents/Skyworth Materials/Batteries/EN_Residential PV & Battery-202604.pdf',
    },
    {
      category: 'batteries',
      title: 'Commercial & Industrial Storage',
      capacity: '61.4–261.25 kWh',
      subtitle: 'PV & battery solution range',
      specs: [
        'SWC61.4-H1-GC / SWC102.4-H1-GC / SWC112.6-H1-GC',
        'SWS-P125E261-HC-G2: 261.25 kWh nominal energy',
        'LFP chemistry',
        'System design and cooling depend on the selected model',
      ],
      image: 'assets/skyworth-products/storage-cabinet.png',
      websiteModel: 'SWS-P100E215-HC',
      imageSource:
        'https://www.skyworth-pv.com/product/battery-storage-system/c-i-ess/sws-p100e215-hc',
      pdf: 'assets/Solar Documents/Skyworth Materials/Batteries/EN_C&I PV & Battery-202604.pdf',
    },
  ];
  builtIn.forEach((p, i) => Object.assign(p, { id: `builtin-${i + 1}`, status: 'published' }));
  const esc = (v = '') =>
    String(v).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  // Saved catalogue when staff have saved one, otherwise the built-in records. Drafts never show.
  const all = () => {
    if (previewList) return previewList;
    const saved = window.TechouseContent?.snapshot().products;
    return Array.isArray(saved) ? saved : builtIn;
  };
  // Back office → Solar products → Page preview loads this page in a frame (?products-preview)
  // and sends the unsaved product list, so staff see the page before saving.
  const productsPreview =
    new URLSearchParams(location.search).has('products-preview') && window.parent !== window;
  let previewList = null,
    previewFocus = '';
  let products = [];
  const published = () => (products = all().filter((p) => p.status !== 'draft'));
  const imageURL = (src) =>
    /^(data:image\/(jpeg|png|webp);base64,|assets\/|\/media\/[a-f0-9]{64}\.)/.test(src || '') ? src : '';
  const pdfURL = (pdf) =>
    /^https:\/\//.test(pdf || '') ? pdf : /^assets\//.test(pdf || '') ? encodeURI(pdf) : '';
  // One catalogue card; the back office uses the same markup for its live preview.
  // On the public page `index` adds the phone layout: the light behind the picture and spec boxes.
  function card(p, index, chosen) {
    const paged = Number.isInteger(index);
    const cutout = paged && cutouts[p.image];
    const icon = window.TechouseIcons.icon('arrow_outward');
    const image = imageURL(p.image);
    const pdf = pdfURL(p.pdf);
    const specs = (p.specs || []).filter(Boolean);
    return `<article class="catalogue-product${previewFocus && p.id === previewFocus ? ' is-previewed' : ''}${paged ? ` light-${index % 3}${chosen ? ' is-chosen' : ''}${cutout ? '' : ' is-framed'}` : ''}" data-product-id="${esc(p.id || '')}">
        <figure class="catalogue-product-figure"><div class="catalogue-image">${cutout ? `<picture><source media="(max-width: 600px)" srcset="${cutout}">` : ''}${image ? `<img src="${esc(image)}" alt="${esc(p.websiteModel ? `Skyworth ${p.websiteModel} product-family illustration` : p.title)}" loading="lazy">` : ''}${cutout ? '</picture>' : ''}</div></figure>
        <div class="catalogue-copy"><h2>${esc(p.title)}</h2>${p.subtitle ? `<span class="catalogue-product-kicker">${esc(p.subtitle)}</span>` : ''}${p.capacity ? `<strong class="catalogue-capacity"${paged && p.capacity.length > 6 ? ` data-length="${p.capacity.length > 10 ? 'longer' : 'long'}"` : ''}>${paged && p.capacity.includes(' / ') ? `<span class="pd-wide">${esc(p.capacity)}</span><span class="pd-phone">${sizes(p.capacity)}</span>` : esc(p.capacity)}</strong>` : ''}
        ${specs.length || p.websiteModel ? `<details class="model-specifications"><summary>Technical details</summary>${p.websiteModel ? `<p class="catalogue-image-reference">Website image: ${esc(p.websiteModel)} · related product family</p>` : ''}<ul>${specs.map((spec) => `<li>${esc(spec)}</li>`).join('')}</ul></details>${paged ? specBoxes(specs, p.websiteModel) : ''}` : ''}
        <div class="catalogue-actions">${pdf ? `<a class="button small" href="${esc(pdf)}" target="_blank" rel="noopener">View datasheet ${icon}</a>` : ''}<a class="text-link" href="/inquiry?division=solar">Enquire${paged ? `<span class="pd-phone"> about this ${nouns[p.category] || 'model'}</span>` : ''} ${icon}</a></div></div>
      </article>`;
  }
  // Phones: transparent, trimmed copies of the pictures above for the dark product stage. Any other
  // picture, such as one staff upload, shows in a frame instead.
  const cutouts = {
    'assets/skyworth-products/module-g12r.png': 'assets/solar-phone/module-g12r.webp',
    'assets/skyworth-products/module-g12.png': 'assets/solar-phone/module-g12.webp',
    'assets/skyworth-products/hybrid-hv.png': 'assets/solar-phone/hybrid-hv.webp',
    'assets/skyworth-products/module-m10.png': 'assets/solar-phone/module-m10.webp',
    'assets/skyworth-products/hybrid-lv.png': 'assets/solar-phone/hybrid-lv.webp',
    'assets/skyworth-products/battery-hv.png': 'assets/solar-phone/battery-hv.webp',
    'assets/skyworth-products/storage-cabinet.png': 'assets/solar-phone/storage-cabinet.webp',
    'assets/solar-models/bc-module.webp': 'assets/solar-phone/bc-module.webp',
    'assets/solar-models/hybrid-sr.png': 'assets/solar-phone/hybrid-sr.webp',
    'assets/solar-models/swr-low.png': 'assets/solar-phone/swr-low.webp',
    'assets/solar-models/swr-residential.png': 'assets/solar-phone/swr-residential.webp',
    'assets/solar-models/commercial-storage.png': 'assets/solar-phone/commercial-storage.webp',
  };
  const nouns = { panels: 'panel', inverters: 'inverter', batteries: 'battery' };
  // A spec line names its own label ("32.5 kg", "IP66 ingress protection"); one that does not
  // match keeps its full wording under Details.
  const specLabels = [
    ['Efficiency', /^(.*\d%(?: maximum)?)(?: module)? efficiency$/i],
    ['Weight', /^([\d.,]+ ?kg)$/i],
    ['Size', /^([\d.,]+(?: ?[×x] ?[\d.,]+){2} ?mm)$/i],
    ['Bifaciality', /^(.*%) bifaciality$/i],
    ['Models', /^(.* k?W(?: nominal)?) models$/i],
    ['Protection', /^(IP\w+)(?: ingress)? protection$/i],
    ['Chemistry', /^([\w-]+) chemistry$/i],
    ['Mounting', /^(.+) mounting$/i],
  ];
  function specBoxes(specs, pictured) {
    const boxes = [];
    const rest = [];
    for (const spec of specs) {
      const [label, pattern] = specLabels.find(([, test]) => test.test(spec)) || [];
      if (label) boxes.push([label, spec.match(pattern)[1]]);
      else rest.push(spec);
    }
    const short = boxes.filter(([, value]) => value.length <= 14);
    const long = boxes.filter(([, value]) => value.length > 14);
    // An odd box at the end of the pairs takes the full width.
    if (short.length % 2) long.push(short.pop());
    const box = ([label, value], wide) =>
      `<div${wide ? ' class="is-wide"' : ''}><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
    return `<dl class="catalogue-spec-boxes pd-phone">${short.map((b) => box(b)).join('')}${long.map((b) => box(b, true)).join('')}${rest.length ? `<div class="is-wide"><dt>Details</dt>${rest.map((spec) => `<dd class="is-plain">${esc(spec)}</dd>`).join('')}</div>` : ''}</dl>${pictured ? `<p class="catalogue-pictured pd-phone">Pictured: ${esc(pictured)}</p>` : ''}`;
  }
  // "5.12 / 10.49 / 16.07 kWh" only wraps after a slash on phones.
  const sizes = (text) =>
    String(text)
      .split(' / ')
      .map((part, i, all) => (i < all.length - 1 ? `<span>${esc(part)} /</span>` : esc(part)))
      .join(' ');
  // Phones show one model at a time, chosen from these buttons.
  function modelChips(list) {
    if (list.length < 2) return '';
    const names = list.map((p) => p.capacity || p.title);
    const columns = names.every((name) => name.length <= 11) && list.length % 3 === 0 ? 3 : 2;
    return `<div class="catalogue-models pd-phone" role="group" aria-label="Models" data-columns="${columns}">${list
      .map(
        (p, i) =>
          `<button type="button" data-model="${i}" aria-pressed="${i === chosenModel(list)}">${sizes(names[i])}${p.capacity ? `<span class="visually-hidden">, ${esc(p.title)}</span>` : ''}</button>`,
      )
      .join('')}</div>`;
  }
  // The model staff are editing opens first in the back office's page preview.
  const chosenModel = (list) =>
    Math.max(0, previewFocus ? list.findIndex((p) => p.id === previewFocus) : 0);
  document.addEventListener('click', (event) => {
    const chip = event.target.closest('.catalogue-models [data-model]');
    if (!chip) return;
    const list = chip.closest('.catalogue-products');
    list
      .querySelectorAll('[data-model]')
      .forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
    list
      .querySelectorAll('.catalogue-product')
      .forEach((product, i) => product.classList.toggle('is-chosen', i === +chip.dataset.model));
  });
  const phoneLabels = { panels: 'Panels', inverters: 'Inverters', batteries: 'Batteries' };
  const labels = { panels: 'Solar panels', inverters: 'Inverters', batteries: 'Battery storage' };
  function page(category) {
    if (!labels[category])
      return '<section class="container page-hero"><h1>Product category unavailable.</h1><a href="/divisions/solar">Return to Solar</a></section>';
    published();
    const selected = products.filter((p) => p.category === category);
    const introductions = {
      panels:
        'Start with the surface that captures the sun. Explore module ranges and compare the details that matter for your roof.',
      inverters:
        'Connect solar generation to everyday use. Explore on-grid and hybrid ranges for your property.',
      batteries:
        'Make room for energy beyond daylight. Explore storage ranges for homes, businesses and larger facilities.',
    };
    const icon = window.TechouseIcons.icon('arrow_outward');
    return `<article class="catalogue-page catalogue-refined" data-category="${category}"><div class="container">
      <div class="breadcrumb"><a href="/">Home</a><span>/</span><a href="/divisions/solar">Solar</a><span>/</span><span>${labels[category]}</span></div>
      <section class="catalogue-intro catalogue-banner" aria-labelledby="catalogue-title"><img class="catalogue-banner-image" src="assets/skyworth-products/${category}.jpg" alt="Skyworth ${labels[category]} product-family scene" fetchpriority="high"><div class="catalogue-banner-shade"></div>
        <div><h1 id="catalogue-title"><span class="pd-wide">${labels[category]}.</span><span class="pd-phone">Solar equipment</span></h1></div>
        <div class="catalogue-intro-copy"><p>${introductions[category]}</p></div>
      </section>
      <nav class="catalogue-tabs" aria-label="Product categories">${Object.entries(labels)
        .map(
          ([id, label]) =>
            `<a href="/divisions/solar/products/${id}" ${id === category ? 'aria-current="page"' : ''}><span class="pd-wide">${label}</span><span class="pd-phone">${phoneLabels[id]}</span><span class="catalogue-tab-count" aria-label="${products.filter((product) => product.category === id).length} items">${products.filter((product) => product.category === id).length}</span></a>`,
        )
        .join('')}</nav>
      <div class="catalogue-products">${modelChips(selected)}${
        selected.map((p, i) => card(p, i, i === chosenModel(selected))).join('') ||
        `<div class="catalogue-empty"><h2>Models are being updated.</h2><p>Our solar team can recommend ${labels[category].toLowerCase()} for your property in the meantime.</p><a class="text-link" href="/inquiry?division=solar">Talk to our solar team ${icon}</a></div>`
      }</div>
      <div class="catalogue-footnote"><p>Specifications follow the linked manufacturer datasheets. Website images illustrate related Skyworth product families; the image model is named in Technical details and may differ from the listed range.</p><p>Our team can confirm exact equipment, compatibility and availability for your project.</p></div>
      <section class="catalogue-partnership" aria-label="Techouse and Skyworth partnership"><div class="catalogue-partner-identity"><span>TECHOUSE × SKYWORTH</span><strong>Skyworth</strong><small>Direct solar partner</small></div><div class="catalogue-partner-message"><h2>Skyworth equipment.<br>Your project, with Techouse.</h2><p>Talk to our solar team about panels, inverters and battery storage suited to your property.</p><a class="text-link" href="/inquiry?division=solar">Talk to our solar team ${icon}</a></div></section>
      <a class="back-divisions" href="/divisions/solar">← Back to Solar energy</a>
    </div></article>`;
  }
  function showcase() {
    const groups = [
      ['panels', '01 / GENERATE', 'Solar panels', 'panels.jpg', 'M10-series illustration'],
      ['inverters', '02 / CONVERT', 'Inverters', 'inverters.jpg', 'SWH 3–6KL-S1 illustration'],
      [
        'batteries',
        '03 / STORE',
        'Battery storage',
        'batteries.jpg',
        'SWR high-voltage range illustration',
      ],
    ];
    return `<div class="skyworth-showcase">${groups
      .map(([category, , title, image, caption]) => {
        return `<article class="skyworth-range-card"><div class="skyworth-range-visual"><img src="assets/skyworth-products/${image}" alt="Skyworth ${caption}" loading="lazy"></div><div class="skyworth-range-copy"><h3>${title}</h3><a class="text-link" href="/divisions/solar/products/${category}" aria-label="View all ${title.toLowerCase()} models">View all models ${window.TechouseIcons.icon('arrow_outward')}</a></div></article>`;
      })
      .join(
        '',
      )}</div><p class="catalogue-note">Images illustrate Skyworth product families; exact model appearance and availability require confirmation.</p>`;
  }
  const categoryOrder = ['panels', 'inverters', 'batteries'];
  const slideMotion = { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' };
  const preloadedBanners = new Set();
  let finishSlide = () => {};
  let resizeFrame = 0;

  function categoryDocument(category) {
    const template = document.createElement('template');
    template.innerHTML = page(category);
    return template.content;
  }

  // Keep the banner stable; let the product area fit each category’s natural height.
  function revealBanner() {
    finishSlide();
    const catalogue = document.querySelector('.catalogue-page:not([data-preview])');
    if (!catalogue) return;
    const container = catalogue.querySelector('.container');
    const measure = document.createElement('div');
    measure.className = 'catalogue-page catalogue-refined';
    Object.assign(measure.style, {
      position: 'absolute',
      visibility: 'hidden',
      pointerEvents: 'none',
      width: container.clientWidth + 'px',
      left: '0',
      top: '0',
    });
    measure.inert = true;
    document.body.append(measure);
    let bannerHeight = 0;
    for (const category of categoryOrder) {
      const content = categoryDocument(category);
      measure.replaceChildren(content.querySelector('.catalogue-banner'));
      bannerHeight = Math.max(
        bannerHeight,
        measure.querySelector('.catalogue-banner').getBoundingClientRect().height,
      );
      if (!preloadedBanners.has(category)) {
        const image = new Image();
        image.src = 'assets/skyworth-products/' + category + '.jpg';
        preloadedBanners.add(category);
      }
    }
    measure.remove();
    catalogue.style.setProperty('--catalogue-banner-height', Math.ceil(bannerHeight) + 'px');
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('.catalogue-tabs a');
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
    if (link.hasAttribute('aria-current')) return;
    finishSlide();
    const catalogue = document.querySelector('.catalogue-page:not([data-preview])');
    const current = catalogue.dataset.category;
    const next = link.getAttribute('href').split('/').pop();
    const direction = categoryOrder.indexOf(next) > categoryOrder.indexOf(current) ? 1 : -1;
    const content = categoryDocument(next);
    const animations = [],
      cleanups = [];
    // Phones swap the model at once: the heading above it stays the same.
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce), (max-width: 600px)').matches;
    for (const selector of ['.catalogue-banner', '.catalogue-products']) {
      const outgoing = catalogue.querySelector(selector);
      const incoming = content.querySelector(selector);
      const frame = document.createElement('div');
      frame.className = 'catalogue-slide-viewport';
      const track = document.createElement('div');
      track.className = 'catalogue-slide-track';
      const startHeight = outgoing.getBoundingClientRect().height;
      frame.style.height = startHeight + 'px';
      if (selector === '.catalogue-banner') frame.classList.add('catalogue-slide-banner');
      outgoing.before(frame);
      frame.append(track);
      track.append(...(direction > 0 ? [outgoing, incoming] : [incoming, outgoing]));
      outgoing.inert = true;
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
      incoming.querySelectorAll('img').forEach((image) => {
        image.loading = 'eager';
      });
      const endHeight = incoming.getBoundingClientRect().height;
      frame.style.height = endHeight + 'px';
      if (!reducedMotion && Math.abs(startHeight - endHeight) > 1)
        animations.push(
          frame.animate(
            [{ height: startHeight + 'px' }, { height: endHeight + 'px' }],
            slideMotion,
          ),
        );
      const from = direction > 0 ? 'translateX(0)' : 'translateX(-50%)';
      const to = direction > 0 ? 'translateX(-50%)' : 'translateX(0)';
      track.style.transform = to;
      if (!reducedMotion)
        animations.push(track.animate([{ transform: from }, { transform: to }], slideMotion));
      cleanups.push(() => frame.replaceWith(incoming));
    }
    catalogue.dataset.category = next;
    catalogue.querySelector('.breadcrumb > span:last-child').textContent = labels[next];
    catalogue.querySelectorAll('.catalogue-tabs a').forEach((tab) => {
      if (tab === link) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    document.title = 'Skyworth ' + labels[next] + ' — Techouse';
    TechouseRouter.push(link.getAttribute('href'));
    let finished = false;
    finishSlide = () => {
      if (finished) return;
      finished = true;
      animations.forEach((animation) => animation.cancel());
      cleanups.forEach((cleanup) => cleanup());
      if (finishSlide === finish) finishSlide = () => {};
    };
    const finish = finishSlide;
    Promise.all(animations.map((animation) => animation.finished.catch(() => {}))).then(finish);
  });
  window.addEventListener('resize', () => {
    if (resizeFrame || !document.querySelector('.catalogue-page:not([data-preview])')) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      revealBanner();
    });
  });
  if (productsPreview) {
    // Stay on the preview page: links elsewhere do nothing; the category tabs still work.
    document.addEventListener(
      'click',
      (event) => {
        const link = event.target.closest('a[href]');
        if (!link || link.closest('.catalogue-tabs')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (
        event.source !== window.parent ||
        event.origin !== location.origin ||
        data?.type !== 'techouse-products-preview' ||
        !Array.isArray(data.products) ||
        !labels[data.category]
      )
        return;
      previewList = data.products.filter((p) => p && typeof p === 'object' && labels[p.category]);
      const target = '/divisions/solar/products/' + data.category;
      const moved = TechouseRouter.current().split('?')[0] !== target;
      const refocus = moved || data.focus !== previewFocus;
      previewFocus = data.focus || '';
      const y = scrollY;
      if (moved) TechouseRouter.replace(target + location.search);
      window.render?.();
      const card = previewFocus
        ? document.querySelector(`[data-product-id="${CSS.escape(previewFocus)}"]`)
        : null;
      if (refocus && card) card.scrollIntoView({ block: 'center', behavior: 'instant' });
      else window.scrollTo({ top: y, behavior: 'instant' });
    });
    window.parent.postMessage({ type: 'techouse-products-preview-ready' }, location.origin);
  }
  // The back office checks that every linked datasheet still loads.
  const datasheets = () => [
    ...new Set(
      published()
        .map((p) => p.pdf)
        .filter((pdf) => /^assets\//.test(pdf || '')),
    ),
  ];
  // Every datasheet bundled with the site, for the back office's datasheet picker.
  const bundledDatasheets = () => [...new Set(builtIn.map((p) => p.pdf))];
  return {
    page,
    showcase,
    revealBanner,
    datasheets,
    card,
    labels,
    all,
    bundledDatasheets,
    builtIn: () => structuredClone(builtIn),
  };
})();
