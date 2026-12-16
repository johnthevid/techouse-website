/**
 * Search listing for each public page: its title, description and place in the breadcrumb trail.
 * The server writes these into the HTML it sends (platform/worker.mjs) and app.js keeps them in
 * step as visitors move between pages. Pages not listed here (single updates, project stories)
 * get their title from the page itself.
 */
(() => {
  const brand = 'Techouse Construction';
  const pages = {
    '/': {
      title: `${brand} · Solar, construction and prefabrication in the Philippines`,
      description:
        'Techouse Construction provides construction, solar energy, prefabricated buildings, real estate development, and elevator engineering services in the Philippines.',
    },
    '/divisions': {
      name: 'Our divisions',
      description:
        'Explore the five Techouse divisions: solar energy, construction, prefabrication, real estate development and elevator engineering.',
    },
    '/divisions/solar': {
      name: 'Solar energy solutions',
      parent: '/divisions',
      description:
        'Estimate your solar savings, compare Skyworth panels, inverters and batteries, and see solar projects by Techouse in the Philippines.',
    },
    '/divisions/construction': {
      name: 'Construction',
      parent: '/divisions',
      description:
        'Residential, commercial and industrial construction. Tell Techouse about the building you have in mind, your site and your schedule.',
    },
    '/divisions/prefabrication': {
      name: 'Prefabrication',
      parent: '/divisions',
      description:
        'Prefabricated and modular buildings from Techouse. Explore the standard module and discuss the space you need.',
    },
    '/divisions/development': {
      name: 'Real estate development',
      parent: '/divisions',
      description:
        'Share your property concept, location and development goals with the Techouse real estate development team.',
    },
    '/divisions/elevators': {
      name: 'Elevator engineering',
      parent: '/divisions',
      description:
        'Plan an elevator for a new or existing building and send your requirements to the Techouse elevator engineering team.',
    },
    '/divisions/solar/products/panels': {
      name: 'Skyworth solar panels',
      parent: '/divisions/solar',
      description: 'Skyworth solar panel models available through Techouse, with datasheets for each range.',
    },
    '/divisions/solar/products/inverters': {
      name: 'Skyworth inverters',
      parent: '/divisions/solar',
      description: 'Skyworth on-grid and hybrid inverters available through Techouse, with datasheets for each range.',
    },
    '/divisions/solar/products/batteries': {
      name: 'Skyworth battery storage',
      parent: '/divisions/solar',
      description: 'Skyworth residential and commercial battery storage available through Techouse, with datasheets.',
    },
    '/about': {
      name: 'About Techouse',
      description:
        'Who Techouse Construction is and how its solar, construction, prefabrication, development and elevator teams work together.',
    },
    '/updates': {
      name: 'News and updates',
      description: 'News and project updates from Techouse Construction.',
    },
    '/partnership': {
      name: 'Refer & earn 3% · Be a partner',
      description:
        'Know a home or business ready for solar? Introduce them to Techouse and earn 3% of every closed, signed and paid solar project.',
    },
    '/partnership/apply': {
      name: 'Apply to be a partner',
      parent: '/partnership',
      description: 'Apply to the Techouse solar referral partner program and earn 3% on every paid project you bring in.',
    },
    '/inquiry': {
      name: 'Start a project · Request a quote',
      description:
        'Tell Techouse about your solar, construction, prefabrication, development or elevator project and get a quote.',
    },
  };
  const normal = (path) => String(path || '/').split('?')[0].replace(/\/+$/, '') || '/';
  function lookup(path) {
    const key = normal(path);
    const page = pages[key];
    if (!page) return null;
    const title = page.title || `${page.name} · ${brand}`;
    const trail = [];
    for (let at = key; at && at !== '/'; at = pages[at]?.parent) trail.unshift({ path: at, name: pages[at].name });
    return { path: key, title, description: page.description, trail };
  }
  // Pages listed in sitemap.xml; division pages are left out while staff keep them closed.
  const sitemap = Object.keys(pages);
  globalThis.TechousePageMeta = { brand, lookup, sitemap };
})();
