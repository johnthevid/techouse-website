/**
 * Application entry point. Owns shared division data, page routes, page templates, and browser-only demo records.
 * Read README.md first; edit banner copy in banner.js and solar questions in solar-journey.js.
 */
'use strict';

const $ = (s, root = document) => root.querySelector(s);
const esc = (v = '') =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const arrow = window.TechouseIcons.icon('arrow_outward', 'arrow');
const brand = `<span class="brand"><img class="brand-logo" src="assets/techouse-logo-horizontal.png" alt="Techouse" width="2172" height="724"></span>`;
const officeIcon = window.TechouseIcons.icon('dashboard');
const elevatorArt =
  '<div class="icon-scene"><svg viewBox="0 0 320 300" aria-hidden="true"><path d="M55 270V30h210v240M45 270h230M75 50h170v200H75Z"/><path d="M160 80v170M90 80h140v170H90ZM125 60l10-7 10 7M175 53l10 7 10-7M105 95h40v100h-40ZM175 95h40v100h-40Z"/><path d="M20 270h280M20 290h280M265 100h20v35h-20"/><circle cx="275" cy="110" r="2"/><circle cx="275" cy="125" r="2"/><path d="M75 270v15M245 270v15" stroke="#bc6e3a"/></svg></div>';

// CONTENT: shared division identities and descriptions. Keep id values stable; routes and forms depend on them.
const divisions = [
  {
    id: 'solar',
    number: '01',
    short: 'Solar energy',
    name: 'Solar energy solutions',
    image: 'solar.c391b72bc407.jpg',
    alt: 'Residential rooftop solar panels surrounded by trees',
    tagline: 'A clearer path to your solar project.',
    description:
      'Explore the solar energy division and share your site, energy needs, and project requirements.',
    overview:
      'Solar Energy Solution is listed on the existing Techouse website. This sample brings solar inquiries into a dedicated space, with the details needed to begin a conversation.',
    prompts: [
      'Project location and property type',
      'Electricity usage or a recent monthly bill',
      'Roof or available installation area',
      'Target capacity, if already known',
    ],
    note: 'Equipment availability, system design, pricing, certifications, warranties, and partner arrangements require confirmation from Techouse.',
  },
  {
    id: 'construction',
    number: '02',
    short: 'Construction',
    name: 'Construction',
    image: 'construction.5154dbc7c67d.jpg',
    alt: 'Building site with workers and concrete structural work',
    tagline: 'Start with the vision. Define the details.',
    description:
      'Tell us about the building you have in mind, your site, and the stage of your project.',
    overview:
      'The existing company profile describes Techouse’s work in construction technology and prefabricated building systems. Explore the construction division and discuss your building requirements.',
    prompts: [
      'Building type and intended use',
      'Site location and approximate floor area',
      'Available drawings or project brief',
      'Expected schedule and budget range',
    ],
    note: 'General contracting packages, engineering services, project coverage, and delivery timelines are subject to scope confirmation.',
  },
  {
    id: 'prefabrication',
    number: '03',
    short: 'Prefabrication',
    name: 'Prefabrication',
    image: 'prefab/prefab-homes.webp',
    alt: 'White prefabricated homes clustered on a hillside',
    tagline: 'Explore a different way to build.',
    description:
      'Discover the prefabricated building division and discuss the requirements for your next space.',
    overview:
      'Techouse’s existing website lists prefab concrete buildings and describes prefabricated modular buildings and assemblies. This sample provides a dedicated place to explore that offering.',
    prompts: [
      'Intended use and number of units',
      'Preferred layout and approximate floor area',
      'Site access and installation location',
      'Required finishes and target schedule',
    ],
    note: 'The photograph is illustrative. Available models, materials, engineering specifications, prices, and installation lead times must be confirmed.',
  },
  {
    id: 'development',
    number: '04',
    short: 'Real estate development',
    name: 'Real estate development',
    image: 'development.c87084358595.jpg',
    alt: 'Contemporary building facade viewed from below',
    tagline: 'A place to begin the bigger conversation.',
    description:
      'Share your property concept, location, and development goals with the relevant team.',
    overview:
      'Real Estate Development is listed as a service on the existing Techouse website. The reference page does not specify the detailed development services currently available.',
    prompts: [
      'Property location and approximate land area',
      'Current site condition and intended use',
      'Concept plans or available documents',
      'Your development goals and inquiry',
    ],
    note: 'Land development, subdivision works, permits, and specific development capabilities are not confirmed. They are inquiry topics in this prototype, not advertised services.',
  },
  {
    id: 'elevators',
    number: '05',
    short: 'Elevator engineering',
    name: 'Elevator engineering',
    image: 'Techouse Images/Elevator.b55adcb70afa.webp',
    alt: 'Glass panoramic elevators against a contemporary tower',
    tagline: 'Connect the floors. Start the conversation.',
    description:
      'A dedicated inquiry route for the elevator engineering service listed by Techouse.',
    overview:
      'Elevator Engineering appears in the service navigation of the existing Techouse website. This sample includes it so the confirmed service areas remain accessible in one place.',
    prompts: [
      'Building location and intended use',
      'Number of floors and approximate travel height',
      'New installation or existing building',
      'Available plans and specific requirements',
    ],
    note: 'Product range, installation scope, maintenance options, technical requirements, and pricing need confirmation.',
  },
];
const getDivision = (id) => divisions.find((d) => d.id === id);
// One source for each division's photo: the staff upload from Division banners, otherwise the
// default asset. The homepage banner, Our divisions list, division page cover and About story all
// read it, so a replaced photo shows the same everywhere.
function divisionImage(id) {
  const d = getDivision(id);
  const saved = window.TechouseContent?.snapshot().images?.[id];
  if (saved) return { src: window.TechouseContent.imageURL(saved), alt: d?.alt || d?.short || '', saved: true };
  return { src: d?.image ? 'assets/' + d.image : '', alt: d?.alt || d?.short || '', saved: false };
}
window.TechouseDivisionImage = divisionImage;
const divisionOptions = (selected = '', includeGeneral = false) =>
  `<option value="">Select a division</option>${includeGeneral ? `<option value="general" ${selected === 'general' ? 'selected' : ''}>Company updates</option>` : ''}${divisions.map((d) => `<option value="${d.id}" ${selected === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}`;
const category = (id) =>
  id === 'general' ? 'Company updates' : getDivision(id)?.short || 'Company updates';
const covers = ['architecture.jpg', 'solar.jpg', 'construction.jpg', 'development.jpg'];
const coverURL = (name) =>
  /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|assets\/[a-zA-Z0-9_./ -]+|\/media\/[a-f0-9]{64}\.(jpg|png|webp))$/.test(
    name || '',
  )
    ? name
    : `assets/${covers.includes(name) ? name : 'architecture.jpg'}`;
const dateText = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'Saved recently'
    : d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
};
// A post's own date: when it was first published or written, editable in the back office.
// updatedAt only tracks the last edit, so it never stands in for the post date on the website.
const postDate = (p) => p.createdAt || p.updatedAt;
const manilaDay = (value) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
};
const uid = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
// DEMO CONTENT: initial example posts, used only when this browser has no saved records.
const seeds = [
  {
    id: 'sample-welcome',
    title: 'One place to explore Techouse',
    summary: 'A sample update showing how approved company news can appear on the website.',
    body: 'This is example content for the private website presentation. It is not a company announcement.\n\nThe proposed website brings the company’s divisions, inquiries, and news together in one place. Use the Back office to create a new post, edit this example, or remove it.\n\nIn this prototype, a published post appears immediately in Updates. Changes are saved in the current browser only.',
    division: 'general',
    cover: 'architecture.jpg',
    status: 'published',
    sample: true,
    createdAt: '2026-10-22T00:00:00+08:00',
    updatedAt: '2026-10-22T00:00:00+08:00',
  },
  {
    id: 'sample-solar',
    title: 'Preparing your solar project inquiry',
    summary: 'A sample guide to the information you can include when discussing a solar project.',
    body: 'This is an example editorial post for the presentation.\n\nStart with your project location and property type. A recent electricity bill or a description of energy use can help frame the discussion.\n\nIf you already have a target capacity or available roof area, add it to your inquiry. Technical design, product availability, and pricing require review by the company.\n\nThe inquiry form in this sample is a demo. It saves the inquiry in this browser and does not send it to Techouse.',
    division: 'solar',
    cover: 'solar.jpg',
    status: 'published',
    sample: true,
    createdAt: '2026-10-22T00:00:00+08:00',
    updatedAt: '2026-10-22T00:00:00+08:00',
  },
  {
    id: 'sample-draft',
    title: 'Your next project update',
    summary: 'An example draft, ready for the team to replace with approved project details.',
    body: 'Replace this draft with verified project information and approved imagery before publishing.',
    division: 'construction',
    cover: 'construction.jpg',
    status: 'draft',
    sample: true,
    createdAt: '2026-10-22T00:00:00+08:00',
    updatedAt: '2026-10-22T00:00:00+08:00',
  },
];
// STORAGE: localStorage is per browser/origin, not a shared backend or protected staff account.
const postKey = 'techouse.sample.posts.v1',
  inquiryKey = 'techouse.sample.inquiries.v1';
let storageAvailable = true;
function readStore(key, fallback) {
  if (window.TechouseBoot && key === postKey) return structuredClone(window.TechouseBoot.posts);
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw Error('Invalid data');
    return parsed.filter((x) => x && typeof x.id === 'string');
  } catch {
    storageAvailable = false;
    return structuredClone(fallback);
  }
}
let posts = readStore(postKey, seeds),
  inquiries = readStore(inquiryKey, []);
async function saveStore(key, data, quiet = false) {
  if (window.TechouseAdmin && key === postKey) {
    try {
      await window.TechousePlatform.savePosts(data);
      return true;
    } catch (error) {
      showToast(error.message);
      return false;
    }
  }
  try {
    localStorage.setItem(key, JSON.stringify(data));
    storageAvailable = true;
    return true;
  } catch {
    if (!quiet) showToast('Could not save. Browser storage may be blocked or full.');
    return false;
  }
}
function publishedPosts() {
  return posts
    .filter((p) => p.status === 'published')
    .sort((a, b) => new Date(postDate(b)) - new Date(postDate(a)));
}
function showToast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.remove('show'), 4000);
}
// ROUTING: pages live on real paths (/divisions/solar); router.js keeps the back office on #/office.
function routeInfo() {
  const raw = TechouseRouter.current();
  const [path, query = ''] = raw.split('?');
  return { path: path.replace(/\/$/, '') || '/', params: new URLSearchParams(query) };
}
// Build stamp (site/build-info.js): branch, version and last update, so previews are never guessed.
// The branch is left out on main. Shown in the back office only; public pages carry no build details.
function buildStamp(own = false) {
  const b = window.TechouseBuild;
  if (!b) return '';
  const updated = new Date(b.updated);
  const when = Number.isFinite(+updated)
    ? new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(updated)
    : '';
  const parts = [
    b.branch && b.branch !== 'main' ? `Branch ${b.branch}` : '',
    `Version ${b.version} (build ${b.build})`,
    when ? `Updated ${when} PHT` : '',
  ];
  return `<p class="footer-build${own ? ' container' : ''}">${parts.filter(Boolean).map(esc).join(' · ')}</p>`;
}

// SHARED LAYOUT: header and footer are regenerated for each route.
let inquiryCtaObserver;
function syncInquiryCta() {
  inquiryCtaObserver?.disconnect();
  const headerCta = document.querySelector(
    '#header .nav-actions > a.button, #header .banner-global-quote',
  );
  if (!headerCta || document.body.classList.contains('office-page')) return;
  const candidates = [
    ...document.querySelectorAll(
      '#main a.button[href*="/inquiry"]:not(.division-subnav-cta), #main a.button[href*="/partnership/apply"], #footer a[href*="/inquiry"]',
    ),
  ];
  const visible = new Set();
  inquiryCtaObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) =>
        entry.isIntersecting && entry.intersectionRatio >= 0.5
          ? visible.add(entry.target)
          : visible.delete(entry.target),
      );
      const hidden = visible.size > 0;
      headerCta.classList.toggle('inquiry-cta-suppressed', hidden);
      headerCta.parentElement.classList.toggle('inquiry-cta-replaced', hidden);
      headerCta.inert = hidden;
      headerCta.setAttribute('aria-hidden', String(hidden));
    },
    { threshold: [0, 0.5, 1], rootMargin: '-100px 0px 0px' },
  );
  candidates.forEach((element) => inquiryCtaObserver.observe(element));
}
function renderHeader(path) {
  if (path === '/office' || path.startsWith('/office/')) {
    const active =
      path === '/office/new' || path.startsWith('/office/edit/')
        ? 'posts'
        : path.split('/')[2] || 'dashboard';
    const header = $('#header');
    header.innerHTML =
      `<div class="container office-header-bar"><a href="#/office" aria-label="Techouse back office">${brand}</a><span class="office-header-title">Back office</span><button class="office-menu-toggle" type="button" aria-controls="office-menu" aria-expanded="false">${window.TechouseIcons.icon('menu')} Menu</button><div class="office-header-controls" id="office-menu">${adminTabs(active, 'office-menu-nav')}<div class="office-menu-tools"><div class="office-theme-switch" role="group" aria-label="Back office theme"><button type="button" data-theme-choice="light" aria-pressed="true">Light</button><button type="button" data-theme-choice="dark" aria-pressed="false">Dark</button><button type="button" data-theme-choice="grey" aria-pressed="false">Grey</button></div><a class="button outline small" href="${esc(window.TechouseAdmin?.publicOrigin || '/')}" target="_blank" rel="noopener">View website ↗</a></div></div></div>`;
    const railToggle = header.querySelector('.office-rail-toggle');
    const syncRail = () => {
      const collapsed = document.body.hasAttribute('data-office-rail-collapsed');
      const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      railToggle.setAttribute('aria-expanded', String(!collapsed));
      railToggle.setAttribute('aria-label', label);
      railToggle.title = label;
      railToggle.querySelector('.office-rail-label').textContent = label;
      railToggle.querySelector('svg').outerHTML = window.TechouseIcons.icon(
        collapsed ? 'arrow_forward' : 'arrow_back',
      );
    };
    railToggle.addEventListener('click', () => {
      document.body.toggleAttribute('data-office-rail-collapsed');
      syncRail();
    });
    syncRail();
    const menu = header.querySelector('.office-menu-toggle');
    const panel = header.querySelector('#office-menu');
    const setMenu = (open) => {
      menu.setAttribute('aria-expanded', String(open));
      menu.querySelector('svg').outerHTML = window.TechouseIcons.icon(open ? 'close' : 'menu');
    };
    menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
    panel.querySelector('.office-menu-nav').addEventListener('click', (event) => {
      if (!event.target.closest('a') || menu.getAttribute('aria-expanded') !== 'true') return;
      setMenu(false);
      menu.focus({ preventScroll: true });
    });
    header.querySelector('.office-header-bar').addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || menu.getAttribute('aria-expanded') !== 'true') return;
      setMenu(false);
      menu.focus({ preventScroll: true });
    });
    return;
  }
  if (path === '/') {
    $('#header').innerHTML = window.TechouseBanner.header(brand, arrow, publishedPosts());
    return;
  }
  const divisionNavigation = /^\/divisions(?:\/|$)/.test(path);
  const solarPage = /^\/divisions\/solar(?:\/|$)/.test(path);
  const divisionId = getDivision(path.split('/')[2])?.id;
  const partnerPage = path === '/partnership';
  const partnerSection = path.startsWith('/partnership');
  const inquiryLink = partnerPage
    ? window.TechousePartner.applyLink
    : divisionId
      ? '/inquiry?division=' + divisionId
      : '/inquiry';
  const inquiryLabel = partnerPage
    ? 'Become a partner'
    : solarPage
      ? 'Request a quote'
      : window.TechouseDivisions?.CTA?.[divisionId] || 'Start a project';
  $('#header').innerHTML =
    `<div class="container nav${divisionNavigation ? ' nav-menu-desktop' : ''}"><a href="/" aria-label="Techouse home">${brand}</a><nav class="nav-links" id="site-nav" aria-label="Main navigation"><a class="nav-division-directory ${path.startsWith('/division') ? 'active' : ''}" href="/divisions">Our divisions</a>${window.TechouseDivisions.navigationDisclosure(divisions, path)}<a class="${path === '/about' ? 'active' : ''}" href="/about">About Techouse</a><a class="${path === '/updates' ? 'active' : ''}" href="/updates">News</a><a class="${partnerSection ? 'active' : ''}" href="/partnership">Be a partner</a>${partnerSection ? '' : `<a class="mobile-inquiry" href="${inquiryLink}">${inquiryLabel} ${arrow}</a>`}</nav><div class="nav-actions">${partnerPage ? '' : `<a class="header-call${partnerSection ? ' pd-phone' : ''}" href="${window.TechouseContent.contact().tel}" aria-label="Call Techouse at ${esc(window.TechouseContent.contact().phone)}">${window.TechouseIcons.icon('call')}<span>Call us</span></a>`}<a class="button small" href="${inquiryLink}">${inquiryLabel} ${arrow}</a><button class="menu-button" aria-label="Open menu" aria-expanded="false" aria-controls="site-nav">${window.TechouseIcons.icon('menu')}<span class="menu-word" aria-hidden="true"></span></button></div></div>`;
}
function renderFooter(path) {
  const office = path === '/office' || path.startsWith('/office/');
  $('#footer').classList.toggle('office-footer', office);
  if (office) {
    $('#footer').innerHTML =
      `<div class="container office-footer-bar"><div><strong>Techouse · Back office</strong><p>Website content management</p></div><span>${window.TechouseAdmin ? 'Staff workspace · Sign out when you’re finished.' : 'Local workspace · Changes stay in this browser.'}</span></div>${buildStamp(true)}`;
    return;
  }
  const contact = window.TechouseContent.contact();
  const socialLinks = [['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['linkedin', 'LinkedIn']]
    .filter(([key]) => contact[key])
    .map(([key, name]) => `<a href="${esc(contact[key])}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`)
    .join('');
  $('#footer').innerHTML = `<div class="container">
    <div class="footer-top">
      <div class="footer-brand">
        <a href="/" aria-label="Techouse home">${brand}</a>
        <p class="footer-company-name">Techouse Technology Construction Corp</p>
        <p class="footer-copyright">© ${new Date().getFullYear()} Techouse. All rights reserved.</p>
      </div>
      <div class="footer-col footer-explore">
        <span>Explore</span><a href="/divisions">Our divisions</a>
        <a href="/about">About Techouse</a><a href="/updates">Company updates</a>
      </div>
      <div class="footer-col footer-contact">
        <span>Let’s talk</span>
        <a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>
        <a href="${esc(contact.tel)}">${esc(contact.phone)}</a>
        <a class="footer-extra-link" href="/inquiry">Start a project ${arrow}</a>
        <a class="footer-extra-link footer-partner-link" href="/partnership">Refer &amp; earn ${window.TechouseContent.commissionText()} ${arrow}</a>
      </div>
      ${socialLinks ? `
        <nav class="footer-col footer-socials" aria-label="Social media"><span>Social</span>${socialLinks}</nav>
        <details class="footer-mobile-socials">
          <summary>Social media ${window.TechouseIcons.icon('expand_more')}</summary>
          <nav aria-label="Social media">${socialLinks}</nav>
        </details>` : ''}
    </div>
    <p class="footer-studio">Website developed and managed by <a href="https://dexite.dev/">Dexite.dev</a></p>
  </div>`;
}
const breadcrumb = (title) =>
  `<div class="container breadcrumb"><a href="/">Home</a><span>/</span><span>${esc(title)}</span></div>`;
