/* 3D models of furniture and lamps. Every builder works in the item's own frame, in cm:
   x = width (left → right), y = height from the item's base, z = depth (back −, front +). The scene converts to metres. */
(function (root) {
'use strict';
const RP = root.RP;
const T = () => root.THREE;
const M = v => v / 100;

/* shared materials (never disposed); `own` materials (lamp glow) are disposed with the scene */
const cache = new Map();
function mat(hex, rough, extra) {
  const key = hex + '|' + rough + '|' + (extra ? JSON.stringify(extra) : '');
  let m = cache.get(key);
  if (!m) { m = new (T().MeshStandardMaterial)(Object.assign({ color: new (T().Color)(hex), roughness: rough, metalness: 0 }, extra || {})); cache.set(key, m); }
  return m;
}
const mix = (a, b, t) => { const A = new (T().Color)(a), B = new (T().Color)(b); return '#' + A.lerp(B, t).getHexString(); };

function addMesh(parent, geo, m, x, y, z) { const me = new (T().Mesh)(geo, m); me.position.set(M(x), M(y), M(z)); me.castShadow = true; me.receiveShadow = true; parent.add(me); return me; }
/* box by size [w, h, d] with its bottom-centre at (x, y0, z) */
const box = (p, w, h, d, x, y0, z, m) => addMesh(p, new (T().BoxGeometry)(M(Math.max(0.1, w)), M(Math.max(0.1, h)), M(Math.max(0.1, d))), m, x, y0 + h / 2, z);
const cyl = (p, rt, rb, h, x, y0, z, m, seg, open) => addMesh(p, new (T().CylinderGeometry)(M(rt), M(rb), M(Math.max(0.1, h)), seg || 24, 1, !!open), m, x, y0 + h / 2, z);

/* footprint of non-rectangular shapes, extruded upwards */
function prism(p, it, y0, h, m) {
  const THREE = T(), polys = RP.geom.localShapes(it);
  polys.forEach(poly => {
    const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(M(x), M(-y))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: M(Math.max(0.1, h)), bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); geo.translate(0, M(y0), 0);
    addMesh(p, geo, m, 0, 0, 0);
  });
}

const B = {};
B.box = (g, it) => {
  const m = mat(it.color, 0.6);
  if (it.shape === 'rect') box(g, it.w, it.h, it.d, 0, 0, 0, m);
  else if (it.shape === 'round') { const c = cyl(g, it.w / 2, it.w / 2, it.h, 0, 0, 0, m, 40); c.scale.z = it.d / it.w; }
  else prism(g, it, 0, it.h, m);
};
B.alex = (g, it) => {
  const W = it.w, D = it.d, H = it.h, top = 2.5, ap = 10, leg = 3, mt = mat(it.color, 0.45), ml = mat(it.color2, 0.4);
  box(g, W, top, D, 0, H - top, 0, mt);
  box(g, W - 2 * leg - 4, ap, D - 10, 0, H - top - ap, -3, mt);
  const fw = (W - 2 * leg - 6) / 2 - 0.4;
  [-1, 1].forEach(s => box(g, fw, ap - 1, 1.6, s * (fw / 2 + 0.4), H - top - ap + 0.5, D / 2 - 5.2, mt));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, leg, H - top, leg, sx * (W / 2 - leg / 2 - 1.5), 0, sz * (D / 2 - leg / 2 - 1.5), ml));
  [-1, 1].forEach(sz => box(g, W - 2 * leg - 3, 3, 1.5, 0, H - top - 3, sz * (D / 2 - 2.2), ml));
};
B.desk = (g, it) => {
  const W = it.w, D = it.d, H = it.h, top = 3, mt = mat(it.color, 0.5), ml = mat(it.color2, 0.45);
  if (it.shape !== 'rect') { prism(g, it, H - top, top, mt); }
  else box(g, W, top, D, 0, H - top, 0, mt);
  const legs = it.shape === 'rect' ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [sx * (W / 2 - 4), sz * (D / 2 - 4)]) : RP.geom.localShapes(it)[0].map(([x, y]) => [x * 0.92, y * 0.92]);
  legs.forEach(([x, z]) => box(g, 5, H - top, 5, x, 0, z, ml));
  const n = it.opts.drawers || 0;
  if (n > 0 && it.shape === 'rect') {
    const side = it.opts.drawerSide === 'links' ? -1 : 1, dw = Math.min(42, W / 3), dh = Math.min(16 * n, H - top - 10);
    box(g, dw, dh, D - 8, side * (W / 2 - dw / 2 - 6), H - top - dh, 0, mt);
    for (let i = 0; i < n; i++) box(g, dw - 1, dh / n - 0.8, 1.2, side * (W / 2 - dw / 2 - 6), H - top - dh + i * dh / n + 0.4, D / 2 - 4, mt);
  }
};
const BED = { schlicht: [3, 5, 5], kopfteil: [3, 7, 3], polster: [8, 12, 8], futon: [2, 2, 2] };
/* mattress size that fits inside a bed of this outer size */
function mattressOf(it) { const m = BED[it.opts.style] || BED.schlicht; return { w: Math.max(40, it.w - 2 * m[0]), d: Math.max(80, it.d - m[1] - m[2]), off: (m[1] - m[2]) / 2 }; }
function outerFor(style, mw, md) { const m = BED[style] || BED.schlicht; return { w: mw + 2 * m[0], d: md + m[1] + m[2] }; }
B.bed = (g, it) => {
  const W = it.w, D = it.d, H = it.h, st = it.opts.style, mt = mat(it.color, st === 'polster' ? 0.95 : 0.55), mm = mat('#eeebe4', 0.95), ml = mat(it.color2, 0.98), mp = mat(mix(it.color2, '#ffffff', 0.25), 0.98);
  const mz = mattressOf(it), mh = it.opts.mh, hz = -D / 2, fz = D / 2;
  let mBottom;
  if (st === 'futon') { box(g, W, 15, D, 0, 0, 0, mt); mBottom = 15; }
  else if (st === 'polster') {
    box(g, W, H, 8, 0, 0, fz - 4, mt); [-1, 1].forEach(s => box(g, 8, H, D - 8, s * (W / 2 - 4), 0, -4, mt));
    box(g, W - 16, 6, D - 16, 0, H - 14, 0, mt); box(g, W, Math.max(H, it.opts.headH || 110), 12, 0, 0, hz + 6, mt); mBottom = H - 8;
  } else {
    const r = 3, legH = 8;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 6, legH, 6, sx * (W / 2 - 3), 0, sz * (D / 2 - 3), mt));
    [-1, 1].forEach(s => box(g, r, H - legH, D, s * (W / 2 - r / 2), legH, 0, mt));
    box(g, W, H - legH, r, 0, legH, fz - r / 2, mt); box(g, W, H - legH, r, 0, legH, hz + r / 2, mt);
    box(g, W - 2 * r, 2, D - 2 * r, 0, H - 14, 0, mt);
    if (st === 'kopfteil' && it.opts.headH > H) box(g, W, it.opts.headH, 5, 0, 0, hz + 2.5, mt);
    mBottom = H - 12;
  }
  const cz = mz.off;
  box(g, mz.w, mh, mz.d, 0, mBottom, cz, mm);
  const topY = mBottom + mh;
  box(g, mz.w + 3, 5, mz.d * 0.7, 0, topY - 1.5, cz + mz.d * 0.15 + 1, ml);
  const n = it.opts.pillows || 0;
  if (n) { const pw = Math.min(80, (mz.w - 6) / n - 3); for (let i = 0; i < n; i++) box(g, pw, 11, 42, (i - (n - 1) / 2) * (pw + 3), topY - 1, cz - mz.d / 2 + 25, mp); }
};
B.dresser = (g, it) => {
  const W = it.w, D = it.d, H = it.h, m = mat(it.color, 0.5), kn = mat('#3b3b3b', 0.4, { metalness: 0.3 });
  box(g, W, H - 3, D - 1.6, 0, 3, -0.8, m); box(g, W - 4, 3, D - 6, 0, 0, -2, m);
  const cols = it.opts.cols || 1, rows = it.opts.drawers || 3, fw = (W - 1) / cols, fh = (H - 4) / rows;
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -W / 2 + 0.5 + fw * (c + 0.5), y = 3.5 + fh * r;
    box(g, fw - 0.5, fh - 0.5, 1.6, x, y, D / 2 - 0.8, m);
    box(g, Math.min(12, fw * 0.3), 1, 1.2, x, y + fh - 6, D / 2 + 0.6, kn);
  }
};
B.wardrobe = (g, it) => {
  const W = it.w, D = it.d, H = it.h, m = mat(it.color, 0.5), kn = mat('#3b3b3b', 0.4, { metalness: 0.3 });
  box(g, W, H, D - 2, 0, 0, -1, m);
  const n = Math.max(1, it.opts.doors || 2), dw = W / n;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + dw * (i + 0.5); box(g, dw - 0.4, H - 1, 1.8, x, 0.5, D / 2 - 0.9, m);
    box(g, 1, 20, 1.2, x + (i % 2 ? -1 : 1) * (dw / 2 - 5), H * 0.5 - 10, D / 2 + 0.6, kn);
  }
};
B.shelf = (g, it) => {
  const W = it.w, D = it.d, H = it.h, t = 1.8, m = mat(it.color, 0.5);
  [-1, 1].forEach(s => box(g, t, H, D, s * (W / 2 - t / 2), 0, 0, m));
  box(g, W, t, D, 0, H - t, 0, m); box(g, W - 2 * t, 6, D - 2, 0, 0, 1, m); box(g, W - 2 * t, H - t, 0.6, 0, 0, -D / 2 + 0.3, m);
  const n = it.opts.shelves || 4;
  for (let i = 1; i < n; i++) box(g, W - 2 * t, t, D - 2, 0, 6 + (H - 6 - t) * i / n, 1, m);
};
B.cubes = (g, it) => {
  const W = it.w, D = it.d, H = it.h, t = 3.8, ti = 1.5, m = mat(it.color, 0.5), c = it.opts.cols || 2, r = it.opts.rows || 4;
  [-1, 1].forEach(s => box(g, t, H, D, s * (W / 2 - t / 2), 0, 0, m));
  box(g, W - 2 * t, t, D, 0, 0, 0, m); box(g, W - 2 * t, t, D, 0, H - t, 0, m);
  for (let i = 1; i < c; i++) box(g, ti, H - 2 * t, D - 0.5, -W / 2 + t + (W - 2 * t) * i / c, t, 0, m);
  for (let j = 1; j < r; j++) box(g, W - 2 * t, ti, D - 0.5, 0, t + (H - 2 * t) * j / r - ti / 2, 0, m);
};
B.sofa = (g, it) => {
  const W = it.w, D = it.d, H = it.h, n = it.opts.seats || 3, arm = n === 1 ? 14 : 16, back = 22, legH = 8;
  const mf = mat(it.color, 0.97), ml = mat(it.color2, 0.5);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 4, legH, 4, sx * (W / 2 - 6), 0, sz * (D / 2 - 6), ml));
  box(g, W, 28, D, 0, legH, 0, mf);
  [-1, 1].forEach(s => box(g, arm, 58, D, s * (W / 2 - arm / 2), legH, 0, mf));
  box(g, W - 2 * arm, H - legH - 28, back, 0, legH + 28, -D / 2 + back / 2, mf);
  const sw = (W - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    box(g, sw - 1, 11, D - back - 2, -W / 2 + arm + sw * (i + 0.5), legH + 28, back / 2, mf);
    box(g, sw - 3, Math.max(10, H - legH - 46), 12, -W / 2 + arm + sw * (i + 0.5), legH + 39, -D / 2 + back + 5, mf);
  }
};
B.table = (g, it) => {
  const W = it.w, D = it.d, H = it.h, m = mat(it.color, 0.5);
  if (it.shape === 'round') {
    const c = cyl(g, W / 2, W / 2, 3.5, 0, H - 3.5, 0, m, 48); c.scale.z = D / W;
    cyl(g, 4, 4, H - 3.5, 0, 0, 0, m, 16); cyl(g, Math.min(25, W / 4), Math.min(28, W / 3.5), 2, 0, 0, 0, m, 32);
  } else {
    box(g, W, 3.5, D, 0, H - 3.5, 0, m);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 6, H - 3.5, 6, sx * (W / 2 - 6), 0, sz * (D / 2 - 6), m));
  }
};
B.chair = (g, it) => {
  const m = mat(it.color, 0.5), sh = 45, W = it.w, D = it.d;
  box(g, W, 4, D - 4, 0, sh - 4, 2, m);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 3, sx && sz < 0 ? it.h : sh - 4, 3, sx * (W / 2 - 2), 0, sz * (D / 2 - 2), m));
  box(g, W - 2, 22, 2.5, 0, it.h - 24, -D / 2 + 2, m);
};
B.officechair = (g, it) => {
  const md = mat(it.color, 0.45), mf = mat(it.color2, 0.97);
  for (let i = 0; i < 5; i++) { const b = box(g, 30, 3, 4, 0, 4, 0, md); b.geometry.translate(M(15), 0, 0); b.rotation.y = i * Math.PI * 2 / 5; }
  cyl(g, 2.5, 2.5, 38, 0, 6, 0, md, 12);
  box(g, 50, 8, 48, 0, 44, 2, mf);
  const back = box(g, 46, it.h - 58, 6, 0, 56, -it.d / 2 + 8, mf); back.rotation.x = -0.08;
};
B.tv = (g, it) => { box(g, it.w, it.h, Math.min(5, it.d), 0, 0, 0, mat(it.color, 0.25)); };
B.rug = (g, it) => {
  const m = mat(it.color, 1);
  if (it.shape === 'round') { const c = cyl(g, it.w / 2, it.w / 2, Math.max(0.8, it.h), 0, 0, 0, m, 48); c.scale.z = it.d / it.w; c.castShadow = false; }
  else box(g, it.w, Math.max(0.8, it.h), it.d, 0, 0, 0, m).castShadow = false;
};
B.radiator = (g, it) => {
  const m = mat(it.color, 0.4), n = Math.max(2, Math.floor(it.w / 5));
  for (let i = 0; i < n; i++) box(g, 3, it.h, it.d, -it.w / 2 + (i + 0.5) * it.w / n, 0, 0, m);
  box(g, it.w, 2, it.d + 1, 0, it.h - 2, 0, m);
};

