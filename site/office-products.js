/** Back office → Solar products: edit the Skyworth equipment catalogue shown on the solar pages.
 * Saves the whole list into the shared content record (content.products) through TechouseContent.
 */
window.TechouseProducts = (() => {
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const icon = (name) => window.TechouseIcons.icon(name);
  const catalogue = () => window.TechouseCatalogue;
  const categories = () => Object.entries(catalogue().labels);
  const fileName = (path) => decodeURIComponent(String(path).split('/').pop());
  const STEPS = [
    ['photo', 'Photo'],
    ['basics', 'Basics'],
    ['specs', 'Specs'],
    ['extras', 'Extras'],
  ];
  let list = [],
    draft = null,
    dirty = false,
    filter = 'all',
    query = '',
    ordering = false,
    confirming = false,
    saving = false,
    message = '',
    step = 'photo',
    // 'form' shows the list or the editor; 'page' shows the real category page.
    panel = 'form',
    previewCategory = 'panels',
    previewSize = 'desktop',
    frame = null,
    frameReady = false,
    previewTimer = 0;

  const saved = () => Array.isArray(window.TechouseContent.snapshot().products);
  function reload() {
    list = structuredClone(catalogue().all());
  }
  const blank = (category = 'panels') => ({
    id: 'product-' + crypto.randomUUID().slice(0, 8),
    category,
    status: 'draft',
    title: '',
    subtitle: '',
    capacity: '',
    specs: [''],
    image: '',
    websiteModel: '',
    imageSource: '',
    pdf: '',
    isNew: true,
  });
  function select(product) {
    draft = product ? structuredClone(product) : null;
    if (draft) previewCategory = draft.category;
    if (draft && !draft.specs?.length) draft.specs = [''];
    dirty = false;
    confirming = false;
    message = '';
  }
  // The address says what is open: the list, ?new=<category> or ?id=<product>.
  function readRoute() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const product = list.find((p) => p.id === params.get('id'));
    const wanted = params.get('new');
    select(
      product ||
        (wanted !== null
          ? blank(Object.hasOwn(catalogue().labels, wanted) ? wanted : 'panels')
          : null),
    );
  }
  const stored = () => (draft ? list.find((p) => p.id === draft.id) : null);
  const stateLine = () => {
    const item = stored();
    if (!item) return dirty ? 'New product. Not saved yet.' : 'New product.';
    return (
      (item.status === 'draft' ? 'Draft. ' : 'On the website. ') +
      (dirty ? 'Not saved yet.' : 'All changes saved.')
    );
  };
  /** The page before mount() fills it. */
  function page(top, tabs) {
    reload();
    readRoute();
    const head = draft
      ? top(
          esc(stored()?.title || 'New product'),
          stateLine(),
          '<button type="button" class="button outline" data-save-product-draft form="product-form">Save draft</button><button type="submit" class="button" data-publish-product form="product-form">Publish</button>',
          { back: ['Products', '/office/products'], form: true },
        )
      : top('Products', 'Solar equipment shown on the website.');
    return `<section class="container admin-shell">${head}${draft ? '' : tabs('products')}<div id="office-products"></div></section>`;
  }
  // Resize an upload in the browser. WebP keeps the transparent backgrounds of product cut-outs.
  async function resize(file) {
    if (
      !file ||
      !(
        /^image\/(jpe?g|pjpeg|png|webp|hei[cf])$/i.test(file.type) ||
        /\.(jpe?g|jfif|png|webp|hei[cf])$/i.test(file.name || '')
      )
    )
      throw Error('Choose a JPEG, PNG or WebP image.');
    if (file.size > 15 * 1024 * 1024) throw Error('Choose an image smaller than 15 MB.');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let url = canvas.toDataURL('image/webp', 0.86);
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/png');
    if (url.length > 680_000) url = canvas.toDataURL('image/webp', 0.7);
    if (url.length > 680_000)
      throw Error('This image is still too large after resizing. Try a simpler image.');
    return url;
  }

  // ---------- Rendering ----------
  function row(p, index, group) {
    const title = esc(p.title || 'Untitled product');
    const text = `<span class="oc-thumb">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : icon(p.category === 'panels' ? 'solar_power' : 'electric_bolt')}</span><span class="of-row-text"><strong>${title}</strong><span>${esc([p.capacity, p.subtitle].filter(Boolean).join(' · ') || 'No details yet')}</span></span>`;
    if (!ordering)
      return `<li><button type="button" class="of-row oc-row" data-pick-product="${esc(p.id)}">${text}<span class="of-row-side">${p.status === 'draft' ? 'Draft' : 'Published'}</span></button></li>`;
    const move = (way, name, off) =>
      `<button type="button" data-move-product="${esc(p.id)}" data-direction="${way}"${off ? ' disabled' : ''} aria-label="Move ${title} ${name}">${icon('arrow_' + name + 'ward')}</button>`;
    return `<li class="of-row oc-row oc-ordering">${text}<span class="oc-move">${move(-1, 'up', index === 0)}${move(1, 'down', index === group.length - 1)}</span></li>`;
  }
  const matches = (p) =>
    `${p.title} ${p.subtitle} ${p.capacity}`.toLowerCase().includes(query.trim().toLowerCase());
  function groupsView() {
    const groups = categories()
      .filter(([id]) => filter === 'all' || filter === id)
      .map(([id, label]) => {
        const group = list.filter((p) => p.category === id);
        const found = group.filter(matches);
        if (query.trim() && !found.length) return '';
        const shown = group.filter((p) => p.status !== 'draft').length;
        const drafts = group.length - shown;
        return `<section class="of-card oc-group"><div class="oc-group-head"><h2 class="of-title">${esc(label)}</h2><span>${shown} shown${drafts ? ` · ${drafts} draft${drafts > 1 ? 's' : ''}` : ''}</span></div>${
          group.length
            ? `<ol>${found.map((p) => row(p, group.indexOf(p), group)).join('')}</ol>`
            : `<div class="of-empty"><p class="of-muted">Nothing here yet. Until you add one, visitors are asked to contact the team.</p><button type="button" class="of-link" data-new-product="${id}">${icon('add')}Add to ${esc(label.toLowerCase())}</button></div>`
        }</section>`;
      })
      .join('');
    return (
      groups ||
      '<div class="of-card of-empty"><h2 class="of-title">No products found</h2><p class="of-muted">Try another word, or show all products.</p><button type="button" class="of-link" data-clear-products>Show all products</button></div>'
    );
  }
  function listView() {
    return `<div class="oc-tools"><label class="oc-search">${icon('search')}<input type="search" data-search-products placeholder="Search products" aria-label="Search products" value="${esc(query)}"></label><button type="button" class="button" data-new-product="">${icon('add')}Add a product</button></div><div class="oc-filters"><div class="of-chips" role="group" aria-label="Show">${[
      ['all', 'All'],
      ...categories(),
    ]
      .map(
        ([id, label]) =>
          `<button type="button" class="of-chip" data-product-view="${id}" aria-pressed="${filter === id}">${esc(label)}</button>`,
      )
      .join(
        '',
      )}</div><div class="of-actions"><button type="button" class="of-link" data-order-products aria-pressed="${ordering}">${ordering ? 'Done' : 'Change order'}</button><button type="button" class="of-link" data-panel="page">${icon('visibility')}See the page</button></div></div><p class="ix-save-state oc-message" role="status">${esc(message)}</p><div class="of-stack oc-groups">${groupsView()}</div>${saved() ? '' : '<p class="of-muted oc-note">This is the built-in Skyworth list. You can change any of it.</p>'}`;
  }
  const field = (label, control, hint = '') =>
    `<label class="of-field">${label}${control}${hint ? `<small>${hint}</small>` : ''}</label>`;
  function datasheetField(p) {
    const bundled = catalogue().bundledDatasheets();
    const external = /^https:\/\//.test(p.pdf);
    const mode = p.pdfMode || (!p.pdf ? 'none' : external ? 'link' : 'site');
    const onSite = bundled.includes(p.pdf)
      ? bundled
      : p.pdf && !external
        ? [p.pdf, ...bundled]
        : bundled;
    return `<fieldset class="of-field"><legend>Datasheet</legend><div class="of-chips">${[
      ['site', 'On this website'],
      ['link', 'Link to a PDF'],
      ['none', 'None'],
    ]
      .map(
        ([value, label]) =>
          `<label class="of-chip"><input type="radio" name="pdfMode" value="${value}" ${mode === value ? 'checked' : ''}>${label}</label>`,
      )
      .join('')}</div>${
      mode === 'site'
        ? `<select name="pdfSite" aria-label="Datasheet on this website">${onSite.map((path) => `<option value="${esc(path)}" ${p.pdf === path ? 'selected' : ''}>${esc(fileName(path))}</option>`).join('')}</select>`
        : mode === 'link'
          ? `<input name="pdfLink" type="url" inputmode="url" placeholder="https://…/datasheet.pdf" value="${esc(external ? p.pdf : '')}" aria-label="Datasheet link"><small>A public link, for example the maker’s own PDF.</small>`
          : '<small>Visitors see only the Enquire link.</small>'
    }</fieldset>`;
  }
  function photoStep(p) {
    const options = [
      ...new Set(
        catalogue()
          .builtIn()
          .map((b) => b.image),
      ),
    ];
    const bundled = options.includes(p.image);
    return `<div><h2 class="of-title">Photo</h2><p class="of-muted">One clear picture of the product.</p></div><div class="oc-product-photo">${p.image ? `<img src="${esc(p.image)}" alt="Current product photo">` : '<span>No photo yet</span>'}</div><div class="of-actions"><label class="button outline oc-upload">${icon('add_photo_alternate')}${p.image ? 'Change photo' : 'Add a photo'}<input class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" data-product-image></label>${p.image ? '<button type="button" class="of-link" data-clear-image>Remove photo</button>' : ''}</div>${field(
      'Or use a photo already on the website',
      `<select name="imagePick"><option value="">${p.image && !bundled ? 'Uploaded photo' : 'Choose a photo'}</option>${options.map((path) => `<option value="${esc(path)}" ${p.image === path ? 'selected' : ''}>${esc(fileName(path))}</option>`).join('')}</select>`,
    )}`;
  }
  function visitorCard(p) {
    return `<div class="of-card oc-visitor" data-product><div class="oc-visitor-photo">${p.image ? `<img src="${esc(p.image)}" alt="">` : '<span>No photo yet</span>'}</div><div><strong>${esc(p.title.trim() || 'Product name')}</strong><span>${esc([p.capacity, p.subtitle].filter(Boolean).join(' · ') || 'Capacity and short description')}</span></div></div>`;
  }
  function editorView() {
    const p = draft;
    const exists = stored();
    const panelOf = window.TechouseOfficeShell.stepPanel;
    const input = (name, max, hint, extra = '') =>
      `<input name="${name}" maxlength="${max}" value="${esc(p[name])}" placeholder="${hint}"${extra}>`;
    const basics = `${field('Product name', input('title', 120, 'e.g. QM210RTHCD Series', ' required'))}<div class="of-fields-2">${field(
      'Category',
      `<select name="category">${categories()
        .map(
          ([id, label]) =>
            `<option value="${id}" ${p.category === id ? 'selected' : ''}>${esc(label)}</option>`,
        )
        .join('')}</select>`,
    )}${field('Power or capacity', input('capacity', 80, 'e.g. 620–640 W'))}</div>${field('Short description', input('subtitle', 160, 'e.g. N-type bifacial modules'))}`;
    const specs = `<div><h2 class="of-title">Specs</h2><p class="of-muted">Up to eight short lines, shown under Technical details.</p></div><ol class="oc-specs">${p.specs
      .map(
        (spec, i) =>
          `<li><input name="spec" maxlength="200" value="${esc(spec)}" aria-label="Spec line ${i + 1}" placeholder="e.g. Up to 23.7% module efficiency"><button type="button" data-remove-spec="${i}" aria-label="Remove line ${i + 1}">${icon('close')}</button></li>`,
      )
      .join(
        '',
      )}</ol>${p.specs.length < 8 ? `<div><button type="button" class="of-link" data-add-spec>${icon('add')}Add a line</button></div>` : ''}`;
    const extras = `${datasheetField(p)}${field('Model in the photo (optional)', input('websiteModel', 80, 'e.g. G12R SERIES'), 'Only if the photo shows a related model. Visitors see “Pictured: …”.')}${field('Where the photo came from (optional)', input('imageSource', 400, 'https://www.skyworth-pv.com/…', ' type="url" inputmode="url"'))}`;
    return `<div class="of-split"><form class="of-card oc-form" id="product-form" data-product-form data-step-holder novalidate>${window.TechouseOfficeShell.stepTabs(STEPS, 'product-step')}<p class="ix-save-state oc-status" role="status" tabindex="-1">${esc(message)}</p>${panelOf('product-step', 'photo', photoStep(p), { first: true, next: ['basics', 'basics'] })}${panelOf('product-step', 'basics', basics, { next: ['specs', 'specs'] })}${panelOf('product-step', 'specs', specs, { next: ['extras', 'extras'] })}${panelOf('product-step', 'extras', extras)}</form><aside class="of-stack"><div class="of-preview"><p>As visitors see it</p><div data-preview>${visitorCard(clean(p))}</div></div><div class="oc-quiet"><button type="button" class="of-link" data-panel="page">${icon('visibility')}See it on the page</button><button type="button" class="of-link" data-cancel-product${dirty ? '' : ' hidden'}>${icon('undo')}Undo my changes</button>${
      exists
        ? `${exists.status === 'draft' ? '' : `<button type="button" class="of-link" data-unpublish-product>${icon('visibility_off')}Take off the website</button>`}${
            confirming
              ? `<div class="oc-confirm"><p>Remove “${esc(p.title)}” from the website? This cannot be undone.</p><button type="button" class="button outline" data-confirm-delete-product>Remove product</button><button type="button" class="button outline" data-keep-product>Keep product</button></div>`
              : `<button type="button" class="of-link of-danger" data-delete-product>${icon('delete')}Remove product</button>`
          }`
        : ''
    }</div></aside></div>`;
  }
  function clean(p) {
    const { isNew, pdfMode, ...rest } = p;
    return { ...rest, specs: rest.specs.map((s) => s.trim()).filter(Boolean) };
  }

  // ---------- Page preview ----------
  // The public category page in a frame, fed the unsaved list (the edited product merged in).
  function previewProducts() {
    if (!draft) return list.map(clean);
    // A draft is shown here too, so staff can check it in place before publishing.
    const edited = { ...clean(draft), status: 'published' };
    return list.some((p) => p.id === edited.id)
      ? list.map((p) => (p.id === edited.id ? edited : clean(p)))
      : [...list.map(clean), edited];
  }
  function previewURL() {
    const url = new URL(location.href);
    if (url.pathname.endsWith('/office.html'))
      url.pathname = url.pathname.replace(/office\.html$/, '');
    url.search = '?products-preview=1';
    url.hash = '/divisions/solar/products/' + previewCategory;
    return url.href;
  }
  function sendPreview() {
    clearTimeout(previewTimer);
    if (!frame?.isConnected || !frameReady || panel !== 'page') return;
    previewTimer = setTimeout(() => {
      frame.contentWindow?.postMessage(
        {
          type: 'techouse-products-preview',
          products: previewProducts(),
          category: previewCategory,
          focus: draft && draft.category === previewCategory ? draft.id : '',
        },
        location.origin,
      );
    }, 120);
  }
  window.addEventListener('message', (event) => {
    if (
      frame &&
      event.source === frame.contentWindow &&
      event.origin === location.origin &&
      event.data?.type === 'techouse-products-preview-ready'
    ) {
      frameReady = true;
      sendPreview();
    }
  });
  function pagePane() {
    const chip = (kind, id, label) =>
      `<button type="button" class="of-chip" data-preview-${kind}="${id}" aria-pressed="false">${esc(label)}</button>`;
    return `<button type="button" class="of-link" data-panel="form">${icon('arrow_back')}<span data-page-back></span></button><div class="oc-filters"><div class="of-chips" role="group" aria-label="Category to preview">${categories()
      .map(([id, label]) => chip('category', id, label))
      .join(
        '',
      )}</div><div class="of-chips" role="group" aria-label="Screen size">${chip('size', 'desktop', 'Computer')}${chip('size', 'phone', 'Phone')}</div></div><p class="px-page-note of-muted" role="status" aria-live="polite"></p><div class="px-page-viewport of-card"><iframe title="Preview of the product page"></iframe></div>`;
  }
  function fitFrame(root) {
    const viewport = root.querySelector('.px-page-viewport');
    if (!viewport || !frame) return;
    const width = previewSize === 'phone' ? 390 : 1440;
    const scale = Math.min(1, viewport.clientWidth / width);
    const height = viewport.clientHeight;
    frame.style.width = width + 'px';
    frame.style.height = Math.round(height / scale) + 'px';
    frame.style.transform = `scale(${scale})`;
    frame.style.left = Math.max(0, (viewport.clientWidth - width * scale) / 2) + 'px';
  }
  function syncPagePane(root) {
    const pane = root.querySelector('.oc-page');
    pane.querySelector('[data-page-back]').textContent = draft ? 'Back to editing' : 'Back to the list';
    pane
      .querySelectorAll('[data-preview-category]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.previewCategory === previewCategory)),
      );
    pane
      .querySelectorAll('[data-preview-size]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.previewSize === previewSize)),
      );
    const note = pane.querySelector('.px-page-note');
    note.textContent = !draft
      ? 'The published catalogue, as visitors see it. Links on the page are switched off.'
      : draft.category !== previewCategory
        ? `“${draft.title || 'This product'}” is in ${catalogue().labels[draft.category]}. Choose that category to see it.`
        : stored()?.status === 'published'
          ? `“${draft.title || 'This product'}” is outlined on the page${dirty ? ', with your unsaved changes' : ''}.`
          : `“${draft.title || 'This product'}” is not on the website yet. This is how it will look once published.`;
    if (panel === 'page' && !frame.getAttribute('src')) {
      frameReady = false;
      frame.src = previewURL();
    }
    fitFrame(root);
    sendPreview();
  }

  // ---------- Mount ----------
  function mount() {
    const root = document.querySelector('#office-products');
    if (!root) return;
    const shell = window.TechouseOfficeShell;
    panel = 'form';
    previewSize = matchMedia('(max-width: 900px)').matches ? 'phone' : 'desktop';
    // The preview frame is built once; draw() refreshes the list or the editor beside it.
    root.innerHTML = `<div class="oc-view oc-main"></div><div class="oc-view oc-page" hidden>${pagePane()}</div>`;
    const main = root.querySelector('.oc-main');
    frame = root.querySelector('.px-page-viewport iframe');
    frameReady = false;
    new ResizeObserver(() => fitFrame(root)).observe(root.querySelector('.px-page-viewport'));
    function draw(focus) {
      if (!root.isConnected) return;
      const keep = step;
      main.innerHTML = draft ? editorView() : listView();
      if (draft) {
        shell.openStep(main.querySelector('[data-product-form]'), keep);
        shell.note(stateLine());
      }
      main.hidden = panel === 'page';
      root.querySelector('.oc-page').hidden = panel !== 'page';
      syncPagePane(root);
      if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
    }
    root.addEventListener('office-step', (event) => (step = event.detail.id));
    function readForm(form) {
      const f = form.elements;
      draft.category = f.category.value;
      draft.title = f.title.value;
      draft.capacity = f.capacity.value;
      draft.subtitle = f.subtitle.value;
      draft.specs = [...form.querySelectorAll('[name="spec"]')].map((input) => input.value);
      draft.websiteModel = f.websiteModel.value;
      draft.imageSource = f.imageSource.value.trim();
      const mode = f.pdfMode.value;
      draft.pdfMode = mode;
      draft.pdf =
        mode === 'none'
          ? ''
          : mode === 'link'
            ? (f.pdfLink?.value.trim() ?? '')
            : (f.pdfSite?.value ?? catalogue().bundledDatasheets()[0]);
    }
    async function save(next, success) {
      saving = true;
      try {
        await window.TechouseContent.saveProducts(next.map(clean));
        reload();
        message = success;
        return true;
      } catch (error) {
        message = error.message;
        return false;
      } finally {
        saving = false;
      }
    }
    let photoReady = null;
    // Save draft, Publish and Take off the website all save every step of the form.
    async function saveProduct(status) {
      // A photo still being prepared belongs to this save.
      if (photoReady) {
        shell.note('Preparing photo…');
        if (!(await photoReady)) return;
      }
      if (saving || !root.isConnected) return;
      const form = main.querySelector('[data-product-form]');
      readForm(form);
      const stop = (text, at, focus) => {
        message = text;
        step = at;
        draw(focus);
      };
      if (!draft.title.trim())
        return stop('Add a product name before saving.', 'basics', '[name="title"]');
      if (draft.pdf && /^https?:/.test(draft.pdf) && !/^https:\/\/\S+$/.test(draft.pdf))
        return stop('Datasheet links must start with https://', 'extras', '[name="pdfLink"]');
      if (draft.imageSource && !/^https:\/\/\S+$/.test(draft.imageSource))
        return stop('Photo links must start with https://', 'extras', '[name="imageSource"]');
      const product = { ...clean(draft), status, updatedAt: new Date().toISOString() };
      const exists = !!stored();
      form.inert = true;
      shell.note('Saving…');
      const ok = await save(
        exists ? list.map((p) => (p.id === product.id ? product : p)) : [...list, product],
        `${exists ? 'Saved' : 'Added'} “${product.title}”${status === 'draft' ? ' as a draft' : ''}.`,
      );
      if (!root.isConnected) {
        if (ok) dirty = false;
        return;
      }
      if (ok) {
        const note = message;
        select(stored());
        message = note;
        const title = document.querySelector('.office-view h1');
        if (title) title.textContent = product.title;
        TechouseRouter.replace('/office/products?id=' + encodeURIComponent(product.id));
      }
      draw('.ix-save-state');
    }
    // Opening a product is a new address, so the unsaved check and the browser's Back both work.
    const open = (query) => {
      step = 'photo';
      TechouseRouter.go('/office/products' + query);
    };
    root.onclick = async (event) => {
      const at = (selector) => event.target.closest(selector);
      if (at('[data-panel]')) {
        panel = at('[data-panel]').dataset.panel;
        draw(panel === 'page' ? '.oc-page [data-panel]' : '.oc-main [data-panel]');
        window.scrollTo({ top: 0, behavior: 'instant' });
        return;
      }
      if (at('[data-preview-category]')) {
        previewCategory = at('[data-preview-category]').dataset.previewCategory;
        return syncPagePane(root);
      }
      if (at('[data-preview-size]')) {
        previewSize = at('[data-preview-size]').dataset.previewSize;
        return syncPagePane(root);
      }
      if (at('[data-product-view]')) {
        filter = at('[data-product-view]').dataset.productView;
        return draw(`[data-product-view="${filter}"]`);
      }
      if (at('[data-clear-products]')) {
        filter = 'all';
        query = '';
        return draw('[data-search-products]');
      }
      if (at('[data-order-products]')) {
        ordering = !ordering;
        message = ordering ? 'Use the arrows. Each move is saved.' : '';
        return draw('[data-order-products]');
      }
      const pick = at('[data-pick-product]');
      if (pick) return open('?id=' + encodeURIComponent(pick.dataset.pickProduct));
      const add = at('[data-new-product]');
      if (add)
        return open('?new=' + (add.dataset.newProduct || (filter === 'all' ? 'panels' : filter)));
      const move = at('[data-move-product]');
      if (move) {
        if (saving) return;
        const id = move.dataset.moveProduct;
        const item = list.find((p) => p.id === id);
        const group = list.filter((p) => p.category === item.category);
        const swap = group[group.indexOf(item) + Number(move.dataset.direction)];
        if (!swap) return;
        const next = list.slice();
        const a = next.indexOf(item),
          b = next.indexOf(swap);
        [next[a], next[b]] = [next[b], next[a]];
        list = next;
        message = 'Saving…';
        draw();
        const ok = await save(next, 'Order saved.');
        if (!ok) reload();
        draw();
        (
          root.querySelector(
            `[data-move-product="${CSS.escape(id)}"][data-direction="${move.dataset.direction}"]:not([disabled])`,
          ) || root.querySelector(`[data-move-product="${CSS.escape(id)}"]:not([disabled])`)
        )?.focus();
        return;
      }
      const form = main.querySelector('[data-product-form]');
      if (!form || saving) return;
      if (at('[data-add-spec]')) {
        readForm(form);
        draft.specs.push('');
        dirty = true;
        draw();
        root.querySelectorAll('[name="spec"]')[draft.specs.length - 1]?.focus();
        return;
      }
      const removeSpec = at('[data-remove-spec]');
      if (removeSpec) {
        readForm(form);
        draft.specs.splice(Number(removeSpec.dataset.removeSpec), 1);
        if (!draft.specs.length) draft.specs = [''];
        dirty = true;
        return draw('[data-add-spec]');
      }
      if (at('[data-clear-image]')) {
        readForm(form);
        draft.image = '';
        dirty = true;
        return draw('[data-product-image]');
      }
      if (at('[data-cancel-product]')) {
        if (!confirm('Undo every change you made to this product?')) return;
        select(stored() || blank(draft.category));
        return draw('.ix-save-state');
      }
      if (at('[data-unpublish-product]')) {
        const question = dirty
          ? 'Take this product off the website? The changes you typed are saved with it as a draft.'
          : 'Take this product off the website? It stays here as a draft.';
        return confirm(question) && saveProduct('draft');
      }
      if (at('[data-delete-product]') || at('[data-keep-product]')) {
        readForm(form);
        confirming = !confirming;
        return draw(confirming ? '[data-keep-product]' : '[data-delete-product]');
      }
      if (at('[data-confirm-delete-product]')) {
        const note = `Removed “${draft.title}”.`;
        if (
          await save(
            list.filter((p) => p.id !== draft.id),
            note,
          )
        ) {
          dirty = false;
          window.showToast?.(note);
          TechouseRouter.go('/office/products', { replace: true });
          return;
        }
        return draw('.ix-save-state');
      }
    };
    // Save draft sits in the page header, outside this element.
    document
      .querySelector('[data-save-product-draft]')
      ?.addEventListener('click', () => {
        if (
          stored()?.status === 'published' &&
          !confirm('Saving as a draft takes this product off the website. Continue?')
        )
          return;
        panel = 'form';
        saveProduct('draft');
      });
    root.onsubmit = (event) => {
      if (!event.target.closest('[data-product-form]')) return;
      event.preventDefault();
      panel = 'form';
      saveProduct('published');
    };
    // Enter in a field must not publish by accident; only the Publish button does.
    root.onkeydown = (event) => {
      if (event.key === 'Enter' && event.target.matches('[data-product-form] input'))
        event.preventDefault();
    };
    root.oninput = (event) => {
      if (event.target.matches('[data-search-products]')) {
        query = event.target.value;
        root.querySelector('.oc-groups').innerHTML = groupsView();
        return;
      }
      const form = event.target.closest('[data-product-form]');
      if (!form || event.target.matches('[type=file]')) return;
      readForm(form);
      dirty = true;
      message = '';
      form.querySelector('.ix-save-state').textContent = '';
      root.querySelector('[data-preview]').innerHTML = visitorCard(clean(draft));
      root.querySelector('[data-cancel-product]').hidden = false;
      shell.note(stateLine());
    };
    root.onchange = async (event) => {
      const form = event.target.closest('[data-product-form]');
      if (!form) return;
      if (event.target.matches('[name="pdfMode"], [name="category"]')) {
        readForm(form);
        if (event.target.name === 'category') previewCategory = draft.category;
        if (
          event.target.name === 'pdfMode' &&
          event.target.value === 'site' &&
          !catalogue().bundledDatasheets().includes(draft.pdf)
        )
          draft.pdf = catalogue().bundledDatasheets()[0];
        dirty = true;
        return draw(
          `[name="${event.target.name}"]${event.target.type === 'radio' ? ':checked' : ''}`,
        );
      }
      if (event.target.matches('[name="imagePick"]') && event.target.value) {
        readForm(form);
        draft.image = event.target.value;
        dirty = true;
        return draw('[name="imagePick"]');
      }
      if (event.target.matches('[data-product-image]')) {
        const state = form.querySelector('.ix-save-state');
        const id = draft.id;
        const file = event.target.files[0];
        if (!file) return;
        state.textContent = 'Preparing photo…';
        const task = (async () => {
          try {
            const image = await resize(file);
            // Another step may have been redrawn meanwhile; only another product cancels the photo.
            const open = root.querySelector('[data-product-form]');
            if (!open || draft?.id !== id) return false;
            readForm(open);
            draft.image = image;
            dirty = true;
            message = 'Photo added. Save to keep it.';
            draw('[data-product-image]');
            return true;
          } catch (error) {
            const line = root.querySelector('.ix-save-state');
            if (line) line.textContent = error.message;
            shell.note('The photo was not added. Choose it again, or save without it.');
            return false;
          }
        })();
        photoReady = task;
        await task;
        if (photoReady === task) photoReady = null;
      }
    };
    draw();
    message = '';
  }
  // Leaving the page with unsaved product edits asks first, like the other editors.
  window.addEventListener('beforeunload', (event) => {
    if (dirty && document.querySelector('#office-products')) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  window.addEventListener(
    'hashchange',
    (event) => {
      if (!dirty || !document.querySelector('#office-products')) return;
      if (confirm('Discard the unsaved product changes?')) {
        dirty = false;
        return;
      }
      event.stopImmediatePropagation();
      history.replaceState(null, '', event.oldURL);
    },
    true,
  );
  return { mount, page };
})();
