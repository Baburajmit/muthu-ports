import { useEffect, useRef, useState } from 'react';
import { frame as perfFrame, isLite } from '../../utils/quality.js';
import { assetUrl, useContent } from '../../lib/content.js';
import './About.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';
import InteractiveField from '../../components/Common/InteractiveField.jsx';

// Pictures are found in src/assets/images/about by file name: id_card.png, a logo with "a2d" in its name, a logo with "prep" / "paint" / "company" in its name.
const IMGS = import.meta.glob('../../assets/images/about/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?url', import: 'default' });
const find = (re) => { const k = Object.keys(IMGS).find((p) => re.test(p.split('/').pop())); return k ? IMGS[k] : null; };
const ID_CARD_BUNDLED = find(/id_card/i), A2D_LOGO = find(/a2d/i), PREP_LOGO = find(/prep|paint|company/i);
const BUNDLED = { a2d: A2D_LOGO, prep: PREP_LOGO };

// The soft shadow on the wall behind the card is a blurred silhouette of the card. Blurring it live (mask + filter on a layer that
// moves every frame) is costly, so it is blurred once into a bitmap and only that bitmap is moved. Same pixels, no per-frame blur.
const BAKE_W = 320, BAKE_H = Math.round((BAKE_W * 1013) / 638), BAKE_SIGMA = BAKE_W * 0.045, BAKE_PAD = 44; // pad / width = .1375 (see .ab-wall.is-baked::before)
function bakeWall(wall, ID_CARD) {
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return;
  probe.filter = 'blur(1px)';
  if (probe.filter !== 'blur(1px)') return; // canvas filters unsupported: keep the live CSS blur
  const img = new Image(); img.decoding = 'async';
  img.onload = () => {
    try {
      const sil = document.createElement('canvas'); sil.width = BAKE_W; sil.height = BAKE_H;
      const sc = sil.getContext('2d'); sc.drawImage(img, 0, 0, BAKE_W, BAKE_H);
      sc.globalCompositeOperation = 'source-in'; sc.fillStyle = '#000'; sc.fillRect(0, 0, BAKE_W, BAKE_H);
      const out = document.createElement('canvas'); out.width = BAKE_W + 2 * BAKE_PAD; out.height = BAKE_H + 2 * BAKE_PAD;
      const oc = out.getContext('2d'); oc.filter = `blur(${BAKE_SIGMA}px)`; oc.drawImage(sil, BAKE_PAD, BAKE_PAD);
      wall.style.setProperty('--bk', `url("${out.toDataURL('image/png')}")`);
      wall.classList.add('is-baked');
    } catch { /* keep the live CSS blur */ }
  };
  if (/^https?:/.test(ID_CARD)) img.crossOrigin = 'anonymous'; // uploaded card lives on another origin; needs CORS (cors.json) to be baked
  img.src = ID_CARD;
}

