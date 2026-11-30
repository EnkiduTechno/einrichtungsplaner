/* Wall designs: every paintable surface in its own flat frame, and the colour layers on it.
   Frames (cm): wall → x = distance along the wall, y = height; slope → x along its wall, y = distance up the slope;
   ceiling → plan x, y. Layers are painted bottom to top over the surface's base colour.
   Pure: used by the 3D textures, the wall view, the light model and the paint estimate. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom, C = () => RP.color, U = () => RP.util;

const TYPES = {
  split_h: { name: 'Waagerechte Teilung', defaults: { z: 120, side: 'below' } },
  split_v: { name: 'Senkrechte Teilung', defaults: { a: 100, side: 'left' } },
  diagonal: { name: 'Diagonale', defaults: { a: 100, z: 120, angle: 45, side: 'below' } },
  rect: { name: 'Farbfeld', defaults: { a: 50, z: 0, w: 120, h: 140, r: 0 } },
  arch: { name: 'Rundbogen', defaults: { a: 50, z: 0, w: 120, h: 200 } },
  circle: { name: 'Kreis', defaults: { a: 100, z: 120, r: 50, half: false } },
  stripes: { name: 'Streifen', defaults: { angle: 90, w: 20, gap: 20, offset: 0 } },
  frame: { name: 'Rahmen um Fenster und Türen', defaults: { b: 12 } },
  ombre: { name: 'Farbverlauf', defaults: { z0: 0, z1: 150 } },
  topband: { name: 'Band an der Deckenkante', defaults: { h: 30 } },
  edgeband: { name: 'Band am Deckenrand', defaults: { w: 30 } }
};
const ENUM = { side: { split_h: ['below', 'above'], split_v: ['left', 'right'], diagonal: ['below', 'above'] } };
const MAX_LAYERS = 24;

function normLayer(l) {
  l = l && typeof l === 'object' ? l : {};
  const type = Object.prototype.hasOwnProperty.call(TYPES, l.type) ? l.type : 'rect';
  const o = { id: typeof l.id === 'string' && /^[\w-]{1,32}$/.test(l.id) ? l.id : U().uid(), type, paint: RP.project.normPaint(l.paint, { hex: '#9ca88c', name: 'Salbei', code: '', src: '', finish: 'matt' }) };
  Object.entries(TYPES[type].defaults).forEach(([k, d]) => {
    if (typeof d === 'number') o[k] = U().clamp(U().num(l[k], d), k === 'angle' ? -360 : -5000, k === 'angle' ? 360 : 5000);
    else if (typeof d === 'boolean') o[k] = l[k] == null ? d : !!l[k];
    else o[k] = (ENUM[k] && ENUM[k][type] || [d]).includes(l[k]) ? l[k] : d;
  });
  ['w', 'h', 'r', 'b', 'gap'].forEach(k => { if (k in o) o[k] = Math.max(0, o[k]); });
  return o;
}
const normLayers = list => (Array.isArray(list) ? list : []).slice(0, MAX_LAYERS).filter(l => l && typeof l === 'object').map(normLayer);

/* ---------------------------------------------------------------- frames */
const bbox = polys => { const pts = [].concat(...polys); return { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) }; };
function frame(P, g, id) {
  const [k, v] = String(id).split(':');
  if (k === 'wall') {
    const i = +v, w = g.walls[i]; if (!w) return null;
    const o = G().wallOutline(g, i, P.room.openings);
    const openings = P.room.openings.filter(op => op.wall === i && op.type !== 'roof' && op.type !== 'skylight').map(op => {
      const a0 = Math.max(0, op.offset), a1 = Math.min(w.len, op.offset + op.width), fromFloor = op.type === 'door' || op.type === 'openwall' || ((op.type === 'niche' || op.type === 'bay') && op.zb <= 0.5);
      return { id: op.id, type: op.type, a0, a1, zb: fromFloor ? 0 : op.zb, zt: Math.min(op.zt, o.topAt((a0 + a1) / 2)) };
    }).filter(x => x.a1 - x.a0 > 1);
    const b = bbox([o.outer]);
    return { id, kind: 'wall', wall: i, len: w.len, x0: 0, x1: w.len, y0: 0, y1: b.y1, outer: [o.outer], holes: o.holes.map(h => h.slice()), openings, top: o.profile };
  }
  if (k === 'slope') {
    const si = g.slopes.find(s => s.id === v); if (!si) return null;
    const w = si.w, f = Math.sqrt(1 + si.k * si.k);
    const map = ([x, y]) => [(x - w.x1) * w.ux + (y - w.y1) * w.uy, ((x - w.x1) * w.nx + (y - w.y1) * w.ny) * f];
    const outer = G().ceilingRegions(g, P.room.openings).filter(r => r.slopeId === v).map(r => r.poly.map(map));
    if (!outer.length) return null;
    const openings = P.room.openings.filter(op => op.type === 'roof' && op.wall === si.wall).map(op => { const ng = G().roofNiche(g, op); return ng && { id: op.id, type: 'roof', a0: ng.a0, a1: ng.a1, zb: 0, zt: ng.T[0] * f }; }).filter(Boolean);
    const b = bbox(outer), top = si.run * f;
    return { id, kind: 'slope', slope: v, x0: b.x0, x1: b.x1, y0: 0, y1: Math.max(b.y1, top), outer, holes: [], openings, top: [[b.x0, top], [b.x1, top]], f, fromPlan: (x, y) => map([x, y]), toPlan: (a, s) => [w.x1 + w.ux * a + w.nx * s / f, w.y1 + w.uy * a + w.ny * s / f] };
  }
  if (k === 'ceiling') {
    const outer = G().ceilingRegions(g, P.room.openings).filter(r => r.kind === 'flat').map(r => r.poly.map(p => p.slice()));
    if (!outer.length) return null;
    const b = bbox(outer);
    const openings = P.room.openings.filter(op => op.type === 'skylight').map(op => ({ id: op.id, type: 'skylight', a0: op.x - op.width / 2, a1: op.x + op.width / 2, zb: op.y - op.length / 2, zt: op.y + op.length / 2 }));
    return { id, kind: 'ceiling', x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, outer, holes: [], openings, top: [], room: g.pts, fromPlan: (x, y) => [x, y] };
  }
  return null;
}

