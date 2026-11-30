/* PAX-style wardrobe configuration: frames side by side, fronts, interior parts.
   Sizes follow IKEA's PAX/KOMPLEMENT system (frames 50/75/100 × 35/58 × 201/236; hinged doors 50 and 25 cm wide;
   sliding pairs 150 or 200 cm). This project is not connected to IKEA. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const U = () => RP.util;

const WIDTHS = [50, 75, 100], DEPTHS = [58, 35], HEIGHTS = [236, 201];
const FRONTS = ['hinged', 'sliding', 'open'], STYLES = ['glatt', 'rahmen', 'rillen', 'spiegel', 'glas'];
const STYLE_NAMES = { glatt: 'Glatt', rahmen: 'Rahmen (Landhaus)', rillen: 'Rillen', spiegel: 'Spiegel', glas: 'Glas mit Rahmen' };
/* interior parts: height they take (cm) */
const PART = { shelf: { h: 2, name: 'Boden' }, rail: { h: 4, name: 'Kleiderstange' }, drawer: { h: 16, name: 'Schublade' }, basket: { h: 16, name: 'Drahtkorb' }, shoe: { h: 10, name: 'Schuhauszug' }, trouser: { h: 10, name: 'Hosenauszug' } };
const T = 1.6, MAX_SECTIONS = 8, MAX_PARTS = 14;

function defaultParts(w, h) {
  if (w === 50) { const out = []; for (let z = 40; z < h - 20; z += 40) out.push({ t: 'shelf', z }); return out; }
  if (w === 75) return [{ t: 'shoe', z: 8 }, { t: 'rail', z: h - 46 }, { t: 'shelf', z: h - 36 }];
  return [{ t: 'drawer', z: 3 }, { t: 'drawer', z: 20 }, { t: 'shelf', z: 40 }, { t: 'rail', z: h - 46 }, { t: 'shelf', z: h - 36 }];
}
function normParts(list, h, d) {
  const top = h - 2 * T - 1;
  let parts = (Array.isArray(list) ? list : []).filter(p => p && PART[p.t] && !(p.t === 'trouser' && d < 58))
    .map(p => ({ t: p.t, z: U().clamp(U().num(p.z, 40), 0, top - PART[p.t].h) })).sort((a, b) => a.z - b.z).slice(0, MAX_PARTS);
  const out = [];
  parts.forEach(p => { const prev = out[out.length - 1], z = prev ? Math.max(p.z, prev.z + PART[prev.t].h) : p.z; if (z + PART[p.t].h <= top) out.push({ t: p.t, z: Math.round(z * 10) / 10 }); });
  return out;
}
function norm(c) {
  c = c && typeof c === 'object' ? c : {};
  const h = HEIGHTS.includes(+c.h) ? +c.h : 236, d = DEPTHS.includes(+c.d) ? +c.d : 58;
  const snapW = v => WIDTHS.reduce((b, w) => Math.abs(w - v) < Math.abs(b - v) ? w : b, 100);
  let sections = (Array.isArray(c.sections) ? c.sections : []).filter(s => s && Number.isFinite(+s.w) && +s.w > 0).slice(0, MAX_SECTIONS)
    .map(s => { const w = snapW(+s.w); return { w, parts: normParts(Array.isArray(s.parts) ? s.parts : defaultParts(w, h), h, d) }; });
  if (!sections.length) sections = [100, 100].map(w => ({ w, parts: normParts(defaultParts(w, h), h, d) }));
  const o = { h, d, sections, front: FRONTS.includes(c.front) ? c.front : 'hinged', style: STYLES.includes(c.style) ? c.style : 'glatt', open: !!c.open };
  if (o.front === 'sliding' && !slidingOK(o)) o.front = 'hinged';
  return o;
}
const width = c => c.sections.reduce((s, x) => s + x.w, 0);
const slidingOK = c => (width(c) === 150 || width(c) === 200) && c.d === 58;
const depth = c => c.d + (c.front === 'hinged' ? 2 : c.front === 'sliding' ? 8 : 0);
/* doors from the left edge: { x0, w, h, hinge: 'left'|'right'|'slide', layer } */
function doors(c) {
  const dh = c.h === 236 ? 229 : 195, W = width(c), out = [];
  if (c.front === 'open') return out;
  if (c.front === 'sliding') return [{ x0: 0, w: W / 2, h: dh, hinge: 'slide', layer: 0 }, { x0: W / 2, w: W / 2, h: dh, hinge: 'slide', layer: 1 }];
  let x = 0;
  c.sections.forEach(s => {
    const ws = s.w === 100 ? [50, 50] : s.w === 75 ? [50, 25] : [50];
    ws.forEach((w, i) => { out.push({ x0: x, w, h: dh, hinge: ws.length === 2 ? (i === 0 ? 'left' : 'right') : (x + w / 2 < W / 2 ? 'left' : 'right') }); x += w; });
  });
  return out;
}
/* ceiling height needed to tip the frame upright after assembling it lying down */
const REAL_H = { 236: 236.4, 201: 201.2 };
const tipHeight = c => Math.sqrt(REAL_H[c.h] ** 2 + c.d * c.d) + 1;

RP.pax = { REAL_H, WIDTHS, DEPTHS, HEIGHTS, FRONTS, STYLES, STYLE_NAMES, PART, T, norm, normParts, defaultParts, width, depth, doors, slidingOK, tipHeight };
})(typeof window !== 'undefined' ? window : globalThis);
