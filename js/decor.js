/* Decoration helpers: arranging a gallery wall, how much daylight a plant gets, and how much light a curtain lets through. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom, C = () => RP.color;
const GAP = 8;

/* Pictures in a row (two rows when they don't fit), 8 cm apart. Centred on the furniture below if there is some
   (bottom edge 25 cm above it), otherwise on the wall with the picture centres at 150 cm.
   arts: [{ id, w, h }]; furniture: [{ a0, a1, z1 }] on the same wall. Returns [{ id, a (centre along the wall), z (bottom) }]. */
function gallery(arts, fr, furniture) {
  if (!arts.length) return [];
  const below = (furniture || []).filter(f => f.z1 < 130 && f.a1 - f.a0 > 50).sort((p, q) => (q.a1 - q.a0) - (p.a1 - p.a0))[0];
  const cx = below ? (below.a0 + below.a1) / 2 : (fr.x0 + fr.x1) / 2, room = (below ? below.a1 - below.a0 + 40 : fr.x1 - fr.x0) * 0.9;
  const rowW = list => list.reduce((s, a) => s + a.w, 0) + GAP * (list.length - 1);
  let rows = [arts];
  if (rowW(arts) > room && arts.length > 1) { const half = Math.ceil(arts.length / 2); rows = [arts.slice(0, half), arts.slice(half)]; }
  const rowH = rows.map(r => Math.max(...r.map(a => a.h))), total = rowH.reduce((s, h) => s + h, 0) + GAP * (rows.length - 1);
  const bottom = below ? below.z1 + 25 : 150 - total / 2;
  const out = []; let top = bottom + total;
  rows.forEach((r, ri) => {
    const mid = top - rowH[ri] / 2; let x = cx - rowW(r) / 2;
    r.forEach(a => { out.push({ id: a.id, a: x + a.w / 2, z: rows.length === 1 && !below ? mid - a.h / 2 : below && rows.length === 1 ? bottom : mid - a.h / 2 }); x += a.w + GAP; });
    top -= rowH[ri] + GAP;
  });
  return out;
}

/* curtains hanging in front of a wall pane: transmission (0–1) and colour multiplier */
function curtainOn(P, g, pane) {
  if (pane.kind !== 'wall') return { t: 1, mul: [1, 1, 1] };
  const w = g.walls[pane.op.wall], pa0 = Math.max(0, pane.op.offset), pa1 = Math.min(w.len, pane.op.offset + pane.op.width), pw = pa1 - pa0;
  let cover = 0, fab = [0, 0, 0], tf = 0;
  P.items.filter(i => i.model === 'curtain').forEach(c => {
    const t = (c.x - w.x1) * w.nx + (c.y - w.y1) * w.ny, a = (c.x - w.x1) * w.ux + (c.y - w.y1) * w.uy;
    if (t < -5 || t > 35 || pw <= 0) return;
    const x0 = a - c.w / 2, x1 = a + c.w / 2, panel = Math.max(0.15, c.opts.closed / 100) * c.w / 2;
    const segs = [[x0, x0 + panel], [x1 - panel, x1]], inter = ([s0, s1]) => Math.max(0, Math.min(s1, pa1) - Math.max(s0, pa0));
    const cov = Math.min(1, (inter(segs[0]) + inter(segs[1]) - Math.max(0, Math.min(segs[0][1], segs[1][1], pa1) - Math.max(segs[1][0], segs[0][0], pa0))) / pw);
    if (cov > cover) { cover = cov; tf = c.opts.sheer ? 0.55 : 0.04; const lin = C().hexToLinear(c.color), Y = C().luminance(lin) || 1; fab = lin.map(v => v / Y); }
  });
  if (cover <= 0) return { t: 1, mul: [1, 1, 1] };
  const t = 1 - cover * (1 - tf), mul = fab.map(v => ((1 - cover) + cover * tf * v) / t);
  return { t, mul, cover };
}

/* daylight at a spot (lux, on a surface facing the window) at an overcast noon on the project date */
function plantLight(P, g, x, y, z) {
  const [Y, M, D] = P.light.date.split('-').map(Number);
  return skyAt(P, g, RP.sun.daylight({ date: new Date(Y, M - 1, D, 12, 30), lat: P.light.lat, lon: P.light.lon, weather: 'overcast' }), x, y, z == null ? 60 : z);
}
/* light from the sky through every window at a spot (lux, on a surface facing the window) */
function skyAt(P, g, day, x, y, z) {
  let E = 0;
  RP.lightmodel.windows(P, g).forEach(pn => {
    const sky = RP.sun.surfaceSky(day, pn.facing, pn.tilt, P.light.north), cur = curtainOn(P, g, pn);
    const L = sky.lux * P.light.glass * cur.t / Math.PI, A = pn.w * pn.h / 1e4;
    const dx = (x - pn.center[0]) / 100, dy = (y - pn.center[1]) / 100, dz = (z - pn.center[2]) / 100, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 1e-4) return;
    const d = Math.sqrt(d2), cosS = (dx * pn.normalIn[0] + dy * pn.normalIn[1] + dz * pn.normalIn[2]) / d;
    if (cosS <= 0) return;
    // line of sight from just inside the room in front of the pane (niches and roof windows sit outside the wall line)
    const hn = Math.hypot(pn.normalIn[0], pn.normalIn[1]); let sx = pn.center[0], sy = pn.center[1];
    if (hn > 0.05) for (let k = 0; k < 80 && !G().pip(sx, sy, g.pts); k++) { sx += pn.normalIn[0] / hn * 5; sy += pn.normalIn[1] / hn * 5; }
    if (G().blocked(g, sx + (hn > 0.05 ? pn.normalIn[0] / hn : 0), sy + (hn > 0.05 ? pn.normalIn[1] / hn : 0), x, y, null)) return;
    E += L * A * cosS / (d2 + A / Math.PI);   // area source seen from a point, softened for short distances
  });
  return E;
}
const lightWord = lux => lux >= 2000 ? 'sehr hell' : lux >= 800 ? 'hell' : lux >= 300 ? 'halbschattig' : 'schattig';

RP.decor = { gallery, curtainOn, plantLight, skyAt, lightWord, GAP, get PLANTS() { return RP.catalog.PLANTS; } };
})(typeof window !== 'undefined' ? window : globalThis);