const cta = (
  title = 'What are you planning next?',
  body = 'Share your project and find the right division to begin with.',
) =>
  `<section class="cta-band"><div class="container cta-inner"><div><h2>${title}</h2><p>${body}</p></div><a class="button" href="/inquiry">Start a project ${arrow}</a></div></section>`;
function divisionDirectory() {
  const copy = {
    solar: [
      'Power your tomorrow.',
      'Explore how sunlight could help lower your electricity bills.',
    ],
    construction: ['Build your next chapter.', 'Bring your building plans to the conversation.'],
    prefabrication: ['Rethink your space.', 'Explore another way to create the space you need.'],
    development: [
      'Shape your next address.',
      'Discover possibilities for your property’s next chapter.',
    ],
    elevators: ['Rise to new possibilities.', 'Connect the floors of your building.'],
  };
  // Phones: photo boxes with the icon beside the division name and one short line.
  const short = {
    solar: 'Lower your electricity bills with sunlight.',
    construction: 'Homes, shops and facilities.',
    prefabrication: 'Rooms made off site.',
    development: 'Possibilities for your property.',
    elevators: 'New elevators, repairs and parts.',
  };
  const icon = window.TechouseIcons.icon;
  return `<section class="division-directory container" aria-label="Explore our five divisions">${divisions
    .map((d) => {
      const [heading, description] = copy[d.id];
      const image = divisionImage(d.id).src;
      return `<a class="directory-card directory-${d.id}" href="/divisions/${d.id}"><div class="directory-image">${image ? `<img src="${esc(image)}" alt="${esc(d.alt || d.short)}" loading="lazy" width="900" height="600">` : elevatorArt}<span class="pd-wide">${icon({ solar: 'solar_power', construction: 'construction', prefabrication: 'shapes', development: 'real_estate_agent', elevators: 'elevator' }[d.id])} ${esc(d.short)}</span></div><div class="directory-box-copy pd-phone">${icon(window.TechouseDivisions.TILE_ICONS[d.id])}<span><strong>${esc(d.short)}</strong><span>${divisionClosed(d.id) ? 'Coming soon' : short[d.id]}</span></span>${icon('arrow_forward')}</div><div class="directory-copy"><h2>${heading}</h2><p>${description}</p><span class="directory-link">Explore ${esc(d.short.toLowerCase())} ${arrow}</span></div></a>`;
    })
    .join(
      '',
    )}${window.TechousePartner.promo('tile')}<a class="directory-card directory-projects" href="/divisions/solar?section=projects"><div class="directory-projects-intro">${window.TechouseIcons.icon('solar_power')}</div><div class="directory-copy"><h2>See solar in action.</h2><p>Explore the solar portfolio for project details, images and estimated savings. Approved project stories appear as they’re published.</p><span class="directory-link">Explore project stories ${arrow}</span></div></a></section>`;
}
function postCard(p) {
  return `<a class="post-card" href="/updates/${encodeURIComponent(p.id)}"><img src="${coverURL(p.cover)}" alt="${esc(category(p.division))} cover image" loading="lazy" width="400" height="400"><div class="post-card-content"><div class="post-meta"><span>${esc(category(p.division))}</span>${p.sample ? '<span class="pill">Example post</span>' : ''}</div><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p><span class="text-link">Read update ${arrow}</span></div></a>`;
}
function divisionPage(id) {
  const d = getDivision(id);
  return d ? window.TechouseDivisions.page(d, divisions, elevatorArt, arrow) : notFound();
}
// ABOUT: the Techouse story, told in order. Prologue (editable in the back office), four chapters
// down a timeline, what we hold to, the people and office, then the next step. Chapter photos reuse
// each division's banner (including staff replacements) so the story matches the homepage.
// about-wide marks default wording that phones replace or drop; text staff write has no such mark,
// so it always shows. The phone-only pieces are in about-people.js.
function about() {
  const photo = (id) => {
    const { src, alt } = divisionImage(id);
    return `<figure class="about-chapter-photo"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></figure>`;
  };
  const chapters = [
    [
      'It started with elevators.',
      'Before solar, Techouse offered two things: construction technology and elevators, supplied and serviced through manufacturers in China.',
      [['elevators', 'Elevator engineering']],
      photo('elevators'),
    ],
    [
      'Then, new ways to build.',
      'We brought steel-mould building to the Philippines: precast concrete modules cast in steel moulds, and cast-in-place construction poured on site.',
      [
        ['construction', 'Construction'],
        ['prefabrication', 'Prefabricated buildings'],
      ],
      photo('prefabrication'),
    ],
    [
      'Then, the sun.',
      'With Skyworth panels, inverters and batteries, we added solar for homes and businesses, sized to how each property really uses power.',
      [['solar', 'Solar energy']],
      photo('solar'),
    ],
    [
      'Five divisions today.',
      'Construction, prefabrication, solar, real estate development and elevator engineering: one team for the whole project. Start with the one that fits.',
      [],
      `<nav class="about-chapter-divisions" aria-label="Our divisions">${divisions
        .map((d) => `<a href="/divisions/${d.id}"><strong>${esc(d.short)}</strong>${arrow}</a>`)
        .join('')}</nav>`,
    ],
  ];
  const beliefs = [
    [
      'Direct from the source',
      'We buy from manufacturers through our partners in China, so our prices don’t carry layers of resellers.',
    ],
    [
      'Built to be maintained',
      'Nothing lasts without care. We plan maintenance from day one, whether it’s a lift, a solar system or a building.',
    ],
    [
      'Honest numbers',
      'We size solar on realistic sun hours and efficiency, not best-case figures, and we’ll tell you when a project isn’t worth it.',
    ],
    [
      'Made for local conditions',
      'We plan around Philippine realities: 220-volt three-phase supply, road and crane limits, lot setbacks and island logistics.',
    ],
  ];
  return `${breadcrumb('About Techouse')}<section class="container page-hero about-introduction"><h1>New ways to build.<br>More ways forward.</h1><p><span class="about-wide">Techouse brings construction technologies and solar energy solutions to the Philippines—connecting your plans with possibilities for the spaces you build and the energy you use.</span></p><span class="about-short about-phone">One company with five divisions, for the spaces you build and the energy you use.</span></section><div class="container content-columns about-prologue"><div><h2><span class="about-wide">One company.<br>Five ways to move forward.</span></h2><p><span class="about-wide">Techouse Technology Construction Corp brings together construction, solar energy, prefabricated buildings, real estate development and elevator engineering. Each division offers a different starting point for your project.</span></p><p><span class="about-wide">Whether you’re exploring rooftop solar, planning a building or considering a new use for your property, start with what you want to achieve. Explore the relevant division, share your requirements, and discuss the next step with our team.</span></p></div></div><section class="container about-chapters" aria-labelledby="about-chapters-title"><div class="section-heading"><h2 id="about-chapters-title">From elevators <br>to rooftops.</h2><p>Techouse grew one practical step at a time, adding each division when we could stand behind it.</p></div><ol class="about-timeline">${chapters
    .map(
      ([title, text, links, aside], i) =>
        `<li class="about-chapter"><span class="about-chapter-mark" aria-hidden="true">${i + 1}</span><div class="about-chapter-copy"><h3>${title}</h3><p class="about-wide">${text}</p>${window.TechouseAbout.block(i)}${links.map(([id, label]) => `<a class="text-link" href="/divisions/${id}">${label} ${arrow}</a>`).join('')}</div>${aside}</li>`,
    )
    .join(
      '',
    )}</ol></section><section class="container about-beliefs" aria-labelledby="about-beliefs-title"><div class="section-heading"><h2 id="about-beliefs-title">Practical, honest,<br>built to last.</h2><p>What we hold to on every project, whatever the division.</p></div><dl>${beliefs.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>${window.TechouseAbout.folds(beliefs)}</section><section class="container about-meet">${window.TechouseAbout.panel()}</section><div class="container">${window.TechousePartner.promo('about')}</div>${cta('Have a project in mind?', 'Tell us what you’re planning. We’ll help you find the right conversation to start.')}`;
}

