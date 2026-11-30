process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'sun', 'catalog', 'palettes', 'project', 'design', 'lightmodel'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP, LM = RP.lightmodel, C = RP.color;
const room = (wallHex, extra) => RP.project.normalize(Object.assign({
  room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, walls: [0, 1, 2, 3].map(() => ({ paint: { hex: wallHex } })), ceilPaint: { hex: '#f3f1ec' },
    openings: [{ type: 'window', wall: 2, offset: 150, width: 120, zb: 90, zt: 210 }], slopes: [{ wall: 1, knee: 100, run: 100 }] },
  light: { date: '2026-06-21', time: 13 * 60, weather: 'clear', north: 0 }
}, extra || {}));
const dayOf = P => RP.sun.daylight({ date: LM.dateOf(P.light), lat: P.light.lat, lon: P.light.lon, weather: P.light.weather });

test('window panes: wall window and roof windows', () => {
  const P = RP.project.normalize({ room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, slopes: [{ wall: 1, knee: 100, run: 120 }],
    openings: [{ type: 'window', wall: 2, offset: 150, width: 120, zb: 90, zt: 210 }, { type: 'roof', wall: 1, offset: 50, width: 80, count: 2, beam: 12, length: 120, sillWall: 100, sillReveal: 16 }] } });
  const panes = LM.windows(P, RP.geom.build(P.room));
  assert.equal(panes.length, 3);
  const wall = panes[0];
  assert.equal(wall.tilt, 90); assert.deepEqual(wall.facing.map(Math.round), [0, 1]);
  assert.ok(wall.normalIn[1] < 0, 'faces into the room');
  const r = panes[1];
  assert.ok(r.tilt > 30 && r.tilt < 60, String(r.tilt)); assert.ok(r.normalIn[2] < 0, 'roof glass looks down into the room');
});

test('sources: daylight by day, only lamps at night', () => {
  const P = room('#f3f1ec', { items: [{ kind: 'lamp', model: 'floor', x: 100, y: 100, lm: 1000, kelvin: 2700 }] });
  const g = RP.geom.build(P.room);
  const day = LM.sources(P, g, dayOf(P));
  assert.ok(day.some(s => s.kind === 'sky' && s.lm > 100));
  P.light.time = 23 * 60 + 30;
  const night = LM.sources(P, g, dayOf(P));
  assert.ok(night.every(s => s.kind === 'lamp' || s.lm < 1));
  assert.ok(night.some(s => s.kind === 'lamp' && Math.abs(s.lm - 1000) < 1e-6));
  P.items[0].on = false;
  assert.equal(LM.sources(P, g, dayOf(P)).filter(s => s.lm >= 1).length, 0);
});

test('indirect light takes the colour and brightness of the walls', () => {
  const src = [{ kind: 'lamp', lm: 2000, rgb: C.kelvinToLinear(4000) }];
  const green = LM.indirect(src, LM.roomSurfaces(room('#5d8a4a'), RP.geom.build(room('#5d8a4a').room)));
  const white = LM.indirect(src, LM.roomSurfaces(room('#f3f1ec'), RP.geom.build(room('#f3f1ec').room)));
  const tint = (green[1] / green[0]) / (white[1] / white[0]);
  assert.ok(tint > 1.3, `green walls shift the bounce light towards green by ${tint}`);
  const dark = LM.indirect(src, LM.roomSurfaces(room('#4a4a4a'), RP.geom.build(room('#4a4a4a').room)));
  assert.ok(C.luminance(white) > 3 * C.luminance(dark), `${C.luminance(white)} vs ${C.luminance(dark)}`);
  assert.deepEqual(LM.indirect([], LM.roomSurfaces(room('#ffffff'), RP.geom.build(room('#ffffff').room))), [0, 0, 0]);
});

test('adapting white and degree of adaptation', () => {
  assert.deepEqual(LM.adaptingWhite([]), [1, 1, 1]);
  assert.deepEqual(LM.adaptingWhite([{ lm: 0.2, rgb: [2, 1, 0.1] }]), [1, 1, 1]);
  const w = LM.adaptingWhite([{ lm: 800, rgb: C.kelvinToLinear(2700) }]);
  assert.ok(w[0] > w[2]);
  const lamp = [{ lm: 1000, rgb: [1, 1, 1] }], warmBounce = [300, 200, 100];
  const mixed = LM.adaptingWhite(lamp, warmBounce, 80);
  assert.ok(mixed[0] > mixed[2], 'warm bounce light pulls the adapting white towards warm');
  assert.ok(mixed[0] / mixed[2] < 3, 'but direct light still counts');
  const D = LM.degree(100); assert.ok(D > 0.85 && D < 1, String(D));
  assert.ok(LM.degree(5) < D);
});

test('RGB lamps: a dark colour gives less light than white', () => {
  const P = room('#f3f1ec', { items: [{ kind: 'lamp', model: 'strip', mode: 'rgb', rgb: '#203080', lm: 600 }] });
  P.light.time = 23 * 60 + 30;
  const s = LM.sources(P, RP.geom.build(P.room), dayOf(P)).find(x => x.kind === 'lamp');
  assert.ok(s.lm < 100, String(s.lm));
  assert.ok(Math.abs(C.luminance(s.rgb) - 1) < 1e-6);
  assert.ok(s.rgb[2] > s.rgb[0]);
});