/* ---- PAX-style wardrobe ---- */
function rng(str) { let h = 2166136261; for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); } let s = h >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
B.pax = (g, it) => {
  const X = RP.pax, c = it.pax || X.norm({}), W = X.width(c), H = c.h, fd = c.d, D = X.depth(c), t = 1.8;
  const mb = mat(it.color, 0.55), mf = mat(it.color2, 0.45), metal = mat('#9a9a9a', 0.35, { metalness: 0.6 }), dark = mat('#2b2b2b', 0.4, { metalness: 0.3 });
  const back = -D / 2, front = back + fd, showInside = c.open || c.front === 'open' || c.style === 'glas';
  let x = -W / 2;
  c.sections.forEach((sec, si) => {
    const w = sec.w, cx = x + w / 2;
    [x + t / 2, x + w - t / 2].forEach(px => box(g, t, H, fd, px, 0, back + fd / 2, mb));
    box(g, w - 2 * t, t, fd, cx, H - t, back + fd / 2, mb); box(g, w - 2 * t, 5, fd - 2, cx, 0, back + fd / 2 + 1, mb);
    box(g, w - 2 * t, H - 5, 0.4, cx, 5, back + 0.2, mb);
    if (showInside) sec.parts.forEach(p => {
      const iw = w - 2 * t - 0.4, z0 = 5 + p.z;
      if (p.t === 'shelf') box(g, iw, 1.8, fd - 3, cx, z0, back + fd / 2, mb);
      else if (p.t === 'rail') {
        const r = cyl(g, 1.2, 1.2, iw, cx, z0, back + fd / 2, metal, 10); r.rotation.z = Math.PI / 2; r.position.y = M(z0 + 1);
        const rr = rng(it.id + si), n = Math.floor(iw / 7);
        for (let k = 0; k < n; k++) { const len = 70 + rr() * 50, tone = ['#3d4a5c', '#8a8f94', '#e8e4dc', '#6b5844', '#2f2f31', '#b9a38a', '#5f7a6a'][Math.floor(rr() * 7)]; box(g, 2.5, Math.min(len, z0 - 10), fd - 14, x + t + 4 + k * (iw - 6) / Math.max(1, n - 1), Math.max(6, z0 - len), back + fd / 2, mat(tone, 0.95)); }
      }
      else if (p.t === 'drawer' || p.t === 'basket') { box(g, iw, 14, fd - 4, cx, z0, back + fd / 2 - 1, p.t === 'basket' ? mat('#b8b8b8', 0.5, { metalness: 0.4 }) : mb); box(g, iw - 1, 15, 1.6, cx, z0, front - 1.2, mb); }
      else if (p.t === 'shoe') { const sh = box(g, iw, 1.8, fd - 8, cx, z0, back + fd / 2, mb); sh.rotation.x = -0.25; }
      else if (p.t === 'trouser') box(g, iw - 4, 2, fd - 6, cx, z0, back + fd / 2, metal);
    });
    x += w;
  });
  // fronts
  const doors = X.doors(c);
  doors.forEach(d => {
    const dx0 = -W / 2 + d.x0, dw = d.w - 0.3, dy = 3.5, z = front + 1;
    const door = new (T().Group)();
    const panel = (pw, mt, px) => box(door, pw, d.h, 1.8, px, 0, 0, mt);
    if (c.style === 'spiegel') { panel(dw, mf, 0); box(door, dw - 8, d.h - 8, 0.3, 0, 4, 1, mat('#cfd6da', 0.08, { metalness: 0.5 })); }
    else if (c.style === 'glas') { [-1, 1].forEach(sx => box(door, 6, d.h, 2, sx * (dw / 2 - 3), 0, 0, mf)); [0, d.h - 6].forEach(py => box(door, dw - 12, 6, 2, 0, py, 0, mf)); const gl = box(door, dw - 12, d.h - 12, 0.4, 0, 6, 0, new (T().MeshStandardMaterial)({ color: 0xdfe8ec, roughness: 0.1, transparent: true, opacity: 0.25 })); gl.castShadow = false; gl.material.userData.own = true; }
    else {
      panel(dw, mf, 0);
      if (c.style === 'rahmen') { [-1, 1].forEach(sx => box(door, 1.2, d.h - 16, 1, sx * (dw / 2 - 7), 8, 1.2, mf)); [8, d.h - 9.2].forEach(py => box(door, dw - 14, 1.2, 1, 0, py, 1.2, mf)); }
      if (c.style === 'rillen') for (let k = 1; k < Math.floor(dw / 4); k++) box(door, 0.4, d.h - 2, 0.6, -dw / 2 + k * 4, 1, 1, mat(it.color2 === '#ecebe6' ? '#d8d7d2' : '#00000022'.slice(0, 7), 0.6));
    }
    const hx = d.hinge === 'left' ? dw / 2 - 4 : d.hinge === 'right' ? -dw / 2 + 4 : 0;
    if (d.hinge !== 'slide') box(door, 1, 16, 1.5, hx, d.h / 2 - 8, 1.6, dark);
    if (d.hinge === 'slide') { door.position.set(M(dx0 + d.w / 2), M(dy), M(z + 1 + (d.layer ? 0 : 3))); if (c.open && d.layer === 1) door.position.x = M(dx0 - d.w / 2 + 2); }
    else {
      const pivot = new (T().Group)(), side = d.hinge === 'left' ? -1 : 1;
      pivot.position.set(M(dx0 + (side < 0 ? 0 : d.w)), M(dy), M(z)); door.position.set(M(-side * d.w / 2), 0, 0);
      if (c.open) pivot.rotation.y = side * -1.75;
      pivot.add(door); g.add(pivot); return;
    }
    g.add(door);
  });
  if (c.front === 'sliding') { box(g, W, 4, 8, 0, H - 4, front + 4, mb); box(g, W, 2, 8, 0, 0, front + 4, mb); }
};