/* ---------------------------------------------------------------- layers → shapes */
const rectP = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function shapes(l, fr) {
  const M = 20, X0 = fr.x0 - M, X1 = fr.x1 + M, Y0 = fr.y0 - M, Y1 = fr.y1 + M, box = rectP(X0, Y0, X1, Y1);
  const half = (poly, A, B, Cc) => poly && G().clipHalf(poly, A, B, Cc);
  switch (l.type) {
    case 'split_h': return [{ poly: l.side === 'above' ? rectP(X0, l.z, X1, Y1) : rectP(X0, Y0, X1, l.z) }].filter(s => s.poly[2][1] > s.poly[0][1]);
    case 'split_v': return [{ poly: l.side === 'right' ? rectP(l.a, Y0, X1, Y1) : rectP(X0, Y0, l.a, Y1) }].filter(s => s.poly[1][0] > s.poly[0][0]);
    case 'diagonal': {
      const t = l.angle * Math.PI / 180, nx = Math.sin(t), ny = -Math.cos(t), s = l.side === 'above' ? -1 : 1;
      const p = half(box, s * nx, s * ny, -s * (nx * l.a + ny * l.z)); return p ? [{ poly: p }] : [];
    }
    case 'rect': {
      if (l.w <= 0 || l.h <= 0) return [];
      const r = Math.min(l.r, l.w / 2, l.h / 2);
      if (r <= 0.5) return [{ poly: rectP(l.a, l.z, l.a + l.w, l.z + l.h) }];
      const pts = [], corner = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + i / 6 * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
      corner(l.a + l.w - r, l.z + r, -Math.PI / 2); corner(l.a + l.w - r, l.z + l.h - r, 0); corner(l.a + r, l.z + l.h - r, Math.PI / 2); corner(l.a + r, l.z + r, Math.PI);
      return [{ poly: pts }];
    }
    case 'arch': {
      if (l.w <= 0 || l.h <= 0) return [];
      const rr = Math.min(l.w / 2, l.h), cx = l.a + l.w / 2, cy = l.z + l.h - rr, pts = [[l.a, l.z], [l.a + l.w, l.z]];
      for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI; pts.push([cx + l.w / 2 * Math.cos(a), cy + rr * Math.sin(a)]); }
      return [{ poly: pts }];
    }
    case 'circle': {
      if (l.r <= 0) return [];
      const pts = [], n = 72;
      if (l.half) { for (let i = 0; i <= n / 2; i++) { const a = i / (n / 2) * Math.PI; pts.push([l.a + l.r * Math.cos(a), l.z + l.r * Math.sin(a)]); } }
      else for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([l.a + l.r * Math.cos(a), l.z + l.r * Math.sin(a)]); }
      return [{ poly: pts }];
    }
    case 'stripes': {
      if (l.w <= 0) return [];
      if (l.gap <= 0) return [{ poly: box }];
      const t = l.angle * Math.PI / 180, nx = -Math.sin(t), ny = Math.cos(t), period = l.w + l.gap;
      const qs = box.map(([x, y]) => nx * x + ny * y), qMin = Math.min(...qs), qMax = Math.max(...qs);
      const out = []; let k0 = Math.floor((qMin - l.offset) / period);
      for (let k = k0; k * period + l.offset < qMax && out.length < 400; k++) {
        const q0 = k * period + l.offset, p = half(half(box, nx, ny, -q0), -nx, -ny, q0 + l.w);
        if (p) out.push({ poly: p });
      }
      return out;
    }
    case 'frame': return l.b <= 0 ? [] : fr.openings.map(o => ({ poly: rectP(o.a0 - l.b, o.zb - (o.zb > 0.5 ? l.b : 0), o.a1 + l.b, o.zt + l.b) }));
    case 'ombre': return l.z0 === l.z1 ? [] : [{ poly: box, gradient: { y0: l.z0, y1: l.z1 } }];
    case 'topband': {
      if (l.h <= 0 || !fr.top.length) return [];
      const top = fr.top.map(p => [p[0], p[1] + M]).concat(fr.top.slice().reverse().map(p => [p[0], p[1] - l.h]));
      return [{ poly: [[fr.top[0][0] - M, fr.top[0][1] + M]].concat(top, [[fr.top[0][0] - M, fr.top[0][1] - l.h]]) }];
    }
    case 'edgeband': return l.w > 0 && fr.room ? [{ stroke: { pts: fr.room, w: l.w } }] : [];
  }
  return [];
}
/* layers with their shapes, ready for many lookups */
const compile = (fr, layers) => (layers || []).map(l => ({ l, hex: l.paint.hex, lin: C().hexToLinear(l.paint.hex), shapes: shapes(l, fr) }));

