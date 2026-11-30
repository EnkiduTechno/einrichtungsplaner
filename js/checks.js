/* Planning checks: furniture that runs into a sloped ceiling, free space in front of and beside furniture,
   room doors that hit furniture, and wardrobes that cannot be tipped upright after assembly.
   Each finding: { id, kind: 'slope'|'space'|'door'|'tip', text, over?, zone? (world polygon, cm) }. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom, CAT = () => RP.catalog;
const { round } = Math;

const buildOf = it => (CAT().MODELS[it.model] || {}).build || '';
/* points on a grid inside a polygon (plus its corners pulled in a little) */
function samples(poly, step) {
  const b = G().bboxOf(poly), out = [];
  for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) if (G().pip(x, y, poly)) out.push([x, y]);
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  poly.forEach(([x, y]) => out.push([x + (cx - x) * 0.04, y + (cy - y) * 0.04]));
  return out;
}
const solidItems = (P, except) => P.items.filter(o => o.id !== except && o.kind === 'furniture' && o.h > 2 && o.z < 120 && !['art', 'curtain', 'cushion'].includes(buildOf(o)));

function slopeHits(P, g) {
  const out = [];
  if (!g.slopes.length) return out;
  P.items.forEach(it => {
    if (it.kind === 'lamp' && it.ceil) return;
    if (it.h <= 2 || buildOf(it) === 'curtain') return;
    let over = 0;
    G().itemPolys(it).forEach(poly => samples(poly, 10).forEach(([x, y]) => { if (!G().pip(x, y, g.pts)) return; over = Math.max(over, it.z + it.h - G().ceilAt(g, x, y)); }));
    if (over > 1) out.push({ id: it.id, kind: 'slope', over, text: `${it.name} ragt ${round(over)} cm in die Dachschräge.` });
  });
  return out;
}

/* free space each kind of furniture needs: front depth (cm) or bed sides */
function need(it) {
  const b = buildOf(it);
  if (b === 'bed') return { sides: 60, both: it.w >= 120 };
  if (it.model === 'pax' || b === 'wardrobe') return { front: 60, label: 'vor den Türen' };
  if (b === 'dresser') return it.model === 'nightstand' ? { front: 45, label: 'vor der Schublade' } : { front: 70, label: 'zum Öffnen der Schubladen' };
  if (b === 'alex' || b === 'desk') return { front: 80, label: 'für den Stuhl', chairOK: true };
  if (b === 'shelf' || b === 'cubes') return { front: 60, label: 'davor' };
  return null;
}
function blockedShare(P, g, it, zone, chairOK) {
  const pts = samples(zone, 10); if (!pts.length) return 0;
  const others = solidItems(P, it.id).filter(o => !(chairOK && ['chair', 'officechair'].includes(buildOf(o)))), polys = others.map(o => G().itemPolys(o));
  let n = 0;
  pts.forEach(([x, y]) => { if (!G().pip(x, y, g.pts) || polys.some(ps => ps.some(p => G().pip(x, y, p)))) n++; });
  return n / pts.length;
}
function spaceHits(P, g) {
  const out = [];
  P.items.forEach(it => {
    if (it.kind !== 'furniture') return;
    const r = need(it); if (!r) return;
    const w = it.w / 2, d = it.d / 2, W = (lx, ly) => G().toWorld(it, lx, ly);
    if (r.front) {
      const zone = [W(-w, d), W(w, d), W(w, d + r.front), W(-w, d + r.front)];
      if (blockedShare(P, g, it, zone, r.chairOK) > 0.15) out.push({ id: it.id, kind: 'space', zone, text: `${it.name}: keine ${r.front} cm frei ${r.label}.` });
    } else if (r.sides) {
      const side = s => [W(s * w, -d + 30), W(s * (w + r.sides), -d + 30), W(s * (w + r.sides), d), W(s * w, d)];
      const blocked = [-1, 1].map(s => ({ zone: side(s), b: blockedShare(P, g, it, side(s)) > 0.15 })).filter(x => x.b);
      if (blocked.length === 2) out.push({ id: it.id, kind: 'space', zone: blocked[0].zone, zone2: blocked[1].zone, text: `${it.name}: an keiner Längsseite ${r.sides} cm Platz zum Aufstehen.` });
      else if (blocked.length === 1 && r.both) out.push({ id: it.id, kind: 'space', zone: blocked[0].zone, text: `${it.name}: an einer Längsseite weniger als ${r.sides} cm Platz. Bei einem Doppelbett ist er auf beiden Seiten angenehm.` });
    }
  });
  return out;
}
/* the quarter circle a door leaf sweeps, as a polygon */
function doorSweeps(P, g) {
  const out = [];
  P.room.openings.filter(o => o.type === 'door' && o.style !== 'sliding' && o.swing !== 'out').forEach(op => {
    const w = g.walls[op.wall]; if (!w) return;
    const at = a => [w.x1 + w.ux * a, w.y1 + w.uy * a], a0 = op.offset, a1 = op.offset + op.width;
    const leaf = (hinge, other) => {
      const wd = Math.hypot(other[0] - hinge[0], other[1] - hinge[1]), ux = (other[0] - hinge[0]) / wd, uy = (other[1] - hinge[1]) / wd, pts = [hinge];
      for (let i = 0; i <= 12; i++) { const t = i / 12 * Math.PI / 2; pts.push([hinge[0] + wd * (Math.cos(t) * ux + Math.sin(t) * w.nx), hinge[1] + wd * (Math.cos(t) * uy + Math.sin(t) * w.ny)]); }
      return pts;
    };
    if (op.style === 'double') { const m = at((a0 + a1) / 2); out.push({ op, poly: leaf(at(a0), m) }, { op, poly: leaf(at(a1), m) }); }
    else out.push({ op, poly: op.hinge === 'right' ? leaf(at(a1), at(a0)) : leaf(at(a0), at(a1)) });
  });
  return out;
}
function doorHits(P, g) {
  const out = [], seen = new Set();
  doorSweeps(P, g).forEach(({ poly }) => {
    const pts = samples(poly, 6);
    solidItems(P, null).forEach(o => {
      if (seen.has(o.id)) return;
      const ps = G().itemPolys(o);
      if (pts.some(([x, y]) => ps.some(p => G().pip(x, y, p)))) { seen.add(o.id); out.push({ id: o.id, kind: 'door', zone: poly, text: `Die Zimmertür schlägt an ${o.name}.` }); }
    });
  });
  return out;
}
function tipHits(P, g) {
  const out = [];
  P.items.filter(it => it.model === 'pax' && it.pax).forEach(it => {
    const needH = RP.pax.tipHeight(it.pax), ceil = G().ceilAt(g, it.x, it.y);
    if (needH > ceil) out.push({ id: it.id, kind: 'tip', text: `${it.name}: Zum Aufrichten beim Aufbau braucht der ${it.pax.h}er-Korpus etwa ${Math.ceil(needH)} cm Raumhöhe, hier sind es ${Math.floor(ceil)} cm. Den ${it.pax.h === 236 ? '201' : 'kleineren'}-cm-Korpus wählen oder an einer höheren Stelle aufrichten.` });
  });
  return out;
}
function run(P, g) {
  try { return slopeHits(P, g).concat(spaceHits(P, g), doorHits(P, g), tipHits(P, g)); }
  catch (e) { return []; }
}

RP.checks = { run, need, doorSweeps };
})(typeof window !== 'undefined' ? window : globalThis);
