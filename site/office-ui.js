/** Back-office presentation, draft review and isolated previews using the real website renderer. */
window.TechouseOfficeUI = (() => {
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  let form,
    baseline,
    dirty = false,
    changes = [],
    iframe,
    previewTimer,
    resize,
    controller,
    allowedURL = location.href,
    pendingURL;
  let projectSector = 'all',
    projectPage = 0,
    projectQuery = '',
    projectStatus = 'all',
    selectedDivision = 'solar',
    frameHeight = 900,
    fitPreview = () => {};
  let previewRevision = 0,
    lastPreview = '';
  const ids = ['solar', 'construction', 'prefabrication', 'development', 'elevators'];
  // Elevators page slots: a photo per elevator type and a logo per brand.
  let selectedPhoto = 'elevator-passenger';
  const photoIds = () =>
    [...(form?.querySelectorAll('[data-photo-editor]') || [])].map((el) => el.dataset.photoEditor);
  const photoSrc = (id) => {
    const img = form.querySelector(`[data-photo-editor="${id}"] img`);
    return img.getAttribute('src') === img.dataset.defaultImage ? '' : img.getAttribute('src');
  };
  function draft() {
    const value = window.TechouseContent.customizationSnapshot();
    for (const input of form.querySelectorAll('textarea[name]')) {
      const text = input.value.trim();
      value.text[input.name] = text || input.dataset.default || '';
    }
    for (const id of ids) {
      const input = form.querySelector(`[data-banner-upload="${id}"]`);
      value.images[id] = input.closest('.content-field').querySelector('img').getAttribute('src');
    }
    for (const id of photoIds()) {
      const src = photoSrc(id);
      if (src) value.images[id] = src;
      else delete value.images[id];
    }
    const intro = form.elements.namedItem('introSeconds');
    return { text: value.text, images: value.images, settings: intro ? { introSeconds: Number(intro.value) } : {} };
  }
  function fingerprint() {
    return {
      // Every field staff can change counts, not only text: settings, keys and page switches too.
      // Remove-photo boxes are left out because the image list already tracks them.
      text: [
        ...form.querySelectorAll(
          'textarea[name], input[name]:not([type="file"]):not([type="hidden"]):not([name^="remove-"]), select[name]',
        ),
      ].map((input) => ({
        name: input.name,
        value: input.type === 'checkbox' ? (input.checked ? 'On' : 'Off') : input.value.trim(),
        label: input.labels?.[0]?.textContent || input.name,
        group: input.closest('[data-customizer-group]').dataset.customizerGroup,
      })),
      images: [
        ...ids.map((id) => ({
          id,
          src: form
            .querySelector(`[data-banner-upload="${id}"]`)
            .closest('.content-field')
            .querySelector('img')
            .getAttribute('src'),
        })),
        ...photoIds().map((id) => ({ id, src: photoSrc(id), photo: true })),
      ],
    };
  }
  function sendPreview(animate = false) {
    if (!iframe?.contentWindow || !form?.isConnected) return;
    const payload = {
      type: 'techouse-draft-preview',
      draft: draft(),
      animate,
      view: form.querySelector('.customizer-panel:not([hidden])').dataset.customizerGroup,
      division: selectedDivision,
      photo: selectedPhoto,
    };
    const fingerprint = JSON.stringify({ ...payload, animate: false });
    if (!animate && fingerprint === lastPreview) return;
    lastPreview = fingerprint;
    iframe.contentWindow.postMessage(
      { ...payload, revision: ++previewRevision },
      location.origin === 'null' ? '*' : location.origin,
    );
  }
  function refresh() {
    if (!form?.isConnected || !baseline) return;
    const current = fingerprint();
    changes = [];
    current.text.forEach((field, i) => {
      const changed = field.value !== baseline.text[i].value;
      form.elements
        .namedItem(field.name)
        ?.closest('.content-field, label')
        ?.classList.toggle('field-changed', changed);
      if (changed) changes.push({ ...field, before: baseline.text[i].value, after: field.value });
    });
    current.images.forEach((image, i) => {
      const changed = image.src !== baseline.images[i].src;
      form
        .querySelector(`[data-banner-upload="${image.id}"]`)
        .closest('.content-field')
        .classList.toggle('field-changed', changed);
      if (changed)
        changes.push({
          name: image.id,
          label: image.photo
            ? `${form.querySelector(`[data-photo-select="${image.id}"] strong`).textContent} ${image.id.startsWith('brand-') ? 'logo' : 'photo'}`
            : image.id + ' banner image',
          group: image.photo ? 'elevator-photos' : 'banners',
          image: true,
          before: 'Saved image',
          after: 'New image or restored original',
        });
    });
    dirty = changes.length > 0;
    form.querySelector('#customizer-save-state').textContent = dirty
      ? `${changes.length} unsaved ${changes.length === 1 ? 'change' : 'changes'}`
      : 'All changes saved';
    const notice = form.querySelector('.draft-notice');
    notice.hidden = !dirty;
    notice.querySelector('strong').textContent =
      `${changes.length} ${changes.length === 1 ? 'change has' : 'changes have'} not been saved yet.`;
    form.querySelectorAll('[data-customizer-section]').forEach((button) => {
      const count = changes.filter(
        (change) => change.group === button.dataset.customizerSection,
      ).length;
      button.querySelector('.change-count')?.remove();
      if (count)
        button.insertAdjacentHTML('beforeend', `<small class="change-count">${count}</small>`);
    });
    const group = form.querySelector('.customizer-panel:not([hidden])').dataset.customizerGroup;
    // The solar calculator rate has nothing to preview, so its section uses the full width.
    const noPreview = group === 'solar-rate';
    form.querySelector('.banner-preview-panel').hidden = noPreview;
    form.querySelector('.customizer-panels').classList.toggle('with-banner-preview', !noPreview);
    form.querySelector('.customizer-live-preview').hidden = true;
    syncPhotoPicker();
    const about = group === 'about',
      company = group === 'landing-about',
      photos = group === 'elevator-photos';
    frameHeight = about ? 1500 : company ? 1000 : 900;
    iframe.style.height = frameHeight + 'px';
    form.querySelector('.preview-panel-heading h3').textContent = photos
      ? `Elevators page: ${form.querySelector(`[data-photo-select="${selectedPhoto}"] strong`).textContent}`
      : about
        ? 'Detailed About (live view)'
        : company
          ? 'Landing About (live view)'
          : group === 'banners'
            ? `${selectedDivision.charAt(0).toUpperCase() + selectedDivision.slice(1)} division (live view)`
            : 'Your banners, as visitors see them';
    const replay = form.querySelector('[data-replay-preview]');
    replay.hidden = about || group === 'banners' || photos;
    form.querySelector('[data-final-preview]').hidden = photos;
    replay.textContent = company ? 'Replay About entrance' : 'Replay intro animation';
    fitPreview();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => sendPreview(false), 220);
  }
  // Thumbnails and status in the photo picker follow uploads and removals.
  function syncPhotoPicker() {
    for (const id of photoIds()) {
      const button = form.querySelector(`[data-photo-select="${id}"]`);
      const src = photoSrc(id);
      const img = form.querySelector(`[data-photo-editor="${id}"] img`);
      button.querySelector('[data-photo-thumb]').src = src || img.dataset.defaultImage;
      const logo = id.startsWith('brand-');
      button.querySelector('[data-photo-status]').textContent = src
        ? logo
          ? 'Your logo'
          : 'Your photo'
        : logo
          ? 'Name shown'
          : 'Default photo';
      button.classList.toggle('is-set', Boolean(src));
    }
  }
  function markSaved() {
    if (!form?.isConnected) return;
    baseline = fingerprint();
    refresh();
  }
  function dialog() {
    let modal = document.querySelector('#draft-review-dialog');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'draft-review-dialog';
      modal.className = 'office-dialog';
      document.body.append(modal);
    }
    return modal;
  }
  function review(leaving = false) {
    refresh();
    if (!dirty) return;
    const modal = dialog();
    modal.innerHTML = `<div class="office-dialog-heading"><div><h2>${leaving ? 'Save your changes before leaving?' : 'Review your draft changes'}</h2></div><button type="button" data-close-review aria-label="Close changes review">${window.TechouseIcons.icon('close')}</button></div><p>Your website still shows the saved version. Select a change to find it in the editor.</p><div class="draft-change-list">${changes.map((change, i) => `<button type="button" data-find-change="${i}"><strong>${esc(change.label)}</strong><span><small>Saved</small>${esc(change.before.slice(0, 180) || '(default / empty)')}</span><span><small>Draft</small>${esc(change.after.slice(0, 180) || '(default / empty)')}</span><em>Show in editor ↗</em></button>`).join('')}</div><div class="office-dialog-actions"><button type="button" class="button outline" data-close-review>Keep editing</button>${leaving ? '<button type="button" class="button outline" data-discard-leave>Discard & leave</button><button type="button" class="button" data-save-leave>Save & leave</button>' : '<button type="button" class="button outline" data-cancel-editing>Cancel editing</button><button type="button" class="button" data-save-review>Save changes</button>'}</div>`;
    modal.onclick = async (event) => {
      const find = event.target.closest('[data-find-change]');
      if (find) {
        const change = changes[Number(find.dataset.findChange)];
        modal.close();
        form.querySelector(`[data-customizer-section="${change.group}"]`).click();
        const division = change.image
          ? change.name
          : change.name.match(/data-banner="([^"]+)/)?.[1];
        if (division) form.querySelector(`[data-image-select="${division}"]`)?.click();
        if (change.image) form.querySelector(`[data-photo-select="${change.name}"]`)?.click();
        const target = change.image
          ? form.querySelector(`[data-banner-upload="${change.name}"]`)
          : form.elements.namedItem(change.name);
        (target.closest('.content-field, label') || target).scrollIntoView({
          behavior: 'instant',
          block: 'center',
        });
        target.focus({ preventScroll: true });
        return;
      }
      if (event.target.closest('[data-close-review]')) modal.close();
      if (event.target.closest('[data-cancel-editing]')) {
        modal.close();
        dirty = false;
        render();
      }
      if (event.target.closest('[data-save-review],[data-save-leave]')) {
        const button = event.target.closest('[data-save-review],[data-save-leave]');
        if (button.disabled || !form.reportValidity()) return;
        const leaving = button.hasAttribute('data-save-leave');
        const editor = form;
        const saved = new Promise((resolve) => {
          editor.addEventListener(
            'techouse:customizer-saved',
            (event) => {
              resolve(event.detail.saved);
            },
            { once: true },
          );
        });
        button.disabled = true;
        editor.requestSubmit(editor.querySelector('button[type="submit"]'));
        const succeeded = await saved;
        button.disabled = false;
        if (succeeded && editor.isConnected && modal.open) {
          modal.close();
          if (leaving) leave();
        }
      }
      if (event.target.closest('[data-discard-leave]')) {
        modal.close();
        dirty = false;
        leave();
      }
    };
    if (!modal.open) modal.showModal();
  }
  function leave() {
    const url = pendingURL;
    pendingURL = null;
    dirty = false;
    if (url) location.href = url;
  }
  function mountCustomizer() {
    form = document.querySelector('#website-customizer');
    baseline = fingerprint();
    const notice = document.createElement('aside');
    notice.className = 'draft-notice';
    notice.hidden = true;
    notice.innerHTML =
      '<div><strong></strong><p>Review the highlighted differences, save them, or cancel editing.</p></div><button type="button" class="button outline" data-review-draft>Review changes</button><button type="button" class="text-link" data-cancel-draft>Cancel editing</button>';
    form.prepend(notice);
    const panel = document.createElement('aside');
    panel.className = 'banner-preview-panel';
    panel.innerHTML =
      '<div class="preview-panel-heading"><div><h3>Your banners, as visitors see them</h3></div><span class="preview-draft-label">Draft preview</span></div><div class="preview-toolbar"><button type="button" class="button small" data-replay-preview>Replay intro animation</button><button type="button" class="button outline small" data-final-preview>Show final view</button><button type="button" class="text-link" data-expand-preview>Full screen ↗</button></div><div class="banner-preview-viewport"><iframe title="Draft website preview" width="1440" height="900" tabindex="-1"></iframe></div><p class="preview-help">Uses your unsaved copy and images with the actual website layout. Previewing does not save changes.</p>';
    form.querySelector('.customizer-live-preview').before(panel);
    iframe = panel.querySelector('iframe');
    const url = new URL(location.href);
    url.searchParams.set('office-preview', '1');
    url.hash = '/';
    iframe.addEventListener(
      'load',
      () => {
        lastPreview = '';
        sendPreview(false);
      },
      { signal: controller.signal },
    );
    iframe.src = url.href;
    const viewport = panel.querySelector('.banner-preview-viewport');
    function fit() {
      const expanded = viewport.closest('dialog');
      const availableHeight = expanded
        ? Math.max(
            120,
            innerHeight * 0.94 -
              expanded.querySelector('.preview-fullscreen-heading').offsetHeight -
              4,
          )
        : Infinity;
      const width = Math.min(viewport.clientWidth, (availableHeight * 1440) / frameHeight);
      if (width) {
        iframe.style.transform = `scale(${width / 1440})`;
        iframe.style.left = expanded ? `calc(50% - ${width / 2}px)` : '0';
        viewport.style.height = (width * frameHeight) / 1440 + 'px';
      }
    }
    fitPreview = fit;
    resize = new ResizeObserver(fit);
    resize.observe(viewport);
    window.addEventListener('resize', fit, { signal: controller.signal });
    fit();
    const imageGrid = form.querySelector('#customizer-images .image-editor-grid');
    const bannerPanel = form.querySelector('#customizer-banners');
    bannerPanel.querySelector('.customizer-section-heading p').textContent =
      'Choose a division to edit its image, headline and division label together.';
    const nav = document.createElement('div');
    nav.className = 'banner-image-selector division-edit-tabs';
    nav.setAttribute('aria-label', 'Division to customize');
    nav.innerHTML = ids
      .map(
        (id) =>
          `<button type="button" data-image-select="${id}" aria-pressed="${id === selectedDivision}">${id.charAt(0).toUpperCase() + id.slice(1)}</button>`,
      )
      .join('');
    bannerPanel.querySelector('.customizer-section-heading').after(nav);
    for (const id of ids) {
      const editor = document.createElement('section');
      editor.className = 'division-editor-group';
      editor.dataset.divisionEditor = id;
      editor.hidden = id !== selectedDivision;
      editor.innerHTML = `<h3>${id.charAt(0).toUpperCase() + id.slice(1)} division</h3><p class="division-editor-hint">The selected division is highlighted in the live preview.</p>`;
      const imageField = imageGrid
        .querySelector(`[data-banner-upload="${id}"]`)
        .closest('.content-field');
      imageField.hidden = false;
      imageField.classList.add('banner-image-edit-card');
      editor.append(imageField);
      for (const input of [...bannerPanel.querySelectorAll('textarea')])
        if (input.name.startsWith(`[data-banner="${id}"]`))
          editor.append(input.closest('.content-field'));
      bannerPanel.append(editor);
    }
    for (const [name, label] of [
      ['.page-hero h1', 'Page introduction'],
      ['.content-columns h2', 'Company story'],
    ]) {
      const input = form.elements.namedItem(name);
      if (input)
        input
          .closest('.content-field')
          .insertAdjacentHTML('beforebegin', `<h3 class="about-editor-section">${label}</h3>`);
    }
    form.querySelector('[data-customizer-section="images"]').remove();
    form.querySelector('#customizer-images').remove();
    // Short fields are easier to scan as headings; paragraphs get room to breathe.
    for (const input of form.querySelectorAll(
      '#customizer-about textarea,#customizer-landing-about textarea',
    )) {
      const label = input.labels?.[0]?.textContent || '';
      input.rows = /paragraph|introduction/i.test(label) ? 5 : 2;
      input
        .closest('.content-field')
        .classList.add(
          /paragraph|introduction/i.test(label) ? 'about-body-field' : 'about-title-field',
        );
    }
    form.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('[data-review-draft]')) review();
        if (event.target.closest('[data-cancel-draft]')) {
          dirty = false;
          render();
        }
        if (event.target.closest('[data-replay-preview]')) {
          clearTimeout(previewTimer);
          sendPreview(true);
          return;
        }
        if (event.target.closest('[data-final-preview]')) {
          clearTimeout(previewTimer);
          sendPreview(false);
          return;
        }
        const photoTab = event.target.closest('[data-photo-select]');
        if (photoTab) {
          selectedPhoto = photoTab.dataset.photoSelect;
          form
            .querySelectorAll('[data-photo-select]')
            .forEach((b) => b.setAttribute('aria-pressed', String(b === photoTab)));
          form
            .querySelectorAll('[data-photo-editor]')
            .forEach((el) => (el.hidden = el.dataset.photoEditor !== selectedPhoto));
          refresh();
        }
        const imageTab = event.target.closest('[data-image-select]');
        if (imageTab) {
          selectedDivision = imageTab.dataset.imageSelect;
          nav
            .querySelectorAll('button')
            .forEach((button) => button.setAttribute('aria-pressed', String(button === imageTab)));
          bannerPanel
            .querySelectorAll('[data-division-editor]')
            .forEach(
              (editor) => (editor.hidden = editor.dataset.divisionEditor !== selectedDivision),
            );
        }
        if (event.target.closest('[data-expand-preview]')) {
          const modal = document.createElement('dialog');
          modal.className = 'office-preview-dialog';
          modal.innerHTML =
            '<div class="preview-fullscreen-heading"><strong>Draft website preview</strong><div class="fullscreen-preview-actions"><button type="button" class="button outline small" data-full-replay>Replay intro</button><button type="button" class="button outline small" data-full-final>Final view</button><button type="button" class="button outline small" data-full-close>Close preview</button></div></div>';
          const group = form.querySelector('.customizer-panel:not([hidden])').dataset
            .customizerGroup;
          modal.querySelector('[data-full-replay]').hidden = ['about', 'banners'].includes(group);
          modal.querySelector('[data-full-replay]').textContent =
            group === 'landing-about' ? 'Replay entrance' : 'Replay intro';
          modal.append(viewport);
          document.body.append(modal);
          modal.querySelector('[data-full-close]').onclick = () => modal.close();
          modal.querySelector('[data-full-replay]').onclick = () => {
            clearTimeout(previewTimer);
            sendPreview(true);
          };
          modal.querySelector('[data-full-final]').onclick = () => {
            clearTimeout(previewTimer);
            sendPreview(false);
          };
          modal.addEventListener('close', () => {
            panel.querySelector('.preview-toolbar').after(viewport);
            modal.remove();
            fit();
          });
          modal.showModal();
          fit();
          return;
        }
        queueMicrotask(refresh);
      },
      { signal: controller.signal },
    );
    form.addEventListener('input', () => queueMicrotask(refresh), { signal: controller.signal });
    form.addEventListener('change', () => queueMicrotask(refresh), { signal: controller.signal });
    refresh();
  }
  function projectPhotos(editor) {
    if (editor.dataset.gallery !== undefined) return JSON.parse(editor.dataset.gallery);
    const project = window.TechouseContent.snapshot().projects.find(
      (item) => item.id === editor.elements.projectId.value,
    );
    return project
      ? project.gallery?.length
        ? project.gallery
        : project.image
          ? [{ src: project.image, caption: project.title }]
          : []
      : [];
  }
  function drawProjectPhotos(editor) {
    const photos = projectPhotos(editor),
      icon = window.TechouseIcons.icon;
    const slot = (i) =>
      `<label class="oc-slot" for="project-upload">${icon('add')}Photo ${i + 1}</label>`;
    editor.querySelector('[data-project-photos]').innerHTML = [0, 1, 2]
      .map((i) => {
        const photo = photos[i];
        if (!photo) return slot(i);
        return `<figure><img src="${esc(photo.src)}" alt="${esc(photo.caption || 'Project photo ' + (i + 1))}"><figcaption>${i ? `<button type="button" class="of-link" data-photo-cover="${i}">Make cover</button>` : '<span>Cover</span>'}<button type="button" class="of-link" data-photo-remove="${i}" aria-label="Remove photo ${i + 1}">Remove</button></figcaption></figure>`;
      })
      .join('');
    editor.querySelector('[data-project-upload]').disabled = photos.length >= 3;
    editor.querySelector('[data-photo-hint]').textContent =
      photos.length >= 3
        ? 'That’s all three. Remove one to add another.'
        : 'Up to three. The first one is the cover.';
    drawProjectPreview(editor);
  }
  function drawProjectPreview(editor) {
    const view = editor.closest('[data-project-view]'),
      img = view.querySelector('#project-image-preview'),
      src = projectPhotos(editor)[0]?.src || '';
    img.hidden = !src;
    if (src) img.src = src;
    view.querySelector('[data-no-photo]').hidden = !!src;
    view.querySelector('[data-preview-title]').textContent =
      editor.elements.title.value.trim() || 'Project title';
    view.querySelector('[data-preview-line]').textContent =
      [editor.elements.location.value, editor.elements.capacity.value]
        .map((text) => text.trim())
        .filter(Boolean)
        .join(' · ') || 'Location';
  }
  function photosChanged(editor, photos, message) {
    editor.dataset.unsaved = 'true';
    editor.dataset.gallery = JSON.stringify(photos);
    editor.dataset.image = photos[0]?.src || '';
    drawProjectPhotos(editor);
    editor.querySelector('#project-status').textContent = message;
    window.TechouseOfficeShell.note('Not saved yet.');
  }
  function addProjectPhotos(editor, images) {
    const photos = projectPhotos(editor);
    if (photos.length + images.length > 3) throw Error('Each project can have up to 3 images.');
    photos.push(
      ...images.map((src, i) => ({ src, caption: 'Project photo ' + (photos.length + i + 1) })),
    );
    editor.querySelector('[data-project-upload]').value = '';
    photosChanged(editor, photos, 'Photos added. Save to keep them.');
  }
  // After a save the page is drawn again; stay on the step the person was on.
  let keptStep = '';
  function keepProjectStep(editor) {
    keptStep = editor.querySelector('.of-steps [aria-selected="true"]')?.dataset.step || '';
  }
  function editorMode(editor) {
    window.TechouseContent.loadProject(editor);
    editor.dataset.revision = String(Number(editor.dataset.revision || 0) + 1);
    editor.dataset.mode = editor.elements.projectId.value ? 'edit' : 'new';
    editor.querySelector('#project-status').textContent = '';
    drawProjectPhotos(editor);
    if (keptStep) window.TechouseOfficeShell.openStep(editor, keptStep);
    keptStep = '';
  }
  function renderProjects() {
    const browser = document.querySelector('.project-manager-browser');
    if (!browser) return;
    const portfolio = window.TechousePortfolio;
    const records = window.TechouseContent.snapshot().projects;
    const matches = records.filter(
      (project) =>
        (projectStatus === 'all' || project.status === projectStatus) &&
        (projectSector === 'all' || portfolio.divisionOf(project) === projectSector) &&
        `${project.title} ${project.location} ${project.capacity}`
          .toLowerCase()
          .includes(projectQuery.trim().toLowerCase()),
    );
    browser
      .querySelectorAll('[data-office-status]')
      .forEach((button) =>
        button.setAttribute('aria-pressed', String(button.dataset.officeStatus === projectStatus)),
      );
    const pages = Math.max(1, Math.ceil(matches.length / 5));
    projectPage = Math.min(projectPage, pages - 1);
    const from = projectPage * 5;
    browser.querySelector('.managed-project-list').innerHTML =
      matches
        .slice(from, from + 5)
        .map((project) => {
          const kind = portfolio.divisions[portfolio.divisionOf(project)];
          const line = [kind.name, project.location, project.capacity].filter(Boolean).join(' · ');
          return `<button type="button" class="of-row oc-row" data-edit-project="${esc(project.id)}"><img src="${esc(project.image || 'assets/solar.jpg')}" alt="" loading="lazy"><span class="of-row-text"><strong>${esc(project.title)}</strong><span>${esc(line)}${project.sample ? ' · Sample' : ''}</span></span><span class="of-row-side">${project.status === 'draft' ? 'Draft' : 'Published'}</span></button>`;
        })
        .join('') ||
      (records.length
        ? '<div class="of-empty"><h2 class="of-title">No projects found</h2><p class="of-muted">Try another word, or show all projects.</p><button type="button" class="of-link" data-clear-projects>Show all projects</button></div>'
        : '<div class="of-empty"><h2 class="of-title">No projects yet</h2><p class="of-muted">Add your first finished project above. You can save it as a draft.</p></div>');
    browser.querySelector('.managed-project-pagination').hidden = !matches.length;
    browser.querySelectorAll('[data-office-page]').forEach((button) => {
      const back = button.dataset.officePage === '-1';
      button.hidden = pages === 1;
      button.disabled = back ? projectPage === 0 : projectPage >= pages - 1;
    });
    browser.querySelector('.managed-page-status').textContent =
      `Showing ${from + 1}–${Math.min(from + 5, matches.length)} of ${matches.length}`;
  }
  function mountProjects() {
    const editor = document.querySelector('#project-editor');
    if (!editor) return;
    const browser = document.querySelector('.project-manager-browser'),
      icon = window.TechouseIcons.icon;
    browser.innerHTML = `<div class="oc-tools"><label class="oc-search">${icon('search')}<input type="search" placeholder="Search projects" aria-label="Search projects" value="${esc(projectQuery)}"></label><button class="button" type="button" data-new-project>${icon('add')}Add a project</button></div><div class="oc-filters"><div class="of-chips" role="group" aria-label="Show">${[
      ['all', 'All'],
      ['published', 'Published'],
      ['draft', 'Drafts'],
    ]
      .map(
        ([status, label]) =>
          `<button type="button" class="of-chip" data-office-status="${status}" aria-pressed="false">${label}</button>`,
      )
      .join(
        '',
      )}</div><select data-office-sector aria-label="Division">${[['all', 'All divisions'], ...Object.entries(window.TechousePortfolio.divisions).map(([id, kind]) => [id, kind.name])].map(([id, label]) => `<option value="${id}"${id === projectSector ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></div><div class="of-card managed-project-list"></div><div class="managed-project-pagination oc-pages"><span class="managed-page-status" role="status" aria-live="polite"></span><button type="button" class="button outline small" data-office-page="-1" aria-label="Previous five projects">Previous</button><button type="button" class="button outline small" data-office-page="1" aria-label="Next five projects">Next</button></div>`;
    const signal = controller.signal;
    editor.addEventListener(
      'click',
      (event) => {
        const remove = event.target.closest('[data-photo-remove]'),
          cover = event.target.closest('[data-photo-cover]');
        if (!remove && !cover) return;
        const photos = projectPhotos(editor);
        if (remove) photos.splice(Number(remove.dataset.photoRemove), 1);
        else photos.unshift(photos.splice(Number(cover.dataset.photoCover), 1)[0]);
        photosChanged(editor, photos, 'Photos changed. Save to keep them.');
      },
      { signal },
    );
    editor.addEventListener('input', () => drawProjectPreview(editor), { signal });
    editor.addEventListener('change', () => drawProjectPreview(editor), { signal });
    // Enter in a field must not publish by accident; only the Publish button does.
    editor.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter' && event.target.matches('input')) event.preventDefault();
      },
      { signal },
    );
    document.addEventListener(
      'click',
      (event) => {
        const hide = event.target.closest('[data-unpublish-project]');
        if (!hide && !event.target.closest('[data-save-project-draft]')) return;
        if (
          !hide &&
          editor.elements.status.value === 'published' &&
          !confirm('Saving as a draft takes this project off the website. Continue?')
        )
          return;
        editor.requestSubmit();
      },
      { signal },
    );
    browser.addEventListener(
      'input',
      (event) => {
        if (event.target.matches('input[type="search"]')) projectQuery = event.target.value;
        else if (event.target.matches('[data-office-sector]')) projectSector = event.target.value;
        else return;
        projectPage = 0;
        renderProjects();
      },
      { signal },
    );
    browser.addEventListener(
      'click',
      (event) => {
        const status = event.target.closest('[data-office-status]'),
          page = event.target.closest('[data-office-page]');
        if (status) {
          projectStatus = status.dataset.officeStatus;
          projectPage = 0;
        } else if (page) projectPage += Number(page.dataset.officePage);
        else if (event.target.closest('[data-clear-projects]')) {
          projectQuery = '';
          projectStatus = projectSector = 'all';
          browser.querySelector('input[type="search"]').value = '';
          browser.querySelector('[data-office-sector]').value = 'all';
        } else return;
        renderProjects();
      },
      { signal },
    );
    renderProjects();
    editorMode(editor);
  }
  function mount() {
    controller?.abort();
    resize?.disconnect();
    clearTimeout(previewTimer);
    lastPreview = '';
    form = null;
    baseline = null;
    dirty = false;
    iframe = null;
    allowedURL = location.href;
    document.querySelector('#draft-review-dialog')?.remove();
    controller = new AbortController();
    if (document.querySelector('#website-customizer')) mountCustomizer();
    mountProjects();
  }
  window.addEventListener('message', (event) => {
    if (
      event.source === iframe?.contentWindow &&
      event.origin === location.origin &&
      event.data?.type === 'techouse-preview-ready'
    ) {
      lastPreview = '';
      sendPreview(false);
    }
  });
  document.addEventListener(
    'click',
    (event) => {
      const link = event.target.closest('a[href]');
      if (
        !dirty ||
        !form?.isConnected ||
        !link ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        link.target === '_blank' ||
        link.hasAttribute('download')
      )
        return;
      const url = new URL(link.href);
      if (url.href === location.href) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      pendingURL = url.href;
      review(true);
    },
    true,
  );
  window.addEventListener('hashchange', (event) => {
    if (!dirty || !form?.isConnected) return;
    pendingURL = location.href;
    history.replaceState(null, '', allowedURL);
    event.stopImmediatePropagation();
    review(true);
  });
  window.addEventListener('beforeunload', (event) => {
    if (dirty && form?.isConnected) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  return { mount, refresh, markSaved, projectPhotos, addProjectPhotos, keepProjectStep };
})();
