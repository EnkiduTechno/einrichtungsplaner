/* Where the light in the room comes from and how much the surfaces bounce around.
   - windows(): the glazing panes, with their orientation (for daylight) and position (for the 3D lights)
   - sources(): luminous flux entering the room per source, with its colour
   - indirect(): the interreflected light, from the integrating-sphere formula E = Φ·ρ / (A·(1 − ρ)) per colour channel,
     so light walls brighten a room and coloured walls tint it
   - adaptingWhite(), degree(): what the eye adapts to (CAT16) */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const G = () => RP.geom, C = () => RP.color, S = () => RP.sun, CAT = () => RP.catalog;

/* project date + time → local Date */
function dateOf(light) { const [y, m, d] = light.date.split('-').map(Number); return new Date(y, m - 1, d, Math.floor(light.time / 60), light.time % 60); }
function daylightFor(P) { return S().daylight({ date: dateOf(P.light), lat: P.light.lat, lon: P.light.lon, weather: P.light.weather }); }

/* glazing panes. Positions in cm (x, y plan; z height). normalIn points into the room; facing = outward plan direction; tilt 90 = vertical */
function windows(P, g) {
  const out = [];
  P.room.openings.forEach(op => {
    if (op.type === 'window' || op.type === 'bay') {
      const w = g.walls[op.wall]; if (!w) return;
      const a0 = Math.max(0, op.offset), a1 = Math.min(w.len, op.offset + op.width), k = op.depth >= 3 ? Math.min(op.splay || 0, (a1 - a0) / 2 - 1) : 0, t = op.depth >= 3 ? op.depth : 0;
      const zb = Math.max(0, op.zb), zt = Math.min(op.zt, G().ceilAt(g, w.x1 + w.ux * (a0 + a1) / 2 + w.nx, w.y1 + w.uy * (a0 + a1) / 2 + w.ny));
      if (a1 - a0 - 2 * k < 2 || zt - zb < 2) return;
      const am = (a0 + a1) / 2;
      out.push({ op, kind: 'wall', center: [w.x1 + w.ux * am - w.nx * t, w.y1 + w.uy * am - w.ny * t, (zb + zt) / 2], normalIn: [w.nx, w.ny, 0], along: [w.ux, w.uy, 0],
        facing: [-w.nx, -w.ny], tilt: 90, w: a1 - a0 - 2 * k, h: zt - zb });
    } else if (op.type === 'roof') {
      const ng = G().roofNiche(g, op); if (!ng) return; const w = ng.w;
      const tm = (ng.W0[0] + ng.W1[0]) / 2, zm = (ng.W0[1] + ng.W1[1]) / 2;
      ng.parts.filter(p => p.type === 'win').forEach(p => {
        const am = (p.a0 + p.a1) / 2;
        out.push({ op, kind: 'roof', center: [w.x1 + w.ux * am + w.nx * tm, w.y1 + w.uy * am + w.ny * tm, zm], normalIn: [w.nx * ng.sa, w.ny * ng.sa, -ng.ca], along: [w.ux, w.uy, 0],
          facing: [-w.nx, -w.ny], tilt: ng.pitch, w: p.a1 - p.a0, h: ng.L, ng });
      });
    } else if (op.type === 'skylight') {
      out.push({ op, kind: 'sky', center: [op.x, op.y, g.flat + op.depth], normalIn: [0, 0, -1], along: [1, 0, 0], facing: [0, 1], tilt: 0, w: op.width, h: op.length });
    }
  });
  return out;
}

/* luminous flux (lm) entering the room, colour as linear RGB with luminance 1 */
function sources(P, g, day) {
  const out = [], tau = P.light.glass;
  windows(P, g).forEach(pn => {
    const sky = S().surfaceSky(day, pn.facing, pn.tilt, P.light.north), A = pn.w * pn.h / 1e4;
    const cur = RP.decor ? RP.decor.curtainOn(P, g, pn) : { t: 1, mul: [1, 1, 1] }, tint = rgb => { const v = rgb.map((c, i) => c * cur.mul[i]), Y = C().luminance(v) || 1; return v.map(c => c / Y); };
    out.push({ kind: 'sky', pane: pn, lm: sky.lux * A * tau * cur.t, rgb: tint(sky.rgb), lux: sky.lux, t: cur.t, K: sky.K });
    if (day.sunLux > 0 && sky.cosI > 0) out.push({ kind: 'sun', pane: pn, lm: day.sunLux * sky.cosI * A * tau * cur.t, rgb: tint(C().kelvinToLinear(day.sunK, 'daylight')) });
  });
  P.items.filter(i => i.kind === 'lamp' && i.on).forEach(it => {
    const c = lampColor(it), Y = C().luminance(c);
    if (Y > 0) out.push({ kind: 'lamp', item: it, lm: it.lm * Y, rgb: c.map(v => v / Y) });
  });
  return out;
}
/* white lamps: colour temperature at full output. RGB lamps: the chosen colour, relative to white at the same setting */
function lampColor(it) { return it.mode === 'rgb' ? C().hexToLinear(it.rgb) : C().kelvinToLinear(it.kelvin); }