/* ---- pictures, mirror, ledge ---- */
const artCache = new Map();
function motifTexture(it) {
  if (typeof document === 'undefined') return null;
  const THREE = T(), motif = it.opts.motif;
  if (motif === 'foto' && it.img) {
    const key = it.id + it.img.length; if (artCache.has(key)) return artCache.get(key);
    const img = new Image(), tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace;
    img.onload = () => { tex.needsUpdate = true; if (RP.view3d) RP.view3d.request(); };
    img.src = it.img; artCache.set(key, tex); return tex;
  }
  const key = it.id + motif + it.w + it.h; if (artCache.has(key)) return artCache.get(key);
  const c = document.createElement('canvas'), ar = it.w / it.h; c.width = 512; c.height = Math.round(512 / ar);
  const x = c.getContext('2d'), r = rng(it.id), W = c.width, H = c.height, pal = [['#d8c3a5', '#8e8d8a', '#e98074', '#e85a4f'], ['#2f4858', '#86bbd8', '#f6ae2d', '#f26419'], ['#a3b18a', '#588157', '#3a5a40', '#dad7cd'], ['#264653', '#2a9d8f', '#e9c46a', '#f4a261']][Math.floor(r() * 4)];
  x.fillStyle = '#f3efe6'; x.fillRect(0, 0, W, H);
  if (motif === 'landschaft') { for (let i = 0; i < 4; i++) { x.fillStyle = pal[i]; x.beginPath(); x.moveTo(0, H); for (let k = 0; k <= 8; k++) x.lineTo(W * k / 8, H * (0.45 + i * 0.13) + (r() - 0.5) * H * 0.12); x.lineTo(W, H); x.fill(); } x.fillStyle = pal[3]; x.beginPath(); x.arc(W * (0.2 + r() * 0.6), H * 0.25, W * 0.08, 0, 7); x.fill(); }
  else if (motif === 'linien') { x.strokeStyle = '#1f1f1f'; x.lineWidth = 4; x.beginPath(); x.moveTo(W * 0.1, H * 0.5); for (let k = 0; k < 9; k++) x.bezierCurveTo(W * r(), H * r(), W * r(), H * r(), W * (0.15 + 0.7 * r()), H * (0.15 + 0.7 * r())); x.stroke(); }
  else if (motif === 'kreise') { for (let i = 0; i < 5; i++) { x.fillStyle = pal[i % 4]; x.globalAlpha = 0.85; x.beginPath(); x.arc(W * (0.2 + r() * 0.6), H * (0.2 + r() * 0.6), W * (0.08 + r() * 0.2), 0, 7); x.fill(); } x.globalAlpha = 1; }
  else if (motif === 'foto') { x.fillStyle = '#ccc8bf'; x.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.8); x.fillStyle = '#7d7a72'; x.font = `${Math.round(W / 9)}px sans-serif`; x.textAlign = 'center'; x.fillText('Foto', W / 2, H / 2 + W / 30); }
  else { for (let i = 0; i < 6; i++) { x.fillStyle = pal[i % 4]; x.beginPath(); const cx = W * r(), cy = H * r(), rr2 = W * (0.15 + r() * 0.3); x.ellipse(cx, cy, rr2, rr2 * (0.5 + r()), r() * 3, 0, 7); x.fill(); } }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; artCache.set(key, tex); return tex;
}
B.art = (g, it) => {
  const fw = it.opts.fw, m = it.opts.mat, d = Math.max(2, it.d), mf = mat(it.color, 0.5);
  box(g, it.w, fw, d, 0, 0, 0, mf); box(g, it.w, fw, d, 0, it.h - fw, 0, mf);
  [-1, 1].forEach(s => box(g, fw, it.h - 2 * fw, d, s * (it.w / 2 - fw / 2), fw, 0, mf));
  const iw = it.w - 2 * fw, ih = it.h - 2 * fw;
  if (m > 0) box(g, iw, ih, 0.6, 0, fw, -d / 2 + 0.8, mat(it.color2, 0.9));
  const pw = Math.max(1, iw - 2 * m), ph = Math.max(1, ih - 2 * m), tex = motifTexture(it);
  const pm = new (T().MeshStandardMaterial)({ color: tex ? 0xffffff : 0xcfc8bb, map: tex || null, roughness: 0.7 }); pm.userData.own = true;
  const pic = addMesh(g, new (T().PlaneGeometry)(M(pw), M(ph)), pm, 0, fw + m + ph / 2, -d / 2 + 1.2); pic.castShadow = false;
};
B.mirror = (g, it) => {
  const fw = 3, mf = mat(it.color, 0.5), d = Math.max(2, it.d);
  box(g, it.w, fw, d, 0, 0, 0, mf); box(g, it.w, fw, d, 0, it.h - fw, 0, mf); [-1, 1].forEach(s => box(g, fw, it.h - 2 * fw, d, s * (it.w / 2 - fw / 2), fw, 0, mf));
  addMesh(g, new (T().PlaneGeometry)(M(it.w - 2 * fw), M(it.h - 2 * fw)), mat('#c9d2d6', 0.06, { metalness: 0.55 }), 0, it.h / 2, 0).castShadow = false;
};
B.ledge = (g, it) => { const m = mat(it.color, 0.5); box(g, it.w, 1.8, it.d, 0, 0, 0, m); box(g, it.w, it.h, 1.8, 0, 0, -it.d / 2 + 0.9, m); box(g, it.w, 3, 1, 0, 0, it.d / 2 - 0.5, m); };

