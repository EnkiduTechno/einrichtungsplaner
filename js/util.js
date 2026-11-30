/* Small helpers shared by every module. Classic script (no build step), also loadable in Node for tests. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => { v = typeof v === 'string' ? parseFloat(v) : +v; return Number.isFinite(v) ? v : d; };
const r1 = v => Math.round(v * 10) / 10;
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;
const norm360 = a => ((a % 360) + 360) % 360;
/* unit vector a thing at rotation `rot` faces; rot 0 faces +y (down the plan) */
const fwd = rot => [-Math.sin(rad(rot)), Math.cos(rad(rot))];
/* rotation that makes something at (x,y) face the point (tx,ty) */
const faceTo = (x, y, tx, ty) => r1(norm360(deg(Math.atan2(-(tx - x), ty - y))));
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v, d, max) => typeof v === 'string' ? v.slice(0, max || 80) : d;
const pick = (v, list, d) => list.includes(v) ? v : d;
const clone = o => JSON.parse(JSON.stringify(o));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const letter = i => i < 26 ? LETTERS[i] : LETTERS[Math.floor(i / 26) - 1] + LETTERS[i % 26];

/* ---- units. Everything is stored in centimetres; display and input follow the project setting. ---- */
const IN = 2.54;
const units = { system: 'metric' };
/* length for display: metric in cm, imperial in inches (feet-and-inches for long values) */
function fmtLen(cm, opts) {
  if (!Number.isFinite(cm)) return '—';
  if (units.system === 'imperial') {
    const inches = cm / IN;
    if (opts && opts.feet && Math.abs(inches) >= 24) { const sign = inches < 0 ? '-' : ''; let total = Math.round(Math.abs(inches)); const ft = Math.floor(total / 12); total -= ft * 12; return `${sign}${ft}′ ${total}″`; }
    return `${r1(inches)}″`;
  }
  return `${r1(cm)} cm`;
}
const lenValue = cm => units.system === 'imperial' ? Math.round(cm / IN * 100) / 100 : r1(cm);
const lenUnit = () => units.system === 'imperial' ? 'in' : 'cm';
/* accepts 120, 120cm, 1.2m, 1200mm, 47in, 47", 3'11", 3ft 11in. A bare number uses the current unit. Returns cm or null. */
function parseLen(text) {
  if (typeof text === 'number') return Number.isFinite(text) ? (units.system === 'imperial' ? text * IN : text) : null;
  let s = String(text).trim().toLowerCase().replace(/,/g, '.').replace(/[′’]/g, "'").replace(/[″”“]/g, '"');
  if (!s) return null;
  const neg = s.startsWith('-'); if (neg) s = s.slice(1).trim();
  let m = s.match(/^(\d*\.?\d+)\s*(?:'|ft|feet)\s*(?:(\d*\.?\d+)\s*(?:"|in|inch|inches)?)?$/);
  if (m) return (neg ? -1 : 1) * (parseFloat(m[1]) * 12 + (m[2] ? parseFloat(m[2]) : 0)) * IN;
  m = s.match(/^(\d*\.?\d+)\s*(mm|cm|m|in|inch|inches|")?$/);
  if (!m) return null;
  const v = parseFloat(m[1]); const u = m[2] || (units.system === 'imperial' ? 'in' : 'cm');
  const k = u === 'mm' ? 0.1 : u === 'cm' ? 1 : u === 'm' ? 100 : IN;
  return (neg ? -1 : 1) * v * k;
}
const fmtArea = cm2 => units.system === 'imperial' ? `${r1(cm2 / (IN * 12) ** 2)} ft²` : `${r1(cm2 / 10000)} m²`;
const fmtVol = cm3 => units.system === 'imperial' ? `${Math.round(cm3 / (IN * 12) ** 3)} ft³` : `${r1(cm3 / 1e6)} m³`;

RP.util = { clamp, num, r1, rad, deg, norm360, fwd, faceTo, uid, esc, str, pick, clone, letter, units, fmtLen, lenValue, lenUnit, parseLen, fmtArea, fmtVol, IN };
})(typeof window !== 'undefined' ? window : globalThis);
