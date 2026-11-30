/* Plan geometry. Room = polygon in plan (cm, x right, y down) + flat ceiling height + roof slopes that rise from walls. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const U = () => RP.util;

function pip(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
const signedArea = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function distSeg(px, py, ax, ay, bx, by) { const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1; const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / L2)); return Math.hypot(px - (ax + t * ex), py - (ay + t * ey)); }
const bboxOf = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };

/* walls with inward normals, area, slopes resolved against their wall */
function build(room) {
  const pts = room.points;
  const orient = signedArea(pts) >= 0 ? 1 : -1;
  const walls = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6;
    const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
    const props = (room.walls && room.walls[i]) || {};
    return { i, letter: U().letter(i), x1: p[0], y1: p[1], x2: q[0], y2: q[1], ux, uy, len, nx: orient > 0 ? -uy : uy, ny: orient > 0 ? ux : -ux, mat: props.mat || '' };
  });
  const flat = room.height;
  const slopes = (room.slopes || []).map(s => {
    const w = walls[s.wall]; if (!w) return null;
    const knee = Math.min(s.knee, flat), run = Math.max(1, s.run);
    return { id: s.id, wall: s.wall, w, knee, run, k: (flat - knee) / run, extA: s.extA || 0, extB: s.extB || 0, mat: s.mat || '' };
  }).filter(Boolean);
  return { pts, walls, area: Math.abs(signedArea(pts)), orient, bbox: bboxOf(pts), flat, slopes };
}

function ceilAt(g, x, y) {
  let h = g.flat;
  for (const si of g.slopes) {
    const w = si.w, rx = x - w.x1, ry = y - w.y1;
    const al = rx * w.ux + ry * w.uy, t = rx * w.nx + ry * w.ny;
    if (al < -si.extA - 0.01 || al > w.len + si.extB + 0.01 || t < -1) continue;
    const tt = Math.max(0, t); if (tt >= si.run) continue;
    h = Math.min(h, si.knee + si.k * tt);
  }
  return h;
}
/* which slope (if any) is lowering the ceiling at (x,y) */
function slopeAt(g, x, y) {
  let h = g.flat, which = null;
  for (const si of g.slopes) {
    const w = si.w, rx = x - w.x1, ry = y - w.y1, al = rx * w.ux + ry * w.uy, t = rx * w.nx + ry * w.ny;
    if (al < -si.extA - 0.01 || al > w.len + si.extB + 0.01 || t < -1 || Math.max(0, t) >= si.run) continue;
    const v = si.knee + si.k * Math.max(0, t); if (v < h) { h = v; which = si; }
  }
  return which;
}

/* Roof-window niche, in the section plane of its wall: t = distance into the room from the wall line, z = height.
   The vertical wall continues up to sillWall; a ledge square to the slope (sillReveal) leads out to the glass,
   which runs `length` up the slope; the top reveal returns square to the slope surface. */
function roofNiche(g, op) {
  const w = g.walls[op.wall], si = g.slopes.find(s => s.wall === op.wall);
  if (!w || !si || si.k <= 0) return null;
  const al = Math.atan(si.k), ca = Math.cos(al), sa = Math.sin(al);
  const hk = si.knee, hv = Math.max(op.sillWall, hk), r = op.sillReveal, L = op.length;
  const Q = [0, hv], W0 = [-r * sa, hv + r * ca], W1 = [W0[0] + L * ca, W0[1] + L * sa];
  const D = r + (hv - hk) * ca;
  const T = [W1[0] + D * sa, W1[1] - D * ca];
  const bd = Math.min(op.beamDepth, D);
  const B0 = [-(r - bd) * sa, hv + (r - bd) * ca], B1 = [B0[0] + L * ca, B0[1] + L * sa];
  const parts = []; let a = op.offset;
  for (let i = 0; i < op.count; i++) { parts.push({ type: 'win', a0: a, a1: a + op.width }); a += op.width; if (i < op.count - 1) { parts.push({ type: 'beam', a0: a, a1: a + op.beam }); a += op.beam; } }
  const sec = [[0, hk], Q, W0, W1, T];
  const area = Math.abs(signedArea(sec));
  return { w, si, al, ca, sa, hk, hv, r, L, Q, W0, W1, T, B0, B1, D, bd, a0: op.offset, a1: a, parts, sec, area, pitch: al * 180 / Math.PI,
    tooHigh: T[0] > si.run + 0.5, clipped: op.sillWall < hk - 0.01, pastWall: a > w.len + 0.5 };
}
const openingSpan = op => op.type === 'roof' ? op.count * op.width + (op.count - 1) * op.beam : op.width;

