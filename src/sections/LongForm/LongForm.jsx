import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import '../../components/Common/NavArrow.css';
import './LongForm.css';
import { useContent } from '../../lib/content.js';
import ClipPlayer from '../../components/Common/ClipPlayer.jsx';
import { createBody, step, attach, ropePath, quadMatrix, quadPoint } from '../../utils/hangingPhysics.js';
import { frame as perfFrame, isLite, isUltra } from '../../utils/quality.js';
import SectionBackground from '../../components/Common/SectionBackground.jsx';

const SW = 1666, SH = 944; // stage size taken from the reference image
// x = string x, top = where the card's top edge hangs, off = which video it shows relative to the main one,
// d = depth layer (0 = foreground), spin = slow turning speed in rad/s (sign = direction)
// every card's picture area is exactly 16:9 (width - 2 x border) x (height - 2 x border), the same shape as the main card, so a card is never cropped or stretched on its way to the front
const CARDS = [
  { k: 'main', w: 786, h: 460, x: 834, top: 268, off: 0, d: 0 }, // inner area 746 x 420 = exactly 16:9
  { k: 'l1', w: 324, h: 187, x: 261, top: 506, off: -1, d: 1, wind: 0.9, spin: 0.38, seed: 0.7 },
  { k: 'r1', w: 324, h: 187, x: 1399, top: 479, off: 1, d: 1, wind: 0.8, spin: -0.3, seed: 2.9 },
  { k: 'l2', w: 146, h: 87, x: 133, top: 347, off: -2, d: 2, wind: 0.9, spin: 0.62, seed: 4.6 },
  { k: 'r2', w: 146, h: 87, x: 1504, top: 328, off: 2, d: 2, wind: 0.8, spin: -0.55, seed: 1.8 },
  { k: 'l3', w: 106, h: 63, x: 364, top: 331, off: -3, d: 3, wind: 0.8, spin: -0.7, seed: 3.3 },
  { k: 'r3', w: 109, h: 65, x: 1311, top: 319, off: 3, d: 3, wind: 0.8, spin: 0.5, seed: 5.4 },
];
const MAXDOTS = 5;
const INWARD = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; // TL TR BR BL
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const embed = (id) => `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&enablejsapi=1`;
const STRETCH = 9800 / 620; // how far the rope stretches under a card's weight (G / K_ROPE in hangingPhysics.js)
const mod = (a, n) => ((a % n) + n) % n;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const hex = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16));
const rgb = (c) => `rgb(${c.map(Math.round).join(',')})`;
// the look of each depth layer (mirrors LongForm.css) so a card can blend from one layer's look into another's while it travels
const BW = [20, 5, 5, 4, 3], RR = [44, 24, 14, 11, 8];
const BC = ['#ffd580', '#9a8350', '#5f4e2c', '#473a22', '#3d3422'], BS = ['#c8963f', '#6f5d38', '#473a20', '#33291a', '#2c2518'];
const KN = [[-16, 22, 16], [-10, 13, 10], [-7, 9, 7], [-7, 9, 7], [-5, 7, 5]]; // knot: top, width, height
const TO = [1, 0.87, 0.74, 0.61, 0.5]; // thumbnail dimming per depth layer (mirrors --to in LongForm.css)
const look = (c) => {
  const m = c.d === 0;
  return { bw: BW[c.d], r: RR[c.d], d: c.d, to: TO[c.d], bc: hex(BC[c.d]), bs: hex(BS[c.d]), kn: KN[c.d],
    shy: m ? 14 : 10 - c.d * 2, shb: m ? 30 : 22 - c.d * 4, sha: m ? 0.65 : 0.7 - c.d * 0.1, gla: m ? 0.3 : 0, s2y: m ? 6 : 4, s2b: m ? 18 : 14, ina: m ? 0.25 : 0 };
};
const mix = (a, b, e) => { const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, n) => lerp(v, b[k][n], e)) : lerp(a[k], b[k], e); return o; };
const LOOK_VARS = ['--bw', '--r', '--bc', '--bs', '--to', '--sh-y', '--sh-b', '--sh-a', '--gl-a', '--gl-b', '--s2-y', '--s2-b', '--in-a'];
// the card is scaled by k, so its css sizes are divided by k to land on the blended on-screen look
const applyLook = (el, knot, lk, k) => {
  const s = el.style, px = (v) => `${(v / k).toFixed(3)}px`;
  s.setProperty('--bw', px(lk.bw)); s.setProperty('--r', px(lk.r)); s.setProperty('--d', lk.d.toFixed(3)); el.__d = lk.d;
  s.setProperty('--bc', rgb(lk.bc)); s.setProperty('--bs', rgb(lk.bs)); s.setProperty('--to', lk.to.toFixed(3));
  s.setProperty('--sh-y', px(lk.shy)); s.setProperty('--sh-b', px(lk.shb)); s.setProperty('--sh-a', lk.sha.toFixed(3));
  s.setProperty('--gl-a', lk.gla.toFixed(3)); s.setProperty('--gl-b', px(40)); s.setProperty('--s2-y', px(lk.s2y)); s.setProperty('--s2-b', px(lk.s2b)); s.setProperty('--in-a', lk.ina.toFixed(3));
  const ks = knot.style; ks.top = px(lk.kn[0]); ks.width = px(lk.kn[1]); ks.height = px(lk.kn[2]); ks.marginLeft = px(-lk.kn[1] / 2);
};
const ROPE_SIDE = [217, 210, 196], ROPE_MAIN = [243, 239, 230];
// desktop: the full-size thumbnail (the 320px one was stretched over the big card and looked blurry until the YouTube player loaded); phones keep the small one
const HI = true; // always the full-size thumbnail (phones too): the small one looked blurry on sharp screens
// videos without a max-size thumbnail are remembered here, so every <img> starts with the URL that works (no 404 -> swap flash after a card lands)
const okThumb = {};
const custom = {}; // custom thumbnails uploaded in the admin, by video id
const thumb = (id) => custom[id] || okThumb[id] || `https://i.ytimg.com/vi/${id}/${HI ? 'maxresdefault' : 'mqdefault'}.jpg`;
const fixThumb = (e) => { const el = e.currentTarget; if (el.src.includes('maxresdefault')) { const id = el.src.split('/vi/')[1].split('/')[0]; okThumb[id] = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; el.src = okThumb[id]; } };

