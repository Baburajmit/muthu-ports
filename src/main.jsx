import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { loadContent } from './lib/content.js';
import './styles/reset.css';
import './styles/variables.css';
import './styles/global.css';
import './styles/mobile.css';

// The admin panel lives at /#/admin (a hash route: no server rewrite rules needed). It is a separate lazy chunk,
// and switching between the site and the panel reloads the page, because the site's page scripts attach window listeners once.
const Admin = lazy(() => import('./admin/AdminApp.jsx'));
const wantsAdmin = () => window.location.hash.startsWith('#/admin');
const startedInAdmin = wantsAdmin();

function Root() {
  const [ready, setReady] = useState(startedInAdmin);
  useEffect(() => {
    const onHash = () => { if (wantsAdmin() !== startedInAdmin) window.location.reload(); };
    window.addEventListener('hashchange', onHash);
    if (!startedInAdmin) loadContent().then(() => setReady(true)); // every section mounts with its final content
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (startedInAdmin) return <Suspense fallback={null}><Admin /></Suspense>;
  return ready ? <App /> : null;
}

// StrictMode is intentionally off: the page scripts in /hooks attach window listeners once.
createRoot(document.getElementById('root')).render(<Root />);
