/* Variants (room + furniture snapshots), light scenes (lamp states) and the walk step. Pure. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom;
const clone = o => JSON.parse(JSON.stringify(o));

/* what a variant stores: the room and everything in it, not the light (variants are compared under the same light) */
const snapshot = P => clone({ room: P.room, items: P.items });
/* a new project with the variant's room and furniture, everything else kept */
const apply = (P, snap) => RP.project.normalize(Object.assign(clone(P), { room: clone(snap.room), items: clone(snap.items) }));

const LAMP_KEYS = ['on', 'lm', 'kelvin', 'mode', 'rgb'];
function captureLights(P) {
  const lamps = {};
  P.items.filter(i => i.kind === 'lamp').forEach(i => { lamps[i.id] = {}; LAMP_KEYS.forEach(k => { lamps[i.id][k] = i[k]; }); });
  return { lamps };
}
function applyLights(P, scene) {
  P.items.forEach(i => { const s = i.kind === 'lamp' && scene.lamps && scene.lamps[i.id]; if (s) LAMP_KEYS.forEach(k => { if (s[k] != null) i[k] = s[k]; }); });
  return P;
}

/* walking: move by d (cm) but keep at least 25 cm from every wall; slides along walls */
const CLEAR = 25;
function okAt(g, x, y) { return G().pip(x, y, g.pts) && g.walls.every(w => G().distSeg(x, y, w.x1, w.y1, w.x2, w.y2) >= CLEAR - 1e-6); }
function reach(g, p, d) {
  if (okAt(g, p[0] + d[0], p[1] + d[1])) return [p[0] + d[0], p[1] + d[1]];
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (okAt(g, p[0] + d[0] * m, p[1] + d[1] * m)) lo = m; else hi = m; }
  return [p[0] + d[0] * lo, p[1] + d[1] * lo];
}
function walkStep(g, p, d) {
  if (!okAt(g, p[0], p[1])) return p.slice();
  const a = reach(g, p, d), rest = [d[0] - (a[0] - p[0]), d[1] - (a[1] - p[1])];
  if (Math.hypot(rest[0], rest[1]) < 0.01) return a;
  const b = reach(g, a, [rest[0], 0]);
  return reach(g, b, [0, rest[1]]);
}

RP.variants = { snapshot, apply, captureLights, applyLights, walkStep, okAt };
})(typeof window !== 'undefined' ? window : globalThis);