// Returning visitors can review browser-local requests without accidentally creating duplicates.
function mountInquiryHistory(showCurrent = true) {
  const grid = document.querySelector('.contact-grid');
  const saved = [...inquiries]
    .reverse()
    .filter((q) => q && typeof q.id === 'string' && !isPartnerApplication(q));
  if (!grid || !saved.length) return;
  grid.classList.add('inquiry-workspace');
  document.body.classList.add('has-saved-inquiry');
  let history = document.querySelector('#saved-inquiry-history');
  if (!history) {
    history = document.createElement('section');
    history.id = 'saved-inquiry-history';
    history.className = 'container saved-inquiry-history';
    grid.before(history);
  }
  const anotherLink =
    '/inquiry?new=1' +
    (new URLSearchParams(TechouseRouter.current().split('?')[1]).get('estimate') === '1'
      ? '&division=solar&estimate=1'
      : '');
  const visits = readStore('techouse-demo-site-visits-v1', []);
  history.innerHTML = `<div><h2>Your inquiries <span class="inquiry-count">${saved.length}</span></h2></div><ul class="saved-inquiry-cards" aria-label="Saved inquiries">${saved
    .map((q, index) => {
      const sector = {
        residential: 'Residential',
        commercial: 'Commercial',
        industrial: 'Industrial',
      }[q.solarSector];
      const visit = Array.isArray(visits)
        ? visits.find((v) => v?.inquiryId === q.id && ['requested', 'reserved'].includes(v.status))
        : null;
      const visitLabel = visit?.status === 'reserved' ? 'site visit reserved' : 'site visit requested';
      const date = new Date(q.createdAt);
      const dateLabel = Number.isFinite(+date)
        ? date.toLocaleDateString('en-PH', {
            month: 'short',
            day: 'numeric',
            timeZone: 'Asia/Manila',
          })
        : '';
      return `<li><button class="saved-reference-button" type="button" data-review-inquiry="${esc(q.id)}" aria-controls="inquiry-expanded-details" aria-expanded="false" aria-pressed="false"><span class="saved-card-kicker">Inquiry ${String(saved.length - index).padStart(2, '0')}${dateLabel ? ' · ' + esc(dateLabel) : ''}</span><span class="saved-card-title">${esc(sector && q.division === 'solar' ? sector + ' solar' : getDivision(q.division)?.short || 'Project inquiry')}</span><span class="saved-card-location">${esc(q.location || 'Location not provided')}</span><span class="saved-card-status">${q.token ? (visit ? 'Sent · ' + visitLabel : 'Sent to Techouse') : visit ? 'Site visit requested · demo' : 'Saved · demo'}</span><strong>${esc(q.id)}</strong><span class="saved-card-open">View inquiry ${arrow}</span></button></li>`;
    })
    .join(
      '',
    )}</ul><div class="inquiry-another-prompt"><h3>Planning another project?</h3><p>You can make a separate request for Solar or any other division.</p></div><a class="button" href="${anotherLink}">Make another inquiry ${arrow}</a>`;
  history
    .querySelector('.saved-inquiry-cards')
    .style.setProperty('--ticket-columns', Math.min(saved.length, 3));
  history
    .querySelector('.saved-inquiry-cards')
    .style.setProperty('--ticket-tablet-columns', Math.min(saved.length, 2));
  history.querySelectorAll('[data-review-inquiry]').forEach((button) =>
    button.addEventListener('click', () => {
      const q = saved.find((item) => item.id === button.dataset.reviewInquiry);
      if (q) {
        if (button.getAttribute('aria-expanded') === 'true') showInquiryOverview();
        else showSavedInquiry(q);
      }
    }),
  );
  if (!showCurrent) {
    const latest = history.querySelector('[data-review-inquiry]');
    latest?.setAttribute('aria-pressed', 'true');
    if (latest) latest.querySelector('.saved-card-open').innerHTML = 'Viewing inquiry ' + arrow;
  }
  ensureInquiryBack();
  if (showCurrent) {
    if (new URLSearchParams(TechouseRouter.current().split('?')[1]).has('new')) {
      history.hidden = true;
      grid.hidden = false;
      document.body.classList.add('inquiry-new-request');
      document.querySelector('#inquiry-back').hidden = false;
    } else showInquiryOverview();
  }
}
function ensureInquiryBack() {
  let back = document.querySelector('#inquiry-back');
  if (back) return back;
  back = document.createElement('div');
  back.id = 'inquiry-back';
  back.className = 'container inquiry-back';
  back.hidden = true;
  back.innerHTML = `<button class="text-link" type="button">${window.TechouseIcons.icon('arrow_back')} Back to your inquiries</button><span>Your request details</span>`;
  document.querySelector('.page-hero').after(back);
  back.querySelector('button').addEventListener('click', () => {
    showInquiryOverview();
    document.querySelector('#saved-inquiry-history h2')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  return back;
}
function showInquiryOverview() {
  const grid = document.querySelector('.contact-grid');
  const saved = document.querySelector('#saved-inquiry-history');
  if (!grid || !saved) return;
  document.body.classList.remove(
    'inquiry-details',
    'inquiry-new-request',
    'inquiry-inline-details',
  );
  document.body.classList.add('inquiry-overview');
  grid.hidden = true;
  saved.after(grid);
  grid.classList.add('container');
  saved.querySelector('.inquiry-expanded-row')?.remove();
  saved.hidden = false;
  saved.querySelectorAll('[data-review-inquiry]').forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-expanded', 'false');
    button.querySelector('.saved-card-open').innerHTML = 'View inquiry ' + arrow;
  });
  ensureInquiryBack().hidden = true;
  const params = new URLSearchParams(TechouseRouter.current().split('?')[1]);
  params.delete('new');
  TechouseRouter.replace('/inquiry' + (params.size ? '?' + params.toString() : ''));
  const hero = document.querySelector('.page-hero');
  hero.querySelector('.eyebrow')?.remove();
  const sentOnline = inquiries.every((q) => q.token);
  hero.querySelector('h1').textContent =
    inquiries.length === 1
      ? sentOnline
        ? 'You have sent us an inquiry.'
        : 'You already have an inquiry.'
      : sentOnline
        ? 'Your inquiries'
        : 'Your inquiries are saved.';
  hero.querySelector('p').textContent = sentOnline
    ? 'Pick up where you left off. Open a request to review it or plan your next step.'
    : 'Pick up where you left off. Open a ticket to review your request or plan your next step. Demo only: saved in this browser, not sent to Techouse.';
  saved.querySelector('h2').tabIndex = -1;
}

