const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'spectral'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP, S = RP.spectral, C = RP.color;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const chroma = lin => C.oklch(C.linearToHex(lin)).C;

test('colour matching functions peak where they should', () => {
  const i555 = S.WL.indexOf(550);
  assert.ok(S.CMF[1][i555] > 0.97 && S.CMF[1][i555] < 1.01, String(S.CMF[1][i555]));
  assert.equal(S.WL.length, 36);
});

test('a colour under the reference light comes back unchanged', () => {
  ['#7d9a7a', '#c8553d', '#f3f1ec', '#2b4c7e'].forEach(h => {
    const lin = C.hexToLinear(h), out = S.render(lin, S.LIGHTS.ref.spd, 1);
    out.forEach((v, i) => near(v, lin[i], 0.025, h));
  });
});

test('white stays white for an adapted eye under every light', () => {
  Object.values(S.LIGHTS).forEach(L => S.render([1, 1, 1], L.spd, 1).forEach(v => near(v, 1, 0.03, L.name)));
});

test('reds look duller under a cheap LED than under a bulb', () => {
  const red = C.hexToLinear('#c8553d');
  const bulb = chroma(S.render(red, S.LIGHTS.bulb.spd, 1)), led80 = chroma(S.render(red, S.LIGHTS.led80.spd, 1)), led95 = chroma(S.render(red, S.LIGHTS.led95.spd, 1));
  assert.ok(led80 < bulb, `Ra 80 ${led80} < bulb ${bulb}`);
  assert.ok(led95 > led80, `Ra 95 ${led95} > Ra 80 ${led80}`);
});

test('extreme colours stay finite and in range', () => {
  ['#000000', '#ffffff', '#ff0000', '#0000ff', '#00ff00'].forEach(h => Object.values(S.LIGHTS).forEach(L => {
    S.render(C.hexToLinear(h), L.spd, 0.9).forEach(v => assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${h} ${L.name} ${v}`));
  }));
  assert.ok(S.deltaE('#808080', '#808080') < 1e-9 && S.deltaE('#808080', '#c8553d') > 5);
});