/* plan footprint of a wall recess / bay: a trapezoid outside the wall, narrowing towards the far end by `splay` on each side */
function recessPoly(g, op) {
  const w = g.walls[op.wall]; if (!w) return null;
  const a0 = op.offset, a1 = op.offset + op.width, d = op.depth, k = Math.min(op.splay || 0, op.width / 2 - 1);
  const at = (a, t) => [w.x1 + w.ux * a - w.nx * t, w.y1 + w.uy * a - w.ny * t];   // t = outwards from the room
  return [at(a0, 0), at(a1, 0), at(a1 - k, d), at(a0 + k, d)];
}

/* ---- item footprints, in local coords (x = width, y = depth, front = +y) ---- */
function circlePts(r, n) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; }
/* one or more polygons describing the footprint */
function localShapes(it) {
  const w = it.w / 2, d = it.d / 2;
  switch (it.shape) {
    case 'round': return [circlePts(w, 24).map(([x, y]) => [x, y * (it.d / it.w)])];
    case 'tri': return [[[-w, -d], [w, -d], [0, d]]];
    case 'lshape': {   // corner desk: back run along -y, return arm down one side
      const back = Math.min(it.backDepth || it.d / 3, it.d), arm = Math.min(it.armWidth || it.w / 3, it.w);
      const pts = [[-w, -d], [w, -d], [w, -d + back], [-w + arm, -d + back], [-w + arm, d], [-w, d]];
      return [it.mirror ? pts.map(([x, y]) => [-x, y]) : pts];
    }
    case 'ushape': {
      const back = Math.min(it.backDepth || it.d / 3, it.d), arm = Math.min(it.armWidth || it.w / 4, it.w / 2);
      return [[[-w, -d], [w, -d], [w, d], [w - arm, d], [w - arm, -d + back], [-w + arm, -d + back], [-w + arm, d], [-w, d]]];
    }
    case 'studio': {   // music desk: centre section plus wings that angle in towards the person (+y)
      const cw = (it.w) / 2, cd = it.d / 2, wl = it.wingLength || 0, wd = it.wingDepth || it.d, a = U().rad(it.wingAngle || 0);
      const polys = [[[-cw, -cd], [cw, -cd], [cw, cd], [-cw, cd]]];
      const wing = side => {   // side = +1 right, -1 left
        const hx = side * cw, hy = -cd;                               // hinge: back corner of the centre section
        const ex = Math.cos(a) * side, ey = Math.sin(a);               // along the wing, rotated towards +y
        const ox = -Math.sin(a) * side, oy = Math.cos(a);              // across the wing, towards the front
        return [[hx, hy], [hx + ex * wl, hy + ey * wl], [hx + ex * wl + ox * wd, hy + ey * wl + oy * wd], [hx + ox * wd, hy + oy * wd]];
      };
      if (wl > 0 && it.wings !== 'left') polys.push(wing(1));
      if (wl > 0 && it.wings !== 'right') polys.push(wing(-1));
      return polys;
    }
    case 'poly': return [(it.points && it.points.length >= 3) ? it.points : [[-w, -d], [w, -d], [w, d], [-w, d]]];
    default: return [[[-w, -d], [w, -d], [w, d], [-w, d]]];
  }
}
function toWorld(it, lx, ly) { const c = Math.cos(U().rad(it.rot)), s = Math.sin(U().rad(it.rot)); return [it.x + lx * c - ly * s, it.y + lx * s + ly * c]; }
function toLocal(it, x, y) { const c = Math.cos(U().rad(it.rot)), s = Math.sin(U().rad(it.rot)); const dx = x - it.x, dy = y - it.y; return [dx * c + dy * s, -dx * s + dy * c]; }
const itemPolys = it => localShapes(it).map(p => p.map(([x, y]) => toWorld(it, x, y)));
const itemHit = (it, x, y) => itemPolys(it).some(p => pip(x, y, p));
/* corners of the whole footprint (all polygons), for bounding/clearance */
const itemPoints = it => itemPolys(it).reduce((a, p) => a.concat(p), []);
const itemRadius = it => Math.max(...localShapes(it).reduce((a, p) => a.concat(p), []).map(([x, y]) => Math.hypot(x, y)));
/* distance from a point to an item's footprint (0 inside) */
function distItem(it, x, y) {
  let best = Infinity;
  for (const p of itemPolys(it)) {
    if (pip(x, y, p)) return 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; best = Math.min(best, distSeg(x, y, a[0], a[1], b[0], b[1])); }
  }
  return best;
}