function showSavedInquiry(q) {
  const area = document.querySelector('#inquiry-form-area');
  if (!area) return;
  const history = document.querySelector('#saved-inquiry-history');
  if (!history) return;
  document.body.classList.remove('inquiry-details', 'inquiry-new-request');
  document.body.classList.add('inquiry-overview', 'inquiry-inline-details');
  history.hidden = false;
  const grid = document.querySelector('.contact-grid');
  let expansion = history.querySelector('.inquiry-expanded-row');
  if (!expansion) {
    expansion = document.createElement('li');
    expansion.className = 'inquiry-expanded-row';
    expansion.id = 'inquiry-expanded-details';
    expansion.innerHTML = `<div class="inquiry-expansion-bar"><span>Your request details</span><button class="text-link" type="button" data-collapse-inquiry>Collapse inquiry ${window.TechouseIcons.icon('close')}</button></div>`;
    history.querySelector('.saved-inquiry-cards').append(expansion);
    expansion.querySelector('[data-collapse-inquiry]').addEventListener('click', () => {
      const selected = history.querySelector('[data-review-inquiry][aria-expanded="true"]');
      showInquiryOverview();
      selected?.focus({ preventScroll: true });
    });
  }
  grid.classList.remove('container');
  expansion.append(grid);
  grid.hidden = false;
  ensureInquiryBack().hidden = true;
  document.querySelectorAll('[data-review-inquiry]').forEach((button) => {
    const selected = button.dataset.reviewInquiry === q.id;
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-expanded', String(selected));
    button.querySelector('.saved-card-open').innerHTML =
      (selected ? 'Collapse inquiry ' : 'View inquiry ') + arrow;
  });
  area.setAttribute('aria-label', 'Selected inquiry details');
  window.TechouseVisits?.setInquiry(q);
  const solar = q.division === 'solar';
  const sectorLabel = {
    residential: 'Residential',
    commercial: 'Commercial',
    industrial: 'Industrial',
  }[q.solarSector];
  const annual = Number(q.solarSavings) * 12;
  area.innerHTML = `<div class="success saved-inquiry-current" tabindex="-1"><header class="inquiry-ticket-heading"><h2>${esc(getDivision(q.division)?.short || 'Project')} inquiry</h2><p class="ticket-reference">Reference <strong>${esc(q.id)}</strong></p></header><div class="inquiry-ticket-body">${q.token ? '<p class="inquiry-save-status"><span aria-hidden="true">✓</span> Sent to the Techouse team</p><p class="inquiry-delivery-note">The team will contact you using the details you gave.</p>' : `<p class="inquiry-save-status"><span aria-hidden="true">✓</span> ${window.TechousePlatformMode ? 'Saved in this browser only' : 'Demo saved in this browser'}</p><p class="inquiry-delivery-note">${window.TechousePlatformMode ? 'This request was not sent online. Call or email the team to follow it up.' : 'No inquiry has been sent to Techouse.'}</p>`}<dl class="inquiry-summary-facts"><div><dt>Project location</dt><dd>${esc(q.location || 'Not provided')}</dd></div>${sectorLabel ? `<div><dt>Installation type</dt><dd>${sectorLabel}</dd></div>` : ''}${(window.TechouseInquiryDetails?.facts(q.details) || []).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${solar && Number.isFinite(annual) && annual > 0 ? `<div class="inquiry-annual-savings"><span>Your potential annual savings</span><strong>${new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(annual)}<small> / year</small></strong><p>Monthly estimate × 12. Subject to site and usage review.</p></div>` : ''}<details class="inquiry-request-details"><summary>Review your request</summary><p class="saved-inquiry-requirements">${esc(q.requirements)}</p></details>${solar ? `<div class="inquiry-next-step"><h3>Let’s take a closer look.</h3><p>A site visit helps check your roof and refine your estimate.</p><button class="button" type="button" data-request-visit data-inquiry-id="${esc(q.id)}">Request a site visit ${arrow}</button></div>` : ''}</div></div>`;
  if (q.division === 'solar')
    window.TechouseVisits?.restoreSavedVisit(area.querySelector('.success'), q);
  if (q.division === 'solar') window.TechouseVisits?.renderProjectPreviews();
  else window.TechouseVisits?.clearProjectPreviews();
  if (!expansion.dataset.revealed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const height = expansion.getBoundingClientRect().height;
    expansion.style.overflow = 'hidden';
    expansion
      .animate(
        [
          { height: '0px', opacity: 0 },
          { height: `${height}px`, opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' },
      )
      .finished.catch(() => {})
      .finally(() => {
        expansion.style.overflow = '';
      });
  }
  expansion.dataset.revealed = 'true';
}
window.TechouseInquiry = { showSavedInquiry, showInquiryOverview };
// Partner applications share the store but are not project inquiries.
const isPartnerApplication = (q) => q?.topic === 'partnership';
// Other pages (the partner application) use the same store. On the hosted site the record is sent
// to the team first; the visitor keeps a copy in this browser.
// The same answers sent again carry the same key, so a retry after a lost reply returns the first
// reference instead of saving a second inquiry. Changed answers are a new inquiry.
let lastSubmission = {};
function submissionKey(answers) {
  const text = JSON.stringify(answers);
  if (lastSubmission.text !== text) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    lastSubmission = {
      text,
      key: [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
    };
  }
  return lastSubmission.key;
}
/** Keeps the visitor's own copy. An inquiry the team already has never fails because of it. */
async function keepInquiry(q) {
  const next = [...inquiries, q];
  const saved = await saveStore(inquiryKey, next, Boolean(q.token));
  if (!saved && !q.token) return false;
  inquiries = next;
  lastSubmission = {};
  return true;
}
/** A success without a reference is a reply that was cut off. Sending again returns the reference. */
function requireReference(value) {
  if (!value.id || !value.token)
    throw Error('We could not confirm your request. Please send it again. It will not be saved twice.');
}
window.TechouseInquiries = {
  async add(record) {
    const q = { ...record, id: uid('DEMO').toUpperCase(), createdAt: new Date().toISOString() };
    if (window.TechousePlatformMode) {
      try {
        const response = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...record,
            key: submissionKey(record),
            attribution: window.TechouseAnalytics?.attribution() || undefined,
          }),
        });
        const value = await response.json().catch(() => ({}));
        if (!response.ok)
          throw Error(value.error || 'We could not send this. Please try again, or call the team.');
        requireReference(value);
        Object.assign(q, { id: value.id, createdAt: value.createdAt, token: value.token });
      } catch (failure) {
        showToast(
          failure instanceof TypeError
            ? 'We could not reach the server. Check your connection and try again.'
            : failure.message,
        );
        return null;
      }
    }
    return (await keepInquiry(q)) ? q : null;
  },
};
const pendingInquirySubmissions = new WeakSet();
const verifiedInquiryEmails = new WeakMap();

function verifyInquiryEmail(form, initialEmail) {
  const dialog = document.createElement('dialog');
  dialog.className = 'form-card inquiry-verification-dialog';
  dialog.setAttribute('aria-labelledby', 'inquiry-verification-title');
  dialog.innerHTML = `
    <h2 id="inquiry-verification-title">Check your inbox</h2>
    <p>Enter the six-digit code to verify your email and send your inquiry.</p>
    <p>Email address <strong data-verification-recipient></strong></p>
    <form data-inquiry-verify>
      <div class="field">
        <label for="inquiry-email-code">Verification code</label>
        <input id="inquiry-email-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
          pattern="[0-9]{6}" required aria-describedby="inquiry-email-status">
      </div>
      <button class="button" type="submit">Verify and send inquiry</button>
    </form>
    <form data-inquiry-change hidden>
      <div class="field">
        <label for="inquiry-new-email">Corrected email address</label>
        <input id="inquiry-new-email" type="email" autocomplete="email" maxlength="200" required>
      </div>
      <button class="button" type="submit">Send code to this address</button>
    </form>
    <p id="inquiry-email-status" role="status"></p>
    <div class="inquiry-verification-actions">
      <button class="button outline" type="button" data-resend>Resend code</button>
      <button class="button outline" type="button" data-change-email>Change email</button>
      <button class="button outline" type="button" data-cancel>Cancel</button>
    </div>`;
  form.after(dialog);
  const verify = dialog.querySelector('[data-inquiry-verify]');
  const change = dialog.querySelector('[data-inquiry-change]');
  const code = verify.querySelector('input');
  const corrected = change.querySelector('input');
  const status = dialog.querySelector('[role="status"]');
  const recipient = dialog.querySelector('[data-verification-recipient]');
  const resend = dialog.querySelector('[data-resend]');
  const changeButton = dialog.querySelector('[data-change-email]');
  let email = initialEmail;
  let challenge = '';
  let verified;
  let controller;
  let resendTimer;
  let retryAt = 0;
  const sync = () => {
    for (const control of dialog.querySelectorAll('button:not([data-cancel]), input'))
      control.disabled = Boolean(controller);
    verify.querySelector('button').disabled = Boolean(controller) || !challenge;
    resend.disabled = Boolean(controller) || Date.now() < retryAt;
  };

  async function request(action, payload, message) {
    controller = new AbortController();
    const { signal } = controller;
    status.textContent = message;
    sync();
    try {
      const response = await fetch('/api/inquiry/otp/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Email verification is unavailable.');
      return result;
    } catch (error) {
      if (!signal.aborted)
        status.textContent = error instanceof TypeError ? 'Could not connect. Please try again.' : error.message;
      return null;
    } finally {
      controller = null;
      sync();
    }
  }

  async function send(address) {
    if (controller) return;
    const result = await request('send', { email: address }, 'Sending your verification code…');
    if (!(result?.challenge || result?.unverified) || !dialog.open || !form.isConnected) return;
    email = address;
    form.elements.email.value = email;
    if (result.unverified) {
      // No codes left today: the server takes the inquiry without one and tells the team.
      verified = 'unverified';
      dialog.close();
      return;
    }
    recipient.textContent = email;
    challenge = result.challenge;
    code.value = '';
    retryAt = Date.now() + 60000;
    clearTimeout(resendTimer);
    resendTimer = setTimeout(sync, 60000);
    change.hidden = true;
    verify.hidden = false;
    resend.hidden = false;
    changeButton.hidden = false;
    status.textContent = 'Code sent. It expires in 10 minutes. If it doesn’t arrive, check Spam or resend after one minute.';
    sync();
    code.focus();
  }

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      controller?.abort();
      clearTimeout(resendTimer);
      dialog.remove();
      resolve(verified);
    }, { once: true });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
    changeButton.addEventListener('click', () => {
      corrected.value = email;
      verify.hidden = true;
      resend.hidden = true;
      changeButton.hidden = true;
      change.hidden = false;
      status.textContent = '';
      corrected.focus();
      corrected.select();
    });
    change.addEventListener('submit', (event) => {
      event.preventDefault();
      event.stopPropagation();
      send(corrected.value.trim().toLowerCase());
    });
    resend.addEventListener('click', () => send(email));
    verify.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (controller || !challenge) return;
      const result = await request('verify', { email, challenge, code: code.value }, 'Verifying your code…');
      if (!result?.proof || !dialog.open || !form.isConnected) return;
      verified = result.proof;
      dialog.close();
    });
    recipient.textContent = email;
    dialog.showModal();
    send(email);
  });
}

