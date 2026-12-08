import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { frame as perfFrame } from '../../utils/quality.js';
import '../../components/Common/NavArrow.css';
import './Thumbnails.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';

/* ---------- images: drop your own files into src/assets/images/thumbnails/ (jpg, png, webp, avif) ---------- */
const placeholder = (i) => {
  const h = [28, 200, 150][i];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 85% 55%)"/><stop offset="1" stop-color="hsl(${h + 50} 80% 18%)"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/><circle cx="${300 + i * 340}" cy="360" r="230" fill="rgba(255,255,255,.16)"/><circle cx="${900 - i * 200}" cy="200" r="110" fill="rgba(0,0,0,.2)"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
};
const found = Object.entries(import.meta.glob('../../assets/images/thumbnails/*.{jpg,jpeg,png,webp,avif}', { eager: true, import: 'default' }))
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, u]) => u);
const IMAGES = found.length ? found : [0, 1, 2].map(placeholder);

/* ---------- puzzle geometry (design space 960x540, scaled to fit) ---------- */
const COLS = 8, ROWS = 6, W = 960, H = 540, CW = W / COLS, CH = H / ROWS;
const S = Math.min(CW, CH), M = Math.ceil(S * 0.4), KS = 1.2, R = 18, BW = CW + 2 * M, BH = CH + 2 * M;
const MISSING = new Set(); // every socket is filled
const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263 + 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hE = (r, c) => (rnd(r * 13 + 1, c * 7 + 2) > .5 ? 1 : -1);
const vE = (r, c) => (rnd(r * 5 + 9, c * 11 + 3) > .5 ? 1 : -1);
const f = (n) => +n.toFixed(1);
function edge(ax, ay, bx, by, sg) {
  if (!sg) return `L${f(bx)} ${f(by)}`;
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy), tx = dx / L, ty = dy / L, nx = ty * sg, ny = -tx * sg;
  const P = (u, v) => { const s = L / 2 + (u - .5) * S; return `${f(ax + tx * s + nx * v * KS * S)} ${f(ay + ty * s + ny * v * KS * S)}`; };
  return `L${P(.37, 0)}C${P(.43, .02)} ${P(.42, .08)} ${P(.4, .13)}C${P(.34, .2)} ${P(.38, .31)} ${P(.5, .31)}C${P(.62, .31)} ${P(.66, .2)} ${P(.6, .13)}C${P(.58, .08)} ${P(.57, .02)} ${P(.63, 0)}L${f(bx)} ${f(by)}`;
}
const PIECES = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const i = r * COLS + c; if (MISSING.has(i)) continue;
  const x0 = M, y0 = M, x1 = M + CW, y1 = M + CH;
  const tp = r > 0 ? -hE(r - 1, c) : 0, rt = c < COLS - 1 ? vE(r, c) : 0, bt = r < ROWS - 1 ? hE(r, c) : 0, lt = c > 0 ? -vE(r, c - 1) : 0;
  // outer corners of the whole puzzle are rounded (only where both sides are flat)
  const rTL = !tp && !lt ? R : 0, rTR = !tp && !rt ? R : 0, rBR = !bt && !rt ? R : 0, rBL = !bt && !lt ? R : 0;
  const d = `M${x0 + rTL} ${y0}${edge(x0 + rTL, y0, x1 - rTR, y0, tp)}${rTR ? `Q${x1} ${y0} ${x1} ${y0 + rTR}` : ''}${edge(x1, y0 + rTR, x1, y1 - rBR, rt)}${rBR ? `Q${x1} ${y1} ${x1 - rBR} ${y1}` : ''}${edge(x1 - rBR, y1, x0 + rBL, y1, bt)}${rBL ? `Q${x0} ${y1} ${x0} ${y1 - rBL}` : ''}${edge(x0, y1 - rBL, x0, y0 + rTL, lt)}${rTL ? `Q${x0} ${y0} ${x0 + rTL} ${y0}` : ''}Z`;
  const px = c * CW - M, py = r * CH - M, cx = c * CW + CW / 2, cy = r * CH + CH / 2;
  PIECES.push({ i, d, px, py, cx, cy, z: 1 + Math.floor(rnd(i, 99) * 40), delay: Math.hypot(cx - W / 2, cy - H / 2) / 560 * 420 + rnd(i, 5) * 220 });
}

