import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useContent } from '../../lib/content.js';
import ClipPlayer from '../../components/Common/ClipPlayer.jsx';
import charUrl from '../../assets/videos/character.webp';
import './Shorts.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';
import InteractiveField from '../../components/Common/InteractiveField.jsx';

// Drop your own clip at src/assets/videos/loop.mp4 (or .webm) to play it, looping, inside the receipt.
const LOOP = Object.values(import.meta.glob('../../assets/videos/loop.{mp4,webm}', { eager: true, import: 'default' }))[0] || null;

const TAIL = 26; // px of paper above the perforation (must match --tail in Shorts.css)
const mod = (a, b) => ((a % b) + b) % b;
const thumb = (id) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
const thumbFallback = (e, id) => { const hq = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; if (e.target.src !== hq) e.target.src = hq; };

// ragged tear line along the perforation (fixed seed, so the paper and the stub match)
const EDGE = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const p = [[0, TAIL]]; for (let x = 3; x < 100; x += 3.4) p.push([x, TAIL - 2 + r() * 5]); p.push([100, TAIL]); return p; })();
const fmt = ([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}px`;
const TORN = `polygon(${EDGE.map(fmt).join(',')},100% calc(100% + 9px),0 calc(100% + 9px))`;
const STUB = `polygon(0 0,100% 0,${[...EDGE].reverse().map(fmt).join(',')})`;

// right side rips first and hangs, left holds for a moment, then the sheet lets go and drops
const tearFrames = (H) => [
  { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1, offset: 0, easing: 'cubic-bezier(.3,0,.5,1)' },
  { transform: 'translate3d(0,1px,0) rotate(5deg)', opacity: 1, offset: .16, easing: 'cubic-bezier(.3,0,.4,1)' },
  { transform: 'translate3d(0,3px,0) rotate(11deg)', opacity: 1, offset: .32, easing: 'ease-in-out' },
  { transform: 'translate3d(0,4px,0) rotate(9deg)', opacity: 1, offset: .44, easing: 'cubic-bezier(.5,0,.9,.5)' },
  { transform: `translate3d(-8px,${H * .3}px,0) rotate(19deg)`, opacity: 1, offset: .74, easing: 'cubic-bezier(.4,0,.9,.6)' },
  { transform: `translate3d(-22px,${H * 1.2 + 80}px,0) rotate(-7deg)`, opacity: 0, offset: 1 },
];
// printer feeds the strip out in short pulses, like a receipt machine
const printFrames = (H) => {
  const ys = [-1.02, -.8, -.8, -.52, -.5, -.22, -.2, .012, 0], os = [0, .2, .26, .5, .55, .78, .82, .96, 1];
  return ys.map((y, i) => ({ transform: `translate3d(0,${(y * H).toFixed(1)}px,0)`, offset: os[i], easing: i % 2 ? 'linear' : 'cubic-bezier(.4,0,.2,1)' }));
};

export default function Shorts() {
  const sc = useContent().shorts;
  const shorts = useMemo(() => sc.items.filter((v) => v.active !== false && v.id).map((v) => ({ id: v.id, title: v.title, thumb: v.thumb && v.thumb.url })), [sc.items]);
  const cartoon = sc.cartoon && sc.cartoon.url && /^video\//.test(sc.cartoon.type || '') ? sc.cartoon.url : null; // uploaded cartoon video; otherwise the bundled animation
  const n = shorts.length;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(null);
  const [busy, setBusy] = useState(false);
  const [inked, setInked] = useState(true);
  const feedRef = useRef(null), paperRef = useRef(null);
  const run = useRef({ lock: false, timers: [], anims: [] });
  const pending = useRef(null);
  const live = useRef({ shorts, at: 0 });
  const idx = n ? Math.min(active, n - 1) : 0;
  live.current = { shorts, at: idx };
  const cur = n ? shorts[idx] : null;

  const goTo = useCallback((to) => {
    const { shorts: list, at } = live.current, N = list.length, r = run.current;
    if (!N || r.lock || to === at || to < 0 || to >= N) return;
    const main = paperRef.current, feed = feedRef.current;
    if (!main || !feed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPlaying(null); setActive(to); return; }
    r.lock = true; setBusy(true); setPlaying(null);

    // freeze the current paper as a clone (video swapped for its thumbnail) and tear it off
    const H = main.offsetHeight, old = main.cloneNode(true);
    const f = old.querySelector('.cp, iframe');
    if (f) { const im = new Image(); im.alt = ''; im.src = list[at].thumb || thumb(list[at].id); f.replaceWith(im); }
    const mv = main.querySelector('video'), ov = old.querySelector('video');
    if (mv && ov) { ov.currentTime = mv.currentTime; ov.play().catch(() => {}); }
    old.classList.add('sh-leaving');
    old.querySelector('.sh-paper').style.clipPath = TORN;
    feed.appendChild(old);
    main.style.visibility = 'hidden';
    setInked(false); setActive(to);

    const tear = old.animate(tearFrames(H), { duration: 1500, fill: 'forwards' });
    tear.onfinish = () => old.remove();
    r.anims.push(tear);

    // new blank paper rolls out of the same slot, then the video is "printed" and starts
    r.timers.push(setTimeout(() => {
      const h = main.offsetHeight;
      main.style.visibility = 'visible';
      const p = main.animate(printFrames(h), { duration: 1800, fill: 'both' });
      r.anims.push(p);
      p.onfinish = () => {
        p.cancel(); setInked(true);
        r.timers.push(setTimeout(() => { setPlaying(list[to]?.id ?? null); r.lock = false; setBusy(false); }, 380));
      };
    }, 950));
  }, []);

  useEffect(() => () => { run.current.timers.forEach(clearTimeout); run.current.anims.forEach((a) => a.cancel()); }, []);
  useEffect(() => { if (pending.current != null) { const i = pending.current; pending.current = null; goTo(i); } }, [n, goTo]);

  const start = Math.min(Math.max(idx - 1, 0), Math.max(n - 4, 0));
  const step = (d) => goTo(n ? mod(idx + d, n) : 0);
  const num = (k) => String(k + 1).padStart(2, '0');

  return (
    <section className="sh-section has-sbg" id="shorts" aria-label="Shorts">
      <SectionBackground variant="grid"><InteractiveField kind="boxes" /></SectionBackground>
      <div className="sh-left">
        <h2 className="sh-title" style={{ '--n': Math.max(6, (sc.title || '').length) }}>{sc.title}</h2>
        {cartoon
          ? <video className="sh-char" key={cartoon} src={cartoon} width="624" height="808" autoPlay muted loop playsInline preload="auto" aria-hidden="true" disablePictureInPicture />
          : <img className="sh-char" src={charUrl} width="624" height="808" alt="" draggable="false" loading="lazy" decoding="async" />}
      </div>
      <div className="sh-right">
      <div className="sh-holder" tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
        <div className="sh-printer" aria-hidden="true" />
        <div className="sh-feed" ref={feedRef}>
          <i className="sh-tail" style={{ clipPath: STUB }} aria-hidden="true" />
          <div className="sh-fx" ref={paperRef}>
            <i className="sh-shade" aria-hidden="true" />
            <div className={`sh-paper${inked ? ' is-inked' : ''}`}>
              <i className="sh-perf" aria-hidden="true" />
              <div className="sh-meta"><span>Short</span><span>{n ? `${num(idx)} / ${num(n - 1)}` : '-- / --'}</span></div>
              <div className={`sh-vid${cur ? '' : ' is-empty'}`} onClick={() => cur && inked && !busy && setPlaying(cur.id)}>
                {cur && LOOP ? (
                  <video className="sh-loop" src={LOOP} autoPlay muted loop playsInline preload="auto" />
                ) : cur ? (playing === cur.id ? (
                  <ClipPlayer key={cur.id} id={cur.id} title={cur.title || 'YouTube Short'} poster={cur.thumb || thumb(cur.id)} autoplay />
                ) : (
                  <>
                    <img src={cur.thumb || thumb(cur.id)} onError={(e) => thumbFallback(e, cur.id)} alt="" draggable="false" decoding="async" />
                    <button className="sh-play" aria-label="Play Short"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></button>
                  </>
                )) : <span>No Shorts yet</span>}
              </div>
              <div className="sh-rule" />
              <p className="sh-foot">{n ? `No. ${num(idx)}` : 'Paste a link'}</p>
            </div>
          </div>
        </div>
      </div>

      {n > 1 && (
        <div className="sh-nav">
          <button type="button" className="lf-arrow" aria-label="Previous Short" disabled={busy} onClick={() => step(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <div className="sh-dots">
            <div className="sh-dots-track" style={{ transform: `translateX(${-start * 22}px)` }}>
              {shorts.map((v, k) => {
                const rel = k - start, out = rel < 0 || rel > 3;
                const edge = !out && ((rel === 0 && start > 0) || (rel === 3 && start + 3 < n - 1));
                return <button type="button" key={v.id + k} tabIndex={out ? -1 : 0} className={`sh-dot${k === idx ? ' is-on' : ''}${edge ? ' is-edge' : ''}${out ? ' is-out' : ''}`} aria-label={`Go to Short ${k + 1}`} aria-current={k === idx} disabled={busy} onClick={() => goTo(k)} />;
              })}
            </div>
          </div>
          <button type="button" className="lf-arrow" aria-label="Next Short" disabled={busy} onClick={() => step(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      )}

      </div>
    </section>
  );
}