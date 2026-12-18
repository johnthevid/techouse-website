/**
 * Optional solar inquiry pin using browser GPS, Geoapify streets, or satellite imagery from Google
 * (when the back office holds a Google Maps key) or Esri (when it holds an ArcGIS key). The map
 * opens on satellite when either is configured, with a switch to the Geoapify street map.
 * The visitor can pin the property from their phone's GPS ("I'm at the property") or on a Google
 * satellite map, then outline the roof by tapping its corners. The result travels with the inquiry
 * as { lat, lng, accuracy, source, roof: [[lat, lng], ...], roofArea } and is shown to the sales team
 * in the back office. Google Maps loads only when the map is opened, and only when the back office
 * holds a Google Maps API key; without one, the GPS option still works and links to Google Maps.
 */
window.TechousePropertyPin = (() => {
  const PH = { south: 4, north: 21.5, west: 116, east: 127.5 };
  const PANEL_M2 = 2.7; // one 620 W panel with spacing
  const USABLE = 0.6; // share of a pitched roof that typically takes panels
  const MANILA = { lat: 14.5995, lng: 120.9842 };
  let state = null;
  let host = null;
  let mapsReady = null;
  let mapsFailed = false;

  const icon = (name) => window.TechouseIcons.icon(name);
  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const key = () => window.TechouseContent?.snapshot().settings?.googleMapsKey || '';
  const geoapifyKey = () => window.TechouseContent?.snapshot().settings?.geoapifyKey || '';
  const esriKey = () => window.TechouseContent?.snapshot().settings?.esriKey || '';
  /** Which satellite imagery the pin map can show: Google first (it also outlines roofs), then Esri. */
  const satellite = () => (key() && !mapsFailed ? 'google' : esriKey() ? 'esri' : '');
  // Satellite photos come from Esri's World Imagery raster tiles (256 px). The Static Basemap Tiles
  // service has no plain imagery style, only the labels drawn over it (512 px tiles, one zoom lower).
  const ESRI_IMAGERY =
    'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=';
  const ESRI_LABELS =
    'https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/imagery/labels/static/tile/{z}/{y}/{x}?token=';
  const leafletPath = '/assets/vendor/leaflet-1.9.4/dist/';
  let leafletReady;
  function loadLeaflet() {
    leafletReady ||= Promise.all([
      loadAsset('link', { rel: 'stylesheet', href: leafletPath + 'leaflet.css' }),
      loadAsset('script', { src: leafletPath + 'leaflet.js' }),
    ])
      .then(() => window.L)
      .catch((error) => {
        leafletReady = null;
        throw error;
      });
    return leafletReady;
  }

  function loadAsset(tag, attributes) {
    return new Promise((resolve, reject) => {
      const element = Object.assign(document.createElement(tag), attributes);
      element.onload = resolve;
      element.onerror = () => {
        element.remove();
        reject(new Error('The street map could not load'));
      };
      document.head.append(element);
    });
  }

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const inPH = (lat, lng) => lat >= PH.south && lat <= PH.north && lng >= PH.west && lng <= PH.east;
  const fixed = (n, places = 4) => Number(n).toFixed(places);
  const mapsLink = (lat, lng) =>
    `https://www.google.com/maps/search/?api=1&query=${fixed(lat, 6)},${fixed(lng, 6)}`;
  const panels = (area) => Math.max(0, Math.floor((area * USABLE) / PANEL_M2));

  /** Square metres of a small lat/lng polygon; the server recomputes the same figure. */
  function area(points) {
    if (points.length < 3) return 0;
    const lat0 = ((points.reduce((sum, [lat]) => sum + lat, 0) / points.length) * Math.PI) / 180;
    const xy = points.map(([lat, lng]) => [lng * 111320 * Math.cos(lat0), lat * 110540]);
    let twice = 0;
    xy.forEach(([x1, y1], i) => {
      const [x2, y2] = xy[(i + 1) % xy.length];
      twice += x1 * y2 - x2 * y1;
    });
    return Math.abs(twice) / 2;
  }

  function staticMap({ lat, lng, roof }, width = 640, height = 320) {
    const params = new URLSearchParams({
      size: `${width}x${height}`,
      scale: '2',
      maptype: 'satellite',
      key: key(),
    });
    if (!roof?.length) {
      params.set('center', `${lat},${lng}`);
      params.set('zoom', '19');
    }
    let url = `https://maps.googleapis.com/maps/api/staticmap?${params}`;
    url += `&markers=${encodeURIComponent(`color:0x1c352a|${lat},${lng}`)}`;
    if (roof?.length) {
      const ring = [...roof, roof[0]].map(([a, b]) => `${a},${b}`).join('|');
      url += `&path=${encodeURIComponent(`color:0xf3d98fff|weight:3|fillcolor:0xe7cd9966|${ring}`)}`;
    }
    return url;
  }

  /**
   * Satellite thumbnail from Esri World Imagery tiles (no static-image API needed): the tiles
   * around the pin, laid out so the pin sits in the middle of whatever box holds them.
   */
  function esriThumb({ lat, lng }, zoom = 18) {
    const apiKey = esriKey();
    if (!apiKey) return '';
    const size = 256 * 2 ** zoom;
    const px = ((lng + 180) / 360) * size;
    const sin = Math.sin((lat * Math.PI) / 180);
    const py = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size;
    const tiles = [];
    for (let y = Math.floor((py - 256) / 256); y <= Math.floor((py + 256) / 256); y++)
      for (let x = Math.floor((px - 512) / 256); x <= Math.floor((px + 512) / 256); x++)
        tiles.push(
          `<img src="${esc(ESRI_IMAGERY.replace('{z}', zoom).replace('{y}', y).replace('{x}', x) + encodeURIComponent(apiKey))}" alt="" width="256" height="256" loading="lazy" style="left:calc(50% + ${Math.round(x * 256 - px)}px);top:calc(50% + ${Math.round(y * 256 - py)}px)">`,
        );
    return `<span class="esri-thumb" role="img" aria-label="Satellite view of the pinned property">${tiles.join('')}<svg class="esri-thumb-pin" viewBox="-16 -44 32 48" aria-hidden="true"><path d="M0 0C-4-8-14-14-14-26a14 14 0 1 1 28 0C14-14 4-8 0 0Z"/><circle cx="0" cy="-26" r="5"/></svg><small>Imagery: Esri, Maxar, Earthstar Geographics</small></span>`;
  }

  // GOOGLE MAPS: one script, loaded on first use with the Places and geometry libraries.
  function loadMaps(onAuthFailure) {
    window.gm_authFailure = onAuthFailure;
    if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
    if (!key()) return Promise.reject(new Error('No Google Maps key'));
    mapsReady ||= new Promise((resolve, reject) => {
      const callback = '__techouseMapsReady';
      const timer = setTimeout(() => reject(new Error('Google Maps did not load')), 20000);
      window[callback] = () => {
        clearTimeout(timer);
        delete window[callback];
        resolve(window.google.maps);
      };
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key())}&libraries=places,geometry&callback=${callback}&loading=async&v=weekly&region=PH&language=en`;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timer);
        mapsReady = null;
        reject(new Error('Google Maps did not load'));
      };
      document.head.append(script);
    });
    return mapsReady;
  }

  // CARD IN THE FORM
  function render(message = '') {
    if (!host) return;
    const hasSatellite = !!key() && !mapsFailed;
    const hasMap = !!geoapifyKey() || !!satellite();
    const note = message ? `<p class="pin-message" role="status">${esc(message)}</p>` : '';
    const privacy =
      '<p class="pin-privacy">Shared only with the Techouse solar team for your quote.</p>';
    if (!state) {
      host.innerHTML = `<div class="pin-card"><div class="pin-head"><strong>${icon('pin_drop')}Pin your property <span class="pin-tag">Optional</span></strong><p>A pin on your roof lets our team check sun and space before we call you.</p></div><div class="pin-actions"><button type="button" class="pin-choice" data-pin-gps>${icon('my_location')}<span><b>I’m at the property</b><small>Use my phone’s location</small></span></button>${hasMap ? `<button type="button" class="pin-choice" data-pin-map>${icon('map')}<span><b>Find it on the map</b><small>Mark your property location</small></span></button>` : `<button type="button" class="pin-choice is-soon" disabled>${icon('map')}<span><b>Find it on the map <em class="pin-soon">Coming soon</em></b><small>Mark your property location</small></span></button>`}</div>${note}</div>${privacy}`;
      return;
    }
    const where = `${fixed(state.lat)}, ${fixed(state.lng)}`;
    const accuracy =
      state.source === 'gps' && state.accuracy ? ` · ±${Math.round(state.accuracy)} m` : '';
    const preview = hasSatellite
      ? `<div class="pin-preview"><img src="${esc(staticMap(state))}" alt="Satellite view of the pinned property${state.roof?.length ? ' with the roof outline' : ''}" width="640" height="320" loading="lazy"></div>`
      : esriKey()
        ? `<div class="pin-preview">${esriThumb(state)}</div>`
        : `<a class="pin-preview pin-preview-link" href="${esc(mapsLink(state.lat, state.lng))}" target="_blank" rel="noopener">${icon('map')}<span>View the pin on Google Maps</span>${icon('arrow_outward')}</a>`;
    const roofRow = state.roof?.length
      ? `<div class="pin-status">${icon('check')}<span class="pin-status-text"><b>Roof outlined</b><span>≈ ${Math.round(state.roofArea)} m² · about ${panels(state.roofArea)} panels</span></span><button type="button" data-pin-outline>Edit</button></div>`
      : hasSatellite
        ? `<div class="pin-offer"><span class="pin-badge">${icon('polyline')}</span><div><strong>Outline your roof</strong><p>Optional. Tap the corners of your roof and your quote comes back faster and closer to final.</p><button type="button" class="pin-outline-button" data-pin-outline>Outline my roof ${icon('arrow_outward')}</button></div></div>`
        : geoapifyKey() || esriKey()
          ? '' // PLACEHOLDER until a Google Maps key is saved in the back office: shows what is coming.
          : `<div class="pin-offer is-soon"><span class="pin-badge">${icon('polyline')}</span><div><strong>Outline your roof <em class="pin-soon">Coming soon</em></strong><p>Soon you can tap the corners of your roof on a satellite map for a quote closer to final.</p></div></div>`;
    host.innerHTML = `<div class="pin-card">${preview}<div class="pin-status">${icon('check')}<span class="pin-status-text"><b>Pinned</b><span>${esc(where)}${accuracy}</span></span><button type="button" ${hasMap ? 'data-pin-map' : 'data-pin-gps'}>${hasMap ? 'Move pin' : 'Update'}</button></div>${roofRow}<div class="pin-remove"><button type="button" data-pin-remove>Remove pin</button></div>${note}</div>${privacy}`;
  }

  function useGps(button) {
    if (!navigator.geolocation || !window.isSecureContext) {
      render(
        'Location is not available in this browser. Use the map or describe the address in the form.',
      );
      return;
    }
    if (button) {
      button.disabled = true;
      button.querySelector('b').textContent = 'Finding your location…';
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!inPH(coords.latitude, coords.longitude)) {
          render(
            'Your location does not look like it is in the Philippines. Use the map to pin the property instead.',
          );
          return;
        }
        state = {
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          source: 'gps',
          roof: [],
          roofArea: null,
        };
        render(
          coords.accuracy > 100
            ? `Your location is approximate (±${Math.round(coords.accuracy)} m). ${satellite() ? 'Move the pin onto your roof for a closer match.' : ''}`
            : '',
        );
      },
      (error) =>
        render(
          error.code === error.PERMISSION_DENIED
            ? 'Location access was not allowed. Use the map instead, or skip this step.'
            : 'We could not get your location. Use the map instead, or skip this step.',
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  // FULL-SCREEN MAP SHEET: pin mode (the pin stays centred while the map moves) and outline mode.
  let sheet = null;
  function closeSheet() {
    if (sheet?.open) sheet.close();
  }
  async function startCentre() {
    if (state) return { centre: { lat: state.lat, lng: state.lng }, zoom: 20 };
    // Start on the town typed in the form when it matches a known Philippine place.
    const typed = host
      ?.closest('form')
      ?.elements.location?.value.split('·')[0]
      .trim()
      .toLowerCase();
    if (typed) {
      try {
        const data = await (await fetch('assets/data/ph-places.json')).json();
        const index = data.municipalities.findIndex(([town]) => town.toLowerCase() === typed);
        if (index >= 0)
          for (let i = 0; i < data.points.length; i += 3)
            if (data.points[i + 2] === index)
              return {
                centre: { lat: data.points[i] / 1000, lng: data.points[i + 1] / 1000 },
                zoom: 16,
              };
      } catch {}
    }
    return { centre: MANILA, zoom: 12 };
  }

  async function openSheet(mode, {
    view = satellite() || !geoapifyKey() ? 'satellite' : 'street',
    position,
    opener = document.activeElement,
    message,
  } = {}) {
    const streetKey = mode === 'pin' && view === 'street' ? geoapifyKey() : '';
    // Esri satellite runs on the same Leaflet map as the street view; Google has its own map.
    const esriSatellite = mode === 'pin' && view === 'satellite' && satellite() === 'esri';
    // Switching views replaces the sheet: take the old one out now so only one map is ever open.
    if (sheet?.open) {
      const previous = sheet;
      previous.close();
      previous.remove();
    }
    sheet = document.createElement('dialog');
    sheet.className = `pin-sheet is-${mode}`;
    sheet.setAttribute('aria-labelledby', 'pin-sheet-title');
    sheet.innerHTML = `<div class="pin-map" aria-label="Satellite map"></div>${mode === 'pin' ? `<div class="pin-centre" aria-hidden="true"><svg viewBox="-16 -44 32 48"><ellipse cx="0" cy="2" rx="7" ry="3" opacity=".3"/><path d="M0 0C-4-8-14-14-14-26a14 14 0 1 1 28 0C14-14 4-8 0 0Z"/><circle cx="0" cy="-26" r="5"/></svg></div>` : ''}<div class="pin-sheet-top"><div class="pin-sheet-title"><button type="button" class="pin-icon-button" data-pin-close aria-label="Close map">${icon('arrow_back')}</button><h2 id="pin-sheet-title">${mode === 'pin' ? 'Pin your roof' : 'Outline your roof'}</h2></div>${mode === 'pin' ? '<div class="pin-search" data-pin-search></div>' : '<p class="pin-sheet-hint">Tap each corner of the roof. Drag a corner to adjust it.</p>'}</div>${mode === 'outline' ? '<p class="pin-chip" role="status" aria-live="polite" data-pin-chip></p>' : `<button type="button" class="pin-fab" data-pin-here aria-label="Go to my location">${icon('my_location')}</button>`}<div class="pin-sheet-bottom">${mode === 'pin' ? `<p>Move the map until the pin sits on your roof</p><small data-pin-coords>Loading the map…</small><button type="button" class="pin-primary" data-pin-confirm disabled>Confirm pin ${icon('check')}</button>` : `<p class="pin-sheet-hint">Press Done when the outline matches your roof.</p><div class="pin-tools"><button type="button" class="pin-secondary" data-pin-undo>${icon('undo')}Undo</button><button type="button" class="pin-secondary" data-pin-clear>Clear</button><button type="button" class="pin-primary" data-pin-done disabled>Done ${icon('check')}</button></div>`}</div>`;
    const dialog = sheet;
    const canSwitch = mode === 'pin' && geoapifyKey() && satellite();
    if (canSwitch) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'pin-secondary pin-view-switch';
      toggle.textContent = streetKey ? 'Satellite view' : 'Street view';
      toggle.disabled = true;
      dialog.querySelector('.pin-sheet-title').append(toggle);
    }
    const bindSwitch = (currentPosition) => {
      const toggle = dialog.querySelector('.pin-view-switch');
      if (!toggle) return;
      toggle.disabled = false;
      toggle.onclick = () => openSheet(mode, {
        view: streetKey ? 'satellite' : 'street',
        position: currentPosition(),
        opener,
      });
    };
    if (streetKey) {
      dialog.classList.add('is-street');
      dialog.querySelector('.pin-map').setAttribute('aria-label', 'Street map');
      dialog.querySelector('#pin-sheet-title').textContent = 'Pin your property';
      dialog.querySelector('.pin-sheet-bottom > p').textContent =
        'Move the map until the pin sits on your property.';
      dialog.querySelector('[data-pin-search]').innerHTML =
        '<small>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></small>';
    }
    if (esriSatellite) {
      dialog.classList.add('is-esri');
      dialog.querySelector('[data-pin-search]').innerHTML =
        '<small>Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community · <a href="https://www.esri.com/" target="_blank" rel="noopener">Powered by Esri</a></small>';
    }
    if (message) {
      const note = document.createElement('p');
      note.className = 'pin-sheet-hint';
      note.setAttribute('role', 'status');
      note.textContent = message;
      dialog.querySelector('.pin-sheet-top').append(note);
    }
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (sheet !== dialog) return;
      sheet = null;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    });
    sheet.addEventListener('click', (e) => e.target.closest('[data-pin-close]') && closeSheet());
    sheet.showModal();
    if (!reduced())
      sheet.animate(
        [
          { opacity: 0, transform: 'translateY(16px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' },
      );
    if (streetKey || esriSatellite) {
      try {
        const [leaflet, { centre, zoom }] = await Promise.all([loadLeaflet(), position || startCentre()]);
        if (dialog.open) {
          const map = leafletPin(dialog, leaflet, centre, zoom, streetKey ? street(streetKey) : esri(esriKey()));
          bindSwitch(() => ({ centre: map.getCenter(), zoom: map.getZoom() }));
        }
      } catch {
        if (dialog.open) {
          dialog.close();
          render('The map could not load. Use your location or enter the address.');
        }
      }
      return;
    }
    const mapUnavailable = () => {
      mapsFailed = true;
      if (!dialog.open) return;
      dialog.close();
      if (mode === 'pin' && (esriKey() || geoapifyKey())) {
        // Google refused or failed: fall back to Esri satellite, or else the street map.
        openSheet('pin', {
          view: esriKey() ? 'satellite' : 'street',
          position,
          opener,
          message: esriKey() ? '' : 'Satellite imagery could not load. You can still use the street map.',
        });
      } else {
        render('The map could not load. Use your location instead, or enter the address.');
      }
    };
    let maps;
    try {
      maps = await loadMaps(mapUnavailable);
    } catch {
      mapUnavailable();
      return;
    }
    if (!dialog.open) return;
    const { centre, zoom } = position || await startCentre();
    if (!dialog.open) return;
    const map = new maps.Map(dialog.querySelector('.pin-map'), {
      center: centre,
      zoom: mode === 'outline' ? 20 : zoom,
      mapTypeId: mode === 'outline' ? 'satellite' : 'hybrid',
      tilt: 0,
      heading: 0,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
      draggableCursor: mode === 'outline' ? 'crosshair' : undefined,
    });
    if (mode === 'pin') {
      pinMode(maps, map);
      bindSwitch(() => {
        const centre = map.getCenter();
        return centre ? { centre: { lat: centre.lat(), lng: centre.lng() }, zoom: map.getZoom() } : position;
      });
    } else outlineMode(maps, map);
  }

  // Tile layers for the Leaflet pin map: Geoapify streets, or Esri imagery with place labels on top.
  const street = (apiKey) => ({
    name: 'street map',
    maxNativeZoom: 19,
    layers: [
      {
        url:
          'https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=' +
          encodeURIComponent(apiKey),
      },
    ],
    failure: 'Map tiles unavailable. Check the Geoapify key or use GPS.',
  });
  const esri = (apiKey) => ({
    name: 'satellite map',
    maxNativeZoom: 19,
    layers: [
      { url: ESRI_IMAGERY + encodeURIComponent(apiKey) },
      { url: ESRI_LABELS + encodeURIComponent(apiKey), tileSize: 512, zoomOffset: -1 },
    ],
    failure: 'Satellite imagery unavailable. Check the ArcGIS key or use GPS.',
  });

  function leafletPin(dialog, leaflet, centre, zoom, view) {
    const map = leaflet
      .map(dialog.querySelector('.pin-map'), {
        attributionControl: false,
        maxBounds: [
          [PH.south, PH.west],
          [PH.north, PH.east],
        ],
        minZoom: 6,
      })
      .setView([centre.lat, centre.lng], Math.min(zoom, 20));
    const coords = dialog.querySelector('[data-pin-coords]');
    const confirm = dialog.querySelector('[data-pin-confirm]');
    let tilesReady = false;
    let tilesFailed = false;
    const update = () => {
      const { lat, lng } = map.getCenter();
      coords.textContent = tilesReady
        ? `${fixed(lat, 5)}° N, ${fixed(lng, 5)}° E`
        : tilesFailed
          ? view.failure
          : `Loading the ${view.name}…`;
      confirm.disabled = !tilesReady || !inPH(lat, lng);
    };
    const [base, ...overlays] = view.layers.map(({ url, tileSize = 256, zoomOffset = 0 }) =>
      leaflet.tileLayer(url, {
        maxZoom: 20,
        maxNativeZoom: view.maxNativeZoom,
        tileSize,
        zoomOffset,
      }),
    );
    base.on('tileload', () => {
      tilesReady = true;
      update();
    });
    base.on('tileerror', () => {
      tilesFailed = true;
      update();
    });
    [base, ...overlays].forEach((layer) => layer.addTo(map));
    map.on('moveend', update);
    dialog.addEventListener('close', () => map.remove(), { once: true });
    dialog.querySelector('[data-pin-here]').onclick = () =>
      map.locate({ setView: true, maxZoom: 18 });
    map.on('locationerror', () => {
      coords.textContent = 'Your location is unavailable. Move the map to the property.';
    });
    confirm.onclick = () => {
      const { lat, lng } = map.getCenter();
      if (!tilesReady || !inPH(lat, lng)) return;
      state = { lat, lng, source: 'map', roof: [], roofArea: null };
      dialog.close();
      render();
      host.querySelector('[data-pin-map]')?.focus({ preventScroll: true });
    };
    update();
    return map;
  }

  function pinMode(maps, map) {
    const coords = sheet.querySelector('[data-pin-coords]');
    const confirm = sheet.querySelector('[data-pin-confirm]');
    const show = () => {
      const c = map.getCenter();
      if (!c) return;
      coords.textContent = `${fixed(c.lat(), 5)}° N, ${fixed(c.lng(), 5)}° E`;
      confirm.disabled = !inPH(c.lat(), c.lng());
      if (confirm.disabled) coords.textContent += ' · outside the Philippines';
    };
    map.addListener('idle', show);
    map.addListener('center_changed', show);
    // Address search: Places (New) autocomplete, limited to the Philippines.
    const slot = sheet.querySelector('[data-pin-search]');
    try {
      const search = new maps.places.PlaceAutocompleteElement({ includedRegionCodes: ['ph'] });
      search.setAttribute('placeholder', 'Search an address or place');
      const go = async (place) => {
        await place.fetchFields({ fields: ['location', 'viewport'] });
        if (place.viewport) map.fitBounds(place.viewport);
        else if (place.location) map.setCenter(place.location);
        if (map.getZoom() < 18) map.setZoom(18);
      };
      search.addEventListener('gmp-select', ({ placePrediction }) => go(placePrediction.toPlace()));
      search.addEventListener('gmp-placeselect', ({ place }) => go(place));
      slot.append(search);
    } catch {
      slot.remove();
    }
    sheet.querySelector('[data-pin-here]').addEventListener('click', () =>
      navigator.geolocation?.getCurrentPosition(
        ({ coords: c }) => {
          map.setCenter({ lat: c.latitude, lng: c.longitude });
          map.setZoom(20);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 15000 },
      ),
    );
    confirm.addEventListener('click', () => {
      const c = map.getCenter();
      const moved = state && Math.hypot(c.lat() - state.lat, c.lng() - state.lng) > 0.0005;
      state = {
        lat: c.lat(),
        lng: c.lng(),
        accuracy: null,
        source: 'map',
        // A pin moved to another building no longer matches the outline drawn before.
        roof: moved ? [] : state?.roof || [],
        roofArea: moved ? null : (state?.roofArea ?? null),
      };
      closeSheet();
      render();
    });
    show();
  }

  function outlineMode(maps, map) {
    const path = new maps.MVCArray(
      (state.roof || []).map(([lat, lng]) => new maps.LatLng(lat, lng)),
    );
    new maps.Polygon({
      map,
      paths: path,
      editable: true,
      clickable: false,
      strokeColor: '#f3d98f',
      strokeWeight: 3,
      fillColor: '#e7cd99',
      fillOpacity: 0.32,
    });
    const chip = sheet.querySelector('[data-pin-chip]');
    const done = sheet.querySelector('[data-pin-done]');
    const corners = () => path.getArray().map((p) => [p.lat(), p.lng()]);
    const update = () => {
      const n = path.getLength();
      const m2 = Math.round(area(corners()));
      chip.innerHTML =
        n === 0
          ? `${icon('polyline')}<span>Tap the first corner of your roof</span>`
          : n < 3
            ? `${icon('polyline')}<span>${n} corner${n > 1 ? 's' : ''} · keep tapping around the roof</span>`
            : `${icon('polyline')}<span>${n} corners · <b>≈ ${m2} m²</b> · room for about ${panels(m2)} panels</span>`;
      done.disabled = n < 3;
    };
    ['insert_at', 'remove_at', 'set_at'].forEach((name) =>
      maps.event.addListener(path, name, update),
    );
    map.addListener('click', (e) => {
      if (path.getLength() < 24) path.push(e.latLng);
    });
    sheet
      .querySelector('[data-pin-undo]')
      .addEventListener('click', () => path.getLength() && path.pop());
    sheet.querySelector('[data-pin-clear]').addEventListener('click', () => path.clear());
    done.addEventListener('click', () => {
      const roof = corners();
      state = { ...state, roof, roofArea: area(roof) };
      closeSheet();
      render();
    });
    update();
  }

  // MOUNT: one card under "Project location", shown only for solar inquiries.
  function mount(form) {
    if (!form) return;
    state = null;
    const location = form.elements.location?.closest('.field');
    if (!location) return;
    host = document.createElement('div');
    host.className = 'field full property-pin';
    location.after(host);
    const sync = () => (host.hidden = form.elements.division?.value !== 'solar');
    form.elements.division?.addEventListener('change', sync);
    sync();
    render();
    host.addEventListener('click', (e) => {
      const gps = e.target.closest('[data-pin-gps]');
      if (gps) useGps(gps.matches('.pin-choice') ? gps : null);
      else if (e.target.closest('[data-pin-map]')) openSheet('pin');
      else if (e.target.closest('[data-pin-outline]')) openSheet('outline');
      else if (e.target.closest('[data-pin-remove]')) {
        state = null;
        render();
      }
    });
  }

  /** The pin for the inquiry, or null when none was set or the inquiry is not for solar. */
  function value(form) {
    if (!state || form?.elements.division?.value !== 'solar') return null;
    const round = (n) => Math.round(n * 1e6) / 1e6;
    return {
      lat: round(state.lat),
      lng: round(state.lng),
      accuracy: state.accuracy ? Math.round(state.accuracy) : null,
      source: state.source,
      ...(state.roof?.length >= 3
        ? {
            roof: state.roof.map(([a, b]) => [round(a), round(b)]),
            roofArea: Math.round(state.roofArea),
          }
        : {}),
    };
  }

  return { mount, value, staticMap, esriThumb, mapsLink, panels, area };
})();
