/* Procedural floor textures drawn on a canvas. One texture covers 2 × 2 m and tiles seamlessly.
   The average colour stays at the chosen floor colour, so the light model can use that colour. */
(function (root) {
'use strict';
const RP = root.RP;
const T = () => root.THREE;
const PX = 1024, CM = PX / 200;
const cache = new Map();

function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const shade = (rgb, f) => `rgb(${rgb.map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`;

function planks(x, rgb, r, width, minL, maxL, grain) {
  const pw = width * CM, rows = Math.round(PX / pw);
  for (let j = 0; j < rows; j++) {
    const y = j * PX / rows, h = PX / rows; let xx = -r() * maxL * CM;
    while (xx < PX) {
      const len = (minL + r() * (maxL - minL)) * CM, f = 0.94 + r() * 0.12;
      const seg = (x0) => {
        x.fillStyle = shade(rgb, f); x.fillRect(x0, y, len, h);
        if (grain) for (let k = 0; k < 14; k++) { x.strokeStyle = shade(rgb, f * (0.86 + r() * 0.1)); x.globalAlpha = 0.18 + r() * 0.2; x.lineWidth = 0.6 + r() * 1.2; const gy = y + r() * h; x.beginPath(); x.moveTo(x0, gy); x.bezierCurveTo(x0 + len * 0.3, gy + (r() - 0.5) * 6, x0 + len * 0.7, gy + (r() - 0.5) * 6, x0 + len, gy + (r() - 0.5) * 3); x.stroke(); }
        x.globalAlpha = 0.55; x.fillStyle = shade(rgb, 0.55); x.fillRect(x0, y, 1.5, h); x.globalAlpha = 1;
      };
      seg(xx); if (xx + len > PX) seg(xx - PX);
      xx += len;
    }
    x.globalAlpha = 0.6; x.fillStyle = shade(rgb, 0.55); x.fillRect(0, y, PX, 1.5); x.globalAlpha = 1;
  }
}
function herringbone(x, rgb, r) {
  const L = 50 * CM, W = 10 * CM;
  const block = (bx, by, bw, bh) => {
    for (const ox of [-PX, 0, PX]) for (const oy of [-PX, 0, PX]) {
      const X0 = bx + ox, Y0 = by + oy; if (X0 > PX || Y0 > PX || X0 + bw < 0 || Y0 + bh < 0) continue;
      x.fillStyle = shade(rgb, 0.88 + r() * 0.24); x.fillRect(X0, Y0, bw, bh);
      x.strokeStyle = shade(rgb, 0.55); x.globalAlpha = 0.6; x.lineWidth = 1.5; x.strokeRect(X0 + 0.75, Y0 + 0.75, bw - 1.5, bh - 1.5); x.globalAlpha = 1;
    }
  };
  for (let s = -6; s <= 6; s++) for (let k = -40; k <= 40; k++) {
    const hx = k * W + s * L, hy = k * W - s * L;
    if (hx > PX + L || hy > PX + L || hx < -2 * L || hy < -2 * L) continue;
    block(((hx % PX) + PX) % PX, ((hy % PX) + PX) % PX, L, W);
    block((((hx + L) % PX) + PX) % PX, (((hy + W - L) % PX) + PX) % PX, W, L);
  }
}
function tiles(x, rgb, r) {
  const t = 60 * CM, n = Math.round(PX / t);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = shade(rgb, 0.96 + r() * 0.08); x.fillRect(i * PX / n, j * PX / n, PX / n, PX / n); }
  x.fillStyle = shade(rgb, 0.8);
  for (let i = 0; i < n; i++) { x.fillRect(i * PX / n, 0, 2, PX); x.fillRect(0, i * PX / n, PX, 2); }
}
function speckle(x, rgb, r, n, size, spread) {
  x.fillStyle = shade(rgb, 1); x.fillRect(0, 0, PX, PX);
  for (let i = 0; i < n; i++) { x.globalAlpha = 0.25 + r() * 0.35; x.fillStyle = shade(rgb, 1 + (r() - 0.5) * spread); const s = size * (0.5 + r()); x.fillRect(r() * PX, r() * PX, s, s); }
  x.globalAlpha = 1;
}
function mottle(x, rgb, r) {
  x.fillStyle = shade(rgb, 1); x.fillRect(0, 0, PX, PX);
  for (let i = 0; i < 260; i++) { const cx = r() * PX, cy = r() * PX, rad = 20 + r() * 90; const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rad); gr.addColorStop(0, shade(rgb, 0.9 + r() * 0.2)); gr.addColorStop(1, shade(rgb, 1).replace('rgb', 'rgba').replace(')', ',0)')); x.globalAlpha = 0.5; x.fillStyle = gr; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); }
  x.globalAlpha = 1;
}

/* THREE texture for a floor pattern in a given colour; null outside a browser */
function floor(pattern, hex) {
  if (typeof document === 'undefined' || !T()) return null;
  const key = pattern + hex; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const x = c.getContext('2d'), rgb = RP.color.hexToSrgb(hex).map(v => v * 255), r = rng(hash(key));
  if (pattern === 'planks') planks(x, rgb, r, 19, 120, 220, true);
  else if (pattern === 'wide') planks(x, rgb, r, 25, 200, 200, true);
  else if (pattern === 'herringbone') herringbone(x, rgb, r);
  else if (pattern === 'tiles') tiles(x, rgb, r);
  else if (pattern === 'carpet') speckle(x, rgb, r, 60000, 2, 0.35);
  else mottle(x, rgb, r);
  const THREE = T(), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  cache.set(key, tex); return tex;
}

/* a designed surface: base colour and its layers, 2 px per cm, at most 2048 px a side */
function design(fr, baseHex, layers) {
  if (typeof document === 'undefined' || !T()) return null;
  const W = fr.x1 - fr.x0, H = fr.y1 - fr.y0, sx = Math.min(2, 2048 / Math.max(W, 1)), sy = Math.min(2, 2048 / Math.max(H, 1));
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W * sx)); c.height = Math.max(2, Math.round(H * sy));
  const x = c.getContext('2d'), X = a => (a - fr.x0) * sx, Y = b => (fr.y1 - b) * sy;
  const path = pts => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b))); x.closePath(); };
  x.fillStyle = baseHex; x.fillRect(0, 0, c.width, c.height);
  RP.design.compile(fr, layers).forEach(cl => {
    const rgb = RP.color.hexToSrgb(cl.hex).map(v => Math.round(v * 255)).join(',');
    cl.shapes.forEach(sh => {
      if (sh.stroke) { path(sh.stroke.pts); x.strokeStyle = cl.hex; x.lineWidth = 2 * sh.stroke.w * Math.min(sx, sy); x.lineJoin = 'miter'; x.stroke(); return; }
      path(sh.poly);
      if (sh.gradient) { const gr = x.createLinearGradient(0, Y(sh.gradient.y0), 0, Y(sh.gradient.y1)); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = gr; }
      else x.fillStyle = cl.hex;
      x.fill();
    });
  });
  const THREE = T(), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

RP.textures = { floor, design };
})(typeof window !== 'undefined' ? window : globalThis);
