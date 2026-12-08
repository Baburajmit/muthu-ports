import { useEffect, useMemo, useRef, useState } from 'react';
import { useContent } from '../../lib/content.js';
import './Skills.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';

// Real logo files: put them in src/assets/images/skills with the tool's name in the file name (premiere.png, photoshop.svg, chatgpt.png ...).
// A tool without a file gets a drawn badge in its brand colours.
const FILES = import.meta.glob('../../assets/images/skills/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?url', import: 'default' });
const file = (re) => { const k = Object.keys(FILES).find((p) => re.test(p.split('/').pop())); return k ? FILES[k] : null; };

const star = (g, c, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * 0.2 : r; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.closePath(); };
const BUILTIN = [
  { name: 'Premiere Pro', re: /premiere/i, bg: '#00005b', fg: '#ea77ff', txt: 'Pr' },
  { name: 'After Effects', re: /after.?effects/i, bg: '#00005b', fg: '#9999ff', txt: 'Ae' },
  { name: 'Photoshop', re: /photoshop/i, bg: '#001e36', fg: '#31a8ff', txt: 'Ps' },
  { name: 'DaVinci Resolve', re: /davinci|resolve/i, bg: '#15151b', art: (g, T) => { [['#ef4444', 0, -1], ['#22c55e', -0.87, 0.5], ['#3b82f6', 0.87, 0.5]].forEach(([c, x, y]) => { g.strokeStyle = c; g.lineWidth = T * 0.07; g.beginPath(); g.arc(T / 2 + x * T * 0.13, T / 2 + y * T * 0.13, T * 0.2, 0, 7); g.stroke(); }); } },
  { name: 'Nuke', re: /nuke/i, bg: '#17171a', fg: '#ffcc1f', txt: 'N' },
  { name: 'ChatGPT', re: /chatgpt|openai/i, bg: '#10a37f', art: (g, T) => { g.strokeStyle = '#fff'; g.lineWidth = T * 0.055; g.lineCap = 'round'; for (let i = 0; i < 6; i++) { g.save(); g.translate(T / 2, T / 2); g.rotate((i * Math.PI) / 3); g.beginPath(); g.roundRect(-T * 0.09, -T * 0.34, T * 0.18, T * 0.3, T * 0.09); g.stroke(); g.restore(); } } },
  { name: 'Gemini', re: /gemini/i, bg: '#0f1220', art: (g, T) => { const q = g.createLinearGradient(0, 0, T, T); q.addColorStop(0, '#4285f4'); q.addColorStop(0.55, '#9b72cb'); q.addColorStop(1, '#d96570'); g.fillStyle = q; star(g, T / 2, T * 0.36); g.fill(); } },
  { name: 'Google Flow', re: /(^|[^a-z])flow/i, bg: '#0e1116', art: (g, T) => { ['#4285f4', '#34a853', '#fbbc04', '#ea4335'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = T * 0.06; g.lineCap = 'round'; g.beginPath(); for (let x = 0; x <= 1.001; x += 0.05) g.lineTo(T * (0.22 + 0.56 * x), T * (0.36 + i * 0.09) + Math.sin(x * 6.3 + i) * T * 0.05); g.stroke(); }); } },
  { name: 'Higgsfield AI', re: /higgs/i, bg: '#0b0b0b', fg: '#d1fe17', txt: 'H' },
];
const RW = 1000, RH = 1000; // the layout is stored in a 1000 x 1000 space and stretched to the canvas (traced from the reference)
const MAIN = [[0, 448], [69, 509], [143, 567], [180, 595], [229, 627], [279, 650], [340, 668], [402, 682], [482, 690], [538, 686], [587, 677], [649, 655], [710, 625], [784, 585], [864, 549], [932, 495], [1000, 446]];
const LINES = [[[143, 571], [125, 668], [100, 777], [75, 886], [54, 998]], [[180, 595], [175, 668], [169, 777], [164, 886], [162, 998]], [[861, 558], [877, 614], [895, 810], [904, 998]], [[881, 552], [895, 668], [908, 832], [916, 998]], [[941, 508], [957, 668], [975, 832], [985, 998]], [[952, 495], [968, 668], [986, 832], [995, 998]]];
const SHAPES = [[[883, 766], [995, 742], [997, 797], [888, 810]]]; // buckle
const HOLES = [[918, 579, 9], [932, 703, 9], [941, 885, 9]];
// Catmull-Rom resample of a point list into n+1 evenly parametrised points
const cr = (pts, n) => { const m = pts.length - 1, out = [];
  for (let k = 0; k <= n; k++) { const f = (k / n) * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, t2 = t * t, t3 = t2 * t, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(m, i + 2)];
    out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (-a[q] + c[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (-a[q] + 3 * b[q] - 3 * c[q] + d[q]) * t3))); }
  return out; };