function inquiryPage(selected) {
  return `${breadcrumb('Start a project')}<section class="container page-hero"><h1>Your next project <br>starts here.</h1><p>Tell us what you have in mind. Choose a division and share the details that matter.</p></section><div class="container contact-grid"><div class="form-card" id="inquiry-form-area"><h2>Tell us about your project.</h2><p>Fields marked * are required.</p><form id="inquiry-form"><div class="field-grid"><div class="field"><label for="inquiry-name">Full name *</label><input id="inquiry-name" name="name" autocomplete="name" required maxlength="100" placeholder="Your full name"></div><div class="field"><label for="inquiry-company">Company <small>(optional)</small></label><input id="inquiry-company" name="company" autocomplete="organization" maxlength="150" placeholder="Company or organization"></div><div class="field"><label for="inquiry-email">Email address *</label><input id="inquiry-email" name="email" type="email" autocomplete="email" required maxlength="200" placeholder="you@example.com"></div><div class="field"><label for="inquiry-phone">Mobile number <small>(optional)</small></label><input id="inquiry-phone" name="phone" type="tel" autocomplete="tel" maxlength="35" pattern="(?=(?:\\D*\\d){7})[+\\d\\(][\\d\\s\\(\\)\\-.]{5,34}" title="Use digits, for example 0917 123 4567" placeholder="+63"></div><div class="field"><label for="inquiry-division">Division *</label><select id="inquiry-division" name="division" required>${divisionOptions(getDivision(selected) ? selected : '')}</select></div><div class="field"><label for="inquiry-location">Project location *</label><input id="inquiry-location" name="location" required maxlength="200" placeholder="City / province"></div><div class="field full"><label for="inquiry-capacity">Size or required capacity <small>(optional)</small></label><input id="inquiry-capacity" name="capacity" maxlength="150" placeholder="e.g. 100 sq m, 10 kW, or number of units"></div><div class="field full"><label for="inquiry-requirements">Project requirements *</label><textarea id="inquiry-requirements" name="requirements" required minlength="10" maxlength="5000" placeholder="Tell us about your project, timeline, and any specific requirements."></textarea></div></div>${window.TechousePlatformMode ? `<div class="form-trap" aria-hidden="true"><label>Leave this field empty<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="form-note">Your details go only to the Techouse team, who use them to reply to this request.</p><p class="form-error" role="alert" hidden></p><div class="form-actions"><button class="button" type="submit">Send inquiry ${arrow}</button></div>` : `<p class="form-note">Demo only. This inquiry stays in your current browser and is not sent to Techouse. Use example details for the presentation.</p><div class="form-actions"><button class="button" type="submit">Save demo inquiry ${arrow}</button><small>No message will be sent.</small></div>`}</form></div><aside class="contact-aside"><h3>Prefer a direct conversation?</h3><p>Call or email the team directly.</p><div class="contact-item"><span>Email</span><a href="mailto:${esc(window.TechouseContent.contact().email)}">${esc(window.TechouseContent.contact().email)}</a></div><div class="contact-item"><span>Phone</span><a href="${window.TechouseContent.contact().tel}">${esc(window.TechouseContent.contact().phone)}</a></div><div class="contact-item"><span>Helpful to have ready</span><p>A project location, a short brief, and any available plans or site details.</p></div></aside></div>`;
}
function updatesPage() {
  const list = publishedPosts();
  return `${breadcrumb('Updates')}<section class="container page-hero"><h1>Ideas to build on<span class="pd-wide">.<br>News to move you forward.</span></h1><p class="pd-wide">Explore news from Techouse, project stories and ideas for the spaces you build and the energy you use.</p><p class="pd-phone">News from Techouse, project stories and ideas for your space.</p></section><section class="container all-updates"><div class="filter-buttons" aria-label="Filter updates"><button class="active" data-update-filter="all" aria-pressed="true">All updates</button>${divisions
    .filter((d) => list.some((p) => p.division === d.id))
    .map((d) => `<button data-update-filter="${d.id}" aria-pressed="false">${d.short}</button>`)
    .join(
      '',
    )}</div><div class="post-grid" id="updates-grid">${list.length ? list.map(postCard).join('') : '<div class="empty-state"><h3>More stories are on the way.</h3><p>Check back for news and ideas from Techouse. In the meantime, explore what’s possible for your next project.</p><a class="button small" href="/divisions">Explore our divisions</a></div>'}</div></section>${window.TechousePartner.promo('strip')}`;
}
function postPage(id) {
  const p = posts.find((x) => x.id === id && x.status === 'published');
  if (!p) return notFound();
  return `${breadcrumb('Updates')}<article class="container article"><a class="back-link" href="/updates">← Back to all updates</a><h1>${esc(p.title)}</h1><div class="post-meta"><span>${esc(category(p.division))}</span><span>${dateText(postDate(p))}</span>${p.sample ? '<span class="pill">Example content · not a company announcement</span>' : ''}</div><p class="article-lead">${esc(p.summary)}</p><img src="${coverURL(p.cover)}" alt="${esc(p.title)} cover image" width="1000" height="600"><div class="article-body">${String(
    p.body || '',
  )
    .split(/\n\s*\n/)
    .map((t) => `<p>${esc(t)}</p>`)
    .join(
      '',
    )}</div><p class="visual-note">Reference imagery only; not a Techouse project.</p></article>${cta('Have a project in mind?')}`;
}
// DEMO BACK OFFICE: presentation UI only. There is no authentication or production authorization.
function adminTop(title, description, action = '') {
  if (window.TechouseAdmin)
    return `<div class="admin-top"><div><h1>${title}</h1><p>${description}</p></div>${action}</div><div class="admin-disclosure">${officeIcon}<span>Secure workspace · Changes publish to the shared website.</span><a href="/admin#security">Account security</a></div>`;
  return `<div class="admin-top"><div><h1>${title}</h1><p>${description}</p></div>${action}</div><div class="admin-disclosure">${officeIcon}<span>Local workspace · Changes save in this browser only.</span></div>${!storageAvailable ? '<div class="save-error" role="alert">Browser storage is unavailable or contains unreadable data. Saving may fail; existing saved records will not be overwritten unless you save changes.</div>' : ''}`;
}
function adminTabs(active, className = 'admin-tabs') {
  const items = [
    ['dashboard', 'Overview', '/office', 'dashboard'],
    ['inquiries', 'Inquiries', '/office/inquiries', 'info'],
    ['calendar', 'Visit calendar', '/office/calendar', 'event_repeat'],
    ['traffic', 'Traffic & leads', '/office/traffic', 'polyline'],
    ['projects', 'Projects', '/office/projects', 'construction'],
    ['products', 'Solar products', '/office/products', 'solar_power'],
    ['customizer', 'Website & company info', '/office/customizer', 'build'],
    ['posts', 'Updates', '/office/posts', 'storefront'],
    ...(window.TechouseAdmin ? [['contact', 'Contact details', '/office/contact', 'call']] : []),
    ...(window.TechouseAdmin ? [['bug-report', 'Bug report', '/office/bug-report', 'info']] : []),
  ];
  const inMenu = className === 'office-menu-nav';
  const account =
    inMenu && window.TechouseAdmin
      ? `<div class="office-menu-account"><a class="office-menu-security" href="/admin#security" title="Account security">${window.TechouseIcons.icon('build', 'office-rail-icon')}<span class="office-rail-label">Account security</span></a><button class="office-signout" type="button" data-secure-signout title="Sign out">${window.TechouseIcons.icon('arrow_forward', 'office-rail-icon')}<span class="office-rail-label">Sign out</span></button></div>`
      : '';
  const toggle = inMenu
    ? `<button class="office-rail-toggle" type="button" aria-controls="office-section-nav">${window.TechouseIcons.icon('arrow_back')}<span class="office-rail-label">Collapse sidebar</span></button>`
    : '';
  return `<nav class="${className}"${inMenu ? ' id="office-section-nav"' : ''} aria-label="Back office sections">${toggle}${items
    .map(([id, label, path, icon]) => `<a href="#${path}" data-tab="${id}"${inMenu ? ` title="${esc(label)}"` : ''} class="${active === id ? 'active' : ''}"${active === id ? ' aria-current="page"' : ''}>${inMenu ? window.TechouseIcons.icon(icon, 'office-rail-icon') : ''}<span class="office-rail-label">${esc(label)}</span></a>`)
    .join('')}${account}</nav>`;
}

