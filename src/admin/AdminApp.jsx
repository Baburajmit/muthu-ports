import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteFiles, fetchContent, saveContent, toSec, uploadFile } from '../lib/content.js';
import { configured, mountSignIn, signOutAdmin } from '../lib/auth.js';
import { useAdmin } from '../lib/useAdmin.js';
import { parseYouTubeUrl } from '../utils/videoLibrary.js';
import { Asset, Card, Ctx, Field, ListEditor, Num, Text, Toggle, collectPaths, uid } from './Forms.jsx';
import heroBase from '../assets/images/hero/hero-base.webp';
import heroReveal from '../assets/images/hero/hero-reveal.webp';
import idCard from '../assets/images/about/id_card.webp';
import paper from '../assets/images/contact/crumpled-paper.webp';
import character from '../assets/videos/character.webp';
import './admin.css';

const PAGES = [['overview', 'Dashboard Overview'], ['home', 'Home Page'], ['long', 'Long Form'], ['shorts', 'Short Form'], ['cartoon', 'Short Form Display Video'], ['about', 'About'], ['skills', 'Skills / Tools'], ['contact', 'Contact'], ['settings', 'Website Settings']];
const PKEYS = { home: 'home', long: 'long', shorts: 'shorts', cartoon: 'shorts', about: 'about', skills: 'skills', contact: 'contact', settings: 'settings' }; // the content part each admin page edits
const clone = (x) => JSON.parse(JSON.stringify(x));
const SECTIONS = [['work', 'Long Form'], ['shorts', 'Short Form'], ['thumbnails', 'Thumbnails'], ['vfx', 'VFX'], ['about', 'About'], ['skills', 'Skills'], ['contact', 'Contact']];
const ytUrl = (id) => `https://youtu.be/${id}`;
const isHttp = (u) => /^https?:\/\/\S+$/i.test((u || '').trim());

