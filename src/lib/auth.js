// The ONLY file that knows how sign-in works (Google Identity Services + the local API's session cookie).
// The admin UI uses just: configured, useAdmin (useAdmin.js), mountSignIn, signOutAdmin, api.
// To move to Firebase Auth or another provider later, re-implement these exports; nothing else changes.
export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
export const configured = !!CLIENT_ID;

export const api = (url, opts = {}) => fetch(url, { credentials: 'same-origin', ...opts, headers: { 'X-Admin': '1', ...(opts.headers || {}) } });
export const apiError = async (r, fallback) => { let m = ''; try { m = (await r.json()).error; } catch { /* not json */ } return new Error(m || fallback); };

let state = { ready: false, isAdmin: false, user: null, denied: false };
const subs = new Set();
const put = (s) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const getState = () => state;

let started = false;
export function startAuth() {   // asks the server whether a valid session cookie exists (the server is the authority)
  if (started) return; started = true;
  api('/api/auth/me').then((r) => r.json()).then((j) => put({ ready: true, isAdmin: !!j.admin, user: j.admin ? {} : null }))
    .catch(() => put({ ready: true, isAdmin: false }));
}

let gis;
const loadGis = () => (gis ||= new Promise((ok, no) => {
  if (window.google && window.google.accounts) return ok();
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = ok; s.onerror = () => { gis = null; no(new Error('Could not load Google sign-in. Check your connection.')); };
  document.head.appendChild(s);
}));

// Draws Google's own "Sign in with Google" button into `el`. The returned ID token is verified on the server.
export async function mountSignIn(el, onError) {
  await loadGis();
  window.google.accounts.id.initialize({
    client_id: CLIENT_ID, ux_mode: 'popup', auto_select: false,
    callback: async ({ credential }) => {
      try {
        const r = await api('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential }) });
        if (r.ok) { const j = await r.json(); put({ ready: true, isAdmin: true, user: {}, denied: false }); }
        else if (r.status === 403) put({ ready: true, isAdmin: false, user: null, denied: true });
        else onError((await apiError(r, 'Sign-in failed.')).message);
      } catch { onError('Could not reach the local server. Is `npm run dev` running?'); }
    },
  });
  window.google.accounts.id.renderButton(el, { type: 'standard', theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', width: 260 });
}

export async function signOutAdmin() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* cookie expires on its own */ }
  if (window.google && window.google.accounts) window.google.accounts.id.disableAutoSelect();
  put({ ready: true, isAdmin: false, user: null, denied: false });
}