/* ---------------------------------------------------------------- point queries */
function distToRing(x, y, pts) { let d = Infinity; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; d = Math.min(d, G().distSeg(x, y, a[0], a[1], b[0], b[1])); } return d; }
const inside = (fr, x, y) => fr.outer.some(p => G().pip(x, y, p)) && !fr.holes.some(h => G().pip(x, y, h));
function shapeAlpha(s, x, y) {
  if (s.stroke) return G().pip(x, y, s.stroke.pts) && distToRing(x, y, s.stroke.pts) <= s.stroke.w ? 1 : 0;
  if (!G().pip(x, y, s.poly)) return 0;
  if (s.gradient) { const { y0, y1 } = s.gradient; return U().clamp((y1 - y) / (y1 - y0), 0, 1); }
  return 1;
}
/* paint weights at a point: [[hex, weight]...] summing to 1 (gradients mix two paints) */
function weightsAt(comp, baseHex, x, y) {
  let ws = [[baseHex, 1]];
  for (const c of comp) {
    let a = 0; for (const s of c.shapes) { a = Math.max(a, shapeAlpha(s, x, y)); if (a >= 1) break; }
    if (a <= 0) continue;
    ws = a >= 1 ? [[c.hex, 1]] : ws.map(([h, w]) => [h, w * (1 - a)]).concat([[c.hex, a]]);
  }
  return ws;
}
function colorAt(fr, baseHex, layers, x, y) {
  if (!fr || !inside(fr, x, y)) return null;
  const ws = weightsAt(compile(fr, layers), baseHex, x, y);
  if (ws.length === 1) return ws[0][0];
  const lin = [0, 0, 0]; ws.forEach(([h, w]) => { const c = C().hexToLinear(h); for (let i = 0; i < 3; i++) lin[i] += c[i] * w; });
  return C().linearToHex(lin);
}
/* the topmost layer under a point (for clicking a colour field), or null for the base colour */
function layerAt(fr, layers, x, y) {
  const comp = compile(fr, layers);
  for (let i = comp.length - 1; i >= 0; i--) if (comp[i].shapes.some(s => shapeAlpha(s, x, y) >= 0.5)) return comp[i].l;
  return null;
}

