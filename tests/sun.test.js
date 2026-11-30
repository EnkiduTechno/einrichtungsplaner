process.env.TZ = 'Europe/Berlin';
const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'sun'].forEach(f => require(`../js/${f}.js`));
const S = globalThis.RP.sun;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (±${tol})`);
const BER = [52.52, 13.405];
const local = (ymd, hh, mm) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d, hh, mm || 0); };

test('sun position in Berlin at solar noon (solstices)', () => {
  const june = S.position(new Date(Date.UTC(2026, 5, 21, 11, 8)), ...BER);
  near(june.el, 60.9, 0.4, 'June elevation'); near(june.az, 180, 3, 'June azimuth');
  const dec = S.position(new Date(Date.UTC(2026, 11, 21, 11, 8)), ...BER);
  near(dec.el, 14.0, 0.5, 'December elevation');
});

test('plan directions follow the north arrow', () => {
  const v = (a, b) => a.forEach((x, i) => near(x, b[i], 1e-9));
  v(S.planDir(90, 0), [1, 0]);     // east is to the right when north is up
  v(S.planDir(0, 90), [1, 0]);     // north arrow turned to the right
  v(S.planDir(180, 0), [0, 1]);    // south is down
});

test('sunrise and sunset', () => {
  const t = S.sunTimes('2026-06-21', ...BER);
  near(t.rise, 4 * 60 + 43, 6, 'rise'); near(t.set, 21 * 60 + 33, 6, 'set');
});

test('daylight levels and colours', () => {
  const night = S.daylight({ date: local('2026-06-21', 23, 30), lat: BER[0], lon: BER[1], weather: 'clear' });
  assert.equal(night.sunLux, 0); assert.ok(night.skyLux < 5);
  const grey = S.daylight({ date: local('2026-06-21', 13, 10), lat: BER[0], lon: BER[1], weather: 'overcast' });
  assert.equal(grey.sunLux, 0); assert.ok(grey.skyLux > 5000 && grey.skyLux < 40000, String(grey.skyLux));
  const noon = S.daylight({ date: local('2026-06-21', 13, 10), lat: BER[0], lon: BER[1], weather: 'clear' });
  assert.ok(noon.sunLux > 60000, String(noon.sunLux)); assert.ok(noon.sunK > 5000 && noon.sunK < 6000, String(noon.sunK));
  const dusk = S.daylight({ date: local('2026-06-21', 21, 5), lat: BER[0], lon: BER[1], weather: 'clear' });
  assert.ok(dusk.el > 0 && dusk.el < 4, String(dusk.el)); assert.ok(dusk.sunK < 3500, String(dusk.sunK));
  const south = S.surfaceSky(noon, [0, 1], 90, 0), north = S.surfaceSky(noon, [0, -1], 90, 0);
  assert.ok(south.lux > north.lux, `${south.lux} > ${north.lux}`);
  assert.ok(north.K > south.K, `${north.K} > ${south.K}`);
  assert.ok(Math.abs(globalThis.RP.color.luminance(north.rgb) - 1) < 1e-6);
  const roof = S.surfaceSky(grey, [0, -1], 40, 0), wall = S.surfaceSky(grey, [0, -1], 90, 0);
  assert.ok(roof.lux > wall.lux, 'a roof window sees more sky than a wall window');
});
