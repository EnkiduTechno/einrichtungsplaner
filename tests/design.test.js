const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'catalog', 'palettes', 'project', 'design'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP, D = RP.design;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const BASE = '#f3f1ec', RED = '#b8674a';
const L = (type, params) => D.normLayer(Object.assign({ type, paint: { hex: RED, name: 'Terracotta' } }, params));
const room = extra => RP.project.normalize({ room: Object.assign({ points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250 }, extra || {}) });
const frameOf = (P, id) => D.frame(P, RP.geom.build(P.room), id);
const share = (cov, hex) => (cov.byHex[hex] || 0) / cov.area;

test('half-height split and a 45° diagonal each cover half a plain wall', () => {
  const P = room(), fr = frameOf(P, 'wall:0');
  assert.equal(fr.kind, 'wall'); near(fr.x1, 400, 1e-6); near(fr.y1, 250, 1e-6);
  near(share(D.coverage(fr, BASE, [L('split_h', { z: 125, side: 'below' })]), RED), 0.5, 0.01);
  near(share(D.coverage(fr, BASE, [L('diagonal', { a: 200, z: 125, angle: 45, side: 'below' })]), RED), 0.5, 0.01);
  near(share(D.coverage(fr, BASE, [L('split_v', { a: 100, side: 'left' })]), RED), 0.25, 0.01);
});

test('coverage excludes openings and clips layers to the wall', () => {
  const P = room({ openings: [{ type: 'window', wall: 0, offset: 150, width: 100, zb: 90, zt: 190 }] }), fr = frameOf(P, 'wall:0');
  const cov = D.coverage(fr, BASE, []);
  near(cov.area, 400 * 250 - 100 * 100, 200, 'wall area without the window');
  assert.equal(D.colorAt(fr, BASE, [L('split_h', { z: 300, side: 'below' })], 200, 140), null, 'no paint on glass');
  const big = D.coverage(fr, BASE, [L('rect', { a: 300, z: 0, w: 300, h: 100 })]);
  near(big.byHex[RED], 100 * 100, 150, 'only the part inside the wall');
});

test('arch, stripes, ombré and degenerate layers', () => {
  const P = room(), fr = frameOf(P, 'wall:0');
  const arch = D.coverage(fr, BASE, [L('arch', { a: 140, z: 0, w: 120, h: 200 })], 2);
  near(arch.byHex[RED], 120 * (200 - 60) + Math.PI * 60 * 60 / 2, 120 * 200 * 0.015, 'arch area');
  near(share(D.coverage(fr, BASE, [L('stripes', { angle: 90, w: 20, gap: 20, offset: 0 })], 2), RED), 0.5, 0.03, 'stripes');
  const om = [L('ombre', { z0: 20, z1: 150 })];
  assert.equal(D.colorAt(fr, BASE, om, 200, 200), BASE, 'above the fade: base colour');
  assert.equal(D.colorAt(fr, BASE, om, 200, 10), RED, 'below the start: full colour');
  const mid = D.colorAt(fr, BASE, om, 200, 75); assert.ok(mid !== BASE && mid !== RED, 'blend in between');
  const bad = [L('rect', { a: 10, z: 10, w: 0, h: 0 }), L('arch', { a: 0, z: 0, w: 200, h: 10 }), L('stripes', { w: 0, gap: 0 }), L('circle', { a: 50, z: 50, r: 0 }), L('ombre', { z0: 100, z1: 100 })];
  const c = D.coverage(fr, BASE, bad);
  assert.ok(Number.isFinite(c.area) && c.avgLin.every(Number.isFinite));
});

