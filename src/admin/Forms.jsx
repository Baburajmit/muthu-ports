import { createContext, useContext, useRef } from 'react';
import { RULE, checkFile } from '../lib/content.js';

// shared by every admin page: `trash(path)` queues a replaced/removed Storage file for deletion after a successful save
export const Ctx = createContext({ trash: () => {}, say: () => {} });
export const uid = () => Math.random().toString(36).slice(2, 9);

export const collectPaths = (n, out = []) => {
  if (Array.isArray(n)) n.forEach((x) => collectPaths(x, out));
  else if (n && typeof n === 'object') { if (typeof n.path === 'string') out.push(n.path); Object.values(n).forEach((x) => collectPaths(x, out)); }
  return out;
};

export function Field({ label, hint, error, children }) {
  return (
    <label className="fld"><span className="fld-l">{label}</span>{children}
      {hint && <small className="fld-h">{hint}</small>}{error && <small className="fld-e" role="alert">{error}</small>}
    </label>
  );
}
export function Text({ label, value, onChange, hint, error, area, max, placeholder }) {
  const lim = max ?? (area ? 1500 : 300), len = String(value ?? '').length;
  const p = { value: value ?? '', maxLength: lim, placeholder, onChange: (e) => onChange(e.target.value) };
  return <Field label={`${label} (${len}/${lim})`} hint={hint} error={error}>{area ? <textarea rows={3} {...p} /> : <input type="text" autoComplete="off" {...p} />}</Field>;
}
export function Num({ label, value, onChange, hint, min = 0, max = 100000 }) {
  return <Field label={label} hint={hint}><input type="number" min={min} max={max} value={value ?? ''} onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round(+e.target.value || min))))} /></Field>;
}
export function Toggle({ label, value, onChange }) {
  return <label className="tgl"><input type="checkbox" checked={value !== false} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
}
export const Card = ({ title, hint, children }) => <section className="card">{title && <h3>{title}</h3>}{hint && <p className="muted">{hint}</p>}{children}</section>;

// Upload / replace / preview / remove one file. The file is only uploaded when "Save changes" is pressed.
// value: null (nothing saved: `original` is used on the site) | { url, path, type, name } | { _file, _preview, ... } (chosen, not yet saved)
export function Asset({ label, value, onChange, kind = 'image', folder, hint, original, originalNote = 'The original file bundled with the site is in use.' }) {
  const { trash, say } = useContext(Ctx);
  const input = useRef(null);
  const src = value ? value._preview || value.url : null;
  const type = value ? value.type || '' : '';
  const release = () => { if (value && value._preview) URL.revokeObjectURL(value._preview); if (value && value.path) trash(value.path); };
  const pick = (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    const bad = checkFile(f, kind);
    if (bad) { say(bad, true); return; }
    release();
    onChange({ _file: f, _kind: kind, _folder: folder, _preview: URL.createObjectURL(f), name: f.name, type: f.type });
  };
  const remove = () => { release(); onChange(null); };
  const pending = !!(value && value._file);
  return (
    <div className="asset">
      <span className="fld-l">{label}</span>
      <div className="asset-pv">
        {kind === 'video' ? (src ? <video src={src} controls muted loop playsInline preload="metadata" /> : original ? <img src={original} alt="" /> : <em>No file</em>)
          : kind === 'pdf' ? (src ? <a href={src} target="_blank" rel="noopener noreferrer">{value.name || 'Open file'}</a> : <em>{original ? 'Bundled resume in use' : 'No file'}</em>)
          : (src || original) ? <img src={src || original} alt="" /> : <em>No image</em>}
      </div>
      {pending && <p className="muted">Selected: {value.name}. It uploads when you press Save changes.</p>}
      {!value && original && <p className="muted">{originalNote}</p>}
      <div className="row">
        <button type="button" className="btn" onClick={() => input.current.click()}>{value ? 'Replace' : 'Upload'}</button>
        {value && <button type="button" className="btn danger" onClick={remove}>Remove</button>}
        <input ref={input} type="file" hidden accept={RULE[kind].types.join(',')} onChange={pick} />
      </div>
      <small className="fld-h">{RULE[kind].label}{type && !pending ? ` · ${type}` : ''}{hint ? ` · ${hint}` : ''}</small>
    </div>
  );
}

// ordered, add / delete / move list. `render(item, setItem, index)` draws one entry.
export function ListEditor({ items, onChange, render, blank, addLabel = 'Add', label = (it, i) => `#${i + 1}`, confirmText = 'Delete this entry permanently?' }) {
  const { trash } = useContext(Ctx);
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= items.length) return; const a = [...items]; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  const del = (i) => { if (!window.confirm(confirmText)) return; collectPaths(items[i]).forEach(trash); onChange(items.filter((_, k) => k !== i)); };
  return (
    <div className="list">
      {items.map((it, i) => (
        <div className="entry" key={(it && it.uid) || i}>
          <div className="entry-h">
            <strong>{label(it, i)}</strong>
            <span className="row">
              <button type="button" className="btn sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn sm" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="btn sm danger" onClick={() => del(i)}>Delete</button>
            </span>
          </div>
          {render(it, (v) => onChange(items.map((x, k) => (k === i ? v : x))), i)}
        </div>
      ))}
      {!items.length && <p className="muted">Nothing here yet.</p>}
      <button type="button" className="btn pri" onClick={() => onChange([...items, blank()])}>+ {addLabel}</button>
    </div>
  );
}
