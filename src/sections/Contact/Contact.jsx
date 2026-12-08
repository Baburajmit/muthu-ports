import paper from '../../assets/images/contact/crumpled-paper.webp';
import { assetUrl, useContent } from '../../lib/content.js';
import { signOutAdmin } from '../../lib/auth.js';
import { useAdmin } from '../../lib/useAdmin.js';
import './Contact.css';
import SectionBackground from '../../components/Common/SectionBackground.jsx';
import InteractiveField from '../../components/Common/InteractiveField.jsx';
// Contact section. Put your resume PDF anywhere in src/assets (or /public/resume.pdf).

// Text, links, resume and paper image now come from the admin panel (src/lib/content.js holds the defaults).

const PDFS = import.meta.glob('../../assets/**/*.pdf', { eager: true, query: '?url', import: 'default' });
const PAPER = paper;
const RESUME = Object.entries(PDFS).find(([k]) => /resume|cv/i.test(k))?.[1] || Object.values(PDFS)[0] || '/resume.pdf';

// Fonts match the rest of the portfolio: Anton for headings (same as the other section titles: orange #ff8a2b, .12em tracking), Manrope for body text. Both are loaded in src/styles/global.css.

const ICON = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };

export default function ContactSection() {
  const c = useContent().contact, { isAdmin } = useAdmin();
  const RESUME_URL = assetUrl(c.resume, RESUME);
  const logout = () => signOutAdmin().catch(() => {});
  return (
    <section className="ct-section has-sbg" id="contact" aria-label="Contact">
      <SectionBackground variant="plain"><InteractiveField kind="rings" /></SectionBackground>
      <h2 className="ct-title">{c.title}</h2>

      <div className="ct-pw">
        <img className="ct-paper-img" src={assetUrl(c.paper, PAPER)} alt="" draggable="false" />
        <div className="ct-body">
          <div className="ct-btns">
            <a className="ct-btn ct-b1" href={`mailto:${c.email}`}>{c.emailLabel}</a>
            <a className="ct-btn ct-b2" href={RESUME_URL} download={c.resumeName || 'Resume.pdf'} {...(/^https?:/.test(RESUME_URL) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{c.resumeLabel}</a>
          </div>
          <div className="ct-soc">
            <a href={c.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
              <svg viewBox="0 0 24 24" {...ICON} aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".6" fill="currentColor" /></svg>
            </a>
            <a href={c.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4V21H3zM9.5 9.75h3.8v1.6h.06c.53-1 1.84-2 3.8-2 4.06 0 4.84 2.67 4.84 6.14V21h-4v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V21h-4z" /></svg>
            </a>
            <a href={c.youtube} target="_blank" rel="noopener noreferrer" aria-label="YouTube">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.3 5 12 5 12 5s-6.3 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2C2 8.76 2 12 2 12s0 3.24.4 4.8a2.5 2.5 0 0 0 1.76 1.77C5.7 19 12 19 12 19s6.3 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77C22 15.24 22 12 22 12s0-3.24-.4-4.8zM10 15V9l5.2 3z" /></svg>
            </a>
            <a href="#/admin" aria-label="Admin login" title="Admin login">
              <svg viewBox="0 0 24 24" {...ICON} aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9.5 12l2 2 3.5-4" /></svg>
            </a>
          </div>
          {isAdmin && (
            <div className="ct-admin">
              <a className="ct-btn ct-b1" href="#/admin">UPDATE</a>
              <button type="button" className="ct-btn ct-b2" onClick={logout}>LOGOUT</button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}