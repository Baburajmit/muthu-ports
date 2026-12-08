# Muthuraman · Portfolio

React 18 + Vite. Lightweight 2D build (no WebGL / 3D transforms).

```
npm install
npm run dev      # development
npm run build    # production build -> dist/
```

## Structure
- `src/sections/<Name>/` – Hero, LongForm, Shorts, Thumbnails, VFX, About, Skills, Contact (each: `.jsx` + its own `.css`)
- `src/components/` – Navbar, Common (SectionBackground, NavArrow)
- `src/hooks/` – page behaviours (rope navbar, ruler scrollbar, hover reveal, EDITOR text fit)
- `src/utils/` – physics, YouTube library, adaptive quality monitor
- `src/styles/` – reset, variables, global
- `src/assets/images|videos/` – WebP images, character video. Drop thumbnails in `images/thumbnails`, VFX slides in `images/vfx`, tool logos in `images/skills`, resume PDF anywhere in `assets`.

## Performance notes
- Loops (LongForm, About, Skills physics) run only while their section is on screen; section backgrounds pause off-screen.
- Animations are transform/opacity only. `prefers-reduced-motion` is respected.
- `?perf=lite` forces the light mode; it also switches on automatically if frames stay slow.
