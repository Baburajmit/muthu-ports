import { useEffect, useState } from 'react';
import './Navbar.css';
import vnavbar from '../../hooks/vnavbar.js';

// Phone navbar: the Keyframe navbar turned vertical (tools | names | keyframe rope). Hidden on desktop, see styles/mobile.css.
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
const ICONS = {
  select: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v17l4.6-4.4 3 6.4 2.6-1.2-3-6.3 6.3-.3z" fill="currentColor" /></svg>,
  track: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6.5" width="9" height="11" rx="2" {...P} strokeDasharray="2.2 2" /><path d="M12 12h5.5" {...P} strokeWidth="2.2" /><path d="M16.5 8l5 4-5 4z" fill="currentColor" /></svg>,
  razor: <svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-45 12 12)"><rect x="3" y="7" width="18" height="10" rx="1.6" fill="currentColor" /><path d="M8 12h8M10 10.2v3.6M14 10.2v3.6" stroke="#161616" strokeWidth="1.3" strokeLinecap="round" /></g></svg>,
  slip: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5v14M20.5 5v14" {...P} strokeWidth="2.2" /><path d="M7.5 12h9M10 9.2L7.2 12l2.8 2.8M14 9.2l2.8 2.8-2.8 2.8" {...P} /></svg>,
  pen: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 20.5l2.4-7.6 5.2 5.2-7.6 2.4z" fill="currentColor" /><path d="M8.6 10.4l5.2-5.2a1.5 1.5 0 012.1 0l3 3a1.5 1.5 0 010 2.1l-5.2 5.2z" fill="currentColor" /></svg>,
};
const VITEMS = [['home', 'Home', 'select'], ['work', 'Long Form', 'track'], ['shorts', 'Short Form', 'razor'], ['thumbnails', 'Thumbnail', 'slip'], ['contact', 'Contact', 'pen']];

function VNav() {
  const [open, setOpen] = useState(false);
  useEffect(() => vnavbar(), []);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    // the open menu closes by itself as soon as the page is scrolled (or swiped / wheeled) outside the menu
    const y0 = window.scrollY, close = () => setOpen(false);
    const sc = () => { if (Math.abs(window.scrollY - y0) > 6) close(); };
    const gest = (e) => { if (!e.target.closest || !e.target.closest('#vpanel')) close(); };
    window.addEventListener('keydown', k);
    window.addEventListener('scroll', sc, { passive: true });
    document.addEventListener('wheel', gest, { passive: true });
    document.addEventListener('touchmove', gest, { passive: true });
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('scroll', sc); document.removeEventListener('wheel', gest); document.removeEventListener('touchmove', gest); };
  }, [open]);
  return (
    <>
      <div className="vspacer" aria-hidden="true" />
      <div className={`vback${open ? ' is-open' : ''}`} onClick={() => setOpen(false)} />
      <div id="vnav" className={`vnav${open ? ' is-open' : ''}`}>
        <div className="vbar">
          <div className="vname"><b>01</b>Home</div>
          <div className="vmini" aria-hidden="true"><i className="active" /><i /><i /><i /><i /></div>
          <button type="button" className="vmenu" aria-expanded={open} aria-controls="vpanel" onClick={() => setOpen((o) => !o)}>
            {open ? <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>Close</> : <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>Menu</>}
          </button>
        </div>
        <nav id="vpanel" className="vpanel" aria-label="Main (mobile)" aria-hidden={!open}>
          <div className="vrows">
            {VITEMS.map(([id, label, icon], i) => (
              <a key={id} href={`#${id}`} className={`vrow${i === 0 ? ' active' : ''}`} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
                <span className="vtool">{ICONS[icon]}</span><span className="vlabel">{label}</span>
              </a>
            ))}
            <div className="vrope-wrap"><svg className="vrope" aria-hidden="true"><path /></svg><div className="vplay" /></div>
          </div>
        </nav>
      </div>
    </>
  );
}

export default function Navbar() {
  return (
    <>
    <VNav />
    <nav className="navbar" id="navbar" aria-label="Main" tabIndex={0}>
  <div className="mini" aria-hidden="true"><i className="active" /><i /><i /><i /><i /></div>
  <svg className="track" id="track"><path id="curve"/></svg>

  <div className="side">
    <div className="title">
      <svg viewBox="0 0 12 12"><circle cx="6" cy="6.5" r="4.2"/><path d="M6 6.5V4M4.5 1h3"/></svg>Scroll
    </div>
    <div className="ctrl">
      <button id="prev" aria-label="Previous section"><svg viewBox="0 0 10 10"><path d="M8 1v8L2 5z"/></svg></button>
      <button id="mid" className="mid" aria-label="Reset keyframe"><svg viewBox="0 0 10 10"><path d="M5 0l5 5-5 5-5-5z"/></svg></button>
      <button id="next" aria-label="Next section"><svg viewBox="0 0 10 10"><path d="M2 1v8l6-4z"/></svg></button>
    </div>
    <div className="name" id="name"></div>
  </div>

  <div className="items" id="items">
    <a href="#home" className="active">Home</a>
    <a href="#work">Long Form</a>
    <a href="#shorts">Short Form</a>
    <a href="#thumbnails">Thumbnail</a>
    <a href="#contact">Contact</a>
  </div>

  <div className="playhead" id="playhead"></div>
</nav>
    </>
  );
}