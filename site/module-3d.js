/**
 * Prefabrication: an animated 3D view of the standard precast module, drawn to scale
 * (7.2 × 3.6 × 3 m, 15 cm walls, 12 cm roof) and shaped after the factory footage
 * (closed box, doorway end under a roof canopy, front window, recessed back panels) on a canvas with a small built-in 3D
 * projection: no 3D library and no CSS 3D, so it renders the same in every browser.
 * The whole model turns (slow sway, or drag); dimension labels are plain text placed
 * over it and always stay upright, facing the viewer. Stacks to three storeys on request.
 * Phones have their own isometric drawing of the same module (mountPhone).
 * Holds still under reduced motion and pauses while off-screen or hidden.
 */
'use strict';
window.TechouseModule3D = (() => {
  // Dimensions in metres.
  const L = 7.2;
  const W = 3.6;
  const H = 3;
  const WALL = 0.15;
  const ROOF = 0.12;
  const CANOPY = 0.6; // roof runs out past the doorway end
  let teardown = () => {};
  let storeys = 1; // storeys shown, shared by the wide and phone drawings

  // An axis-aligned block between two corners. `inner` is the normal of its face that
  // looks into the room (drawn in shadow); `panels` are recessed panels on a face.
  const box = (x0, y0, z0, x1, y1, z1, kind, inner = null, panels = null) => ({
    x0,
    y0,
    z0,
    x1,
    y1,
    z1,
    kind,
    inner,
    panels,
  });
  // One module, as in the factory footage: a closed monolithic box with a wide doorway
  // at one end under a roof canopy, a window in the front long wall and two recessed
  // panels on the back. Walls are split around the openings into blocks that meet
  // edge to edge (no overlaps), so faces never fight each other.
  function moduleBoxes(level) {
    const y = level * H;
    const base = y + WALL;
    const top = y + H - ROOF;
    const zIn = W / 2 - WALL;
    // Front window: 1.4 m wide, sill 0.9 m, head 2.1 m above the floor.
    const [wx0, wx1, sill, head] = [0.4, 1.8, base + 0.9, base + 2.1];
    // Doorway at the +x end: 2.4 m wide, 2.4 m high.
    const [dz, dh] = [1.2, base + 2.4];
    const front = (x0, y0, x1, y1) => box(x0, y0, zIn, x1, y1, W / 2, 'wall', [0, 0, -1]);
    const door = (z0, y0, z1, y1) => box(L / 2 - WALL, y0, z0, L / 2, y1, z1, 'wall', [-1, 0, 0]);
    return [
      box(-L / 2, y, -W / 2, L / 2, base, W / 2, 'floor'),
      front(-L / 2, base, wx0, top),
      front(wx1, base, L / 2, top),
      front(wx0, base, wx1, sill),
      front(wx0, head, wx1, top),
      box(-L / 2, base, -W / 2, L / 2, top, -zIn, 'wall', [0, 0, 1], {
        n: [0, 0, -1],
        rects: [
          [-L / 2 + 0.35, -0.12, y + 0.5, y + H - 0.45],
          [0.12, L / 2 - 0.35, y + 0.5, y + H - 0.45],
        ],
      }),
      box(-L / 2, base, -zIn, -L / 2 + WALL, top, zIn, 'wall', [1, 0, 0]),
      door(-zIn, base, -dz, top),
      door(dz, base, zIn, top),
      door(-dz, dh, dz, top),
      box(-L / 2, top, -W / 2, L / 2 + CANOPY, y + H, W / 2, 'roof', [0, -1, 0]),
    ];
  }
  // The six faces of a block, each with its outward normal.
  function faces(b) {
    const { x0, y0, z0, x1, y1, z1 } = b;
    return [
      {
        n: [0, 1, 0],
        p: [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
      },
      {
        n: [0, -1, 0],
        p: [
          [x0, y0, z0],
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y0, z0],
        ],
      },
      {
        n: [0, 0, 1],
        p: [
          [x0, y0, z1],
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y0, z1],
        ],
      },
      {
        n: [0, 0, -1],
        p: [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
      },
      {
        n: [1, 0, 0],
        p: [
          [x1, y0, z0],
          [x1, y0, z1],
          [x1, y1, z1],
          [x1, y1, z0],
        ],
      },
      {
        n: [-1, 0, 0],
        p: [
          [x0, y0, z0],
          [x0, y1, z0],
          [x0, y1, z1],
          [x0, y0, z1],
        ],
      },
    ].map((f) => ({ ...f, box: b }));
  }
  // Plain grey concrete; the room's interior (seen through the openings) in shadow.
  const same = (a, b) => a && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  function baseColour(face) {
    const { kind, inner } = face.box;
    if (kind === 'floor' && face.n[1] === 1) return [150, 149, 145];
    return same(inner, face.n) ? [96, 96, 93] : [214, 213, 208];
  }

  function mountWide(host) {
    host.insertAdjacentHTML(
      'afterbegin',
      `<div class="m3d-stage"><canvas aria-hidden="true"></canvas><div class="m3d-labels" aria-hidden="true">
        <span class="m3d-label" data-anchor="length">7.2 m</span>
        <span class="m3d-label" data-anchor="width">3.6 m</span>
        <span class="m3d-label" data-anchor="height">3 m</span>
        <span class="m3d-label m3d-note" data-anchor="note">15 cm walls · 12 cm roof</span>
        <span class="m3d-label m3d-storeys" data-anchor="storeys">Up to 3 storeys</span>
      </div></div>`,
    );
    const stage = host.querySelector('.m3d-stage');
    const canvas = stage.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const labels = [...stage.querySelectorAll('.m3d-label')];
    const toggle = host.querySelector('[data-m3d-stack]');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const levels = [0, 1, 2].map((level) => ({ level, boxes: moduleBoxes(level) }));
    // Labels sit along the edges facing the camera (sx, sz: which side it is on).
    const anchorFor = (key, sx, sz) =>
      ({
        length: [0, -0.2, sz * (W / 2 + 0.9)],
        width: [sx * (L / 2 + (sx > 0 ? CANOPY : 0) + 0.8), -0.2, 0],
        height: [-sx * (L / 2 + 0.7), H / 2, sz * (W / 2)],
        note: [-sx * (L / 2 - 0.8), H + 0.8, sz * (W / 2)],
        storeys: [0, 3 * H + 0.9, 0],
      })[key];
    const HOME_YAW = -0.6;
    const HOME_ELEVATION = 0.42;
    let yaw = HOME_YAW;
    let elevation = HOME_ELEVATION;
    const placed = new Map(); // each label's last screen position
    let spin = 0; // turn speed carried over from a drag (radians per second)
    let settle = 1; // 0 just after a release, 1 once back under the sway
    let target = storeys === 3 ? 1 : 0; // 0 = one module, 1 = three storeys
    let stack = target; // animated between the two
    let drag = null;
    let visible = false;
    let frame = 0;
    let last = 0;
    let t = 0;
    let size = { w: 0, h: 0 };

    // Camera: orbit by yaw (around the vertical axis) and elevation (looking down).
    const DIST = 26;
    const rotate = ([x, y, z], view) => {
      const cy = Math.cos(view.yaw);
      const sy = Math.sin(view.yaw);
      const ce = Math.cos(view.elevation);
      const se = Math.sin(view.elevation);
      const x1 = x * cy + z * sy;
      const z1 = -x * sy + z * cy;
      return [x1, y * ce - z1 * se, y * se + z1 * ce];
    };
    function project([x, y, z], view) {
      const cam = rotate([x, y - view.centre, z], view);
      const k = view.focal / (DIST - cam[2]);
      return { x: view.cx + cam[0] * k, y: view.cy - cam[1] * k, cam };
    }
    const LIGHT = (() => {
      const v = [-0.35, 0.8, 0.5];
      const m = Math.hypot(...v);
      return v.map((c) => c / m);
    })();

    function draw() {
      if (!size.w) return;
      const ease = stack * stack * (3 - 2 * stack);
      const view = {
        yaw,
        elevation,
        // Frame one module, or zoom out to the three-storey stack.
        focal: (Math.min(size.w * 0.72, size.h * 1.15) * DIST) / 9.5 / (1 + ease * 0.75),
        centre: H / 2 + ease * H,
        cx: size.w / 2,
        cy: size.h * 0.5,
      };
      ctx.clearRect(0, 0, size.w, size.h);
      // Soft ground shadow under the footprint.
      const g = project([0, 0, 0], view);
      const r = Math.max(40, (size.w * 0.3) / (1 + ease * 0.75));
      const shadow = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
      shadow.addColorStop(0, 'rgba(23,59,48,0.2)');
      shadow.addColorStop(1, 'rgba(23,59,48,0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, r, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      // Camera position in model space, for ordering blocks and placing labels.
      const ce = Math.cos(elevation);
      const camera = [
        -DIST * ce * Math.sin(yaw),
        DIST * Math.sin(elevation) + view.centre,
        DIST * ce * Math.cos(yaw),
      ];
      // Gather every shown block, lifted by its drop-in offset.
      const blocks = [];
      for (const { level, boxes } of levels) {
        const shown = level === 0 ? 1 : Math.max(0, Math.min(1, ease * 2 - (level - 1) * 0.6));
        if (shown <= 0) continue;
        const drop = (1 - shown) * 3.2;
        for (const b of boxes)
          blocks.push({ ...b, y0: b.y0 + drop, y1: b.y1 + drop, alpha: shown, drop });
      }
      // Blocks never overlap, so a plane always separates any two of them: the one on
      // the camera's side of that plane is nearer. Paint far blocks first.
      const axes = [
        ['x0', 'x1', 0],
        ['y0', 'y1', 1],
        ['z0', 'z1', 2],
      ];
      // Use a separating plane the camera is not inside of; a block is behind
      // another when the camera is on the other block's side of that plane.
      const behind = (a, b) => {
        for (const [lo, hi, i] of axes) {
          // a on the low side of b: decided unless the camera is in the gap.
          if (a[hi] <= b[lo]) {
            if (camera[i] >= b[lo]) return true;
            if (camera[i] <= a[hi]) return false;
          }
          // a on the high side of b.
          if (b[hi] <= a[lo]) {
            if (camera[i] <= b[hi]) return true;
            if (camera[i] >= a[lo]) return false;
          }
        }
        return false;
      };
      // Only blocks whose outlines overlap on screen need an order between them.
      for (const k of blocks) {
        const xs = [];
        const ys = [];
        for (const x of [k.x0, k.x1])
          for (const y of [k.y0, k.y1])
            for (const z of [k.z0, k.z1]) {
              const q = project([x, y, z], view);
              xs.push(q.x);
              ys.push(q.y);
            }
        k.rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      }
      const overlap = (a, b) =>
        a.rect[0] < b.rect[2] &&
        b.rect[0] < a.rect[2] &&
        a.rect[1] < b.rect[3] &&
        b.rect[1] < a.rect[3];
      const order = [];
      const state = new Map();
      const visit = (b) => {
        if (state.get(b)) return;
        state.set(b, 1);
        for (const other of blocks)
          if (other !== b && overlap(other, b) && behind(other, b)) visit(other);
        order.push(b);
      };
      blocks.forEach(visit);
      // Within a convex block, front faces never overlap, so any order works.
      const polys = [];
      for (const b of order)
        for (const f of faces(b)) {
          const pts = f.p.map((point) => project(point, view));
          const n = rotate(f.n, view);
          const c = pts.reduce((acc, q) => acc.map((v, i) => v + q.cam[i] / 4), [0, 0, 0]);
          // Back-face cull against the camera at (0, 0, DIST).
          if (-n[0] * c[0] - n[1] * c[1] + n[2] * (DIST - c[2]) <= 0) continue;
          const lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
          const light = 0.62 + 0.38 * Math.max(0, lit);
          polys.push({
            pts,
            alpha: b.alpha,
            rgb: baseColour(f).map((v) => Math.round(v * light)),
          });
          // Recessed panels: slightly darker insets drawn on their face.
          if (b.panels && same(b.panels.n, f.n)) {
            const z = f.n[2] < 0 ? b.z0 : b.z1;
            for (const [x0, x1, y0, y1] of b.panels.rects)
              polys.push({
                pts: [
                  [x0, y0, z],
                  [x1, y0, z],
                  [x1, y1, z],
                  [x0, y1, z],
                ].map(([x, py, pz]) => project([x, py + b.drop, pz], view)),
                alpha: b.alpha,
                rgb: baseColour(f).map((v) => Math.round(v * light * 0.95)),
                inset: true,
              });
          }
        }
      ctx.lineJoin = 'round';
      for (const p of polys) {
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        p.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.fillStyle = `rgb(${p.rgb.join(',')})`;
        ctx.fill();
        // Stroke in the fill colour so the joints between wall pieces disappear;
        // recessed panels get a shadowed edge instead.
        ctx.strokeStyle = p.inset ? 'rgba(60,60,56,0.45)' : ctx.fillStyle;
        ctx.lineWidth = p.inset ? 1.25 : 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Labels: plain upright text placed at their projected points.
      for (const el of labels) {
        const key = el.dataset.anchor;
        const q = project(
          anchorFor(key, Math.sign(camera[0]) || 1, Math.sign(camera[2]) || 1),
          view,
        );
        // Keep every label inside the frame, whatever the angle.
        const hw = el.offsetWidth / 2 + 8;
        const hh = el.offsetHeight / 2 + 8;
        let x = Math.max(hw, Math.min(size.w - hw, q.x));
        let y = Math.max(hh, Math.min(size.h - hh, q.y));
        // When a label moves to the edge now facing the viewer, glide it across
        // instead of jumping; small moves follow the model exactly.
        const at = placed.get(el);
        if (at && !calm.matches) {
          const gap = Math.hypot(x - at.x, y - at.y);
          if (at.gliding || gap > 24) {
            x = at.x + (x - at.x) * 0.2;
            y = at.y + (y - at.y) * 0.2;
            at.gliding = gap > 1.5;
          }
        }
        placed.set(el, { x, y, gliding: at?.gliding });
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        el.classList.toggle(
          'is-hidden',
          (key === 'storeys' && ease < 0.95) || (key === 'note' && ease > 0.05),
        );
      }
    }

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const ratio = Math.min(2, devicePixelRatio || 1);
      size = { w: rect.width, h: rect.height };
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };

    const running = () => visible && !document.hidden && !calm.matches;
    const tick = (now) => {
      frame = 0;
      const dt = last ? Math.min(64, now - last) / 1000 : 0.016;
      last = now;
      if (!drag) {
        t += dt;
        // After a drag: coast on the release spin, then ease back into the sway.
        yaw += spin * dt;
        spin *= Math.exp(-dt * 3.5);
        settle = Math.min(1, settle + dt * 0.8);
        const pull = 1 - Math.exp(-dt * 1.8 * settle * settle);
        yaw += (HOME_YAW + Math.sin(t * 0.45) * 0.34 - yaw) * pull;
        elevation += (HOME_ELEVATION - elevation) * pull;
      }
      stack += (target - stack) * Math.min(1, dt * 4.5);
      if (Math.abs(target - stack) < 0.001) stack = target;
      draw();
      if (running()) frame = requestAnimationFrame(tick);
    };
    const play = () => {
      if (!frame && running()) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) play();
      else stop();
    });
    watcher.observe(stage);
    const sizer = new ResizeObserver(resize);
    sizer.observe(stage);
    document.addEventListener(
      'visibilitychange',
      () => (document.hidden ? stop() : play()),
      options,
    );
    calm.addEventListener(
      'change',
      () => {
        if (calm.matches) {
          stop();
          draw();
        } else play();
      },
      options,
    );

    // Drag turns the whole model; the sway resumes from where it was left.
    stage.addEventListener(
      'pointerdown',
      (event) => {
        drag = {
          x: event.clientX,
          y: event.clientY,
          yaw,
          elevation,
          lastX: event.clientX,
          at: event.timeStamp,
        };
        spin = 0;
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('is-dragging');
      },
      options,
    );
    stage.addEventListener(
      'pointermove',
      (event) => {
        if (!drag) return;
        yaw = drag.yaw + (event.clientX - drag.x) * 0.008;
        // Track how fast it is being turned, for momentum on release.
        const ms = event.timeStamp - drag.at;
        if (ms > 0) {
          const speed = ((event.clientX - drag.lastX) * 0.008 * 1000) / ms;
          spin = spin * 0.6 + speed * 0.4;
        }
        drag.lastX = event.clientX;
        drag.at = event.timeStamp;
        elevation = Math.max(
          0.08,
          Math.min(1.1, drag.elevation + (event.clientY - drag.y) * 0.005),
        );
        draw();
      },
      options,
    );
    const release = () => {
      if (!drag) return;
      stage.classList.remove('is-dragging');
      // A drag that stopped before release carries no spin.
      if (performance.now() - drag.at > 80) spin = 0;
      spin = Math.max(-6, Math.min(6, spin));
      drag = null;
      settle = 0;
      // Return the short way round if the model was spun past half a turn.
      const home = HOME_YAW + Math.sin(t * 0.45) * 0.34;
      yaw = home + Math.atan2(Math.sin(yaw - home), Math.cos(yaw - home));
    };
    stage.addEventListener('pointerup', release, options);
    stage.addEventListener('pointercancel', release, options);

    const markToggle = () => {
      if (!toggle) return;
      toggle.setAttribute('aria-pressed', String(Boolean(target)));
      toggle.querySelector('span').textContent = target ? 'Show one module' : 'Stack to 3 storeys';
    };
    markToggle();
    toggle?.addEventListener(
      'click',
      () => {
        target = target ? 0 : 1;
        storeys = target ? 3 : 1;
        markToggle();
        if (running()) play();
        else {
          stack = target;
          draw();
        }
      },
      options,
    );
    resize();
    teardown = () => {
      stop();
      watcher.disconnect();
      sizer.disconnect();
      controller.abort();
      stage.remove();
      teardown = () => {};
    };
  }

  /* PHONES: an isometric drawing of the same module on a light background, with warm concrete,
   * a ground shadow, and window and door frames. It turns by itself, follows a sideways drag or
   * the arrow keys, and shows one, two or three storeys. */
  const TONE = {
    wall: [250, 245, 232],
    roof: [207, 216, 196],
    roofEdge: [226, 226, 208],
    floor: [196, 178, 138],
    room: [122, 112, 88],
    frame: [23, 59, 48],
    glass: [143, 172, 160],
    panel: [236, 229, 211],
  };
  function phoneBoxes(level) {
    const base = level * H + WALL;
    const zIn = W / 2 - WALL;
    const [x0, x1, y0, y1] = [0.4, 1.8, base + 0.9, base + 2.1];
    const [dz, dh] = [1.2, base + 2.4];
    const pane = (a, b, c, d) => box(a, b, zIn + 0.03, c, d, zIn + 0.12, 'frame');
    const door = (a, b, c, d) => box(L / 2 - 0.12, b, a, L / 2 - 0.03, d, c, 'frame');
    const glass = (a, c) => box(a, y0 + 0.08, zIn + 0.06, c, y1 - 0.08, zIn + 0.08, 'glass');
    return [
      ...moduleBoxes(level),
      pane(x0, y0, x0 + 0.08, y1),
      pane(x1 - 0.08, y0, x1, y1),
      pane(x0 + 0.08, y0, x1 - 0.08, y0 + 0.08),
      pane(x0 + 0.08, y1 - 0.08, x1 - 0.08, y1),
      pane(1.06, y0 + 0.08, 1.14, y1 - 0.08),
      glass(x0 + 0.08, 1.06),
      glass(1.14, x1 - 0.08),
      door(-dz, base, 0.08 - dz, dh),
      door(dz - 0.08, base, dz, dh),
      door(0.08 - dz, dh - 0.08, dz - 0.08, dh),
    ];
  }

  function mountPhone(host) {
    host.insertAdjacentHTML(
      'afterbegin',
      '<div class="m3d-stage"><canvas tabindex="0" role="img" aria-label="Turning 3D model of the concrete module, 7.2 by 3.6 by 3 metres. Use the left and right arrow keys to turn it."></canvas></div>',
    );
    const stage = host.querySelector('.m3d-stage');
    const canvas = stage.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const buttons = [...document.querySelectorAll('[data-m3d-storeys]')];
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const levels = [0, 1, 2].map(phoneBoxes);
    // Parallel projection at the isometric height.
    const TILT = Math.atan(1 / Math.SQRT2);
    const CE = Math.cos(TILT);
    const SE = Math.sin(TILT);
    const HOME = -Math.PI / 4;
    const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
    const shade = (tone, k) => `rgb(${tone.map((v) => Math.round(clamp(v * k, 0, 255))).join(',')})`;
    let yaw = HOME;
    let spin = 0;
    let settle = 1;
    let stack = storeys - 1; // 0, 1 or 2 extra storeys (animated between)
    let t = 0;
    let drag = null;
    let visible = false;
    let frame = 0;
    let last = 0;
    let w = 0;
    let h = 0;
    let scale = 1;
    let ground = 0;
    let cos = 1;
    let sin = 0;

    const turn = (x, z) => [x * cos + z * sin, -x * sin + z * cos];
    const project = (x, y, z) => {
      const q = turn(x, z);
      return [w / 2 + q[0] * scale, ground - (y * CE - q[1] * SE) * scale];
    };
    const path = (points) => {
      ctx.beginPath();
      points.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
    };
    // Outline around a set of points (the shadow's edge).
    const hull = (points) => {
      const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const half = (list) => {
        const out = [];
        for (const p of list) {
          while (out.length > 1) {
            const a = out[out.length - 2];
            const b = out[out.length - 1];
            if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
            out.pop();
          }
          out.push(p);
        }
        out.pop();
        return out;
      };
      return [...half(sorted), ...half(sorted.reverse())];
    };

    // A shadow on the ground, away from a sun at the upper left of the view.
    function drawShadow(tall) {
      const reach = 0.42 * Math.min(tall, 5);
      const points = [];
      for (const x of [-L / 2, L / 2])
        for (const z of [-W / 2, W / 2]) {
          const q = turn(x, z);
          for (const [dx, dz] of [[0, 0], [reach, -reach * 0.35]])
            points.push([w / 2 + (q[0] + dx) * scale, ground + (q[1] + dz) * SE * scale]);
        }
      path(hull(points));
      ctx.lineJoin = 'round';
      ctx.fillStyle = 'rgba(70,56,24,.17)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,56,24,.045)';
      for (const width of [14, 9, 4]) {
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }

    // Shown blocks, far ones first. Blocks never overlap, so a plane separates any two of them.
    function orderedBlocks() {
      const blocks = [];
      levels.forEach((boxes, level) => {
        const shown = level ? clamp(stack - level + 1, 0, 1) : 1;
        if (shown <= 0) return;
        const lift = (1 - shown) ** 2 * 3.4;
        for (const b of boxes)
          blocks.push({ ...b, y0: b.y0 + lift, y1: b.y1 + lift, lift, level, alpha: Math.min(1, shown * 1.6) });
      });
      for (const b of blocks) {
        const points = [b.x0, b.x1].flatMap((x) =>
          [b.y0, b.y1].flatMap((y) => [b.z0, b.z1].map((z) => project(x, y, z))),
        );
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        b.rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      }
      const far = 1e4;
      const camera = [-CE * sin * far, SE * far, CE * cos * far];
      const gap = 1e-6;
      const behind = (a, b) => {
        for (const [low, high, i] of [['x0', 'x1', 0], ['y0', 'y1', 1], ['z0', 'z1', 2]]) {
          if (a[high] <= b[low] + gap) {
            if (camera[i] >= b[low]) return true;
            if (camera[i] <= a[high]) return false;
          }
          if (b[high] <= a[low] + gap) {
            if (camera[i] <= b[high]) return true;
            if (camera[i] >= a[low]) return false;
          }
        }
        return false;
      };
      const overlap = (a, b) =>
        a.rect[0] < b.rect[2] && b.rect[0] < a.rect[2] && a.rect[1] < b.rect[3] && b.rect[1] < a.rect[3];
      const done = new Set();
      const order = [];
      const visit = (b) => {
        if (done.has(b)) return;
        done.add(b);
        for (const other of blocks)
          if (other !== b && overlap(other, b) && behind(other, b)) visit(other);
        order.push(b);
      };
      blocks.forEach(visit);
      return order;
    }

    function drawFace(b, { n, p }) {
      const facing = turn(n[0], n[2]);
      if (n[1] * SE + facing[1] * CE <= 1e-4) return;
      const upright = !n[1];
      const room = same(b.inner, n);
      const lit = Math.max(0, facing[0] * -0.55 + n[1] * 0.72 + facing[1] * 0.42);
      const light = room ? 0.8 : 0.7 + 0.36 * lit;
      const tone = room
        ? TONE.room
        : b.kind === 'floor' && upright
          ? TONE.wall
          : b.kind === 'roof' && upright
            ? TONE.roofEdge
            : TONE[b.kind];
      let fill = shade(tone, room ? 0.8 + 0.25 * lit : light);
      if (upright && !['glass', 'frame'].includes(b.kind)) {
        // Walls darken a little towards the ground, evenly across every piece of a wall.
        const u = turn(-n[2], n[0]);
        const m = Math.hypot(u[0], u[1] * SE);
        const dx = (u[1] * SE) / m;
        const dy = -u[0] / m;
        const length = -CE * H * scale * dy;
        const from = project(p[0][0], b.level * H + b.lift, p[0][2]);
        const wash = ctx.createLinearGradient(from[0], from[1], from[0] + dx * length, from[1] + dy * length);
        wash.addColorStop(0, shade(tone, light * 0.9));
        wash.addColorStop(0.45, shade(tone, light));
        wash.addColorStop(0.955, shade(tone, light * 1.02));
        wash.addColorStop(0.96, shade(tone, b.kind === 'roof' ? light : light * 0.86));
        fill = wash;
      }
      const glass = b.kind === 'glass';
      ctx.globalAlpha = b.alpha * (glass ? 0.78 : 1);
      path(p.map((v) => project(...v)));
      ctx.fillStyle = fill;
      ctx.fill();
      if (!glass) {
        // Stroke in the fill colour so the joints between wall pieces disappear.
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      if (b.kind === 'roof' && n[1] > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (glass && n[2]) {
        // A soft reflection across the pane.
        const z = n[2] > 0 ? b.z1 : b.z0;
        const across = b.x1 - b.x0;
        path([
          project(b.x0 + across * 0.15, b.y0, z),
          project(b.x0 + across * 0.55, b.y0, z),
          project(b.x1, b.y0 + (b.y1 - b.y0) * 0.6, z),
          project(b.x1, b.y1, z),
        ]);
        ctx.globalAlpha = b.alpha * 0.35;
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
      if (b.panels && same(b.panels.n, n))
        for (const [x0, x1, y0, y1] of b.panels.rects) {
          path([
            project(x0, y0 + b.lift, b.z0),
            project(x1, y0 + b.lift, b.z0),
            project(x1, y1 + b.lift, b.z0),
            project(x0, y1 + b.lift, b.z0),
          ]);
          ctx.fillStyle = shade(TONE.panel, light * 0.97);
          ctx.fill();
          ctx.strokeStyle = 'rgba(70,56,24,.32)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      ctx.globalAlpha = 1;
    }

    // One dimension: a line with end ticks and its measurement on a green label.
    function drawDimension(from, to, text, alpha, tick) {
      if (alpha <= 0) return;
      const a = project(...from);
      const b = project(...to);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#173b30';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      for (const end of [from, to]) {
        ctx.moveTo(...project(...end.map((v, i) => v - tick[i])));
        ctx.lineTo(...project(...end.map((v, i) => v + tick[i])));
      }
      ctx.stroke();
      ctx.font = '650 15px "DM Sans", Arial, sans-serif';
      const width = ctx.measureText(text).width + 14;
      const x = clamp((a[0] + b[0]) / 2, width / 2 + 6, w - width / 2 - 6);
      const y = clamp((a[1] + b[1]) / 2, 18, h - 18);
      ctx.fillStyle = '#173b30';
      ctx.fillRect(x - width / 2, y - 13, width, 26);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 1);
      ctx.globalAlpha = 1;
    }

    function draw() {
      if (!w) return;
      cos = Math.cos(yaw);
      sin = Math.sin(yaw);
      const tall = H * (1 + stack);
      scale = Math.min((w - 36) / 9.9, (h - 52) / (tall * CE + 5.9));
      ground = h / 2 + 4 + (tall * CE * scale) / 2;
      ctx.clearRect(0, 0, w, h);
      drawShadow(tall);
      for (const b of orderedBlocks()) for (const face of faces(b)) drawFace(b, face);
      // Dimensions sit on the sides facing the viewer and fade out as a side turns away.
      const sx = sin < 0 ? 1 : -1;
      const sz = cos > 0 ? 1 : -1;
      const endShows = clamp((Math.abs(sin) - 0.12) * 5, 0, 1);
      const sideShows = clamp((Math.abs(cos) - 0.12) * 5, 0, 1);
      const z = sz * (W / 2 + 0.6);
      const x = sx * (L / 2 + 0.75);
      const up = -sx * (L / 2 + 0.55);
      drawDimension([-L / 2, 0, z], [L / 2, 0, z], '7.2 m', sideShows, [0, 0, 0.16]);
      drawDimension([x, 0, -W / 2], [x, 0, W / 2], '3.6 m', endShows, [0.16, 0, 0]);
      drawDimension(
        [up, 0, (sz * W) / 2],
        [up, tall, (sz * W) / 2],
        `${H * Math.round(1 + stack)} m`,
        Math.min(endShows, sideShows),
        [0.16, 0, 0],
      );
    }

    const running = () => visible && !document.hidden && !calm.matches;
    const tick = (now) => {
      frame = 0;
      const dt = last ? Math.min(64, now - last) / 1000 : 0.016;
      last = now;
      if (!drag) {
        // After a drag: coast on the release spin, then ease back into the slow turn.
        t += dt;
        yaw += spin * dt;
        spin *= Math.exp(-dt * 3.5);
        settle = Math.min(1, settle + dt * 0.35);
        yaw += (HOME + Math.sin(t * 0.45) * 0.42 - yaw) * (1 - Math.exp(-dt * 1.6 * settle * settle));
      }
      const goal = storeys - 1;
      stack += (goal - stack) * Math.min(1, dt * 4.5);
      if (Math.abs(goal - stack) < 0.002) stack = goal;
      draw();
      play();
    };
    const play = () => {
      if (!frame && running()) frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };
    // Paused or reduced motion: show the chosen storeys at once instead of animating to them.
    const refresh = () => {
      if (running()) return play();
      stop();
      stack = storeys - 1;
      draw();
    };
    const mark = () =>
      buttons.forEach((button) =>
        button.setAttribute('aria-pressed', String(Number(button.dataset.m3dStoreys) === storeys)),
      );
    buttons.forEach((button) =>
      button.addEventListener(
        'click',
        () => {
          storeys = Number(button.dataset.m3dStoreys);
          mark();
          refresh();
        },
        options,
      ),
    );
    stage.addEventListener(
      'pointerdown',
      (event) => {
        drag = { x: event.clientX, yaw, lastX: event.clientX, at: event.timeStamp };
        spin = 0;
        stage.setPointerCapture(event.pointerId);
        stage.classList.add('is-dragging');
      },
      options,
    );
    stage.addEventListener(
      'pointermove',
      (event) => {
        if (!drag) return;
        yaw = drag.yaw + (event.clientX - drag.x) * 0.009;
        const ms = event.timeStamp - drag.at;
        if (ms > 0) spin = spin * 0.6 + (((event.clientX - drag.lastX) * 9) / ms) * 0.4;
        drag.lastX = event.clientX;
        drag.at = event.timeStamp;
        draw();
      },
      options,
    );
    const release = (event) => {
      if (!drag) return;
      if (event.timeStamp - drag.at > 80) spin = 0;
      spin = clamp(spin, -6, 6);
      drag = null;
      settle = 0;
      stage.classList.remove('is-dragging');
      // Return the short way round if the model was spun past half a turn.
      const home = HOME + Math.sin(t * 0.45) * 0.42;
      yaw = home + Math.atan2(Math.sin(yaw - home), Math.cos(yaw - home));
      play();
    };
    stage.addEventListener('pointerup', release, options);
    stage.addEventListener('pointercancel', release, options);
    canvas.addEventListener(
      'keydown',
      (event) => {
        const step = { ArrowLeft: -0.26, ArrowRight: 0.26 }[event.key];
        if (!step) return;
        event.preventDefault();
        yaw += step;
        spin = 0;
        settle = 0;
        draw();
      },
      options,
    );
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()), options);
    calm.addEventListener('change', refresh, options);
    const watcher = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (visible) play();
      else stop();
    });
    watcher.observe(stage);
    const sizer = new ResizeObserver(() => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const ratio = clamp(devicePixelRatio || 1, 2, 3);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    sizer.observe(canvas);
    document.fonts?.ready.then(draw);
    mark();
    teardown = () => {
      stop();
      watcher.disconnect();
      sizer.disconnect();
      controller.abort();
      stage.remove();
      teardown = () => {};
    };
  }

  // Phones get their own drawing; crossing the breakpoint swaps it and keeps the storeys shown.
  let current = null;
  const phone = matchMedia('(max-width: 600px)');
  function mount(host) {
    teardown();
    current = host;
    storeys = 1;
    if (host) (phone.matches ? mountPhone : mountWide)(host);
  }
  phone.addEventListener('change', () => {
    teardown();
    if (current?.isConnected) (phone.matches ? mountPhone : mountWide)(current);
  });

  return { mount, destroy: () => teardown() };
})();
