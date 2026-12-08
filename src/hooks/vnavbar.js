// Vertical (phone) version of the Keyframe navbar. Same behaviour as hooks/navbar.js with the axes swapped:
// a rope that ripples through the keyframes, the active keyframe pushed out, an eased blue playhead, elastic draggable keyframes.
export default function vnavbar() {
  const root = document.getElementById('vnav');
  if (!root) return () => {};
  const rows = [...root.querySelectorAll('.vrow')], box = root.querySelector('.vrope-wrap');
  const curve = box.querySelector('path'), play = box.querySelector('.vplay');
  const nameEl = root.querySelector('.vname'), minis = [...root.querySelectorAll('.vmini i')];
  const names = rows.map((r) => r.textContent);
  const N = 40, UP = 66, DOWN = 36, DURATION = 700, K = 0.16, C = 0.3, D = 0.82;
  let H = 0, W = 0, ok = false, along = [], cross = rows.map((_, i) => (i === 0 ? UP : DOWN));
  let cur = 0, hover = -1, running = false, easing = null, phY = 0, touch = null, pts = [], dead = false;
  const cleanups = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); cleanups.push(() => el.removeEventListener(ev, fn, o)); };

  const mk = rows.map((_, i) => {
    const el = document.createElement('div');
    el.className = 'vmarker' + (i === 0 ? ' active' : '');
    el.innerHTML = '<span class="vnum">' + String(i * 2).padStart(4, '0') + '</span><i class="vdia"></i>';
    box.appendChild(el);
    return { el, ox: 0, oy: 0, vx: 0, vy: 0, drag: false };
  });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const pos = (i) => ({ x: cross[i] + mk[i].ox, y: along[i] + mk[i].oy });

  function target(p) {
    const A = [0], X = [pos(0).x];
    rows.forEach((_, i) => { const q = pos(i); A.push(q.y); X.push(q.x); });
    A.push(H); X.push(X[X.length - 1]);
    const u = p.u, s = u * u * (3 - 2 * u);
    return { y: A[p.k] + (A[p.k + 1] - A[p.k]) * u, x: X[p.k] + (X[p.k + 1] - X[p.k]) * s };
  }
  function measure() {
    H = box.clientHeight; W = box.clientWidth; ok = !!(H && W);
    if (!ok) return;
    along = rows.map((r) => r.offsetTop + r.offsetHeight / 2);
    const rx = [0, ...along, H]; pts = [];
    for (let j = 0; j <= N; j++) {
      const s = (j * H) / N; let k = 0; while (k < rx.length - 2 && s > rx[k + 1]) k++;
      pts.push({ s, k, u: (s - rx[k]) / (rx[k + 1] - rx[k]), x: 0, y: s, vx: 0, vy: 0 });
    }
    pts.forEach((p) => { const t = target(p); p.x = t.x; p.y = t.y; });
    phY = along[hover >= 0 ? hover : cur];
  }
  function wake() { if (ok && !running && !dead) { running = true; requestAnimationFrame(frame); } }

  function frame(now) {
    if (dead || !ok) { running = false; return; }
    let energy = 0;
    if (easing) {
      const t = Math.min((now - easing.start) / DURATION, 1), e = ease(t);
      cross = easing.from.map((x, i) => x + (easing.to[i] - x) * e);
      if (t >= 1) easing = null; else energy += 1;
    }
    mk.forEach((m) => { // dragged keyframes spring back like on elastic
      if (m.drag) { energy += 1; return; }
      m.vx = (m.vx - 0.14 * m.ox) * 0.8; m.vy = (m.vy - 0.14 * m.oy) * 0.8;
      m.ox += m.vx; m.oy += m.vy;
      energy += Math.abs(m.vx) + Math.abs(m.vy) + Math.abs(m.ox) + Math.abs(m.oy);
    });
    for (let j = 1; j < N; j++) { // rope lags behind its target shape and ripples
      const p = pts[j], t = target(p);
      let ax = K * (t.x - p.x) + C * ((pts[j - 1].x + pts[j + 1].x) / 2 - p.x);
      let ay = K * (t.y - p.y) + C * ((pts[j - 1].y + pts[j + 1].y) / 2 - p.y);
      if (touch) {
        const dx = p.x - touch.x, dy = p.y - touch.y, d = Math.hypot(dx, dy);
        if (d < 28 && d > 0.1) { const f = (1 - d / 28) * 0.9; ax += (dx / d) * f; ay += (dy / d) * f * 0.5; }
      }
      p.vx = (p.vx + ax) * D; p.vy = (p.vy + ay) * D; p.x += p.vx; p.y += p.vy;
      energy += Math.abs(p.vx) + Math.abs(p.vy);
    }
    const a = target(pts[0]), b = target(pts[N]);
    pts[0].x = a.x; pts[0].y = a.y; pts[N].x = b.x; pts[N].y = b.y;
    mk.forEach((m, i) => { // keyframes pin the rope
      const q = pos(i), p = pts[Math.round(along[i] / (H / N))];
      p.x = q.x; p.y = q.y; p.vx = p.vy = 0;
      m.el.style.left = q.x + 'px'; m.el.style.top = q.y + 'px';
    });
    const ty = along[hover >= 0 ? hover : cur]; // blue playhead eases to the hovered / selected row
    phY += (ty - phY) * 0.18;
    if (Math.abs(ty - phY) > 0.2) energy += 1;
    play.style.transform = 'translateY(' + (phY - 0.75) + 'px)';
    let d = 'M' + pts[0].x + ' ' + pts[0].y;
    for (let j = 1; j < N; j++) d += 'Q' + pts[j].x + ' ' + pts[j].y + ' ' + (pts[j].x + pts[j + 1].x) / 2 + ' ' + (pts[j].y + pts[j + 1].y) / 2;
    curve.setAttribute('d', d + 'L' + pts[N].x + ' ' + pts[N].y);
    if (energy > 0.02) requestAnimationFrame(frame); else running = false;
  }

  function select(i) {
    cur = i;
    rows.forEach((r, n) => r.classList.toggle('active', n === i));
    mk.forEach((m, n) => m.el.classList.toggle('active', n === i));
    minis.forEach((m, n) => m.classList.toggle('active', n === i));
    if (nameEl) nameEl.innerHTML = '<b>0' + (i + 1) + '</b>' + names[i];
    easing = { start: performance.now(), from: cross.slice(), to: rows.map((_, n) => (n === i ? UP : DOWN)) };
    wake();
  }

  rows.forEach((r, i) => {
    on(r, 'click', () => select(i));
    on(r, 'pointerdown', () => { hover = i; wake(); });
    on(r, 'pointerup', () => { hover = -1; wake(); });
    on(r, 'pointercancel', () => { hover = -1; wake(); });
  });
  on(box, 'pointermove', (e) => { const r = box.getBoundingClientRect(); touch = { x: e.clientX - r.left, y: e.clientY - r.top }; wake(); });
  on(box, 'pointerleave', () => { touch = null; wake(); });

  mk.forEach((m, i) => { // drag a keyframe: the rope follows
    let grab, start, moved;
    on(m.el, 'pointerdown', (e) => {
      e.preventDefault(); m.el.setPointerCapture(e.pointerId);
      const r = box.getBoundingClientRect(), q = pos(i);
      grab = { x: e.clientX - r.left - q.x, y: e.clientY - r.top - q.y };
      start = { x: e.clientX, y: e.clientY }; moved = false; m.drag = true; wake();
    });
    on(m.el, 'pointermove', (e) => {
      if (!m.drag) return;
      const r = box.getBoundingClientRect();
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) moved = true;
      const lo = i === 0 ? 12 : along[i - 1] + 22, hi = i === rows.length - 1 ? H - 12 : along[i + 1] - 22;
      const y = Math.min(hi, Math.max(lo, e.clientY - r.top - grab.y)), x = Math.min(W - 16, Math.max(16, e.clientX - r.left - grab.x));
      const nox = x - cross[i], noy = y - along[i];
      m.vx = nox - m.ox; m.vy = noy - m.oy; m.ox = nox; m.oy = noy; wake();
    });
    const end = () => { if (!m.drag) return; m.drag = false; if (!moved) { select(i); rows[i].click(); } wake(); };
    on(m.el, 'pointerup', end); on(m.el, 'pointercancel', end);
  });

  on(window, 'resize', () => { measure(); wake(); });
  on(window, 'scroll', () => { // highlight the section currently on screen
    let at = 0;
    rows.forEach((l, i) => { const s = document.querySelector(l.hash); if (s && s.getBoundingClientRect().top < window.innerHeight * 0.4) at = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) at = rows.length - 1;
    if (at !== cur) select(at);
  }, { passive: true });

  measure(); select(0);
  easing = null; cross = rows.map((_, i) => (i === 0 ? UP : DOWN));
  if (ok) pts.forEach((p) => { const t = target(p); p.x = t.x; p.y = t.y; });
  wake();
  return () => { dead = true; cleanups.forEach((f) => f()); mk.forEach((m) => m.el.remove()); };
}