/* area per paint (cm²), total area and mean linear colour, on a grid */
function coverage(fr, baseHex, layers, step) {
  step = step || 5;
  const comp = compile(fr, layers), byHex = {}, sum = [0, 0, 0]; let area = 0;
  if (!fr) return { byHex, area, avgLin: C().hexToLinear(baseHex) };
  const cell = step * step;
  for (let x = fr.x0 + step / 2; x < fr.x1; x += step) for (let y = fr.y0 + step / 2; y < fr.y1; y += step) {
    if (!inside(fr, x, y)) continue;
    area += cell;
    weightsAt(comp, baseHex, x, y).forEach(([h, w]) => { byHex[h] = (byHex[h] || 0) + w * cell; const c = C().hexToLinear(h); for (let i = 0; i < 3; i++) sum[i] += c[i] * w * cell; });
  }
  return { byHex, area, avgLin: area ? sum.map(v => v / area) : C().hexToLinear(baseHex) };
}
/* masking tape: layer edges that run across the surface (not along its border), cm */
function tape(fr, layers) {
  let len = 0;
  const away = (x, y) => inside(fr, x, y) && fr.outer.every(p => distToRing(x, y, p) > 1.5) && fr.holes.every(h => distToRing(x, y, h) > 1.5);
  compile(fr, layers).forEach(c => c.shapes.forEach(s => {
    if (s.gradient) return;
    const pts = s.stroke ? s.stroke.pts : s.poly, off = s.stroke ? s.stroke.w : 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2));
      let nx = 0, ny = 0; if (off) { nx = -(b[1] - a[1]) / (L || 1); ny = (b[0] - a[0]) / (L || 1); if (!G().pip((a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny, pts)) { nx = -nx; ny = -ny; } }
      for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * t + nx * off, y = a[1] + (b[1] - a[1]) * t + ny * off; if (away(x, y)) len += L / n; }
    }
  }));
  return len;
}

/* ---------------------------------------------------------------- presets and templates */
function presets(fr) {
  const W = fr.x1 - fr.x0, mid = fr.x0 + W / 2, H = fr.y1 - fr.y0;
  const mk = (type, params) => paint => [normLayer(Object.assign({ type, paint }, params))];
  if (fr.kind === 'ceiling') return [
    { key: 'edgeband', name: 'Wandfarbe 30 cm auf die Decke', make: mk('edgeband', { w: 30 }) },
    { key: 'circle', name: 'Kreis (z. B. über dem Esstisch)', make: mk('circle', { a: mid, z: fr.y0 + H / 2, r: 60 }) },
    { key: 'rect', name: 'Farbfeld', make: mk('rect', { a: mid - 60, z: fr.y0 + H / 2 - 40, w: 120, h: 80 }) }
  ];
  const half = Math.round(Math.min(H, 260) / 2), fw = Math.min(160, Math.round(W * 0.6));
  return [
    { key: 'half', name: 'Halbe Höhe', make: mk('split_h', { z: half, side: 'below' }) },
    { key: 'sockel', name: 'Sockel bis 90 cm', make: mk('split_h', { z: 90, side: 'below' }) },
    { key: 'diag', name: 'Diagonale 45°', make: mk('diagonal', { a: mid, z: Math.round(H / 2), angle: 45, side: 'below' }) },
    { key: 'feld', name: 'Farbfeld hinter einem Möbel', make: mk('rect', { a: Math.round(mid - fw / 2), z: 0, w: fw, h: 140 }) },
    { key: 'arch', name: 'Rundbogen', make: mk('arch', { a: Math.round(mid - 60), z: 0, w: 120, h: Math.min(200, Math.round(H * 0.85)) }) },
    { key: 'sun', name: 'Halbkreis vom Boden', make: mk('circle', { a: Math.round(mid), z: 0, r: Math.min(100, Math.round(W / 3)), half: true }) },
    { key: 'stripes', name: 'Senkrechte Streifen', make: mk('stripes', { angle: 90, w: 20, gap: 20, offset: 0 }) },
    { key: 'frame', name: 'Rahmen um Fenster und Türen', make: mk('frame', { b: 12 }) },
    { key: 'ombre', name: 'Farbverlauf vom Boden', make: mk('ombre', { z0: 0, z1: Math.round(H * 0.7) }) },
    { key: 'band', name: 'Band an der Deckenkante', make: mk('topband', { h: 30 }) }
  ];
}
/* move layers made for one surface onto another: horizontal positions scale with the width, sizes stay */
function adapt(layers, from, to) {
  const s = (to.x1 - to.x0) / ((from.x1 - from.x0) || 1), X = a => to.x0 + (a - from.x0) * s;
  return layers.map(l => { const n = normLayer(Object.assign({}, l, { id: undefined })); if ('a' in n) n.a = Math.round(X(n.a) * 10) / 10; return n; });
}