export default function About() {
  const c = useContent().about;
  const ID_CARD = assetUrl(c.idCard, ID_CARD_BUNDLED);
  const rigRef = useRef(null), wallRef = useRef(null), cardRef = useRef(null), rightRef = useRef(null);
  const phys = useRef(null), lastTap = useRef(0);
  const [vars] = useState(() => ({ '--m': ID_CARD ? `url(${ID_CARD})` : 'none' }));

  // ---------- hanging-card physics: a lanyard pendulum with twist and tilt, dropped in from above ----------
  useEffect(() => {
    const rig = rigRef.current, wall = wallRef.current, card = cardRef.current;
    if (!ID_CARD) return;
    bakeWall(wall, ID_CARD);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const S = { y: 0, vy: 0, a: 0, w: 0, f: 0, n: 0, p: 0, c: 0, hit: false, gust: 4 };
    let raf = 0, last = 0, t = 0, acc = 0, visible = false, back = false;
    const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

    const draw = () => {
      const cf = Math.cos(S.f);
      rig.style.transform = `translate(0,${S.y}px) rotate(${S.a}rad) scale(${cf.toFixed(4)},${Math.cos(S.p).toFixed(4)})`;
      if (cf < 0 !== back) { back = cf < 0; card.classList.toggle('is-back', back); }
      wall.style.transform = `translateY(${S.y}px) rotateZ(${S.a}rad)`;
      wall.style.opacity = (0.42 * clamp(1 + S.y / 700, 0, 1)).toFixed(3);
      card.style.setProperty('--dk', (Math.pow(Math.abs(Math.sin(S.f)), 1.2) * 0.4).toFixed(3));               // darker as it turns edge-on
      card.style.setProperty('--sx', `${clamp(50 + 160 * (S.f * 1.1 + S.a * 2.5), -30, 130).toFixed(1)}%`);       // highlight slides across the surface
    };
    const physics = (dt) => {
      // vertical: free fall, then the lanyard goes taut (a short springy stretch)
      const prev = S.y;
      S.vy += (2600 - (S.y > 0 ? 5200 * S.y + 70 * S.vy : 0)) * dt; S.y += S.vy * dt;
      if (!S.hit && prev <= 0 && S.y > 0) { S.hit = true; S.w += Math.min(1.1, S.vy / 2300); S.n += 1.7; S.c += 0.5; } // the jolt sets it swinging and twisting
      // pendulum (about the point where the lanyard meets the ceiling), twist about the lanyard, tilt
      const wind = 0.16 * Math.sin(0.83 * t + 1.3) + 0.09 * Math.sin(1.7 * t);
      S.w += (-8.2 * Math.sin(S.a) - 0.32 * S.w + wind) * dt; S.a += S.w * dt;
      S.n += (-6 * S.f - 0.55 * S.n + 0.35 * S.w) * dt;     S.f += S.n * dt;
      S.c += (-9 * S.p - 0.8 * S.c + 0.12 * S.n) * dt;      S.p += S.c * dt;
      if (t > S.gust) { S.gust = t + 5 + Math.random() * 4; S.w += (Math.random() - 0.5) * 0.3; S.n += (Math.random() - 0.5) * 0.45; } // an occasional breath of air
    };
    const tick = (now) => {
      perfFrame(now);
      const lite = isLite(), h = lite ? 1 / 120 : 1 / 240; // light mode: half the physics steps, and real-time speed kept when frames are slow
      const dt = Math.min(lite ? 1 / 15 : 1 / 30, (now - (last || now)) / 1000); last = now; acc += dt;
      while (acc >= h) { t += h; acc -= h; physics(h); }
      draw();
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };

    // a tap / click swings the card (side of the card decides the direction), a quick second tap swings it much harder
    phys.current = { kick: (lv, dx, dy) => { if (!S.hit) return; S.w += Math.sign(dx || 1) * (lv === 2 ? 1.3 : 0.5) * (0.6 + 0.6 * dy); S.n += dx * 0.9 * lv; S.c += 0.3 * lv; run(); } };
    if (reduce) { draw(); return; }
    S.y = -(rig.offsetHeight + 60); S.f = 0.7; S.a = 0.04; draw();      // start above the top of the screen, already turned a little
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) run(); }, { threshold: 0.3 });
    io.observe(rightRef.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), now = performance.now();
    const dbl = now - lastTap.current < 320; lastTap.current = dbl ? 0 : now;
    phys.current?.kick(dbl ? 2 : 1, ((e.clientX - r.left) / r.width - 0.5) * 2, (e.clientY - r.top) / r.height);
  };

  return (
    <section className="ab has-sbg" id="about" aria-label="About">
      <SectionBackground variant="plain"><InteractiveField kind="plus" /></SectionBackground>
      <div className="ab-left">
        <h2 className="ab-h" style={{ '--n': Math.max(6, (c.heading || '').length) }}>{c.heading}</h2>
        <p className="ab-p"><strong>{c.introLead}</strong>{c.introText}</p>
        <div className="ab-top">
          <div>
            <p className="ab-notice">{c.status}</p>
            <p className="ab-where">{c.statusCompany}</p>
          </div>
          <p className="ab-total">{c.totalExp}</p>
        </div>
        <div className="ab-exp">
          {c.roles.map((j) => (
            <div className="ab-job" key={j.uid || j.title}>
              <h3 className="ab-t">{j.title}</h3>
              {j.companies.map((co) => {
                const logo = assetUrl(co.logo, BUNDLED[co.bundled] || null);
                return (
                  <div className="ab-co-block" key={co.uid || co.name}>
                    <div className="ab-row">
                      {logo ? <img className="ab-logo" src={logo} alt="" /> : <span className="ab-logo" aria-hidden="true">{(co.name || '?')[0]}</span>}
                      <div><p className="ab-co">{co.name}</p><p className="ab-ex">{co.exp}</p></div>
                    </div>
                    <p className="ab-d">{co.text}</p>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="ab-right" ref={rightRef} style={vars}>
        <div className="ab-wall" ref={wallRef} aria-hidden="true" />
        <div className="ab-rig" ref={rigRef}>
          <div className="ab-strap" aria-hidden="true" />
          {ID_CARD && (
            <div className="ab-card" ref={cardRef} onPointerDown={tap}>
              <i className="ab-back" />
              <img className="ab-front" src={ID_CARD} alt={c.idCardAlt} draggable="false" />
              <i className="ab-sheen"><b className="ab-dk" /><b className="ab-gl" /></i>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}