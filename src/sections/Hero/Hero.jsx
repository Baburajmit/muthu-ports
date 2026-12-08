import { useEffect, useRef, useState } from "react";
import heroBase from "../../assets/images/hero/hero-base.webp";
import heroReveal from "../../assets/images/hero/hero-reveal.webp";
import { DEFAULTS, assetUrl, useContent } from "../../lib/content.js";
import "./Hero.css";

// An orange dot sweeps across to reveal each role, holds, then sweeps back to wipe it before the next one.
function RoleText({ ROLES }) {
    const [i, setI] = useState(0);
    return (
        <p className="hero-role" aria-label={ROLES.join(", ")}>
            <span className="role" key={i} aria-hidden="true">
                <span className="role-text" onAnimationEnd={() => setI((n) => (n + 1) % ROLES.length)}>{ROLES[i]}</span>
                <span className="role-dot" />
            </span>
        </p>
    );
}

export default function Hero() {
  const c = useContent().home;
  const NAME = (c.name || "").trim() || DEFAULTS.home.name;
  const roles = (c.roles || []).map((r) => String(r).trim()).filter(Boolean);
  const ROLES = roles.length ? roles : DEFAULTS.home.roles;
  const hoverRef = useRef(null);
  const imgRef = useRef(null);
  const nameRef = useRef(null);
  const ballRef = useRef(null);

  useEffect(() => {
    const box = hoverRef.current, img = imgRef.current;
    const nameEl = nameRef.current, ball = ballRef.current;
    const letters = [...nameEl.querySelectorAll(".ltr")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dead = false, layer = null;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));

    const showAll = () => {
      img.classList.remove("pre-reveal");
      letters.forEach((l) => l.classList.add("on"));
      ball.style.display = "none";
    };
    if (reduce) { showAll(); return; }

    // reset (safe for React StrictMode double-run)
    img.classList.add("pre-reveal");
    letters.forEach((l) => l.classList.remove("on"));
    ball.style.display = "";
    ball.style.opacity = 0;

    /* ---------- 2. NAME: bouncing ball ---------- */
    const hopFrames = (a, b, h) => {
      const N = 12, f = [];
      for (let k = 0; k <= N; k++) {
        const t = k / N;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t - 4 * h * t * (1 - t); // parabola
        const sq = k === 0 || k === N ? "scale(1.3,.7)" : "scale(1,1)"; // squash on contact
        f.push({ transform: `translate(${x}px, ${y}px) ${sq}` });
      }
      return f;
    };

    const runName = async () => {
      if (dead) return;
      const pts = letters.map((l) => ({
        x: l.offsetLeft + l.offsetWidth / 2 - 5,
        y: l.offsetTop + l.offsetHeight * 0.85 - 10,
      }));
      ball.style.transform = `translate(${pts[0].x}px, ${pts[0].y}px)`;
      ball.style.opacity = 1;
      let prev = pts[0];
      try {
        for (let i = 0; i < letters.length; i++) {
          await ball.animate(hopFrames(prev, pts[i], i === 0 ? 40 : 24), {
            duration: i === 0 ? 460 : 240,
            easing: "linear",
            fill: "forwards",
          }).finished;
          if (dead) return;
          letters[i].classList.add("on"); // reveal exactly on landing
          prev = pts[i];
        }
        await ball.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished;
        ball.style.display = "none";
      } catch (e) { /* cancelled */ }
    };

    /* ---------- 1. IMAGE: pixel-mosaic glitch reveal ---------- */
    const runImage = () => {
      if (dead) return;
      const w = img.offsetWidth, h = img.offsetHeight;
      if (!w || !h) { showAll(); return; }
      const cols = w < 500 ? 10 : 16;
      const s = w / cols;
      const rows = Math.ceil(h / s);
      const src = img.currentSrc || img.src;

      layer = document.createElement("div");
      layer.className = "px-layer";
      Object.assign(layer.style, {
        left: img.offsetLeft + "px", top: img.offsetTop + "px",
        width: w + "px", height: h + "px",
        gridTemplateColumns: `repeat(${cols}, ${s}px)`,
        gridTemplateRows: `repeat(${rows}, ${s}px)`,
      });
      const frag = document.createDocumentFragment();
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = document.createElement("div");
          t.className = "px-tile" + (Math.random() < 0.12 ? " g" : "");
          t.style.backgroundImage = `url("${src}")`;
          t.style.backgroundSize = `${w}px ${h}px`;
          t.style.backgroundPosition = `${-c * s}px ${-r * s}px`;
          t.style.animationDelay = Math.round(((c + r) / (cols + rows)) * 500 + Math.random() * 450) + "ms";
          frag.appendChild(t);
        }
      }
      layer.appendChild(frag);
      box.appendChild(layer);

      later(() => {
        img.classList.remove("pre-reveal");      // original image fades in underneath
        later(() => { if (layer) { layer.remove(); layer = null; } }, 350);
      }, 1450);
    };

    const start = () => later(runImage, 400); // after bg text begins fading in
    // the name no longer waits for the picture: it starts as soon as the font is ready (at most ~0.6 s), so it begins at once on first load
    const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 600))]) : Promise.resolve();
    fontsReady.then(() => { if (!dead) later(runName, 120); });
    if (img.complete) start(); else img.addEventListener("load", start, { once: true });

    return () => {
      dead = true;
      timers.forEach(clearTimeout);
      ball.getAnimations().forEach((a) => a.cancel());
      if (layer) layer.remove();
    };
  }, []);

  return (
    <>
    <section className="hero-section">
        
        {/* GIANT BACKGROUND TEXT (single) */}
        <div className="editor-text-stack" aria-hidden="true">
            <div className="hero-bg-text">{(c.bgText || "").trim() || DEFAULTS.home.bgText}</div>
        </div>

        <div className="hero-image-side">
            <div className="image-stage" id="imageStage">
                {/* HOVER REVEAL CONTAINER */}
                <div className="hover-container" id="hoverArea" ref={hoverRef}>
                    {/* Layer 1: base image */}
                    <img ref={imgRef} className="img-base pre-reveal" src={assetUrl(c.image, heroBase)} alt="Base Image" draggable="false" />
                    {/* Layer 2: revealed layer inside masked wrapper */}
                    <div className="reveal-wrapper" id="revealWrapper">
                        <img className="img-reveal" id="revealImage" src={assetUrl(c.revealImage, heroReveal)} alt="Reveal Image" draggable="false" />
                    </div>
                </div>
            </div>
        </div>

        {/* LEFT-SIDE CONTENT */}
        <div className="hero-intro">
            <h1 className="hero-name" ref={nameRef} aria-label={NAME}>
                {NAME.split("").map((ch, i) => (
                    <span className="ltr" aria-hidden="true" key={i}>{ch}</span>
                ))}
                <span className="name-ball" ref={ballRef} aria-hidden="true"></span>
            </h1>
            <RoleText ROLES={ROLES} />
            <p className="hero-desc">{c.description}</p>
            <div className="hero-actions">
                
                <button className="btn-primary" id="viewWorkBtn" type="button" data-target={c.primaryBtn.target || "work"}>
                    <span className="btn-text">{c.primaryBtn.text}</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7 17L17 7M17 7H7M17 7V17"/>
                    </svg>
                </button>
                
                <a className="btn-secondary" href={c.secondaryBtn.href || "#contact"}>{c.secondaryBtn.text}</a>
            </div>
        </div>
    </section>
    </>
  );
}