import { useSyncExternalStore } from 'react';
import { api, apiError } from './auth.js';

// Every editable value of the website, with today's hard-coded values as the fallback.
// Assets are null (= the bundled original) or { url, path, type, name } (a stored file).
const L = (id, title) => ({ uid: 'l' + id, id, title, start: '', end: '', thumb: null, active: true });
const S = (id) => ({ uid: 's' + id, id, title: '', thumb: null, active: true });
const T = (name, bg) => ({ uid: 't' + name, name, hover: '', desc: '', image: null, bg: bg || '', builtin: name, active: true });

export const DEFAULTS = {
  home: {
    name: 'Muthuraman',
    roles: ['Video Editor', 'VFX Artist', 'Graphic Designer'],
    description: 'Long-form, short-form and thumbnail editing for creators and brands.',
    bgText: 'EDITOR',
    primaryBtn: { text: 'VIEW WORK', target: 'work' },
    secondaryBtn: { text: 'Contact', href: '#contact' },
    longFormLabel: 'Long Form',
    image: null, revealImage: null, bgImage: null,
  },
  long: { items: [L('eplyik-1sQs', 'My first video'), L('Ix4U1dMESvQ', 'My second video'), L('avDbsd_jaYU', 'My third video')] },
  shorts: {
    title: 'Shorts',
    cartoon: null,
    items: ['s1BH7U07w1c', 'wlcO8CnEFrY', 'aDDfXxPTx94', 'nORR6P1uolU', 'nETVsdJnjDE', 'HRs1PFk54J0', 'VhGlWsTCAwE',
      'A-HfEbAeqto', 'yOxgV03qxqE', 'SZt6f62DDME', 'tZ8Ajb2ajPE', 'OekbYQoypz8', 'ODHv1SD9SFs'].map(S),
  },
  about: {
    heading: 'About',
    descLimit: 220, // max characters of every description in About (admin can raise it)
    introLead: 'Video editor',
    introText: ' who turns raw footage into clean, engaging stories, across long-form videos, short-form content, thumbnails and VFX.',
    status: 'Serving Notice Period',
    statusCompany: 'A2D Channel',
    totalExp: '3.5 Years of Experience',
    idCard: null,
    idCardAlt: 'Muthuraman, Video Editor ID card',
    roles: [
      { uid: 'r1', title: 'Editor', companies: [{ uid: 'c1', name: 'A2D Channel', logo: null, bundled: 'a2d', exp: '2.5 Years of Experience', text: 'Long-form, shorts and thumbnail editing.' }] },
      { uid: 'r2', title: 'Prep and Paint Artist', companies: [{ uid: 'c2', name: 'Company Name', logo: null, bundled: 'prep', exp: '1 Year of Experience', text: 'Plate prep, cleanup and paint for VFX shots.' }] },
    ],
  },
  skills: {
    title: 'Skills', subtitle: 'Tools I use', mobileHeading: 'Tools',
    items: ['Premiere Pro', 'After Effects', 'Photoshop', 'DaVinci Resolve', 'Nuke', 'ChatGPT', 'Gemini', 'Google Flow', 'Higgsfield AI'].map((n) => T(n)),
  },
  contact: {
    title: 'Contact Now',
    email: 'hello@example.com', emailLabel: 'Email Me',
    resumeLabel: 'Download Resume', resume: null, resumeName: 'Muthuraman-Resume.pdf',
    instagram: 'https://www.instagram.com/your_profile',
    linkedin: 'https://www.linkedin.com/in/your-profile',
    youtube: 'https://www.youtube.com/@your_channel',
    paper: null,
  },
  settings: {
    title: 'Muthuraman · Video Editor',
    description: 'Muthuraman, video editor: long-form, shorts, thumbnails and VFX.',
    seoTitle: '', seoDescription: '', ogImage: null, favicon: null,
  },
};

