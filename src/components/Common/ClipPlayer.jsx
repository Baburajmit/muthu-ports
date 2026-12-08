import { useEffect, useRef, useState } from 'react';
import { fmtTime, toSec } from '../../lib/content.js';
import './ClipPlayer.css';

// Minimal player built on the official YouTube IFrame Player API (native controls hidden).
//  clip = true  : plays only start..end, with its own timeline (0:00 = start). Seeking cannot leave the clip.
//  clip = false : full video, Play/Pause + Volume + Fullscreen only.
// YouTube decides what its embed shows, so its logo / title on first load and end screen cannot be removed completely.
let apiP;
const loadApi = () => (apiP ||= new Promise((ok) => {
  if (window.YT && window.YT.Player) return ok(window.YT);
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { if (prev) prev(); ok(window.YT); };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true; document.head.appendChild(s);
}));

const QNAME = { highres: '4320p', hd2160: '2160p', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p', auto: 'Auto' };
const I = (d) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const PLAY = 'M8 5v14l11-7z', PAUSE = 'M7 5h4v14H7zM13 5h4v14h-4z';
const VOL = 'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12';
const MUTE = 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6';
const FS = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const GEAR = 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z';

export default function ClipPlayer({ id, start, end, clip = false, autoplay = false, title = '', loaded = true, ui = 1, poster = '', onReady }) {
  const mount = useRef(null), wrap = useRef(null), pl = useRef(null), bounds = useRef({ s: 0, e: 0 });
  const [ready, setReady] = useState(false), [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0), [dur, setDur] = useState(0);
  const [vol, setVol] = useState(100), [levels, setLevels] = useState([]), [menu, setMenu] = useState(false), [note, setNote] = useState('');
  const [cur, setCur] = useState('auto'), [sel, setSel] = useState('auto'), [started, setStarted] = useState(false), [show, setShow] = useState(true), [stamp, setStamp] = useState(0), seen = useRef(0), idle = useRef(0); // sel = what the viewer chose (starts on Auto), cur = what YouTube is really serving
  const readyCb = useRef(onReady); readyCb.current = onReady;

  useEffect(() => {
    let dead = false, poll = 0, p = null;
    setReady(false); setPlaying(false); setT(0); setLevels([]); setMenu(false); setNote(''); setSel('auto'); setStarted(false);
    loadApi().then((YT) => {
      if (dead || !mount.current) return;
      const s = clip ? (toSec(start) || 0) : 0, el = document.createElement('div');
      mount.current.appendChild(el);   // YouTube replaces this node; React never owns it
      p = new YT.Player(el, {
        videoId: id, width: '100%', height: '100%',
        playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, playsinline: 1, enablejsapi: 1, start: Math.floor(s), autoplay: autoplay ? 1 : 0, origin: window.location.origin },
        events: {
          onReady: () => {
            if (dead) return;
            const total = p.getDuration() || 0; let e = clip ? toSec(end) : NaN;
            if (!(e > s) || (total && e > total)) e = total || s + 1;
            bounds.current = { s, e: clip ? e : total };
            setDur(bounds.current.e - bounds.current.s); setReady(true); pl.current = p;
            if (autoplay) p.playVideo();
            if (readyCb.current) readyCb.current();
          },
          onStateChange: (ev) => {
            const S = window.YT.PlayerState;
            if (ev.data === S.PLAYING) {
              setPlaying(true); setStarted(true);
              try { p.unloadModule('captions'); p.unloadModule('cc'); } catch { /* no captions module */ }
              const q = (p.getAvailableQualityLevels && p.getAvailableQualityLevels()) || [], real = q.filter((x) => x && x !== 'auto' && x !== 'unknown');
              if (real.length > 1) setLevels(['auto', ...real]);
              setCur(p.getPlaybackQuality ? p.getPlaybackQuality() : 'auto');
            } else if (ev.data === S.PAUSED || ev.data === S.CUED || ev.data === S.BUFFERING) { if (ev.data !== S.BUFFERING) setPlaying(false); }
            else if (ev.data === S.ENDED) { setPlaying(false); setStarted(false); if (clip) p.seekTo(bounds.current.s, true); p.pauseVideo(); setT(0); }
          },
        },
      });
      poll = setInterval(() => {
        if (!pl.current) return;
        const { s: a, e: b } = bounds.current, now = p.getCurrentTime();
        if (clip) {
          if (b && now >= b - 0.1) { p.pauseVideo(); p.seekTo(a, true); setPlaying(false); setStarted(false); setT(0); return; } // end of the clip (poster covers YouTube's end screen)
          if (now < a - 1) { p.seekTo(a, true); return; }                                                 // never show anything before the start
          setT(Math.min(Math.max(now - a, 0), b - a));
        } else setT(now);
      }, 200);
    });
    return () => { dead = true; clearInterval(poll); pl.current = null; try { p && p.destroy(); } catch { /* already gone */ } if (mount.current) mount.current.innerHTML = ''; };
  }, [id, clip ? start : '', clip ? end : '', clip]); // eslint-disable-line

  useEffect(() => { const f = pl.current && pl.current.getIframe && pl.current.getIframe(); if (f) f.classList.toggle('is-loaded', !!loaded && started); }, [loaded, ready, started]); // the iframe stays hidden until the video really plays, so YouTube's own poster / red logo never shows
  useEffect(() => { if (title && pl.current && pl.current.getIframe) pl.current.getIframe().title = title; }, [title, ready]);

  // the bar hides itself 2s after the last mouse move / tap while the video plays; it stays while paused or while the menu is open
  const reveal = () => { const n = Date.now(); if (!show || n - seen.current > 250) { seen.current = n; setShow(true); setStamp((k) => k + 1); } };
  useEffect(() => {
    clearTimeout(idle.current);
    if (!playing || menu) { setShow(true); return undefined; }
    idle.current = setTimeout(() => setShow(false), 2000);
    return () => clearTimeout(idle.current);
  }, [playing, menu, stamp]);

  const toggle = () => {
    const p = pl.current; if (!p) return;
    if (playing) p.pauseVideo(); else { if (clip && t >= dur - 0.2) p.seekTo(bounds.current.s, true); p.playVideo(); }
  };
  const seek = (v) => { const p = pl.current; if (!p) return; const { s: a, e: b } = bounds.current; p.seekTo(Math.min(Math.max(a + v, a), b - 0.2), true); setT(v); };
  const volume = (v) => { const p = pl.current; if (!p) return; setVol(v); p.setVolume(v); if (v === 0) p.mute(); else p.unMute(); };
  const mute = () => volume(vol === 0 ? 70 : 0);
  const full = () => { const w = wrap.current; if (!w) return; if (document.fullscreenElement) document.exitFullscreen(); else (w.requestFullscreen || w.webkitRequestFullscreen || (() => {})).call(w); };
  const pick = (q) => {
    const p = pl.current; if (!p) return; setMenu(false); setNote(''); setSel(q);
    if (p.setPlaybackQualityRange && q !== 'auto') p.setPlaybackQualityRange(q, q); else if (p.setPlaybackQuality) p.setPlaybackQuality(q === 'auto' ? 'default' : q);
    setTimeout(() => {
      let got = p.getPlaybackQuality && p.getPlaybackQuality();
      if (q !== 'auto' && got && got !== q && p.loadVideoById) {   // YouTube ignored the range: reload at the same moment with the quality suggested
        const at = p.getCurrentTime(), was = playing;
        p.loadVideoById({ videoId: id, startSeconds: at, suggestedQuality: q });
        if (!was) setTimeout(() => p.pauseVideo(), 400);
        setTimeout(() => { got = p.getPlaybackQuality && p.getPlaybackQuality(); setCur(got || 'auto'); if (got && got !== q) setNote(`YouTube is serving ${QNAME[got] || got} for this video / network.`); }, 1800);
        return;
      }
      setCur(got || 'auto');
    }, 1500);
  };
  const canFs = typeof document !== 'undefined' && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const barStyle = ui !== 1 ? { width: `${ui * 100}%`, transform: `scale(${1 / ui})`, transformOrigin: 'left bottom' } : undefined;

  return (
    <div className={`cp${playing && !show && !menu ? ' is-idle' : ''}`} ref={wrap} onPointerMove={reveal} onPointerDown={reveal} onFocus={reveal}>
      <div className="cp-mount" ref={mount} />
      {poster && <div className={`cp-cover${started ? ' is-off' : ''}`} style={{ backgroundImage: `url(${poster})` }} aria-hidden="true" />}
      {ready && <button type="button" className="cp-hit" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle} />}
      {ready && !playing && !started && <span className="cp-big" aria-hidden="true">{I(PLAY)}</span>}
      {ready && (
        <div className="cp-bar" style={barStyle} onPointerDown={(e) => { e.stopPropagation(); reveal(); }}>
          {menu && (
            <ul className="cp-menu" role="menu">{(levels.length > 1 ? levels : ['auto']).map((q) => <li key={q}><button type="button" role="menuitemradio" aria-checked={q === sel} className={q === sel ? 'on' : ''} onClick={() => pick(q)}>{q === 'auto' ? (sel === 'auto' && started && cur && cur !== 'auto' ? `Auto (${QNAME[cur] || cur})` : 'Auto') : (QNAME[q] || q)}</button></li>)}</ul>
          )}
          {note && <p className="cp-note">{note}</p>}
          <div className="cp-row">
            <button type="button" className="cp-b" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{I(playing ? PAUSE : PLAY)}</button>
            <span className="cp-vol">
              <button type="button" className="cp-b" aria-label={vol === 0 ? 'Unmute' : 'Mute'} onClick={mute}>{I(vol === 0 ? MUTE : VOL)}</button>
              <input type="range" min="0" max="100" value={vol} aria-label="Volume" onChange={(e) => volume(+e.target.value)} />
            </span>
            {clip ? <input className="cp-seek" type="range" min="0" max={dur || 1} step="0.1" value={Math.min(t, dur || 1)} aria-label="Clip position" onChange={(e) => seek(+e.target.value)} /> : <span className="cp-fill" />}
            {clip && <span className="cp-time">{fmtTime(t)} / {fmtTime(dur)}</span>}
            {<button type="button" className="cp-b" aria-label="Quality settings" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{I(GEAR)}</button>}
            {canFs && <button type="button" className="cp-b" aria-label="Fullscreen" onClick={full}>{I(FS)}</button>}
          </div>
        </div>
      )}
    </div>
  );
}