/* ---- textiles ---- */
B.curtain = (g, it) => {
  const THREE = T(), closed = it.opts.closed / 100, sheer = it.opts.sheer, panelW = Math.max(0.15, closed) * it.w / 2, folds = Math.max(3, Math.round(panelW / 9));
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(it.color), roughness: 1, side: THREE.DoubleSide, transparent: sheer, opacity: sheer ? 0.55 : 1 }); m.userData.own = true;
  const rod = cyl(g, 1, 1, it.w + 12, 0, 0, 0, mat('#2b2b2b', 0.4, { metalness: 0.4 }), 8); rod.rotation.z = Math.PI / 2; rod.position.y = M(it.h + 2);
  [-1, 1].forEach(s => {
    const geo = new THREE.PlaneGeometry(M(panelW), M(it.h), folds * 6, 1), pos = geo.attributes.position, amp = M(closed > 0.6 ? 2.5 : 4.5);
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) / M(panelW) * folds * Math.PI * 2) * amp);
    geo.computeVertexNormals();
    const me = addMesh(g, geo, m, s * (it.w / 2 - panelW / 2), it.h / 2, 0); me.castShadow = !sheer;
  });
};
B.cushion = (g, it) => { addMesh(g, new (T().SphereGeometry)(0.5, 24, 16), mat(it.color, 0.97), 0, it.h / 2, 0).scale.set(M(it.w), M(it.h), M(it.d)); };

