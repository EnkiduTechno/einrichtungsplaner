// Smoke test: the 3D scene builds for every catalog model and an attic room with niches, in Node (no WebGL needed).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../vendor/three.iife.min.js'), 'utf8'));
['util', 'color', 'geom', 'sun', 'catalog', 'palettes', 'project', 'design', 'pax', 'decor', 'lightmodel', 'furniture3d', 'scene3d'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP;

test('attic room with niches, roof windows, door and every catalog model builds', () => {
  const items = Object.keys(RP.catalog.MODELS).map((k, i) => ({ kind: RP.catalog.MODELS[k].kind, model: k, x: 60 + (i % 6) * 50, y: 80 + Math.floor(i / 6) * 60 }));
  const P = RP.project.normalize({
    room: { points: [[0, 0], [476, 0], [476, 410], [0, 410]], height: 260, slopes: [{ id: 's', wall: 2, knee: 60, run: 135 }],
      openings: [{ type: 'roof', wall: 2, offset: 50, width: 88, count: 2, beam: 12, length: 150, sillWall: 80, sillReveal: 16 },
        { type: 'window', wall: 1, offset: 100, width: 120, zb: 80, zt: 210, depth: 30, splay: 10 },
        { type: 'window', wall: 3, offset: 100, width: 90, zb: 90, zt: 200 },
        { type: 'door', wall: 0, offset: 10, width: 85, zt: 200 }, { type: 'niche', wall: 0, offset: 200, width: 80, depth: 40, zb: 0, zt: 200 }] },
    items
  });
  P.room.walls[1].design = [RP.design.normLayer({ type: 'split_h', z: 100 }), RP.design.normLayer({ type: 'frame', b: 10 })];
  P.room.slopes[0].design = [RP.design.normLayer({ type: 'stripes', w: 20, gap: 20 })];
  P.room.ceilDesign = [RP.design.normLayer({ type: 'edgeband', w: 30 })];
  const b = RP.scene3d.build(P);
  b.group.traverse(o => { if (o.isMesh && /^(wall|slope|ceiling)/.test(o.userData.surface || '')) { const uv = o.geometry.attributes.uv; assert.ok(uv, 'uv on ' + o.userData.surface); for (let i = 0; i < uv.count * 2; i++) assert.ok(uv.array[i] > -0.01 && uv.array[i] < 1.01, `uv in range on ${o.userData.surface}: ${uv.array[i]}`); } });
  const surf = new Set(); let meshes = 0;
  b.group.traverse(o => { if (o.isMesh) { meshes++; if (o.userData.surface) surf.add(o.userData.surface); const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count * 3; i++) assert.ok(Number.isFinite(pos.array[i]), `NaN in ${o.userData.surface || o.userData.item}`); } });
  ['wall:0', 'wall:1', 'wall:2', 'wall:3', 'ceiling', 'slope:s', 'floor'].forEach(s => assert.ok(surf.has(s), s));
  assert.ok([...surf].some(s => s.startsWith('reveal:')), 'niche reveals');
  assert.ok([...surf].some(s => s.startsWith('door:')), 'door leaf');
  assert.equal(b.lamps.length, Object.values(RP.catalog.MODELS).filter(m => m.kind === 'lamp').length);
  b.lamps.forEach(l => { assert.ok(l.anchors.length >= 1, l.it.model); assert.ok(l.anchors[0].pos.y > 0 && l.anchors[0].pos.y < 2.7, `${l.it.model} at ${l.anchors[0].pos.y}`); });
  assert.ok(meshes > 100);
  RP.scene3d.dispose(b.group);
});

test('PAX variants, pictures and plants build without NaN', () => {
  const pax = cfg => ({ kind: 'furniture', model: 'pax', x: 200, y: 100, pax: cfg });
  const P = RP.project.normalize({ room: { points: [[0, 0], [400, 0], [400, 400], [0, 400]], height: 250 }, items: [
    pax({ sections: [{ w: 100 }, { w: 100 }], front: 'sliding', style: 'glas', open: true }),
    pax({ h: 201, d: 35, sections: [{ w: 75 }, { w: 50 }], front: 'hinged', style: 'rahmen', open: true }),
    pax({ sections: [{ w: 100 }], front: 'open', style: 'spiegel' }),
    { kind: 'furniture', model: 'art', x: 100, y: 5, opts: { motif: 'foto' }, img: 'data:image/png;base64,AAAA' },
    { kind: 'furniture', model: 'curtain', x: 300, y: 8, opts: { closed: 80, sheer: true } },
    { kind: 'furniture', model: 'cushion', x: 200, y: 200 }
  ].concat(Object.keys(RP.catalog.PLANTS).map((k, i) => ({ kind: 'furniture', model: 'plant_' + k, x: 50 + i * 40, y: 300 }))) });
  const b = RP.scene3d.build(P); let n = 0;
  b.group.traverse(o => { if (o.isMesh) { n++; const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i++) assert.ok(Number.isFinite(a[i])); } });
  assert.ok(n > 200, String(n));
});
