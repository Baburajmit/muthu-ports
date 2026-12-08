// Local-development backend, mounted inside the Vite dev/preview server (no extra process, no extra packages).
//  POST /api/auth/google   verifies a Google ID token (signature, audience, issuer, expiry, email_verified, allow-listed email) and sets a session cookie
//  GET  /api/auth/me       current session      POST /api/auth/logout   clears it
//  GET  /api/content       public site content  PUT  /api/admin/content  saves it (admin only)
//  PUT  /api/admin/upload  stores a file        POST /api/admin/delete  removes files  (admin only)
//  GET  /uploads/...       serves stored files
// Data lives in ./server-data (content.json + uploads/). Swap this file for your production backend later; the browser code only knows the URLs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('server-data'), UPLOADS = path.join(ROOT, 'uploads'), CONTENT = path.join(ROOT, 'content.json');
const KINDS = {
  image: { mb: 5, types: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'] } },
  icon: { mb: 1, types: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'], 'image/svg+xml': ['.svg'], 'image/x-icon': ['.ico'], 'image/vnd.microsoft.icon': ['.ico'] } },
  video: { mb: 100, types: { 'video/mp4': ['.mp4'], 'video/webm': ['.webm'] } },
  pdf: { mb: 10, types: { 'application/pdf': ['.pdf'] } },
};
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf' };

export function devApi(env) {
  const CLIENT_ID = (env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const ALLOWED = (env.ADMIN_ALLOWED_EMAIL || '').trim().toLowerCase();
  const SECRET = env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'); // random per start if unset: you just sign in again after a restart
  const TTL = 8 * 3600;
  const b64 = (x) => Buffer.from(x).toString('base64url');
  const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
  const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

  const session = (req) => {
    const m = /(?:^|;\s*)admin_session=([^;]+)/.exec(req.headers.cookie || '');
    if (!m) return null;
    // the cookie carries no e-mail, only a signed "admin" flag
    const [body, sig] = m[1].split('.');
    if (!body || !sig || !same(sig, sign(body))) return null;
    try { const s = JSON.parse(Buffer.from(body, 'base64url').toString()); return s.exp > Date.now() / 1000 && s.a === 1 ? s : null; } catch { return null; }
  };
  const cookie = (v, age) => `admin_session=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`; // add "Secure" when you serve over https

  // ---- Google ID token verification (RS256 against Google's published keys) ----
  let certs = { at: 0, keys: [] };
  const keys = async () => {
    if (Date.now() - certs.at > 3600e3) { const r = await fetch('https://www.googleapis.com/oauth2/v3/certs'); certs = { at: Date.now(), keys: (await r.json()).keys }; }
    return certs.keys;
  };
  async function verifyIdToken(token) {
    const [h, p, s] = String(token).split('.');
    if (!h || !p || !s) throw new Error('bad token');
    const head = JSON.parse(Buffer.from(h, 'base64url').toString()), claims = JSON.parse(Buffer.from(p, 'base64url').toString());
    const jwk = (await keys()).find((k) => k.kid === head.kid);
    if (head.alg !== 'RS256' || !jwk) throw new Error('unknown key');
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
    if (!ok) throw new Error('bad signature');
    if (claims.aud !== CLIENT_ID) throw new Error('wrong audience');
    if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('wrong issuer');
    if (!(claims.exp > Date.now() / 1000)) throw new Error('expired');
    return claims;
  }

  const send = (res, code, obj, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(obj)); };
  const body = (req, limit) => new Promise((ok, no) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > limit) { no(Object.assign(new Error('File is too large.'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', no);
  });
  const safeRel = (rel) => { const full = path.resolve(UPLOADS, rel); return full.startsWith(UPLOADS + path.sep) && /^[\w./-]+$/.test(rel) ? full : null; };

  async function handle(req, res, next) {
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    if (!p.startsWith('/api/') && !p.startsWith('/uploads/')) return next();
    try {
      // uploaded files (public)
      if (p.startsWith('/uploads/') && req.method === 'GET') {
        const full = safeRel(decodeURIComponent(p.slice(9)));
        if (!full || !fs.existsSync(full)) return send(res, 404, { error: 'Not found' });
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'Cache-Control': 'no-cache' });
        return fs.createReadStream(full).pipe(res);
      }
      if (p === '/api/content' && req.method === 'GET') return send(res, 200, fs.existsSync(CONTENT) ? JSON.parse(fs.readFileSync(CONTENT, 'utf8')) : {});

      if (p === '/api/auth/me') { const s = session(req); return send(res, 200, s ? { admin: true } : { admin: false }); }

      // every state-changing request must carry the custom header (a cross-site form cannot set it)
      if (req.method !== 'GET' && req.headers['x-admin'] !== '1') return send(res, 400, { error: 'Bad request' });

      if (p === '/api/auth/logout' && req.method === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });

      if (p === '/api/auth/google' && req.method === 'POST') {
        if (!CLIENT_ID || !ALLOWED) return send(res, 500, { error: 'Server is not configured: set VITE_GOOGLE_CLIENT_ID and ADMIN_ALLOWED_EMAIL in .env.local and restart.' });
        let claims;
        try { claims = await verifyIdToken(JSON.parse((await body(req, 20000)).toString()).credential); } catch { return send(res, 401, { error: 'Google sign-in could not be verified.' }); }
        if (claims.email_verified !== true && claims.email_verified !== 'true') return send(res, 403, { error: 'denied' });
        if (String(claims.email || '').toLowerCase() !== ALLOWED) return send(res, 403, { error: 'denied' });
        const payload = b64(JSON.stringify({ a: 1, exp: Math.floor(Date.now() / 1000) + TTL }));
        return send(res, 200, { admin: true }, { 'Set-Cookie': cookie(`${payload}.${sign(payload)}`, TTL) });
      }

      // ---- admin only ----
      if (p.startsWith('/api/admin/')) {
        if (!session(req)) return send(res, 401, { error: 'Your session has expired. Sign in again.' });
        fs.mkdirSync(UPLOADS, { recursive: true });

        if (p === '/api/admin/content' && req.method === 'PUT') {
          const data = JSON.parse((await body(req, 2e6)).toString());
          if (!data || typeof data !== 'object' || Array.isArray(data)) return send(res, 400, { error: 'Invalid content.' });
          fs.writeFileSync(CONTENT + '.tmp', JSON.stringify(data, null, 1)); fs.renameSync(CONTENT + '.tmp', CONTENT);
          return send(res, 200, { ok: true });
        }
        if (p === '/api/admin/upload' && req.method === 'PUT') {
          const kind = KINDS[url.searchParams.get('kind')];
          if (!kind) return send(res, 400, { error: 'Unknown file kind.' });
          const type = String(req.headers['content-type'] || '').split(';')[0], name = String(url.searchParams.get('name') || 'file'), ext = path.extname(name).toLowerCase();
          if (!kind.types[type] || !kind.types[type].includes(ext)) return send(res, 400, { error: 'Unsupported file type.' });
          const folder = String(url.searchParams.get('folder') || 'misc').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'misc';
          const data = await body(req, kind.mb * 1024 * 1024);
          const rel = `${folder}/${Date.now()}-${path.basename(name, ext).replace(/[^\w-]+/g, '_').slice(0, 60)}${ext}`;
          fs.mkdirSync(path.dirname(path.join(UPLOADS, rel)), { recursive: true });
          fs.writeFileSync(path.join(UPLOADS, rel), data);
          return send(res, 200, { url: `/uploads/${rel}`, path: rel });
        }
        if (p === '/api/admin/delete' && req.method === 'POST') {
          const { paths } = JSON.parse((await body(req, 100000)).toString());
          for (const rel of Array.isArray(paths) ? paths : []) { const full = typeof rel === 'string' && safeRel(rel); if (full && fs.existsSync(full)) fs.unlinkSync(full); }
          return send(res, 200, { ok: true });
        }
      }
      return send(res, 404, { error: 'Not found' });
    } catch (e) { return send(res, e.status || 500, { error: e.status === 413 ? e.message : 'Server error.' }); }
  }
  const mount = (server) => { server.middlewares.use(handle); }; // must return nothing: Vite treats a returned function as a post-hook
  return { name: 'local-admin-api', configureServer: mount, configurePreviewServer: mount };
}