/* ---- plants (procedural, the same shape for the same item) ---- */
const LEAF = { monstera: '#2f5d34', geigenfeige: '#355f2e', strelitzie: '#3e6a47', bogenhanf: '#4d6b35', efeutute: '#5b8a3a', olivenbaum: '#8a9a7b', gummibaum: '#24402a', kaktus: '#4f7a4a' };
B.plant = (g, it) => {
  const THREE = T(), sp = it.opts.species, r = rng(it.id), R = it.w / 2, H = it.h, leaf = mat(LEAF[sp] || '#3e6a47', 0.65, { side: THREE.DoubleSide }), stem = mat('#5d6b3a', 0.8), bark = mat('#6b5a48', 0.9);
  const hanging = sp === 'efeutute', potH = hanging ? 16 : Math.min(35, H * 0.28), potR = hanging ? 13 : Math.min(R * 0.55, 22);
  cyl(g, potR, potR * 0.8, potH, 0, 0, 0, mat(it.color, 0.85), 28); cyl(g, potR - 1, potR - 1, 1, 0, potH - 2, 0, mat('#3b2c22', 1), 20);
  const ell = (sx, sy, sz, x, y, z, rx, ry, rz, m) => { const e = addMesh(g, new THREE.SphereGeometry(0.5, 12, 8), m || leaf, x, y, z); e.scale.set(M(sx), M(sy), M(sz)); e.rotation.set(rx, ry, rz); return e; };
  const rod = (x0, y0, z0, x1, y1, z1, rad, m) => { const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), c = cyl(g, rad, rad, len, (x0 + x1) / 2, (y0 + y1) / 2 - len / 2, (z0 + z1) / 2, m || stem, 6); c.lookAt(c.position.clone().add(new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0))); c.rotateX(Math.PI / 2); return c; };
  if (sp === 'monstera' || sp === 'strelitzie' || sp === 'gummibaum') {
    const n = sp === 'gummibaum' ? 16 : 11;
    if (sp === 'gummibaum') rod(0, potH, 0, 0, H * 0.95, 0, 1.6, bark);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, rr = sp === 'gummibaum' ? 4 + r() * R * 0.5 : R * (0.35 + r() * 0.6), y = sp === 'gummibaum' ? potH + (H - potH) * (0.3 + 0.65 * i / n) : potH + (H - potH) * (0.45 + r() * 0.5);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (sp !== 'gummibaum') rod(0, potH, 0, x, y, z, 0.6);
      const big = sp === 'monstera' ? [30, 1.2, 24] : sp === 'strelitzie' ? [12, 1, 38] : [9, 0.8, 18];
      ell(big[0], big[1], big[2], x, y, z, -0.5 + r() * 0.4, -a + Math.PI / 2, (r() - 0.5) * 0.6);
    }
  } else if (sp === 'geigenfeige' || sp === 'olivenbaum') {
    rod(0, potH, 0, (r() - 0.5) * 6, H * 0.9, (r() - 0.5) * 6, sp === 'olivenbaum' ? 2.4 : 1.5, bark);
    const n = sp === 'olivenbaum' ? 90 : 34, sz = sp === 'olivenbaum' ? [6, 0.5, 2] : [16, 1, 11], y0 = sp === 'olivenbaum' ? H * 0.55 : H * 0.35;
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = y0 + (H - y0) * r(), rr = R * (0.2 + 0.8 * r()) * Math.sin(Math.PI * (y - y0) / (H - y0 + 1) * 0.9 + 0.3); ell(sz[0], sz[1], sz[2], Math.cos(a) * rr, y, Math.sin(a) * rr, (r() - 0.5) * 1.2, r() * 6, (r() - 0.5) * 1.2); }
  } else if (sp === 'bogenhanf') {
    for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2, h2 = (H - potH) * (0.55 + 0.45 * r()), b = box(g, 5, h2, 0.8, Math.cos(a) * potR * 0.5, potH, Math.sin(a) * potR * 0.5, leaf); b.rotation.set((r() - 0.5) * 0.25, a, (r() - 0.5) * 0.25); }
  } else if (sp === 'efeutute') {
    for (let s = 0; s < 7; s++) { const a = s / 7 * Math.PI * 2 + r(), len = 40 + r() * 60; for (let k = 0; k < len / 6; k++) ell(6, 0.6, 5, Math.cos(a) * (potR + 2 + k * 0.8), potH - 2 - k * 6, Math.sin(a) * (potR + 2 + k * 0.8), r() * 0.8, a, r() * 0.6); }
    cyl(g, 0.15, 0.15, 60, 0, potH, 0, mat('#3a3a3a', 0.5), 4);
  } else if (sp === 'kaktus') {
    cyl(g, 6, 7, H - potH, 0, potH, 0, leaf, 14); const arm = cyl(g, 4, 4, H * 0.3, 9, H * 0.45, 0, leaf, 12); arm.rotation.z = -0.25;
  }
};

