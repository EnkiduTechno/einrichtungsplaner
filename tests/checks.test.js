const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'catalog', 'palettes', 'project', 'design', 'pax', 'checks'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP;
const run = (room, items) => { const P = RP.project.normalize({ room: Object.assign({ points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250 }, room), items }); return RP.checks.run(P, RP.geom.build(P.room)); };
const of = (list, kind) => list.filter(f => f.kind === kind);

test('slope collisions', () => {
  const tall = { kind: 'furniture', model: 'wardrobe', x: 360, y: 250, rot: 270, w: 100, d: 58, h: 201 };
  assert.equal(of(run({}, [tall]), 'slope').length, 0, 'no slope, no hit');
  const hits = of(run({ slopes: [{ wall: 1, knee: 100, run: 150 }] }, [tall]), 'slope');
  assert.equal(hits.length, 1); assert.ok(hits[0].over > 50, String(hits[0].over));
  assert.equal(of(run({ slopes: [{ wall: 1, knee: 100, run: 150 }] }, [{ kind: 'furniture', model: 'dresser', x: 360, y: 250, rot: 270 }]), 'slope').length, 0, 'a low dresser fits');
});

test('free space beside beds and in front of furniture', () => {
  const dbl = { kind: 'furniture', model: 'bed140', x: 74, y: 106, rot: 0 };   // head against wall A, one long side against wall D
  assert.equal(of(run({}, [dbl]), 'space').length, 1, 'double bed: one side blocked');
  assert.equal(of(run({}, [{ kind: 'furniture', model: 'bed90', x: 49, y: 106, rot: 0 }]), 'space').length, 0, 'single bed: one free side is enough');
  const deskTight = { kind: 'furniture', model: 'alex132', x: 200, y: 476, rot: 180 };   // faces up the room, back to wall C
  assert.equal(of(run({}, [deskTight]), 'space').length, 0, 'desk with the room in front');
  const deskBlocked = [{ kind: 'furniture', model: 'alex132', x: 200, y: 300, rot: 0 }, { kind: 'furniture', model: 'sofa', x: 200, y: 395, rot: 180 }];
  assert.ok(of(run({}, deskBlocked), 'space').some(f => f.text.includes('ALEX')), 'sofa in the chair zone');
});

test('door swing and tipping a PAX upright', () => {
  const door = { openings: [{ type: 'door', wall: 2, offset: 300, width: 85, zt: 201, swing: 'in' }] };
  const hits = of(run(door, [{ kind: 'furniture', model: 'dresser', x: 70, y: 450, rot: 180 }]), 'door');
  assert.equal(hits.length, 1, 'dresser in the door swing');
  assert.equal(of(run(door, [{ kind: 'furniture', model: 'dresser', x: 200, y: 450, rot: 180 }]), 'door').length, 0);
  const pax = { kind: 'furniture', model: 'pax', x: 200, y: 31, rot: 0, pax: { h: 236, d: 58, sections: [{ w: 100 }] } };
  assert.equal(of(run({ height: 240 }, [pax]), 'tip').length, 1, '240 cm ceiling is too low to tip a 236 frame up');
  assert.equal(of(run({ height: 250 }, [pax]), 'tip').length, 0);
});

test('robust with items outside the room', () => {
  const r = run({}, [{ kind: 'furniture', model: 'box', x: -500, y: -500 }, { kind: 'lamp', model: 'lamp_floor', x: 2000, y: 10 }]);
  assert.ok(Array.isArray(r));
});
