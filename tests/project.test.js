const test = require('node:test');
const assert = require('node:assert');
['util', 'color', 'geom', 'catalog', 'palettes', 'project'].forEach(f => require(`../js/${f}.js`));
const RP = globalThis.RP;

test('normalize turns garbage into a usable room with white walls', () => {
  const p = RP.project.normalize({ room: 'nope', items: [null, 5, { kind: 'speaker' }], light: { lat: 999 } });
  assert.equal(p.app, 'einrichtungsplaner');
  assert.equal(p.room.points.length, 4);
  assert.equal(p.room.walls.length, 4);
  p.room.walls.forEach(w => assert.match(w.paint.hex, /^#[0-9a-f]{6}$/));
  assert.ok(p.light.lat <= 80);
  assert.ok(p.items.every(i => i.kind === 'furniture' || i.kind === 'lamp'));
});

test('paints keep their own colour; bad colours fall back', () => {
  const p = RP.project.normalize({ room: { points: [[0, 0], [300, 0], [300, 300], [0, 300]], walls: [{ paint: { hex: '#7D9A7A', name: 'Salbei', finish: 'seidenmatt' } }, { paint: { hex: 'red' } }] } });
  assert.equal(p.room.walls[0].paint.hex, '#7d9a7a');
  assert.equal(p.room.walls[0].paint.finish, 'seidenmatt');
  assert.match(p.room.walls[1].paint.hex, /^#[0-9a-f]{6}$/);
  assert.notEqual(p.room.walls[1].paint.hex, 'red');
});

test('catalog items and lamps normalise with their model defaults', () => {
  const p = RP.project.normalize({ items: [
    { kind: 'furniture', model: 'alex132', x: 100, y: 100 },
    { kind: 'furniture', model: 'bed140', x: 200, y: 200, opts: { style: 'banana', mh: 999 } },
    { kind: 'lamp', model: 'floor', kelvin: 50, lm: -3, mode: 'rgb', rgb: '#ff0000' },
    { kind: 'furniture', model: 'does-not-exist' }
  ] });
  const [desk, bed, lamp, unknown] = p.items;
  assert.equal(desk.w, 132); assert.equal(desk.d, 58); assert.equal(desk.h, 76);
  assert.ok(RP.catalog.ENUMS.style.includes(bed.opts.style));
  assert.ok(bed.opts.mh <= 40);
  assert.equal(lamp.kind, 'lamp'); assert.ok(lamp.kelvin >= 1000); assert.ok(lamp.lm >= 10); assert.equal(lamp.rgb, '#ff0000'); assert.equal(lamp.on, true);
  assert.equal(unknown.model, 'box');
});

test('imports an acoustics planner project', () => {
  const acoustics = {
    app: 'room-acoustics-planner', v: 1, name: 'Studio',
    room: { points: [[0, 0], [476, 0], [476, 410], [0, 410]], height: 260, walls: [{ mat: 'drywall' }, { mat: 'masonry' }, { mat: 'drywall' }, { mat: 'drywall' }],
      slopes: [{ id: 's1', wall: 2, knee: 39, run: 135, extA: 0, extB: 0, mat: 'drywall' }],
      openings: [{ id: 'o1', type: 'roof', wall: 2, offset: 50, width: 88, count: 2, beam: 12, length: 173.5, sillWall: 69, sillReveal: 16, mat: 'glass' }, { id: 'o2', type: 'door', wall: 0, offset: 10, width: 85, zt: 200 }] },
    items: [
      { kind: 'furniture', type: 'desk', name: 'ALEX desk', x: 100, y: 100, w: 100, d: 48, h: 76 },
      { kind: 'furniture', type: 'bed_double', name: 'Bed frame', x: 300, y: 300, w: 140, d: 200, h: 40 },
      { kind: 'speaker', name: 'Left', x: 50, y: 50 }, { kind: 'sub', name: 'Sub' }, { kind: 'listener', name: 'You' },
      { kind: 'treatment', name: 'Panel' }, { kind: 'area', name: 'Dance floor' }, { kind: 'structure', name: 'Column', w: 40, d: 40, h: 250 },
      { kind: 'furniture', type: '', name: 'VIKHAMMER bedside table', w: 40, d: 39, h: 65 }, { kind: 'furniture', type: 'tv', name: 'TV (on board behind chest)', w: 115, d: 15, h: 71, z: 105 },
      { kind: 'furniture', type: 'bed_double', name: 'Mattress on the bed', w: 140, d: 200, h: 20, z: 40 }
    ]
  };
  const p = RP.project.load(acoustics);
  assert.ok(p, 'loads');
  assert.equal(p.app, 'einrichtungsplaner');
  assert.equal(p.name, 'Studio');
  assert.equal(p.room.height, 260);
  assert.equal(p.room.slopes.length, 1); assert.equal(p.room.slopes[0].knee, 39);
  assert.equal(p.room.openings.length, 2); assert.equal(p.room.openings[0].type, 'roof'); assert.equal(p.room.openings[0].count, 2);
  assert.equal(p.items.length, 6);
  assert.deepEqual(p.items.map(i => i.model), ['desk', 'bed140', 'box', 'nightstand', 'tv', 'box']);
  assert.equal(p.items[4].z, 105);
  assert.equal(p.items[1].w, 140);
});

test('palette files: messy CSV and JSON', () => {
  const csv = 'Name;Hex;Nr\nSalbei;#9ca88c;S-01\nKaputt;nicht;S-02\nKurz;#abc;S-03\n;#123456;\nSalbei;#9CA88C;S-01\n';
  const a = RP.palettes.parse(csv, 'Meine Farben.csv');
  assert.equal(a.name, 'Meine Farben');
  assert.deepEqual(a.colors.map(c => c.hex), ['#9ca88c', '#aabbcc', '#123456']);
  assert.equal(a.colors[0].code, 'S-01');
  assert.ok(a.colors[2].name.length > 0, 'unnamed colours get their hex as a name');
  const b = RP.palettes.parse(JSON.stringify({ name: 'Test', colors: [{ name: 'A', hex: '#010203', group: 'X' }, { name: 'B', hex: 'zz' }] }), 'x.json');
  assert.equal(b.name, 'Test'); assert.equal(b.colors.length, 1); assert.equal(b.colors[0].group, 'X');
  const c = RP.palettes.parse(JSON.stringify([{ name: 'Only', hex: '#fefefe' }]), 'list.json');
  assert.equal(c.colors.length, 1);
  const big = RP.palettes.parse(Array.from({ length: 10000 }, (_, i) => `F${i},#${(i * 97 % 0xffffff).toString(16).padStart(6, '0')}`).join('\n'), 'big.csv');
  assert.equal(big.colors.length, 3000);
  assert.equal(RP.palettes.parse('garbage', 'g.txt'), null);
  assert.equal(RP.palettes.parse('{"broken json', 'g.json'), null);
});

test('palette storage works without localStorage', () => {
  const before = RP.palettes.list().length;
  const pal = RP.palettes.add({ name: 'P', colors: [{ name: 'A', hex: '#111111', code: '', group: '' }] });
  assert.ok(pal.id);
  assert.equal(RP.palettes.list().length, before + 1);
  RP.palettes.remove(pal.id);
  assert.equal(RP.palettes.list().length, before);
  assert.ok(RP.palettes.list()[0].builtin);
  assert.ok(RP.palettes.BUILTIN.colors.length >= 40);
});

test('every catalog entry can be added by its key', () => {
  RP.catalog.GROUPS.forEach(g => g.items.forEach(m => {
    assert.equal(RP.catalog.MODELS[m.key], m, `catalog key ${m.key}`);
    const it = RP.project.normItem({ kind: m.kind, model: m.key });
    assert.equal(it.model, m.key);
  }));
});

test('palette JSON keeps its note and source', () => {
  const note = 'Ungefähre Bildschirmwerte von der Website des Herstellers, nur für die private Planung. Vor dem Streichen eine Probe an der Wand ansehen.';
  const p = RP.palettes.parse(JSON.stringify({ name: 'X', source: 'https://example.org/farben', note, colors: [{ name: 'A', hex: '#123456' }] }), 'x.json');
  assert.equal(p.note, note); assert.equal(p.source, 'https://example.org/farben');
  const added = RP.palettes.add(p); assert.equal(added.note, note); RP.palettes.remove(added.id);
});
