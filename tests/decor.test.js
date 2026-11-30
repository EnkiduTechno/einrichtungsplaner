process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'sun', 'catalog', 'palettes', 'project', 'design', 'pax', 'lightmodel', 'decor'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const room = (items, extra) => RP.project.normalize(Object.assign({ room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, openings: [{ id: 'w', type: 'window', wall: 0, offset: 140, width: 120, zb: 90, zt: 210 }] }, items: items || [], light: { date: '2026-06-21', time: 780 } }, extra || {}));

test('gallery wall: a centred row, 8 cm apart, centres at 150 cm', () => {
  const P = room(), fr = RP.design.frame(P, RP.geom.build(P.room), 'wall:2');
  const arts = [{ id: 'a', w: 50, h: 70 }, { id: 'b', w: 40, h: 50 }, { id: 'c', w: 30, h: 40 }];
  const pos = RP.decor.gallery(arts, fr, []);
  const total = 50 + 40 + 30 + 2 * 8;
  near(pos[0].a - 25, 200 - total / 2, 0.01, 'left edge');
  near((pos[1].a - 20) - (pos[0].a + 25), 8, 0.01, 'gap');
  pos.forEach((p, i) => near(p.z + arts[i].h / 2, 150, 0.01, 'centre height'));
  const above = RP.decor.gallery(arts, fr, [{ a0: 250, a1: 390, z1: 90 }]);
  near(Math.min(...above.map((p, i) => p.z)), 115, 0.01, 'starts 25 cm above the furniture');
  near((above[0].a - 25 + above[2].a + 15) / 2, 320, 0.01, 'centred on the furniture');
});

test('plants: more light near the window than in the far corner', () => {
  const P = room(), g = RP.geom.build(P.room);
  const nearWin = RP.decor.plantLight(P, g, 200, 60), far = RP.decor.plantLight(P, g, 30, 470);
  assert.ok(nearWin > 3 * far, `${nearWin} > 3 × ${far}`);
  assert.ok(Object.keys(RP.decor.PLANTS).length >= 8);
  const deep = room(null, { room: { points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, openings: [{ type: 'window', wall: 0, offset: 140, width: 120, zb: 90, zt: 210, depth: 22 }] } });
  assert.ok(RP.decor.plantLight(deep, RP.geom.build(deep.room), 120, 60) > 300, 'a window set back in a niche still lights the room');
});

test('a closed curtain dims the window, an open one does not', () => {
  const curtain = (closed, sheer) => ({ kind: 'furniture', model: 'curtain', x: 200, y: 8, rot: 0, w: 160, opts: { closed, sheer } });
  const sky = P => RP.lightmodel.sources(P, RP.geom.build(P.room), RP.lightmodel.daylightFor(P)).filter(s => s.kind === 'sky').reduce((a, s) => a + s.lm, 0);
  const open = sky(room()), shut = sky(room([curtain(100, false)])), half = sky(room([curtain(0, false)])), sheer = sky(room([curtain(100, true)]));
  assert.ok(shut < open * 0.1, `${shut} vs ${open}`);
  assert.ok(half > open * 0.75, 'an open curtain hangs beside the window');
  assert.ok(sheer > shut * 4 && sheer < open, 'a sheer curtain lets light through');
});

test('share links leave uploaded pictures out', async () => {
  const img = 'data:image/png;base64,' + 'A'.repeat(400);
  const P = room([{ kind: 'furniture', model: 'art', x: 100, y: 5, img }]);
  assert.equal(P.items[0].img, img, 'kept in the project');
  const back = await RP.project.decodeShare(await RP.project.encodeShare(P));
  assert.equal(back.items[0].img, undefined);
  assert.equal(room([{ kind: 'furniture', model: 'art', img: 'javascript:alert(1)' }]).items[0].img, undefined);
});

test('PAX items take their size from the configuration', () => {
  const P = room([{ kind: 'furniture', model: 'pax', pax: { h: 201, sections: [{ w: 100 }, { w: 75 }], front: 'hinged' } }]);
  const it = P.items[0];
  assert.equal(it.w, 175); assert.equal(it.d, 60); assert.equal(it.h, 201); assert.equal(it.pax.sections.length, 2);
});