function postRow(p) {
  return `<div class="post-row"><div class="row-title"><strong>${esc(p.title)}</strong><small>${esc(category(p.division))}${p.sample ? ' · Example content' : ''}</small></div><span class="status ${p.status === 'draft' ? 'draft' : ''}">${p.status === 'published' ? 'Published' : 'Draft'}</span><span class="row-date">${dateText(p.updatedAt)}</span><div class="row-actions">${p.status === 'published' ? `<a href="/updates/${encodeURIComponent(p.id)}" aria-label="View ${esc(p.title)}">View</a>` : ''}<a href="#/office/edit/${encodeURIComponent(p.id)}" aria-label="Edit ${esc(p.title)}">Edit</a><button class="danger" data-delete-post="${esc(p.id)}" aria-label="Delete ${esc(p.title)}">Delete</button></div></div>`;
}
const OFFICE_GREETINGS = {
  earlyMorning: [
    'Rise and shine, {name} — the solar panels are already clocking in.',
    'Early bird catches the sunshine, {name}.',
    'Fresh coffee, fresh leads — morning, {name}.',
    'Sunlight’s up and so are you, {name}.',
    'Morning, {name} — let’s build something solid today.',
    'Top of the morning, {name}. Ready to power the day?',
  ],
  lateMorning: [
    'Good morning, {name} — peak sun hours are rolling in.',
    'Hey {name}, full wattage mode activated.',
    'Morning momentum looks good on you, {name}.',
    'Blueprints out, coffee topped up — welcome back, {name}.',
    'Bright skies ahead, {name}. Let’s see who reached out.',
    'Good morning, {name} — another day, another rooftop to power.',
  ],
  afternoon: [
    'Good afternoon, {name} — solar output is peaking right now.',
    'Hey {name}, hope lunch hit the spot.',
    'Midday check-in, {name} — everything’s humming along.',
    'Afternoon, {name}. Keep those kilowatts and inquiries flowing.',
    'Cruising through the afternoon, {name}.',
    'Sun’s high and the grid’s happy — welcome back, {name}.',
  ],
  evening: [
    'Good evening, {name} — switching over to battery power.',
    'Evening, {name}. Wrapping up strong today?',
    'Sunset check-in, {name} — let’s see how the site did today.',
    'Hey {name}, the panels are clocking out — take it easy.',
    'Golden hour greetings, {name}.',
    'Good evening, {name} — solid day’s work on the board.',
  ],
  lateNight: [
    'Burning the midnight oil, {name}?',
    'Night owl shift, {name} — running on backup batteries.',
    'Quiet hours, big ideas — welcome back, {name}.',
    'Still up, {name}? The website never sleeps either.',
    'Late-night command center, {name}. Don’t forget to rest.',
    'Hey {name}, even the sun’s asleep — quick check-in?',
  ],
};
const officeGreetingPick = Math.floor(Math.random() * 6);
function officeGreeting(name, hour) {
  const band =
    hour >= 5 && hour < 9
      ? 'earlyMorning'
      : hour >= 9 && hour < 12
        ? 'lateMorning'
        : hour >= 12 && hour < 17
          ? 'afternoon'
          : hour >= 17 && hour < 21
            ? 'evening'
            : 'lateNight';
  const pool = OFFICE_GREETINGS[band];
  const label = String(name || 'Techouse').trim() || 'Techouse';
  return pool[officeGreetingPick % pool.length].replaceAll('{name}', label);
}
window.TechouseGreetings = { bands: OFFICE_GREETINGS, pick: officeGreeting };
function adminDashboard() {
  const hour = Number(
    new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(new Date()),
  );
  const greeting = officeGreeting(window.TechouseAdmin?.name || 'Techouse', hour);
  const projects = window.TechouseContent.snapshot().projects;
  const published = projects.filter((p) => p.status === 'published').length;
  const tasks = [
    [
      'Inquiries',
      'Read new requests, set where each one stands and download them as a spreadsheet.',
      '/office/inquiries',
      'info',
    ],
    [
      'Traffic & leads',
      'See how many people visit, where they come from and which posts or ads bring inquiries.',
      '/office/traffic',
      'arrow_outward',
    ],
    [
      'Projects',
      `Add and publish project stories for all five divisions. ${published} published now.`,
      '/office/projects',
      'solar_power',
    ],
  ];
  return `<section class="container admin-shell office-dashboard" id="office-overview-live">${adminTop(greeting, 'Here’s what’s happening on your website this week.')}${adminTabs('dashboard')}<div class="office-dashboard-grid"><section class="office-recent-inquiries"><div class="office-section-heading"><h2>Latest inquiries</h2><a class="text-link" href="#/office/inquiries">All inquiries ${arrow}</a></div><div class="ix-latest"></div></section><div class="office-overview-stats office-stats-four"><a href="#/office/traffic"><span>Visitors, last 7 days</span><strong data-stat="visitors">…</strong><small data-stat="visitors-note"></small></a><a href="#/office/inquiries"><span>Inquiries, last 7 days</span><strong data-stat="recent">…</strong><small>Spam excluded</small></a><a href="#/office/inquiries"><span>Not opened yet</span><strong data-stat="awaiting">…</strong><small>Open to mark as seen</small></a><a href="#/office/projects"><span>Published projects</span><strong>${published}</strong><small>${posts.filter((p) => p.status === 'draft').length} draft updates</small></a></div></div>${window.TechouseAdmin ? '' : '<p class="office-delivery-note">Local workspace: inquiry counts cover demo requests saved in this browser.</p>'}<div class="office-tool-grid office-three-tasks">${tasks.map(([title, description, path, icon]) => `<article class="office-tool-card">${window.TechouseIcons.icon(icon)}<h2>${esc(title)}</h2><p>${description}</p><div class="office-task-actions"><a class="button outline" href="#${path}"><span class="office-task-action-label">Open ${esc(title.toLowerCase())}</span> ${arrow}</a></div></article>`).join('')}</div></section>`;
}
function adminPosts() {
  return `<section class="container admin-shell">${adminTop('Website posts', 'Create a post, choose a division, and publish it to Updates. You can edit or remove it at any time.', `<a class="button" href="#/office/new">+ Create a post</a>`)}${adminTabs('posts')}<div class="admin-tools"><div class="filter-buttons" aria-label="Filter posts"><button class="active" data-post-filter="all" aria-pressed="true">All posts (${posts.length})</button><button data-post-filter="published" aria-pressed="false">Published (${publishedPosts().length})</button><button data-post-filter="draft" aria-pressed="false">Drafts (${posts.filter((p) => p.status === 'draft').length})</button></div><input class="search-input" id="post-search" type="search" placeholder="Search posts…" aria-label="Search posts"></div><div class="post-table"><div class="table-heading"><span>Post</span><span>Status</span><span>Updated</span><span style="text-align:right">Actions</span></div><div id="post-rows">${
    posts.length
      ? [...posts]
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
          .map(postRow)
          .join('')
      : '<div class="empty-state"><h3>Your first update starts here.</h3><p>Create a post to add news to the website.</p><a class="button small" href="#/office/new">Create a post</a></div>'
  }</div></div></section>`;
}
function editorPage(id) {
  const p = id ? posts.find((x) => x.id === id) : null;
  if (id && !p) return notFound();
  const draft = p || {
    title: '',
    summary: '',
    body: '',
    division: 'general',
    cover: 'architecture.jpg',
    status: 'draft',
    sample: false,
  };
  return `<section class="container admin-shell"><a class="back-link" href="#/office/posts">← Back to posts</a><div style="height:24px"></div>${adminTop(p ? 'Edit website post' : 'Create a website post', 'Write in plain text, choose a cover, and save a draft or publish to the website.')}<form id="post-form" data-id="${esc(id || '')}"><div class="editor-layout"><div class="form-card"><div class="field"><label for="post-title">Post title *</label><input id="post-title" name="title" required maxlength="120" placeholder="Give your update a clear title" value="${esc(draft.title)}"></div><div class="field"><label for="post-summary">Short introduction *</label><textarea id="post-summary" name="summary" required maxlength="220" rows="3" placeholder="A short summary for the Updates page">${esc(draft.summary)}</textarea></div><div class="field"><label for="post-body">Post content *</label><textarea class="editor-body" id="post-body" name="body" required maxlength="12000" placeholder="Write your update here. Separate paragraphs with a blank line.">${esc(draft.body)}</textarea></div><div class="field"><label for="post-example">Content label</label><select id="post-example" name="sample"><option value="false" ${!draft.sample ? 'selected' : ''}>Regular post</option><option value="true" ${draft.sample ? 'selected' : ''}>Example / presentation content</option></select></div></div><aside class="editor-aside"><h3>Post settings</h3><div class="field"><label for="post-division">Division *</label><select id="post-division" name="division" required>${divisionOptions(draft.division, true)}</select></div><div class="field"><label for="post-date">Post date</label><input id="post-date" name="date" type="date" required value="${esc(manilaDay(draft.createdAt || Date.now()))}"><small>Shown with the post and in the homepage news.</small></div><div class="field"><label for="post-cover">Cover image</label><select id="post-cover" name="cover">${covers.map((name, i) => `<option value="${name}" ${draft.cover === name ? 'selected' : ''}>${['Architecture', 'Solar panels', 'Construction site', 'Building facade'][i]} · illustrative</option>`).join('')}</select></div><img class="editor-cover" id="cover-preview" src="${coverURL(draft.cover)}" alt="Selected illustrative cover"><button class="button" type="submit" name="action" value="published"${p?.status === 'published' ? ' data-leave-save-button' : ''}>${p?.status === 'published' ? 'Update published post' : 'Publish post'} ${arrow}</button><button class="button outline" type="submit" name="action" value="draft"${p?.status === 'published' ? '' : ' data-leave-save-button'}>Save as draft</button><p>Published posts appear in the website’s Updates section. A draft stays in this back office.<br><br>${window.TechouseAdmin ? 'Saved changes publish to the shared website.' : 'Changes save in this browser.'}</p></aside></div></form></section>`;
}
function adminInquiries() {
  return `<section class="container admin-shell office-wide">${adminTop('Inquiries', 'Every request sent from the website. Open one to contact the person, set its status and keep notes for the team.')}${adminTabs('inquiries')}<div id="office-inquiries" class="ix"></div></section>`;
}
function adminProducts() {
  return `<section class="container admin-shell office-wide">${adminTop('Solar products', 'The Skyworth panels, inverters and batteries on the solar equipment pages. Edit details, swap images and datasheets, set the order, or keep a product as a draft.')}${adminTabs('products')}<div id="office-products" class="ix"></div></section>`;
}
function adminTraffic() {
  return `<section class="container admin-shell office-wide">${adminTop('Traffic & leads', 'How many people visit, where they come from, and which sources turn into inquiries. Counted without cookies; staff visits are left out.', window.TechouseInsights.rangeControls())}${adminTabs('traffic')}<div id="office-traffic" class="ix"></div></section>`;
}
function adminContact() {
  const details = window.TechouseContent.contact();
  const fields = [
    ['email', 'Public email address', 'email', 254],
    ['phone', 'Phone and Viber number', 'tel', 40],
    ['address', 'Office address', 'text', 300],
    ['facebook', 'Facebook', 'url', 500],
    ['tiktok', 'TikTok', 'url', 500],
    ['linkedin', 'LinkedIn', 'url', 500],
  ];
  return `<section class="container admin-shell">${adminTop('Contact details', 'Update the public contact details shown across the website.')}${adminTabs('contact')}
    <form class="form-card office-contact-form" id="office-contact-form">
      ${(window.TechouseSettingsLock?.wrap || ((html) => html))(`<div class="field-grid">${fields.map(([key, label, type, limit]) => `<div class="field${key === 'address' ? ' full' : ''}"><label for="public-contact-${key}">${label}${type === 'url' ? ' <small>(optional)</small>' : ''}</label><input id="public-contact-${key}" name="${key}" type="${type}" maxlength="${limit}" value="${esc(details[key])}"${type === 'url' ? '' : ' required'}>${key === 'phone' ? '<small>Include the country code, for example +63. This number also powers the call and Viber QR codes.</small>' : key === 'address' ? '<small>The office map uses this address.</small>' : ''}</div>`).join('')}</div>
      <p>Leave a social link blank to remove it from the footer.</p>`, 'Contact details')}
      <button class="button" type="submit" data-sensitive-save${window.TechouseSettingsLock?.enabled() ? ' hidden' : ''}>Save contact details</button>
      <p class="office-bug-status" role="status"></p>
    </form>
  </section>`;
}
function adminBugReport() {
  return `<section class="container admin-shell">${adminTop('Bug report', 'Send a website issue directly to the developer.', '<button class="button outline small" type="button" data-bug-history-jump>Sent reports</button>')}${adminTabs('bug-report')}
    <div class="office-bug-layout">
      <form id="office-bug-report" class="form-card">
        <div class="office-bug-destination" data-bug-destination><span>Sending to</span> <strong>dex@dexite.dev</strong></div>
        <fieldset class="office-bug-fields">
          <div class="field"><label for="bug-title">Title</label><input id="bug-title" name="title" required maxlength="120" placeholder="Short summary of the issue"></div>
          <div class="field"><label for="bug-page">Page or screen <small>(optional)</small></label><input id="bug-page" name="page" maxlength="300" placeholder="e.g. Solar page, Inquiries, Projects"></div>
          <div class="field office-bug-details"><label for="bug-actual">What happened?</label><textarea id="bug-actual" name="actual" rows="4" required maxlength="2000" placeholder="Describe what went wrong and what you were doing."></textarea></div>
          <div class="office-bug-submit"><div class="field"><label for="bug-attachment">Screenshot or file <small>(optional)</small></label><input id="bug-attachment" name="attachment" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" aria-describedby="bug-file-help"><small id="bug-file-help">One PNG, JPEG, WebP or PDF, up to 2 MB.</small></div>
          <button class="button" type="submit">Send bug report ${arrow}</button></div>
        </fieldset>
        <p class="office-bug-status" role="status"></p>
      </form>
    </div>
    <section class="office-bug-history" id="office-bug-history" tabindex="-1">
      <h2>Sent reports</h2>
      <p data-bug-history-status role="status"></p>
      <div data-bug-history-list></div>
      <button class="button outline small" type="button" data-bug-history-more hidden>Load older reports</button>
    </section>
  </section>`;
}
const divisionClosed = (id) => Boolean(id && window.TechouseContent?.isClosed?.(id));
function comingSoon(id) {
  const d = getDivision(id);
  return `${breadcrumb(d.short)}<section class="container page-hero division-coming-soon"><h1>${esc(d.short)}<br>is coming soon.</h1><img class="coming-soon-photo pd-phone" src="${esc(divisionImage(id).src)}" alt=""><p>We’re preparing this page. If you already have a property or project in mind, tell us about it and we’ll start the conversation.</p><div class="division-coming-soon-actions"><a class="button" href="/inquiry?division=${esc(id)}">Send an inquiry ${arrow}</a><a class="text-link" href="/divisions">See all divisions ${arrow}</a></div></section>`;
}
// Links into a closed division page stay visible; choosing one explains instead of navigating.
const linkedDivision = (link) => link?.getAttribute('href').match(/^\/divisions\/([a-z-]+)/)?.[1];
function markClosedLinks(root = document) {
  root.querySelectorAll('a[href^="/divisions/"]').forEach((link) => {
    const id = linkedDivision(link);
    if (divisionClosed(id)) link.setAttribute('aria-disabled', 'true');
    else link.removeAttribute('aria-disabled');
  });
}
document.addEventListener(
  'click',
  (event) => {
    const link = event.target.closest?.('a[href^="/divisions/"]');
    const id = linkedDivision(link);
    if (!link || !divisionClosed(id)) return;
    event.preventDefault();
    event.stopPropagation();
    showToast(`${getDivision(id)?.short || 'This division'} is coming soon.`);
  },
  true,
);
function notFound() {
  return `<div class="container not-found"><h1>Let’s find your next step.</h1><p>This page or post is not available. Drafts appear only in the back office.</p><a class="button" href="/">Return home ${arrow}</a></div>`;
}
let activePostFilter = 'all';
// RENDER LIFECYCLE: select a template, inject it, then mount module interactions in dependency order.
function render() {
  const route = routeInfo();
  const { params } = route;
  const publicOfficeRoute = window.TechousePlatformMode && !window.TechouseAdmin &&
    /^\/office(?:\/|$)/.test(route.path);
  if (publicOfficeRoute && !window.TechouseOfficeSeparate) {
    location.replace('/admin');
    return;
  }
  const path = publicOfficeRoute ? '/not-found' : route.path;
  if (path === '/inquiry' && params.get('topic') === 'partnership') {
    TechouseRouter.go('/partnership/apply', { replace: true });
    return;
  }
  const returningHome = path === '/' && render.previousPath && render.previousPath !== '/';
  if (window.TechousePlatformMode && !window.TechouseBoot) {
    $('#main').textContent =
      'Website content is temporarily unavailable. Please reload in a moment.';
    return;
  }
  render.previousPath = path;
  // A division page staff closed in the back office shows a short "coming soon" page instead.
  const closedId =
    divisionClosed(path.split('/')[2]) && path.startsWith('/divisions/') ? path.split('/')[2] : '';
  window.TechouseBanner.destroy();
  if (path !== '/') window.TechouseDivisions.clearPreviousPage();
  document.body.classList.toggle('office-page', path === '/office' || path.startsWith('/office/'));
  if (returningHome) window.TechouseDivisions.preservePreviousPage();
  document.body.classList.toggle(
    'division-page',
    path === '/partnership' ||
      (path.startsWith('/divisions/') &&
        !closedId &&
        !path.startsWith('/divisions/solar/products/') &&
        !/^\/divisions\/[a-z-]+\/projects\//.test(path)),
  );
  document.body.classList.toggle('landing', path === '/');
  document.body.classList.toggle(
    'division-content-page',
    (path.startsWith('/divisions/') && !closedId) || path === '/partnership',
  );
  document.body.classList.toggle('partner-apply-page', path === '/partnership/apply');
  activePostFilter = 'all';
  document.body.classList.toggle('inquiry-page', path === '/inquiry');
  document.body.classList.remove(
    'has-saved-inquiry',
    'inquiry-overview',
    'inquiry-details',
    'inquiry-new-request',
    'inquiry-inline-details',
  );
  renderHeader(path);
  renderFooter(path);
  if (path === '/inquiry')
    document
      .querySelectorAll('#header a[href^="/inquiry"], #footer a[href^="/inquiry"]')
      .forEach((link) => link.remove());
  let html;
  const siteTitle = 'Techouse Construction';
  let title = siteTitle;
  if (path === '/') html = window.TechouseBanner.html(divisions, elevatorArt, arrow);
  else if (path === '/divisions') {
    title = 'Our divisions';
    html = `${breadcrumb('Our divisions')}<section class="container page-hero divisions-introduction"><div><h1>What are you<br>building next?</h1></div><p>A lower electricity bill. A new space. A building brought to life. Explore our five divisions and find the right place to begin.</p></section>${window.TechousePartner.promo('directory')}${divisionDirectory()}${cta()}`;
  } else if (closedId) {
    title = (getDivision(closedId)?.name || 'Division') + ' · Coming soon';
    html = comingSoon(closedId);
  } else if (/^\/divisions\/[a-z-]+\/projects\//.test(path)) {
    // A project opens over its division page as a dialog.
    const owner = divisions.some((d) => d.id === path.split('/')[2]) ? path.split('/')[2] : 'solar';
    title = 'Project portfolio';
    html = divisionPage(owner);
  } else if (path.startsWith('/divisions/solar/products/')) {
    const kind = path.split('/')[4];
    title =
      'Skyworth ' +
      ({ panels: 'Solar panels', inverters: 'Inverters', batteries: 'Battery storage' }[kind] ||
        'Products');
    html = window.TechouseCatalogue.page(kind);
  } else if (path.startsWith('/divisions/')) {
    const id = path.split('/')[2];
    title = getDivision(id)?.name || 'Page unavailable';
    html = divisionPage(id);
  } else if (path === '/partnership') {
    title = 'Be a partner';
    html = window.TechousePartner.page();
  } else if (path === '/partnership/apply') {
    title = 'Apply to be a partner';
    html = window.TechousePartner.applyPage();
  } else if (path === '/about') {
    title = 'About Techouse';
    html = about();
  } else if (path === '/inquiry') {
    title = 'Start a project';
    html = inquiryPage(params.get('division'));
  } else if (path === '/updates') {
    title = 'Updates';
    html = updatesPage();
  } else if (path.startsWith('/updates/')) {
    const id = decodeSegment(path.split('/')[2]);
    title = posts.find((x) => x.id === id)?.title || 'Update unavailable';
    html = postPage(id);
  } else if (path === '/office') {
    title = 'Overview · Back office';
    html = adminDashboard();
  } else if (path === '/office/posts') {
    title = 'Website posts · Back office';
    html = adminPosts();
  } else if (path === '/office/customizer') {
    title = 'Website & company info · Back office';
    html = window.TechouseContent.page(
      window.TechouseBanner.html(divisions, elevatorArt, arrow),
      about(),
      adminTop,
      adminTabs,
    );
  } else if (path === '/office/projects') {
    title = 'Project stories · Back office';
    html = window.TechouseContent.projectsPage(adminTop, adminTabs);
  } else if (path === '/office/new') {
    title = 'Create a post · Back office';
    html = editorPage();
  } else if (path.startsWith('/office/edit/')) {
    title = 'Edit a post · Back office';
    html = editorPage(decodeSegment(path.split('/')[3]));
  } else if (path === '/office/inquiries') {
    title = 'Inquiries · Back office';
    html = adminInquiries();
  } else if (path === '/office/contact' && window.TechouseAdmin) {
    title = 'Contact details · Back office';
    html = adminContact();
  } else if (path === '/office/bug-report' && window.TechouseAdmin) {
    title = 'Bug report · Back office';
    html = adminBugReport();
  } else if (path === '/office/calendar') {
    title = 'Visit calendar · Back office';
    html = `<section class="container admin-shell office-wide">${adminTop('Visit calendar', 'Review pending requests and approved site visits in Philippine time.')}${adminTabs('calendar')}<div id="office-visit-calendar" class="ix"></div></section>`;
  } else if (path === '/office/products') {
    title = 'Solar products · Back office';
    html = adminProducts();
  } else if (path === '/office/traffic') {
    title = 'Traffic & leads · Back office';
    html = adminTraffic();
  } else {
    title = 'Page unavailable';
    html = notFound();
  }
  $('#main').innerHTML = html;
  window.TechouseContent?.apply(path);
  // "Back to project examples" returns to a division's projects section (Solar handles its own).
  if (
    /^\/divisions\/[a-z-]+$/.test(path) &&
    path !== '/divisions/solar' &&
    params.get('section') === 'projects'
  )
    requestAnimationFrame(() =>
      document.querySelector('#projects')?.scrollIntoView({ behavior: 'instant' }),
    );
  markClosedLinks();
  if (path === '/') window.TechouseBanner.mount(returningHome);
  window.TechouseDivisions.mount();
  // Prefabrication's 3D standard module (no-op on other pages).
  window.TechouseModule3D?.mount(document.querySelector('[data-module-3d]'));
  window.TechouseSolar?.prefill();
  // Solar inquiries: optional property pin and roof outline under the location field.
  if (path === '/inquiry')
    window.TechousePropertyPin?.mount(document.querySelector('#inquiry-form'));
  // Roof type (Solar) and elevator questions (Elevators) on the inquiry form; the Elevators page planner.
  if (path === '/inquiry')
    window.TechouseInquiryDetails?.mount(document.querySelector('#inquiry-form'));
  // Phones: the inquiry form in three short steps, like the partner application.
  if (path === '/inquiry') window.TechouseInquirySteps?.mount(document.querySelector('#inquiry-form'));
  window.TechouseElevators?.mount();
  if (path === '/inquiry') mountInquiryHistory();
  window.TechouseReadability?.mount();
  window.TechouseExperience?.mount();
  window.TechouseSolarExtras?.mount();
  // Phones: the full-screen, one-question-at-a-time savings calculator.
  window.TechouseSolarApp?.mount();
  window.TechouseOfficeUI?.mount();
  window.TechouseStaffHelper?.mount();
  window.TechousePartner.mount(path);
  if (path.startsWith('/office')) window.TechouseInsights?.mount(path, { posts, divisions });
  if (path === '/office/products') window.TechouseProducts?.mount();
  syncInquiryCta();
  if (
    path === '/inquiry' &&
    params.get('division') === 'construction' &&
    ['residential', 'commercial', 'industrial'].includes(params.get('project'))
  ) {
    const form = document.querySelector('#inquiry-form');
    if (form)
      form.elements.requirements.value = `I would like to discuss a ${params.get('project')} construction project.\n\nIntended use:\nApproximate floor area:\nAvailable plans:\nTarget schedule:\nBudget range:\n`;
  }
  const listing = !path.startsWith('/office') && !closedId && window.TechousePageMeta?.lookup(path, {
    referralCommission: window.TechouseContent.commission(),
  });
  document.title = listing
    ? listing.title
    : path === '/'
      ? siteTitle
      : path.startsWith('/office')
        ? `${title} · Techouse`
        : `${title} · ${siteTitle}`;
  // Keep the search description and canonical address in step with the page on screen.
  if (listing) document.querySelector('meta[name="description"]')?.setAttribute('content', listing.description);
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical && !path.startsWith('/office'))
    canonical.href = new URL(path === '/not-found' ? '/' : path, canonical.href).href;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (path.startsWith('/divisions/solar/products/')) window.TechouseCatalogue.revealBanner();
  if (/^\/divisions\/[a-z-]+\/projects\//.test(path))
    window.TechousePortfolio.openProject(path.split('/')[4] || '');
}
function decodeSegment(value = '') {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}
function filterPosts() {
  const query = ($('#post-search')?.value || '').toLowerCase();
  const matching = [...posts]
    .filter(
      (p) =>
        (activePostFilter === 'all' || p.status === activePostFilter) &&
        `${p.title} ${p.summary} ${category(p.division)}`.toLowerCase().includes(query),
    )
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  $('#post-rows').innerHTML = matching.length
    ? matching.map(postRow).join('')
    : '<div class="empty-state"><h3>No matching posts.</h3><p>Try another search or filter.</p></div>';
}
function openModal(html) {
  const modal = $('#modal');
  modal.innerHTML = `<button class="modal-close" type="button" aria-label="Close dialog">×</button>${html}`;
  modal.showModal();
}
function confirmDelete(id) {
  const item = posts.find((x) => x.id === id);
  if (!item) return;
  const where = window.TechouseAdmin
    ? 'It will be removed from the shared website content.'
    : 'It will be removed from this browser’s sample.';
  openModal(
    `<h2 id="modal-title">Delete this post?</h2><p>${esc(item.title)}: ${where}${item.status === 'published' ? ' It will also disappear from the website’s Updates section.' : ''}</p><div class="modal-actions"><button class="button outline" data-close-modal>Keep post</button><button class="button ix-danger" id="confirm-delete">Delete post</button></div>`,
  );
  $('#confirm-delete').addEventListener(
    'click',
    async () => {
      const next = posts.filter((x) => x.id !== id);
      if (!(await saveStore(postKey, next))) return;
      posts = next;
      $('#modal').close();
      render();
      showToast('Post deleted.');
    },
    { once: true },
  );
}
// Ask before starting another request, without losing the estimate captured by the form handler.
function promptExistingInquiry(link, count) {
  if (document.querySelector('#repeat-inquiry-dialog')) return;
  const opener = link;
  const target = new URLSearchParams(link.getAttribute('href').split('?')[1]);
  const existingParams = new URLSearchParams(target);
  existingParams.delete('new');
  target.set('new', '1');
  const newDestination = '/inquiry?' + target.toString();
  const existingDestination =
    '/inquiry' + (existingParams.size ? '?' + existingParams.toString() : '');
  const dialog = document.createElement('dialog');
  dialog.id = 'repeat-inquiry-dialog';
  dialog.setAttribute('aria-labelledby', 'repeat-inquiry-title');
  dialog.setAttribute('aria-describedby', 'repeat-inquiry-description');
  dialog.innerHTML = `<h2 id="repeat-inquiry-title">You already have ${count === 1 ? 'an inquiry' : count + ' inquiries'} saved.</h2><p id="repeat-inquiry-description">Would you like to start another request, or take a look at the ${count === 1 ? 'one you have' : 'ones you have'}?</p><p class="repeat-inquiry-demo">${inquiries.every((q) => q.token) ? 'Your earlier requests have already reached the team.' : 'Demo requests are saved in this browser. They have not been sent to Techouse.'}</p><div class="repeat-inquiry-actions"><button class="button" type="button" data-existing-action="continue">Continue with a new inquiry ${arrow}</button><button class="button outline" type="button" data-existing-action="view">View my inquiries ${arrow}</button><button class="repeat-inquiry-cancel" type="button" data-existing-action="cancel" autofocus>Cancel · stay here</button></div>`;
  document.body.append(dialog);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let leaving = false;
  async function finish(destination) {
    if (leaving) return;
    leaving = true;
    dialog.classList.add('is-leaving');
    if (!reduce && dialog.open)
      await dialog
        .animate(
          [
            { opacity: 1, transform: 'translateY(0)' },
            { opacity: 0, transform: 'translateY(8px)' },
          ],
          { duration: 160, easing: 'ease-in' },
        )
        .finished.catch(() => {});
    dialog.close();
    if (destination) {
      if (TechouseRouter.current() === destination) render();
      else TechouseRouter.go(destination);
    }
  }
  dialog.addEventListener('click', (event) => {
    const action = event.target.closest('[data-existing-action]')?.dataset.existingAction;
    if (action)
      finish(
        action === 'continue' ? newDestination : action === 'view' ? existingDestination : null,
      );
    else if (event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      )
        finish();
    }
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish();
  });
  dialog.addEventListener(
    'close',
    () => {
      document.documentElement.classList.remove('inquiry-prompt-open');
      dialog.remove();
      if (opener.isConnected) opener.focus({ preventScroll: true });
    },
    { once: true },
  );
  document.documentElement.classList.add('inquiry-prompt-open');
  dialog.showModal();
  if (!reduce)
    dialog.animate(
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' },
    );
}
document.addEventListener(
  'click',
  (event) => {
    const link = event.target.closest('a[href]');
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      link.target === '_blank' ||
      link.hasAttribute('download')
    )
      return;
    const href = link.getAttribute('href');
    if (!/^\/inquiry(?:\?|$)/.test(href)) return;
    const count = Array.isArray(inquiries)
      ? inquiries.filter((q) => q && typeof q.id === 'string' && !isPartnerApplication(q)).length
      : 0;
    if (!count) return;
    // Capture prevents route-transition handlers from navigating; the target form still captures its estimate.
    event.preventDefault();
    if (link.id === 'solar-estimate-inquiry' && !link.closest('form').checkValidity()) {
      link.closest('form').reportValidity();
      return;
    }
    promptExistingInquiry(link, count);
  },
  { capture: true },
);

