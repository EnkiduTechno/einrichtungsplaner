/* Builds the room for the 3D view: walls (with window and door openings), ceiling and slopes, window niches and
   roof-window niches, floor, doors, furniture and lamp fixtures. Metres; plan x → X, height → Y, plan y → Z.
   Room surfaces face into the room only, so walls between the camera and the room disappear (dollhouse view),
   but they still cast shadows from both sides. */
(function (root) {
'use strict';
const RP = root.RP;
const T = () => root.THREE;
const G = () => RP.geom;
const M = v => v / 100;
const V3 = (x, y, z) => new (T().Vector3)(x, y, z);

/* ---- materials ---- */
const paintCache = new Map();
function paintMat(paint) {
  const key = paint.hex + '|' + paint.finish;
  let m = paintCache.get(key);
  if (!m) {
    const THREE = T();
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(paint.hex), roughness: (RP.catalog.FINISH[paint.finish] || RP.catalog.FINISH.matt).rough, metalness: 0, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
    paintCache.set(key, m);
  }
  return m;
}
const floorCache = new Map();
function floorMat(floor) {
  const f = RP.catalog.FLOORS[floor.type], hex = floor.hex || f.hex, key = floor.type + '|' + hex;
  let m = floorCache.get(key);
  if (!m) {
    const THREE = T();
    m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: f.pattern === 'carpet' ? 1 : f.pattern === 'tiles' ? 0.35 : 0.55, metalness: 0, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
    const tex = RP.textures && RP.textures.floor(f.pattern, hex);
    if (tex) m.map = tex; else m.color = new THREE.Color(hex);
    floorCache.set(key, m);
  }
  return m;
}
let glassMat = null;
function glass() {
  if (!glassMat) { const THREE = T(); glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe0ea, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }); }
  return glassMat;
}

