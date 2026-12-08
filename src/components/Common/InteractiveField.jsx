import { memo, useEffect, useRef } from 'react';

// Interactive canvas patterns that live inside a SectionBackground (the canvas never takes pointer events; the window's pointer is tracked).
//   boxes  (Shorts)   grid cells light up and fade out where the cursor passes
//   plus   (About)    "+" marks turn into "x" and warm up near the cursor
//   rings  (Contact)  slowly turning dotted rings on the centre and both sides; dots near the cursor are pushed away
// boxes / plus only run a loop while something is lit; rings run at ~30 fps. Everything pauses off-screen.
// Touch screens: a virtual pointer sweeps across every few seconds. prefers-reduced-motion: drawn once, nothing moves.
const TAU = Math.PI * 2;

const makeBoxes = (W, H) => {
  const S = 56, cols = Math.ceil(W / S), rows = Math.ceil(H / S), lv = new Float32Array(cols * rows); // S matches the CSS grid size
  return {
    poke(x, y) {
      const c = Math.floor(x / S), r = Math.floor(y / S);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const k = rr * cols + cc, v = dr || dc ? 0.4 : 1; if (lv[k] < v) lv[k] = v;
      }
    },
    step() { let any = false; for (let k = 0; k < lv.length; k++) if (lv[k] > 0) { lv[k] *= 0.93; if (lv[k] < 0.02) lv[k] = 0; else any = true; } return any; },
    draw(ctx) {
      ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1;
      for (let k = 0; k < lv.length; k++) {
        const v = lv[k]; if (!v) continue; const x = (k % cols) * S, y = Math.floor(k / cols) * S;
        ctx.fillStyle = `rgba(255,138,43,${(0.13 * v).toFixed(3)})`; ctx.fillRect(x + 1, y + 1, S - 1, S - 1);
        ctx.strokeStyle = `rgba(255,170,90,${(0.4 * v).toFixed(3)})`; ctx.strokeRect(x + 0.5, y + 0.5, S, S);
      }
    },
  };
};

const makePlus = (W, H) => {
  const G = 48, R = 100, cols = Math.ceil(W / G) + 1, rows = Math.ceil(H / G) + 1, lv = new Float32Array(cols * rows);
  return {
    poke(x, y) {
      for (let r = Math.max(0, Math.floor((y - R) / G)); r <= Math.min(rows - 1, Math.ceil((y + R) / G)); r++)
        for (let c = Math.max(0, Math.floor((x - R) / G)); c <= Math.min(cols - 1, Math.ceil((x + R) / G)); c++) {
          const d = Math.hypot(c * G - x, r * G - y); if (d < R) { const k = r * cols + c, v = 1 - d / R; if (lv[k] < v) lv[k] = v; }
        }
    },
    step() { let any = false; for (let k = 0; k < lv.length; k++) if (lv[k] > 0) { lv[k] *= 0.92; if (lv[k] < 0.02) lv[k] = 0; else any = true; } return any; },
    draw(ctx) {
      ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,213,128,.11)'; ctx.beginPath();
      for (let k = 0; k < lv.length; k++) { if (lv[k]) continue; const x = (k % cols) * G, y = Math.floor(k / cols) * G; ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); }
      ctx.stroke();
      for (let k = 0; k < lv.length; k++) {
        const v = lv[k]; if (!v) continue; const x = (k % cols) * G, y = Math.floor(k / cols) * G, a = (v * Math.PI) / 4, l = 4 + v * 2, c = Math.cos(a) * l, s = Math.sin(a) * l;
        ctx.strokeStyle = `rgba(255,150,60,${(0.11 + 0.5 * v).toFixed(3)})`; ctx.beginPath(); ctx.moveTo(x - c, y - s); ctx.lineTo(x + c, y + s); ctx.moveTo(x + s, y - c); ctx.lineTo(x - s, y + c); ctx.stroke();
      }
    },
  };
};