test('slope and ceiling frames', () => {
  const P = room({ slopes: [{ id: 's', wall: 1, knee: 100, run: 100 }] }), g = RP.geom.build(P.room);
  const sf = D.frame(P, g, 'slope:s'), k = 150 / 100;
  near(D.coverage(sf, BASE, [], 2).area, 500 * 100 * Math.sqrt(1 + k * k), 500, 'slope surface area');
  const cf = D.frame(P, g, 'ceiling');
  near(D.coverage(cf, BASE, [], 5).area, 300 * 500, 300, 'flat ceiling area');
  const band = D.coverage(cf, BASE, [L('edgeband', { w: 30 })], 2);
  assert.ok(share(band, RED) > 0.2 && share(band, RED) < 0.5, String(share(band, RED)));
});

test('tape length and templates on a narrower wall', () => {
  const P = room(), fr = frameOf(P, 'wall:0');
  near(D.tape(fr, [L('split_h', { z: 120, side: 'below' })]), 400, 6);
  const narrow = RP.project.normalize({ room: { points: [[0, 0], [200, 0], [200, 300], [0, 300]], height: 250 } });
  const moved = D.adapt([L('rect', { a: 200, z: 0, w: 80, h: 100 })], fr, frameOf(narrow, 'wall:0'));
  near(moved[0].a, 100, 1e-6); near(moved[0].w, 80, 1e-6);
  assert.ok(D.presets(fr).length >= 8);
  D.presets(fr).forEach(p => { const ls = p.make({ hex: RED, name: 'x' }); assert.ok(ls.length >= 1, p.key); assert.ok(Number.isFinite(D.coverage(fr, BASE, ls, 10).area)); });
});

test('designs, templates and paint settings survive normalize', () => {
  const P = RP.project.normalize({ room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], walls: [{ design: [{ type: 'split_h', z: 9999, paint: { hex: '#123456' } }, { type: 'nonsense' }, null] }], slopes: [{ id: 's', wall: 1, design: [{ type: 'stripes', w: -5 }] }], ceilDesign: [{ type: 'edgeband', w: 40 }] },
    templates: [{ name: 'Mein Sockel', layers: [{ type: 'split_h', z: 90 }] }, 'x'], paintCalc: { mlPerM2: 5, coats: 9 } });
  assert.equal(P.room.walls[0].design.length, 2);
  assert.equal(P.room.walls[0].design[0].z, 5000); assert.equal(P.room.walls[0].design[0].paint.hex, '#123456');
  assert.equal(P.room.walls[1].design.length, 0);
  assert.equal(P.room.slopes[0].design[0].w, 0);
  assert.equal(P.room.ceilDesign[0].w, 40);
  assert.equal(P.templates.length, 1); assert.equal(P.templates[0].layers[0].z, 90);
  assert.ok(P.paintCalc.mlPerM2 >= 40 && P.paintCalc.coats <= 4);
});

test('paint estimate: areas, litres, packs and tape', () => {
  const P = RP.project.normalize({ room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, openings: [{ type: 'window', wall: 0, offset: 150, width: 100, zb: 90, zt: 190 }] } });
  const g = RP.geom.build(P.room);
  const e1 = D.estimate(P, g);
  const wallHex = P.room.walls[0].paint.hex, wallRow = e1.colors.find(c => c.hex === wallHex);
  near(wallRow.m2, (1800 * 250 - 100 * 100) / 1e4 + 20, 0.5, 'walls and ceiling in the same white');
  near(wallRow.litres, wallRow.m2 * 0.12 * 2, 1e-6);
  assert.ok(wallRow.packs.reduce((s, [v, n]) => s + v * n, 0) >= wallRow.litres);
  P.room.walls[0].design = [D.normLayer({ type: 'split_h', z: 125, side: 'below', paint: { hex: RED, name: 'Terracotta' } })];
  const e2 = D.estimate(P, g), red = e2.colors.find(c => c.hex === RED);
  near(red.m2, (400 * 125 - 100 * 35) / 1e4, 0.15, 'lower half of wall A minus the window part');
  assert.equal(red.name, 'Terracotta');
  near(e2.tapeM - e1.tapeM, 3, 0.1, 'tape along the split, not across the window');
});