/* ---- geometry helpers ---- */
/* triangles of convex (or simple, via triangulate) polygons given as THREE.Vector3 in metres, turned to face `want` */
function polysToGeo(polys, want, uvFn) {
  const THREE = T(), pos = [], uv = [];
  polys.forEach(pts => {
    if (pts.length < 3) return;
    const nrm = V3(0, 0, 0);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nrm.x += (a.y - b.y) * (a.z + b.z); nrm.y += (a.z - b.z) * (a.x + b.x); nrm.z += (a.x - b.x) * (a.y + b.y); }
    const P = nrm.dot(want) < 0 ? pts.slice().reverse() : pts;
    for (let i = 1; i < P.length - 1; i++) [P[0], P[i], P[i + 1]].forEach(v => { pos.push(v.x, v.y, v.z); if (uvFn) uv.push(...uvFn(v)); });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uvFn) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
function mesh(geo, m, data, shadow) {
  const me = new (T().Mesh)(geo, m); me.receiveShadow = true; me.castShadow = shadow !== false; if (data) me.userData = data; return me;
}
/* box oriented along a wall: len along u, h up, dep along the inward normal; centre c (cm) */
function wallBox(w, len, h, dep, c, m) {
  const THREE = T(), me = new THREE.Mesh(new THREE.BoxGeometry(M(len), M(h), M(dep)), m);
  me.position.set(M(c[0]), M(c[2]), M(c[1])); me.rotation.y = Math.atan2(-w.uy, w.ux); me.castShadow = true; me.receiveShadow = true; return me;
}

/* a surface with colour layers gets its own canvas texture; plain surfaces share the paint material */
function surfaceMat(fr, paint, layers) {
  if (!layers || !layers.length || !fr || !RP.textures || !RP.textures.design) return paintMat(paint);
  const tex = RP.textures.design(fr, paint.hex, layers); if (!tex) return paintMat(paint);
  const THREE = T(), m = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: (RP.catalog.FINISH[paint.finish] || RP.catalog.FINISH.matt).rough, metalness: 0, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
  m.userData.own = true; m.userData.ownMap = true; return m;
}

/* Details on a wall (door leaf, frames) are hidden while the camera is behind that wall, and hidden objects cast no
   shadow in three.js. A twin with an invisible material keeps casting the shadow, so the sun never leaks through a door. */
let ghostMat = null;
function shadowTwin(root, obj) {
  if (!obj.isMesh || obj.material === glassMat) return;
  if (!ghostMat) ghostMat = new (T().MeshBasicMaterial)({ colorWrite: false, depthWrite: false });
  const t = new (T().Mesh)(obj.geometry, ghostMat); t.position.copy(obj.position); t.rotation.copy(obj.rotation); t.scale.copy(obj.scale);
  t.castShadow = true; t.receiveShadow = false; t.userData = { twin: true }; obj.castShadow = false; root.add(t);
}

/* ---- the room shell ---- */
function revealPaint(P, op) {
  if (op.revealPaint) return op.revealPaint;
  if (op.type === 'roof') { const s = P.room.slopes.find(x => x.wall === op.wall); if (s) return s.paint; }
  return P.room.walls[op.wall] ? P.room.walls[op.wall].paint : RP.project.WHITE;
}
function buildShell(P, g, out) {
  const THREE = T(), root = out.group, ops = P.room.openings;
  // walls
  g.walls.forEach((w, i) => {
    const o = G().wallOutline(g, i, ops);
    const shape = new THREE.Shape(o.outer.map(([a, z]) => new THREE.Vector2(a, z)));
    o.holes.forEach(h => shape.holes.push(new THREE.Path(h.map(([a, z]) => new THREE.Vector2(a, z)))));
    const geo = new THREE.ShapeGeometry(shape), pos = geo.attributes.position;
    const fr = RP.design.frame(P, g, 'wall:' + i), uv = geo.attributes.uv, fw = (fr.x1 - fr.x0) || 1, fh = (fr.y1 - fr.y0) || 1;
    for (let k = 0; k < pos.count; k++) { const a = pos.getX(k), z = pos.getY(k); pos.setXYZ(k, M(w.x1 + w.ux * a), M(z), M(w.y1 + w.uy * a)); uv.setXY(k, (a - fr.x0) / fw, (z - fr.y0) / fh); }
    const idx = geo.index, p = k => V3(pos.getX(idx.getX(k)), pos.getY(idx.getX(k)), pos.getZ(idx.getX(k)));
    if (idx.count >= 3) {
      const n = p(1).sub(p(0)).cross(p(2).sub(p(0)));
      if (n.x * w.nx + n.z * w.ny < 0) for (let t = 0; t < idx.count; t += 3) { const x = idx.getX(t + 1); idx.setX(t + 1, idx.getX(t + 2)); idx.setX(t + 2, x); }
    }
    geo.computeVertexNormals();
    root.add(mesh(geo, surfaceMat(fr, P.room.walls[i].paint, P.room.walls[i].design), { surface: 'wall:' + i }));
    out.walls.push({ i, p: V3(M(w.x1), 0, M(w.y1)), n: V3(w.nx, 0, w.ny), o });
  });
  // ceiling and slopes
  const byId = {};
  G().ceilingRegions(g, ops).forEach(r => { const id = r.kind === 'slope' ? 'slope:' + r.slopeId : 'ceiling'; (byId[id] = byId[id] || []).push(r.poly.map(([x, y]) => V3(M(x), M(r.z(x, y)), M(y)))); });
  Object.entries(byId).forEach(([id, polys]) => {
    const sl = id.startsWith('slope:') && P.room.slopes.find(s => 'slope:' + s.id === id);
    const fr = RP.design.frame(P, g, id), fw = fr ? (fr.x1 - fr.x0) || 1 : 1, fh = fr ? (fr.y1 - fr.y0) || 1 : 1;
    const uvFn = fr && fr.fromPlan ? v => { const q = fr.fromPlan(v.x * 100, v.z * 100); return [(q[0] - fr.x0) / fw, (q[1] - fr.y0) / fh]; } : null;
    root.add(mesh(polysToGeo(polys, V3(0, -1, 0), uvFn), surfaceMat(fr, sl ? sl.paint : P.room.ceilPaint, sl ? sl.design : P.room.ceilDesign), { surface: id }));
  });
  // floor
  const tris = G().triangulate(g.pts).map(t => t.map(k => V3(M(g.pts[k][0]), 0, M(g.pts[k][1]))));
  root.add(mesh(polysToGeo(tris, V3(0, 1, 0), v => [v.x / 2, -v.z / 2]), floorMat(P.room.floor), { surface: 'floor' }));
  // openings
  ops.forEach(op => {
    if (op.type === 'roof') return roofNiche(P, g, op, out);
    if (op.type === 'skylight') { const z = M(g.flat - 0.5), hw = M(op.width / 2), hl = M(op.length / 2), x = M(op.x), y = M(op.y);
      root.add(mesh(polysToGeo([[V3(x - hw, z, y - hl), V3(x + hw, z, y - hl), V3(x + hw, z, y + hl), V3(x - hw, z, y + hl)]], V3(0, -1, 0)), glass(), null, false)); return; }
    const w = g.walls[op.wall]; if (!w) return;
    const o = out.walls[op.wall].o;
    const a0 = Math.max(0.5, op.offset), a1 = Math.min(w.len - 0.5, op.offset + op.width); if (a1 - a0 < 1) return;
    const fromFloor = op.type === 'door' || op.type === 'openwall' || ((op.type === 'niche' || op.type === 'bay') && op.zb <= 0.5);
    const zb = fromFloor ? 0 : Math.max(0.5, op.zb);
    const top = Math.min(op.zt, o.profile.reduce((m, [a, z]) => a > a0 && a < a1 ? Math.min(m, z) : m, Math.min(o.topAt(a0), o.topAt(a1))) - 1);
    if (top - zb < 1) return;
    const at = (a, t) => [w.x1 + w.ux * a - w.nx * t, w.y1 + w.uy * a - w.ny * t];
    const P3 = (a, t, z) => { const q = at(a, t); return V3(M(q[0]), M(z), M(q[1])); };
    const wp = V3(M(w.x1), 0, M(w.y1)), wn = V3(w.nx, 0, w.ny);
    const detail = obj => { root.add(obj); out.detail.push({ obj, p: wp, n: wn }); shadowTwin(root, obj); return obj; };
    const rp = paintMat(revealPaint(P, op)), sid = { surface: 'reveal:' + op.id };
    if (op.type === 'door') {
      const leaf = new (T().MeshStandardMaterial)({ color: new (T().Color)(op.leafHex), roughness: 0.5 }); leaf.userData.own = true;
      const fm = RP.furniture3d.mat(P.room.frameHex, 0.5), am = (a0 + a1) / 2, c = at(am, -2.5);
      if (op.style === 'double') [-1, 1].forEach(s => { const cc = at(am + s * (a1 - a0) / 4, -2.5); detail(wallBox(w, (a1 - a0) / 2 - 1, top - 1, 4, [cc[0], cc[1], (top - 1) / 2], leaf)).userData = { surface: 'door:' + op.id }; });
      else detail(wallBox(w, a1 - a0 - 1, top - 1, 4, [c[0], c[1], (top - 1) / 2], leaf)).userData = { surface: 'door:' + op.id };
      const f = at(am, -1);
      detail(wallBox(w, a1 - a0 + 12, 6, 2, [f[0], f[1], top + 3], fm));
      [a0 - 3, a1 + 3].forEach(a => { const q = at(a, -1); detail(wallBox(w, 6, top + 6, 2, [q[0], q[1], (top + 6) / 2], fm)); });
      return;
    }
    if (op.type === 'openwall') return;
    const d = op.depth >= 3 ? op.depth : 0, k = d ? Math.min(op.splay || 0, (a1 - a0) / 2 - 1) : 0;
    if (d) {
      const faces = [];
      if (zb > 0.5) root.add(mesh(polysToGeo([[P3(a0, 0, zb), P3(a1, 0, zb), P3(a1 - k, d, zb), P3(a0 + k, d, zb)]], V3(0, 1, 0)), rp, sid));
      else root.add(mesh(polysToGeo([[P3(a0, 0, 0.05), P3(a1, 0, 0.05), P3(a1 - k, d, 0.05), P3(a0 + k, d, 0.05)]], V3(0, 1, 0), v => [v.x / 2, -v.z / 2]), floorMat(P.room.floor), { surface: 'floor' }));
      faces.push([[P3(a0, 0, top), P3(a1, 0, top), P3(a1 - k, d, top), P3(a0 + k, d, top)], V3(0, -1, 0)]);
      faces.push([[P3(a0, 0, zb), P3(a0 + k, d, zb), P3(a0 + k, d, top), P3(a0, 0, top)], V3(w.ux, 0, w.uy)]);
      faces.push([[P3(a1, 0, zb), P3(a1 - k, d, zb), P3(a1 - k, d, top), P3(a1, 0, top)], V3(-w.ux, 0, -w.uy)]);
      if (op.type === 'niche') faces.push([[P3(a0 + k, d, zb), P3(a1 - k, d, zb), P3(a1 - k, d, top), P3(a0 + k, d, top)], wn]);
      faces.forEach(([pts, want]) => root.add(mesh(polysToGeo([pts], want), rp, sid)));
    }
    if (op.type === 'niche') return;
    // glass and frame at the back of the niche (or in the wall plane)
    const ga0 = a0 + k, ga1 = a1 - k, gt = d ? d - 1 : 0;
    detail(mesh(polysToGeo([[P3(ga0, gt, zb), P3(ga1, gt, zb), P3(ga1, gt, top), P3(ga0, gt, top)]], wn), glass(), null, false));
    const fm = RP.furniture3d.mat(P.room.frameHex, 0.45), fw = 6, fd = 7, gm = (ga0 + ga1) / 2, c = at(gm, gt - fd / 2 + 1);
    detail(wallBox(w, ga1 - ga0, fw, fd, [c[0], c[1], top - fw / 2], fm));
    detail(wallBox(w, ga1 - ga0, fw, fd, [c[0], c[1], zb + fw / 2], fm));
    [ga0 + fw / 2, ga1 - fw / 2].concat(ga1 - ga0 > 95 ? [gm] : []).forEach(a => { const q = at(a, gt - fd / 2 + 1); detail(wallBox(w, fw, top - zb, fd, [q[0], q[1], (zb + top) / 2], fm)); });
  });
}
function roofNiche(P, g, op, out) {
  const THREE = T(), ng = G().roofNiche(g, op); if (!ng) return;
  const w = ng.w, root = out.group, rp = paintMat(revealPaint(P, op)), sid = { surface: 'reveal:' + op.id };
  const P3 = (a, s) => V3(M(w.x1 + w.ux * a + w.nx * s[0]), M(s[1]), M(w.y1 + w.uy * a + w.ny * s[0]));
  const sec = ng.sec, cx = sec.reduce((s, p) => s + p[0], 0) / sec.length, cz = sec.reduce((s, p) => s + p[1], 0) / sec.length;
  const towards = (p, q) => { let nt = -(q[1] - p[1]), nz = q[0] - p[0]; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; if (nt * (cx - mx) + nz * (cz - mz) < 0) { nt = -nt; nz = -nz; } return V3(w.nx * nt, nz, w.ny * nt); };
  const quad = (a0, a1, p, q, m, data, shadow) => mesh(polysToGeo([[P3(a0, p), P3(a1, p), P3(a1, q), P3(a0, q)]], towards(p, q)), m, data, shadow);
  [[sec[0], sec[1]], [sec[1], sec[2]], [sec[3], sec[4]]].forEach(([p, q]) => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5) root.add(quad(ng.a0, ng.a1, p, q, rp, sid)); });
  // end caps
  const capTris = THREE.ShapeUtils.triangulateShape(sec.map(([t, z]) => new THREE.Vector2(t, z)), []);
  [[ng.a0, V3(w.ux, 0, w.uy)], [ng.a1, V3(-w.ux, 0, -w.uy)]].forEach(([a, want]) => root.add(mesh(polysToGeo(capTris.map(tri => tri.map(i => P3(a, sec[i]))), want), rp, sid)));
  // glass, beams, frames
  const fm = RP.furniture3d.mat(P.room.frameHex, 0.45), gp = V3(M(w.x1 + w.nx * ng.W0[0]), M(ng.W0[1]), M(w.y1 + w.ny * ng.W0[0])), gn = V3(w.nx * ng.sa, -ng.ca, w.ny * ng.sa);
  const off = (s, dd) => [s[0] + ng.sa * dd, s[1] - ng.ca * dd];
  ng.parts.forEach(pt => {
    if (pt.type === 'win') {
      const gq = mesh(polysToGeo([[P3(pt.a0, ng.W0), P3(pt.a1, ng.W0), P3(pt.a1, ng.W1), P3(pt.a0, ng.W1)]], gn), glass(), null, false);
      root.add(gq); out.detail.push({ obj: gq, p: gp, n: gn });
      const fr = (a0, a1, s0, s1) => { const geo = polysToGeo([[P3(a0, s0), P3(a1, s0), P3(a1, s1), P3(a0, s1)]], gn); const me = mesh(geo, fm); root.add(me); out.detail.push({ obj: me, p: gp, n: gn }); shadowTwin(root, me); };
      const f = 6, i0 = off(ng.W0, 3), i1 = off(ng.W1, 3);
      const along = (s, dd) => [s[0] + ng.ca * dd, s[1] + ng.sa * dd];
      fr(pt.a0, pt.a1, i0, along(i0, f)); fr(pt.a0, pt.a1, along(i1, -f), i1); fr(pt.a0, pt.a0 + f, i0, i1); fr(pt.a1 - f, pt.a1, i0, i1);
    } else if (ng.bd > 0.5) {
      root.add(quad(pt.a0, pt.a1, ng.B0, ng.B1, rp, sid));
      const cap = (a, want) => root.add(mesh(polysToGeo([[P3(a, ng.W0), P3(a, ng.W1), P3(a, ng.B1), P3(a, ng.B0)]], want), rp, sid));
      cap(pt.a0, V3(-w.ux, 0, -w.uy)); cap(pt.a1, V3(w.ux, 0, w.uy));
    }
  });
}

