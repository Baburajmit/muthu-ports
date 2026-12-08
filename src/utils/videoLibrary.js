import { useSyncExternalStore } from 'react';

const KEY = 'portfolio-yt-library';
const ID = /^[\w-]{11}$/;
// Shorts that always load (in this order). Pasted links are added after these.
const SHORTS = [
  's1BH7U07w1c', 'wlcO8CnEFrY', 'aDDfXxPTx94', 'nORR6P1uolU', 'nETVsdJnjDE', 'HRs1PFk54J0', 'VhGlWsTCAwE',
  'A-HfEbAeqto', 'yOxgV03qxqE', 'SZt6f62DDME', 'tZ8Ajb2ajPE', 'OekbYQoypz8', 'ODHv1SD9SFs',
].map((id) => ({ id, title: '' }));
const merge = (base, extra) => [...base, ...extra.filter((v) => !base.some((b) => b.id === v.id))];

const load = () => {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignore */ }
  return { long: s?.long ?? [], shorts: merge(SHORTS, s?.shorts ?? []) };
};
let state = load();
const subs = new Set();

// youtube.com/watch?v=ID · youtu.be/ID · youtube.com/shorts/ID · /embed/ID · /live/ID
export function parseYouTubeUrl(input) {
  try {
    const u = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
    const parts = u.pathname.split('/').filter(Boolean);
    let id = null, kind = 'long';
    if (host === 'youtu.be') id = parts[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (parts[0] === 'shorts') { id = parts[1]; kind = 'shorts'; }
      else if (parts[0] === 'watch') id = u.searchParams.get('v');
      else if (['embed', 'live', 'v'].includes(parts[0])) id = parts[1];
    }
    return id && ID.test(id) ? { id, kind } : null;
  } catch { return null; }
}

// Adds a link to the right section automatically. Returns { id, kind, index, added } or null.
export function addFromUrl(input) {
  const r = parseYouTubeUrl(input);
  if (!r) return null;
  let index = state[r.kind].findIndex((v) => v.id === r.id), added = false;
  if (index < 0) {
    index = state[r.kind].length; added = true;
    state = { ...state, [r.kind]: [...state[r.kind], { id: r.id, title: '' }] };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
    subs.forEach((f) => f());
  }
  return { ...r, index, added };
}

export const useLibrary = () =>
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);