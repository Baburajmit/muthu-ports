// Adaptive quality with two steps down, never back up (so it cannot flip-flop):
//   full  ->  lite   flat frames (no shadows), no background animation, static card shading
//   lite  ->  ultra  additionally the side cards redraw every other frame, no corner dents
// It starts at "lite" on weak hardware (<= 4 logical cores or <= 4 GB) and steps down when the 75th-percentile frame time of
// two consecutive ~60-frame windows stays above 26 ms. The level lasts for the browser session.
//   ?perf=lite | ?perf=ultra  force a level      ?perf=full  never downgrade (for comparing)
const KEY = 'portfolio-perf';
const NAMES = ['', 'lite', 'ultra'];
const root = typeof document !== 'undefined' ? document.documentElement : null;
const WINDOW = 60;   // frames per measurement window
const WARM = 45;     // frames ignored after a loop (re)starts: first raster / decode spikes
const SLOW = 26;     // ms; 75th-percentile frame time above this is roughly "under 38 fps"

const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('perf') : null;
let stored = null;
try { stored = sessionStorage.getItem(KEY); } catch { /* storage may be blocked */ }
const weak = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4);
let level = forced === 'full' ? 0 : forced === 'ultra' ? 2 : Math.max(NAMES.indexOf(stored || ''), forced === 'lite' || weak ? 1 : 0);
if (root && level) root.dataset.perf = NAMES[level];

let done = !root || forced === 'full' || level >= 2;
let prev = 0, warm = WARM, bad = 0;
const buf = [];

export const isLite = () => !!root && !!root.dataset.perf;               // lite or ultra
export const isUltra = () => !!root && root.dataset.perf === 'ultra';

export function frame(now) {
  if (done) return;
  const dt = now - prev; prev = now;
  if (dt <= 0 || dt > 100 || document.hidden) { buf.length = 0; warm = WARM; return; } // loop (re)started or tab hidden
  if (warm > 0) { warm--; return; }
  buf.push(dt);
  if (buf.length < WINDOW) return;
  const s = buf.slice().sort((a, b) => a - b), p75 = s[Math.floor(s.length * 0.75)];
  buf.length = 0;
  bad = p75 > SLOW ? bad + 1 : 0;
  if (bad >= 2) {
    level++; bad = 0; warm = WARM; root.dataset.perf = NAMES[level];
    try { sessionStorage.setItem(KEY, NAMES[level]); } catch { /* ignore */ }
    if (level >= 2) done = true;
  }
}