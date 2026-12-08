import { useEffect } from 'react';
import Navbar from './components/Navbar/Navbar.jsx';
import Hero from './sections/Hero/Hero.jsx';
import LongForm from './sections/LongForm/LongForm.jsx';
import Shorts from './sections/Shorts/Shorts.jsx';
import Thumbnails from './sections/Thumbnails/Thumbnails.jsx';
import workReveal from './hooks/workReveal.js';
import navbar from './hooks/navbar.js';
import fitEditorText from './hooks/fitEditorText.js';
import rulerScrollbar from './hooks/rulerScrollbar.js';
import VFX from './sections/VFX/VFX.jsx';
import About from './sections/About/About.jsx';
import Skills from './sections/Skills/Skills.jsx';
import Contact from './sections/Contact/Contact.jsx';
import DotField from './components/Common/DotField.jsx';
import { useContent } from './lib/content.js';

export default function App() {
  const bg = useContent().home.bgImage;
  // Original page behaviours (file animation, hover reveal, rope navbar, EDITOR fit, ruler scrollbar)
  useEffect(() => {
    workReveal();
    navbar();
    fitEditorText();
    rulerScrollbar();
  }, []);

  return (
    <>
      <Navbar />
      <div className="home-bg" id="home" style={bg && bg.url ? { backgroundImage: `url("${bg.url}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
        <DotField />
        <Hero />
      </div>
      <LongForm />
      <Shorts />
      <Thumbnails />
      <VFX />
      <About />
      <Skills />
      <Contact />
      <canvas id="ruler" aria-hidden="true"></canvas>
    </>
  );
}