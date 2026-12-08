# Local admin setup (Google sign-in, no Firebase)

Dev URL: **http://localhost:5173** (Vite default; `vite.config.js` sets no other port). Run `npm run dev`; the local API runs inside it.

## One-time cleanup (if you applied the earlier Firebase zip)
Delete `src/lib/firebase.js`, `firestore.rules`, `storage.rules`, `cors.json`, then `npm uninstall firebase`.

## Google Cloud Console
1. https://console.cloud.google.com > project selector > **New project** (or pick one).
2. **APIs & Services > OAuth consent screen**: User type **External**, fill app name + your email, save.
3. Same area, **Audience / Test users**: while the app is in *Testing*, **add your Google account as a test user** (required).
4. **Credentials > Create credentials > OAuth client ID**.
5. Application type: **Web application**.
6. **Authorized JavaScript origins > Add URI**: `http://localhost:5173` (add `http://127.0.0.1:5173` too if you open the site that way). No redirect URI is needed.
7. Create, then copy the **Client ID** (ignore the secret; it is never used).
8. Copy `.env.example` to **`.env.local`** and set `VITE_GOOGLE_CLIENT_ID=<the client id>`.
9. In the same file set `ADMIN_ALLOWED_EMAIL=<your Google address>` (server-only). Optionally set `SESSION_SECRET` to a long random string.
10. `npm run dev` (restart after editing `.env.local`), click the shield icon in Contact, choose your account. Other accounts see "Access Denied – You are not authorized to access this Admin Panel."

Content and uploads are stored in `server-data/` (git-ignored). Back it up if you care about it.

## Later: moving to hosting
Only `src/lib/auth.js` (sign-in) and `server/devApi.js` (session, content and file storage) are provider-specific. The admin pages call the same URLs (`/api/...`), so replace those two files with your production auth and backend.