const T = 192; // logo tile size
// the logo tile of one tool: brand background + logo (real file, text badge or drawn art)
const faceTex = (tool, img) => {
  const c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d');
  g.fillStyle = tool.bg; g.fillRect(0, 0, T, T);
  if (img) { const s = Math.min((T * 0.66) / img.width, (T * 0.66) / img.height); g.drawImage(img, (T - img.width * s) / 2, (T - img.height * s) / 2, img.width * s, img.height * s); }
  else if (tool.txt) { g.fillStyle = tool.fg; g.font = `800 ${T * 0.5}px Anton, Manrope, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tool.txt, T / 2, T * 0.55); }
  else if (tool.art) tool.art(g, T);
  else { g.fillStyle = tool.fg || '#fff'; g.font = `800 ${T * 0.5}px Anton, Manrope, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((tool.name || '?')[0].toUpperCase(), T / 2, T * 0.55); }
  return c;
};

// flat lighting overlay shared by every ball: a soft top-left highlight and a darker rim, painted once
const makeShade = (pr) => {
  const D = pr * 2 + 2, c = document.createElement('canvas'); c.width = c.height = D;
  const g = c.getContext('2d'), m = D / 2, gr = g.createRadialGradient(m - pr * 0.35, m - pr * 0.4, pr * 0.05, m, m, pr);
  gr.addColorStop(0, 'rgba(255,255,255,.26)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,.16)'); gr.addColorStop(1, 'rgba(0,0,0,.5)');
  g.fillStyle = gr; g.beginPath(); g.arc(m, m, pr, 0, 7); g.fill();
  return { D, pr, cv: c };
};
// a ball's disc: its logo tile clipped to a circle (rotated at draw time)
const makeDisc = (tex, D, pr) => {
  const c = document.createElement('canvas'); c.width = c.height = D; const g = c.getContext('2d');
  g.beginPath(); g.arc(D / 2, D / 2, pr, 0, 7); g.clip(); g.drawImage(tex, 0, 0, D, D);
  return c;
};