export default function LongForm() {
  const content = useContent(), lc = content.long;
  const videos = useMemo(() => lc.items.filter((v) => v.active !== false && v.id).map((v) => {
    if (v.thumb && v.thumb.url) custom[v.id] = v.thumb.url; else delete custom[v.id];
    return { id: v.id, title: v.title, start: v.start, end: v.end };
  }), [lc.items]);
  const N = videos.length;
  // slots[i] = which video card i shows (slot 0 is the main card). Clicking a card swaps its video with the main one's.
  const [slots, setSlots] = useState(() => CARDS.map((c) => mod(c.off, Math.max(1, N))));
  const [busy, setBusy] = useState(false);   // true while a card is travelling: the old player is removed so only one ever plays
  const [ifReady, setIfReady] = useState(false); // the YouTube player is created once the section is near the screen, not at page load
  const [loaded, setLoaded] = useState('');  // id of the video whose player has finished loading (fades in over the thumbnail)
  const [layout, setLayout] = useState({ scale: 0.5, cropX: 0, cropW: SW });
  const sectionRef = useRef(null), hostRef = useRef(null), viewRef = useRef(null), frontRef = useRef(null), vidEls = useRef([]);
  const cardEls = useRef([]), ropeEls = useRef([]), knotEls = useRef([]);
  const bodies = useRef(CARDS.map(createBody));
  const busyT = useRef(0);
  const face = useRef([]); // per card: is its back toward the viewer?
  const lay = useRef(layout); lay.current = layout;
  const sim = useRef({ px: 0, py: 0, hover: false, drag: null, off: INWARD.map(() => [0, 0, 0, 0]) });
  const live = useRef({ N, slots }); live.current = { N, slots };

  // fit the 1628 x 921 stage to the screen (crop the empty sides on phones)
  useLayoutEffect(() => {
    const fit = () => {
      // span the full screen whatever padding the page has around the section
      const h = hostRef.current;
      h.style.marginLeft = `${-sectionRef.current.getBoundingClientRect().left}px`;
      h.style.width = `${document.documentElement.clientWidth}px`;
      const w = h.clientWidth, cropW = w < 720 ? 900 : SW;
      setLayout((o) => { const n = { scale: w / cropW, cropX: (SW - cropW) / 2, cropW }; return o.scale === n.scale && o.cropX === n.cropX && o.cropW === n.cropW ? o : n; }); // same size: no re-render
    };
    window.addEventListener('resize', fit);
    fit();
    const ro = new ResizeObserver(fit); ro.observe(hostRef.current);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);

  const toStage = (e) => {
    const r = viewRef.current.getBoundingClientRect(), { scale, cropX } = lay.current;
    return { x: (e.clientX - r.left) / scale + cropX, y: (e.clientY - r.top) / scale };
  };

  useEffect(() => {
    const el = hostRef.current; let t = 0;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { t = setTimeout(() => setIfReady(true), 400); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => { clearTimeout(t); io.disconnect(); };
  }, []);

  // thumbnails are fetched AND decoded before they are needed, so a card that lands never waits for a decode
  useEffect(() => { videos.forEach((v) => { const im = new Image(); im.onerror = () => { okThumb[v.id] = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; const f = new Image(); f.src = okThumb[v.id]; if (f.decode) f.decode().catch(() => {}); }; im.src = thumb(v.id); if (im.decode) im.decode().catch(() => {}); }); }, [videos]);

  // ---------- physics loop ----------
  useEffect(() => {
    const B = bodies.current, S = sim.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) B.forEach((b) => (b.spin = 0));
    let raf = 0, last = 0, acc = 0, t = 0, visible = true;
    // Every card, its knot and its string are written together on every frame, so the thread always meets the knot.
    // A write is skipped only when its value did not change (values are rounded so a resting card costs nothing).
    let fc = 0, calm = false, rect = null; const dkEl = [], dkLast = [], swLast = [], trLast = [], kLast = [], dLast = [];
    const draw = () => {
      fc++;
      const lite = isLite(), ultra = isUltra();
      B.forEach((b, i) => {
        if (ultra && i > 0 && (fc & 1)) return; // ultra: a side card, its knot and its string all skip the same frame, so they stay together
        const ce = cardEls.current[i], s = Math.sin(b.ph), cs = Math.cos(b.ph), back = cs < 0;
        const tf = `translate(${(b.cx - b.w / 2).toFixed(1)}px,${(b.cy - b.h / 2).toFixed(1)}px) rotate(${b.th.toFixed(4)}rad) scaleX(${cs.toFixed(4)})${b.kx ? ` scale(${b.kx.toFixed(4)},${b.ky.toFixed(4)})` : ''}`;
        if (tf !== trLast[i]) { trLast[i] = tf; ce.style.transform = tf; }
        const kn = knotEls.current[i], kt = `translate(${b.adx.toFixed(1)}px,${b.ady.toFixed(1)}px)`;
        if (kn && kt !== kLast[i]) { kLast[i] = kt; kn.style.transform = kt; }
        // darkening toward edge-on: written straight to the shade layer (no custom property, so no style recalculation of the card's subtree)
        // light mode: static depth shade only; otherwise only visible steps are written
        const dk = Math.pow(Math.abs(s), 1.3) * 0.62 + (ce.__d ?? CARDS[i].d) * 0.13;
        if (Math.abs(dk - (dkLast[i] ?? -1)) > (lite ? 1 : 0.03)) { dkLast[i] = dk; (dkEl[i] || (dkEl[i] = ce.querySelector('.hc-dk'))).style.opacity = Math.min(1, dk).toFixed(3); }
        if (back !== !!face.current[i]) { face.current[i] = back; vidEls.current[i].style.transform = back ? 'scaleX(-1)' : ''; }
        const [d, sw] = ropePath(b, i % 2 ? 1 : -1), el = ropeEls.current[i], w = ((b.rw ?? (i === 0 ? 3.2 : 1.3)) * sw).toFixed(2);
        if (d !== dLast[i]) { dLast[i] = d; el.setAttribute('d', d); }
        if (w !== swLast[i]) { swLast[i] = w; el.style.strokeWidth = w; }
      });
    };
    // ---------- click-to-zoom: the tapped card flies to the main spot while the main card takes its place ----------
    const place = (r, e, p, i, up) => {
      const b = r.b, bump = up ? 1 + 0.05 * Math.sin(Math.PI * p) : 1, arc = Math.sin(Math.PI * p);
      b.kx = lerp(1, r.kx1, e) * bump; b.ky = lerp(1, r.ky1, e) * bump; b.hh = r.hh0 * b.ky;
      b.ax = lerp(r.ax0, r.axT, e); b.cx = lerp(r.cx0, r.cxT, e);
      b.cy = lerp(r.cy0, r.cyT, e) - (up ? 34 * arc : 0);
      b.th = lerp(r.th0, 0, e) + 0.06 * r.dir * arc; b.ph = lerp(r.ph0, r.phT, e);
      b.vx = b.vy = b.om = b.wph = 0; b.adx = b.ady = 0;
      b.L = attach(b).d - STRETCH;                     // string stays taut and ends exactly on the card's top edge
      // restyling re-rasterises the frame, so the look is blended in a few steps only - but always on the last frame, so the card lands exactly in its final look (no snap when the pictures swap)
      if (e >= 1 || S.tr.n % 12 === 1) applyLook(cardEls.current[i], knotEls.current[i], mix(r.from, r.to, e), b.kx);
      b.rw = lerp(r.rw0, r.rw1, e);
      const rs = ropeEls.current[i].style;
      rs.stroke = rgb(r.rc0.map((v, n) => lerp(v, r.rc1[n], e))); rs.strokeOpacity = lerp(r.ro0, r.ro1, e);
    };
    const finish = (tr) => {
      S.tr = null;
      flushSync(() => setSlots((s) => {
        const n = s.slice(), N = live.current.N; [n[0], n[tr.i]] = [n[tr.i], n[0]];
        if (N > CARDS.length) { // more videos than hanging cards: the card that goes back to hang shows the next video not yet on screen (the watched one is replaced), so the queue keeps moving
          const used = new Set(n.filter((_, q) => q !== tr.i).map((v) => mod(v, N)));
          for (let q = 1; q <= N; q++) { const c = mod(n[0] + q, N); if (!used.has(c)) { n[tr.i] = c; break; } }
        }
        return n;
      })); // swap the two pictures in one commit
      clearTimeout(busyT.current); busyT.current = setTimeout(() => setBusy(false), isLite() ? 700 : 450); // create the YouTube player only once the motion has settled
      [tr.a, tr.m].forEach((r) => { // both bodies go back to their own slot's rest state; the swapped content makes this seamless
        const b = r.b, c = r.ci, el = cardEls.current[r.i], ks = knotEls.current[r.i].style, rs = ropeEls.current[r.i].style;
        Object.assign(b, { ax: c.x, cx: c.x, cy: c.top + c.h / 2, L: r.L0, hh: r.hh0, th: 0, ph: 0, vx: 0, vy: 0, om: 0, wph: 0, adx: 0, ady: 0, kx: undefined, ky: undefined, rw: undefined });
        LOOK_VARS.forEach((v) => el.style.removeProperty(v));
        el.style.setProperty('--d', String(c.d)); el.__d = c.d;
        el.style.zIndex = 20 - c.d * 3;
        ['top', 'width', 'height', 'margin-left'].forEach((v) => ks.removeProperty(v));
        rs.removeProperty('stroke'); rs.removeProperty('stroke-opacity');
      });
    };
    const tick = (now) => {
      perfFrame(now);
      const lite = isLite(), h = 1 / 120; // 120 Hz physics is plenty; in light mode slow frames still keep real-time speed
      const dt = Math.min(lite ? 1 / 15 : 1 / 30, (now - (last || now)) / 1000); last = now; acc += dt;
      if ((fc & 15) === 0) calm = !!cardEls.current[0].querySelector('iframe.is-loaded'); // a playing video hangs still: its layer is not re-composited every frame
      if (S.dirty && viewRef.current) { S.dirty = false; const r = rect || (rect = viewRef.current.getBoundingClientRect()), { scale, cropX } = lay.current; S.px = (S.cx - r.left) / scale + cropX; S.py = (S.cy - r.top) / scale; } // cached rect: no forced layout every frame // pointer -> stage coordinates once per frame, not once per mouse event
      while (acc >= h) { t += h; acc -= h; B.forEach((b, i) => { if (!(S.tr && (i === 0 || i === S.tr.i))) step(b, h, t, reduce || (i === 0 && calm) ? 0 : 420); }); }

      if (S.tr) {
        const tr = S.tr, p = clamp((now - tr.t0) / tr.dur, 0, 1), e = ease(p);
        tr.n = (tr.n || 0) + 1;
        place(tr.a, e, p, tr.i, true); place(tr.m, e, p, 0, false);
        if (p > 0.4 && !tr.zm) { tr.zm = 1; cardEls.current[0].style.zIndex = 20 - CARDS[tr.i].d * 3; } // main card sinks behind the others as it shrinks into the background
        if (p >= 1) finish(tr);
      }

      // soft corner dents on the main card: each corner is its own spring
      const b0 = B[0], o = S.off, cs = Math.cos(b0.th), sn = Math.sin(b0.th);
      const dx = S.px - b0.cx, dy = S.py - b0.cy, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs;
      const pad = S.hover ? 28 : 0;
      S.hover = S.in && Math.abs(lx) < b0.w / 2 + pad && Math.abs(ly) < b0.h / 2 + pad;
      const on = S.hover && !S.drag && !S.tr && Math.abs(Math.sin(b0.ph)) < 0.35 && !isUltra();
      const prox = INWARD.map(([sx, sy]) => {
        if (!on) return 0;
        const k = clamp(1 - Math.hypot(lx + (sx * b0.w) / 2, ly + (sy * b0.h) / 2) / 200, 0, 1); // closeness to this corner
        return k * k * (3 - 2 * k);
      });
      let moving = false;
      INWARD.forEach(([sx, sy], k) => {
        const nb = prox[(k + 1) % 4] + prox[(k + 3) % 4], f = prox[k] + 0.22 * nb;
        const tx = sx * f * b0.h * 0.075, ty = sy * f * b0.h * 0.075, c = o[k];
        c[2] += (260 * (tx - c[0]) - 15 * c[2]) * dt; c[3] += (260 * (ty - c[1]) - 15 * c[3]) * dt;
        c[0] += c[2] * dt; c[1] += c[3] * dt;
        if (Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]) > 0.05) moving = true;
      });
      const quad = [[o[0][0], o[0][1]], [b0.w + o[1][0], o[1][1]], [b0.w + o[2][0], b0.h + o[2][1]], [o[3][0], b0.h + o[3][1]]];
      frontRef.current.style.transform = moving ? quadMatrix(quad, b0.w, b0.h) : '';
      // the string is tied to the (dented) top edge, so it stays attached while the card is pressed
      const [tx0, ty0] = moving ? quadPoint(quad, b0.w, b0.h, b0.w / 2, 0) : [b0.w / 2, 0];
      b0.adx = tx0 - b0.w / 2; b0.ady = ty0;
      draw();
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    // a video that is scrolled out of view is paused: no decoding or compositing for something nobody sees
    const pauseVideo = () => { const f = cardEls.current[0].querySelector('iframe'); if (f && f.contentWindow) f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*'); };
    const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; rect = null; if (visible) run(); else pauseVideo(); });
    io.observe(hostRef.current);
    const move = (e) => { if (e.pointerType !== 'touch') { S.cx = e.clientX; S.cy = e.clientY; S.dirty = true; S.in = true; } };
    const leave = () => { S.in = false; };
    const stale = () => { rect = null; };
    window.addEventListener('scroll', stale, { passive: true }); window.addEventListener('resize', stale);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    run();
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('scroll', stale); window.removeEventListener('resize', stale); window.removeEventListener('pointermove', move); document.documentElement.removeEventListener('mouseleave', leave); };
  }, []);

  // ---------- interaction ----------
  const travel = (i) => {
    const S = sim.current;
    if (S.tr || S.drag || live.current.N < 2 || i < 1 || !sideOk(i)) return;
    const A = bodies.current[i], M = bodies.current[0];
    A.grab = M.grab = null;
    const rec = (b, from, to, up) => {
      const ci = CARDS[from], ct = CARDS[to];
      return { b, ci, i: from, L0: b.L, hh0: b.hh, from: look(ci), to: look(ct), ax0: b.ax, cx0: b.cx, cy0: b.cy, th0: b.th, ph0: b.ph,
        phT: Math.round(b.ph / Math.PI) * Math.PI, axT: ct.x, cxT: ct.x, cyT: ct.top + ct.h / 2, kx1: ct.w / ci.w, ky1: ct.h / ci.h, dir: Math.sign(ct.x - ci.x) || 1,
        rc0: up ? ROPE_SIDE : ROPE_MAIN, rc1: up ? ROPE_MAIN : ROPE_SIDE, ro0: up ? 0.75 : 0.95, ro1: up ? 0.95 : 0.75, rw0: up ? 1.3 : 3.2, rw1: up ? 3.2 : 1.3 };
    };
    S.tr = { t0: performance.now(), dur: 1200, i, a: rec(A, i, 0, true), m: rec(M, 0, i, false) };
    cardEls.current[i].style.zIndex = 40; // flies in front of everything
    clearTimeout(busyT.current); setLoaded(''); setBusy(true);
  };
  // previous / next / dot: fly the card that already shows that video to the front, or flip the main card to it
  // phones: single-card carousel. Side cards are hidden by CSS, so the main card slides out to the left, the video is swapped, and the next one slides in from the right (previous goes the other way)
  const slideTo = (vi) => {
    const { N: n, slots: sl } = live.current;
    const dir = mod(vi - mod(sl[0], n), n) <= n / 2 ? 1 : -1;
    const st = viewRef.current && viewRef.current.querySelector('.hc-stage');
    const swap = () => setSlots((s) => { const x = s.slice(); x[0] = vi; return x; });
    clearTimeout(busyT.current); setLoaded(''); setBusy(true);
    busyT.current = setTimeout(() => setBusy(false), 800);
    if (!st || !st.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return; }
    const base = st.style.transform, X = lay.current.cropW * lay.current.scale;
    const out = st.animate([{ transform: base }, { transform: `translateX(${-dir * X}px) ${base}` }], { duration: 240, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
    out.onfinish = () => {
      swap();
      st.animate([{ transform: `translateX(${dir * X}px) ${base}` }, { transform: base }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      out.cancel();
    };
  };
  const sideOk = (i) => { const { N: n, slots: sl } = live.current; return n > 1 && i > 0 && mod(sl[i], n) !== mod(sl[0], n); };
  const goTo = (vi) => {
    const S = sim.current, { N: n, slots: sl } = live.current;
    if (S.tr || S.drag || n < 2 || vi === mod(sl[0], n)) return;
    if (window.matchMedia('(max-width: 720px)').matches) return slideTo(vi);
    const k = sl.findIndex((s, q) => q > 0 && mod(s, n) === vi && sideOk(q));
    if (k > 0) return travel(k);
    // the video is not hanging on screen: hand it to the farthest hanging card, then that card flies to the front like any other (the main card never just flips)
    const far = mod(vi - mod(sl[0], n), n) <= n / 2 ? [6, 4, 2] : [5, 3, 1], slot = far.find((q) => sideOk(q)) ?? far[0];
    flushSync(() => setSlots((s) => { const x = s.slice(); x[slot] = vi; return x; }));
    travel(slot);
  };
  const down = (e, i) => {
    e.preventDefault();
    if (sim.current.tr) return;
    const b = bodies.current[i], p = toStage(e), dx = p.x - b.cx, dy = p.y - b.cy, cs = Math.cos(b.th), sn = Math.sin(b.th);
    b.grab = { lx: dx * cs + dy * sn, ly: -dx * sn + dy * cs, tx: p.x, ty: p.y };
    sim.current.drag = { i, x0: p.x, y0: p.y, t0: performance.now(), s: [[performance.now(), p.x]], moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e) => {
    const d = sim.current.drag; if (!d) return;
    const b = bodies.current[d.i], p = toStage(e);
    b.grab.tx = clamp(p.x, b.ax - 500, b.ax + 500); b.grab.ty = clamp(p.y, 0, b.L + b.h + 380);
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > 8) d.moved = true;
    const now = performance.now(); d.s.push([now, p.x]); while (d.s.length > 2 && now - d.s[0][0] > 110) d.s.shift();
  };
  const up = (e, i) => {
    const d = sim.current.drag; if (!d) return;
    const b = bodies.current[i]; b.grab = null; sim.current.drag = null;
    const a = d.s[0], z = d.s[d.s.length - 1], vx = ((z[1] - a[1]) / Math.max(16, z[0] - a[0])) * 1000;
    if (i === 0 && d.moved && Math.abs(vx) > 450) b.wph += clamp(vx * 0.02, -16, 16); // a sideways flick spins the card
    if (i > 0 && !d.moved && performance.now() - d.t0 < 450) travel(i);
  };

  const { scale, cropX, cropW } = layout;
  const at = mod(slots[0], Math.max(1, N));
  const vid = (j) => videos[mod(slots[j], Math.max(1, N))];
  const cur = vid(0);
  const dotStart = Math.min(Math.max(at - Math.floor(MAXDOTS / 2), 0), Math.max(N - MAXDOTS, 0)); // the dots slide along, never more than MAXDOTS are drawn
  const sideVideo = (i) => {
    if (N < 2) return null;
    const v = vid(i);
    return v && v.id !== cur?.id ? v : null;
  };
  // the player's load event fires before it has painted (it shows black first): reveal it a moment later, and only if it is still on screen
  const revealPlayer = (id) => { setTimeout(() => { if (cardEls.current[0] && cardEls.current[0].querySelector('.cp')) setLoaded(id); }, 600); };

  // one flat card: video plane, golden frame, light/shade layer (the turn is a horizontal squash)
  const box = (i, content, bodyRef) => (
    <div className="hc-body" ref={bodyRef}>
      <div className="hc-vid" ref={(el) => (vidEls.current[i] = el)}>{content}</div>
      <i className="hc-frame" />
      <i className="hc-shade"><b className="hc-dk" /></i>
    </div>
  );

  return (
    <section className="lf-section has-sbg" id="work" aria-label="Long form videos" ref={sectionRef}>
      <SectionBackground variant="wavedots" />
      <div className="hc-host" ref={hostRef}>
        <div className="hc-view" ref={viewRef} style={{ width: cropW * scale, height: SH * scale }}>
          <p className="lf-eyebrow" aria-hidden="true" style={{ '--n': Math.max(9, (content.home.longFormLabel || '').length) }}>{content.home.longFormLabel}</p>
          <div className="hc-stage" style={{ width: SW, height: SH, transform: `translateX(${-cropX * scale}px) scale(${scale})` }}>
            <svg className="hc-ropes" width={SW} height={SH} aria-hidden="true">
              {CARDS.map((c, i) => <path key={c.k} ref={(el) => (ropeEls.current[i] = el)} className={i === 0 ? 'hc-rope hc-rope-main' : 'hc-rope'} />)}
            </svg>

            {CARDS.map((c, i) => {
              const style = { width: c.w, height: c.h, zIndex: 20 - c.d * 3, '--d': c.d };
              if (i === 0) {
                return (
                  <div key={c.k} ref={(el) => (cardEls.current[i] = el)} className="hc-card hc-main" style={style}>
                    {box(0, cur ? (
                      <>
                        <img className="hc-thumb" key={cur.id} src={thumb(cur.id)} alt="" draggable="false" decoding="sync" onError={fixThumb} />
                        {!busy && ifReady && <ClipPlayer key={`${cur.id}|${cur.start}|${cur.end}`} id={cur.id} clip start={cur.start} end={cur.end} title={cur.title || 'Long form video'} loaded={loaded === cur.id} ui={scale} onReady={() => revealPlayer(cur.id)} />}
                      </>
                    ) : <div className="hc-empty">No videos yet</div>, frontRef)}
                    {['t', 'b', 'l', 'r'].map((s) => (
                      <div key={s} className={`hc-strip hc-strip-${s}`}
                        onPointerDown={(e) => down(e, 0)} onPointerMove={moveDrag} onPointerUp={(e) => up(e, 0)} onPointerCancel={(e) => up(e, 0)}/>
                    ))}
                    <i className="hc-knot" ref={(el) => (knotEls.current[0] = el)} />
                  </div>
                );
              }
              const v = sideVideo(i);
              return (
                <div key={c.k} ref={(el) => (cardEls.current[i] = el)} className={`hc-card hc-side hc-d${c.d}`} style={style}
                  role="button" tabIndex={v ? 0 : -1} aria-label={v ? `Show ${v.title || 'video'}` : undefined}
                  onKeyDown={(e) => { if (v && e.key === 'Enter') travel(i); }}
                  onPointerEnter={() => { bodies.current[i].pause = true; }} onPointerLeave={() => { bodies.current[i].pause = false; }}
                  onPointerDown={(e) => down(e, i)} onPointerMove={moveDrag} onPointerUp={(e) => up(e, i)} onPointerCancel={(e) => up(e, i)}>
                  {box(i, v && <img className="hc-thumb" src={thumb(v.id)} alt="" draggable="false" decoding="sync" onError={fixThumb} />)}
                  <i className="hc-knot" ref={(el) => (knotEls.current[i] = el)} />
                </div>
              );
            })}
          </div>
          {N > 1 && (
            <div className="lf-nav" style={{ left: (CARDS[0].x - cropX) * scale, top: (CARDS[0].top + CARDS[0].h + 46) * scale }}>
              <button type="button" className="lf-arrow" aria-label="Previous video" disabled={busy} onClick={() => goTo(mod(at - 1, N))}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <div className="sh-dots" style={{ width: Math.min(N, MAXDOTS) * 22 }}>
                <div className="sh-dots-track" style={{ transform: `translateX(${-dotStart * 22}px)` }}>
                  {videos.map((v, k) => {
                    const rel = k - dotStart, out = rel < 0 || rel > MAXDOTS - 1;
                    const edge = !out && ((rel === 0 && dotStart > 0) || (rel === MAXDOTS - 1 && dotStart + MAXDOTS - 1 < N - 1));
                    return <button type="button" key={v.id + k} tabIndex={out ? -1 : 0} className={`sh-dot${k === at ? ' is-on' : ''}${edge ? ' is-edge' : ''}${out ? ' is-out' : ''}`} aria-label={`Go to video ${k + 1}`} aria-current={k === at} disabled={busy} onClick={() => goTo(k)} />;
                  })}
                </div>
              </div>
              <button type="button" className="lf-arrow" aria-label="Next video" disabled={busy} onClick={() => goTo(mod(at + 1, N))}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}