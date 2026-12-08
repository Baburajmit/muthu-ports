import { memo, useEffect, useRef } from 'react';
import './DotField.css';

// Interactive dotted background for the Home section: a canvas grid of dots that spring away from the cursor and glow near it.
// - The loop only runs while the pointer is near the dots (or dots are still settling) and the section is on screen, then it stops completely.
// - Touch screens have no hover: a soft "virtual pointer" sweeps across every few seconds, and touches push the dots too.
// - prefers-reduced-motion: dots are drawn once, nothing moves.
const GAP = 34, RADIUS = 120, PUSH = 24, TAU = Math.PI * 2;

function DotField() {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(hover: none)').matches;
    let W = 0, H = 0, cols = 0, rows = 0, dpr = 1, ox, oy, vx, vy, raf = 0, visible = true, ambient = 0;
    let mx = -9999, my = -9999, virt = null;

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const near = mx > -999, R2 = RADIUS * RADIUS;
      ctx.fillStyle = 'rgba(255, 190, 110, .2)'; ctx.beginPath();
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = r * cols + c, x = c * GAP + ox[k], y = r * GAP + oy[k]; ctx.moveTo(x + 1.2, y); ctx.arc(x, y, 1.2, 0, TAU); }
      ctx.fill();
      if (!near) return;
      ctx.fillStyle = 'rgba(255, 150, 60, .75)'; ctx.beginPath(); // dots close to the pointer: a little larger and brighter
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const k = r * cols + c, x = c * GAP + ox[k], y = r * GAP + oy[k], dx = x - mx, dy = y - my;
        if (dx * dx + dy * dy < R2) { ctx.moveTo(x + 2, y); ctx.arc(x, y, 2, 0, TAU); }
      }
      ctx.fill();
    };

    const tick = (now) => {
      if (virt) { // touch screens: a virtual pointer glides along a random line for ~1.4 s
        const p = Math.min(1, (now - virt.t0) / 1400), e = p * p * (3 - 2 * p);
        mx = virt.x0 + (virt.x1 - virt.x0) * e; my = virt.y0 + (virt.y1 - virt.y0) * e;
        if (p >= 1) { virt = null; mx = my = -9999; }
      }
      const near = mx > -999, R2 = RADIUS * RADIUS; let moving = false;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const k = r * cols + c, hx = c * GAP, hy = r * GAP;
        let tx = 0, ty = 0;
        if (near) { const dx = hx - mx, dy = hy - my, d2 = dx * dx + dy * dy; if (d2 < R2 && d2 > 0.01) { const d = Math.sqrt(d2), f = (1 - d / RADIUS) ** 2 * PUSH; tx = (dx / d) * f; ty = (dy / d) * f; } }
        vx[k] = (vx[k] + (tx - ox[k]) * 0.14) * 0.78; vy[k] = (vy[k] + (ty - oy[k]) * 0.14) * 0.78; // spring toward the target offset
        ox[k] += vx[k]; oy[k] += vy[k];
        if (Math.abs(ox[k]) + Math.abs(oy[k]) + Math.abs(vx[k]) + Math.abs(vy[k]) > 0.04) moving = true;
      }
      draw();
      raf = visible && (near || moving) ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };

    const size = () => {
      const r = cv.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cols = Math.ceil(W / GAP) + 1; rows = Math.ceil(H / GAP) + 1;
      ox = new Float32Array(cols * rows); oy = new Float32Array(cols * rows); vx = new Float32Array(cols * rows); vy = new Float32Array(cols * rows);
      draw();
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);
    if (reduce) return () => ro.disconnect();

    const move = (e) => {
      if (!visible) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < -RADIUS || y < -RADIUS || x > r.width + RADIUS || y > r.height + RADIUS) { if (mx > -999) { mx = my = -9999; run(); } return; }
      mx = x; my = y; virt = null; run();
    };
    const leave = () => { mx = my = -9999; run(); };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    window.addEventListener('pointerup', touch ? leave : () => {}, { passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); });
    io.observe(cv);
    if (touch) ambient = window.setInterval(() => {
      if (!visible || document.hidden || virt) return;
      virt = { t0: performance.now(), x0: Math.random() * W, y0: Math.random() * H, x1: Math.random() * W, y1: Math.random() * H }; run();
    }, 4500);
    return () => {
      cancelAnimationFrame(raf); clearInterval(ambient); io.disconnect(); ro.disconnect();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move);
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, []);
  return <canvas ref={ref} className="dotfield" aria-hidden="true" />;
}

export default memo(DotField);