function setPublicMenu(button, open) {
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  $('#site-nav')?.classList.toggle('open', open);
}

// DELEGATED EVENTS: handlers stay attached while route-specific markup is replaced.
document.addEventListener('click', (event) => {
  if (event.target.closest('.skip-link')) {
    event.preventDefault();
    $('#main').focus();
    $('#main').scrollIntoView({ block: 'start' });
    return;
  }
  const menu = event.target.closest('.menu-button');
  if (menu) {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    setPublicMenu(menu, open);
    if (open && menu.closest('.nav-menu-desktop') && matchMedia('(min-width: 901px)').matches)
      $('#site-nav a')?.focus({ preventScroll: true });
    return;
  }
  const openMenu = $('.nav-menu-desktop .menu-button[aria-expanded="true"]');
  if (openMenu && matchMedia('(min-width: 901px)').matches &&
      (!event.target.closest('#site-nav') || event.target.closest('#site-nav a'))) {
    setPublicMenu(openMenu, false);
    if (event.target.closest('#site-nav a')) openMenu.focus({ preventScroll: true });
  }
  const deletePost = event.target.closest('[data-delete-post]');
  if (deletePost) {
    confirmDelete(deletePost.dataset.deletePost);
    return;
  }
  if (event.target.closest('[data-close-modal],.modal-close')) {
    $('#modal').close();
    return;
  }
  const postFilter = event.target.closest('[data-post-filter]');
  if (postFilter) {
    activePostFilter = postFilter.dataset.postFilter;
    document.querySelectorAll('[data-post-filter]').forEach((b) => {
      b.classList.toggle('active', b === postFilter);
      b.setAttribute('aria-pressed', String(b === postFilter));
    });
    filterPosts();
    return;
  }
  const updateFilter = event.target.closest('[data-update-filter]');
  if (updateFilter) {
    document.querySelectorAll('[data-update-filter]').forEach((b) => {
      b.classList.toggle('active', b === updateFilter);
      b.setAttribute('aria-pressed', String(b === updateFilter));
    });
    const list = publishedPosts().filter(
      (p) =>
        updateFilter.dataset.updateFilter === 'all' ||
        p.division === updateFilter.dataset.updateFilter,
    );
    $('#updates-grid').innerHTML =
      list.map(postCard).join('') ||
      '<div class="empty-state"><p>No updates in this division yet.</p></div>';
  }
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'post-search') filterPosts();
});
document.addEventListener('change', (event) => {
  if (event.target.id === 'post-cover') $('#cover-preview').src = coverURL(event.target.value);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    const b = $('.menu-button[aria-expanded="true"]');
    if (b) {
      setPublicMenu(b, false);
      if (b.closest('.nav-menu-desktop') && matchMedia('(min-width: 901px)').matches)
        b.focus({ preventScroll: true });
    }
  }
});
// DEMO SAVES: form validation happens here, but records stay in localStorage and no email is sent.
document.addEventListener('submit', async (event) => {
  if (event.target.id === 'post-form') {
    event.preventDefault();
    const form = event.target;
    if (!form.reportValidity()) return;
    const f = new FormData(form);
    const title = String(f.get('title') || '').trim(),
      summary = String(f.get('summary') || '').trim(),
      body = String(f.get('body') || '').trim();
    if (!title || !summary || !body) {
      showToast('Add a title, introduction, and post content.');
      return;
    }
    const id = form.dataset.id;
    const previous = posts.find((x) => x.id === id);
    const status = event.submitter?.value === 'published' ? 'published' : 'draft';
    const now = new Date().toISOString();
    const day = String(f.get('date') || '');
    const created = previous?.createdAt || now;
    const post = {
      id: previous?.id || uid('post'),
      title,
      summary,
      body,
      division: f.get('division'),
      cover: f.get('cover'),
      status,
      sample: f.get('sample') === 'true',
      // Keep the stored time when the date is unchanged; a new date is noon in Manila.
      createdAt:
        /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== manilaDay(created)
          ? `${day}T12:00:00+08:00`
          : created,
      updatedAt: now,
    };
    const next = previous ? posts.map((p) => (p.id === id ? post : p)) : [post, ...posts];
    if (!(await saveStore(postKey, next))) return;
    posts = next;
    window.TechouseLeaveGuard?.markSaved(form);
    TechouseRouter.go('/office/posts');
    showToast(
      status === 'published' ? 'Post published. It is now visible in Updates.' : 'Draft saved.',
    );
  }
  if (event.target.id === 'inquiry-form') {
    event.preventDefault();
    const form = event.target;
    if (pendingInquirySubmissions.has(form) || !form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    for (const k of Object.keys(data)) data[k] = String(data[k]).trim();
    if (!data.name || !data.location || data.requirements.length < 10) {
      showToast('Add your name, location, and at least 10 characters of project details.');
      return;
    }
    let emailProof;
    if (window.TechousePlatformMode && window.TechouseInquiryOtp) {
      const cached = verifiedInquiryEmails.get(form);
      if (cached?.email === data.email.toLowerCase() && cached.expiresAt > Date.now()) {
        emailProof = cached.proof;
      } else {
        pendingInquirySubmissions.add(form);
        try {
          emailProof = await verifyInquiryEmail(form, data.email.toLowerCase());
        } finally {
          pendingInquirySubmissions.delete(form);
        }
        if (!emailProof || !form.isConnected) return;
        data.email = form.elements.email.value;
        verifiedInquiryEmails.set(form, {
          email: data.email.toLowerCase(),
          proof: emailProof,
          expiresAt: Date.now() + 30 * 60 * 1000,
        });
      }
    }
    let ticketEmailed;
    const solarSavings = data.division === 'solar' ? Number(form.dataset.solarSavings) : NaN;
    const trap = data.website;
    delete data.website;
    // Division questions (roof type, elevator details) travel as one validated object.
    for (const k of Object.keys(data)) if (k.startsWith('detail-')) delete data[k];
    const details = window.TechouseInquiryDetails?.value(form);
    const answers = {
      ...data,
      ...(data.division === 'solar' && form.dataset.solarSector
        ? { solarSector: form.dataset.solarSector }
        : {}),
      ...(Number.isFinite(solarSavings) && solarSavings > 0 ? { solarSavings } : {}),
      ...(window.TechousePropertyPin?.value(form)
        ? { site: window.TechousePropertyPin.value(form) }
        : {}),
      ...(details ? { details } : {}),
    };
    const q = {
      ...answers,
      id: uid('DEMO').toUpperCase(),
      createdAt: new Date().toISOString(),
    };
    // Hosted site: the request goes to the shared database first; the visitor keeps a copy here.
    if (window.TechousePlatformMode) {
      const submit = form.querySelector('[type="submit"]'),
        error = form.querySelector('.form-error');
      pendingInquirySubmissions.add(form);
      submit.disabled = true;
      error.hidden = true;
      submit.dataset.label ||= submit.innerHTML;
      submit.textContent = 'Sending…';
      try {
        const response = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...q,
            key: submissionKey(answers),
            website: trap || '',
            ...(emailProof ? { emailProof } : {}),
            attribution: window.TechouseAnalytics?.attribution() || undefined,
          }),
        });
        const value = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 403) verifiedInquiryEmails.delete(form);
          throw Error(
            value.error ||
              'We could not send your inquiry. Please try again, or call or email the team.',
          );
        }
        requireReference(value);
        verifiedInquiryEmails.delete(form);
        ticketEmailed = value.ticketEmailed;
        Object.assign(q, { id: value.id, createdAt: value.createdAt, token: value.token });
      } catch (failure) {
        error.textContent =
          failure instanceof TypeError
            ? 'We could not reach the server. Check your connection and try again, or call or email the team.'
            : failure.message;
        error.hidden = false;
        error.scrollIntoView({ block: 'center', behavior: 'instant' });
        return;
      } finally {
        submit.disabled = false;
        submit.innerHTML = submit.dataset.label;
        pendingInquirySubmissions.delete(form);
      }
    }
    if (!(await keepInquiry(q))) return;
    window.TechouseInquiryDetails?.clear();
    const inquiryParams = new URLSearchParams(TechouseRouter.current().split('?')[1]);
    inquiryParams.delete('new');
    TechouseRouter.replace(
      '/inquiry' + (inquiryParams.size ? '?' + inquiryParams.toString() : ''),
    );
    window.TechouseVisits?.setInquiry(q);
    const button = (
      event.submitter || form.querySelector('[type="submit"]')
    ).getBoundingClientRect();
    const origin = { x: button.left + button.width / 2, y: button.top + button.height / 2 };
    const showConfirmation = () => {
      $('#inquiry-form-area').innerHTML = q.token
        ? `<div class="success" tabindex="-1"><div class="success-icon" aria-hidden="true">✓</div><h2>Your inquiry has been sent.</h2><p>The Techouse team has your request and will contact you using the details you gave.</p><p><strong>Reference</strong><br><code>${esc(q.id)}</code></p><p>Keep this reference if you call us.</p><p><a class="text-link" href="/divisions">Continue exploring ${arrow}</a></p></div>`
        : `<div class="success" tabindex="-1"><div class="success-icon" aria-hidden="true">✓</div><h2>Your demo inquiry is saved.</h2><p>Your request details are saved on this browser only.</p><p><strong>Demo reference</strong><br><code>${esc(q.id)}</code></p><p>No email was sent. Techouse has not received this inquiry.</p><p><a class="text-link" href="/divisions">Continue exploring ${arrow}</a></p></div>`;
      if (data.division === 'solar' && window.TechouseSolarExtras) {
        $('.success').innerHTML = window.TechouseSolarExtras.confirmationMarkup(
          q.solarSavings,
          esc(q.id),
        );
      }
      if (typeof ticketEmailed === 'boolean') {
        const receipt = document.createElement('p');
        receipt.textContent = ticketEmailed
          ? 'A copy of your ticket was sent to your email.'
          : 'Your inquiry was saved. We could not email the ticket, so keep the reference shown here.';
        $('.success').append(receipt);
      }
      $('.success').focus({ preventScroll: true });
      $('.success').scrollIntoView({ block: 'center', behavior: 'instant' });
      window.TechouseSolarExtras?.afterInquiry(data.division, q.solarSavings, esc(q.id));
      mountInquiryHistory(false);
      document.querySelector('#saved-inquiry-history').hidden = true;
      document.body.classList.remove('inquiry-new-request');
      document.body.classList.add('inquiry-details');
      ensureInquiryBack().hidden = false;
    };
    if (data.division === 'solar' && window.TechouseSolarExtras) {
      window.TechouseSolarExtras.revealConfirmation(showConfirmation, origin);
    } else showConfirmation();
  }
});
// NAVIGATION: close any dialog and rebuild the page when the URL fragment changes.
window.addEventListener('hashchange', () => {
  document.querySelector('#repeat-inquiry-dialog')?.close();
  if ($('#modal').open) $('#modal').close();
  render();
  $('#main').focus({ preventScroll: true });
});
window.addEventListener('storage', (event) => {
  if (event.key === postKey) posts = readStore(postKey, seeds);
  if (event.key === inquiryKey) inquiries = readStore(inquiryKey, []);
  // Another tab must not replace an active visit form or repeat-inquiry decision.
  if (
    !$('#post-form') &&
    !$('#inquiry-form') &&
    !$('#website-customizer') &&
    !$('#project-editor') &&
    !$('.visit-card') &&
    !$('#repeat-inquiry-dialog[open]')
  )
    render();
});
if (window.TechouseContent.previewFrame) window.TechouseContent.startPreview(render);
else render();
