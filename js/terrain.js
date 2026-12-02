// Animated topographic contour map (marching squares over drifting Perlin noise).
// The cursor raises a hill under it; the highest contours glow copper.
export function terrain(canvas, { cell = 12, levels = 16, interactive = true, seed = 7 } = {}) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- seeded Perlin noise ---
  const perm = new Uint8Array(512);
  { const a = [...Array(256).keys()]; let s = seed * 9301 + 49297;
    for (let i = 255; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = a[i & 255]; }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y) => { const u = h & 4 ? y : x, v = h & 4 ? x : y; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  function noise(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y), A = perm[X] + Y, B = perm[X + 1] + Y;
    const l1 = grad(perm[A], x, y) + u * (grad(perm[B], x - 1, y) - grad(perm[A], x, y));
    const l2 = grad(perm[A + 1], x, y - 1) + u * (grad(perm[B + 1], x - 1, y - 1) - grad(perm[A + 1], x, y - 1));
    return (l1 + v * (l2 - l1)) * 0.5;
  }

  // edges: 0 top, 1 right, 2 bottom, 3 left
  const SEG = [[], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [3, 0], [3, 0], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], []];

  let W = 0, H = 0, dpr = 1, cols = 0, rows = 0, field;
  const m = { x: 0, y: 0, tx: 0, ty: 0, s: 0, ts: 0 };

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    cols = Math.ceil(W / cell) + 2; rows = Math.ceil(H / cell) + 2;
    field = new Float32Array(cols * rows);
    if (reduce) draw(0);
  }

  function draw(t) {
    const sc = 0.0021, R2 = 2 * 170 * 170;
    m.x += (m.tx - m.x) * 0.08; m.y += (m.ty - m.y) * 0.08; m.s += (m.ts - m.s) * 0.04;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * cell, y = j * cell;
      let v = 0.68 * noise(x * sc + t * 0.018, y * sc - t * 0.011)
            + 0.32 * noise(x * sc * 2.3 - t * 0.014 + 11.3, y * sc * 2.3 + t * 0.009 + 4.7);
      if (m.s > 0.002) { const dx = x - m.x, dy = y - m.y; v += 0.42 * m.s * Math.exp(-(dx * dx + dy * dy) / R2); }
      field[j * cols + i] = v;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round';
    const lo = -0.42, hi = 0.62, step = (hi - lo) / levels;
    for (let l = 0; l < levels; l++) {
      const th = lo + l * step;
      const peak = th > 0.36, index = l % 4 === 0;
      ctx.strokeStyle = peak ? `rgba(212,146,79,${0.28 + (th - 0.36) * 1.4})` : index ? 'rgba(147,192,110,.20)' : 'rgba(147,192,110,.085)';
      ctx.lineWidth = peak ? 1.2 : index ? 1.1 : 0.8;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = field[j * cols + i], b = field[j * cols + i + 1], c = field[(j + 1) * cols + i + 1], d = field[(j + 1) * cols + i];
        const k = (a > th) << 3 | (b > th) << 2 | (c > th) << 1 | (d > th);
        if (k === 0 || k === 15) continue;
        const s = SEG[k];
        for (let n = 0; n < s.length; n += 2) {
          const p = pt(s[n], i, j, a, b, c, d, th), q = pt(s[n + 1], i, j, a, b, c, d, th);
          ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
        }
      }
      ctx.stroke();
    }
  }
  function pt(e, i, j, a, b, c, d, th) {
    const f = (u, v) => (th - u) / (v - u);
    switch (e) {
      case 0: return [(i + f(a, b)) * cell, j * cell];
      case 1: return [(i + 1) * cell, (j + f(b, c)) * cell];
      case 2: return [(i + f(d, c)) * cell, (j + 1) * cell];
      default: return [i * cell, (j + f(a, d)) * cell];
    }
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  if (reduce) return;

  if (interactive) {
    addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top, inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      m.tx = x; m.ty = y; m.ts = inside && e.pointerType !== 'touch' ? 1 : 0;
      if (m.s < 0.01) { m.x = x; m.y = y; }
    }, { passive: true });
    document.addEventListener('pointerleave', () => m.ts = 0);
  }

  let visible = true, last = 0, t = Math.random() * 100;
  new IntersectionObserver(([en]) => visible = en.isIntersecting).observe(canvas);
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!visible || now - last < 33) return;
    t += Math.min(now - last, 100) / 1000; last = now;
    draw(t);
  })(0);
}
