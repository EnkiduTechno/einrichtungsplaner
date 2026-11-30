const test = require('node:test');
const assert = require('node:assert');
['util', 'pax'].forEach(f => require(`../js/${f}.js`));
const X = globalThis.RP.pax;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);

test('defaults and garbage', () => {
  const c = X.norm('nope');
  assert.equal(c.h, 236); assert.equal(c.d, 58); assert.equal(c.front, 'hinged');
  assert.deepEqual(c.sections.map(s => s.w), [100, 100]);
  const d = X.norm({ h: 300, d: 40, sections: [{ w: 60 }, null, { w: 50 }], front: 'x', style: 'y' });
  assert.equal(d.h, 236); assert.equal(d.d, 58); assert.deepEqual(d.sections.map(s => s.w), [50, 50], 'invalid widths snap to the nearest PAX width');
  assert.ok(X.norm({ sections: Array(20).fill({ w: 50 }) }).sections.length <= 8);
});

test('sliding doors only for 150 or 200 cm and full depth', () => {
  assert.ok(X.slidingOK(X.norm({ sections: [{ w: 100 }, { w: 100 }] })));
  assert.ok(X.slidingOK(X.norm({ sections: [{ w: 75 }, { w: 75 }] })));
  assert.ok(X.slidingOK(X.norm({ sections: [{ w: 100 }, { w: 50 }] })));
  assert.equal(X.norm({ sections: [{ w: 100 }, { w: 100 }, { w: 50 }], front: 'sliding' }).front, 'hinged');
  assert.equal(X.norm({ d: 35, sections: [{ w: 100 }, { w: 100 }], front: 'sliding' }).front, 'hinged');
  assert.equal(X.norm({ sections: [{ w: 100 }, { w: 100 }], front: 'sliding' }).front, 'sliding');
});

test('doors, widths and depths', () => {
  const c = X.norm({ h: 236, sections: [{ w: 75 }, { w: 100 }] });
  assert.equal(X.width(c), 175);
  assert.deepEqual(X.doors(c).map(d => d.w), [50, 25, 50, 50]);
  X.doors(c).forEach(d => assert.equal(d.h, 229));
  assert.equal(X.doors(X.norm({ h: 201, sections: [{ w: 50 }] }))[0].h, 195);
  assert.equal(X.depth(c), 60);
  assert.equal(X.depth(X.norm({ sections: [{ w: 100 }, { w: 100 }], front: 'sliding' })), 66);
  assert.equal(X.depth(X.norm({ front: 'open' })), 58);
  assert.equal(X.doors(X.norm({ sections: [{ w: 100 }, { w: 100 }], front: 'sliding' })).length, 2);
  near(X.tipHeight(X.norm({ h: 236, d: 58 })), 244.4, 0.2);
});

test('interior parts are clamped, sorted and kept apart', () => {
  const c = X.norm({ h: 201, sections: [{ w: 100, parts: [{ t: 'drawer', z: 50 }, { t: 'drawer', z: 52 }, { t: 'shelf', z: 900 }, { t: 'bogus', z: 10 }, { t: 'rail', z: -5 }] }] });
  const p = c.sections[0].parts;
  assert.ok(p.every((x, i) => i === 0 || x.z >= p[i - 1].z + X.PART[p[i - 1].t].h - 1e-9), 'no overlaps');
  assert.ok(p.every(x => x.z >= 0 && x.z + X.PART[x.t].h <= 201 - 4), 'inside the frame');
  assert.ok(!p.some(x => x.t === 'bogus'));
  assert.ok(X.defaultParts(100, 236).length >= 3 && X.defaultParts(50, 201).every(x => x.z < 201));
  assert.ok(!X.norm({ d: 35, sections: [{ w: 100, parts: [{ t: 'trouser', z: 50 }] }] }).sections[0].parts.length, 'trouser pull-out needs 58 cm');
});