// plain objects merge key by key (new fields keep their default); arrays and assets are taken as saved
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const merge = (d, s) => {
  if (!isObj(d) || !isObj(s)) return s === undefined ? d : s;
  const o = { ...d };
  for (const k of Object.keys(s)) o[k] = k in d && isObj(d[k]) && isObj(s[k]) && !('url' in s[k]) ? merge(d[k], s[k]) : s[k];
  return o;
};

let state = { ready: false, data: DEFAULTS };
const subs = new Set();
const set = (s) => { state = s; subs.forEach((f) => f()); };
export const useContent = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state.data);

export async function fetchContent() {
  const r = await api('/api/content');
  if (!r.ok) throw await apiError(r, 'Could not load the content.');
  return merge(DEFAULTS, await r.json());
}
export async function saveContent(data) {
  const r = await api('/api/admin/content', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!r.ok) throw await apiError(r, 'Could not save.');
  set({ ready: true, data });
}

// Public site: wait (at most `wait` ms) for the saved content, so every section mounts with its final text. Falls back to defaults.
export async function loadContent(wait = 2500) {
  try { set({ ready: true, data: await Promise.race([fetchContent(), new Promise((_, no) => setTimeout(no, wait))]) }); }
  catch { set({ ready: true, data: DEFAULTS }); }
  applySettings(state.data.settings);
}

// ---- storage ----
const RULES = {
  image: { types: ['image/png', 'image/jpeg', 'image/webp'], mb: 5, label: 'PNG, JPG or WebP up to 5 MB' },
  icon: { types: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon'], mb: 1, label: 'PNG, ICO, SVG, JPG or WebP up to 1 MB' },
  video: { types: ['video/mp4', 'video/webm'], mb: 100, label: 'MP4 or WebM up to 100 MB' },
  pdf: { types: ['application/pdf'], mb: 10, label: 'PDF up to 10 MB' },
};
export const RULE = RULES;
export const checkFile = (file, kind) => {
  const r = RULES[kind];
  if (!r.types.includes(file.type)) return `Unsupported file type. Use ${r.label}.`;
  if (file.size > r.mb * 1024 * 1024) return `File is too large. Use ${r.label}.`;
  return '';
};
export function uploadFile(file, kind, folder, onProgress) {
  const bad = checkFile(file, kind);
  if (bad) return Promise.reject(new Error(bad));
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/admin/upload?kind=${kind}&folder=${encodeURIComponent(folder)}&name=${encodeURIComponent(file.name)}`);
    x.setRequestHeader('X-Admin', '1'); x.setRequestHeader('Content-Type', file.type);
    x.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch { /* not json */ } if (x.status === 200) ok({ url: j.url, path: j.path, type: file.type, name: file.name }); else no(new Error(j.error || `Upload failed (${x.status}).`)); };
    x.onerror = () => no(new Error('Network error during upload.'));
    x.send(file);
  });
}
export async function deleteFiles(paths) {
  if (!paths.length) return;
  await api('/api/admin/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) }).catch(() => {});
}

// ---- helpers shared by the site and the admin ----
export const toSec = (v) => {
  v = String(v ?? '').trim();
  if (!v) return NaN;
  if (/^\d+(\.\d+)?$/.test(v)) return +v;
  const m = v.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] : NaN;
};
export const fmtTime = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
export const assetUrl = (a, fallback = null) => (a && a.url) || fallback;

function applySettings(s) {
  const head = document.head;
  const meta = (attr, key, val) => { let el = head.querySelector(`meta[${attr}="${key}"]`); if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); head.appendChild(el); } el.setAttribute('content', val); };
  const title = s.seoTitle || s.title, desc = s.seoDescription || s.description;
  if (title) { document.title = title; meta('property', 'og:title', title); }
  if (desc) { meta('name', 'description', desc); meta('property', 'og:description', desc); }
  if (s.ogImage?.url) meta('property', 'og:image', s.ogImage.url);
  if (s.favicon?.url) {
    let el = head.querySelector('link[rel~="icon"]');
    if (!el) { el = document.createElement('link'); el.rel = 'icon'; head.appendChild(el); }
    el.href = s.favicon.url; if (s.favicon.type) el.type = s.favicon.type;
  }
}
