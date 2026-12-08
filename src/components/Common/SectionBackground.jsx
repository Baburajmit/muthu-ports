import { memo, useEffect, useRef } from 'react';
import './SectionBackground.css';

// Decorative, CSS-first background for a section: a pattern (`variant`), optional children (canvas / svg), and a soft wave along the top edge.
// It sits behind the section's content (the section needs the `has-sbg` class) and never takes pointer events.
// Its animations only run while the section is on screen (IntersectionObserver toggles `is-active`).
function SectionBackground({ variant, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-active', e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`sbg sbg--${variant}`} aria-hidden="true"><i /><b />{children}<s className="sbg-wave" /></div>;
}

export default memo(SectionBackground);