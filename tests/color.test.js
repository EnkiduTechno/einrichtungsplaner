const test = require('node:test');
const assert = require('node:assert');
['util', 'color'].forEach(f => require(`../js/${f}.js`));
const C = globalThis.RP.color;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const nearV = (a, b, tol, msg) => a.forEach((v, i) => near(v, b[i], tol, `${msg || ''}[${i}]`));

test('hex and sRGB conversions round-trip', () => {
  nearV(C.hexToSrgb('#ff8000'), [1, 128 / 255, 0], 1e-9);
  ['#000000', '#ffffff', '#7d9a7a', '#c8553d', '#123abc'].forEach(h => assert.equal(C.srgbToHex(C.hexToSrgb(h)), h));
  near(C.toSrgb(C.toLinear(0.4)), 0.4, 1e-9);
  nearV(C.hexToLinear('#ffffff'), [1, 1, 1], 1e-9);
});

test('light reflectance value (Hellbezugswert)', () => {
  near(C.lrv('#ffffff'), 100, 0.1);
  near(C.lrv('#000000'), 0, 0.01);
  near(C.lrv('#777777'), 18.4, 0.5);
});

test('colour temperatures land on the CIE reference points', () => {
  nearV(C.planckXY(2856), [0.4476, 0.4074], 0.002, 'illuminant A');
  nearV(C.daylightXY(6504), [0.3127, 0.3290], 0.001, 'D65');
  const warm = C.kelvinToLinear(2700);
  near(C.luminance(warm), 1, 1e-6);
  assert.ok(warm[0] > warm[1] && warm[1] > warm[2], 'warm white is reddish');
  const cool = C.kelvinToLinear(9000, 'daylight');
  assert.ok(cool[2] > cool[0], 'north sky is bluish');
  C.kelvinToLinear(1000).forEach(v => assert.ok(v >= 0 && Number.isFinite(v)));
});

test('CAT16 adaptation matrix', () => {
  const d65 = C.kelvinToLinear(6504, 'daylight');
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  nearV(C.adaptMatrix(d65, 1), I, 2e-3, 'D65 → D65');
  const A = C.xyToLinear(C.planckXY(2856));
  nearV(C.mul3(C.adaptMatrix(A, 1), A), [1, 1, 1], 2e-3, 'A white becomes neutral');
  nearV(C.adaptMatrix(A, 0), I, 1e-9, 'D = 0 changes nothing');
  const half = C.mul3(C.adaptMatrix(A, 0.5), A);
  assert.ok(half[0] > half[2] && half[0] < A[0], 'half adaptation stays warm but less so');
});

test('hue families for the palette filter', () => {
  assert.equal(C.hueFamily('#f4f2ec'), 'weiss');
  assert.equal(C.hueFamily('#7d9a7a'), 'gruen');
  assert.equal(C.hueFamily('#808080'), 'grau');
  assert.equal(C.hueFamily('#2b4c7e'), 'blau');
  assert.equal(C.hueFamily('#c8553d'), 'rot');
  assert.equal(C.hueFamily('#e6d8c3'), 'beige');
  assert.equal(C.hueFamily('#6b4a32'), 'braun');
  assert.equal(C.hueFamily('#e8c547'), 'gelb');
});
