/**
 * Division page templates, illustrative solar budget calculation, and shared page transitions.
 * Production email, database storage, and engineering assessment are not implemented here.
 */
/* Dedicated division experiences and banner-to-page navigation. */
window.TechouseDivisions = (() => {
  let entering = false;
  // BASE SOLAR MARKUP: solar-journey.js rearranges these sections before other enhancements mount.
  const solar = `<section class="partner-band"><span>Techouse Solar / our partner</span><div><strong>Skyworth</strong><p>Your direct Skyworth partner.<br>One conversation, from product selection to your solar project.</p></div></section>
  <section class="division-section" id="products"><div class="section-heading"><h2>Good energy.<br>Working together.</h2><p>Discover Skyworth panels, inverters and storage systems. Explore each range, compare specifications and view the manufacturer’s datasheets.</p></div><div class="product-grid">
  <article><div class="product-art brochure-art"><img src="assets/solar-catalogue/datasheet-10.jpg" alt="Skyworth 620–640 W solar panel brochure" loading="lazy"></div><h3>Solar panels</h3><p>Capture sunlight for your home or business. Panel selection follows your available space and energy goals.</p><a href="/divisions/solar/products/panels">Explore panels ↗</a></article>
  <article><div class="product-art brochure-art"><img src="assets/solar-catalogue/datasheet-5.jpg" alt="Skyworth 3–12 kW hybrid inverter brochure" loading="lazy"></div><h3>Inverters</h3><p>Connect generation to everyday use. Explore grid-tied or hybrid configurations with the team.</p><a href="/divisions/solar/products/inverters">Explore inverters ↗</a></article>
  <article><div class="product-art brochure-art"><img src="assets/solar-catalogue/datasheet-2.jpg" alt="Skyworth SWR battery range brochure" loading="lazy"></div><h3>Battery storage</h3><p>Discuss backup priorities and storage options for a system designed around your needs.</p><a href="/divisions/solar/products/batteries">Explore battery storage ↗</a></article></div><p class="catalogue-note">Skyworth product ranges · Select a category to explore models and datasheets.</p></section>
  <section class="project-showcase division-section" id="projects"><div class="section-heading"><h2>Energy, put to work.</h2><p>A home for our completed solar installations. Project photos, locations and system details will appear here as the portfolio is added.</p></div><div class="project-placeholder"><img src="assets/solar.jpg" alt="Illustrative solar rooftop, not a completed Techouse installation" loading="lazy"><div><span>Past projects / portfolio preview</span><h3>The next story<br>starts on a rooftop.</h3><p>Approved Techouse project stories coming soon.</p></div></div></section>
  <section class="estimator division-section" id="estimator"><div class="section-heading"><h2>What could solar<br>look like for you?</h2><p>See what solar could save you each month using editable sample assumptions. A site assessment and equipment selection will determine your final proposal.</p></div><form id="solar-estimator"><div class="estimate-inputs"><label class="solar-bill-field">Your monthly electricity bill<span class="solar-bill-input"><span aria-hidden="true">₱</span><input name="bill" type="number" inputmode="numeric" min="500" max="5000000" step="100" placeholder="Enter amount" required aria-describedby="solar-bill-note"></span><small id="solar-bill-note">Any recent bill is fine. Round numbers work.</small></label><div class="solar-questions"><p class="solar-question-count"><i aria-hidden="true"></i><i aria-hidden="true"></i><span aria-live="polite">Question 1 of 2</span></p><div class="solar-answer" data-answer="nightShare" hidden>${window.TechouseIcons.icon('check')}<span>Most use</span><b></b><button type="button" data-change="nightShare">Change<span class="visually-hidden"> when you use the most electricity</span></button></div><fieldset class="solar-tile-choices solar-usage-choices" data-question="nightShare"><legend>When do you use the most electricity?</legend><div><label><input type="radio" name="nightShare" value="25" required><span>${window.TechouseIcons.icon('light_mode')}<strong>Mostly daytime</strong><small>Shop hours, home office</small><em class="solar-suggest" hidden></em></span></label><label><input type="radio" name="nightShare" value="50" required><span>${window.TechouseIcons.icon('routine')}<strong>Day and night</strong><small>Spread through the day</small><em class="solar-suggest" hidden></em></span></label><label><input type="radio" name="nightShare" value="75" required><span>${window.TechouseIcons.icon('dark_mode')}<strong>Mostly at night</strong><small>Aircon and lights after dark</small><em class="solar-suggest" hidden></em></span></label></div></fieldset><div class="solar-answer" data-answer="offset" hidden>${window.TechouseIcons.icon('check')}<span>Solar covers</span><b></b><button type="button" data-change="offset">Change<span class="visually-hidden"> how much solar should cover</span></button></div><fieldset class="solar-tile-choices solar-coverage-choices" data-question="offset" hidden><legend>How much of your bill should solar take on?</legend><div><label><input type="radio" name="offset" value="50" required><span>${window.TechouseIcons.icon('power')}<strong>Just the essentials</strong><small>Lights, fans, fridge, Wi‑Fi</small><em class="solar-suggest" hidden></em></span></label><label><input type="radio" name="offset" value="80" required><span>${window.TechouseIcons.icon('electric_bolt')}<strong>Essentials and more</strong><small>Plus aircon and appliances</small><em class="solar-suggest">Suggested</em></span></label><label><input type="radio" name="offset" value="95" required><span>${window.TechouseIcons.icon('home')}<strong>Most of my bill</strong><small>Solar as your main power</small><em class="solar-suggest" hidden></em></span></label></div></fieldset></div><input type="hidden" name="sector" value="Residential"><details class="solar-fine-tune"><summary>Using <b data-rate-summary>₱16/kWh</b> · Fine-tune (optional)</summary><label>Electricity rate (₱ / kWh)<input name="rate" type="number" min="1" max="100" step="0.0001" value="16" required><small data-rate-note>Typical Meralco rate. Edit to match your bill.</small></label><label>Panel technology<select name="panel"><option value="topcon">620 W TOPCon</option><option value="bc">660 W back-contact (BC)</option></select></label></details></div><div class="estimate-result" aria-live="polite" aria-atomic="true" id="estimate-result"></div></form><p class="estimate-disclaimer">Planning illustration only, not a quotation or savings guarantee. Uses 4.5 peak sun hours/day, 20% system losses and 30 days/month. Energy offset assumes generation is used on site; no export credits are assumed. Roof suitability, shading, permits, electrical upgrades, actual tariffs and battery sizing need assessment.</p></section>`;
  // Shared pieces for the content-led division pages (Construction, Prefabrication, Elevators, Development).
  const arrowIcon = () => window.TechouseIcons.icon('arrow_outward');
  // Hero copy for every division except Solar, which keeps its approved hero in page().
  const HEROES = {
    construction: {
      title: 'Big plans?<br>Let’s pour them.',
      text: 'Homes, shops and whole facilities, built in precast modules or cast floor by floor. Bring the idea. We’ll bring the steel moulds.',
      short: {
        title: 'Big plans? Let’s pour them.',
        text: 'Homes, shops and whole facilities, in precast modules or cast floor by floor.',
      },
      icon: 'construction',
      action: 'Let’s start building',
      target: 'construction-start',
    },
    prefabrication: {
      title: 'Concrete modules.<br>Made for your site.',
      text: 'Explore how reinforced-concrete rooms can be combined for homes, classrooms and multi-unit developments.',
      short: {
        title: 'Concrete modules. Made for your site.',
        text: 'Concrete rooms, combined into homes, classrooms and larger buildings.',
      },
      icon: 'home_work',
      action: 'Explore the 3D module',
      target: 'prefab-specs',
    },
    elevators: {
      title: 'Going up?<br>Every floor, covered.',
      text: 'Hitachi, EPSS and Shanghai Mitsubishi elevators, sourced direct, installed with care and kept running for the long ride.',
      short: {
        title: 'Going up? Every floor, covered.',
        text: 'Hitachi, EPSS and Shanghai Mitsubishi, sourced direct and kept running.',
      },
      icon: 'elevator',
      action: 'Find your elevator',
      target: 'elevator-start',
    },
    development: {
      title: 'Got land? Let’s see<br>what it could be.',
      text: 'A lot, a plan or just a hunch. Tell us where it is and what you picture, and we’ll start the conversation there.',
      short: {
        title: 'Got land? Let’s see what it could be.',
        text: 'A lot, a plan or just a hunch. Tell us where it is and what you picture.',
      },
      icon: 'home_work',
      action: 'Tell us about your property',
      target: 'development-start',
    },
  };
  // Phones (600px and narrower) use shorter wording and photo boxes; phone-build.css shows one of the
  // two and hides the other completely, so nothing is read out twice.
  const both = (wide, short) =>
    `<span class="pd-wide">${wide}</span><span class="pd-phone">${short}</span>`;
  const TILE_ICONS = {
    solar: 'solar_power',
    construction: 'construction',
    prefabrication: 'home_work',
    development: 'real_estate_agent',
    elevators: 'elevator',
  };
  const divisionPhoto = (id) => window.TechouseDivisionImage?.(id).src || '';
  const boxPhoto = (name) => `assets/division-boxes/${name}.webp`;
  // Photo boxes: the first one wide, the rest half width.
  const photoBoxes = (name, items) =>
    `<div class="pd-boxes pd-phone ${name}">${items
      .map(
        ({ photo, title, text, href }, i) =>
          `<a class="pd-box${i ? '' : ' is-wide'}" href="${href}"><img src="${photo}" alt="" loading="lazy" decoding="async"><span class="pd-box-copy"><span class="pd-box-title">${title}${window.TechouseIcons.icon('arrow_forward')}</span>${text ? `<span>${text}</span>` : ''}</span></a>`,
      )
      .join('')}</div>`;
  const hero = (d, arrow) => {
    const h = HEROES[d.id];
    if (!h)
      return `<h1>${d.short}.</h1><p>${d.tagline}</p><a class="button" href="/inquiry?division=${d.id}">Let’s talk ${arrow}</a>`;
    const { icon } = window.TechouseIcons;
    if (h.short)
      return `<h1>${both(h.title, h.short.title)}</h1><p>${both(h.text, h.short.text)}</p><a class="button" href="#${h.target}" data-scroll="${h.target}">${icon(h.icon, 'pd-wide')}${h.action}${icon('arrow_forward', 'pd-phone')}</a>`;
    return `<h1>${h.title}</h1><p>${h.text}</p><a class="button" href="#${h.target}" data-scroll="${h.target}">${icon(h.icon)}${h.action}</a>`;
  };
  // Portfolio mounts into #projects wherever it sits (customizer.js), so each page places it as proof mid-page.
  const projectsSection = () =>
    '<section class="project-showcase division-section" id="projects"></section>';
  // Card grids: icon and label, one bold heading, one short line, then the action.
  const cards = (items, modifier = '') =>
    `<div class="construction-project-types division-cards pd-wide${modifier}" data-reveal-list>${items
      .map(({ icon, label, title, text, href, action }) => {
        const tag = href ? 'a' : 'article';
        return `<${tag} class="construction-type"${href ? ` href="${href}"` : ''}><div class="construction-type-top"><span class="division-card-icon">${window.TechouseIcons.icon(icon)}</span><span>${label}</span></div><h3>${title}</h3><p>${text}</p>${href ? `<span class="construction-type-action">${action}<span class="division-card-go">${arrowIcon()}</span></span>` : ''}</${tag}>`;
      })
      .join('')}</div>`;
  const brief = (d, label) =>
    `<section class="construction-brief"><div><h2>${both('Bring what you have.<br>We’ll start there.', 'Bring what you have')}</h2><p>You don’t need every detail ready to start a conversation.</p></div><ul>${d.prompts.map((p) => `<li>${window.TechouseIcons.icon('check', 'pd-phone')}${p}</li>`).join('')}</ul><a class="button" href="/inquiry?division=${d.id}">${label} ${arrowIcon()}</a></section>`;
  const faq = (id, heading, items) =>
    `<section id="${id}" class="division-section construction-questions"><div class="section-heading"><h2>${heading}</h2></div><div class="pd-folds">${items.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div></section>`;
  // Numbered steps: the gold rule above each step draws in order, so the sequence reads at a glance.
  const steps = (id, heading, intro, items) =>
    `<section id="${id}" class="division-section construction-process division-steps"><div class="section-heading"><h2>${heading}</h2><p>${intro}</p></div><ol data-reveal-steps>${items.map(([t, p], i) => `<li><span class="step-rule" aria-hidden="true"></span><span class="step-number" aria-hidden="true">${both(`0${i + 1}`, i + 1)}</span><strong>${t}</strong><p>${p}</p></li>`).join('')}</ol></section>`;
  const subnav = (label, links) =>
    `<nav class="division-subnav construction-subnav" aria-label="${label}">${links.map(([id, text]) => `<a href="#${id}" data-scroll="${id}">${text}</a>`).join('')}</nav>`;

  function constructionContent(d) {
    const types = [
      [
        'home_work',
        'Residential',
        'A home for what comes next.',
        'Your home, your people, your site.',
        'Your home, your people, your site.',
      ],
      [
        'construction',
        'Commercial',
        'A space for your business.',
        'Built around your customers and your team.',
        'Your customers and team.',
      ],
      [
        'factory',
        'Industrial',
        'Room for your operations.',
        'Shaped by how your facility runs.',
        'How your facility runs.',
      ],
    ];
    const typeHref = (label) => `/inquiry?division=construction&project=${label.toLowerCase()}`;
    // Phones show one way of building at a time, under two tabs.
    const methods = [
      {
        tab: 'In the factory',
        division: 'prefabrication',
        title: 'Built in the factory',
        text: 'Concrete rooms cast off site, then lifted in.',
        limit: 'Up to 3 storeys',
        href: '/divisions/prefabrication',
      },
      {
        tab: 'On your site',
        division: 'construction',
        title: 'Poured on site',
        text: 'Walls and floors cast floor by floor.',
        limit: 'Up to about 10 storeys',
        href: '/inquiry?division=construction',
      },
    ];
    const methodTabs = `<div class="build-methods pd-phone"><div class="pd-tabs" role="group" aria-label="Two ways we build">${methods.map((m, i) => `<button type="button" data-build-method="${i}" aria-pressed="${!i}">${m.tab}</button>`).join('')}</div>${methods.map((m, i) => `<a class="pd-card build-method" href="${m.href}"${i ? ' hidden' : ''}><img src="${divisionPhoto(m.division)}" alt="" loading="lazy" decoding="async"><span class="build-method-copy"><span class="build-method-title">${m.title}${window.TechouseIcons.icon('arrow_forward')}</span><span>${m.text}</span><strong>${m.limit}</strong></span></a>`).join('')}</div>`;
    return `${subnav('Construction sections', [
      ['construction-start', 'Your project'],
      ['construction-methods', 'How we build'],
      ['projects', 'Projects'],
      ['construction-process', 'Next steps'],
      ['construction-questions', 'Questions'],
    ])}<div class="division-wrap construction-content"><section id="construction-start" class="division-section"><div class="section-heading"><h2>${both('What are you<br>planning to build?', 'What are you planning to build?')}</h2><p>Pick a starting point. We’ll take it from there.</p></div>${cards(
      types.map(([icon, label, title, text]) => ({
        icon,
        label,
        title,
        text,
        href: typeHref(label),
        action: 'Discuss your project',
      })),
    )}${photoBoxes(
      'build-types',
      types.map(([, label, , , text]) => ({
        photo: boxPhoto(label.toLowerCase()),
        title: label,
        text,
        href: typeHref(label),
      })),
    )}<p class="construction-scope-note">Scope, coverage and timing are confirmed with our team.</p></section><section id="construction-methods" class="division-section"><div class="section-heading"><h2>${both('Two ways<br>we build.', 'Two ways we build')}</h2><p>Both use steel moulds. Your building decides which.</p></div>${cards(
      [
        {
          icon: 'home_work',
          label: 'Precast modules',
          title: 'Built in the factory.',
          text: 'Concrete rooms cast off site, then lifted in. Up to 3 storeys.',
          href: '/divisions/prefabrication',
          action: 'Explore prefabrication',
        },
        {
          icon: 'construction',
          label: 'Cast-in-place',
          title: 'Poured on site.',
          text: 'Walls and floors cast floor by floor. Up to about 10 storeys.',
          href: '/inquiry?division=construction',
          action: 'Discuss your project',
        },
      ],
      ' two-up',
    )}${methodTabs}</section>${projectsSection()}${steps(
      'construction-process',
      both('Three steps to<br>a clear brief.', 'Three steps to a clear brief'),
      'Start with what you already know.',
      [
        ['Share your idea', 'Location, use, size and timing.'],
        ['Review it together', 'Your plans, site and priorities, with our team.'],
        ['Agree the next step', 'Scope and responsibilities, set before work starts.'],
      ],
    )}${faq('construction-questions', both('A few useful<br>starting questions.', 'Starting questions'), [
      [
        'Can I inquire without complete plans?',
        'Yes. Share your idea, location and any references you have. The information needed for the next stage can be discussed with the team.',
      ],
      [
        'Can I get a construction price online?',
        'A useful proposal needs a defined scope and project details. Share your area, intended use and available plans so the team can review what is needed.',
      ],
      [
        'What if I’m considering a prefabricated building?',
        `Explore our Prefabrication division, then discuss the approach that fits your plans.</p><p><a class="text-link" href="/divisions/prefabrication">Explore prefabrication ${arrowIcon()}</a>`,
      ],
    ])}${brief(d, 'Let’s start building')}</div>`;
  }

  function developmentContent(d) {
    return `${subnav('Real estate development sections', [
      ['development-start', 'How it starts'],
      ['projects', 'Projects'],
    ])}<div class="division-wrap construction-content">${steps(
      'development-start',
      both('Every big project<br>starts with a lot.', 'Every big project starts with a lot'),
      'A plan, a parcel or a promising piece of land.',
      [
        ['Tell us about the property', 'Where it is, how big, and what you picture there.'],
        ['Talk it through', 'We review it with you and work through the questions.'],
        ['Agree the next step', 'Scope and responsibilities, settled before anything moves.'],
      ],
    )}${projectsSection()}${brief(d, 'Tell us about your property')}</div>`;
  }

  function prefabricationContent(d) {
    const uses = [
      ['Homes', 'Combine modules into the layout you need.', boxPhoto('homes')],
      ['Schools and dormitories', 'One room layout, repeated.', divisionPhoto('prefabrication')],
      ['Rentals and housing', 'Repeatable units with shared access.', boxPhoto('rentals')],
    ];
    // The same specifications grouped into four boxes for phones.
    const specBoxes = [
      ['Module size', '7.2 × 3.6 m', '3 m high, about 23 m² of floor'],
      ['Stacks up to', '3 storeys', 'About 2.5 m corridor between facing modules'],
      ['Walls and roof', '15 cm, 12 cm', 'Reinforced concrete'],
      ['Strength', '3,000–5,000', 'PSI concrete'],
    ];
    const specNote =
      'Single-storey modules can use thinner walls. Module lengths can be adjusted to suit lot setbacks.';
    const specs = [
      ['Module size', '7.2 × 3.6 × 3 m'],
      ['Floor area', 'About 23 m²'],
      ['Stacking', 'Up to 3 storeys'],
      ['Concrete strength', '3,000–5,000 PSI'],
      ['Walls', '15 cm'],
      ['Roof slab', '12 cm'],
      ['Canopy', 'About 1 m per module'],
      ['Shared corridor', 'About 2.5 m between facing modules'],
    ];
    return `${subnav('Prefabrication sections', [
      ['prefab-specs', '3D module'],
      ['prefab-made', 'How it’s made'],
      ['prefab-uses', 'Applications'],
      ['projects', 'Projects'],
      ['prefab-delivery', 'Delivery'],
    ])}<div class="division-wrap construction-content prefab-content">
    <section id="prefab-specs" class="division-section">
      <div class="section-heading"><h2>${both('Explore the standard module', 'The standard module')}</h2><p>See how one concrete room is sized and how modules can stack.</p></div>
      <div class="prefab-module-layout">
        <figure class="module-3d" data-module-3d><figcaption><span>${both('Drag to rotate the model.', 'Drag to turn it')}</span><button type="button" class="pd-wide" data-m3d-stack aria-pressed="false"><span>Stack to 3 storeys</span></button></figcaption></figure>
        <div class="module-storeys pd-phone" role="group" aria-label="Storeys shown">${['1 storey', '2 storeys', '3 storeys'].map((label, i) => `<button type="button" data-m3d-storeys="${i + 1}" aria-pressed="${!i}">${label}</button>`).join('')}</div>
        <dl class="module-boxes pd-phone">${specBoxes.map(([term, value, more]) => `<div class="pd-card"><dt>${term}</dt><dd><strong>${value}</strong><span>${more}</span></dd></div>`).join('')}</dl>
        <p class="module-note pd-phone">${specNote} Each module’s canopy is about 1 m.</p>
        <details class="prefab-module-specs pd-wide" open>
          <summary><h3>Module specifications</h3></summary>
          <dl class="division-specs">${specs.map(([term, value], i) => `<div${i < 4 ? ' class="is-key"' : ''}><dt>${term}</dt><dd>${value}</dd></div>`).join('')}</dl>
          <p class="division-note">${specNote}</p>
        </details>
      </div>
    </section>${steps(
      'prefab-made',
      both('How the modules are made', 'How a module is made'),
      'From the steel mould to a concrete room ready to install.',
      [
        ['Cast in one mould', both('The walls, posts and roof beam are formed together.', 'Walls, posts and roof beam are formed together.')],
        ['Finish the surfaces', both('The mould forms the room and produces a smooth finish.', 'The mould leaves a smooth finish.')],
        ['Cure the concrete', both('The concrete continues to gain strength after demoulding.', 'It keeps gaining strength after it leaves the mould.')],
      ],
    )}
    <section id="prefab-uses" class="division-section">
      <div class="section-heading"><h2>${both('What you can build with modules', 'What you can build')}</h2></div>
      ${photoBoxes(
        'prefab-boxes',
        uses.map(([title, text, photo], i) => ({
          photo,
          title,
          text: i ? '' : text,
          href: '/inquiry?division=prefabrication',
        })),
      )}
      <div class="prefab-applications-layout pd-wide">
        <figure class="prefab-supplier-figure">
          <img src="assets/prefab/prefab-applications.webp" alt="Six examples of prefabricated buildings in landscaped, hillside and waterfront settings" loading="lazy" decoding="async">
        </figure>
        <div class="prefab-application-list">
          ${uses.map(([title, description]) => `<section><h3>${title}</h3><p>${description}</p></section>`).join('')}
          <a class="button" href="/inquiry?division=prefabrication">Discuss your project ${arrowIcon()}</a>
        </div>
      </div>
    </section>${projectsSection()}${faq('prefab-delivery', both('Getting modules<br>to your site.', 'Getting modules to your site'), [
      [
        'How are modules delivered?',
        'Each module weighs about 25 tonnes, similar to a fully loaded 20-foot container. It travels by truck and is set in place by a large crane, so the site needs room for both.',
      ],
      [
        'Why are modules 3.6 m wide?',
        'That is the widest a module can travel safely on public roads. When modules are cast on site, wider units, such as 4 m, become possible.',
      ],
      [
        'Can the plant come to our site?',
        'For larger developments, generally around 100 units or more, the moulding plant can be set up on site. Modules are then cast where they are installed, without long-distance trucking.',
      ],
      [
        'Is prefab right for a small project far away?',
        'Trucking and crane costs grow quickly with distance, especially between islands. For a few units far from the plant, conventional construction may cost less. We’ll tell you honestly which suits your project.',
      ],
    ])}${brief(d, 'Let’s talk about your project')}</div>`;
  }

  // The Elevators page body (planner, slideshows, projects) lives in elevator-page.js.
  function elevatorContent() {
    return window.TechouseElevators.content({ subnav, projectsSection });
  }

  // Cover photo from the shared division image (staff upload or default), so the page matches the
  // homepage banner and the About story. Prefabrication keeps its framed cover treatment.
  function cover(d, art) {
    const { src, alt } = window.TechouseDivisionImage
      ? window.TechouseDivisionImage(d.id)
      : { src: d.image ? 'assets/' + d.image : '', alt: d.alt || d.short };
    if (!src) return art;
    const img = `<img src="${src}" alt="${alt}" fetchpriority="high">`;
    return d.id === 'prefabrication' ? `<div class="prefab-cover-image">${img}</div>` : img;
  }

  function page(d, divisions, art, arrow) {
    return `<article class="division-experience" data-division-page="${d.id}"><section class="division-cover">${cover(d, art)}<div class="cover-shade"></div><div class="cover-copy"><a href="/" class="back-divisions">← All divisions</a>${d.id === 'solar' ? `<h1>Turn sunlight into<br>everyday savings.</h1><p><span class="pd-wide">Looking at your electricity bill differently? Explore what solar could mean for your property.</span><span class="pd-phone">Explore what solar could mean for your property.</span></p><a class="button" href="#solar-start" data-scroll="solar-start">${window.TechouseIcons.icon('solar_power')}Let’s find your solar savings </a>` : hero(d, arrow)}</div></section>${d.id === 'solar' ? `<nav class="division-subnav" aria-label="Solar sections"><a href="#products" data-scroll="products">Products</a><a href="#projects" data-scroll="projects">Past projects</a><a href="#estimator" data-scroll="estimator">Savings estimator ↗</a></nav><div class="division-wrap">${solar}</div>` : d.id === 'construction' ? constructionContent(d) : d.id === 'prefabrication' ? prefabricationContent(d) : d.id === 'elevators' ? elevatorContent(d) : d.id === 'development' ? developmentContent(d) : `<div class="division-wrap"><section class="division-section basic-division"><div><h2>${d.tagline}</h2><p>${d.description}</p><a class="text-link" href="/inquiry?division=${d.id}">Start a conversation ${arrow}</a></div><div><span>Let’s start with the essentials</span><ul>${d.prompts.map((p, i) => `<li><small>0${i + 1}</small>${p}</li>`).join('')}</ul></div></section></div>${projectsSection()}`}<section class="division-next"><h2>What else are you building?</h2><div>${divisions
      .filter((x) => x.id !== d.id)
      .map((x) => {
        // Phones: a photo tile with the icon beside the name.
        const closed = window.TechouseContent?.isClosed?.(x.id);
        return `<a href="/divisions/${x.id}"><img class="pd-phone" src="${divisionPhoto(x.id)}" alt="" loading="lazy" decoding="async">${window.TechouseIcons.icon(TILE_ICONS[x.id], 'pd-phone')}${x.short} ${arrow}${closed ? '<small class="pd-phone">Coming soon</small>' : ''}</a>`;
      })
      .join(
        '',
      )}</div><a class="back-divisions" href="/">← Back to the banners</a></section></article>`;
  }
  async function enter(panel) {
    if (entering) return;
    // A division page closed in the back office: the panel stays, the page does not open.
    if (window.TechouseContent?.isClosed?.(panel.dataset.banner)) {
      const toast = document.querySelector('#toast');
      if (toast) {
        toast.textContent = `${panel.querySelector('.banner-division-label span')?.textContent || 'This division'} is coming soon.`;
        toast.classList.add('show');
        clearTimeout(enter.toastTimer);
        enter.toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
      }
      return;
    }
    entering = true;
    const id = panel.dataset.banner,
      destination = `/divisions/${id}`;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      TechouseRouter.go(destination);
      entering = false;
      return;
    }
    const landing = panel.closest('.division-landing');
    landing.classList.add('banner-departing');
    landing.inert = true;
    const exitAnimations = [
      ...document.querySelectorAll(
        '.division-landing .banner-content,.division-landing .landing-intro,.division-landing .landing-bottom,#header .banner-nav',
      ),
    ].map((element) =>
      element.animate([{ opacity: getComputedStyle(element).opacity }, { opacity: 0 }], {
        duration: 150,
        easing: 'ease-out',
        fill: 'forwards',
      }),
    );
    await Promise.all(exitAnimations.map((animation) => animation.finished));
    const rect = panel.getBoundingClientRect(),
      curtain = document.createElement('div');
    curtain.className = 'division-curtain';
    curtain.setAttribute('aria-hidden', 'true');
    const bg = panel.querySelector('.banner-background').cloneNode(true);
    curtain.append(bg);
    const title = document.createElement('h2');
    title.textContent = panel.querySelector('h2').textContent;
    title.style.opacity = '0';
    curtain.append(title);
    Object.assign(curtain.style, {
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px',
    });
    document.body.append(curtain);
    try {
      await curtain.animate(
        [
          {
            left: rect.left + 'px',
            top: rect.top + 'px',
            width: rect.width + 'px',
            height: rect.height + 'px',
          },
          { left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px' },
        ],
        { duration: 380, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' },
      ).finished;
      document.body.classList.add('division-arriving');
      TechouseRouter.go(destination);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const cover = document.querySelector('.division-cover');
      if (!cover) return;
      const target = cover.getBoundingClientRect();
      // The expanded banner settles into the hero instead of leaving the screen.
      // Landing copy has already faded away before the image expands.
      const heroVisual = cover.querySelector(':scope > img, :scope > .icon-scene');
      if (heroVisual) {
        const visual = heroVisual.cloneNode(true);
        visual.classList.add('curtain-hero-visual');
        if (visual.tagName === 'IMG') await visual.decode().catch(() => {});
        // Use one decoded photo during docking, rather than two independently
        // fading crops that can expose a seam as the container resizes.
        const style = getComputedStyle(heroVisual);
        visual.style.objectPosition = style.objectPosition;
        visual.style.filter = style.filter;
        curtain.replaceChildren(visual);
      }
      await curtain.animate(
        [
          { left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px' },
          {
            left: target.left + 'px',
            top: target.top + 'px',
            width: target.width + 'px',
            height: target.height + 'px',
          },
        ],
        { duration: 420, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' },
      ).finished;
      document.body.classList.remove('division-arriving');
      await curtain.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' })
        .finished;
    } finally {
      exitAnimations.forEach((animation) => animation.cancel());
      landing.inert = false;
      landing.classList.remove('banner-departing');
      document.body.classList.remove('division-arriving');
      curtain.remove();
      entering = false;
    }
  }
  // ORDER MATTERS: build solar content first, then attach navigation and calculator handlers.
  // Card lists rise in as a list; numbered steps draw their gold rule in order.
  // Only blocks still below the fold wait for their entrance, so content never depends on script.
  let revealObserver;
  function revealBlocks() {
    revealObserver?.disconnect();
    const groups = document.querySelectorAll('[data-reveal-list],[data-reveal-steps]');
    if (
      !groups.length ||
      !('IntersectionObserver' in window) ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const ease = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const play = (group) => {
      const stepped = group.hasAttribute('data-reveal-steps');
      [...group.children].forEach((item, i) => {
        if (stepped) {
          // The rule stays opaque while it draws; the step's words follow once it has led.
          item
            .querySelector('.step-rule')
            ?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
              duration: 600,
              delay: 60 + i * 160,
              easing: ease,
              fill: 'backwards',
            });
          [...item.children]
            .filter((child) => !child.classList.contains('step-rule'))
            .forEach((child) =>
              child.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: 400,
                delay: 190 + i * 160,
                easing: 'ease-out',
                fill: 'backwards',
              }),
            );
        } else {
          item.animate(
            [
              { opacity: 0, transform: 'translateY(16px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 700, delay: Math.min(i, 3) * 70, easing: ease, fill: 'backwards' },
          );
        }
      });
      group.classList.remove('reveal-wait');
    };
    revealObserver = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          revealObserver.unobserve(entry.target);
          play(entry.target);
        }),
      { rootMargin: '0px 0px -12% 0px' },
    );
    groups.forEach((group) => {
      if (group.getBoundingClientRect().top < innerHeight) return;
      group.classList.add('reveal-wait');
      revealObserver.observe(group);
    });
  }
  // Each division's own call to action: in the main header, and at the right of the sticky section
  // bar once the header's button has scrolled away. Both open that division's inquiry form.
  const CTA = {
    construction: 'Let’s start building',
    prefabrication: 'Let’s start forming',
    elevators: 'Let’s start elevating',
  };
  let ctaWatch, menuWatch;
  // Phones and narrow screens (900px and under): the section links sit behind a three-line menu
  // button that names the section in view and opens them as a drop-down list, like Solar's.
  function mountBarMenu(bar) {
    removeEventListener('scroll', menuWatch);
    const links = document.createElement('div');
    links.className = 'division-subnav-links';
    links.id = 'division-subnav-links';
    bar.querySelectorAll(':scope > a[data-scroll]').forEach((a) => links.append(a));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'division-subnav-toggle';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', links.id);
    toggle.innerHTML = `${window.TechouseIcons.icon('menu')}<span class="visually-hidden">Sections: </span><span data-subnav-current>${links.querySelector('a')?.textContent || ''}</span>`;
    bar.prepend(toggle, links);
    const setMenu = (open, focusToggle = false) => {
      bar.classList.toggle('is-menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('svg').outerHTML = window.TechouseIcons.icon(open ? 'close' : 'menu');
      if (open) links.querySelector('a')?.focus({ preventScroll: true });
      else if (focusToggle) toggle.focus({ preventScroll: true });
    };
    toggle.addEventListener('click', () => setMenu(!bar.classList.contains('is-menu-open')));
    links.addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && bar.classList.contains('is-menu-open')) setMenu(false, true);
    });
    document.addEventListener('click', function close(e) {
      if (!bar.isConnected) return document.removeEventListener('click', close);
      if (bar.classList.contains('is-menu-open') && !bar.contains(e.target)) setMenu(false);
    });
    // The button names the last section whose top has passed 40% of the screen.
    const sections = [...links.querySelectorAll('a[data-scroll]')]
      .map((a) => [document.getElementById(a.dataset.scroll), a])
      .filter(([el]) => el);
    menuWatch = () => {
      if (!bar.isConnected) return removeEventListener('scroll', menuWatch);
      const line = innerHeight * 0.4;
      // Skip sections that are not shown: Projects with nothing published, and tab panels that
      // are not selected (those keep their box so the tabs stay one height).
      const shown = sections.filter(
        ([el, a]) =>
          !a.hidden && el.getClientRects().length && !el.closest('[inert]'),
      );
      const current =
        shown.filter(([el]) => el.getBoundingClientRect().top <= line).pop() || shown[0];
      if (!current) return;
      const label = toggle.querySelector('[data-subnav-current]');
      if (label.textContent !== current[1].textContent) label.textContent = current[1].textContent;
      sections.forEach(([, a]) =>
        a === current[1]
          ? a.setAttribute('aria-current', 'location')
          : a.removeAttribute('aria-current'),
      );
    };
    addEventListener('scroll', menuWatch, { passive: true });
    menuWatch();
  }
  function mountBarCta() {
    removeEventListener('scroll', ctaWatch);
    const id = TechouseRouter.current()
      .split('?')[0]
      .match(/^\/divisions\/([a-z-]+)$/)?.[1];
    const bar = document.querySelector('.construction-subnav, .partner-subnav');
    if (!bar || bar.querySelector('.division-subnav-toggle')) return;
    mountBarMenu(bar);
    if (!bar.matches('.construction-subnav') || !CTA[id]) return;
    const cta = document.createElement('a');
    cta.className = 'button small division-subnav-cta';
    cta.href = '/inquiry?division=' + id;
    cta.innerHTML = `${CTA[id]} ${arrowIcon()}`;
    bar.append(cta);
    const headerCta = document.querySelector('#header .nav-actions a.button');
    ctaWatch = () => {
      const box = headerCta?.getBoundingClientRect();
      const headerShowing = box && box.width > 0 && box.bottom > 0;
      bar.classList.toggle('has-cta', !headerShowing);
      cta.tabIndex = headerShowing ? -1 : 0;
      cta.setAttribute('aria-hidden', String(Boolean(headerShowing)));
    };
    addEventListener('scroll', ctaWatch, { passive: true });
    ctaWatch();
  }
  // Construction on phones: two tabs swap the "Two ways we build" cards.
  function mountBuildMethods() {
    const root = document.querySelector('.build-methods');
    const tabs = [...(root?.querySelectorAll('[data-build-method]') || [])];
    const cards = [...(root?.querySelectorAll('.build-method') || [])];
    tabs.forEach((tab, index) =>
      tab.addEventListener('click', () => {
        tabs.forEach((other, i) => other.setAttribute('aria-pressed', String(i === index)));
        cards.forEach((card, i) => (card.hidden = i !== index));
      }),
    );
  }

  function mount() {
    window.TechouseSolar?.mount();
    revealBlocks();
    mountBarCta();
    mountBuildMethods();
    document.querySelectorAll('[data-scroll]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById(a.dataset.scroll);
        if (!target) return;
        const details = target.matches('details') ? target : target.closest('details');
        if (details) {
          details.getAnimations().forEach((animation) => animation.cancel());
          details.style.height = '';
          details.style.overflow = '';
          details.open = true;
        }
        requestAnimationFrame(() => {
          const destination =
            target.id === 'solar-technical' ? target.querySelector('#products') : target;
          destination?.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: 'start',
          });
        });
      }),
    );
    const form = document.getElementById('solar-estimator');
    if (!form) return;
    let countFrame;
    const out = document.getElementById('estimate-result');
    const currency = new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    });
    const peso = (n) => currency.format(n);
    // ONE QUESTION AT A TIME: when electricity is used, then how much solar should cover. An answered
    // question folds into a one-line summary; the estimate appears once both are answered.
    const QUESTIONS = ['nightShare', 'offset'];
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const answer = (name) => form.querySelector(`[name="${name}"]:checked`);
    const answered = () => QUESTIONS.every(answer);
    const count = form.querySelector('.solar-question-count');
    function ask(name) {
      QUESTIONS.forEach((q, index) => {
        const open = q === name;
        form.querySelector(`[data-question="${q}"]`).hidden = !open;
        form.querySelector(`[data-answer="${q}"]`).hidden = open || !answer(q);
        if (open) count.querySelector('span').textContent = `Question ${index + 1} of 2`;
        count.querySelectorAll('i')[index].classList.toggle('is-on', !!answer(q) || open);
      });
      const question = form.querySelector(`[data-question="${name}"]`);
      question.classList.remove('is-entering');
      if (!reduced()) {
        void question.offsetWidth;
        question.classList.add('is-entering');
      }
    }
    function fold() {
      QUESTIONS.forEach((q, index) => {
        form.querySelector(`[data-question="${q}"]`).hidden = true;
        const summary = form.querySelector(`[data-answer="${q}"]`);
        summary.hidden = false;
        count.querySelectorAll('i')[index].classList.add('is-on');
      });
      count.querySelector('span').textContent = 'Both questions answered';
    }
    function record(name) {
      const choice = answer(name);
      form.querySelector(`[data-answer="${name}"] b`).textContent = choice
        .closest('label')
        .querySelector('strong').textContent;
      const next = QUESTIONS.find((q) => !answer(q));
      if (next) ask(next);
      else {
        fold();
        calculate();
      }
    }
    let pointerAt = 0;
    form.addEventListener('pointerdown', () => (pointerAt = Date.now()));
    form.addEventListener('keydown', (e) => {
      const radio = e.target.closest('input[type="radio"]');
      if (!radio || !QUESTIONS.includes(radio.name) || ![' ', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      radio.checked = true;
      record(radio.name);
      (
        form.querySelector('[data-question]:not([hidden]) input') ||
        [...form.querySelectorAll('[data-answer]:not([hidden]) button')].pop()
      )?.focus();
    });
    form.addEventListener('click', (e) => {
      // Choosing the answer already selected fires no change event; still close the question.
      const radio = e.target.closest('input[type="radio"]');
      if (radio && QUESTIONS.includes(radio.name))
        setTimeout(() => {
          if (!form.querySelector(`[data-question="${radio.name}"]`).hidden && radio.checked)
            record(radio.name);
        });
      const change = e.target.closest('[data-change]');
      if (!change) return;
      ask(change.dataset.change);
      form.querySelector(`[data-question="${change.dataset.change}"] input:checked`)?.focus();
    });
    function reset(message = '') {
      const hadEstimate = !!out.querySelector('.animated-price');
      cancelAnimationFrame(countFrame);
      form.querySelector('.solar-scenarios')?.remove();
      const steps = QUESTIONS.map(
        (q, index) =>
          `<li class="${answer(q) ? 'is-done' : ''}"><span>${answer(q) ? window.TechouseIcons.icon('check') : index + 1}</span>${['When you use electricity', 'How much solar should cover'][index]}</li>`,
      ).join('');
      out.innerHTML = `<div class="estimate-ready"${message ? ' data-message' : ''}><h3>Your estimate appears here</h3><p>${message || 'Answer two quick questions. We size the system from your bill and estimate what it saves each month.'}</p><ol>${steps}</ol></div>`;
      if (hadEstimate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        out.getAnimations().forEach((animation) => animation.cancel());
        out.animate(
          [
            { opacity: 0.3, transform: 'translateY(6px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' },
        );
      }
    }
    // WORKBOOK MODEL: solar-calculator.js sizes each setup from the bill. The public page shows monthly
    // savings only; project cost is quoted by the team after a site review, never estimated here.
    const calculator = window.TechouseSolarCalculator;
    let result = null;
    // The inputs behind the estimate on screen. A change event that repeats them (the bill field
    // losing focus after typing) keeps the estimate, so an opened "See yearly savings" stays open.
    let calculated = '';
    const inputs = () =>
      JSON.stringify([...new FormData(form)].filter(([name]) => name !== 'scenario'));
    let recommendedId = null;
    // Each setup leads with its name and monthly savings; what it includes is optional.
    const scenarioCard = (s, recommended) =>
      `<div class="solar-scenario"><label class="solar-scenario-pick"><input type="radio" name="scenario" value="${s.id}"${s.id === recommended ? ' checked' : ''}><span class="solar-scenario-head"><strong>${s.title}</strong>${s.id === recommended ? '<em>Recommended</em>' : ''}</span><span class="solar-scenario-price">${peso(s.savings)}<small> a month</small></span><span class="solar-scenario-save">About ${peso(Math.round(s.savings) * 12)} a year</span></label><details class="solar-scenario-more"><summary>What’s included</summary><p class="solar-scenario-summary">${s.summary}</p><ul>${s.lines.map((l) => `<li><span>${l.shownQty ?? l.qty} ×</span>${l.label}</li>`).join('')}</ul></details></div>`;
    // Selecting a setup refreshes the headline without recalculating or clearing the comparison.
    function select(id, animate = false) {
      const s = result?.scenarios.find((item) => item.id === id) || result?.scenarios[0];
      const highlight = out.querySelector('.estimate-budget-highlight');
      if (!s || !highlight) return;
      cancelAnimationFrame(countFrame);
      const monthly = Math.round(s.savings);
      highlight.querySelector('[data-scenario-title]').textContent = s.title;
      highlight.querySelector('[data-scenario-reason]').textContent =
        (s.id === recommendedId ? 'Matches how you use electricity. ' : '') + s.summary;
      const heading = highlight.querySelector('h3');
      heading.setAttribute('aria-label', `${peso(monthly)} a month`);
      heading.innerHTML = `<span aria-hidden="true" data-savings>${peso(monthly)}</span> <span aria-hidden="true" class="estimate-per-month">a month</span>`;
      const values = highlight.querySelectorAll('.estimate-economics dd');
      values[0].textContent = peso(monthly * 12);
      const bill = Number(form.elements.bill.value);
      values[1].textContent = bill > 0 ? `About ${Math.round((s.savings / bill) * 100)}%` : '–';
      values[2].innerHTML = `${s.kwp.toFixed(2)} kWp${s.batteryKwh ? `<small> + ${+s.batteryKwh.toFixed(2)} kWh storage</small>` : ''}`;
      const metrics = out.querySelectorAll('.estimate-metrics strong');
      metrics[0].textContent = `${s.kwp.toFixed(2)} kWp`;
      metrics[1].textContent = `~${Math.ceil(s.panels * 2.7)} m²`;
      metrics[2].textContent = `~${Math.round(s.generation)} kWh`;
      // Fit the final range, not the changing count-up digits, to avoid size jitter.
      const context = document.createElement('canvas').getContext('2d');
      const typography = getComputedStyle(heading);
      context.font = `${typography.fontWeight} 100px ${typography.fontFamily}`;
      const measured = context.measureText(`${peso(monthly)} a month`).width;
      if (measured) heading.style.fontSize = `clamp(16px, ${9600 / measured}cqw, 46px)`;
      out.querySelector('.energy-equivalents')?.remove();
      window.TechouseSolarExtras?.updateEnergy(form, s.generation);
      if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const start = performance.now(),
        amount = heading.querySelector('[data-savings]');
      function count(now) {
        if (!amount.isConnected) return;
        const t = Math.min(1, (now - start) / 650),
          ease = 1 - Math.pow(1 - t, 3);
        amount.textContent = peso(monthly * ease);
        if (t < 1) countFrame = requestAnimationFrame(count);
      }
      countFrame = requestAnimationFrame(count);
    }
    function calculate() {
      cancelAnimationFrame(countFrame);
      if (!answered()) return reset();
      const bill = form.elements.bill;
      // No bill entered yet: ask for it instead of estimating from an assumed amount.
      if (!bill.value.trim()) {
        bill.removeAttribute('aria-invalid');
        return reset('Enter your monthly electricity bill to see your estimate.');
      }
      bill.toggleAttribute('aria-invalid', !bill.validity.valid);
      if (!bill.validity.valid)
        return reset('Enter a monthly bill from ₱500 to ₱5,000,000 to see your estimate.');
      if (!form.elements.rate.validity.valid) {
        form.querySelector('.solar-fine-tune').open = true;
        return reset('Enter an electricity rate from ₱1 to ₱100 per kWh to see your estimate.');
      }
      // The first estimate counts up and enters; later updates from a changed answer swap in place.
      const first = !out.querySelector('.animated-price');
      form.querySelector('.solar-scenarios')?.remove();
      calculated = inputs();
      result = calculator.calculate(Object.fromEntries(new FormData(form)));
      if (!result.scenarios.length) return;
      const recommended =
        window.TechouseSolar?.recommendedScenario(result.segment, result.nightShare) || 'day';
      recommendedId = recommended;
      const tierNote =
        result.segment === 'commercial'
          ? 'Sized for commercial and industrial use with 380 V grid-tied inverters.'
          : 'Sized for homes.';
      // SAVINGS FIRST: monthly savings and the next step lead; everything that explains them is optional.
      out.innerHTML = `<div class="estimate-budget-highlight"><p class="estimate-setup"><span>Estimated monthly savings</span><b data-scenario-title></b></p><h3 class="animated-price"></h3><a class="button" href="/inquiry?division=solar&estimate=1" id="solar-estimate-inquiry">Like this starting point? Let’s talk ↗</a><details class="estimate-more"><summary>See yearly savings and system size</summary><p class="estimate-reason" data-scenario-reason></p><dl class="estimate-economics estimate-stats"><div><dt>Yearly savings</dt><dd></dd></div><div><dt>Share of your bill</dt><dd></dd></div><div><dt>System size</dt><dd></dd></div></dl><div class="estimate-metrics"><p><strong></strong>Solar capacity</p><p><strong></strong>Indicative panel area</p><p><strong></strong>Generation / month</p></div><p class="estimate-economics-note">${tierNote} Savings assume the energy is used on site, with no export credits. Our team prepares the system price after a site review.</p></details></div>`;
      window.TechouseAnalytics?.event('estimate');
      // Full-width comparison row below inputs and headline; outside the live region to keep announcements short.
      const scenarios = document.createElement('fieldset');
      scenarios.className = 'solar-scenarios';
      scenarios.dataset.count = result.scenarios.length;
      scenarios.innerHTML = `<legend><span>Compare setups</span>Select one to update your savings and discuss it with our team<small class="solar-swipe-hint">Swipe to see all ${result.scenarios.length} setups.</small></legend><div>${result.scenarios.map((s) => scenarioCard(s, recommended)).join('')}</div>`;
      out.after(scenarios);
      select(recommended, first);
      // Phone swipe row: start on the recommended card rather than the first one.
      const row = scenarios.querySelector(':scope > div');
      const pick = row.querySelector('input:checked')?.closest('.solar-scenario');
      if (pick && row.scrollWidth > row.clientWidth)
        row.scrollLeft += pick.getBoundingClientRect().left - row.getBoundingClientRect().left - 16;
      // PHONES: the result starts below the questions, so bring the first estimate into view.
      const phone = matchMedia('(max-width: 600px)').matches;
      if (first && phone && out.getBoundingClientRect().top > innerHeight * 0.55)
        out.scrollIntoView({ behavior: reduced() ? 'instant' : 'smooth', block: 'start' });
      if (first && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        out.animate(
          [
            { opacity: 0.35, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' },
        );
        scenarios.querySelectorAll('.solar-scenario').forEach((card, i) =>
          card.animate(
            [
              { opacity: 0, transform: 'translateY(8px)' },
              { opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 360, delay: 100 + i * 70, fill: 'backwards', easing: 'ease-out' },
          ),
        );
      }
    }
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      calculate();
    });
    // Typed values (bill, rate) recalculate after a short pause; answers and the panel type at once.
    // A change event on the form itself comes from step 1 (property type).
    let typing;
    form.addEventListener('input', (e) => {
      if (!['bill', 'rate'].includes(e.target.name) || !answered()) return;
      clearTimeout(typing);
      typing = setTimeout(calculate, 450);
    });
    form.addEventListener('change', (e) => {
      const name = e.target.name;
      if (name === 'scenario') select(e.target.value);
      else if (QUESTIONS.includes(name)) {
        // Arrow keys move the selection; Enter or Space confirms it.
        if (Date.now() - pointerAt < 1000) record(name);
      } else if (answered()) {
        clearTimeout(typing);
        if (inputs() === calculated && out.querySelector('.animated-price')) return;
        calculate();
      }
    });
    reset();
    window.TechouseSolar?.connectEstimate(form);
  }

  let snapshotTimeout;
  function clearPreviousPage() {
    clearTimeout(snapshotTimeout);
    document.querySelectorAll('.previous-page-snapshot').forEach((layer) => layer.remove());
    document.body.classList.remove('home-returning');
  }
  // Generate the transition layer's CSS from current styles rather than a separate design.
  // IDs become inert data attributes, keeping live-page queries unique during the overlap.
  function snapshotStyles() {
    const root = '.previous-page-snapshot';
    const scope = (selector) =>
      selector
        .replace(/#([a-zA-Z_][\w-]*)/g, (_, id) => `:is(#${id}, [data-snapshot-id="${id}"])`)
        .replace(/\bbody\b/g, root)
        .replace(
          /\.(landing|division-page|division-content-page|office-page|inquiry-page|home-returning|has-saved-inquiry|inquiry-overview|inquiry-details|inquiry-new-request|inquiry-inline-details)\b/g,
          (_, name) => `${root}.${name}`,
        )
        .replaceAll(root + root, root);
    const selectors = (text) => {
      const result = [];
      let start = 0,
        depth = 0,
        quote = '';
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (quote) {
          if (char === quote && text[i - 1] !== '\\') quote = '';
          continue;
        }
        if (char === '\"' || char === "'") quote = char;
        else if (char === '(' || char === '[') depth++;
        else if (char === ')' || char === ']') depth--;
        else if (char === ',' && depth === 0) {
          result.push(text.slice(start, i));
          start = i + 1;
        }
      }
      result.push(text.slice(start));
      return result;
    };
    const rules = (list) =>
      [...list]
        .map((rule) => {
          if (rule.selectorText) {
            const scoped = selectors(rule.selectorText)
              .flatMap((text) => {
                const selector = scope(text.trim());
                return [`${root}:is(${selector})`, `:where(${root}) :is(${selector})`];
              })
              .join(',');
            return `${scoped} { ${rule.style.cssText} }`;
          }
          if (rule.cssRules && rule.conditionText) {
            const prefix = rule.cssText.slice(0, rule.cssText.indexOf('{'));
            return `${prefix}{${rules(rule.cssRules)}}`;
          }
          return '';
        })
        .join('\n');
    return [...document.styleSheets]
      .map((sheet) => {
        try {
          return rules(sheet.cssRules);
        } catch {
          return '';
        }
      })
      .join('\n');
  }
  // VISUAL SNAPSHOT ONLY: preserves the outgoing viewport during the return-to-home animation.
  function preservePreviousPage() {
    if (document.querySelector('.previous-page-snapshot')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const previousBackground = getComputedStyle(document.body).backgroundColor;
    const currentStyles = snapshotStyles();
    const snapshot = document.createElement('div');
    snapshot.className = 'previous-page-snapshot ' + document.body.className;
    // Preserve the outgoing page's actual canvas, including its light empty space.
    snapshot.style.backgroundColor = previousBackground;
    snapshot.setAttribute('aria-hidden', 'true');
    snapshot.inert = true;
    const style = document.createElement('style');
    style.textContent = currentStyles;
    snapshot.append(style);
    const content = document.createElement('div');
    content.className = 'previous-page-content';
    for (const source of [document.querySelector('#main'), document.querySelector('#footer')]) {
      if (!source) continue;
      const rect = source.getBoundingClientRect();
      const clone = source.cloneNode(true);
      Object.assign(clone.style, {
        position: 'absolute',
        top: rect.top + 'px',
        left: rect.left + 'px',
        width: rect.width + 'px',
        margin: '0',
      });
      for (const element of [clone, ...clone.querySelectorAll('[id]')]) {
        if (element.id) element.dataset.snapshotId = element.id;
        element.removeAttribute('id');
      }
      content.append(clone);
    }
    snapshot.append(content);
    document.body.append(snapshot);
    document.body.classList.add('home-returning');
    snapshotTimeout = setTimeout(clearPreviousPage, 1800);
    const shade = document.createElement('div');
    shade.className = 'return-backdrop-shade';
    snapshot.append(shade);
    // First soften the outgoing page; then dim the entire frame, including whitespace.
    shade.animate([{ opacity: 0 }, { opacity: 1 }], {
      delay: 260,
      duration: 820,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
  }
  // Freeze the outgoing viewport before fragment navigation can reset its scroll position.
  document.addEventListener(
    'click',
    (event) => {
      const home = event.target.closest('a[href="/"]');
      if (
        !home ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        TechouseRouter.current() === '/'
      )
        return;
      preservePreviousPage();
    },
    { capture: true },
  );
  const topButton = document.createElement('button');
  topButton.className = 'back-to-top';
  topButton.type = 'button';
  topButton.setAttribute('aria-label', 'Back to top');
  topButton.innerHTML = '<span aria-hidden="true">↑</span><span>Back to top</span>';
  topButton.tabIndex = -1;
  topButton.setAttribute('aria-hidden', 'true');
  document.body.append(topButton);
  function updateTopButton() {
    const visible = scrollY >= 500;
    topButton.classList.toggle('is-visible', visible);
    topButton.tabIndex = visible ? 0 : -1;
    topButton.setAttribute('aria-hidden', String(!visible));
  }
  window.addEventListener('scroll', updateTopButton, { passive: true });
  window.addEventListener('hashchange', () => requestAnimationFrame(updateTopButton));
  topButton.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    document.querySelector('#main')?.focus({ preventScroll: true });
  });
  let actionTransition = false;
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('a.button,a.banner-global-quote,a.mobile-inquiry');
    if (
      !button ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const destination = button.getAttribute('href');
    if (
      !destination?.startsWith('/') ||
      destination === TechouseRouter.current() ||
      button.target === '_blank'
    )
      return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    event.preventDefault();
    if (actionTransition) return;
    actionTransition = true;
    const layer = document.createElement('div');
    layer.className = 'action-crossfade';
    layer.setAttribute('aria-hidden', 'true');
    const darkSource = document.body.matches('.landing,.division-page');
    const sourceColor = darkSource ? '#182522' : getComputedStyle(document.body).backgroundColor;
    const targetColor = destination.startsWith('/divisions/') ? '#f3f0e8' : '#f7f7f2';
    layer.style.backgroundColor = sourceColor;
    document.body.append(layer);
    const outgoing = document.querySelector('#main').animate(
      [
        { opacity: 1, transform: 'translateY(0)', filter: 'none' },
        { opacity: 0.45, transform: 'translateY(-12px)', filter: 'none' },
      ],
      { duration: 300, easing: 'ease-in', fill: 'forwards' },
    );
    let reveal;
    try {
      await layer.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 330,
        easing: 'ease-in-out',
        fill: 'forwards',
      }).finished;
      TechouseRouter.go(destination);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      outgoing.cancel();
      await layer.animate([{ backgroundColor: sourceColor }, { backgroundColor: targetColor }], {
        duration: 380,
        easing: 'ease-in-out',
        fill: 'forwards',
      }).finished;
      reveal = document.querySelector('#main').animate(
        [
          { opacity: 0.5, transform: 'translateY(14px)', filter: 'none' },
          { opacity: 1, transform: 'translateY(0)', filter: 'none' },
        ],
        { duration: 500, easing: 'cubic-bezier(.22,.7,.2,1)' },
      );
      await layer.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 420,
        easing: 'ease-out',
        fill: 'forwards',
      }).finished;
      await reveal.finished;
    } finally {
      outgoing.cancel();
      reveal?.cancel();
      layer.remove();
      actionTransition = false;
    }
  });
  document.addEventListener('click', async (event) => {
    const link = event.target.closest(
      '#site-nav a:not(.button):not(.mobile-inquiry),.admin-tabs a,.banner-office,.office-link,.product-grid a,.division-next>div>a',
    );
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
    const destination = link.getAttribute('href');
    if (
      !destination?.startsWith('/') ||
      destination === TechouseRouter.current() ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    event.preventDefault();
    if (actionTransition) return;
    actionTransition = true;
    let outgoing;
    try {
      outgoing = document.querySelector('#main').animate(
        [
          { filter: 'none', opacity: 1 },
          { filter: 'none', opacity: 0.45 },
        ],
        { duration: 80, easing: 'ease-in', fill: 'forwards' },
      );
      await outgoing.finished;
      TechouseRouter.go(destination);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      outgoing.cancel();
      await document.querySelector('#main').animate(
        [
          { filter: 'none', opacity: 0.45 },
          { filter: 'none', opacity: 1 },
        ],
        { duration: 140, easing: 'ease-out' },
      ).finished;
    } finally {
      outgoing?.cancel();
      actionTransition = false;
    }
  });
  document.addEventListener('click', async (event) => {
    const card = event.target.closest(
      'a.post-card,a.division-card,a.additional-division,#footer .footer-col:nth-child(2) a[href^="/"]',
    );
    if (
      !card ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const destination = card.getAttribute('href');
    if (
      !destination?.startsWith('/') ||
      destination === TechouseRouter.current() ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    event.preventDefault();
    if (actionTransition) return;
    actionTransition = true;
    let exit, entrance;
    try {
      exit = card.animate(
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(1.035)', opacity: 0 },
        ],
        { duration: 220, easing: 'ease-in', fill: 'forwards' },
      );
      await exit.finished;
      TechouseRouter.go(destination);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      entrance = (
        document.querySelector('.article,.division-experience') || document.querySelector('#main')
      )?.animate(
        [
          { transform: 'scale(.97)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        { duration: 430, easing: 'cubic-bezier(.22,.7,.2,1)' },
      );
      if (entrance) await entrance.finished;
    } finally {
      exit?.cancel();
      entrance?.cancel();
      actionTransition = false;
    }
  });
  function navigationDisclosure(items, currentPath = '') {
    const escape = (text) => String(text).replace(/[&<>"]/g, (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character],
    );
    const links = items.map(({ id, short, label }) => {
      const path = '/divisions/' + encodeURIComponent(id);
      const current = currentPath === path ? ' aria-current="page"' : '';
      const closed = window.TechouseContent?.isClosed?.(id) ? ' aria-disabled="true"' : '';
      return `<li><a href="${path}"${current}${closed}>${escape(short || label)}</a></li>`;
    }).join('');
    return `<details class="division-menu-branch"><summary>Our divisions ${window.TechouseIcons.icon('expand_more')}</summary><ul>${links}<li><a href="/divisions"${currentPath === '/divisions' ? ' aria-current="page"' : ''}>View all divisions ${arrowIcon()}</a></li></ul></details>`;
  }
  return { CTA, TILE_ICONS, page, enter, mount, preservePreviousPage, clearPreviousPage, navigationDisclosure };
})();
