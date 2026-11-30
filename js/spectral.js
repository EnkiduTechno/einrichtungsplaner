/* Spectral approximation for the swatch card: how a paint colour looks under lights with different spectra.
   - colour matching functions: analytic fit of CIE 1931 2° (Wyman, Sloan & Shirley 2013)
   - paint reflectance from its sRGB value: smoothest spectrum that reproduces the colour (Burns' least-slope method)
   - lights: blackbody (bulbs, sun, sky, approximated) and modelled white LEDs (blue chip + phosphors) at Ra 80 / Ra 95
   The differences between lights are approximations; real lamps and paints vary. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const C = () => RP.color;

const WL = []; for (let l = 380; l <= 730; l += 10) WL.push(l);
const N = WL.length;
const g = (l, mu, s1, s2) => { const s = l < mu ? s1 : s2; return Math.exp(-0.5 * ((l - mu) / s) ** 2); };
const CMF = [
  WL.map(l => 1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2)),
  WL.map(l => 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1)),
  WL.map(l => 1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8))
];
const XYZ_TO_SRGB = [3.2404542, -1.5371385, -0.4985314, -0.9692660, 1.8760108, 0.0415560, 0.0556434, -0.2040259, 1.0572252];
const mul3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

function planck(K) { return WL.map(l => { const m = l * 1e-9; return 1 / (m ** 5 * (Math.exp(1.4388e-2 / (m * K)) - 1)); }); }
const norm = spd => { const m = Math.max(...spd); return spd.map(v => v / m); };
/* XYZ of light reflected by `refl` under `spd`, scaled so a perfect white has Y = 1 */
function xyz(refl, spd) {
  let yw = 0; for (let i = 0; i < N; i++) yw += spd[i] * CMF[1][i];
  const o = [0, 0, 0]; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) o[c] += refl[i] * spd[i] * CMF[c][i];
  return o.map(v => v / (yw || 1));
}
const xyOf = spd => { const w = xyz(WL.map(() => 1), spd), s = w[0] + w[1] + w[2]; return [w[0] / s, w[1] / s]; };

/* white LED: blue chip plus phosphor(s), mixed to sit on the blackbody line at K */
const ledCache = {};
function led(K, ra) {
  const key = K + '/' + ra; if (ledCache[key]) return ledCache[key];
  const blue = WL.map(l => g(l, 450, 10, 12));
  const ph = ra >= 90 ? WL.map(l => 0.85 * g(l, 545, 38, 42)) : WL.map(l => g(l, 565, 42, 52));
  const red = ra >= 90 ? WL.map(l => g(l, 635, 24, 32)) : WL.map(l => g(l, 610, 16, 20));
  const target = C().planckXY(K);
  const make = (b, r) => WL.map((_, i) => b * blue[i] + ph[i] + r * red[i]);
  const err = (b, r) => { const p = xyOf(make(b, r)); return (p[0] - target[0]) ** 2 + (p[1] - target[1]) ** 2; };
  let best = { b: 0.3, r: 0.3, e: Infinity };
  const rmax = ra >= 90 ? 3 : 0.6;
  for (let i = 0; i <= 40; i++) for (let j = 0; j <= 30; j++) { const b = 0.005 * Math.pow(400, i / 40), r = rmax * j / 30, e = err(b, r); if (e < best.e) best = { b, r, e }; }
  for (let step = 0.25; step > 1e-4; step /= 2) {
    let moved = true;
    while (moved) { moved = false; for (const [db, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = best.b * (1 + db * step), r = Math.max(0, best.r + dr * step * rmax / 4), e = err(b, r); if (e < best.e) { best = { b, r, e }; moved = true; } } }
  }
  return (ledCache[key] = norm(make(best.b, best.r)));
}

/* reference illuminant for turning sRGB into a reflectance (≈ D65) */
const REF = planck(6504);
let B = null;   // 36 × 3: reflectance = B · linear rgb
function solve(A, b) {   // Gaussian elimination with partial pivoting; A n×n, b n×k
  const n = A.length, k = b[0].length, M = A.map((row, i) => row.concat(b[i]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; if (!f) continue; for (let j = c; j < n + k; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map((row, i) => row.slice(n).map(v => v / M[i][i]));
}
function basis() {
  if (B) return B;
  let yw = 0; for (let i = 0; i < N; i++) yw += REF[i] * CMF[1][i];
  const T = [0, 1, 2].map(r => WL.map((_, i) => { const x = [CMF[0][i], CMF[1][i], CMF[2][i]].map(v => v * REF[i] / yw); return XYZ_TO_SRGB[r * 3] * x[0] + XYZ_TO_SRGB[r * 3 + 1] * x[1] + XYZ_TO_SRGB[r * 3 + 2] * x[2]; }));
  T.forEach(row => { const s = row.reduce((a, v) => a + v, 0); for (let i = 0; i < N; i++) row[i] /= s; });   // flat spectrum ↔ white
  const size = N + 3, A = Array.from({ length: size }, () => new Array(size).fill(0));
  for (let i = 0; i < N - 1; i++) { A[i][i] += 2; A[i + 1][i + 1] += 2; A[i][i + 1] -= 2; A[i + 1][i] -= 2; }
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { A[N + r][i] = T[r][i]; A[i][N + r] = T[r][i]; }
  const rhs = Array.from({ length: size }, (_, i) => i < N ? [0, 0, 0] : [0, 1, 2].map(c => c === i - N ? 1 : 0));
  const X = solve(A, rhs);
  return (B = X.slice(0, N));
}
function reflectance(lin) { const b = basis(); return b.map(r => Math.min(1, Math.max(0, r[0] * lin[0] + r[1] * lin[1] + r[2] * lin[2]))); }

/* linear sRGB of a paint under a light, seen by an eye adapted to that light with degree D (1 = fully) */
function render(lin, spd, D) {
  const rgb = mul3(XYZ_TO_SRGB, xyz(reflectance(lin), spd)), white = mul3(XYZ_TO_SRGB, xyz(WL.map(() => 1), spd));
  const flat = mul3(XYZ_TO_SRGB, xyz(WL.map(() => 1), REF));   // the reference white, mapped to exactly 1
  const m = C().adaptMatrix(white, D == null ? 0.9 : D), ref = C().mul3(C().adaptMatrix(flat, 1), flat);
  return C().mul3(m, rgb).map((v, i) => Math.min(1, Math.max(0, v / ref[i])));
}
const LIGHTS = {
  ref: { name: 'Tageslicht (Vergleich)', spd: REF },
  bulb: { name: 'Glühbirne 2700 K', spd: norm(planck(2700)) },
  led80: { name: 'LED 2700 K, Ra 80', spd: led(2700, 80) },
  led95: { name: 'LED 2700 K, Ra 95', spd: led(2700, 95) },
  led4000: { name: 'LED 4000 K, Ra 80', spd: led(4000, 80) },
  evening: { name: 'Abendsonne (ca. 3000 K)', spd: norm(planck(3000)) },
  north: { name: 'Nordlicht, Himmel (ca. 9000 K)', spd: norm(planck(9000)) }
};
/* perceived difference (OKLab distance × 100; about 2 is just noticeable) */
function deltaE(h1, h2) {
  const lab = h => { const o = C().oklch(h); return [o.L, o.C * Math.cos(o.h * Math.PI / 180), o.C * Math.sin(o.h * Math.PI / 180)]; };
  const a = lab(h1), b = lab(h2); return 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

RP.spectral = { WL, CMF, planck, led, reflectance, render, LIGHTS, deltaE, xyOf };
})(typeof window !== 'undefined' ? window : globalThis);
