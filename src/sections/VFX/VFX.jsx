import { useEffect, useRef, useState } from 'react';
import './VFX.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';

// Pictures: src/assets/images/vfx/ holds chair.webp (seats), screen.png (the white curved screen) and your VFX pictures (file-name order).
const ALL = import.meta.glob('../../assets/images/vfx/*.{png,jpg,jpeg,webp,avif}', { eager: true, query: '?url', import: 'default' });
const KEYS = Object.keys(ALL).sort();
const base = (k) => k.split('/').pop();
const CHAIR = KEYS.find((k) => /^chair/i.test(base(k))), SCREEN = KEYS.find((k) => /^screen/i.test(base(k)));
const SLIDES = KEYS.filter((k) => k !== CHAIR && k !== SCREEN).map((k) => ALL[k]);

// Velvet curtain: two pleated panels. Opening / closing is a horizontal squash (pleats bunch up as the cloth gathers) and the hem sways with a skew.
// Only transform changes, so it runs on the compositor.
function makeCurtain(host) {
  const [l, r] = host.children;
  return (p, sway) => { // p: 0 closed .. 1 open
    const sc = Math.max(0.06, 1 - p), sk = (sway * 60).toFixed(2);
    l.style.transform = `scaleX(${sc.toFixed(4)}) skewX(${sk}deg)`;
    r.style.transform = `scaleX(${sc.toFixed(4)}) skewX(${-sk}deg)`;
  };
}

// quarter spider web: 8 spokes fanning from the corner, 5 sagging threads between them
const WEB = (() => {
  const A = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 14), p = (r, a) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; let d = '';
  A.forEach((a) => { d += `M0 0L${p(300, a)}`; });
  [55, 105, 155, 210, 265].forEach((r) => A.slice(0, -1).forEach((a, i) => { d += `M${p(r, a)}Q${p(r * 0.9, (a + A[i + 1]) / 2)} ${p(r, A[i + 1])}`; }));
  return d;
})();

const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10); // smootherstep: gentle start and stop, like a heavy curtain

export default function VfxSection() {
  const n = SLIDES.length;
  const [cur, setCur] = useState(0);
  const [busy, setBusy] = useState(false);
  const cvs = useRef(null);
  const draw = useRef(null);
  const raf = useRef(0);

  useEffect(() => { // curtain renderer lives with the screen
    draw.current = makeCurtain(cvs.current); draw.current(1, 0);
    SLIDES.forEach((s) => { new Image().src = s; });
    return () => { cancelAnimationFrame(raf.current); draw.current = null; };
  }, []);

  const go = (d) => {
    if (busy || n < 2) return;
    const to = (cur + d + n) % n;
    const render = draw.current;
    if (!render || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setCur(to); return; }
    setBusy(true);
    const CLOSE = 1150, HOLD = 450, OPEN = 1500, W = 9, Z = 0.38; // ms, ms, ms, spring frequency, damping
    const t0 = performance.now();
    let last = t0, p = 1, sway = 0, vel = 0, swapped = false;
    const tick = (now) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000)); last = now;
      const t = now - t0;
      const np = t < CLOSE ? 1 - smooth(t / CLOSE) : t < CLOSE + HOLD ? 0 : smooth(Math.min(1, (t - CLOSE - HOLD) / OPEN));
      if (!swapped && t >= CLOSE + 180) { swapped = true; setCur(to); } // fully closed: change the picture
      const v = (np - p) / dt; p = np;
      vel += (W * W * (-v * 0.017 - sway) - 2 * Z * W * vel) * dt; sway += vel * dt; // hem swings like heavy cloth
      const done = t >= CLOSE + HOLD + OPEN && Math.abs(sway) < 0.0004 && Math.abs(vel) < 0.004;
      render(done ? 1 : p, done ? 0 : sway);
      if (done || t > CLOSE + HOLD + OPEN + 1200) { render(1, 0); setBusy(false); return; }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  const mask = `url(${ALL[SCREEN]})`;
  return (
    <section className="vfx-section has-sbg" id="vfx" aria-label="VFX">
      <SectionBackground variant="mesh"><svg className="web" viewBox="0 0 300 300" aria-hidden="true"><path d={WEB} /></svg></SectionBackground>
      <p className="vx-title">VFX</p>
      {SCREEN && (
        <div className="vx-box" onClick={() => go(1)}>
          <img className="vx-shape" src={ALL[SCREEN]} alt="" draggable="false" />
          <div className="vx-view" style={{ WebkitMaskImage: mask, maskImage: mask }}>
            <img src={SLIDES[cur]} alt={`VFX ${cur + 1}`} draggable="false" className="vx-img" />
            <div ref={cvs} className="vx-curtain" aria-hidden="true"><i className="vx-cl" /><i className="vx-cr" /></div>
          </div>
          {n > 1 && (
            <>
              <button type="button" className="vx-arrow vx-l" aria-label="Previous VFX" disabled={busy} onClick={(e) => { e.stopPropagation(); go(-1); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
              <button type="button" className="vx-arrow vx-r" aria-label="Next VFX" disabled={busy} onClick={(e) => { e.stopPropagation(); go(1); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
            </>
          )}
        </div>
      )}
      {CHAIR && <img className="vx-seats" src={ALL[CHAIR]} alt="" draggable="false" />}
      {(!CHAIR || !SCREEN) && <p className="vx-note">Put chair and screen images in src/assets/images/vfx.</p>}
      {CHAIR && SCREEN && !n && <p className="vx-note">Add your images to src/assets/images/vfx.</p>}
    </section>
  );
}