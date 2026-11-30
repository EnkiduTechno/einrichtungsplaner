/* Colour maths: sRGB, light colour from a colour temperature, chromatic adaptation (CAT16), reflectance.
   All "linear" colours are linear sRGB (Rec.709 primaries, D65 white). */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});

const clamp01 = v => Math.max(0, Math.min(1, v));
const toLinear = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const toSrgb = c => c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
const isHex = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);

function hexToSrgb(hex) {
  const n = parseInt(String(hex).slice(1, 7), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
const srgbToHex = rgb => '#' + rgb.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
const hexToLinear = hex => hexToSrgb(hex).map(toLinear);
const linearToHex = lin => srgbToHex(lin.map(v => toSrgb(clamp01(v))));
/* '#abc' → '#aabbcc', 'AABBCC' → '#aabbcc'; anything else → null */
function normHex(h) {
  if (typeof h !== 'string') return null;
  let s = h.trim().toLowerCase(); if (!s.startsWith('#')) s = '#' + s;
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return /^#[0-9a-f]{6}$/.test(s) ? s : null;
}

const luminance = lin => 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
/* light reflectance value (Hellbezugswert), 0 = black, 100 = perfect white */
const lrv = hex => luminance(hexToLinear(hex)) * 100;

/* ---- 3 × 3 matrices, row-major arrays of 9 ---- */
const mul3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
function mulM(a, b) { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]); return o; }
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = -(d * i - f * g), Cc = d * h - e * g, det = a * A + b * B + c * Cc;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, Cc / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
const SRGB_TO_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.0721750, 0.0193339, 0.1191920, 0.9503041];
const XYZ_TO_SRGB = inv3(SRGB_TO_XYZ);
const M16 = [0.401288, 0.650173, -0.051461, -0.250268, 1.204414, 0.045854, -0.002079, 0.048952, 0.953127];
const M16_INV = inv3(M16);

/* ---- colour temperature ---- */
/* Planckian locus, Kim et al. 2002 (1667–25000 K) */
function planckXY(K) {
  const T = Math.max(1667, Math.min(25000, K)), T2 = T * T, T3 = T2 * T;
  const x = T <= 4000 ? -0.2661239e9 / T3 - 0.2343589e6 / T2 + 0.8776956e3 / T + 0.179910
    : -3.0258469e9 / T3 + 2.1070379e6 / T2 + 0.2226347e3 / T + 0.240390;
  const x2 = x * x, x3 = x2 * x;
  const y = T <= 2222 ? -1.1063814 * x3 - 1.34811020 * x2 + 2.18555832 * x - 0.20219683
    : T <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867
    : 3.0817580 * x3 - 5.87338670 * x2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}
/* CIE daylight locus (4000–25000 K); below 4000 K daylight is close to the Planckian locus */
function daylightXY(K) {
  if (K < 4000) return planckXY(K);
  const T = Math.min(25000, K), T2 = T * T, T3 = T2 * T;
  const x = T <= 7000 ? -4.6070e9 / T3 + 2.9678e6 / T2 + 0.09911e3 / T + 0.244063 : -2.0064e9 / T3 + 1.9018e6 / T2 + 0.24748e3 / T + 0.237040;
  return [x, -3.0 * x * x + 2.870 * x - 0.275];
}
/* chromaticity → linear sRGB with luminance 1 (out-of-gamut parts clipped, then renormalised) */
function xyToLinear(xy) {
  const [x, y] = xy, XYZ = [x / y, 1, (1 - x - y) / y];
  const rgb = mul3(XYZ_TO_SRGB, XYZ).map(v => Math.max(0, v));
  const Y = luminance(rgb) || 1;
  return rgb.map(v => v / Y);
}
/* kind: 'planck' for bulbs and LEDs, 'daylight' for sky and sun */
const kelvinToLinear = (K, kind) => xyToLinear(kind === 'daylight' ? daylightXY(K) : planckXY(K));

/* CAT16: matrix (linear sRGB → linear sRGB) that adapts colours seen under `whiteLin` towards D65, with degree D (0 = none, 1 = full) */
function adaptMatrix(whiteLin, D) {
  const Wy = luminance(whiteLin) || 1, w = whiteLin.map(v => v / Wy);
  const Rw = mul3(M16, mul3(SRGB_TO_XYZ, w)), Rr = mul3(M16, mul3(SRGB_TO_XYZ, [1, 1, 1]));
  const g = Rw.map((v, i) => D * (Rr[i] / (Math.abs(v) < 1e-9 ? 1e-9 : v)) + 1 - D);
  const diag = [g[0], 0, 0, 0, g[1], 0, 0, 0, g[2]];
  return mulM(XYZ_TO_SRGB, mulM(M16_INV, mulM(diag, mulM(M16, SRGB_TO_XYZ))));
}

/* ---- perceptual helpers (OKLab) ---- */
function oklch(hex) {
  const [r, g, b] = hexToLinear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180 / Math.PI) + 360) % 360 };
}
const FAMILIES = { weiss: 'Weiß', grau: 'Grau', beige: 'Beige', braun: 'Braun', gelb: 'Gelb', orange: 'Orange', rot: 'Rot', rosa: 'Rosa', lila: 'Lila', blau: 'Blau', tuerkis: 'Türkis', gruen: 'Grün' };
function hueFamily(hex) {
  const { L, C, h } = oklch(hex);
  if (C < 0.015) return L > 0.9 ? 'weiss' : 'grau';
  const warm = h >= 30 && h < 110;
  if (warm && C < 0.075) return L > 0.92 && C < 0.03 ? 'weiss' : L >= 0.62 ? 'beige' : 'braun';
  if (warm && L < 0.55 && C < 0.14) return 'braun';
  if (h < 45 || h >= 350) return L > 0.78 && C < 0.13 ? 'rosa' : 'rot';
  if (h < 75) return 'orange';
  if (h < 115) return 'gelb';
  if (h < 175) return 'gruen';
  if (h < 225) return 'tuerkis';
  if (h < 290) return 'blau';
  if (h < 330) return 'lila';
  return 'rosa';
}

RP.color = { clamp01, toLinear, toSrgb, isHex, normHex, hexToSrgb, srgbToHex, hexToLinear, linearToHex, luminance, lrv, mul3, mulM, inv3,
  planckXY, daylightXY, xyToLinear, kelvinToLinear, adaptMatrix, oklch, hueFamily, FAMILIES };
})(typeof window !== 'undefined' ? window : globalThis);