/* ray from (px,py) along (dx,dy): distance to the first wall */
function rayHit(g, px, py, dx, dy) {
  let best = Infinity, wall = null;
  for (const w of g.walls) {
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const qx = w.x1 - px, qy = w.y1 - py, t = (qx * ey - qy * ex) / den, s = (qx * dy - qy * dx) / den;
    if (t > 0.01 && s >= -1e-6 && s <= 1 + 1e-6 && t < best) { best = t; wall = w; }
  }
  return { d: best, wall };
}
function crosses(ax, ay, bx, by, w) {
  const ex = w.x2 - w.x1, ey = w.y2 - w.y1, dx = bx - ax, dy = by - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return false;
  const qx = w.x1 - ax, qy = w.y1 - ay, t = (qx * ey - qy * ex) / den, s = (qx * dy - qy * dx) / den;
  return t > 0.002 && t < 0.998 && s > 0.002 && s < 0.998;
}
const blocked = (g, ax, ay, bx, by, except) => g.walls.some(w => w !== except && crosses(ax, ay, bx, by, w));

/* single-bounce (mirror image) paths from source S to listener L off walls, floor, ceiling and slopes */
function reflections(g, S, Lp) {
  const out = [];
  for (const w of g.walls) {
    const dS = (S.x - w.x1) * w.nx + (S.y - w.y1) * w.ny, dL = (Lp.x - w.x1) * w.nx + (Lp.y - w.y1) * w.ny;
    if (dS <= 0.5 || dL <= 0.5) continue;
    const Sx = S.x - 2 * dS * w.nx, Sy = S.y - 2 * dS * w.ny, lam = dS / (dS + dL);
    const Px = Sx + lam * (Lp.x - Sx), Py = Sy + lam * (Lp.y - Sy), Pz = S.z + lam * (Lp.z - S.z);
    const a = (Px - w.x1) * w.ux + (Py - w.y1) * w.uy; if (a < 0 || a > w.len) continue;
    if (Pz < 0 || Pz > ceilAt(g, Px + w.nx, Py + w.ny)) continue;
    if (blocked(g, S.x, S.y, Px, Py, w) || blocked(g, Px, Py, Lp.x, Lp.y, w)) continue;
    out.push({ x: Px, y: Py, z: Pz, kind: 'wall', w, a, path: Math.hypot(Lp.x - Sx, Lp.y - Sy, Lp.z - S.z) });
  }
  const planes = [{ kind: 'ceiling', p: [0, 0, g.flat], n: [0, 0, -1] }, { kind: 'floor', p: [0, 0, 0], n: [0, 0, 1] }];
  g.slopes.forEach(si => { const w = si.w, nn = Math.hypot(si.k, 1); planes.push({ kind: 'slope', si, p: [w.x1, w.y1, si.knee], n: [si.k * w.nx / nn, si.k * w.ny / nn, -1 / nn] }); });
  for (const pl of planes) {
    const dot = P => (P[0] - pl.p[0]) * pl.n[0] + (P[1] - pl.p[1]) * pl.n[1] + (P[2] - pl.p[2]) * pl.n[2];
    const Sv = [S.x, S.y, S.z], Lv = [Lp.x, Lp.y, Lp.z], dS = dot(Sv), dL = dot(Lv); if (dS <= 0.5 || dL <= 0.5) continue;
    const Sm = Sv.map((v, i) => v - 2 * dS * pl.n[i]), lam = dS / (dS + dL), P = Sm.map((v, i) => v + lam * (Lv[i] - v));
    if (!pip(P[0], P[1], g.pts)) continue;
    if (pl.kind !== 'floor' && Math.abs(ceilAt(g, P[0], P[1]) - P[2]) > 0.8) continue;
    if (blocked(g, S.x, S.y, P[0], P[1], null) || blocked(g, P[0], P[1], Lp.x, Lp.y, null)) continue;
    out.push({ x: P[0], y: P[1], z: P[2], kind: pl.kind, si: pl.si, path: Math.hypot(Lv[0] - Sm[0], Lv[1] - Sm[1], Lv[2] - Sm[2]) });
  }
  return out;
}

