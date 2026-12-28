/** Back office: stored inquiries (manage and follow up) and the Traffic & leads report.
 * Signed-in staff read the shared database; the local prototype reads this browser's demo records.
 */
window.TechouseInsights = (() => {
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const icon = (name) => window.TechouseIcons.icon(name);
  const live = () => !!window.TechouseAdmin;
  const localKey = 'techouse.sample.inquiries.v1';
  const statuses = [
    ['new', 'New'],
    ['contacted', 'Contacted'],
    ['qualified', 'Qualified'],
    ['won', 'Won'],
    ['closed', 'Closed'],
    ['spam', 'Spam'],
  ];
  const statusName = (id) => statuses.find(([s]) => s === id)?.[1] || 'New';
  const divisionNames = {
    solar: 'Solar energy',
    construction: 'Construction',
    prefabrication: 'Prefabrication',
    development: 'Real estate development',
    elevators: 'Elevator engineering',
  };
  // Partner applications (Be a partner page) share the inbox with project inquiries.
  const isPartner = (q) => q.topic === 'partnership';
  const kind = (q) =>
    isPartner(q) ? 'Partner application' : divisionNames[q.division] || 'Project';
  const number = new Intl.NumberFormat('en-PH');
  const peso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  const manila = (options) =>
    new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', ...options });
  const shortDate = manila({ month: 'short', day: 'numeric' });
  const fullDate = manila({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const dateTime = manila({
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const clock = manila({ hour: 'numeric', minute: '2-digit' });
  function ago(value) {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time)) return '';
    const minutes = Math.round((Date.now() - time) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    return days < 7 ? `${days} d ago` : shortDate.format(time);
  }

  // ---------- Data ----------
  async function api(path, options = {}) {
    const headers = options.body ? { 'Content-Type': 'application/json' } : {};
    const send = window.TechousePlatform?.request || fetch;
    const response = await send('/api/' + path, { ...options, headers });
    const value = await response.json().catch(() => ({}));
    if (response.status === 401) {
      // Reading a list can go straight to sign-in; words still being typed must stay on the page.
      if (!options.body && !window.TechouseLeaveGuard?.isDirty()) location.href = '/admin';
      throw Error('You were signed out. Sign in again to continue.');
    }
    if (!response.ok)
      throw Object.assign(Error(value.error || 'The server could not complete this request.'), {
        status: response.status,
      });
    return value;
  }
  let records = null,
    recordsError = '',
    recordsPromise = null,
    recordsAt = 0;
  function readLocal() {
    try {
      const list = JSON.parse(localStorage.getItem(localKey) || '[]');
      return Array.isArray(list) ? list.filter((q) => q && typeof q.id === 'string') : [];
    } catch {
      return [];
    }
  }
  function normalize(q) {
    return {
      ...q,
      status: statuses.some(([s]) => s === q.status) ? q.status : 'new',
      seenAt: q.seenAt || q.reviewedAt || null,
      note: q.note || '',
      channel: q.channel || (live() ? 'Direct' : 'Browser demo'),
    };
  }
  const byNewest = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
  function load(force = false) {
    if (!live()) {
      records = readLocal().map(normalize).sort(byNewest);
      return Promise.resolve(records);
    }
    if (recordsPromise) return recordsPromise;
    if (!force && records && Date.now() - recordsAt < 15000) return Promise.resolve(records);
    recordsPromise = api('admin/inquiries')
      .then((value) => {
        records = value.inquiries.map(normalize);
        recordsError = '';
        recordsAt = Date.now();
        return records;
      })
      .catch((error) => {
        recordsError = error.message;
        records ||= [];
        return records;
      })
      .finally(() => (recordsPromise = null));
    return recordsPromise;
  }
  async function update(id, patch) {
    if (live()) {
      const { inquiry } = await api('admin/inquiries/update', {
        method: 'POST',
        body: JSON.stringify({ id, ...patch }),
      });
      records = records.map((q) => (q.id === id ? normalize(inquiry) : q));
      return;
    }
    const now = new Date().toISOString();
    const next = readLocal().map((q) =>
      q.id === id
        ? {
            ...q,
            ...(patch.status ? { status: patch.status } : {}),
            ...(patch.note !== undefined ? { note: patch.note } : {}),
            ...(patch.seen && !q.reviewedAt ? { reviewedAt: now } : {}),
          }
        : q,
    );
    localStorage.setItem(localKey, JSON.stringify(next));
    records = next.map(normalize).sort(byNewest);
  }
  async function remove(id) {
    if (live())
      await api('admin/inquiries/delete', { method: 'POST', body: JSON.stringify({ id }) });
    else localStorage.setItem(localKey, JSON.stringify(readLocal().filter((q) => q.id !== id)));
    records = records.filter((q) => q.id !== id);
  }

  let report = null,
    reportError = '',
    reportDays = 30,
    reportPromise = null;
  function loadReport(days = reportDays) {
    reportDays = days;
    if (!live()) return Promise.resolve(null);
    reportPromise = api('admin/analytics?days=' + days)
      .then((value) => {
        report = value;
        reportError = '';
        return value;
      })
      .catch((error) => {
        reportError = error.message;
        return null;
      });
    return reportPromise;
  }

  // ---------- Shared pieces ----------
  function bars(
    rows,
    { tone = 'visitors', total, empty = 'Nothing recorded in this period.' } = {},
  ) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    if (!rows.length || rows.every((r) => !r.value)) return `<p class="ix-empty">${esc(empty)}</p>`;
    return `<ol class="ix-bars" data-tone="${tone}">${rows
      .map(
        (r) =>
          `<li title="${esc(r.label)}: ${number.format(r.value)}${total ? ` (${pct(r.value, total)})` : ''}"><span class="ix-bar-label">${esc(r.label)}</span><span class="ix-bar-track"><span class="ix-bar" style="width:${Math.max(r.value ? 1.5 : 0, (r.value / max) * 100).toFixed(2)}%"></span></span><span class="ix-bar-value">${number.format(r.value)}${r.extra ? `<small>${r.extra}</small>` : ''}</span></li>`,
      )
      .join('')}</ol>`;
  }
  function pct(part, whole) {
    if (!whole) return '0%';
    const value = (part / whole) * 100;
    return (value > 0 && value < 1 ? value.toFixed(1) : Math.round(value)) + '%';
  }

  // ---------- Words shared by Home, Inquiries and Visits ----------
  const shell = () => window.TechouseOfficeShell;
  const shortDivision = {
    solar: 'Solar',
    construction: 'Construction',
    prefabrication: 'Prefabrication',
    development: 'Real estate',
    elevators: 'Elevators',
  };
  const shortKind = (q) =>
    isPartner(q) ? 'Partner application' : shortDivision[q.division] || 'Project';
  const count = (n) =>
    ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] || String(n);
  const placeLine = (...parts) => parts.filter(Boolean).map(esc).join(' · ');
  const visitTime = (visit) => new Date(`${visit.date}T${visit.time}:00+08:00`);
  const visitClock = (visit) =>
    clock.format(visitTime(visit)).replace(/[ap]\.?m\.?/i, (m) => m.replaceAll('.', '').toUpperCase());
  const visitDay = manila({ weekday: 'short', month: 'short', day: 'numeric' });
  const longDay = manila({ weekday: 'long', month: 'long', day: 'numeric' });
  const isComing = (q) =>
    q.visit?.status === 'reserved' && q.status !== 'spam' && visitTime(q.visit) > new Date();
  const byVisit = (a, b) => visitTime(a.visit) - visitTime(b.visit);
  const needsAnswer = (q) => isComing(q) && !q.visit.approvedAt;
  async function decideVisit(item, decision) {
    await api('admin/visits', {
      method: 'POST',
      body: JSON.stringify({ id: item.id, requestedAt: item.visit.requestedAt, decision }),
    });
    recordsAt = 0;
  }
  const freeUpQuestion = 'Free up this time so another customer can ask for it?';

  // ---------- Home ----------
  const laterKey = 'techouse.office.later';
  function readLater() {
    try {
      return new Set(JSON.parse(sessionStorage.getItem(laterKey) || '[]'));
    } catch {
      return new Set();
    }
  }
  function agoWords(value) {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(value)) / 60000));
    const say = (n, word) => `${n} ${word}${n === 1 ? '' : 's'} ago`;
    if (minutes < 1) return 'just now';
    if (minutes < 60) return say(minutes, 'minute');
    if (minutes < 1440) return say(Math.round(minutes / 60), 'hour');
    if (minutes < 10080) return say(Math.round(minutes / 1440), 'day');
    return 'on ' + shortDate.format(new Date(value));
  }
  function overview(ctx) {
    const root = document.querySelector('#office-overview-live');
    if (!root) return;
    const first = root.querySelector('[data-home-first]');
    const after = root.querySelector('[data-home-after]');
    let later = readLater();
    // Everything that waits for the team, most urgent first.
    function waiting() {
      const list = records || [];
      const visits = list.filter((q) => q.status !== 'spam' && needsAnswer(q)).sort(byVisit);
      // Opening an inquiry is not answering it: it waits here until its status moves on from New.
      const fresh = list.filter((q) => q.status === 'new' && !visits.includes(q));
      const drafts = ctx.posts.filter((p) => p.status === 'draft');
      return [
        ...fresh.map((q) => ({ type: 'inquiry', id: q.id, q })),
        ...visits.map((q) => ({ type: 'visit', id: 'visit-' + q.id, q })),
        ...drafts.map((p) => ({ type: 'draft', id: 'draft-' + p.id, p })),
      ];
    }
    function words({ type, q, p }) {
      if (type === 'draft')
        return ['Finish your draft update', p.title, 'Open draft', '#/office/edit/' + encodeURIComponent(p.id)];
      if (type === 'visit')
        return [
          `Answer ${q.name}`,
          `They asked for a site visit on ${longDay.format(visitTime(q.visit))} at ${visitClock(q.visit)}.`,
          'Open visit',
          '#/office/calendar',
        ];
      return [
        `${q.phone ? 'Call' : 'Write to'} ${q.name}`,
        `${shortKind(q)}${q.location ? ' in ' + q.location : ''}. They wrote ${agoWords(q.createdAt)}.`,
        'Open inquiry',
        '#/office/inquiries?id=' + encodeURIComponent(q.id),
      ];
    }
    const listed = (names) =>
      names.length > 3
        ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
        : names.join(', ').replace(/, ([^,]*)$/, ' and $1');
    function rows(items) {
      const of = (type) => items.filter((item) => item.type === type);
      const result = [];
      const fresh = of('inquiry'),
        visits = of('visit'),
        drafts = of('draft');
      if (fresh.length)
        result.push([
          `${count(fresh.length)} more ${fresh.length === 1 ? 'inquiry' : 'inquiries'} to answer`,
          listed([...new Set(fresh.map(({ q }) => q.location || q.name))]),
          fresh.length === 1 ? words(fresh[0])[3] : '#/office/inquiries',
        ]);
      if (visits.length)
        result.push([
          visits.length === 1 ? 'One visit to answer' : `${count(visits.length)} visits to answer`,
          listed(visits.map(({ q }) => q.name)),
          '#/office/calendar',
        ]);
      if (drafts.length)
        result.push([
          drafts.length === 1 ? 'Finish your draft update' : `${count(drafts.length)} draft updates to finish`,
          listed(drafts.map(({ p }) => p.title)),
          drafts.length === 1 ? words(drafts[0])[3] : '#/office/posts',
        ]);
      return result;
    }
    const draw = () => {
      if (!root.isConnected) return;
      if (records === null) return;
      const items = waiting();
      if (items.length && items.every((item) => later.has(item.id))) later = new Set();
      const now = items.find((item) => !later.has(item.id));
      if (recordsError) {
        shell().note('Inquiries could not load.');
        first.innerHTML = `<h2 class="of-title-lg">Inquiries did not load</h2><p class="oh-lead" role="alert">${esc(recordsError)}</p><div class="of-actions"><button type="button" class="button" data-home-retry>Try again</button></div>`;
      } else if (now) {
        shell().note(`${count(items.length)} ${items.length === 1 ? 'thing needs' : 'things need'} you today.`);
        const [title, text, action, href] = words(now);
        first.innerHTML = `<p class="oh-over">Do this first</p><h2 class="of-title-lg" tabindex="-1">${esc(title)}</h2><p class="oh-lead">${esc(text)}</p><div class="of-actions"><a class="button" href="${esc(href)}">${action}</a>${items.length > 1 ? '<button type="button" class="of-link" data-home-later>Do this later</button>' : ''}</div>`;
      } else {
        shell().note(root.dataset.greeting);
        first.innerHTML = `<h2 class="of-title-lg">You are all caught up</h2><p class="oh-lead">Inquiries marked New and visit requests show up here. You can read past ones any time.</p><div class="of-actions"><a class="button outline" href="#/office/inquiries">See all inquiries</a></div>`;
      }
      const rest = rows(items.filter((item) => item !== now || recordsError));
      after.hidden = !rest.length;
      after.innerHTML = `<div class="of-head"><h2 class="of-title">After that</h2></div>${rest
        .map(
          ([title, text, href]) =>
            `<a class="of-row" href="${esc(href)}"><span class="of-row-text"><strong>${esc(title)}</strong><span>${esc(text)}</span></span>${icon('chevron_right')}</a>`,
        )
        .join('')}`;
    };
    root.addEventListener('click', async (event) => {
      if (event.target.closest('[data-home-later]')) {
        const now = waiting().find((item) => !later.has(item.id));
        if (now) later.add(now.id);
        try {
          sessionStorage.setItem(laterKey, JSON.stringify([...later]));
        } catch {}
        draw();
        first.querySelector('h2')?.focus({ preventScroll: true });
      }
      const retry = event.target.closest('[data-home-retry]');
      if (retry) {
        retry.disabled = true;
        await load(true);
        syncTab();
        draw();
      }
    });
    draw();
    load().then(draw);
  }

  // ---------- Inquiries ----------
  let filter = 'all',
    search = '',
    selected = null,
    confirming = false;
  function matches(q) {
    const inFilter =
      filter === 'all'
        ? q.status !== 'spam'
        : filter === 'unseen'
          ? !q.seenAt && q.status !== 'spam'
          : filter === 'partners'
            ? isPartner(q) && q.status !== 'spam'
            : q.status === filter;
    const text = [q.name, q.email, q.phone, q.company, q.location, q.id, q.requirements]
      .join(' ')
      .toLowerCase();
    return inFilter && text.includes(search.trim().toLowerCase());
  }
  function csv(list) {
    const columns = [
      ['Reference', 'id'],
      ['Received', 'createdAt'],
      ['Status', (q) => statusName(q.status)],
      ['Type', (q) => (isPartner(q) ? 'Partner application' : 'Project inquiry')],
      ['Division', (q) => (isPartner(q) ? '' : divisionNames[q.division] || q.division)],
      ['Name', 'name'],
      ['Company', 'company'],
      ['Email', 'email'],
      ['Mobile', 'phone'],
      ['Location', 'location'],
      ['Size / capacity', 'capacity'],
      ['Requirements', 'requirements'],
      ['Solar property', 'solarSector'],
      ['Estimated monthly savings (PHP)', 'solarSavings'],
      ['Property pin', (q) => (q.site ? `${q.site.lat}, ${q.site.lng}` : '')],
      ['Roof area (m²)', (q) => (q.site?.roofArea ? Math.round(q.site.roofArea) : '')],
      ['Project details', (q) => window.TechouseInquiryDetails?.text(q.details) || ''],
      ['Preferred visit', (q) => (q.visit ? `${q.visit.date} ${q.visit.time}` : '')],
      ['Source', 'channel'],
      ['Campaign', 'campaign'],
      ['Referring site', 'referrer'],
      ['Landing page', 'landing'],
      ['Notes', 'note'],
    ];
    // Prefix formula-like cells so spreadsheet apps show them as text.
    const cell = (v) => {
      let text = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
      return `"${text.replaceAll('"', '""')}"`;
    };
    return [
      columns.map(([h]) => cell(h)).join(','),
      ...list.map((q) =>
        columns.map(([, k]) => cell(typeof k === 'function' ? k(q) : q[k])).join(','),
      ),
    ].join('\r\n');
  }
  function row(q) {
    return `<li><button type="button" class="of-row" data-select-inquiry="${esc(q.id)}" aria-pressed="${q.id === selected}"><span class="of-row-text"><strong>${esc(q.name)}${q.seenAt ? '' : '<span class="visually-hidden">, not opened yet</span>'}</strong><span>${placeLine(shortKind(q), q.location)}</span></span><span class="of-row-side"><span class="oh-state"${q.seenAt ? '' : ' data-fresh'}>${statusName(q.status)}</span><time datetime="${esc(q.createdAt)}" title="${esc(dateTime.format(new Date(q.createdAt)))}">${esc(ago(q.createdAt))}</time></span></button></li>`;
  }
  // PROPERTY PIN: where the customer pinned the property and, optionally, outlined the roof.
  function site(pin) {
    if (!pin) return '';
    const P = window.TechousePropertyPin;
    const key = window.TechouseContent?.snapshot().settings?.googleMapsKey;
    const coords = `${Number(pin.lat).toFixed(6)}, ${Number(pin.lng).toFixed(6)}`;
    const from =
      pin.source === 'gps'
        ? `from the customer’s phone at the property${pin.accuracy ? ` (±${Math.round(pin.accuracy)} m)` : ''}`
        : 'placed by the customer on the map';
    const roof = pin.roof?.length
      ? `${pin.roof.length} corners · ≈ ${Math.round(pin.roofArea)} m² · about ${P ? P.panels(pin.roofArea) : '–'} panels at 620 W`
      : '';
    const image =
      key && P
        ? `<a class="ix-site-map" href="${esc(P.mapsLink(pin.lat, pin.lng))}" target="_blank" rel="noopener"><img src="${esc(P.staticMap(pin, 640, 400))}" alt="Satellite view of the pinned property${roof ? ' with the roof outline' : ''}" width="640" height="400" loading="lazy"></a>`
        : P?.esriThumb && window.TechouseContent?.snapshot().settings?.esriKey
          ? `<a class="ix-site-map" href="${esc(P.mapsLink(pin.lat, pin.lng))}" target="_blank" rel="noopener">${P.esriThumb(pin)}</a>`
          : '';
    return `<section class="ix-site"><h3>Property</h3><div class="ix-site-body">${image}<div><dl class="ix-facts"><div><dt>Pin</dt><dd>${esc(coords)} <small>${esc(from)}</small></dd></div>${roof ? `<div><dt>Roof outline</dt><dd>${esc(roof)}</dd></div>` : ''}</dl><div class="ix-site-actions"><a class="button outline small" href="${esc(P ? P.mapsLink(pin.lat, pin.lng) : `https://www.google.com/maps/search/?api=1&query=${coords}`)}" target="_blank" rel="noopener">Open in Google Maps ${icon('arrow_outward')}</a><button type="button" class="button outline small" data-copy-coordinates="${esc(coords)}">Copy coordinates</button></div></div></div></section>`;
  }
  function visitBlock(q) {
    if (!q.visit) return '';
    const { visit } = q;
    const reserved = visit.status === 'reserved';
    const past = visitTime(visit) <= new Date();
    const state =
      visit.status === 'released'
        ? 'This time was freed up.'
        : visit.approvedAt
          ? 'Confirmed.'
          : past
            ? 'This time has passed. Call to pick a new one.'
            : '';
    const buttons =
      live() && reserved
        ? `<div class="oh-visit-actions">${needsAnswer(q) ? `<button type="button" class="button outline" data-inquiry-visit="approve">${icon('check')}Confirm visit</button>` : ''}<button type="button" class="of-link" data-inquiry-visit="release">Free up this time</button></div>`
        : '';
    return `<section class="oh-visit"><div><h3>${visit.approvedAt && reserved ? 'Site visit' : 'Site visit asked for'}</h3><p>${esc(visitDay.format(visitTime(visit)))}, ${esc(visitClock(visit))}${state ? `<small>${state}</small>` : ''}</p></div>${buttons}</section>`;
  }
  function detail(q) {
    if (!q) {
      const fresh = (records || []).find((item) => !item.seenAt && item.status !== 'spam');
      return `<div class="of-card of-empty"><h2 class="of-title">Pick an inquiry</h2><p>Choose one from the list to read what they need and call or email them.</p>${fresh ? `<button type="button" class="button" data-select-inquiry="${esc(fresh.id)}">Open the newest</button>` : ''}</div>`;
    }
    const fact = (label, value) => (value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : '');
    const sector = { residential: 'Home', commercial: 'Business', industrial: 'Industrial' }[
      q.solarSector
    ];
    const list = (records || []).filter(matches);
    const at = list.findIndex((item) => item.id === q.id);
    const fresh = list.filter((item) => item.status === 'new');
    const place =
      at < 0
        ? 'Not in this list'
        : q.status === 'new'
          ? `New inquiry ${fresh.indexOf(list[at]) + 1} of ${fresh.length}`
          : `Inquiry ${at + 1} of ${list.length}`;
    const next = list[at + 1];
    const answers = [
      fact('Mobile', esc(q.phone)),
      fact('Email', esc(q.email)),
      fact('Company', esc(q.company)),
      fact('Size or capacity', esc(q.capacity)),
      fact('Solar property', esc(sector || '')),
      ...(window.TechouseInquiryDetails?.facts(q.details) || []).map(([k, v]) => fact(k, esc(v))),
      fact(
        'Estimated savings',
        Number(q.solarSavings) > 0
          ? `${esc(peso.format(q.solarSavings))} a month (website estimate)`
          : '',
      ),
    ].join('');
    return `<div class="oh-bar"><span class="oh-place">${place}</span>${next ? `<button type="button" class="of-link" data-select-inquiry="${esc(next.id)}" data-next-inquiry>Next ${icon('arrow_forward')}</button>` : ''}</div><article class="of-card oh-detail" aria-labelledby="ix-detail-name"><div><h2 class="of-title-lg" id="ix-detail-name" tabindex="-1">${esc(q.name)}</h2><p class="oh-sub">${placeLine(isPartner(q) ? 'Solar partner application' : shortKind(q), q.location, ago(q.createdAt))}</p></div>${
      q.phone || q.email
        ? `<div class="oh-contact">${q.phone ? `<a class="button" href="tel:${esc(q.phone.replace(/[^+\d]/g, ''))}" title="${esc(q.phone)}">${icon('call')}Call</a>` : ''}${q.email ? `<a class="button${q.phone ? ' outline' : ''}" href="mailto:${esc(q.email)}?subject=${encodeURIComponent('Your Techouse inquiry ' + q.id)}" title="${esc(q.email)}">${icon('mail')}Email</a>` : ''}</div>`
        : ''
    }<section><h3>${isPartner(q) ? 'Their application' : 'What they need'}</h3><p class="oh-need">${esc(q.requirements) || 'They did not write a message.'}</p>${answers ? `<dl class="ix-facts oh-facts">${answers}</dl>` : ''}</section>${site(q.site)}${visitBlock(q)}<p class="ix-save-state oh-saved" role="status" aria-live="polite"></p><label class="of-field">Where it stands<select data-inquiry-status>${statuses
      .map(
        ([id, label]) =>
          `<option value="${id}" ${q.status === id ? 'selected' : ''}>${label}</option>`,
      )
      .join(
        '',
      )}</select></label><form class="of-field" data-inquiry-note data-id="${esc(q.id)}"><label for="ix-note-text">Team notes</label><textarea id="ix-note-text" name="note" rows="3" maxlength="2000">${esc(q.note)}</textarea><small>Only staff see these. They save by themselves.</small></form><details class="oh-more"><summary>${icon('expand_more')}How they found us</summary><dl class="ix-facts oh-facts">${fact('Received', esc(dateTime.format(new Date(q.createdAt))))}${fact('Reference', esc(q.id))}${fact('Source', esc(q.channel))}${fact('Campaign', esc(q.campaign))}${fact('Referring site', esc(q.referrer))}${fact('First page seen', esc(q.landing))}</dl>${!q.campaign && !q.referrer && q.channel === 'Direct' ? '<p class="of-muted">Direct means a typed address, a bookmark or an app that hides where links come from.</p>' : ''}</details><div class="of-actions oh-foot">${
      window.TechouseAdmin?.role === 'staff'
        ? ''
        : confirming
        ? `<p>Delete this inquiry for good? This cannot be undone.</p><button type="button" class="button outline oh-danger" data-confirm-delete-inquiry>Delete for good</button><button type="button" class="button outline" data-keep-inquiry>Keep it</button>`
        : `<button type="button" class="of-link of-danger" data-delete-stored-inquiry>Delete inquiry</button>`
    }</div></article>`;
  }
  function inquiries() {
    const root = document.querySelector('#office-inquiries');
    if (!root) return;
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    selected = params.get('id') || null;
    confirming = false;
    const say = (text) => {
      const line = root.querySelector('.ix-save-state');
      if (line) line.textContent = text;
    };

    // Team notes save by themselves after a short pause, and before another inquiry opens.
    let savedNote = '',
      noteTimer = 0,
      noteQueue = Promise.resolve();
    const noteForm = () => root.querySelector('form[data-inquiry-note]');
    const noteIsDirty = () => !!noteForm() && noteForm().elements.note.value !== savedNote;
    function saveNote() {
      clearTimeout(noteTimer);
      noteQueue = noteQueue.then(async () => {
        const form = noteForm();
        if (!form || !noteIsDirty()) return true;
        const { id } = form.dataset;
        const { value } = form.elements.note;
        say('Saving note…');
        try {
          await update(id, { note: value, noteBefore: savedNote });
          const open = noteForm();
          if (open?.dataset.id !== id) return true;
          savedNote = value;
          if (open.elements.note.value === value) {
            window.TechouseLeaveGuard?.markSaved(open);
            say('Note saved.');
          } else noteSoon();
          return true;
        } catch (error) {
          if (error.status === 409 && (await keepBothNotes(id))) return false;
          say(`Note not saved. ${error.message}`);
          return false;
        }
      });
      return noteQueue;
    }
    // A colleague saved a note meanwhile: show theirs above these words and let the person decide.
    async function keepBothNotes(id) {
      await load(true);
      const theirs = records?.find((q) => q.id === id)?.note;
      const form = noteForm();
      if (recordsError || theirs === undefined || form?.dataset.id !== id) return false;
      const box = form.elements.note;
      const mine = box.value;
      savedNote = theirs;
      if (theirs && !mine.includes(theirs)) box.value = `${theirs}\n\n${mine}`;
      say('A colleague changed this note too. Both are in the box. Edit it, and it saves again.');
      box.focus();
      return true;
    }
    function noteSoon() {
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => {
        // While the leave question is open, the person decides.
        if (document.querySelector('#leave-guard-dialog[open]')) return noteSoon();
        if (root.isConnected) saveNote();
      }, 1000);
    }

    // On phones the open inquiry fills the screen; the bar under the view leads back to the list.
    function backInBar(open) {
      const bar = document.querySelector('.office-bar');
      if (!bar) return;
      bar.querySelector('[data-close-inquiry]')?.remove();
      bar.querySelector('.office-bar-logo').hidden = open;
      if (!open) return;
      bar.insertAdjacentHTML(
        'afterbegin',
        `<button type="button" class="office-back oh-back" data-close-inquiry>${icon('arrow_back')}<span>Inquiries</span></button>`,
      );
      bar.querySelector('[data-close-inquiry]').onclick = close;
    }
    async function close() {
      if (!(await saveNote())) return;
      const id = selected;
      selected = null;
      confirming = false;
      history.replaceState(null, '', '#/office/inquiries');
      draw();
      root.querySelector(`.of-row[data-select-inquiry="${CSS.escape(id || '')}"]`)?.focus();
    }
    function draw(focusDetail = false) {
      if (!root.isConnected) return;
      const list = records || [];
      const visible = list.filter(matches);
      const current = list.find((q) => q.id === selected) || null;
      const searchHadFocus = document.activeElement?.matches?.('[data-inquiry-search]');
      const oldNote = noteForm();
      const draft =
        oldNote && oldNote.dataset.id === current?.id && noteIsDirty()
          ? oldNote.elements.note.value
          : null;
      const typing = document.activeElement === oldNote?.elements.note && oldNote?.elements.note;
      const caret = typing && oldNote.dataset.id === current?.id ? typing.selectionEnd : null;
      const moreOpen = oldNote?.dataset.id === current?.id && root.querySelector('.oh-more')?.open;
      if (oldNote?.dataset.id !== current?.id || draft === null) savedNote = current?.note || '';
      const total = (id) => list.filter((q) => q.status === id).length;
      const views = [
        ['all', 'All inquiries', 0],
        ['unseen', 'Not opened', list.filter((q) => !q.seenAt && q.status !== 'spam').length],
        ['partners', 'Partners', list.filter((q) => isPartner(q) && q.status !== 'spam').length],
        ...statuses.map(([id, label]) => [id, label, total(id)]),
      ];
      root.classList.toggle('has-selection', !!current);
      root.innerHTML = `<div class="oh-list" data-inquiry-list><div class="oh-bar"><label class="oh-filter"><span class="visually-hidden">Show</span><select data-inquiry-view>${views
        .map(
          ([id, label, n]) =>
            `<option value="${id}"${filter === id ? ' selected' : ''}>${label}${n ? ` (${n})` : ''}</option>`,
        )
        .join(
          '',
        )}</select></label><button type="button" class="of-link" data-export-inquiries title="Download this list as a spreadsheet"${visible.length ? '' : ' disabled'}>${icon('download')}Download</button></div>${
        recordsError
          ? `<p class="save-error" role="alert">${esc(recordsError)} <button type="button" class="of-link" data-refresh-inquiries>Try again</button></p>`
          : ''
      }${list.length ? `<input type="search" data-inquiry-search aria-label="Search inquiries" placeholder="Search name, email or place" value="${esc(search)}">` : ''}<div class="of-card">${
        records === null
          ? '<p class="oh-wait" role="status">Loading inquiries…</p>'
          : visible.length
            ? `<ul class="oh-rows">${visible.map(row).join('')}</ul>`
            : list.length
              ? '<div class="of-empty"><h2 class="of-title">Nothing here</h2><p>Choose All inquiries above, or clear the search.</p></div>'
              : recordsError
                ? '<div class="of-empty"><h2 class="of-title">Inquiries did not load</h2><p>Check your connection, then choose Try again.</p></div>'
                : '<div class="of-empty"><h2 class="of-title">No inquiries yet</h2><p>When someone sends the Start a project form, it shows up here. Share a tracked link to see which posts bring people in.</p><a class="of-link" href="#/office/traffic">Open Reports</a></div>'
      }</div><button type="button" class="of-link" data-refresh-inquiries>Check for new ones</button>${
        live()
          ? ''
          : '<p class="of-muted">These are demo requests saved in this browser. On the live website the whole team shares them.</p>'
      }</div><div class="oh-open">${records === null || (!list.length && !current) ? '' : detail(current)}</div>`;
      backInBar(!!current);
      if (moreOpen) root.querySelector('.oh-more').open = true;
      const form = noteForm();
      if (form && draft !== null) {
        form.elements.note.value = savedNote;
        window.TechouseLeaveGuard?.markSaved(form);
        form.elements.note.value = draft;
        noteSoon();
      }
      if (form && caret !== null) {
        form.elements.note.focus({ preventScroll: true });
        form.elements.note.setSelectionRange(caret, caret);
      }
      if (searchHadFocus) {
        const input = root.querySelector('[data-inquiry-search]');
        input?.focus();
        input?.setSelectionRange(input.value.length, input.value.length);
      }
      if (focusDetail) {
        const top = root.querySelector('.oh-open');
        const pinned = parseFloat(getComputedStyle(top).scrollMarginTop) || 0;
        root.querySelector('#ix-detail-name')?.focus({ preventScroll: true });
        if (top.getBoundingClientRect().top < pinned) top.scrollIntoView({ behavior: 'instant' });
      }
    }
    async function open(id) {
      if (!(await saveNote())) return;
      selected = id;
      confirming = false;
      const url = '#/office/inquiries?id=' + encodeURIComponent(id);
      // From the list, Back returns to the list; from one inquiry to the next, it does not pile up.
      if (location.hash !== url)
        history[location.hash.includes('?id=') ? 'replaceState' : 'pushState'](null, '', url);
      draw(true);
      const q = records?.find((item) => item.id === id);
      if (q && !q.seenAt) {
        try {
          await update(id, { seen: true });
          syncTab();
          if (selected !== id) return;
          const typing = document.activeElement?.closest?.('.oh-detail :is(textarea, select)');
          draw();
          if (!typing) root.querySelector('#ix-detail-name')?.focus({ preventScroll: true });
        } catch {}
      }
    }
    root.onclick = async (event) => {
      const pick = event.target.closest('[data-select-inquiry]');
      if (pick) return open(pick.dataset.selectInquiry);
      const copy = event.target.closest('[data-copy-coordinates]');
      if (copy) {
        return navigator.clipboard
          ?.writeText(copy.dataset.copyCoordinates)
          .then(() => say('Coordinates copied.'))
          .catch(() => say(`Copy failed. Coordinates: ${copy.dataset.copyCoordinates}`));
      }
      const visitButton = event.target.closest('[data-inquiry-visit]');
      if (visitButton) {
        const q = records.find((item) => item.id === selected);
        const decision = visitButton.dataset.inquiryVisit;
        if (!q || (decision === 'release' && !confirm(freeUpQuestion))) return;
        visitButton.disabled = true;
        say('Saving…');
        try {
          await decideVisit(q, decision);
          await load(true);
          draw();
          say(
            decision === 'approve'
              ? 'Visit confirmed. Call or email to tell them.'
              : 'This time is free again.',
          );
        } catch (error) {
          visitButton.disabled = false;
          say(error.message);
        }
        return;
      }
      if (event.target.closest('[data-refresh-inquiries]')) {
        event.target.closest('button').disabled = true;
        await load(true);
        syncTab();
        return draw();
      }
      if (event.target.closest('[data-export-inquiries]')) {
        const blob = new Blob(['﻿' + csv(records.filter(matches))], { type: 'text/csv' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `techouse-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        return;
      }
      if (event.target.closest('[data-delete-stored-inquiry]')) {
        confirming = true;
        draw();
        return root.querySelector('[data-keep-inquiry]')?.focus();
      }
      if (event.target.closest('[data-keep-inquiry]')) {
        confirming = false;
        draw();
        return root.querySelector('[data-delete-stored-inquiry]')?.focus();
      }
      if (event.target.closest('[data-confirm-delete-inquiry]')) {
        const button = event.target.closest('button');
        button.disabled = true;
        try {
          await remove(selected);
          syncTab();
          selected = null;
          confirming = false;
          history.replaceState(null, '', '#/office/inquiries');
          draw();
          window.showToast?.('Inquiry deleted.');
        } catch (error) {
          button.disabled = false;
          root.querySelector('.ix-save-state').textContent = error.message;
        }
      }
    };
    root.oninput = (event) => {
      if (event.target.matches('[data-inquiry-search]')) {
        search = event.target.value;
        draw();
      }
      if (event.target.closest('[data-inquiry-note]')) noteSoon();
    };
    root.onchange = async (event) => {
      if (event.target.matches('[data-inquiry-view]')) {
        filter = event.target.value;
        draw();
        return root.querySelector('[data-inquiry-view]').focus();
      }
      if (!event.target.matches('[data-inquiry-status]')) return;
      const select = event.target,
        state = root.querySelector('.ix-save-state');
      select.disabled = true;
      state.textContent = 'Saving…';
      try {
        await update(selected, { status: select.value, seen: true });
        syncTab();
        draw();
        root.querySelector('.ix-save-state').textContent =
          `Status saved: ${statusName(select.value)}.`;
        root.querySelector('[data-inquiry-status]').focus();
      } catch (error) {
        select.disabled = false;
        state.textContent = error.message;
      }
    };
    root.onsubmit = (event) => {
      if (!event.target.matches('[data-inquiry-note]')) return;
      event.preventDefault();
      saveNote();
    };
    draw();
    load().then(() => {
      const q = records.find((item) => item.id === selected);
      if (q && !q.seenAt) open(q.id);
      else draw();
    });
  }

  // ---------- Reports ----------
  // What each source is called in the report, with a short hint where the name alone is unclear.
  const channelNames = {
    Direct: ['Typed the address', 'Or a bookmark, or an app that hides the link'],
    Search: ['Google and other search', ''],
    Social: ['Facebook and other social', ''],
    Referral: ['Other websites', ''],
    Paid: ['Paid ads', ''],
    Email: ['Email links', ''],
    Campaign: ['Other tracked links', 'Such as flyers and QR codes'],
  };
  const eventLabels = [
    ['call', 'Tapped a phone number'],
    ['email', 'Clicked the email address'],
    ['viber', 'Opened Viber'],
    ['estimate', 'Got a solar estimate'],
    ['datasheet', 'Opened a product datasheet'],
    ['social', 'Followed a social link'],
  ];
  function pageList(ctx) {
    const projects = window.TechouseContent?.snapshot().projects || [];
    const published = (division) =>
      projects.filter(
        (p) => p.status === 'published' && window.TechousePortfolio.divisionOf(p) === division,
      ).length;
    const posts = ctx.posts.filter((p) => p.status === 'published').length;
    const datasheets = window.TechouseCatalogue?.datasheets().length || 0;
    const content = (count, one, many, none) =>
      count ? { text: `${count} ${count === 1 ? one : many}` } : { text: none, warn: true };
    return [
      ['/', 'Home', { text: 'Five division banners' }],
      ['/divisions', 'Our divisions', { text: 'Division directory' }],
      ...ctx.divisions.map((d) => [
        '/divisions/' + d.id,
        d.short,
        content(
          published(d.id),
          'project published',
          'projects published',
          'No projects published',
        ),
      ]),
      [
        '/divisions/solar/products/panels',
        'Solar panels',
        { text: `${datasheets} datasheets in the catalogue` },
      ],
      [
        '/divisions/solar/products/inverters',
        'Inverters',
        { text: 'Shares the catalogue datasheets' },
      ],
      [
        '/divisions/solar/products/batteries',
        'Battery storage',
        { text: 'Shares the catalogue datasheets' },
      ],
      ['/about', 'About Techouse', { text: 'Company story and office map' }],
      [
        '/updates',
        'News',
        content(posts, 'post published', 'posts published', 'No posts published'),
      ],
      [
        '/inquiry',
        'Start a project',
        { text: live() ? 'Sends to Inquiries' : 'Demo form, saves in the browser' },
      ],
    ];
  }
  function chart(data) {
    const weekly = data.daily.length > 120;
    let points = data.daily;
    if (weekly) {
      points = [];
      for (let i = 0; i < data.daily.length; i += 7) {
        const slice = data.daily.slice(i, i + 7);
        points.push({
          day: slice[0].day,
          until: slice.at(-1).day,
          views: slice.reduce((s, d) => s + d.views, 0),
          visitors: slice.reduce((s, d) => s + d.visitors, 0),
          inquiries: slice.reduce((s, d) => s + d.inquiries, 0),
        });
      }
    }
    return { points, weekly };
  }
  function ticks(max) {
    if (max <= 4) return [0, 1, 2, 3, 4].filter((t) => t <= Math.max(max, 1) || t === 0);
    const step =
      [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find(
        (s) => max / s <= 4,
      ) || Math.ceil(max / 4);
    const out = [];
    for (let t = 0; t <= max + step - 1; t += step) out.push(t);
    return out;
  }
  function drawSeries(host, points, key, tone, height) {
    const width = Math.max(280, host.clientWidth);
    const axis = 40,
      top = 8,
      bottom = 6;
    const max = Math.max(...points.map((p) => p[key]), 0);
    const scale = ticks(max);
    const ceiling = scale.at(-1) || 1;
    const plot = width - axis;
    const band = plot / points.length;
    const barWidth = Math.max(1, Math.min(24, band - 2));
    const y = (v) => top + (height - top - bottom) * (1 - v / ceiling);
    const radius = 0;
    const bar = (p, i) => {
      const v = p[key];
      if (!v) return '';
      const x = axis + i * band + (band - barWidth) / 2;
      const yTop = y(v),
        base = y(0),
        h = base - yTop,
        r = Math.min(radius, h);
      return `<path d="M${x},${base}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + barWidth - r}Q${x + barWidth},${yTop} ${x + barWidth},${yTop + r}V${base}Z"/>`;
    };
    host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" data-tone="${tone}"><g class="ix-gridlines">${scale
      .map(
        (t) =>
          `<line x1="${axis}" x2="${width}" y1="${y(t)}" y2="${y(t)}"/><text x="${axis - 8}" y="${y(t) + 4}" text-anchor="end">${number.format(t)}</text>`,
      )
      .join(
        '',
      )}</g><g class="ix-marks">${points.map(bar).join('')}</g><line class="ix-cross" x1="0" x2="0" y1="${top}" y2="${height - bottom}" visibility="hidden"/></svg>`;
    return { axis, band };
  }
  function mountChart(root, data) {
    const figure = root.querySelector('.ix-trend');
    if (!figure) return;
    const { points, weekly } = chart(data);
    const label = (p) =>
      weekly
        ? `${shortDate.format(new Date(p.day + 'T12:00:00+08:00'))} – ${shortDate.format(new Date(p.until + 'T12:00:00+08:00'))}`
        : fullDate.format(new Date(p.day + 'T12:00:00+08:00'));
    const tip = figure.querySelector('.ix-tip');
    let geometry;
    function render() {
      if (!figure.isConnected) return;
      geometry = drawSeries(
        figure.querySelector('[data-series="visitors"]'),
        points,
        'visitors',
        'visitors',
        200,
      );
      drawSeries(
        figure.querySelector('[data-series="inquiries"]'),
        points,
        'inquiries',
        'inquiries',
        72,
      );
      const axis = figure.querySelector('.ix-x-axis');
      const marks = [0, Math.floor((points.length - 1) / 2), points.length - 1];
      axis.style.paddingLeft = geometry.axis + 'px';
      axis.innerHTML = [...new Set(marks)]
        .map(
          (i) =>
            `<span style="left:${geometry.axis + (i + 0.5) * geometry.band}px">${esc(shortDate.format(new Date(points[i].day + 'T12:00:00+08:00')))}</span>`,
        )
        .join('');
    }
    function show(index) {
      if (index < 0 || index >= points.length) return hide();
      const p = points[index];
      const x = geometry.axis + (index + 0.5) * geometry.band;
      figure.querySelectorAll('.ix-cross').forEach((line) => {
        line.setAttribute('x1', x);
        line.setAttribute('x2', x);
        line.setAttribute('visibility', 'visible');
      });
      figure
        .querySelectorAll('.ix-marks path')
        .forEach((path) => path.classList.remove('is-active'));
      tip.replaceChildren();
      const title = document.createElement('strong');
      title.textContent = label(p);
      tip.append(title);
      for (const [key, name] of [
        ['visitors', 'Visitors'],
        ['views', 'Page views'],
        ['inquiries', 'Inquiries'],
      ]) {
        const line = document.createElement('span');
        line.dataset.key = key;
        const value = document.createElement('b');
        value.textContent = number.format(p[key]);
        line.append(value, ' ' + name);
        tip.append(line);
      }
      tip.hidden = false;
      const room = figure.clientWidth;
      tip.style.left =
        Math.min(Math.max(x - tip.offsetWidth / 2, 0), room - tip.offsetWidth) + 'px';
      figure.querySelector('.ix-hit').setAttribute('aria-valuenow', index + 1);
      figure
        .querySelector('.ix-hit')
        .setAttribute(
          'aria-valuetext',
          `${label(p)}: ${p.visitors} visitors, ${p.views} page views, ${p.inquiries} inquiries`,
        );
    }
    function hide() {
      tip.hidden = true;
      figure
        .querySelectorAll('.ix-cross')
        .forEach((line) => line.setAttribute('visibility', 'hidden'));
    }
    const hit = figure.querySelector('.ix-hit');
    let focusIndex = points.length - 1;
    hit.onpointermove = (event) => {
      const box = hit.getBoundingClientRect();
      focusIndex = Math.floor((event.clientX - box.left - geometry.axis) / geometry.band);
      show(focusIndex);
    };
    hit.onpointerleave = hide;
    hit.onfocus = () => show(focusIndex);
    hit.onblur = hide;
    hit.onkeydown = (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      focusIndex = Math.min(points.length - 1, Math.max(0, focusIndex + step));
      show(focusIndex);
    };
    render();
    const observer = new ResizeObserver(() => render());
    observer.observe(figure);
  }
  function trendSection(data) {
    const { points, weekly } = chart(data);
    const unit = weekly ? 'week' : 'day';
    return `<p class="of-muted">Visitors are counted once a ${weekly ? 'day and summed by week' : 'day'}. Hover or use the arrow keys for each ${unit}.</p><figure class="ix-trend"><div class="ix-series-label"><span class="ix-key" data-tone="visitors"></span>Visitors</div><div data-series="visitors" class="ix-series"></div><div class="ix-series-label"><span class="ix-key" data-tone="inquiries"></span>Inquiries</div><div data-series="inquiries" class="ix-series"></div><div class="ix-x-axis" aria-hidden="true"></div><div class="ix-hit" tabindex="0" role="slider" aria-label="Choose a ${unit}" aria-valuemin="1" aria-valuemax="${points.length}" aria-valuenow="${points.length}"></div><div class="ix-tip" role="status" hidden></div></figure><details class="ix-table-view"><summary>Show as a table</summary><div class="ix-table-scroll"><table><thead><tr><th scope="col">${weekly ? 'Week starting' : 'Date'}</th><th scope="col">Visitors</th><th scope="col">Page views</th><th scope="col">Inquiries</th></tr></thead><tbody>${[
      ...points,
    ]
      .reverse()
      .map(
        (p) =>
          `<tr><th scope="row">${esc(fullDate.format(new Date(p.day + 'T12:00:00+08:00')))}</th><td>${number.format(p.visitors)}</td><td>${number.format(p.views)}</td><td>${number.format(p.inquiries)}</td></tr>`,
      )
      .join('')}</tbody></table></div></details>`;
  }
  function linkBuilder() {
    return `<form class="of-fields" data-link-builder><div class="of-fields-2"><label class="of-field">Page<select name="page"><option value="/">Home</option><option value="/divisions/solar">Solar energy</option><option value="/divisions/construction">Construction</option><option value="/divisions/prefabrication">Prefabrication</option><option value="/divisions/development">Real estate development</option><option value="/divisions/elevators">Elevator engineering</option><option value="/inquiry">Start a project</option></select></label><label class="of-field">Where you will post it<select name="source"><option value="facebook">Facebook</option><option value="tiktok">TikTok</option><option value="linkedin">LinkedIn</option><option value="google">Google</option><option value="viber">Viber</option><option value="flyer">Flyer or QR code</option><option value="newsletter">Email newsletter</option></select></label><label class="of-field">Type<select name="medium"><option value="social">Free post</option><option value="paid">Paid ad</option><option value="qr">QR code</option><option value="email">Email</option></select></label><label class="of-field">Name of the post or ad<input name="campaign" required maxlength="40" pattern="[A-Za-z0-9 _.\\-]+" placeholder="december-solar-promo"></label></div><div class="of-field"><span class="of-muted">Your link</span><output name="link" aria-live="polite"></output></div><div class="of-actions"><button type="submit" class="button outline">Copy link</button></div></form>`;
  }
  function builtLink(form) {
    const f = form.elements;
    const slug = f.campaign.value
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9_.-]/g, '');
    const url = new URL(f.page.value, window.TechouseAdmin?.publicOrigin || location.origin);
    url.searchParams.set('utm_source', f.source.value);
    url.searchParams.set('utm_medium', f.medium.value);
    if (slug) url.searchParams.set('utm_campaign', slug);
    return url.href;
  }
  function trafficBody(ctx) {
    const pages = pageList(ctx);
    if (!live())
      return `<div class="of-card of-empty"><h2 class="of-title">Visitor counts start on the hosted website</h2><p>This local workspace has no visitor data. On the hosted website, every page view is counted without cookies, and inquiries are linked to the post, ad or search that brought the visitor.</p></div>${foldCard(fold('pages', 'Page status', 'What each page shows now', pageStatus(pages, null)))}`;
    if (!report)
      return reportError
        ? `<div class="of-card of-empty" role="alert"><h2 class="of-title">The report could not load</h2><p>${esc(reportError)}</p><p>Try again in a moment. If it keeps failing, report it from Settings.</p><button type="button" class="button outline" data-refresh-report>Try again</button></div>`
        : '<p class="of-card of-empty">Loading the report…</p>';
    const d = report;
    const before = d.days === 365 ? '12 months before' : `${d.days} days before`;
    const t = d.totals,
      p = d.previous;
    // Headline: the division with the most inquiries in this period.
    const divisionTotal = d.divisions.reduce((sum, x) => sum + x.value, 0);
    const topDivision = [...d.divisions].sort((x, y) => y.value - x.value)[0];
    const divisionRows = Object.entries(divisionShort)
      .map(([id, label]) => ({
        label,
        value: d.divisions.find((x) => x.name === id)?.value || 0,
      }))
      .sort((x, y) => y.value - x.value);
    const mostAsked = Math.max(1, ...divisionRows.map((r) => r.value));
    const headline = (label, value, small, words) =>
      `<div><span>${label}</span><strong${words ? ' data-words' : ''}>${value}</strong><small>${small}</small></div>`;
    const events = Object.fromEntries(d.events.map((e) => [e.name, e]));
    const partners = t.partners
      ? `, plus ${number.format(t.partners)} partner ${t.partners === 1 ? 'application' : 'applications'}`
      : '';
    return `${
      !t.views && !p.views
        ? '<div class="of-card of-empty"><h2 class="of-title">No visits counted yet</h2><p>Counting starts when this version is live on the hosted website. Visits from signed-in staff, search crawlers and draft previews are never counted.</p></div>'
        : ''
    }<div class="of-card rp-headlines ix-headlines">${headline(
      'People who visited',
      number.format(t.visitors),
      compare(t.visitors, p.visitors, before),
    )}${headline(
      'Inquiries',
      number.format(t.inquiries),
      (t.inquiries && t.visitors >= t.inquiries * 1.5
        ? `About 1 in ${number.format(Math.round(t.visitors / t.inquiries))} visitors sent one`
        : compare(t.inquiries, p.inquiries, before)) + partners,
    )}${
      topDivision?.value
        ? headline(
            'Most asked about',
            esc(divisionNames[topDivision.name] || topDivision.name),
            `${number.format(topDivision.value)} of ${number.format(divisionTotal)} ${divisionTotal === 1 ? 'inquiry' : 'inquiries'}`,
            true,
          )
        : headline('Most asked about', 'None yet', 'No inquiries in this period', true)
    }</div><div class="rp-pair"><section class="of-card"><div class="of-head"><h2 class="of-title">Inquiries by division</h2><p class="of-muted">What people asked about.</p></div><ol class="rp-bars">${divisionRows
      .map(
        (r) =>
          `<li><span>${esc(r.label)}</span><span class="rp-track"><span style="width:${((r.value / mostAsked) * 100).toFixed(1)}%"></span></span><b>${number.format(r.value)}</b></li>`,
      )
      .join('')}</ol></section><section class="of-card"><div class="of-head"><h2 class="of-title">Where they came from</h2><p class="of-muted">The site or link that brought them.</p></div>${
      d.channels.length
        ? `<table class="rp-sources"><thead><tr><th scope="col">Source</th><th scope="col">Visitors</th><th scope="col">Inquiries</th><th scope="col">Rate</th></tr></thead><tbody>${d.channels
            .map((c) => {
              const [name, hint] = channelNames[c.name] || [c.name, ''];
              return `<tr><th scope="row">${esc(name)}${hint ? `<small>${esc(hint)}</small>` : ''}</th><td>${number.format(c.visitors)}</td><td>${number.format(c.inquiries)}</td><td>${c.visitors ? pct(c.inquiries, c.visitors) : 'N/A'}</td></tr>`;
            })
            .join('')}</tbody></table>`
        : '<p class="of-empty">No visits in this period. Try a longer period.</p>'
    }</section></div>${foldCard(
      fold(
        'link',
        'Make a tracked link',
        'See which post, ad or flyer brings people in',
        linkBuilder(),
      ) +
        fold(
          'trend',
          'Visitors and inquiries over time',
          `${number.format(t.views)} page ${t.views === 1 ? 'view' : 'views'}. Inquiries: ${compare(t.inquiries, p.inquiries, before).replace(/^[NS]/, (c) => c.toLowerCase())}`,
          trendSection(d),
        ) +
        fold(
          'funnel',
          'From visit to inquiry',
          'The steps people take, and where they leave',
          `<ol class="ix-funnel">${d.funnel
            .map(
              (s, i) =>
                `<li><span class="ix-funnel-step">${esc(s.step)}</span><span class="ix-bar-track"><span class="ix-bar" data-tone="${i === d.funnel.length - 1 ? 'inquiries' : 'visitors'}" style="width:${t.visitors ? Math.max(s.visitors ? 1.5 : 0, (s.visitors / t.visitors) * 100).toFixed(1) : 0}%"></span></span><span class="ix-bar-value">${number.format(s.visitors)}<small>${pct(s.visitors, t.visitors)}</small></span></li>`,
            )
            .join('')}</ol>`,
        ) +
        fold(
          'campaigns',
          'Campaigns and referring sites',
          'Tracked links and websites that sent people',
          `<h3 class="rp-sub">Campaigns</h3>${
            d.campaigns.length
              ? `<table class="ix-table"><thead><tr><th scope="col">Campaign</th><th scope="col">Visitors</th><th scope="col">Inquiries</th></tr></thead><tbody>${d.campaigns
                  .map(
                    (c) =>
                      `<tr><th scope="row">${esc(c.name)}</th><td>${number.format(c.visitors)}</td><td>${number.format(c.inquiries)}</td></tr>`,
                  )
                  .join('')}</tbody></table>`
              : '<p class="ix-empty">No tracked links used yet. Make one above and use it in your next post or ad.</p>'
          }<h3 class="rp-sub">Referring sites</h3>${bars(
            d.referrers.map((r) => ({ label: r.name, value: r.visitors })),
            { empty: 'No visits from other websites in this period.' },
          )}`,
        ) +
        fold(
          'actions',
          'What visitors did',
          'Calls, downloads and calculator use',
          `<dl class="ix-actions">${eventLabels
            .map(
              ([id, label]) =>
                `<div><dt>${label}</dt><dd>${number.format(events[id]?.visitors || 0)}<small>${events[id]?.total > (events[id]?.visitors || 0) ? `${number.format(events[id].total)} times` : 'visitors'}</small></dd></div>`,
            )
            .join('')}</dl>`,
        ) +
        fold(
          'devices',
          'Phones, computers and tablets',
          'The screens people use, and top countries',
          devices(d.devices) +
            (d.countries.length
              ? `<p class="ix-countries"><span>Top countries</span>${d.countries
                  .map((c) => `${esc(regionName(c.name))} ${pct(c.visitors, t.visitors)}`)
                  .join(' · ')}</p>`
              : ''),
        ) +
        fold('pages', 'Page status', 'Visits per page, and any errors', pageStatus(pages, d)),
    )}${resetAnalyticsSection()}`;
  }
  // Short names, so the bars line up on phones.
  const divisionShort = {
    solar: 'Solar',
    construction: 'Construction',
    elevators: 'Elevators',
    prefabrication: 'Prefabrication',
    development: 'Real estate',
  };
  function compare(now, earlier, before) {
    if (!earlier) return now ? `None in the ${before}` : `Same as the ${before}`;
    const change = Math.round(((now - earlier) / earlier) * 100);
    if (!change) return `Same as the ${before}`;
    return `${Math.abs(change)}% ${change > 0 ? 'more' : 'fewer'} than the ${before}`;
  }
  const fold = (id, title, note, body) =>
    `<details class="rp-fold" data-fold="${id}"><summary class="of-row"><span class="of-row-text"><strong>${title}</strong><span>${note}</span></span>${icon('chevron_right')}</summary><div class="rp-fold-body">${body}</div></details>`;
  const foldCard = (folds) =>
    `<section class="of-card rp-more"><div class="of-head"><h2 class="of-title">More details</h2></div>${folds}</section>`;
  let resetStatusMessage = '';
  let resetFormOpen = false;
  function canResetAnalytics() {
    if (!live()) return false;
    const role = window.TechouseAdmin?.role;
    return !role || role === 'system_admin';
  }
  function resetAnalyticsSection() {
    if (!canResetAnalytics()) return '';
    return `<section class="rp-clear">${
      resetFormOpen
        ? `<form class="of-card of-pad of-fields" data-analytics-reset-form><div><h2 class="of-title">Clear all visitor numbers?</h2><p class="of-muted">This cannot be undone. Inquiries and website content stay.</p></div><label class="of-field">Your password<input type="password" name="password" autocomplete="current-password" required maxlength="256"></label><div class="of-actions"><button type="submit" class="button outline rp-danger">Clear visitor numbers</button><button type="button" class="of-link" data-analytics-reset-cancel>Cancel</button></div></form>`
        : `<button type="button" class="of-link of-danger" data-analytics-reset-open>${icon('delete')}Clear all visitor numbers</button><p class="of-muted">Asks for your password first. Inquiries and website content stay.</p>`
    }<p class="of-muted" data-analytics-reset-status role="status" aria-live="polite">${esc(resetStatusMessage)}</p></section>`;
  }
  function regionName(code) {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code;
    } catch {
      return code;
    }
  }
  function devices(list) {
    const total = list.reduce((s, d) => s + d.visitors, 0);
    if (!total) return '<p class="ix-empty">No visits in this period.</p>';
    const names = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet' };
    const order = ['mobile', 'desktop', 'tablet'].filter((id) => list.some((d) => d.name === id));
    const value = (id) => list.find((d) => d.name === id)?.visitors || 0;
    return `<div class="ix-split" role="img" aria-label="${order.map((id) => `${names[id]} ${pct(value(id), total)}`).join(', ')}">${order
      .map(
        (id, i) =>
          `<span data-slot="${i}" style="flex-grow:${value(id)}" title="${names[id]}: ${pct(value(id), total)}"></span>`,
      )
      .join('')}</div><ul class="ix-legend">${order
      .map(
        (id, i) =>
          `<li><span class="ix-key" data-slot="${i}"></span>${names[id]} <b>${pct(value(id), total)}</b><small>${number.format(value(id))}</small></li>`,
      )
      .join('')}</ul>`;
  }
  function pageStatus(pages, d) {
    const stats = new Map((d?.pages || []).map((p) => [p.path, p]));
    const last = new Map((d?.lastViews || []).map((p) => [p.path, p.last]));
    const errors = d?.errors || [];
    const known = new Set(pages.map(([path]) => path));
    const others = (d?.pages || []).filter((p) => !known.has(p.path));
    const otherViews = others.reduce((s, p) => s + p.views, 0);
    const health = (path) => {
      const count = errors.filter((e) => e.path === path).reduce((s, e) => s + e.total, 0);
      if (count)
        return `<span class="ix-health" data-health="warn">${icon('info')} ${count} script ${count === 1 ? 'error' : 'errors'}</span>`;
      if (!d) return '<span class="ix-health">N/A</span>';
      return stats.get(path)
        ? `<span class="ix-health" data-health="ok">${icon('check')} No errors reported</span>`
        : '<span class="ix-health">No visits in this period</span>';
    };
    return `<div class="ix-pages"><p class="of-muted">Every public page with its visits, what it shows now and any errors visitors hit. Check files confirms that datasheets and key images still load.</p><div class="ix-table-scroll"><table class="ix-table"><thead><tr><th scope="col">Page</th>${d ? '<th scope="col">Views</th><th scope="col">Visitors</th><th scope="col">Last visit</th>' : ''}<th scope="col">Content</th><th scope="col">Health</th></tr></thead><tbody>${pages
      .map(([path, label, content]) => {
        const s = stats.get(path);
        return `<tr><th scope="row"><a href="/#${path}" target="_blank" rel="noopener">${esc(label)}</a><small>${esc(path)}</small></th>${d ? `<td>${number.format(s?.views || 0)}</td><td>${number.format(s?.visitors || 0)}</td><td>${last.get(path) ? esc(ago(last.get(path))) : 'Never'}</td>` : ''}<td${content.warn ? ' class="ix-warn-text"' : ''}>${content.warn ? icon('info') + ' ' : ''}${esc(content.text)}</td><td>${health(path)}</td></tr>`;
      })
      .join('')}${
      d && others.length
        ? `<tr class="ix-other-row"><th scope="row">Project and news pages<small>${others.length} ${others.length === 1 ? 'page' : 'pages'}</small></th><td>${number.format(otherViews)}</td><td>N/A</td><td>N/A</td><td>Individual projects and posts</td><td>${errors.some((e) => !known.has(e.path)) ? '<span class="ix-health" data-health="warn">' + icon('info') + ' Errors reported</span>' : '<span class="ix-health">N/A</span>'}</td></tr>`
        : ''
    }</tbody></table></div><div class="ix-check"><button type="button" class="button outline small" data-check-files>Check files</button><p class="ix-check-result" role="status" aria-live="polite"></p></div>${
      errors.length
        ? `<h3 class="ix-subhead">Script errors visitors hit</h3><div class="ix-table-scroll"><table class="ix-table ix-errors"><thead><tr><th scope="col">Page</th><th scope="col">Message</th><th scope="col">Times</th><th scope="col">Last seen</th></tr></thead><tbody>${errors
            .map(
              (e) =>
                `<tr><th scope="row">${esc(e.path)}</th><td><code>${esc(e.detail)}</code></td><td>${number.format(e.total)}</td><td>${esc(ago(e.last))}</td></tr>`,
            )
            .join('')}</tbody></table></div>`
        : ''
    }</div>`;
  }
  async function checkFiles(root, ctx) {
    const result = root.querySelector('.ix-check-result'),
      button = root.querySelector('[data-check-files]');
    const files = [
      'assets/techouse-logo-horizontal.png',
      'assets/data/ph-places.json',
      ...ctx.divisions.map((d) => 'assets/' + d.image),
      ...(window.TechouseCatalogue?.datasheets() || []),
    ];
    button.disabled = true;
    result.textContent = `Checking ${files.length} files…`;
    const broken = [];
    let next = 0;
    async function worker() {
      while (next < files.length) {
        const file = files[next++];
        try {
          const response = await fetch(encodeURI('/' + file), {
            method: 'HEAD',
            cache: 'no-store',
          });
          if (!response.ok) broken.push(`${file} (${response.status})`);
        } catch {
          broken.push(`${file} (no response)`);
        }
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    button.disabled = false;
    result.dataset.health = broken.length ? 'warn' : 'ok';
    result.innerHTML = broken.length
      ? `${icon('info')} ${broken.length} of ${files.length} files did not load: ${broken.map(esc).join(', ')}`
      : `${icon('check')} All ${files.length} files load. Checked at ${esc(clock.format(new Date()))}.`;
  }
  function traffic(ctx) {
    const root = document.querySelector('#office-traffic');
    if (!root) return;
    const controls = document.querySelector('.rp-range');
    function draw() {
      if (!root.isConnected) return;
      const openFolds = [...root.querySelectorAll('.rp-fold[open]')].map((f) => f.dataset.fold);
      root.innerHTML = trafficBody(ctx);
      root.classList.remove('is-refreshing');
      root.querySelectorAll('.rp-fold').forEach((f) => (f.open = openFolds.includes(f.dataset.fold)));
      if (report) mountChart(root, report);
      const builder = root.querySelector('[data-link-builder]');
      if (builder) builder.elements.link.value = builtLink(builder);
      controls?.querySelectorAll('[data-report-days]').forEach((button) => {
        button.setAttribute(
          'aria-pressed',
          String(Number(button.dataset.reportDays) === reportDays),
        );
      });
      const stamp = document.querySelector('.ix-updated');
      if (stamp)
        stamp.textContent = report ? `Updated ${clock.format(new Date(report.generatedAt))}` : '';
    }
    async function refresh(days) {
      root.classList.add('is-refreshing');
      await loadReport(days);
      draw();
    }
    controls?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-report-days]');
      if (button) refresh(Number(button.dataset.reportDays));
      if (event.target.closest('[data-refresh-report]')) refresh(reportDays);
    });
    root.onclick = (event) => {
      if (event.target.closest('[data-refresh-report]')) refresh(reportDays);
      if (event.target.closest('[data-check-files]')) checkFiles(root, ctx);
      if (event.target.closest('[data-analytics-reset-open]')) {
        resetFormOpen = true;
        resetStatusMessage = '';
        draw();
        root.querySelector('[data-analytics-reset-form] input[name="password"]')?.focus();
      }
      if (event.target.closest('[data-analytics-reset-cancel]')) {
        resetFormOpen = false;
        resetStatusMessage = '';
        draw();
      }
    };
    root.oninput = root.onchange = (event) => {
      const form = event.target.closest('[data-link-builder]');
      if (form) form.elements.link.value = builtLink(form);
    };
    root.onsubmit = async (event) => {
      const resetForm = event.target.closest('[data-analytics-reset-form]');
      if (resetForm) {
        event.preventDefault();
        const submit = resetForm.querySelector('button[type="submit"]');
        const statusEl = root.querySelector('[data-analytics-reset-status]');
        const password = resetForm.elements.password.value;
        if (submit.disabled) return;
        submit.disabled = true;
        if (statusEl) statusEl.textContent = 'Clearing visitor numbers…';
        try {
          await api('admin/analytics/reset', {
            method: 'POST',
            body: JSON.stringify({ password }),
          });
          resetFormOpen = false;
          resetStatusMessage = 'Visitor numbers cleared. Inquiries and website content were kept.';
          await refresh(reportDays);
        } catch (error) {
          resetForm.elements.password.value = '';
          submit.disabled = false;
          if (statusEl) statusEl.textContent = error.message;
        }
        return;
      }
      const form = event.target.closest('[data-link-builder]');
      if (!form) return;
      event.preventDefault();
      const link = builtLink(form);
      const button = form.querySelector('button');
      try {
        await navigator.clipboard.writeText(link);
        button.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(form.elements.link);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        button.textContent = 'Select and copy';
      }
      setTimeout(() => (button.textContent = 'Copy link'), 2000);
    };
    draw();
    if (live()) refresh(reportDays);
  }
  function rangeControls() {
    if (!live()) return '';
    return `<div class="rp-range"><div><p id="rp-range-label">Show the last</p><div class="of-chips" role="group" aria-labelledby="rp-range-label">${[
      [7, '7 days'],
      [30, '30 days'],
      [90, '90 days'],
      [365, '12 months'],
    ]
      .map(
        ([days, label]) =>
          `<button type="button" class="of-chip" data-report-days="${days}" aria-pressed="${days === reportDays}">${label}</button>`,
      )
      .join(
        '',
      )}</div></div><div class="rp-updated"><span class="ix-updated" aria-live="polite"></span><button type="button" class="of-link" data-refresh-report>Refresh</button></div></div>`;
  }
  // The Inquiries tab shows how many requests nobody has opened yet.
  function syncTab() {
    if (records === null) return;
    const awaiting = counts().awaiting;
    document
      .querySelectorAll(':is(.admin-tabs, .office-menu-nav) [data-tab="inquiries"]')
      .forEach((tab) => {
        tab.querySelector('.tab-count')?.remove();
        if (awaiting)
          tab.insertAdjacentHTML(
            'beforeend',
            ` <span class="tab-count" title="Not opened yet">${awaiting}<span class="visually-hidden"> not opened</span></span>`,
          );
      });
  }
  function visitCalendar() {
    const root = document.querySelector('#office-visit-calendar');
    if (!root) return;
    if (!live()) {
      root.innerHTML = '<div class="of-card of-empty"><h2 class="of-title">Sign in to see visits</h2><p>Site visits are shared with the whole team on the live website.</p></div>';
      return;
    }
    const day = 86400000;
    const dateKey = (time) => new Date(time).toISOString().slice(0, 10);
    const today = Date.parse(dateKey(Date.now() + 8 * 3600000) + 'T00:00:00Z');
    const startOfWeek = (stamp) => stamp - new Date(stamp).getUTCDay() * day;
    const monthStart = (stamp, offset = 0) => {
      const date = new Date(stamp);
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);
    };
    const weekday = manila({ weekday: 'short' });
    const monthLabel = manila({ month: 'long', year: 'numeric' });
    let selected = today;
    let view = 'month';
    let request = 0;
    let picked = false;
    let visits = [];
    const isMonth = () => view === 'month';
    const range = () => {
      const first = startOfWeek(isMonth() ? monthStart(selected) : selected);
      const end = isMonth() ? monthStart(selected, 1) : first + 7 * day;
      return [first, first + Math.ceil((end - first) / (7 * day)) * 7 * day];
    };
    root.innerHTML = `<div class="of-stack"><p role="status" class="oh-saved" data-calendar-status></p>
      <section class="of-card oh-agenda" data-calendar-agenda></section>
      <section class="of-card" data-calendar-coming hidden></section></div>
    <div class="of-stack"><section class="of-card oh-cal" data-calendar-visits>
      <div class="oh-cal-head"><h2 class="of-title" data-calendar-range></h2><div role="group" aria-label="Calendar navigation">
        <button class="oh-step" type="button" data-calendar-step="-1">${icon('chevron_left')}</button>
        <button class="oh-step" type="button" data-calendar-step="1">${icon('chevron_right')}</button></div></div>
      <div data-calendar-grid></div>
      <p class="oh-key"><span><i class="oh-dot"></i>To confirm</span><span><i class="oh-dot" data-approved="true"></i>Confirmed</span><span>Philippine time</span></p>
      <div class="oh-cal-foot"><button type="button" class="of-link" data-calendar-view="month">Month</button><button type="button" class="of-link" data-calendar-view="week">Week</button><button type="button" class="of-link" data-calendar-today>Today</button><button type="button" class="of-link" data-calendar-refresh>Refresh</button></div>
    </section><section class="of-card" data-external-calendar hidden></section></div>`;
    const status = root.querySelector('[data-calendar-status]');
    const list = root;
    const grid = root.querySelector('[data-calendar-grid]');
    const agenda = root.querySelector('[data-calendar-agenda]');
    const comingUp = root.querySelector('[data-calendar-coming]');
    const external = root.querySelector('[data-external-calendar]');
    const rangeLabel = (stamp) => fullDate.format(new Date(stamp));
    const inquiryLink = (item) => '#/office/inquiries?id=' + encodeURIComponent(item.id);
    // One visit with its answer buttons. Only the first unanswered one gets the gold button.
    function entry(item, gold) {
      const waiting = needsAnswer(item);
      const past = visitTime(item.visit) <= new Date();
      const state = item.visit.approvedAt
        ? 'confirmed'
        : past
          ? 'time has passed, not confirmed'
          : 'waiting for your answer';
      return `<article class="oh-entry" data-visit-entry="${esc(item.id)}"><h2 class="of-title-lg">${esc(visitClock(item.visit))}, ${esc(item.name)}</h2><p class="oh-sub">${placeLine(item.division || item.topic ? shortKind(item) : '', item.location, state)}</p><div class="oh-contact">${
        waiting
          ? `<button type="button" class="button${gold ? '' : ' outline'}" data-visit-id="${esc(item.id)}" data-visit-action="approve">${icon('check')}Confirm visit</button>`
          : ''
      }<button type="button" class="button outline" data-visit-id="${esc(item.id)}" data-visit-action="release">Free up this time</button></div><a class="of-link" href="${inquiryLink(item)}">${icon('inbox')}Read the inquiry</a></article>`;
    }
    const known = () => (records || []).filter(isComing).sort(byVisit);
    // The calendar answer has no division, so borrow it from the inquiry itself.
    const whole = (item) => ({ ...(records || []).find((q) => q.id === item.id), ...item });
    function draw() {
      const [first, end] = range();
      const dates = Array.from({ length: (end - first) / day }, (_, index) => first + index * day);
      const visitsByDate = Map.groupBy(visits, (item) => item.visit.date);
      const coming = known();
      const waiting = coming.filter(needsAnswer);
      const lead = picked ? null : waiting[0];
      const shown = picked ? dateKey(selected) : lead?.visit.date;
      grid.innerHTML = `<table class="oh-grid" aria-label="${esc(root.querySelector('[data-calendar-range]').textContent)}"><thead><tr>${dates.slice(0, 7).map((stamp) => `<th scope="col">${weekday.format(stamp)}</th>`).join('')}</tr></thead><tbody>${dates.map((stamp, index) => {
        const date = dateKey(stamp);
        const entries = visitsByDate.get(date) || [];
        const open = entries.filter((item) => !item.visit.approvedAt).length;
        const label = `${rangeLabel(stamp)}${entries.length ? `, ${entries.length} ${entries.length === 1 ? 'visit' : 'visits'}${open ? `, ${open} to confirm` : ''}` : ''}`;
        return `${index % 7 === 0 ? '<tr>' : ''}<td><button type="button" class="oh-day" data-calendar-date="${date}" aria-label="${esc(label)}" aria-pressed="${date === shown}"${stamp === today ? ' aria-current="date"' : ''}${isMonth() && monthStart(stamp) !== monthStart(selected) ? ' data-outside-month' : ''}><span>${new Date(stamp).getUTCDate()}</span><span class="oh-dots">${entries.slice(0, 3).map((item) => `<i class="oh-dot" data-approved="${Boolean(item.visit.approvedAt)}"></i>`).join('')}</span></button></td>${index % 7 === 6 ? '</tr>' : ''}`;
      }).join('')}</tbody></table>`;
      const back =
        picked && waiting.length
          ? '<button type="button" class="of-link" data-calendar-waiting>See what is waiting</button>'
          : '';
      if (lead)
        agenda.innerHTML = `<p class="oh-over">${esc(longDay.format(visitTime(lead.visit)))}</p>${entry(lead, true)}`;
      else if (picked) {
        const entries = (visitsByDate.get(shown) || []).map(whole);
        const gold = entries.find(needsAnswer);
        agenda.innerHTML = `<p class="oh-over" tabindex="-1">${esc(longDay.format(selected))}</p>${
          entries.length
            ? entries.map((item) => entry(item, item === gold)).join('')
            : '<h2 class="of-title">No visits on this day</h2>'
        }${back}`;
      } else
        agenda.innerHTML = recordsError
          ? `<h2 class="of-title">Visit requests did not load</h2><p class="oh-lead">${esc(recordsError)} Choose Refresh under the calendar to try again.</p>`
          : '<h2 class="of-title-lg">No visits to answer</h2><p class="oh-lead">When a customer asks for a site visit, it shows up here. Pick a day in the calendar to see its visits.</p>';
      const rows = coming.filter((item) => item !== lead);
      comingUp.hidden = !rows.length;
      comingUp.innerHTML = `<div class="of-head"><h2 class="of-title">Coming up</h2></div>${rows
        .map(
          (item) =>
            `<button type="button" class="of-row" data-calendar-date="${esc(item.visit.date)}"><span class="of-row-text"><strong>${esc(item.name)}</strong><span>${placeLine(shortKind(item), item.location, needsAnswer(item) ? 'to confirm' : '')}</span></span><span class="of-row-side">${esc(visitDay.format(visitTime(item.visit)))}<br>${esc(visitClock(item.visit))}</span></button>`,
        )
        .join('')}`;
      shell().note(
        waiting.length
          ? `${count(waiting.length)} ${waiting.length === 1 ? 'visit is' : 'visits are'} waiting for your answer.`
          : recordsError
            ? 'Visit requests did not load.'
            : 'No visits are waiting for you.',
      );
    }
    async function refresh(message = '') {
      const current = ++request;
      const [first, end] = range();
      const query = new URLSearchParams({ from: dateKey(first), to: dateKey(end) });
      root.querySelector('[data-calendar-range]').textContent = isMonth()
        ? monthLabel.format(selected)
        : rangeLabel(first) + ' – ' + rangeLabel(end - day);
      root.querySelectorAll('[data-calendar-step]').forEach((button) => {
        const direction = Number(button.dataset.calendarStep) < 0 ? 'Previous' : 'Next';
        const label = direction + (isMonth() ? ' month' : ' week');
        button.setAttribute('aria-label', label);
        button.title = label;
      });
      root.querySelectorAll('[data-calendar-view]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.calendarView === view));
      });
      status.textContent = 'Loading site visits…';
      list.setAttribute('inert', '');
      external.hidden = true;
      const externalResult = api('admin/calendar?' + query).then(
        (value) => ({ value }),
        (error) => ({ error }),
      );
      try {
        const [data] = await Promise.all([api('admin/visits?' + query), load()]);
        if (current !== request || !root.isConnected) return;
        visits = data.visits;
        draw();
        status.textContent = message;
      } catch (error) {
        if (current !== request || !root.isConnected) return;
        grid.replaceChildren();
        comingUp.hidden = true;
        agenda.innerHTML =
          '<h2 class="of-title">Visits did not load</h2><p class="oh-lead">Check your connection, then choose Refresh under the calendar.</p>';
        status.textContent = error.message;
      }
      list.removeAttribute('inert');
      const { value, error } = await externalResult;
      if (current !== request || !root.isConnected || (!error && !value.configured)) return;
      external.hidden = false;
      external.innerHTML = `<div class="of-head"><h2 class="of-title">Team calendar</h2><p class="of-muted">From your connected calendar. Read only.</p></div>${
        error
          ? `<p class="oh-wait">${esc(error.message)}</p>`
          : value.events.length
            ? value.events
                .map((event) => {
                  const start = new Date(event.allDay ? event.start + 'T12:00:00+08:00' : event.start);
                  return `<div class="of-row oh-event"><span class="of-row-text"><strong>${esc(event.title)}</strong><span>${event.allDay ? 'All day' : esc(clock.format(start))}</span></span><span class="of-row-side">${esc(visitDay.format(start))}</span></div>`;
                })
                .join('')
            : '<p class="oh-wait">No team events in these dates.</p>'
      }`;
    }
    root.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.calendarDate) {
        const next = Date.parse(button.dataset.calendarDate + 'T00:00:00Z');
        const changeMonth = isMonth() && monthStart(next) !== monthStart(selected);
        const outside = next < range()[0] || next >= range()[1];
        selected = next;
        picked = true;
        const fromRow = !grid.contains(button);
        if (changeMonth || outside) await refresh();
        else draw();
        // The day's visits are above the calendar on phones, so go to them.
        if (fromRow || innerWidth <= 900) {
          agenda.scrollIntoView({ behavior: 'instant', block: 'nearest' });
          agenda.querySelector('.oh-over')?.focus({ preventScroll: true });
        } else
          grid.querySelector(`[data-calendar-date="${dateKey(selected)}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (button.hasAttribute('data-calendar-waiting')) {
        picked = false;
        draw();
        return;
      }
      if (!button.dataset.visitAction) {
        if (button.dataset.calendarView === view) return;
        if (button.hasAttribute('data-calendar-refresh')) recordsAt = 0;
        if (button.dataset.calendarView) view = button.dataset.calendarView;
        if (button.dataset.calendarStep) {
          const step = Number(button.dataset.calendarStep);
          selected = isMonth() ? monthStart(selected, step) : selected + step * 7 * day;
        }
        if (button.hasAttribute('data-calendar-today')) selected = today;
        refresh();
        return;
      }
      const item = [...visits, ...known()].find((entry) => entry.id === button.dataset.visitId);
      if (!item) return;
      const decision = button.dataset.visitAction;
      if (decision === 'release' && !confirm(freeUpQuestion))
        return;
      list.setAttribute('inert', '');
      try {
        await decideVisit(item, decision);
        refresh(decision === 'approve' ? 'Visit confirmed. Call or email to tell them.' : 'This time is free again.');
      } catch (error) {
        refresh(error.message);
      }
    });
    refresh();
  }

  function bugReport() {
    const form = document.querySelector('#office-bug-report');
    if (!form) return;
    const status = form.querySelector('[role="status"]');
    const destination = form.querySelector('[data-bug-destination]');
    const fields = form.querySelector('fieldset');
    const send = form.querySelector('button[type="submit"]');
    send.disabled = true;
    const history = document.querySelector('#office-bug-history');
    const historyStatus = history.querySelector('[data-bug-history-status]');
    const list = history.querySelector('[data-bug-history-list]');
    const more = history.querySelector('[data-bug-history-more]');
    const states = {
      submitted: 'Submitted',
      acknowledged: 'Acknowledged',
      in_progress: 'In progress',
      resolved: 'Resolved',
    };
    let cursor = null;
    let loadVersion = 0;
    let currentRecipient = 'dex@dexite.dev';
    const setupMessage = 'Email delivery is not configured yet. Connect an email provider in Settings, Email notifications, before sending.';

    async function loadHistory(append = false) {
      const version = ++loadVersion;
      more.disabled = true;
      historyStatus.textContent = 'Loading reports…';
      try {
        const { reports, next, deliveryReady, recipient } = await api('admin/bug-report' + (append ? '?before=' + cursor : ''));
        if (version !== loadVersion) return;
        if (!append) {
          list.replaceChildren();
          if (recipient) currentRecipient = recipient;
          if (destination) {
            destination.innerHTML = recipient
              ? `<span>Sending to</span> <strong>${esc(recipient)}</strong>`
              : '<span>Sending to</span> <strong>Not configured</strong>';
          }
          send.disabled = !deliveryReady;
          if (!deliveryReady) status.textContent = setupMessage;
          else if (status.textContent === setupMessage) status.textContent = '';
        }
        list.insertAdjacentHTML('beforeend', reports.map((report) => {
          const meta = [report.page, dateTime.format(report.sent_at)].filter(Boolean).join(' · ');
          return `
          <details class="office-bug-record" data-reference="${esc(report.reference)}">
            <summary><strong>${esc(report.title)}</strong><span data-bug-state>${esc(states[report.status])}</span><small>${esc(meta)}</small></summary>
            <div data-bug-detail></div>
          </details>`;
        }).join(''));
        cursor = next;
        more.hidden = !cursor;
        historyStatus.textContent = !append && !reports.length ? 'Sent bug reports will appear here.' : '';
      } catch (error) {
        if (version === loadVersion) {
          historyStatus.textContent = error.message;
          if (!append && send.disabled) status.textContent = error.message;
        }
      } finally {
        if (version === loadVersion) more.disabled = false;
      }
    }

    async function loadDetail(record, saved = false) {
      const detail = record.querySelector('[data-bug-detail]');
      detail.textContent = 'Loading report…';
      try {
        const { report, updates } = await api('admin/bug-report?reference=' + encodeURIComponent(record.dataset.reference));
        const state = updates[0]?.status || 'submitted';
        record.querySelector('[data-bug-state]').textContent = states[state];
        const description = [
          ['Page or screen', report.page],
          ['What happened', report.actual],
          ['Steps to reproduce', report.steps],
          ['Expected result', report.expected],
        ]
          .filter(([, text]) => text)
          .map(([label, text]) => `<dt>${label}</dt><dd>${esc(text)}</dd>`)
          .join('');
        detail.innerHTML = `
          <p>Reference ${esc(report.reference)} · Reported by ${esc(report.reporter)}</p>
          ${report.attachment_name ? `<p>Attachment emailed with report: ${esc(report.attachment_name)}</p>` : ''}
          <dl>${description}</dl>
          <h3>Updates</h3>
          ${updates.length ? `<ol>${updates.map((update) => `<li><strong>${esc(states[update.status])}</strong> · ${esc(update.author)} · ${esc(dateTime.format(update.created_at))}<p>${esc(update.note)}</p></li>`).join('')}</ol>` : '<p>No updates yet.</p>'}
          ${updates.length === 100 ? '<p>Showing the latest 100 updates.</p>' : ''}
          <form data-bug-update>
            <div><label for="bug-status-${report.id}">Status</label><select id="bug-status-${report.id}" name="status">${Object.entries(states).map(([key, label]) => `<option value="${key}"${key === state ? ' selected' : ''}>${label}</option>`).join('')}</select></div>
            <label>Update note <textarea name="note" rows="2" maxlength="2000" required></textarea></label>
            <button class="button small" type="submit">Save update</button>
            <p role="status">${saved ? 'Update saved.' : ''}</p>
          </form>`;
        detail.querySelector('form').addEventListener('submit', async (event) => {
          event.preventDefault();
          const updateForm = event.currentTarget;
          const submit = updateForm.querySelector('button');
          if (submit.disabled) return;
          const message = updateForm.querySelector('[role="status"]');
          const values = Object.fromEntries(new FormData(updateForm));
          submit.disabled = true;
          message.textContent = 'Saving update…';
          try {
            await api('admin/bug-report/update', {
              method: 'POST',
              body: JSON.stringify({ ...values, reference: record.dataset.reference }),
            });
            await loadDetail(record, true);
            detail.querySelector('button')?.focus({ preventScroll: true });
          } catch (error) {
            message.textContent = error.message;
            submit.disabled = false;
          }
        });
      } catch (error) {
        detail.textContent = error.message;
      }
    }

    list.addEventListener('toggle', (event) => {
      const record = event.target.closest('[data-reference]');
      if (record?.open) void loadDetail(record);
    }, true);
    more.addEventListener('click', () => loadHistory(true));
    document.querySelector('[data-bug-history-jump]').addEventListener('click', () => history.focus());
    void loadHistory();

    let id = crypto.randomUUID();
    form.addEventListener('input', () => {
      id = crypto.randomUUID();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (fields.disabled || send.disabled) return;
      const data = Object.fromEntries(new FormData(form));
      const file = data.attachment;
      delete data.attachment;
      if (file.size > 2 * 1024 * 1024) {
        status.textContent = 'Choose a file up to 2 MB.';
        return;
      }
      fields.disabled = true;
      status.textContent = `Sending report to ${currentRecipient}…`;
      try {
        if (file.name) {
          const reader = new FileReader();
          const encoded = await new Promise((resolve, reject) => {
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(Error('The attachment could not be read.'));
            reader.readAsDataURL(file);
          });
          data.attachment = { name: file.name, content: encoded.split(',')[1] };
        }
        const result = await api('admin/bug-report', {
          method: 'POST',
          body: JSON.stringify({ ...data, id }),
        });
        form.reset();
        id = crypto.randomUUID();
        status.textContent = `Bug report sent to ${result.recipient || currentRecipient}. Reference ${result.reference}`;
        void loadHistory();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        fields.disabled = false;
      }
    });
  }

  function editContact() {
    const form = document.querySelector('#office-contact-form');
    if (!form) return;
    const button = form.querySelector('button[type="submit"]');
    const status = form.querySelector('[role="status"]');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      const details = Object.fromEntries(
        [...new FormData(form)].map(([key, value]) => [key, value.trim()]),
      );
      button.disabled = true;
      status.textContent = 'Saving contact details…';
      try {
        await window.TechouseContent.saveContact(details);
        window.TechouseLeaveGuard?.markSaved(form);
        window.TechouseSettingsLock?.lock();
        status.textContent = 'Contact details saved. They are locked again.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
  }

  function mount(path, ctx) {
    load().then(syncTab);
    if (path === '/office') overview(ctx);
    if (path === '/office/inquiries') inquiries(ctx);
    if (path === '/office/calendar') visitCalendar();
    if (path === '/office/bug-report') bugReport();
    if (path === '/office/contact') editContact();
    if (path === '/office/traffic') traffic(ctx);
  }
  const counts = () => ({
    awaiting: (records || []).filter((q) => !q.seenAt && q.status !== 'spam').length,
    known: records !== null,
  });
  return { mount, rangeControls, load, counts, statusName, divisionNames };
})();
