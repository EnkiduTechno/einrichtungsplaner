const test = require('node:test');
const assert = require('node:assert');
['util', 'geom'].forEach(f => require(`../js/${f}.js`));
const G = globalThis.RP.geom;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const area = poly => Math.abs(G.signedArea(poly));
const box = slopes => G.build({ points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, walls: [], slopes: slopes || [] });
const roof = { id: 'r', type: 'roof', wall: 1, offset: 50, width: 88, count: 2, beam: 12, beamDepth: 16, length: 120, sillWall: 100, sillReveal: 16 };

test('triangulation covers a concave outline', () => {
  const L = [[0, 0], [400, 0], [400, 200], [200, 200], [200, 500], [0, 500]];
  const tris = G.triangulate(L);
  assert.equal(tris.length, L.length - 2);
  near(tris.reduce((s, t) => s + area(t.map(i => L[i])), 0), area(L), 1e-6);
});

test('ceiling regions cover the floor area, with a slope piece that rises from the knee', () => {
  const g = box([{ id: 's1', wall: 1, knee: 100, run: 100 }]);
  const regs = G.ceilingRegions(g, []);
  near(regs.reduce((s, r) => s + area(r.poly), 0), 200000, 1, 'total');
  const flat = regs.filter(r => r.kind === 'flat'), slope = regs.filter(r => r.kind === 'slope');
  near(flat.reduce((s, r) => s + area(r.poly), 0), 150000, 1, 'flat part');
  near(slope.reduce((s, r) => s + area(r.poly), 0), 50000, 1, 'slope part');
  assert.equal(slope[0].slopeId, 's1');
  near(slope[0].z(400, 250), 100, 1e-6); near(slope[0].z(300, 250), 250, 1e-6);
  regs.forEach(r => r.poly.forEach(([x, y]) => near(r.z(x, y), G.ceilAt(g, Math.min(399.9, Math.max(0.1, x)), Math.min(499.9, Math.max(0.1, y))), 0.2, 'matches ceilAt')));
});

test('two opposite slopes (attic) and a roof window cut out of its slope', () => {
  const g = box([{ id: 'a', wall: 1, knee: 100, run: 100 }, { id: 'b', wall: 3, knee: 100, run: 100 }]);
  const regs = G.ceilingRegions(g, []);
  near(regs.reduce((s, r) => s + area(r.poly), 0), 200000, 1);
  const ng = G.roofNiche(g, roof);
  const cut = G.ceilingRegions(g, [roof]);
  const slopeA = rs => rs.filter(r => r.slopeId === 'a').reduce((s, r) => s + area(r.poly), 0);
  near(slopeA(regs) - slopeA(cut), (ng.a1 - ng.a0) * ng.T[0], 1, 'hole size');
});

test('wall profiles follow the ceiling', () => {
  const g = box([{ id: 's1', wall: 1, knee: 100, run: 100 }]);
  G.wallProfile(g, 1).forEach(([, z]) => near(z, 100, 0.2));
  const p0 = G.wallProfile(g, 0);
  assert.equal(p0.length, 3);
  near(p0[0][1], 250, 0.2); near(p0[1][0], 300, 1); near(p0[1][1], 250, 0.2); near(p0[2][0], 400, 1e-6); near(p0[2][1], 100, 0.3);
});

test('wall outline: doors notch the bottom, windows are holes', () => {
  const g = box([{ id: 's1', wall: 1, knee: 100, run: 100 }]);
  const ops = [
    { id: 'd', type: 'door', wall: 0, offset: 50, width: 85, zb: 0, zt: 205 },
    { id: 'w', type: 'window', wall: 0, offset: 200, width: 100, zb: 90, zt: 200, depth: 0 },
    { id: 'x', type: 'window', wall: 2, offset: 10, width: 50, zb: 90, zt: 200 }
  ];
  const o = G.wallOutline(g, 0, ops);
  const a = area(o.outer) - o.holes.reduce((s, h) => s + area(h), 0);
  near(a, 100000 - 7500 - 85 * 205 - 100 * 110, 2);
  assert.equal(o.holes.length, 1);
  const tall = G.wallOutline(g, 0, [{ id: 'w2', type: 'window', wall: 0, offset: 320, width: 60, zb: 90, zt: 240 }]);
  tall.holes[0].forEach(([a2, z]) => assert.ok(z <= 250 - 1.5 * (a2 - 300) + 1e-6 || a2 < 300, 'window clamped under the sloped top'));
});