/* ---- lamps. Returns the light anchors (local cm) for the renderer: { pos: [x, y, z], dir: [x, y, z] | null } ---- */
function glowMat(it, shadeHex, lum) {
  const THREE = T(), lin = RP.lightmodel.lampColor(it), Y = RP.color.luminance(lin) || 1;
  const sh = new THREE.Color(shadeHex || '#ffffff');
  const m = new THREE.MeshStandardMaterial({ color: sh, roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color().setRGB(lin[0] / Y * sh.r, lin[1] / Y * sh.g, lin[2] / Y * sh.b), emissiveIntensity: it.on ? lum : 0 });
  m.userData.own = true; return m;
}
const glowLum = (it, share, areaM2) => Math.min(20000, share * it.lm * (it.mode === 'rgb' ? RP.color.luminance(RP.color.hexToLinear(it.rgb)) : 1) / (Math.PI * Math.max(areaM2, 1e-3)));
const L = {};
L.lamp_ceiling = (g, it) => {
  cyl(g, it.w / 2, it.w / 2 - 1, it.h - 1, 0, 1, 0, mat(it.color, 0.5));
  cyl(g, it.w / 2 - 1.5, it.w / 2 - 1.5, 1, 0, 0, 0, glowMat(it, '#ffffff', glowLum(it, 0.8, Math.PI * M(it.w / 2) ** 2))).castShadow = false;
  return [{ pos: [0, -2, 0], dir: [0, -1, 0] }];
};
L.lamp_pendant = (g, it, drop) => {
  const r = it.w / 2, h = it.h, shade = it.opts.shade;
  cyl(g, 0.4, 0.4, drop, 0, h, 0, mat('#222222', 0.5), 6).castShadow = false;
  if (shade === 'glas') { const s = addMesh(g, new (T().SphereGeometry)(M(r), 32, 20), glowMat(it, '#ffffff', glowLum(it, 0.9, 4 * Math.PI * M(r) ** 2)), 0, r, 0); s.castShadow = false; return [{ pos: [0, r, 0], dir: null }]; }
  const m = shade === 'metall' ? mat(it.color, 0.35, { side: T().DoubleSide }) : glowMat(it, it.color2, glowLum(it, 0.15, Math.PI * M(r) * M(h) * 1.6));
  const c = cyl(g, r * 0.45, r, h, 0, 0, 0, m, 40, true); c.castShadow = shade === 'metall';
  return [{ pos: [0, h * 0.45, 0], dir: [0, -1, 0] }];
};
L.lamp_floor = (g, it) => {
  const H = it.h, sh = 28, r = Math.min(22, it.w / 2), mc = mat(it.color === '#f1f0ec' ? '#2c2c2c' : it.color, 0.4, { metalness: 0.2 });
  cyl(g, 14, 15, 2, 0, 0, 0, mc); cyl(g, 1, 1, H - sh, 0, 2, 0, mc, 8);
  const c = cyl(g, r * 0.8, r, sh, 0, H - sh, 0, glowMat(it, it.color2, glowLum(it, 0.15, Math.PI * M(r) * M(sh) * 1.8)), 40, true); c.castShadow = false;
  return [{ pos: [0, H - sh * 0.5, 0], dir: [0, -1, 0] }];
};
L.lamp_table = (g, it) => {
  const H = it.h, sh = 18, r = Math.min(14, it.w / 2), mc = mat(it.color === '#f1f0ec' ? '#d8d2c6' : it.color, 0.4);
  cyl(g, 7, 8, 3, 0, 0, 0, mc); cyl(g, 3, 5, H - sh - 3, 0, 3, 0, mc, 16);
  const c = cyl(g, r * 0.8, r, sh, 0, H - sh, 0, glowMat(it, it.color2, glowLum(it, 0.15, Math.PI * M(r) * M(sh) * 1.8)), 32, true); c.castShadow = false;
  return [{ pos: [0, H - sh * 0.55, 0], dir: [0, -1, 0] }];
};
L.lamp_wall = (g, it) => {
  box(g, 12, 16, 2, 0, it.h / 2 - 8, -it.d / 2 + 1, mat(it.color, 0.5));
  const c = cyl(g, it.w / 2 * 0.8, it.w / 2, it.h, 0, 0, 0, glowMat(it, it.color2, glowLum(it, 0.15, Math.PI * M(it.w / 2) * M(it.h) * 1.8)), 24, true); c.castShadow = false;
  return [{ pos: [0, it.h / 2, 0], dir: [0, -1, 0] }];
};
L.lamp_spot = (g, it) => {
  const t = (it.tilt || 0) * Math.PI / 180, dir = [0, -Math.cos(t), Math.sin(t)];
  const can = cyl(g, 4, 4, 10, 0, -5, 0, mat(it.color, 0.4)); can.position.y = M(it.h / 2); can.rotation.x = t;
  const lens = cyl(g, 3, 3, 0.5, 0, 0, 0, glowMat(it, '#ffffff', glowLum(it, 0.6, Math.PI * 0.03 ** 2)));
  lens.position.set(0, M(it.h / 2) + dir[1] * 0.052, dir[2] * 0.052); lens.rotation.x = t; lens.castShadow = false;
  return [{ pos: [0, it.h / 2 + dir[1] * 6, dir[2] * 6], dir }];
};
L.lamp_strip = (g, it) => {
  const aim = it.opts.aim, dir = aim === 'unten' ? [0, -1, 0] : aim === 'oben' ? [0, 1, 0] : aim === 'raum' ? [0, 0, 1] : [0, 0, -1];
  box(g, it.w, 1, 1.5, 0, 0, 0, glowMat(it, '#ffffff', glowLum(it, 0.3, M(it.w) * 0.015))).castShadow = false;
  return [{ pos: [dir[0] * 1.5, 0.5 + dir[1] * 1.5, dir[2] * 1.5], dir, panel: { w: it.w, h: 1.5 } }];
};
L.lamp_bulb = (g, it, drop) => {
  cyl(g, 0.4, 0.4, drop, 0, it.h, 0, mat('#222222', 0.5), 6).castShadow = false;
  cyl(g, 1.6, 1.6, 4, 0, it.h - 4, 0, mat('#2a2a2a', 0.5), 12);
  const s = addMesh(g, new (T().SphereGeometry)(M(3.5), 24, 16), glowMat(it, '#ffffff', glowLum(it, 1, 4 * Math.PI * 0.035 ** 2)), 0, 4, 0); s.castShadow = false;
  return [{ pos: [0, 4, 0], dir: null }];
};

/* build an item: { group, anchors } in local metres-ready form (group in metres, anchors in cm) */
function build(it, ctx) {
  const THREE = T(), g = new THREE.Group(), m = RP.catalog.MODELS[it.model] || RP.catalog.MODELS.box;
  let anchors = [];
  if (it.kind === 'lamp') { const fn = L[it.model] || L.lamp_bulb; anchors = fn(g, it, (ctx && ctx.drop) || 0) || []; }
  else (B[m.build] || B.box)(g, it);
  return { group: g, anchors, dist: m.dist };
}

RP.furniture3d = { build, mat, mattressOf, outerFor, BED };
})(typeof window !== 'undefined' ? window : globalThis);
