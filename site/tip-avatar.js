/** Draw the TIP mascot locally, following the pointer on devices with a mouse. */
window.TechouseTipAvatar = {
  mount(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const scale = canvas.width / 356;
    ctx.setTransform(scale, 0, 0, scale, -84 * scale, -42 * scale);
    const body = new Path2D(
      'M182 273 C171 243 166 196 175 154 C185 107 217 75 263 75 ' +
      'C308 75 339 102 348 138 C356 168 348 213 345 244 ' +
      'C340 294 336 339 304 353 C279 364 249 344 245 317 ' +
      'L232 240 C230 227 236 218 248 217 C261 216 269 223 272 238 ' +
      'L283 294 C285 304 294 307 301 301 C310 292 315 270 318 249'
    );

    function oval(x, y, rx, ry, paint) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = paint;
      ctx.fill();
    }

    function stroke(path, paint, width) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = paint;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }

    function eye(x, y, tx, ty, blink) {
      const open = Math.max(.055, 1 - blink);
      const dx = tx - x;
      const dy = ty - y;
      const distance = Math.hypot(dx, dy);
      const travel = Math.min(distance / 7, 11);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.16, open * 1.1);
      const sclera = ctx.createRadialGradient(-8, -12, 3, 4, 8, 36);
      sclera.addColorStop(0, '#fffff8');
      sclera.addColorStop(.62, '#f6f7df');
      sclera.addColorStop(1, '#b9cfbc');
      ctx.shadowColor = '#0c3426';
      ctx.shadowBlur = 11;
      ctx.shadowOffsetY = 6;
      oval(0, 0, 31, 34, sclera);
      ctx.shadowColor = 'transparent';
      const px = distance ? dx / distance * travel : 0;
      const py = distance ? dy / distance * travel : 0;
      const iris = ctx.createRadialGradient(px - 3, py - 4, 0, px, py, 13);
      iris.addColorStop(0, '#79ae82');
      iris.addColorStop(1, '#235d48');
      oval(px, py, 15, 16, iris);
      oval(px, py, 11, 12, '#102d28');
      oval(px - 4, py - 5, 4, 4, '#fbfff4');
      oval(px + 4, py + 4, 1.35, 1.35, '#b8e2c9');
      ctx.restore();
    }

    function shapeSmile() {
      const mouth = new Path2D('M233 191 Q245 197 258 190 Q253 208 245 208 Q237 207 233 191Z');
      ctx.fillStyle = '#153f32';
      ctx.fill(mouth);
      oval(246, 203, 4.5, 2.1, '#e8af80');
    }

    function draw(time, tx, ty, move) {
      ctx.clearRect(0, 0, 560, 440);
      const phase = time * Math.PI * 2 / 4.8;
      const lift = move ? -5 * Math.sin(phase) - 3 * Math.sin(2 * phase) : 0;
      const tilt = move ? .035 * Math.sin(phase + .6) : 0;
      const blinkPhase = (time + .75) % 2.4;
      const blink = move ? Math.max(0, 1 - Math.abs(blinkPhase - 1.7) / .12) : 0;
      ctx.save();
      ctx.translate(266, 216 + lift);
      ctx.rotate(tilt);
      ctx.translate(-266, -216);
      const enamel = ctx.createLinearGradient(172, 110, 350, 333);
      enamel.addColorStop(0, '#4d957b');
      enamel.addColorStop(.25, '#82b39a');
      enamel.addColorStop(.42, '#3d856c');
      enamel.addColorStop(.68, '#235945');
      enamel.addColorStop(.88, '#31765e');
      enamel.addColorStop(1, '#8ebf9f');
      ctx.shadowColor = '#183b2a4d';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 8;
      stroke(body, '#153f32', 37);
      ctx.shadowColor = 'transparent';
      stroke(body, enamel, 31);
      ctx.save();
      ctx.translate(-2, -4);
      stroke(body, '#e3f7cf66', 4);
      ctx.restore();

      const caps = ctx.createLinearGradient(171, 247, 198, 278);
      caps.addColorStop(0, '#ffdf91');
      caps.addColorStop(.5, '#dba74f');
      caps.addColorStop(1, '#a86931');
      stroke(new Path2D('M181 264 L183 275'), caps, 30);
      stroke(new Path2D('M317 257 L319 247'), caps, 29);
      stroke(new Path2D('M173 265 L175 272'), '#fff0b3a0', 2);

      const lookUp = Math.max(-3, Math.min(3, (ty - 170) / 25));
      ctx.save();
      ctx.translate(0, lookUp);
      stroke(new Path2D('M178 134 Q203 110 230 130'), '#174336', 6.5);
      stroke(new Path2D('M261 127 Q287 103 314 127'), '#174336', 6.5);
      ctx.restore();
      eye(202, 171, tx, ty, blink);
      eye(290, 165, tx, ty, blink);
      shapeSmile();
      oval(183, 201, 9, 4, '#efad79');
      oval(312, 197, 9, 4, '#efad79');
      ctx.restore();

    }

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const controller = new AbortController();
    const { signal } = controller;
    let frameId;
    let wantedX = 246;
    let wantedY = 171;
    let gazeX = wantedX;
    let gazeY = wantedY;

    function frame(now) {
      gazeX += (wantedX - gazeX) * 0.2;
      gazeY += (wantedY - gazeY) * 0.2;
      draw(now / 1000, gazeX, gazeY, true);
      frameId = requestAnimationFrame(frame);
    }
    function refreshMotion() {
      cancelAnimationFrame(frameId);
      if (reduced.matches) draw(0, 246, 171, false);
      else frameId = requestAnimationFrame(frame);
    }
    document.addEventListener('pointermove', (event) => {
      if (reduced.matches || event.pointerType === 'touch') return;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width) return;
      wantedX = 84 + ((event.clientX - bounds.left) / bounds.width) * 356;
      wantedY = 42 + ((event.clientY - bounds.top) / bounds.height) * 356;
    }, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', () => {
      wantedX = 246;
      wantedY = 171;
    }, { signal });
    reduced.addEventListener('change', refreshMotion, { signal });
    draw(0, gazeX, gazeY, false);
    refreshMotion();
    return () => {
      controller.abort();
      cancelAnimationFrame(frameId);
    };
  },
};