const Lines = ({ d }) => (
  <svg width={BW} height={BH} viewBox={`0 0 ${BW} ${BH}`} aria-hidden="true">
    <path d={d} fill="none" stroke="rgba(0,0,0,.13)" strokeWidth="1.2" />
    <path d={d} transform="translate(1.1 1.1)" fill="none" stroke="rgba(255,255,255,.09)" strokeWidth="1.4" />
    <path d={d} transform="translate(-1.1 -1.1)" fill="none" stroke="rgba(0,0,0,.05)" strokeWidth="1.4" />
  </svg>
);
const Piece = memo(function Piece({ p }) {
  return (
    <div className="pz-cell" style={{ left: p.px, top: p.py, width: BW, height: BH, zIndex: p.z, '--px': p.px + 'px', '--py': p.py + 'px', '--cp': `path('${p.d}')` }}>
      <div className="pz">
        <div className="pz-in" style={{ transformOrigin: `${W / 2 - p.px}px ${H / 2 - p.py}px` }}>
          <i className="pz-f"><Lines d={p.d} /></i>
          <i className="pz-b" />
        </div>
      </div>
      <i className="pz-hit" />
    </div>
  );
});

/* ---------- image loading (cover-fit into the 960x540 design space) ---------- */
const cache = new Map();
function load(src) {
  if (!cache.has(src)) cache.set(src, new Promise((res) => {
    const im = new Image(); im.src = src;
    const done = () => { const k = Math.max(W / im.naturalWidth, H / im.naturalHeight) || 1, w = im.naturalWidth * k, h = im.naturalHeight * k; res({ src, w, h, x: (W - w) / 2, y: (H - h) / 2 }); };
    (im.decode ? im.decode() : Promise.reject()).then(done, done);
  }));
  return cache.get(src);
}
const vars = (k, m) => m ? { [`--${k}u`]: `url("${m.src}")`, [`--${k}w`]: m.w + 'px', [`--${k}h`]: m.h + 'px', [`--${k}x`]: m.x + 'px', [`--${k}y`]: m.y + 'px' } : {};
const TAU = Math.PI * 2, DUR = 2.1, FOCAL = 1800;
const sm5 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };
const bl = (u) => Math.sin(Math.PI * u) ** 2, rd = Math.random;
const sineIO = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
// "Scatter & Reform": every piece drifts away, turns over to show the next image and drifts home.
// Chosen out of the four original transitions: it needs the least maths per frame (no helix / globe / ring trigonometry),
// reads well flat, and has no long idle pieces. Depth is a scale, the turn is a horizontal squash (scaleX) - no 3D transforms. Kept lean: 2.6 s, no per-piece tilt, no seam lines on the hidden back face.
const scatterInit = (p) => { p.ax = (rd() - .5) * 760; p.ay = (rd() - .5) * 460; p.az = -250 + rd() * 500; p.bx = (rd() - .5) * 300; p.by = (rd() - .5) * 300; p.rz = (rd() - .5) * 200; p.z = p.az; };
// pose of one piece at progress u (0 = home, 1 = home turned over on its back face)
const scatterPose = (p, u) => {
  const b = bl(u), w = Math.sin(TAU * u) * b, a = Math.PI * sm5((u - .3) / .4), s = FOCAL / (FOCAL - p.az * b);
  const x = (p.dx + p.ax * b + p.bx * w) * s, y = (p.dy + p.ay * b + p.by * w) * s, cy = Math.cos(a);
  return { back: cy < 0, tf: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(s * cy).toFixed(4)},${s.toFixed(4)}) rotate(${(p.rz * b).toFixed(2)}deg) translate(${(-p.dx).toFixed(1)}px,${(-p.dy).toFixed(1)}px)` };
};

export default function Thumbnails() {
  const [cur, setCur] = useState(null), [nxt, setNxt] = useState(null);
  const [idx, setIdx] = useState(0), [busy, setBusy] = useState(false);
  const viewRef = useRef(null), stageRef = useRef(null), lock = useRef(false);
  const nxtRef = useRef(null), gen = useRef(0); // nxtRef = image currently staged on the back faces; gen invalidates a staging timer when a new transition starts
  const N = IMAGES.length;

  useEffect(() => { load(IMAGES[0]).then(setCur); if (N > 1) load(IMAGES[1]).then((m) => { if (!nxtRef.current) { nxtRef.current = m; setNxt(m); } }); }, []); // the second image is staged on the back faces up front
  useEffect(() => {
    const v = viewRef.current, fit = () => v.style.setProperty('--sc', v.clientWidth / W);
    fit(); const ro = new ResizeObserver(fit); ro.observe(v); return () => ro.disconnect();
  }, []);

  const go = useCallback(async (to) => {
    if (lock.current || !cur || N < 2 || to === idx) return;
    lock.current = true; setBusy(true); gen.current++;
    const m = await load(IMAGES[to]);
    if (nxtRef.current !== m) { nxtRef.current = m; flushSync(() => setNxt(m)); } // already staged (the common 'next' click): nothing to repaint before the motion starts
    const nodes = stageRef.current.querySelectorAll('.pz-in');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { flushSync(() => { setCur(m); setIdx(to); }); lock.current = false; setBusy(false); return; }
    const K = PIECES.map((p) => ({ i: p.i, dx: p.cx - W / 2, dy: p.cy - H / 2, z: 0 }));
    K.forEach(scatterInit);
    const dl = K.map(() => rd() * .35), total = Math.max(...dl) + DUR, cells = Array.from(nodes, (el) => el.parentNode.parentNode), last = new Array(K.length).fill(-1), flipped = new Array(K.length).fill(false);
    cells.forEach((cl, k) => { cl.style.zIndex = 10 + Math.round((K[k].z + 400) / 8); }); // nearer pieces draw on top
    await new Promise((res) => {
      const t0 = performance.now();
      const tick = (now) => {
        perfFrame(now);
        const t = Math.min(total, (now - t0) / 1000);
        for (let k = 0; k < K.length; k++) { // pieces that are still waiting / already home are skipped
          const u = sineIO(Math.min(1, Math.max(0, (t - dl[k]) / DUR)));
          if (u === last[k]) continue;
          last[k] = u;
          const { back, tf } = scatterPose(K[k], u);
          nodes[k].style.transform = tf;
          if (back !== flipped[k]) { flipped[k] = back; nodes[k].toggleAttribute('data-b', back); }
        }
        if (t < total) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    flushSync(() => { setCur(m); setIdx(to); }); // front faces now show the new image, so dropping the flip is seamless
    nodes.forEach((el) => { el.style.transform = ''; el.removeAttribute('data-b'); });
    cells.forEach((cl, k) => { cl.style.zIndex = PIECES[k].z; });
    lock.current = false; setBusy(false);
    const g = gen.current, ahead = IMAGES[(to + 1) % N];
    load(ahead).then((n2) => setTimeout(() => { if (gen.current === g && !lock.current) { nxtRef.current = n2; setNxt(n2); } }, 700)); // stage the following image shortly after the motion settles, so the next click starts at once
  }, [cur, idx, N]);

  const start = Math.min(Math.max(idx - 1, 0), Math.max(N - 4, 0));
  const step = (d) => go((idx + d + N) % N);

  return (
    <section className="tn-section has-sbg" id="thumbnails" aria-label="Thumbnails">
      <SectionBackground variant="network" />
      <h2 className="tn-title">Thumbnails</h2>
      <div className="tn-view" ref={viewRef} tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
        <div ref={stageRef} className={`tn-stage${busy ? ' is-busy' : ''}${cur ? ' is-ready' : ''}`} style={{ ...vars('c', cur), ...vars('n', nxt) }}>
          {PIECES.map((p) => <Piece key={p.i} p={p} />)}
        </div>
      </div>
      {N > 1 && (
        <div className="tn-nav">
          <button type="button" className="lf-arrow" aria-label="Previous thumbnail" disabled={busy} onClick={() => step(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 5l-7 7 7 7" /></svg></button>
          <div className="tn-dots">
            <div className="tn-dots-track" style={{ transform: `translateX(${-start * 22}px)` }}>
              {IMAGES.map((_, k) => {
                const rel = k - start, out = rel < 0 || rel > 3;
                const edge = !out && ((rel === 0 && start > 0) || (rel === 3 && start + 3 < N - 1));
                return <button type="button" key={k} tabIndex={out ? -1 : 0} className={`tn-dot${k === idx ? ' is-on' : ''}${edge ? ' is-edge' : ''}${out ? ' is-out' : ''}`} aria-label={`Go to image ${k + 1}`} aria-current={k === idx} disabled={busy} onClick={() => go(k)} />;
              })}
            </div>
          </div>
          <button type="button" className="lf-arrow" aria-label="Next thumbnail" disabled={busy} onClick={() => step(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5l7 7-7 7" /></svg></button>
        </div>
      )}
    </section>
  );
}