export default function Skills() {
  const secRef = useRef(null), cvRef = useRef(null);
  const MQ = '(max-width: 720px)';
  const sk = useContent().skills;
  // the admin's tool list; a tool may keep its drawn badge (builtin) or use an uploaded logo (src)
  const TOOLS = useMemo(() => sk.items.filter((it) => it.active !== false && it.name).map((it) => {
    const b = BUILTIN.find((t) => t.name === it.builtin) || {};
    return { ...b, name: it.name, hover: it.hover, desc: it.desc, src: (it.image && it.image.url) || null, bg: it.bg || b.bg || '#15151b' };
  }), [sk.items]);
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MQ).matches);
  const [icons, setIcons] = useState({});

  useEffect(() => { // phones get a plain logo grid instead of the canvas
    const mq = window.matchMedia(MQ), on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => { // logo tiles for the grid: the same drawings the balls use, exported as images
    if (!mobile) return undefined;
    let dead = false;
    (async () => {
      try { await document.fonts.ready; } catch { /* ignore */ }
      const out = {};
      for (const t of TOOLS) {
        const f = t.src || (t.re ? file(t.re) : null);
        const img = f ? await new Promise((r) => { const i = new Image(); if (/^https?:/.test(f)) i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = f; }) : null;
        out[t.name] = faceTex(t, img).toDataURL('image/png');
      }
      if (!dead) setIcons(out);
    })();
    return () => { dead = true; };
  }, [mobile]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return undefined;
    const ctx = cv.getContext('2d');
    const G = 2000, NP = 90;
    let W = 0, H = 0, dpr = 1, R = 34, sp = null, detail = null, raf = 0, last = 0, t0 = 0, visible = false, started = false, tex = [], dead = false;
    const rope = { rx: new Float32Array(NP + 1), ry: new Float32Array(NP + 1), px: new Float32Array(NP + 1), py: new Float32Array(NP + 1), dp: new Float32Array(NP + 1), pr: new Float32Array(NP + 1), tg: new Float32Array(NP + 1) };
    const balls = TOOLS.map((tool, i) => ({ tool, i, x: 0, y: -999, vx: 0, vy: 0, w: 0, ang: 0, sq: 0, sqv: 0, sqn: 0, live: false, at: 250 + i * 260 }));
    const ptr = { x: -999, y: -999, vx: 0, vy: 0, t: 0, grab: null, over: null };
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

    // ---- the curved structure: a firm body that never moves, except for a very slight local dent under a ball ----
    const DENT = 3.4, KR = 6, HW = 2.5;
    const buildRope = () => { cr(MAIN, NP).forEach(([x, y], i) => { rope.rx[i] = rope.px[i] = (x * W) / RW; rope.ry[i] = rope.py[i] = (y * H) / RH; rope.dp[i] = 0; }); };
    const ropeStep = (h) => {
      const tg = rope.tg; tg.fill(0);
      for (let i = 0; i <= NP; i++) { const p = rope.pr[i]; if (p <= 0) continue; for (let j = Math.max(1, i - KR); j <= Math.min(NP - 1, i + KR); j++) { const c = Math.cos(((j - i) / (KR + 1)) * Math.PI / 2); tg[j] = Math.max(tg[j], Math.min(4, DENT * p) * c * c); } }
      rope.pr.fill(0); const k = 1 - Math.exp(-14 * h);
      for (let i = 0; i <= NP; i++) { rope.dp[i] += (tg[i] - rope.dp[i]) * k; rope.py[i] = rope.ry[i] + rope.dp[i]; }
    };

    // ---- rigid-circle physics with rolling friction ----
    let Ib = 0.4 * R * R; // moment of inertia of a solid ball (unit mass)
    // friction at the contact point: this is what turns sliding into rolling (rolls freely when v.t = w * R)
    const rollFriction = (b, n, jn, mu) => {
      const tx = -n.y, ty = n.x, vt = b.vx * tx + b.vy * ty - b.w * R, jt = clamp(-vt / (1 + (R * R) / Ib), -mu * jn, mu * jn);
      b.vx += jt * tx; b.vy += jt * ty; b.w -= (jt * R) / Ib;
    };
    const buildDetail = () => {
      detail = document.createElement('canvas'); detail.width = cv.width; detail.height = cv.height; const g = detail.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.strokeStyle = '#fff'; g.lineWidth = 3.2; g.lineCap = g.lineJoin = 'round';
      const P = ([x, y]) => [(x * W) / RW, (y * H) / RH];
      LINES.forEach((pts) => { const q = pts.map(P); g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); g.lineTo(q[q.length - 1][0], q[q.length - 1][1]); g.stroke(); });
      SHAPES.forEach((pts) => { const q = pts.map(P); g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); });
      HOLES.forEach(([x, y, r]) => { const [cx, cy] = P([x, y]); g.beginPath(); g.ellipse(cx, cy, (r * W) / RW, (r * W) / RW, 0, 0, 7); g.stroke(); });
    };
    const hit = (b, n, vn, tumble) => { const s = Math.abs(vn); if (s > 160) { b.sq = Math.max(b.sq, Math.min(0.04, s / 16000)); b.sqn = Math.atan2(n.y, n.x); } };
    const ropeContact = (b) => {
      const lim = R + HW;
      for (let i = 0; i < NP; i++) {
        const ax = rope.px[i], ay = rope.py[i], bx = rope.px[i + 1], by = rope.py[i + 1];
        if (Math.max(ax, bx) < b.x - lim || Math.min(ax, bx) > b.x + lim) continue;
        const ex = bx - ax, ey = by - ay, tt = clamp(((b.x - ax) * ex + (b.y - ay) * ey) / (ex * ex + ey * ey), 0, 1), qx = ax + ex * tt, qy = ay + ey * tt;
        let dx = b.x - qx, dy = b.y - qy, d = Math.hypot(dx, dy);
        if (tt > 0 && tt < 1) { // beside the segment: the ball belongs on its upper side, even if it was dragged across the line
          const L = Math.hypot(ex, ey) || 1, nx0 = ey / L, ny0 = -ex / L, sd = dx * nx0 + dy * ny0;
          if (sd >= lim) continue; d = Math.max(sd, 1e-3); dx = nx0 * d; dy = ny0 * d; if (sd < 0) { b.x = qx + nx0 * 0.01; b.y = qy + ny0 * 0.01; d = 0.01; dx = nx0 * d; dy = ny0 * d; }
        } else if (d >= lim || d < 1e-4) continue;
        const n = { x: dx / d, y: dy / d }; b.x += n.x * (lim - d); b.y += n.y * (lim - d);
        b.ct = 1; b.cn = -n.y; rope.pr[i] = Math.max(rope.pr[i], 1); rope.pr[i + 1] = Math.max(rope.pr[i + 1], 1); // touching: this spot sinks a little
        const vn = b.vx * n.x + b.vy * n.y; if (vn >= 0) continue;
        const e = Math.abs(vn) < 90 ? 0 : 0.5, jn = -(1 + e) * vn; b.vx += jn * n.x; b.vy += jn * n.y;
        rollFriction(b, n, jn, 0.6); hit(b, n, vn, 0.6);
        const bump = 1 + Math.min(1, jn / 900); rope.pr[i] = Math.max(rope.pr[i], bump); rope.pr[i + 1] = Math.max(rope.pr[i + 1], bump); // a harder landing presses a little deeper
      }
    };
    const curveY = (x) => { for (let i = 0; i < NP; i++) { const x0 = rope.px[i], x1 = rope.px[i + 1]; if (x <= x1 || i === NP - 1) { const t = x1 > x0 ? clamp((x - x0) / (x1 - x0), 0, 1) : 0; return rope.py[i] + (rope.py[i + 1] - rope.py[i]) * t; } } return H; };
    const pair = (a, b) => {
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), lim = 2 * R; if (d >= lim || d < 1e-4) return;
      const n = { x: dx / d, y: dy / d }, push = (lim - d) / 2; a.x += n.x * push; a.y += n.y * push; b.x -= n.x * push; b.y -= n.y * push;
      const vn = (a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y; if (vn >= 0) return;
      const jn = (-(1 + 0.55) * vn) / 2; a.vx += jn * n.x; a.vy += jn * n.y; b.vx -= jn * n.x; b.vy -= jn * n.y;
      // friction between the two surfaces (they can spin each other)
      const tx = -n.y, ty = n.x, rel = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty - (a.w + b.w) * R, jt = clamp(-rel / (2 + (2 * R * R) / Ib), -0.4 * jn, 0.4 * jn);
      a.vx += jt * tx; a.vy += jt * ty; b.vx -= jt * tx; b.vy -= jt * ty; a.w -= (jt * R) / Ib; b.w -= (jt * R) / Ib;
      hit(a, n, vn, 0.9); hit(b, { x: -n.x, y: -n.y }, vn, 0.9);
    };
    const step = (h, now) => {
      ropeStep(h);
      for (const b of balls) {
        if (!b.live) { if (started && now - t0 >= b.at) { b.live = true; const left = b.i % 2 === 0; b.x = left ? W * (0.04 + 0.1 * Math.random()) : W * (0.86 + 0.1 * Math.random()); b.y = -R * 1.2; b.vx = (left ? 1 : -1) * (150 + 200 * Math.random()); b.vy = 150; b.w = (Math.random() - 0.5) * 2; } continue; }
        if (ptr.grab === b) { b.vx = clamp((clamp(ptr.x - b.gx, R, W - R) - b.x) * 22, -2400, 2400); b.vy = clamp((clamp(ptr.y - b.gy, R, H - R) - b.y) * 22, -2400, 2400); b.w *= 1 - 3 * h; }
        else { b.vy += G * h; b.w -= b.w * (b.ct ? 0.7 : 0.15) * h; }
        b.vx -= b.vx * 0.05 * h;
        // only a ball lying on a nearly flat stretch, practically motionless, is put to rest; anything on a slope or in the air keeps moving under gravity
        if (b.ct && b.cn > 0.93 && ptr.grab !== b) { b.vx -= b.vx * 0.5 * h; if (Math.hypot(b.vx, b.vy) < 7 && Math.abs(b.w) * R < 7) { b.vx = b.vy = b.w = 0; } }
        b.w = clamp(b.w, -12, 12);
        b.ct = 0;
        b.x += b.vx * h; b.y += b.vy * h;
      }
      const live = balls.filter((b) => b.live);
      for (let it = 0; it < 3; it++) {
        for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) pair(live[i], live[j]);
        for (const b of live) ropeContact(b);
      }
      for (const b of live) {
        { const cy = curveY(b.x); if (b.y > cy) { b.y = cy - R - HW; if (b.vy > 0) b.vy = 0; } } // never below the curve (corners included)
        if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.5; } if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) * 0.5; }
        if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy) * 0.4; }
        if (b.y >= R) b.in = true; if (b.in && b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.5; } // ceiling closes once the ball has dropped in
        if (!isFinite(b.x + b.y)) { b.x = W / 2; b.y = R; b.vx = b.vy = 0; }
        b.sqv += (-170 * b.sq - 11 * b.sqv) * h; b.sq = Math.max(0, b.sq + b.sqv * h);
      }
    };

    // ---- drawing ----
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const path = () => { ctx.beginPath(); ctx.moveTo(rope.px[0], rope.py[0]); for (let i = 1; i < NP; i++) ctx.quadraticCurveTo(rope.px[i], rope.py[i], (rope.px[i] + rope.px[i + 1]) / 2, (rope.py[i] + rope.py[i + 1]) / 2); ctx.lineTo(rope.px[NP], rope.py[NP]); };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (detail) ctx.drawImage(detail, 0, 0, W, H);
      path(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.2; ctx.stroke();
      const order = balls.filter((b) => b.live).sort((a, b) => (ptr.grab === a) - (ptr.grab === b));
      for (const b of order) {
        b.ang += b.w * fdt; // rolling = the logo turns in place; the light stays fixed
        const s = (sp.D * R) / sp.pr, sx = 1 - b.sq, sy = 1 + b.sq * 0.6;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.sqn); ctx.scale(sx, sy); ctx.rotate(-b.sqn);
        ctx.save(); ctx.rotate(b.ang); ctx.drawImage(b.cv, -s / 2, -s / 2, s, s); ctx.restore();
        ctx.drawImage(sp.cv, -s / 2, -s / 2, s, s); ctx.restore();
      }
      if (ptr.over && ptr.over.live && !ptr.grab) {
        const b = ptr.over; ctx.font = '700 14px Manrope, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 6; ctx.fillStyle = '#ffd580';
        ctx.fillText(b.tool.hover || b.tool.name, b.x, b.y - R - 12); ctx.shadowBlur = 0;
      }
    };
    let fdt = 1 / 60;
    const frame = (now) => {
      const dt = Math.min(1 / 30, (now - (last || now)) / 1000); last = now; fdt = dt || 1 / 60;
      for (let s = 0; s < 4; s++) step(dt / 4, now);
      draw(); raf = visible ? requestAnimationFrame(frame) : 0;
    };
    const run = () => { if (!raf && sp) { last = 0; raf = requestAnimationFrame(frame); } };

    // ---- size ----
    const fit = () => {
      const r = cv.getBoundingClientRect(), ow = W, oh = H; W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      R = clamp(Math.min(W / 33, H / 12), 18, 58); // smaller balls: they settle lower on the rope, leaving a clear gap under the subtitle Ib = 0.4 * R * R;
      const pr = Math.round(R * Math.min(dpr, 1.5)); sp = makeShade(pr);
      balls.forEach((b) => { b.cv = makeDisc(tex[b.i], sp.D, sp.pr); if (ow) { b.x *= W / ow; b.y *= H / oh; } });
      buildRope(); buildDetail(); draw();
    };

    // ---- pointer: push with the mouse, pick up and throw with mouse or finger ----
    const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const under = (x, y) => balls.filter((b) => b.live).reverse().find((b) => Math.hypot(b.x - x, b.y - y) < R * 1.05) || null;
    const onDown = (e) => { const p = pos(e), b = under(p.x, p.y); ptr.x = p.x; ptr.y = p.y; ptr.t = performance.now(); if (!b) return; ptr.grab = b; b.gx = p.x - b.x; b.gy = p.y - b.y; ptr.vx = ptr.vy = 0; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; };
    const onMove = (e) => {
      const p = pos(e), now = performance.now(), dt = Math.max(8, now - ptr.t) / 1000; ptr.vx = ptr.vx * 0.6 + ((p.x - ptr.x) / dt) * 0.4; ptr.vy = ptr.vy * 0.6 + ((p.y - ptr.y) / dt) * 0.4; ptr.x = p.x; ptr.y = p.y; ptr.t = now;
      if (ptr.grab) return;
      const b = under(p.x, p.y); ptr.over = b; cv.style.cursor = b ? 'grab' : 'default';
    };
    const onUp = () => { const b = ptr.grab; if (!b) return; ptr.grab = null; const fresh = performance.now() - ptr.t < 90; // released while the pointer was still: just drop it
      b.vx = fresh ? clamp(ptr.vx * 0.6, -1800, 1800) : 0; b.vy = fresh ? clamp(ptr.vy * 0.6, -1800, 1800) : 0; cv.style.cursor = 'grab'; };
    const onTouch = (e) => { const t = e.touches[0], r = cv.getBoundingClientRect(); if (under(t.clientX - r.left, t.clientY - r.top) || ptr.grab) e.preventDefault(); }; // dragging a ball must not scroll the page
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    const onLeave = () => { if (!ptr.grab) ptr.over = null; }; cv.addEventListener('pointerleave', onLeave);
    cv.addEventListener('touchstart', onTouch, { passive: false }); cv.addEventListener('touchmove', onTouch, { passive: false });

    // ---- load logos, then drop the balls in when the section scrolls into view ----
    const imgs = TOOLS.map((t) => new Promise((ok) => { const u = t.src || (t.re ? file(t.re) : null); if (!u) return ok(null); const im = new Image(); if (/^https?:/.test(u)) im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; }));
    Promise.all([document.fonts ? document.fonts.ready : null, ...imgs]).then(([, ...loaded]) => {
      if (dead) return; tex = TOOLS.map((t, i) => faceTex(t, loaded[i])); fit(); if (visible) { started = true; t0 = performance.now(); } run();
    });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { if (!started && sp) { started = true; t0 = performance.now(); } run(); } }, { threshold: 0.35 });
    io.observe(secRef.current);
    const ro = new ResizeObserver(() => { if (sp) fit(); }); ro.observe(cv);
    return () => {
      dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerup', onUp); cv.removeEventListener('pointercancel', onUp);
      cv.removeEventListener('pointerleave', onLeave); cv.removeEventListener('touchstart', onTouch); cv.removeEventListener('touchmove', onTouch);
    };
  }, [mobile]);

  return (
    <section className="sk has-sbg" id="skills" aria-label="Skills" ref={secRef}>
      <SectionBackground variant="flow">
        <svg className="flow flow--a" viewBox="0 0 2880 200" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke" d="M0 100Q360 -10 720 100T1440 100T2160 100T2880 100" /></svg>
        <svg className="flow flow--b" viewBox="0 0 2880 200" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke" d="M0 100Q360 210 720 100T1440 100T2160 100T2880 100" /></svg>
      </SectionBackground>
      <h2 className="sk-title">{sk.title}</h2>
      <p className="sk-sub">{sk.subtitle}</p>
      {!mobile && <canvas className="sk-canvas" ref={cvRef} role="img" aria-label="Interactive balls carrying the logos of the tools I use" />}
      {!mobile && <ul className="sk-sr">{TOOLS.map((t) => <li key={t.name}>{t.name}</li>)}</ul>}
      {mobile && (
        <div className="sk-m">
          <h3 className="sk-m-h">{sk.mobileHeading}</h3>
          <ul className="sk-grid">
            {TOOLS.map((t) => (
              <li className="sk-app" key={t.name} title={t.desc || undefined}>
                <span className="sk-ico" style={t.fg ? { borderColor: t.fg } : undefined}>{icons[t.name] ? <img src={icons[t.name]} alt="" draggable="false" /> : null}</span>
                <span className="sk-nm">{t.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}