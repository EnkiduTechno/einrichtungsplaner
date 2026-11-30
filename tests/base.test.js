// node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
['util', 'geom'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP;

test('util and geom load; a 400 × 500 box has the right area', () => {
  const g = RP.geom.build({ points: [[0, 0], [400, 0], [400, 500], [0, 500]], height: 250, walls: [], slopes: [] });
  assert.equal(g.area, 200000);
  assert.equal(g.walls.length, 4);
});

test('the bundled three.js defines a global THREE with RectAreaLightUniformsLib', () => {
  const src = fs.readFileSync(path.join(__dirname, '../vendor/three.iife.min.js'), 'utf8');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  assert.ok(ctx.THREE, 'THREE missing');
  assert.equal(ctx.THREE.REVISION, '170');
  assert.equal(typeof ctx.THREE.RectAreaLightUniformsLib.init, 'function');
  assert.equal(typeof ctx.THREE.WebGLRenderer, 'function');
});