const makeRings = (W, H) => {
  const STEP = Math.max(48, Math.min(W, H) * 0.085), R = 130, R2 = R * R;
  const sets = [{ x: W * 0.5, y: H * 0.56, n: 7, a: 1 }, { x: W * 0.07, y: H * 0.5, n: 5, a: 0.5 }, { x: W * 0.93, y: H * 0.5, n: 5, a: 0.5 }]; // centre + both sides, sides fainter
  const arcs = [], D = [];
  sets.forEach((s, si) => {
    for (let k = 1; k <= s.n; k++) {
      const r = k * STEP, cnt = Math.max(8, Math.round((TAU * r) / 30)), w = (si % 2 ? -1 : 1) * (k % 2 ? 1 : -1) * (0.05 + 0.04 / k);
      arcs.push({ x: s.x, y: s.y, r, a: s.a });
      for (let i = 0; i < cnt; i++) D.push({ cx: s.x, cy: s.y, r, a0: (i / cnt) * TAU, w, al: s.a, ox: 0, oy: 0, vx: 0, vy: 0 });
    }
  });
  const N = D.length, X = new Float32Array(N), Y = new Float32Array(N), hot = new Uint8Array(N); let t = 0;
  const api = {
    continuous: true,
    step(dt, mx, my) {
      t += dt;
      for (let i = 0; i < N; i++) {
        const d = D[i], a = d.a0 + d.w * t, bx = d.cx + Math.cos(a) * d.r, by = d.cy + Math.sin(a) * d.r; let tx = 0, ty = 0;
        if (mx > -999) { const dx = bx - mx, dy = by - my, d2 = dx * dx + dy * dy; if (d2 < R2 && d2 > 0.01) { const q = Math.sqrt(d2), f = (1 - q / R) ** 2 * 24; tx = (dx / q) * f; ty = (dy / q) * f; } }
        d.vx = (d.vx + (tx - d.ox) * 0.16) * 0.76; d.vy = (d.vy + (ty - d.oy) * 0.16) * 0.76; d.ox += d.vx; d.oy += d.vy;
        X[i] = bx + d.ox; Y[i] = by + d.oy; hot[i] = Math.abs(d.ox) + Math.abs(d.oy) > 2 ? 1 : 0;
      }
      return true;
    },
    draw(ctx) {
      ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1;
      for (const al of [1, 0.5]) { ctx.strokeStyle = `rgba(255,213,128,${0.055 * al})`; ctx.beginPath(); for (const c of arcs) if (c.a === al) { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, TAU); } ctx.stroke(); }
      const batch = (style, test, size) => { ctx.fillStyle = style; ctx.beginPath(); for (let i = 0; i < N; i++) if (test(i)) { ctx.moveTo(X[i] + size, Y[i]); ctx.arc(X[i], Y[i], size, 0, TAU); } ctx.fill(); };
      batch('rgba(255,190,110,.2)', (i) => !hot[i] && D[i].al === 1, 1.3);
      batch('rgba(255,190,110,.1)', (i) => !hot[i] && D[i].al !== 1, 1.3);
      batch('rgba(255,150,60,.6)', (i) => hot[i], 1.8);
    },
  };
  api.step(0, -9999, -9999);
  return api;
};

const KINDS = { boxes: makeBoxes, plus: makePlus, rings: makeRings };

function InteractiveField({ kind }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext('2d'), make = KINDS[kind];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches, touch = window.matchMedia('(hover: none)').matches;
    let W = 0, H = 0, f = null, raf = 0, visible = true, mx = -9999, my = -9999, last = 0, virt = null, amb = 0;

    const tick = (now) => {
      raf = 0;
      if (f.continuous && now - last < 30) { raf = requestAnimationFrame(tick); return; } // ~30 fps is plenty for slow rings
      const dt = Math.min(0.05, (now - last) / 1000 || 0.033); last = now;
      if (virt) {
        const p = Math.min(1, (now - virt.t0) / 1400), e = p * p * (3 - 2 * p);
        mx = virt.x0 + (virt.x1 - virt.x0) * e; my = virt.y0 + (virt.y1 - virt.y0) * e;
        if (p >= 1) { virt = null; mx = my = -9999; }
      }
      if (f.poke && mx > -999) f.poke(mx, my);
      const more = f.step(dt, mx, my); f.draw(ctx);
      if (visible && (more || mx > -999 || f.continuous)) raf = requestAnimationFrame(tick);
    };
    const run = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };
    const size = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5); W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      f = make(W, H); f.draw(ctx);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);
    if (reduce) return () => ro.disconnect();

    const move = (e) => {
      if (!visible) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) { if (mx > -999) { mx = my = -9999; run(); } return; }
      mx = x; my = y; virt = null; run();
    };
    const leave = () => { mx = my = -9999; run(); };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    if (touch) window.addEventListener('pointerup', leave, { passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); });
    io.observe(cv);
    if (f.continuous) run();
    if (touch && !f.continuous) amb = window.setInterval(() => {
      if (!visible || document.hidden || virt) return;
      virt = { t0: performance.now(), x0: Math.random() * W, y0: Math.random() * H, x1: Math.random() * W, y1: Math.random() * H }; run();
    }, 4500);
    return () => {
      cancelAnimationFrame(raf); clearInterval(amb); io.disconnect(); ro.disconnect();
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move); window.removeEventListener('pointerup', leave);
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, [kind]);
  return <canvas ref={ref} className="sbg-canvas" />;
}

export default memo(InteractiveField);