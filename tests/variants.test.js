process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'sun', 'catalog', 'palettes', 'project', 'design', 'pax', 'lightmodel', 'decor', 'variants', 'lightmap'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP, V = RP.variants, LMAP = RP.lightmap;
const base = extra => RP.project.normalize(Object.assign({ room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, openings: [{ type: 'window', wall: 2, offset: 140, width: 120, zb: 90, zt: 210 }] },
  items: [{ id: 'l1', kind: 'lamp', model: 'lamp_floor', x: 50, y: 50 }, { id: 'l2', kind: 'lamp', model: 'lamp_ceiling', x: 200, y: 250 }, { id: 'b', kind: 'furniture', model: 'bed140', x: 200, y: 120 }] }, extra || {}));

test('variants keep the current state and come back exactly', () => {
  const P = base(); P.room.walls[0].paint.hex = '#9ca88c';
  const snap = V.snapshot(P);
  assert.ok(snap.room && snap.items && !snap.variants && !snap.light);
  P.room.walls[0].paint.hex = '#b8674a'; P.items.pop();
  const Q = V.apply(P, snap);
  assert.equal(Q.room.walls[0].paint.hex, '#9ca88c'); assert.equal(Q.items.length, 3);
  assert.equal(P.room.walls[0].paint.hex, '#b8674a', 'apply does not change the original');
  assert.deepEqual(Q.light, P.light, 'light stays');
  const N = RP.project.normalize(Object.assign({}, P, { variants: [{ name: 'A', snap }, { name: 'kaputt' }], lightScenes: [{ name: 'Abend', lamps: { l1: { on: false, lm: 300, kelvin: 2200 } } }], views: [{ name: 'Tür', cam: { mode: 'walk', x: 1, y: 2, yaw: 3, pitch: 0 } }] }));
  assert.equal(N.variants.length, 1); assert.equal(N.lightScenes.length, 1); assert.equal(N.views.length, 1);
  assert.equal(N.variants[0].snap.items.length, 3);
});

test('light scenes set the lamps they know and leave the rest', () => {
  const P = base(), scene = V.captureLights(P);
  P.items.find(i => i.id === 'l1').on = false; P.items.find(i => i.id === 'l2').kelvin = 5000;
  P.items = P.items.filter(i => i.id !== 'l2');
  V.applyLights(P, scene);
  assert.equal(P.items.find(i => i.id === 'l1').on, true);
  assert.equal(P.items.length, 2);
});

test('daylight map: winter sun reaches deep into the room, not right below the window', () => {
  const P = base({ light: { date: '2026-12-21', time: 12 * 60 + 10, weather: 'clear', north: 0 } }), g = RP.geom.build(P.room), day = RP.lightmodel.daylightFor(P);
  assert.ok(day.el > 10 && day.el < 16);
  assert.ok(LMAP.sunlit(P, g, day, 200, 100, 0), '4 m from the window');
  assert.ok(!LMAP.sunlit(P, g, day, 200, 350, 0), '1.5 m from the window: the sun hits the wall below the sill');
  assert.ok(LMAP.lightAt(P, g, day, 200, 100, 0) > LMAP.lightAt(P, g, day, 200, 350, 0));
  const nearWin = LMAP.sunHours(P, g, 200, 300, 75), back = LMAP.sunHours(P, g, 30, 20, 75);
  assert.ok(nearWin > back, `${nearWin} > ${back}`);
  const dark = RP.project.normalize({ room: { points: [[0, 0], [300, 0], [300, 300], [0, 300]], height: 250 }, light: { time: 23 * 60 } }), gd = RP.geom.build(dark.room);
  const cells = LMAP.grid(dark, gd, 'now', 50);
  assert.ok(cells.length > 10 && cells.every(c => c.v === 0));
});

test('walking stays inside the room', () => {
  const g = RP.geom.build(base().room);
  const p = V.walkStep(g, [100, 100], [-500, 0]);
  assert.ok(p[0] >= 25 - 1e-6 && RP.geom.pip(p[0], p[1], g.pts), String(p));
  const q = V.walkStep(g, [100, 100], [30, 20]);
  assert.deepEqual(q, [130, 120]);
});
