import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './server/devApi.js';

// Dev server: http://localhost:5173. The local admin API (server/devApi.js) runs inside it; secrets in .env.local without the VITE_ prefix never reach the browser.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return { plugins: [react(), devApi(env)], server: { watch: { ignored: ['**/server-data/**'] } } };
});