/* air volume in cm³, including roof-window niches, recesses and skylights */
function volume(g, openings) {
  const n = 60, bw = (g.bbox.x1 - g.bbox.x0) / n, bh = (g.bbox.y1 - g.bbox.y0) / n; let v = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = g.bbox.x0 + (i + 0.5) * bw, y = g.bbox.y0 + (j + 0.5) * bh; if (pip(x, y, g.pts)) v += bw * bh * ceilAt(g, x, y); }
  (openings || []).forEach(op => {
    if (op.type === 'roof') { const ng = roofNiche(g, op); if (ng) v += ng.area * (ng.a1 - ng.a0); }
    else if (op.depth > 0 && (op.type === 'window' || op.type === 'bay' || op.type === 'niche')) v += (op.width - Math.min(op.splay || 0, op.width / 2 - 1)) * op.depth * Math.max(0, op.zt - op.zb);
    else if (op.type === 'skylight') v += op.width * op.length * op.depth;
  });
  return v;
}

/* does the polygon cross itself? */
function selfIntersects(pts) {
  const n = pts.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
    const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
    if (crosses(a[0], a[1], b[0], b[1], { x1: c[0], y1: c[1], x2: d[0], y2: d[1] })) return true;
  }
  return false;
}

/* walk measured walls: [{len, turn}] where turn (degrees, + = clockwise) applies after the wall. Returns points and closure gap. */
function fromMeasurements(rows, startDeg) {
  let a = (startDeg || 0) * Math.PI / 180; const pts = [[0, 0]];
  rows.forEach(r => { const p = pts[pts.length - 1]; pts.push([p[0] + Math.cos(a) * r.len, p[1] + Math.sin(a) * r.len]); a += (r.turn || 0) * Math.PI / 180; });
  const end = pts.pop(); const gap = Math.hypot(end[0] - pts[0][0], end[1] - pts[0][1]);
  if (gap > 5) pts.push(end);
  return { pts: pts.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]), gap };
}

