/* Daylight on the floor plan: where the sun shines in right now (through wall windows, roof windows and skylights),
   how bright it is, and how many hours of sun a spot gets on the project date. Furniture shadows and window reveals
   are ignored. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom, S = () => RP.sun;

/* 0 = no direct sun at (x, y, z); otherwise the share that gets through (curtains) */
function sunlit(P, g, day, x, y, z) {
  if (!(day.sunLux > 0) || day.el <= 0 || !G().pip(x, y, g.pts)) return 0;
  const d = S().planDir(day.az, P.light.north), ce = Math.cos(day.el * Math.PI / 180), se = Math.sin(day.el * Math.PI / 180), hx = d[0] * ce, hy = d[1] * ce;
  let best = null;
  g.walls.forEach(w => {   // vertical walls
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1, den = hx * ey - hy * ex; if (Math.abs(den) < 1e-9) return;
    const qx = w.x1 - x, qy = w.y1 - y, t = (qx * ey - qy * ex) / den, s = (qx * hy - qy * hx) / den;
    if (t > 0.01 && s >= 0 && s <= 1 && (!best || t < best.t)) best = { t, kind: 'wall', w, a: s * w.len, z: z + t * se };
  });
  const hit = t => [x + hx * t, y + hy * t, z + se * t];
  if (se > 1e-6) {   // flat ceiling
    const t = (g.flat - z) / se, [px, py] = hit(t);
    if (t > 0 && (!best || t < best.t) && G().pip(px, py, g.pts) && G().ceilAt(g, px, py) >= g.flat - 0.5) best = { t, kind: 'ceil', x: px, y: py };
  }
  g.slopes.forEach(si => {   // sloped ceilings
    const w = si.w, hn = hx * w.nx + hy * w.ny, den = se - si.k * hn; if (Math.abs(den) < 1e-9) return;
    const t = (si.knee + si.k * ((x - w.x1) * w.nx + (y - w.y1) * w.ny) - z) / den; if (!(t > 0) || (best && t >= best.t)) return;
    const [px, py, pz] = hit(t); if (!G().pip(px, py, g.pts) || Math.abs(G().ceilAt(g, px, py) - pz) > 1) return;
    best = { t, kind: 'slope', si, a: (px - w.x1) * w.ux + (py - w.y1) * w.uy, td: (px - w.x1) * w.nx + (py - w.y1) * w.ny };
  });
  if (!best) return 0;
  const ops = P.room.openings;
  if (best.kind === 'wall') {
    const op = ops.find(o => (o.type === 'window' || o.type === 'bay') && o.wall === best.w.i && best.a >= o.offset && best.a <= o.offset + o.width && best.z >= o.zb && best.z <= o.zt);
    if (!op) return 0;
    const pane = RP.lightmodel.windows(P, g).find(pn => pn.op === op);
    return pane && RP.decor ? RP.decor.curtainOn(P, g, pane).t : 1;
  }
  if (best.kind === 'ceil') return ops.some(o => o.type === 'skylight' && Math.abs(best.x - o.x) <= o.width / 2 && Math.abs(best.y - o.y) <= o.length / 2) ? 1 : 0;
  const roof = ops.find(o => o.type === 'roof' && o.wall === best.si.wall && (() => { const ng = G().roofNiche(g, o); return ng && best.a >= ng.a0 && best.a <= ng.a1 && best.td <= ng.T[0] + 1; })());
  return roof ? 1 : 0;
}
/* lux on a spot: sky through the windows plus direct sun on a horizontal surface */
function lightAt(P, g, day, x, y, z) {
  const sky = RP.decor.skyAt(P, g, day, x, y, z), f = sunlit(P, g, day, x, y, z);
  return sky + (f ? day.sunLux * Math.sin(day.el * Math.PI / 180) * P.light.glass * f : 0);
}
/* hours of direct sun on the project date (clear sky), in 15-minute steps */
function sunHours(P, g, x, y, z) {
  const t = S().sunTimes(P.light.date, P.light.lat, P.light.lon); if (t.rise == null || t.set == null) return 0;
  const [Y, M, D] = P.light.date.split('-').map(Number); let h = 0;
  for (let m = t.rise + 7; m < t.set; m += 15) {
    const day = S().daylight({ date: new Date(Y, M - 1, D, Math.floor(m / 60), m % 60), lat: P.light.lat, lon: P.light.lon, weather: 'clear' });
    if (sunlit(P, g, day, x, y, z) > 0.5) h += 0.25;
  }
  return h;
}
/* the plan as cells: mode 'now' (lux at desk height) or 'hours' (sun hours at desk height) */
function grid(P, g, mode, step) {
  step = step || 25; const out = [], day = RP.lightmodel.daylightFor(P), b = g.bbox;
  for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) {
    if (!G().pip(x, y, g.pts)) continue;
    out.push({ x, y, s: step, v: mode === 'hours' ? sunHours(P, g, x, y, 75) : lightAt(P, g, day, x, y, 75) });
  }
  return out;
}

RP.lightmap = { sunlit, lightAt, sunHours, grid };
})(typeof window !== 'undefined' ? window : globalThis);