/* ---- furniture and lamps ---- */
/* height of the top surface something can stand or lie on: mattress for beds, seat for sofas */
function topOf(o) {
  const b = (RP.catalog.MODELS[o.model] || {}).build;
  if (b === 'bed') return o.z + (o.opts.style === 'futon' ? 15 : o.opts.style === 'polster' ? o.h - 8 : o.h - 12) + o.opts.mh + 4;
  if (b === 'sofa') return o.z + 47;
  return o.z + o.h;
}
function surfaceUnder(P, it) {
  let top = 0;
  P.items.forEach(o => { if (o.id === it.id || o.kind !== 'furniture' || o.h < 20 || ['art', 'curtain', 'cushion', 'plant', 'mirror'].includes((RP.catalog.MODELS[o.model] || {}).build)) return; const t = topOf(o); if (t > top && t <= 160 && G().itemHit(o, it.x, it.y)) top = t; });
  return top;
}
/* height of the lamp's base: ceiling lamps hang from the ceiling above them, table lamps stand on what is under them */
function lampBase(P, g, it) {
  const m = RP.catalog.MODELS[it.model] || {}, drop = it.opts && it.opts.drop != null ? it.opts.drop : 0;
  if (it.ceil) { const c = G().ceilAt(g, it.x, it.y); return { z: Math.max(0, c - it.h - drop), drop: Math.min(drop, c - it.h) }; }
  if (it.model === 'lamp_table' && it.z < 1) return { z: surfaceUnder(P, it), drop: 0 };
  return { z: it.z, drop: 0, m };
}
function buildItems(P, g, out) {
  const THREE = T();
  P.items.forEach((it, idx) => {
    const base = it.kind === 'lamp' ? lampBase(P, g, it) : { z: it.model === 'cushion' && it.z < 1 ? surfaceUnder(P, it) : it.z, drop: 0 };
    const { group, anchors } = RP.furniture3d.build(it, { drop: base.drop });
    group.position.set(M(it.x), M(base.z), M(it.y)); group.rotation.y = -it.rot * Math.PI / 180;
    group.traverse(o => { if (o.isMesh) o.userData = { item: it.id }; });
    out.group.add(group); group.updateMatrixWorld(true);
    if (it.kind === 'lamp') {
      const m = RP.catalog.MODELS[it.model];
      out.lamps.push({ it, idx, dist: it.model === 'lamp_pendant' ? (it.opts.shade === 'glas' ? 'omni' : it.opts.shade === 'metall' ? 'down' : 'shade') : m.dist,
        anchors: anchors.map(a => ({ pos: V3(M(a.pos[0]), M(a.pos[1]), M(a.pos[2])).applyMatrix4(group.matrixWorld),
          dir: a.dir ? V3(a.dir[0], a.dir[1], a.dir[2]).transformDirection(group.matrixWorld) : null, panel: a.panel, quat: group.quaternion.clone() })) });
    }
  });
}

/* everything: { group, walls, detail, lamps, center, size } */
function build(P) {
  const THREE = T(), g = G().build(P.room);
  const out = { group: new THREE.Group(), walls: [], detail: [], lamps: [], g };
  buildShell(P, g, out); buildItems(P, g, out);
  out.center = V3(M((g.bbox.x0 + g.bbox.x1) / 2), M(g.flat / 2), M((g.bbox.y0 + g.bbox.y1) / 2));
  out.size = V3(M(g.bbox.x1 - g.bbox.x0), M(g.flat), M(g.bbox.y1 - g.bbox.y0));
  return out;
}
function dispose(group) {
  group.traverse(o => { if (o.isMesh && !o.userData.twin) { o.geometry.dispose(); [].concat(o.material).forEach(m => { if (m.userData && m.userData.own) { if (m.userData.ownMap && m.map) m.map.dispose(); m.dispose(); } }); } });
}

RP.scene3d = { build, dispose, surfaceUnder, lampBase, paintMat };
})(typeof window !== 'undefined' ? window : globalThis);