// ---------------- sign-in ----------------
function Login({ denied }) {
  const [err, setErr] = useState(''), box = useRef(null);
  useEffect(() => { mountSignIn(box.current, setErr).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="admin login">
      <div className="login-box">
        <h1>Admin sign in</h1>
        <p className="muted">Only the authorised Google account can manage this website.</p>
        {denied && <p className="denied" role="alert">Access Denied – You are not authorized to access this Admin Panel.</p>}
        {err && <p className="denied" role="alert">{err}</p>}
        <div ref={box} className="gbtn" />
        <a className="muted" href="#/">← Back to website</a>
      </div>
    </div>
  );
}

// ---------------- validation (runs before anything is uploaded or saved) ----------------
function validate(d) {
  const clip = (v, what) => {
    if (!v.id) return `${what}: enter a valid YouTube link.`;
    const s = toSec(v.start), e = toSec(v.end);
    if (v.start && Number.isNaN(s)) return `${what}: start time must look like 9:00, 1:02:03 or 540.`;
    if (v.end && Number.isNaN(e)) return `${what}: end time must look like 11:00, 1:02:03 or 660.`;
    if (v.start && v.end && e <= s) return `${what}: end time must be after the start time.`;
    return '';
  };
  if (!d.home.name.trim()) return 'Home Page: the main heading cannot be empty.';
  if (!d.home.roles.some((r) => r.trim())) return 'Home Page: add at least one animated role.';
  for (let i = 0; i < d.long.items.length; i++) { const m = clip(d.long.items[i], `Long Form video ${i + 1}`); if (m) return m; }
  for (let i = 0; i < d.shorts.items.length; i++) if (!d.shorts.items[i].id) return `Short Form video ${i + 1}: enter a valid YouTube link.`;
  if (!d.skills.items.some((t) => t.active !== false && t.name.trim())) return 'Skills: keep at least one enabled tool with a name.';
  for (const r of d.about.roles) { if (!r.title.trim()) return 'About: every role needs a title.'; for (const c of r.companies) if (!c.name.trim()) return `About: a company under "${r.title}" has no name.`; }
  if (!/^\S+@\S+\.\S+$/.test(d.contact.email.trim())) return 'Contact: enter a valid email address.';
  for (const k of ['instagram', 'linkedin', 'youtube']) if (!isHttp(d.contact[k])) return `Contact: the ${k} link must start with https://`;
  if (!d.settings.title.trim()) return 'Website Settings: the website title cannot be empty.';
  return '';
}

// upload every file that was chosen but not saved yet, returning the tree with real { url, path } assets
async function resolvePending(n, up) {
  if (Array.isArray(n)) { const o = []; for (const x of n) o.push(await resolvePending(x, up)); return o; }
  if (n && typeof n === 'object') {
    if (n._file) return up(n);
    const o = {}; for (const k of Object.keys(n)) o[k] = await resolvePending(n[k], up); return o;
  }
  return n;
}
const countPending = (n) => (Array.isArray(n) ? n.reduce((a, x) => a + countPending(x), 0) : n && typeof n === 'object' ? (n._file ? 1 : Object.values(n).reduce((a, x) => a + countPending(x), 0)) : 0);

// ---------------- pages ----------------
function Overview({ d, go }) {
  const stats = [['Long Form videos', d.long.items.length], ['Short Form videos', d.shorts.items.length], ['Tools', d.skills.items.length], ['Experience roles', d.about.roles.length]];
  return (
    <>
      <Card title="Your website"><p className="muted">Edit a page on the left, then press <strong>Save changes</strong>. Visitors see the update the next time they load the site.</p>
        <div className="stats">{stats.map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</div>
        <a className="btn" href="#/" target="_blank" rel="noopener noreferrer">Open website ↗</a>
      </Card>
      <Card title="Shortcuts"><div className="row wrap">{PAGES.slice(1).map(([k, l]) => <button key={k} type="button" className="btn" onClick={() => go(k)}>{l}</button>)}</div></Card>
    </>
  );
}

function HomePage({ d, set }) {
  const h = d.home, up = (k) => (v) => set('home', { ...h, [k]: v });
  return (
    <>
      <Card title="Main heading & text">
        <Text label="Main heading (your name)" value={h.name} onChange={up('name')} max={16} />
        <Text label="Background text" value={h.bgText} onChange={up('bgText')} max={12} hint="The giant word behind the photo, e.g. EDITOR. It is resized to fit the width." />
        <Text label="Short description" value={h.description} onChange={up('description')} area max={150} />
        <Text label="Long Form label" value={h.longFormLabel} onChange={up('longFormLabel')} max={14} hint="The small label above the Long Form videos." />
      </Card>
      <Card title="Animated roles" hint="These words play in the existing role animation, in this order.">
        <ListEditor items={h.roles} onChange={up('roles')} blank={() => ''} addLabel="Add role" label={(r, i) => r || `Role ${i + 1}`} confirmText="Delete this role?"
          render={(r, s) => <Text label="Role text" value={r} onChange={s} max={22} />} />
      </Card>
      <Card title="Buttons">
        <Text label="Primary button text" value={h.primaryBtn.text} onChange={(v) => up('primaryBtn')({ ...h.primaryBtn, text: v })} max={16} />
        <Field label="Primary button scrolls to"><select value={h.primaryBtn.target} onChange={(e) => up('primaryBtn')({ ...h.primaryBtn, target: e.target.value })}>{SECTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Text label="Contact button text" value={h.secondaryBtn.text} onChange={(v) => up('secondaryBtn')({ ...h.secondaryBtn, text: v })} max={16} />
        <Text label="Contact button link" value={h.secondaryBtn.href} onChange={(v) => up('secondaryBtn')({ ...h.secondaryBtn, href: v })} hint="#contact (or another #section), or a full https:// / mailto: link." />
      </Card>
      <Card title="Images">
        <Asset label="Main image" value={h.image} onChange={up('image')} folder="home" original={heroBase} hint="Same proportions as the current photo." />
        <Asset label="Hover reveal image" value={h.revealImage} onChange={up('revealImage')} folder="home" original={heroReveal} hint="Shown under the cursor; use the same size as the main image." />
        <Asset label="Background image (optional)" value={h.bgImage} onChange={up('bgImage')} folder="home" originalNote="No background image: the current dark glow is used." />
      </Card>
    </>
  );
}

function VideoEntry({ v, s, clip, folder }) {
  const url = v.url ?? (v.id ? ytUrl(v.id) : '');
  const bad = url.trim() && !v.id;
  const a = toSec(v.start) || 0, b = toSec(v.end);
  const ok = v.id && !bad;
  return (
    <>
      <Text label="Title (optional)" value={v.title} onChange={(x) => s({ ...v, title: x })} max={120} />
      <Text label="YouTube URL" value={url} error={bad ? 'Not a valid YouTube link.' : ''} onChange={(x) => s({ ...v, url: x, id: (parseYouTubeUrl(x) || {}).id || '' })} placeholder="https://www.youtube.com/watch?v=…" />
      {clip && (
        <div className="two">
          <Text label="Start time" value={v.start} onChange={(x) => s({ ...v, start: x })} placeholder="9:00" max={10} hint="m:ss, h:mm:ss or seconds. Empty = from the beginning." />
          <Text label="End time" value={v.end} onChange={(x) => s({ ...v, end: x })} placeholder="11:00" max={10} hint="Empty = until the end of the video." />
        </div>
      )}
      <Asset label="Thumbnail (optional)" value={v.thumb} onChange={(x) => s({ ...v, thumb: x })} folder={folder} originalNote="YouTube's own thumbnail is used." />
      <Toggle label="Show on the website" value={v.active} onChange={(x) => s({ ...v, active: x })} />
      {ok && <div className="yt"><iframe title="Preview" loading="lazy" src={`https://www.youtube.com/embed/${v.id}?rel=0${clip && a ? `&start=${Math.floor(a)}` : ''}${clip && b > a ? `&end=${Math.floor(b)}` : ''}`} allowFullScreen /></div>}
      {clip && ok && b > a && <p className="muted">Visitors see a {Math.round(b - a)}-second clip.</p>}
    </>
  );
}

function LongPage({ d, set }) {
  return (
    <Card title="Long Form videos" hint="Add as many as you like. The website keeps its seven-card layout and cycles through your list. Only the start–end part of each video is playable.">
      <ListEditor items={d.long.items} onChange={(items) => set('long', { ...d.long, items })} addLabel="Add video" label={(v, i) => v.title || `Video ${i + 1}`}
        blank={() => ({ uid: uid(), id: '', url: '', title: '', start: '', end: '', thumb: null, active: true })} confirmText="Delete this video permanently?"
        render={(v, s) => <VideoEntry v={v} s={s} clip folder="long" />} />
    </Card>
  );
}
function ShortsPage({ d, set }) {
  return (
    <>
      <Card title="Short Form"><Text label="Section title" value={d.shorts.title} onChange={(v) => set('shorts', { ...d.shorts, title: v })} max={12} /></Card>
      <Card title="Short Form videos" hint="YouTube Shorts or normal links. They play in full, with Play/Pause, Volume and Fullscreen only.">
        <ListEditor items={d.shorts.items} onChange={(items) => set('shorts', { ...d.shorts, items })} addLabel="Add video" label={(v, i) => v.title || `Short ${i + 1}`}
          blank={() => ({ uid: uid(), id: '', url: '', title: '', thumb: null, active: true })} confirmText="Delete this video permanently?"
          render={(v, s) => <VideoEntry v={v} s={s} folder="shorts" />} />
      </Card>
    </>
  );
}
function CartoonPage({ d, set }) {
  return (
    <Card title="Short Form Display Video" hint="The animated cartoon character beside the Short Form title. This is separate from the YouTube videos.">
      <Asset label="Display video" kind="video" value={d.shorts.cartoon} onChange={(v) => set('shorts', { ...d.shorts, cartoon: v })} folder="shorts-display" original={character}
        originalNote="The original animation is in use." hint="Keep the same portrait shape (624 × 808) so it sits exactly as now." />
      <p className="muted">It loops silently in the same spot and height as the current character. A WebM with an alpha channel keeps a transparent background; MP4 cannot be transparent. Remove restores the original animation.</p>
    </Card>
  );
}

function AboutPage({ d, set }) {
  const a = d.about, up = (k) => (v) => set('about', { ...a, [k]: v });
  const newCo = () => ({ uid: uid(), name: '', logo: null, exp: '', text: '' });
  return (
    <>
      <Card title="About text">
        <Text label="Heading" value={a.heading} onChange={up('heading')} max={14} />
        <Num label="Description character limit" value={a.descLimit ?? 220} onChange={up('descLimit')} min={60} max={1000} hint="The limit for the intro paragraph and every company description. Raise it when you need a little more room; the About page grows with its content." />
        <Text label="Intro – bold lead" value={a.introLead} onChange={up('introLead')} max={30} />
        <Text label="Intro – rest of sentence" value={a.introText} onChange={up('introText')} area max={a.descLimit ?? 220} />
        <Text label="Status label" value={a.status} onChange={up('status')} max={28} />
        <Text label="Status company" value={a.statusCompany} onChange={up('statusCompany')} max={28} />
        <Text label="Total experience" value={a.totalExp} onChange={up('totalExp')} max={26} />
      </Card>
      <Card title="ID card image">
        <Asset label="ID card" value={a.idCard} onChange={up('idCard')} folder="about" original={idCard} hint="Keep the card's proportions (638 × 1013)." />
        <Text label="Image description (for screen readers)" value={a.idCardAlt} onChange={up('idCardAlt')} max={120} />
      </Card>
      <Card title="Professional experience" hint="Each role is a group; add as many companies under it as you need.">
        <ListEditor items={a.roles} onChange={up('roles')} addLabel="Add role" label={(r, i) => r.title || `Role ${i + 1}`} confirmText="Delete this role and all its companies?"
          blank={() => ({ uid: uid(), title: '', companies: [newCo()] })}
          render={(r, s) => (
            <>
              <Text label="Role title" value={r.title} onChange={(v) => s({ ...r, title: v })} max={26} />
              <ListEditor items={r.companies} onChange={(companies) => s({ ...r, companies })} addLabel="Add company" label={(c, i) => c.name || `Company ${i + 1}`} confirmText="Delete this company?" blank={newCo}
                render={(c, cs) => (
                  <>
                    <Text label="Company / channel name" value={c.name} onChange={(v) => cs({ ...c, name: v })} max={30} />
                    <Asset label="Logo" value={c.logo} onChange={(v) => cs({ ...c, logo: v })} folder="logos" originalNote="Without an upload the built-in logo (or a letter badge) is used." />
                    <Text label="Experience duration" value={c.exp} onChange={(v) => cs({ ...c, exp: v })} max={28} placeholder="2.5 Years of Experience" />
                    <Text label="Short description" value={c.text} onChange={(v) => cs({ ...c, text: v })} area max={a.descLimit ?? 220} />
                  </>
                )} />
            </>
          )} />
      </Card>
    </>
  );
}

function SkillsPage({ d, set }) {
  const k = d.skills, up = (key) => (v) => set('skills', { ...k, [key]: v });
  return (
    <>
      <Card title="Headings">
        <Text label="Section title" value={k.title} onChange={up('title')} max={20} />
        <Text label="Subtitle" value={k.subtitle} onChange={up('subtitle')} max={40} />
        <Text label="Mobile list heading" value={k.mobileHeading} onChange={up('mobileHeading')} max={20} />
      </Card>
      <Card title="Tools" hint="Each tool becomes one logo ball. Upload your own transparent PNG; it is shown exactly as uploaded on the tile colour below.">
        <ListEditor items={k.items} onChange={up('items')} addLabel="Add tool" label={(t, i) => t.name || `Tool ${i + 1}`} confirmText="Delete this tool?"
          blank={() => ({ uid: uid(), name: '', hover: '', desc: '', image: null, bg: '', builtin: '', active: true })}
          render={(t, s) => (
            <>
              <Text label="Tool name" value={t.name} onChange={(v) => s({ ...t, name: v })} max={24} />
              <Text label="Hover text" value={t.hover} onChange={(v) => s({ ...t, hover: v })} max={40} hint="Shown when a visitor hovers the logo. Empty = the tool name." />
              <Text label="Description (optional)" value={t.desc} onChange={(v) => s({ ...t, desc: v })} max={120} />
              <Asset label="Logo" value={t.image} onChange={(v) => s({ ...t, image: v })} folder="tools" hint="Transparent PNG recommended" originalNote={t.builtin ? 'The built-in drawn badge is in use.' : 'A letter badge is shown until you upload a logo.'} />
              <Field label="Tile background colour">
                <span className="row"><input type="color" value={t.bg || '#15151b'} onChange={(e) => s({ ...t, bg: e.target.value })} />{t.bg && <button type="button" className="btn sm" onClick={() => s({ ...t, bg: '' })}>Use default</button>}</span>
              </Field>
              <Toggle label="Show on the website" value={t.active} onChange={(v) => s({ ...t, active: v })} />
            </>
          )} />
      </Card>
    </>
  );
}

function ContactPage({ d, set }) {
  const c = d.contact, up = (k) => (v) => set('contact', { ...c, [k]: v });
  return (
    <>
      <Card title="Text & email">
        <Text label="Heading" value={c.title} onChange={up('title')} max={24} />
        <Text label="Contact email" value={c.email} onChange={up('email')} max={120} hint="Used by the Email button (mailto link)." />
        <Text label="Email button text" value={c.emailLabel} onChange={up('emailLabel')} max={20} />
      </Card>
      <Card title="Resume">
        <Asset label="Resume file" kind="pdf" value={c.resume} onChange={up('resume')} folder="resume" original="x" />
        <Text label="Resume button text" value={c.resumeLabel} onChange={up('resumeLabel')} max={22} />
        <Text label="Downloaded file name" value={c.resumeName} onChange={up('resumeName')} max={80} />
      </Card>
      <Card title="Social links" hint="Full https:// addresses.">
        <Text label="Instagram" value={c.instagram} onChange={up('instagram')} max={300} />
        <Text label="LinkedIn" value={c.linkedin} onChange={up('linkedin')} max={300} />
        <Text label="YouTube" value={c.youtube} onChange={up('youtube')} max={300} />
      </Card>
      <Card title="Background image"><Asset label="Contact paper image" value={c.paper} onChange={up('paper')} folder="contact" original={paper} /></Card>
    </>
  );
}

function SettingsPage({ d, set }) {
  const s = d.settings, up = (k) => (v) => set('settings', { ...s, [k]: v });
  return (
    <>
      <Card title="Browser tab"><Text label="Website title" value={s.title} onChange={up('title')} max={70} /><Asset label="Favicon" kind="icon" value={s.favicon} onChange={up('favicon')} folder="settings" hint="Square, at least 64 × 64" originalNote="No favicon set." /></Card>
      <Card title="SEO & sharing" hint="Applied when the page loads in a browser. Link-preview bots that do not run scripts still read the values in index.html.">
        <Text label="Website description" value={s.description} onChange={up('description')} area />
        <Text label="SEO title (optional)" value={s.seoTitle} onChange={up('seoTitle')} max={70} />
        <Text label="SEO description (optional)" value={s.seoDescription} onChange={up('seoDescription')} area />
        <Asset label="Social sharing image" value={s.ogImage} onChange={up('ogImage')} folder="settings" hint="1200 × 630 recommended" originalNote="No sharing image set." />
      </Card>
    </>
  );
}

const VIEW = { overview: Overview, home: HomePage, long: LongPage, shorts: ShortsPage, cartoon: CartoonPage, about: AboutPage, skills: SkillsPage, contact: ContactPage, settings: SettingsPage };

// ---------------- shell ----------------
function Dashboard({ user }) {
  const [d, setD] = useState(null), [loadErr, setLoadErr] = useState(''), [page, setPage] = useState('overview');
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null), [nav, setNav] = useState(false);
  const trashed = useRef([]), timer = useRef(0), main = useRef(null), dRef = useRef(null), base = useRef(null), hist = useRef({}), [, bump] = useState(0);
  dRef.current = d;
  const say = useCallback((text, bad) => { setMsg({ text, bad }); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(null), bad ? 7000 : 3500); }, []);
  const ctx = useMemo(() => ({ trash: (p) => { if (p) trashed.current.push(p); }, say }), [say]);
  const load = () => { setLoadErr(''); fetchContent().then((c) => { base.current = clone(c); hist.current = {}; setD(c); }).catch((e) => setLoadErr(e.message || 'Could not load the content.')); };
  useEffect(load, []);
  useEffect(() => { const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);

  // ---- undo / redo / reset, kept separately for every page ----
  const H = (k) => (hist.current[k] ||= { u: [], r: [], t: 0 });
  const differs = (x) => JSON.stringify(x) !== JSON.stringify(base.current);
  const put = (key, val) => { const next = { ...dRef.current, [key]: val }; dRef.current = next; setD(next); setDirty(differs(next)); bump((n) => n + 1); };
  const set = (key, val) => {
    const h = H(key), now = Date.now();
    if (now - h.t > 700) { h.u.push(dRef.current[key]); if (h.u.length > 100) h.u.shift(); } // a burst of typing is one undo step
    h.t = now; h.r = [];
    const next = { ...dRef.current, [key]: val }; dRef.current = next; setD(next); setDirty(true); bump((n) => n + 1);
  };
  const undo = (key) => { const h = H(key); if (!h.u.length) return; h.r.push(dRef.current[key]); h.t = 0; put(key, h.u.pop()); };
  const redo = (key) => { const h = H(key); if (!h.r.length) return; h.u.push(dRef.current[key]); h.t = 0; put(key, h.r.pop()); };
  const reset = (key) => {
    if (!window.confirm('Reset this page to what was last saved? Changes you have not saved on this page will be lost.')) return;
    const h = H(key); h.u.push(dRef.current[key]); h.r = []; h.t = 0; put(key, clone(base.current[key]));
  };
  const goto = (p) => { setPage(p); setNav(false); if (main.current) main.current.scrollTop = 0; };
  const leave = (fn) => () => { if (!dirty || window.confirm('You have unsaved changes. Leave without saving?')) fn(); };

  const save = async () => {
    const problem = validate(d);
    if (problem) { say(problem, true); return; }
    setBusy(true);
    try {
      const total = countPending(d); let n = 0;
      const resolved = await resolvePending(d, async (p) => { n++; say(`Uploading file ${n} of ${total}…`); return uploadFile(p._file, p._kind, p._folder); });
      dRef.current = resolved; base.current = clone(resolved); setD(resolved);   // uploaded files are now real assets, so a retry never uploads them twice
      await saveContent(resolved);
      const keep = new Set(collectPaths(resolved));
      await deleteFiles([...new Set(trashed.current)].filter((p) => !keep.has(p))); trashed.current = [];
      setDirty(false); say('Saved. The website now shows these changes.');
    } catch (e) { say(`Not saved: ${e.message || 'network error'}`, true); }
    setBusy(false);
  };
  const logout = leave(() => signOutAdmin().catch(() => {}).then(() => { window.location.hash = '#/'; }));

  if (loadErr) return <div className="admin login"><div className="login-box"><p className="denied">{loadErr}</p><button type="button" className="btn pri" onClick={load}>Try again</button></div></div>;
  if (!d) return <div className="admin login"><p className="muted" role="status">Loading content…</p></div>;
  const Page = VIEW[page];
  return (
    <Ctx.Provider value={ctx}>
      <div className="admin">
        <header className="top">
          <button type="button" className="btn menu" aria-label="Menu" aria-expanded={nav} onClick={() => setNav(!nav)}>☰</button>
          <strong>Website admin</strong>
                  </header>
        <aside className={`side${nav ? ' open' : ''}`}>
          <nav>{PAGES.map(([k, l]) => <button key={k} type="button" className={page === k ? 'on' : ''} onClick={() => goto(k)}>{l}</button>)}</nav>
          <div className="side-f">
            <a className="btn" href="#/" onClick={(e) => { if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) e.preventDefault(); }}>← View website</a>
            <button type="button" className="btn" onClick={logout}>Log out</button>
          </div>
        </aside>
        <main ref={main}>
          <h1>{(PAGES.find((p) => p[0] === page) || [])[1]}</h1>
          {PKEYS[page] && (() => { const k = PKEYS[page], h = H(k), changed = JSON.stringify(d[k]) !== JSON.stringify(base.current[k]); return (
            <div className="histbar" role="toolbar" aria-label="Undo, redo and reset for this page">
              <button type="button" className="btn" disabled={!h.u.length} onClick={() => undo(k)}>↶ Undo</button>
              <button type="button" className="btn" disabled={!h.r.length} onClick={() => redo(k)}>↷ Redo</button>
              <button type="button" className="btn" disabled={!changed} onClick={() => reset(k)}>Reset</button>
            </div>); })()}
          <Page d={d} set={set} go={goto} />
        </main>
        <div className="savebar">
          <span className={dirty ? 'dirty' : 'muted'}>{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
          <button type="button" className="btn pri" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
        {msg && <div className={`toast${msg.bad ? ' bad' : ''}`} role="status">{msg.text}</div>}
      </div>
    </Ctx.Provider>
  );
}

export default function AdminApp() {
  const a = useAdmin();
  useEffect(() => { document.title = 'Admin'; }, []);
  if (!configured) return <div className="admin login"><div className="login-box"><h1>Sign-in not configured</h1><p className="muted">Copy <code>.env.example</code> to <code>.env.local</code>, set <code>VITE_GOOGLE_CLIENT_ID</code> and <code>ADMIN_ALLOWED_EMAIL</code>, then restart <code>npm run dev</code>.</p><a className="muted" href="#/">← Back to website</a></div></div>;
  if (!a.ready) return <div className="admin login"><p className="muted" role="status">Checking access…</p></div>;
  if (!a.isAdmin) return <Login denied={a.denied} />;
  return <Dashboard user={a.user} />;
}