/* areas (m²) and albedos (linear RGB) of everything that bounces light */
function roomSurfaces(P, g) {
  const out = [], lin = h => C().hexToLinear(h);
  /* surfaces with colour layers bounce their mean colour */
  const mean = (id, hex, layers) => { if (!layers || !layers.length || !RP.design) return lin(hex); const fr = RP.design.frame(P, g, id); return fr ? RP.design.coverage(fr, hex, layers, 10).avgLin : lin(hex); };
  g.walls.forEach((w, i) => {
    const o = G().wallOutline(g, i, P.room.openings);
    const a = Math.abs(G().signedArea(o.outer)) - o.holes.reduce((s, h) => s + Math.abs(G().signedArea(h)), 0);
    out.push({ id: 'wall:' + i, area: a / 1e4, rgb: mean('wall:' + i, P.room.walls[i].paint.hex, P.room.walls[i].design) });
  });
  const slopeRgb = {}, ceilRgb = mean('ceiling', P.room.ceilPaint.hex, P.room.ceilDesign);
  P.room.slopes.forEach(s => { slopeRgb[s.id] = mean('slope:' + s.id, s.paint.hex, s.design); });
  G().ceilingRegions(g, P.room.openings).forEach(r => {
    const tilt = Math.hypot(r.P[0], r.P[1]), area = Math.abs(G().signedArea(r.poly)) * Math.sqrt(1 + tilt * tilt) / 1e4;
    const sl = r.kind === 'slope' && P.room.slopes.find(s => s.id === r.slopeId);
    out.push({ id: sl ? 'slope:' + sl.id : 'ceiling', area, rgb: sl ? slopeRgb[sl.id] : ceilRgb });
  });
  const fl = CAT().FLOORS[P.room.floor.type];
  out.push({ id: 'floor', area: g.area / 1e4, rgb: lin(P.room.floor.hex || fl.hex) });
  windows(P, g).forEach(pn => out.push({ id: 'glass', area: pn.w * pn.h / 1e4, rgb: [0.08, 0.08, 0.08] }));
  P.items.filter(i => i.kind === 'furniture' && i.h > 0).forEach(it => out.push({ id: 'item:' + it.id, area: (it.w * it.d + (it.w + it.d) * it.h) / 1e4, rgb: lin(it.color) }));
  return out;
}

/* interreflected illuminance (lux per channel) */
function indirect(srcs, surfaces) {
  const phi = [0, 0, 0];
  srcs.forEach(s => { for (let c = 0; c < 3; c++) phi[c] += s.lm * s.rgb[c]; });
  const A = surfaces.reduce((a, s) => a + s.area, 0);
  if (!(A > 0) || phi.every(v => v <= 0)) return [0, 0, 0];
  return [0, 1, 2].map(c => {
    const rho = Math.min(0.95, surfaces.reduce((a, s) => a + s.area * s.rgb[c], 0) / A);
    return phi[c] * rho / (A * (1 - rho));
  });
}
/* what the eye adapts to (Y = 1): the light sources, flux-weighted, plus half of the interreflected light (lux per channel
   over `area` m²) when given. The eye adapts to the light in the room but does not fully discount the colour of the walls
   themselves, so a green room still looks green. Daylight white when there is (almost) no light. */
const BOUNCE_WEIGHT = 0.5;
function adaptingWhite(srcs, ind, area) {
  const rgb = [0, 0, 0];
  srcs.forEach(s => { for (let c = 0; c < 3; c++) rgb[c] += s.lm * s.rgb[c]; });
  if (ind && area > 0) for (let c = 0; c < 3; c++) rgb[c] += BOUNCE_WEIGHT * ind[c] * area;
  const Y = C().luminance(rgb); return Y >= 1 ? rgb.map(v => v / Y) : [1, 1, 1];
}
/* CAT16 degree of adaptation for an average surround; La = adapting luminance in cd/m² */
const degree = La => Math.max(0, Math.min(1, 1 - (1 / 3.6) * Math.exp((-La - 42) / 92)));

RP.lightmodel = { dateOf, daylightFor, windows, sources, lampColor, roomSurfaces, indirect, adaptingWhite, degree };
})(typeof window !== 'undefined' ? window : globalThis);
