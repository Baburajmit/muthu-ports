// Original script from new.html, wrapped so React can run it after mount.
export default function navbar() {
  const nav = document.getElementById('navbar');
  const curve = document.getElementById('curve');
  const playhead = document.getElementById('playhead');
  const links = [...document.querySelectorAll('#items a')];
  const names = links.map(l => l.textContent);
  const labels = links.map((_, i) => String(i * 2).padStart(4, '0'));
  const prevBtn = document.getElementById('prev'), nextBtn = document.getElementById('next');

  let G = 100; const N = 72;               // gutter width, rope segments
  const UP = 22, DOWN = 44, DURATION = 700;
  const K = 0.16, C = 0.3, D = 0.82;   // rope: spring, neighbour coupling, damping

  let W = 0, restX = [], restY = links.map((_, i) => (i === 0 ? UP : DOWN));
  let cur = 0, hover = -1, running = false, easing = null, phX = 0, mouse = null;
  let pts = [];
  let ready = false; // false while the desktop bar is hidden (phone): nothing to measure or draw

  const mk = links.map((_, i) => {
    const el = document.createElement('div');
    el.className = 'marker' + (i === 0 ? ' active' : '');
    el.innerHTML = '<span class="num">' + labels[i] + '</span><i class="dia"></i>';
    nav.appendChild(el);
    return { el, ox: 0, oy: 0, vx: 0, vy: 0, drag: false };
  });

  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const pos = i => ({ x: restX[i] + mk[i].ox, y: restY[i] + mk[i].oy });

  function measure() {
    W = nav.clientWidth;
    G = document.getElementById('items').offsetLeft; // 0 on phones, where the side panel is hidden
    const nb = nav.getBoundingClientRect();
    restX = links.map(l => { const r = l.getBoundingClientRect(); return r.left - nb.left + r.width / 2; });
    ready = W - G > 50 && restX.every(x => Number.isFinite(x));
    if (!ready) return; // hidden on phones: avoids NaN in the rope path
    const rx = [G, ...restX, W];
    pts = [];
    for (let j = 0; j <= N; j++) {
      const s = G + j * (W - G) / N;
      let k = 0; while (k < rx.length - 2 && s > rx[k + 1]) k++;
      pts.push({ s, k, u: (s - rx[k]) / (rx[k + 1] - rx[k]), x: s, y: 0, vx: 0, vy: 0 });
    }
    pts.forEach(p => { const t = target(p); p.x = t.x; p.y = t.y; });
    phX = restX[hover >= 0 ? hover : cur];
  }

  function target(p) {
    const ax = [G], ay = [pos(0).y];
    for (let i = 0; i < links.length; i++) { const q = pos(i); ax.push(q.x); ay.push(q.y); }
    ax.push(W); ay.push(ay[ay.length - 1]);
    const u = p.u, s = u * u * (3 - 2 * u);
    return { x: ax[p.k] + (ax[p.k + 1] - ax[p.k]) * u, y: ay[p.k] + (ay[p.k + 1] - ay[p.k]) * s };
  }

  function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }

  function frame(now) {
    if (!ready) { running = false; return; }
    let energy = 0;

    if (easing) {
      const t = Math.min((now - easing.start) / DURATION, 1), e = ease(t);
      restY = easing.from.map((y, i) => y + (easing.to[i] - y) * e);
      if (t >= 1) easing = null; else energy += 1;
    }

    // dragged keyframes spring back like they're on elastic
    mk.forEach(m => {
      if (m.drag) { energy += 1; return; }
      m.vx = (m.vx - 0.14 * m.ox) * 0.8; m.vy = (m.vy - 0.14 * m.oy) * 0.8;
      m.ox += m.vx; m.oy += m.vy;
      energy += Math.abs(m.vx) + Math.abs(m.vy) + Math.abs(m.ox) + Math.abs(m.oy);
    });

    // rope: lags behind its target shape and ripples
    for (let j = 1; j < N; j++) {
      const p = pts[j], t = target(p);
      let ax = K * (t.x - p.x) + C * ((pts[j - 1].x + pts[j + 1].x) / 2 - p.x);
      let ay = K * (t.y - p.y) + C * ((pts[j - 1].y + pts[j + 1].y) / 2 - p.y);
      if (mouse) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 28 && d > 0.1) { const f = (1 - d / 28) * 0.9; ax += dx / d * f * 0.5; ay += dy / d * f; }
      }
      p.vx = (p.vx + ax) * D; p.vy = (p.vy + ay) * D;
      p.x += p.vx; p.y += p.vy;
      energy += Math.abs(p.vx) + Math.abs(p.vy);
    }
    const a = target(pts[0]), b = target(pts[N]);
    pts[0].x = a.x; pts[0].y = a.y; pts[N].x = b.x; pts[N].y = b.y;

    // keyframes pin the rope
    mk.forEach((m, i) => {
      const q = pos(i), j = Math.round((restX[i] - G) / ((W - G) / N)), p = pts[j];
      if (!p) return;                                   // bar not measured yet (hidden / zero width): nothing to pin, and no crash
      p.x = q.x; p.y = q.y; p.vx = p.vy = 0;
      m.el.style.left = q.x + 'px'; m.el.style.top = q.y + 'px';
    });

    // blue playhead eases toward hovered / selected item
    const tx = restX[hover >= 0 ? hover : cur];
    phX += (tx - phX) * 0.18;
    if (Math.abs(tx - phX) > 0.2) energy += 1;
    playhead.style.transform = 'translateX(' + (phX - 0.75) + 'px)';

    // smooth path through rope points
    let d = 'M' + pts[0].x + ' ' + pts[0].y;
    for (let j = 1; j < N; j++) {
      const mx = (pts[j].x + pts[j + 1].x) / 2, my = (pts[j].y + pts[j + 1].y) / 2;
      d += 'Q' + pts[j].x + ' ' + pts[j].y + ' ' + mx + ' ' + my;
    }
    curve.setAttribute('d', d + 'L' + pts[N].x + ' ' + pts[N].y);

    if (energy > 0.02) requestAnimationFrame(frame); else running = false;
  }

  function select(i) {
    cur = i;
    links.forEach((l, n) => l.classList.toggle('active', n === i));
    mk.forEach((m, n) => m.el.classList.toggle('active', n === i));
    nav.querySelectorAll('.mini i').forEach((d, n) => d.classList.toggle('active', n === i));
    document.getElementById('name').innerHTML = '<b>0' + (i + 1) + '</b>' + names[i];
    prevBtn.disabled = i === 0; nextBtn.disabled = i === links.length - 1;
    easing = { start: performance.now(), from: restY.slice(), to: links.map((_, n) => (n === i ? UP : DOWN)) };
    wake();
  }

  // navigation
  links.forEach((l, i) => {
    l.addEventListener('click', () => select(i));
    l.addEventListener('mouseenter', () => { hover = i; wake(); });
  });
  nav.addEventListener('mouseleave', () => {
    hover = -1; mouse = null; wake();
    if (nav.contains(document.activeElement)) document.activeElement.blur(); // let the bar collapse
  });
  nav.addEventListener('click', e => { // collapse after picking a section by click or tap
    if (e.detail && e.target.closest('a')) document.activeElement.blur();
  });
  nav.addEventListener('mousemove', e => {
    const r = nav.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; wake();
  });
  prevBtn.addEventListener('click', () => { if (cur > 0) { select(cur - 1); location.hash = links[cur].hash; } });
  nextBtn.addEventListener('click', () => { if (cur < links.length - 1) { select(cur + 1); location.hash = links[cur].hash; } });
  document.getElementById('mid').addEventListener('click', () => select(cur));

  // drag a keyframe: the rope follows
  mk.forEach((m, i) => {
    let grab, start, moved;
    m.el.addEventListener('pointerdown', e => {
      e.preventDefault(); m.el.setPointerCapture(e.pointerId);
      const r = nav.getBoundingClientRect(), q = pos(i);
      grab = { x: e.clientX - r.left - q.x, y: e.clientY - r.top - q.y };
      start = { x: e.clientX, y: e.clientY }; moved = false;
      m.drag = true; m.el.classList.add('dragging'); wake();
    });
    m.el.addEventListener('pointermove', e => {
      if (!m.drag) return;
      const r = nav.getBoundingClientRect();
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) moved = true;
      const lo = i === 0 ? G + 12 : restX[i - 1] + 30, hi = i === links.length - 1 ? W - 12 : restX[i + 1] - 30;
      const x = Math.min(hi, Math.max(lo, e.clientX - r.left - grab.x));
      const y = Math.min(84, Math.max(12, e.clientY - r.top - grab.y));
      const nox = x - restX[i], noy = y - restY[i];
      m.vx = nox - m.ox; m.vy = noy - m.oy; m.ox = nox; m.oy = noy;
      wake();
    });
    const end = () => { if (!m.drag) return; m.drag = false; m.el.classList.remove('dragging'); if (!moved) select(i); wake(); };
    m.el.addEventListener('pointerup', end);
    m.el.addEventListener('pointercancel', end);
  });

  window.addEventListener('resize', () => { measure(); wake(); });

  // normal bar on Home, floating once the next section is reached
  function setMode() {
    const first = document.getElementById('work');
    // never float at the top of the page, even while the Home images are still loading and the page is short
    const floating = !!first && window.scrollY > 104 && first.getBoundingClientRect().top < window.innerHeight * 0.4;
    if (floating === nav.classList.contains('floating')) return;
    nav.classList.toggle('floating', floating);
    measure(); wake();
  }
  // on Home the bar goes away with the picture: it hides once the page is scrolled a little, and comes back at the top
  const hideAway = () => nav.classList.toggle('away', window.scrollY > 6);
  window.addEventListener('scroll', hideAway, { passive: true }); hideAway();

  // highlight the section currently on screen
  window.addEventListener('scroll', () => {
    setMode();
    let at = 0;
    links.forEach((l, i) => { const s = document.querySelector(l.hash); if (s && s.getBoundingClientRect().top < window.innerHeight * 0.4) at = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) at = links.length - 1;
    if (at !== cur) select(at);
  }, { passive: true });

  measure();
  select(0);
  easing = null; restY = links.map((_, i) => (i === 0 ? UP : DOWN));
  pts.forEach(p => { const t = target(p); p.x = t.x; p.y = t.y; });
  wake();
  setMode(); // page may load already scrolled
  const home = document.getElementById('home');
  if (home) new ResizeObserver(setMode).observe(home); // re-check once the Home images change its height
}