/* ---------------------------------------------------------------- paint estimate */
const PACKS = [10, 5, 2.5, 1];
/* the cheapest-looking set of tins: least paint left over, then fewest tins */
function packsFor(litres) {
  let best = null;
  for (let a = 0; a <= Math.ceil(litres / 10); a++) for (let b = 0; b <= 2; b++) for (let c = 0; c <= 2; c++) for (let d = 0; d <= 3; d++) {
    const v = a * 10 + b * 5 + c * 2.5 + d, n = a + b + c + d;
    if (v + 1e-9 < litres || n === 0) continue;
    if (!best || v < best.v - 1e-9 || (Math.abs(v - best.v) < 1e-9 && n < best.n)) best = { v, n, set: [a, b, c, d] };
  }
  return best ? best.set.map((k, i) => [PACKS[i], k]).filter(([, k]) => k) : [];
}
/* the room's paintable surfaces with their frames, base paint and layers */
function surfaces(P, g) {
  const out = [];
  P.room.walls.forEach((w, i) => out.push({ id: 'wall:' + i, base: w.paint, layers: w.design }));
  P.room.slopes.forEach(s => out.push({ id: 'slope:' + s.id, base: s.paint, layers: s.design }));
  out.push({ id: 'ceiling', base: P.room.ceilPaint, layers: P.room.ceilDesign });
  return out.map(s => Object.assign(s, { fr: frame(P, g, s.id) })).filter(s => s.fr);
}
function estimate(P, g) {
  const rows = {}, calc = P.paintCalc || { mlPerM2: 120, coats: 2 }; let tapeCm = 0;
  const note = p => { if (!rows[p.hex]) rows[p.hex] = { hex: p.hex, name: p.name || p.hex, code: p.code || '', src: p.src || '', cm2: 0 }; };
  const list = surfaces(P, g);
  list.forEach(s => {
    note(s.base); (s.layers || []).forEach(l => note(l.paint));
    const cov = coverage(s.fr, s.base.hex, s.layers, 5);
    Object.entries(cov.byHex).forEach(([h, a]) => { if (rows[h]) rows[h].cm2 += a; });
    tapeCm += tape(s.fr, s.layers);
  });
  // corners and ceiling edges where two different base colours meet
  g.walls.forEach((w, i) => {
    const next = (i + 1) % g.walls.length, wp = P.room.walls[i].paint.hex;
    if (wp !== P.room.walls[next].paint.hex) tapeCm += Math.min(G().ceilAt(g, w.x2 - w.ux + w.nx, w.y2 - w.uy + w.ny), G().ceilAt(g, w.x2 + g.walls[next].ux + g.walls[next].nx, w.y2 + g.walls[next].uy + g.walls[next].ny));
    const si = g.slopes.find(x => x.wall === i), above = si ? P.room.slopes.find(x => x.id === si.id).paint.hex : P.room.ceilPaint.hex;
    if (wp !== above) tapeCm += w.len;
  });
  const colors = Object.values(rows).filter(r => r.cm2 > 1).map(r => {
    const m2 = r.cm2 / 1e4, litres = m2 * calc.mlPerM2 / 1000 * calc.coats;
    return { hex: r.hex, name: r.name, code: r.code, src: r.src, m2, litres, packs: packsFor(litres) };
  }).sort((a, b) => b.m2 - a.m2);
  return { colors, tapeM: tapeCm / 100, calc };
}

/* base paint and layers of a surface id */
function layersOf(P, id) {
  const [k, v] = String(id).split(':'), R = P.room;
  if (k === 'wall' && R.walls[+v]) return { base: R.walls[+v].paint, layers: R.walls[+v].design, set: l => { R.walls[+v].design = l; } };
  if (k === 'slope') { const s = R.slopes.find(x => x.id === v); if (s) return { base: s.paint, layers: s.design, set: l => { s.design = l; } }; }
  if (k === 'ceiling') return { base: R.ceilPaint, layers: R.ceilDesign, set: l => { R.ceilDesign = l; } };
  return null;
}

RP.design = { layersOf, surfaces, estimate, packsFor, TYPES, MAX_LAYERS, normLayer, normLayers, frame, shapes, compile, colorAt, layerAt, weightsAt, coverage, tape, presets, adapt, inside };
})(typeof window !== 'undefined' ? window : globalThis);
