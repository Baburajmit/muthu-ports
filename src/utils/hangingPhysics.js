// Small rigid-body + rope physics for cards hanging from strings (no dependencies).
// Units: px, seconds, unit mass. Gravity is real-world g at ~1000 px per metre.
export const G = 9800;
const K_ROPE = 620, C_ROPE = 14;      // rope spring (only pulls) and its damping
const CV = 0.45, CA = 1.5;            // air drag on motion / rotation
const KD = 2200, CD = 66;             // soft constraint that holds the card to the pointer while dragging
export const AY = -64;                 // the string is tied this far above the stage top, i.e. up under the separator line (the host clips it there)
const KT = 7, CT = 1.1;               // torsion of the twisted string (spin about the vertical axis)

export function createBody(c) {
  const hh = c.h / 2;
  return {
    w: c.w, h: c.h, hh, I: (c.w * c.w + c.h * c.h) / 12,
    ax: c.x, ay: AY, L: c.top - AY - G / K_ROPE,          // rest length so the card hangs exactly at its layout position
    cx: c.x, cy: c.top + hh, th: 0, vx: 0, vy: 0, om: 0,   // centre, tilt (z), velocities
    ph: 0, wph: 0,                                          // spin about the string (y axis)
    adx: 0, ady: 0,                                         // how far the card's dented top edge moved the string's tie-point (card space)
    grab: null, wind: c.wind ?? 0, twist: c.twist ?? 0, spin: c.spin ?? 0, seed: c.seed ?? 0,
  };
}

function sub(b, dt, t, windAmp) {
  const s = Math.sin(b.th), c = Math.cos(b.th), hh = b.hh;
  const lx = b.adx * Math.cos(b.ph), ly = -hh + b.ady;     // tie-point in card space (follows the dented top edge)
  const rx = lx * c - ly * s, ry = lx * s + ly * c;        // attachment point relative to the centre
  const px = b.cx + rx, py = b.cy + ry;
  const pvx = b.vx - b.om * ry, pvy = b.vy + b.om * rx;
  let fx = 0, fy = G, tq = 0;

  // rope: tension only, never pushes
  const dx = px - b.ax, dyy = py - b.ay, d = Math.hypot(dx, dyy) || 1e-6, ux = dx / d, uy = dyy / d, st = d - b.L;
  if (st > 0) {
    const T = Math.max(0, K_ROPE * st + C_ROPE * (pvx * ux + pvy * uy));
    fx -= T * ux; fy -= T * uy; tq += rx * -T * uy - ry * -T * ux;
  }
  // wind: slow, uncorrelated gusts (sum of incommensurate waves) + a little twist
  let tw = 0;
  if (windAmp && b.wind) {
    const p = b.seed, g = (Math.sin(0.31 * t + p) + 0.6 * Math.sin(0.77 * t + 2 * p) + 0.4 * Math.sin(1.3 * t + 3 * p)) / 2;
    const wf = windAmp * b.wind * g;
    fx += wf; tq += wf * hh * 0.35;
    tw = windAmp / 420 * b.twist * (Math.sin(0.43 * t + p) + 0.5 * Math.sin(0.9 * t + 1.7 * p));
  }
  fx -= CV * b.vx; fy -= CV * b.vy;
  // pointer grab
  if (b.grab) {
    const gx = b.grab.lx, gy = b.grab.ly, rgx = gx * c - gy * s, rgy = gx * s + gy * c;
    const gvx = b.vx - b.om * rgy, gvy = b.vy + b.om * rgx;
    const Fx = KD * (b.grab.tx - (b.cx + rgx)) - CD * gvx, Fy = KD * (b.grab.ty - (b.cy + rgy)) - CD * gvy;
    fx += Fx; fy += Fy; tq += rgx * Fy - rgy * Fx;
  }
  b.vx += fx * dt; b.vy += fy * dt; b.om += (tq / b.I - CA * b.om) * dt;
  b.cx += b.vx * dt; b.cy += b.vy * dt; b.th += b.om * dt;
  if (b.spin && (b.pause || b.grab)) {                     // hovered or held: stop turning and settle face-on (nearest front / back)
    const face = Math.round(b.ph / Math.PI) * Math.PI;
    b.wph += (-14 * (b.ph - face) - 7 * b.wph) * dt;
  } else if (b.spin) {                                     // background cards keep turning, slowly and unevenly
    const target = b.spin * (1 + 0.3 * Math.sin(0.23 * t + b.seed));
    b.wph += 1.2 * (target - b.wph) * dt;
  } else b.wph += (-KT * b.ph - CT * b.wph + tw) * dt;   // main card: twisted string unwinds with momentum
  b.ph += b.wph * dt;
}

export function step(b, dt, t, windAmp) {
  const n = b.grab ? 6 : 1;                                // the stiff pointer spring needs a finer time step while a card is held (it was unstable and spun the card)
  for (let i = 0; i < n; i++) sub(b, dt / n, t, windAmp);
  if (b.grab) { b.om = Math.max(-14, Math.min(14, b.om)); b.th = Math.max(-1.35, Math.min(1.35, b.th)); }
}

// where the string meets the card + the rope's current stretch
export function attach(b) {
  const lx = b.adx * Math.cos(b.ph), ly = -b.hh + b.ady, c = Math.cos(b.th), s = Math.sin(b.th);
  const px = b.cx + lx * c - ly * s, py = b.cy + lx * s + ly * c;
  return { px, py, d: Math.hypot(px - b.ax, py - b.ay) };
}

// rope as an SVG path: straight when taut, bowing sideways when slack (card rising after a release)
export function ropePath(b, side) {
  const { px, py, d } = attach(b), slack = b.L - d, ay = b.ay, dy = py - ay;
  const UP = 400, x0 = b.ax - (px - b.ax) * UP / Math.max(dy, 100); // carry the string on above the stage; the host clips it at the separator line
  if (slack <= 0.5) return [`M${x0} ${ay - UP}L${b.ax} ${ay}L${px} ${py}`, Math.max(0.55, Math.sqrt(b.L / d))];
  const sag = Math.min(70, Math.sqrt((3 * d * slack) / 8)) * 2, mx = (b.ax + px) / 2, my = (ay + py) / 2, nx = dy / d, ny = -(px - b.ax) / d;
  return [`M${x0} ${ay - UP}L${b.ax} ${ay}Q${mx + nx * sag * side} ${my + ny * sag * side} ${px} ${py}`, 1];
}

// image of the point (x, y) of a W x H rect after it is warped onto quad q
export function quadPoint(q, W, H, x, y) {
  const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (dx3 || dy3) { const den = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den; }
  const u = x / W, v = y / H, w = g * u + h * v + 1;
  return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w];
}

// unit square -> quad, then scaled to a W x H element => CSS matrix3d (used for the soft corner dents)
export function quadMatrix(q, W, H) {
  const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (dx3 || dy3) { const den = dx1 * dy2 - dx2 * dy1; g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den; }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return `matrix3d(${a / W},${d / W},0,${g / W},${b / H},${e / H},0,${h / H},0,0,1,0,${x0},${y0},0,1)`;
}