/* ---------------------------------------------------------------- 3D shell helpers */
/* ear-clipping triangulation of a simple polygon (either orientation); returns index triples */
function triangulate(pts) {
  if (pts.length < 3) return [];
  const idx = pts.map((_, i) => i), s = signedArea(pts) > 0 ? 1 : -1, out = [];
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inside = (p, a, b, c) => s * cross(a, b, p) > 1e-9 && s * cross(b, c, p) > 1e-9 && s * cross(c, a, p) > 1e-9;
  let guard = 0;
  while (idx.length > 3 && guard++ < 20000) {
    let cut = false;
    for (let i = 0; i < idx.length && !cut; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (s * cross(a, b, c) <= 1e-9) continue;
      if (idx.some(p => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      out.push([a, b, c]); idx.splice(i, 1); cut = true;
    }
    if (!cut) {   // only collinear or broken corners left: drop a collinear one, else give up
      const k = idx.findIndex((b, i) => Math.abs(cross(idx[(i + idx.length - 1) % idx.length], b, idx[(i + 1) % idx.length])) <= 1e-9);
      if (k < 0) break; idx.splice(k, 1);
    }
  }
  if (idx.length === 3) out.push(idx.slice());
  return out;
}
/* keep the part of a convex polygon where A·x + B·y + C ≥ 0 (Sutherland–Hodgman); null if (almost) nothing is left */
function clipHalf(poly, A, B, Cc) {
  const out = [], f = p => A * p[0] + B * p[1] + Cc;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], fp = f(p), fq = f(q);
    if (fp >= 0) out.push(p);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out.length >= 3 && Math.abs(signedArea(out)) > 0.5 ? out : null;
}
/* The ceiling as planar pieces: the flat part and one set per slope, matching ceilAt(). Roof-window openings are cut
   out of their slope. Each piece: { kind: 'flat'|'slope', slopeId, poly, P: [a, b, c], z(x, y) = a·x + b·y + c }. */
function ceilingRegions(g, openings) {
  const tris = triangulate(g.pts).map(t => t.map(i => g.pts[i]));
  const neg = h => [-h[0], -h[1], -h[2]], shift = (h, c) => [h[0], h[1], h[2] + c], diff = (Pa, Pb) => [Pb[0] - Pa[0], Pb[1] - Pa[1], Pb[2] - Pa[2]];
  const half = (q, h) => q && clipHalf(q, h[0], h[1], h[2]);
  const all = (q, hs) => hs.reduce((acc, h) => half(acc, h), q);
  const S = g.slopes.map(si => {
    const w = si.w, a = [w.ux, w.uy, -(w.ux * w.x1 + w.uy * w.y1)], t = [w.nx, w.ny, -(w.nx * w.x1 + w.ny * w.y1)];
    return { si, a, t, lo: -si.extA, hi: w.len + si.extB, P: [si.k * t[0], si.k * t[1], si.knee + si.k * t[2]] };
  });
  const inH = s => [shift(s.a, -s.lo), shift(neg(s.a), s.hi), s.t];
  const outPieces = (q, s) => [half(q, shift(neg(s.a), s.lo)), half(q, shift(s.a, -s.hi)), all(q, [shift(s.a, -s.lo), shift(neg(s.a), s.hi), neg(s.t)])].filter(Boolean);
  const pieces = (P, own, skip) => {
    let list = tris.map(t => own ? all(t, own) : t).filter(Boolean);
    S.forEach(s => {
      if (s === skip) return;
      const next = [];
      list.forEach(q => { next.push(...outPieces(q, s)); const v = all(q, inH(s).concat([diff(P, s.P)])); if (v) next.push(v); });
      list = next;
    });
    return list;
  };
  const zf = P => (x, y) => P[0] * x + P[1] * y + P[2];
  const flatP = [0, 0, g.flat], regions = [];
  pieces(flatP, null, null).forEach(poly => regions.push({ kind: 'flat', poly, P: flatP, z: zf(flatP) }));
  S.forEach(s => {
    let list = pieces(s.P, inH(s).concat([diff(s.P, flatP)]), s);
    (openings || []).filter(op => op.type === 'roof' && op.wall === s.si.wall).forEach(op => {
      const ng = roofNiche(g, op); if (!ng) return;
      list = list.flatMap(q => [half(q, shift(neg(s.a), ng.a0)), half(q, shift(s.a, -ng.a1)), all(q, [shift(s.a, -ng.a0), shift(neg(s.a), ng.a1), shift(s.t, -ng.T[0])])].filter(Boolean));
    });
    list.forEach(poly => regions.push({ kind: 'slope', slopeId: s.si.id, poly, P: s.P, z: zf(s.P) }));
  });
  return regions;
}
/* drop points that lie (within tol) on the line between their neighbours */
function simplifyLine(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const out = [pts[0]];
  for (let k = 1; k < pts.length - 1; k++) {
    const a = out[out.length - 1], b = pts[k], c = pts[k + 1];
    const d = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
    if (d > tol) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/* top edge of wall i as [[a, z]...], a = distance along the wall from its start */
function wallProfile(g, i) {
  const w = g.walls[i], n = Math.max(2, Math.ceil(w.len / 2)), pts = [];
  for (let k = 0; k <= n; k++) {
    const a = w.len * k / n, aa = Math.min(w.len - 0.01, Math.max(0.01, a));
    pts.push([a, ceilAt(g, w.x1 + w.ux * aa + w.nx * 0.001, w.y1 + w.uy * aa + w.ny * 0.001)]);
  }
  return simplifyLine(pts, 0.05);
}
/* the wall face in its own coordinates (a along, z up): outline with door notches, windows as holes */
function wallOutline(g, i, openings) {
  const w = g.walls[i], prof = wallProfile(g, i);
  const topAt = a => {
    for (let k = 0; k < prof.length - 1; k++) { const p = prof[k], q = prof[k + 1]; if (a <= q[0] + 1e-9) return p[1] + (q[1] - p[1]) * Math.max(0, Math.min(1, (a - p[0]) / ((q[0] - p[0]) || 1))); }
    return prof[prof.length - 1][1];
  };
  const minTop = (a0, a1) => prof.reduce((m, [a, z]) => a > a0 && a < a1 ? Math.min(m, z) : m, Math.min(topAt(a0), topAt(a1)));
  const notches = [], holes = [];
  (openings || []).filter(o => o.wall === i && o.type !== 'roof' && o.type !== 'skylight').forEach(o => {
    const a0 = Math.max(0.5, o.offset), a1 = Math.min(w.len - 0.5, o.offset + o.width); if (a1 - a0 < 1) return;
    const top = Math.min(o.zt, minTop(a0, a1) - 1); if (top <= 1) return;
    const fromFloor = o.type === 'door' || o.type === 'openwall' || ((o.type === 'niche' || o.type === 'bay') && o.zb <= 0.5);
    if (fromFloor) notches.push({ a0, a1, z: top, id: o.id });
    else { const zb = Math.max(0.5, o.zb); if (top - zb > 1) holes.push(Object.assign([[a0, zb], [a1, zb], [a1, top], [a0, top]], { id: o.id })); }
  });
  notches.sort((p, q) => p.a0 - q.a0);
  const outer = [[0, 0]];
  notches.forEach(nn => outer.push([nn.a0, 0], [nn.a0, nn.z], [nn.a1, nn.z], [nn.a1, 0]));
  outer.push([w.len, 0]);
  for (let k = prof.length - 1; k >= 0; k--) outer.push(prof[k]);
  return { outer, holes, notches, profile: prof, topAt };
}

RP.geom = { pip, signedArea, distSeg, bboxOf, build, ceilAt, slopeAt, roofNiche, openingSpan, recessPoly, localShapes, toWorld, toLocal, itemPolys, itemPoints, itemHit, itemRadius, distItem, rayHit, crosses, blocked, reflections, volume, selfIntersects, fromMeasurements,
  triangulate, clipHalf, ceilingRegions, simplifyLine, wallProfile, wallOutline };
})(typeof window !== 'undefined' ? window : globalThis);
