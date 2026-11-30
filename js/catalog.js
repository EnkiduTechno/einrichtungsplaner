/* What can be placed in a room. Sizes are cm and every one can be changed after adding.
   kind: furniture | lamp. `build` names the 3D builder; `opts` are model settings with their defaults.
   IKEA names are only used to describe the size and look; this project is not connected to IKEA. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});

/* furniture colours */
const WOOD = {
  weiss: ['Weiß', '#ecebe6'], eiche_weiss: ['Eiche weiß lasiert', '#d6c6aa'], birke: ['Birke', '#d8b98c'], eiche: ['Eiche', '#b48c5c'],
  nussbaum: ['Nussbaum', '#6b4a35'], schwarzbraun: ['Schwarzbraun', '#3a3330'], hellgrau: ['Hellgrau', '#cfd0cc'], dunkelgrau: ['Dunkelgrau', '#4c4d4e'],
  schwarz: ['Schwarz', '#242424'], salbei: ['Salbeigrün', '#a3ad97'], blau: ['Graublau', '#5d7286']
};
const TEXTILE = {
  weiss: ['Weiß', '#f1efe9'], creme: ['Creme', '#ece3d1'], leinen: ['Leinen', '#d6ccbb'], hellgrau: ['Hellgrau', '#c4c3bf'], grau: ['Grau', '#8b8d8f'],
  anthrazit: ['Anthrazit', '#45484c'], salbei: ['Salbei', '#98a48b'], terracotta: ['Terracotta', '#b56a4c'], senf: ['Senf', '#c49a3d'],
  rosa: ['Altrosa', '#cfa8a2'], blau: ['Rauchblau', '#5c7389'], dunkelblau: ['Dunkelblau', '#2f3c55'], gruen: ['Flaschengrün', '#3f5a4a']
};
/* allowed values for model settings */
const ENUMS = {
  style: ['schlicht', 'kopfteil', 'polster', 'futon'], drawerSide: ['rechts', 'links'], shade: ['stoff', 'metall', 'glas'],
  aim: ['wand', 'unten', 'oben', 'raum'], legs: ['metall', 'holz'],
  species: ['monstera', 'geigenfeige', 'strelitzie', 'bogenhanf', 'efeutute', 'olivenbaum', 'gummibaum', 'kaktus'],
  motif: ['abstrakt', 'linien', 'landschaft', 'kreise', 'foto']
};
const RANGES = { mh: [5, 40], headH: [0, 150], pillows: [0, 4], shelves: [1, 12], drawers: [1, 8], cols: [1, 6], rows: [1, 6], doors: [0, 4], seats: [1, 4], drop: [0, 300], fw: [0.5, 12], mat: [0, 20], closed: [0, 100] };

const f = (key, group, name, w, d, h, build, extra) => Object.assign({ key, group, name, kind: 'furniture', w, d, h, z: 0, shape: 'rect', build, color: WOOD.weiss[1], color2: WOOD.weiss[1], opts: {} }, extra || {});
const MODELS = {};
[
  f('pax', 'IKEA', 'PAX Kleiderschrank (konfigurierbar)', 200, 60, 236, 'pax', { note: 'Korpusse 50/75/100 cm, 35/58 cm tief, 201/236 cm hoch; Drehtüren 50 und 25 cm, Schiebetürpaare 150 oder 200 cm.' }),
  f('alex132', 'IKEA', 'ALEX Schreibtisch 132×58', 132, 58, 76, 'alex', { note: 'Zwei breite Schubladen, Stahlgestell, 62 cm Beinfreiheit' }),
  f('alex100', 'IKEA', 'ALEX Schreibtisch 100×48 (vereinfacht)', 100, 48, 76, 'desk', { opts: { drawers: 1 } }),
  f('kallax24', 'IKEA', 'KALLAX Regal 2×4 Fächer', 77, 39, 147, 'cubes', { opts: { cols: 2, rows: 4 } }),
  f('kallax44', 'IKEA', 'KALLAX Regal 4×4 Fächer', 147, 39, 147, 'cubes', { opts: { cols: 4, rows: 4 } }),
  f('billy', 'IKEA', 'BILLY Bücherregal 80×28×202', 80, 28, 202, 'shelf', { opts: { shelves: 6 } }),
  f('malm3', 'IKEA', 'MALM Kommode, 3 Schubladen (Maße ca.)', 80, 48, 78, 'dresser', { opts: { drawers: 3, cols: 1 } }),
  f('malm6', 'IKEA', 'MALM Kommode, 6 Schubladen (Maße ca.)', 160, 48, 78, 'dresser', { opts: { drawers: 3, cols: 2 } }),
  f('hemnes8', 'IKEA', 'HEMNES Kommode, 8 Schubladen (Maße ca.)', 160, 50, 96, 'dresser', { opts: { drawers: 4, cols: 2 } }),
  f('lack_shelf', 'IKEA', 'LACK Wandregal 110 cm (Maße ca.)', 110, 26, 5, 'box', { z: 120 }),
  f('mosslanda', 'IKEA', 'MOSSLANDA Bilderleiste 115 cm (Maße ca.)', 115, 12, 7, 'ledge', { z: 140 }),
  f('bed140', 'Schlafen', 'Bett 140×200 mit Matratze', 146, 210, 30, 'bed', { color2: TEXTILE.weiss[1], opts: { style: 'kopfteil', mh: 20, headH: 90, pillows: 2 } }),
  f('bed90', 'Schlafen', 'Bett 90×200 mit Matratze', 96, 210, 30, 'bed', { color2: TEXTILE.weiss[1], opts: { style: 'schlicht', mh: 18, headH: 0, pillows: 1 } }),
  f('bed160', 'Schlafen', 'Bett 160×200 mit Matratze', 166, 210, 30, 'bed', { color2: TEXTILE.weiss[1], opts: { style: 'kopfteil', mh: 20, headH: 90, pillows: 2 } }),
  f('nightstand', 'Schlafen', 'Nachttisch', 40, 35, 55, 'dresser', { opts: { drawers: 1, cols: 1 } }),
  f('desk', 'Arbeiten', 'Schreibtisch (beliebig)', 140, 70, 75, 'desk', { opts: { drawers: 0 } }),
  f('office_chair', 'Arbeiten', 'Bürostuhl', 62, 62, 100, 'officechair', { color: '#2e2f31', color2: TEXTILE.anthrazit[1] }),
  f('chair', 'Arbeiten', 'Stuhl', 45, 50, 82, 'chair', { color: WOOD.eiche[1] }),
  f('dresser', 'Aufbewahrung', 'Kommode, 3 Schubladen', 80, 48, 78, 'dresser', { opts: { drawers: 3, cols: 1 } }),
  f('dresser_wide', 'Aufbewahrung', 'Kommode breit, 2×3 Schubladen', 160, 48, 78, 'dresser', { opts: { drawers: 3, cols: 2 } }),
  f('wardrobe', 'Aufbewahrung', 'Kleiderschrank (Platzhalter)', 100, 58, 201, 'wardrobe', { opts: { doors: 2 } }),
  f('shelf', 'Aufbewahrung', 'Bücherregal', 80, 28, 202, 'shelf', { opts: { shelves: 5 } }),
  f('wall_shelf', 'Aufbewahrung', 'Wandregal (Brett)', 80, 20, 3, 'box', { z: 120 }),
  f('sofa', 'Wohnen', 'Sofa, 3 Sitze', 220, 95, 85, 'sofa', { color: TEXTILE.grau[1], color2: '#2b2b2b', opts: { seats: 3 } }),
  f('sofa2', 'Wohnen', 'Sofa, 2 Sitze', 170, 90, 85, 'sofa', { color: TEXTILE.grau[1], color2: '#2b2b2b', opts: { seats: 2 } }),
  f('armchair', 'Wohnen', 'Sessel', 80, 85, 85, 'sofa', { color: TEXTILE.salbei[1], color2: WOOD.eiche[1], opts: { seats: 1 } }),
  f('coffee_table', 'Wohnen', 'Couchtisch', 100, 55, 45, 'table', { color: WOOD.eiche[1] }),
  f('table', 'Wohnen', 'Esstisch', 160, 90, 75, 'table', { color: WOOD.eiche[1] }),
  f('round_table', 'Wohnen', 'Runder Tisch', 100, 100, 75, 'table', { color: WOOD.eiche[1], shape: 'round' }),
  f('tv', 'Wohnen', 'Fernseher 55″', 123, 6, 71, 'tv', { z: 50, color: '#1b1b1c' }),
  f('rug', 'Textilien', 'Teppich', 200, 140, 1, 'rug', { color: TEXTILE.leinen[1] }),
  f('curtain', 'Textilien', 'Vorhang (Paar)', 180, 8, 245, 'curtain', { color: TEXTILE.leinen[1], opts: { closed: 0, sheer: false }, note: 'Mit „An Fenster setzen“ vor ein Fenster hängen. Geschlossen dämpft er das Tageslicht.' }),
  f('cushion', 'Textilien', 'Kissen 45×45', 45, 15, 45, 'cushion', { color: TEXTILE.senf[1] }),
  f('art', 'Deko', 'Bild mit Rahmen 50×70', 50, 3, 70, 'art', { z: 115, color: '#1f1f1f', color2: '#f6f4ef', opts: { fw: 2.5, mat: 6, motif: 'abstrakt' } }),
  f('mirror', 'Deko', 'Spiegel 50×150', 50, 3, 150, 'mirror', { z: 40, color: '#2b2b2b' }),
  f('radiator', 'Raum', 'Heizkörper', 100, 10, 60, 'radiator', { z: 15, color: '#f2f2ef' }),
  f('box', 'Raum', 'Block (beliebig)', 60, 60, 60, 'box', { color: WOOD.hellgrau[1] }),
  f('shape', 'Raum', 'Eigene Form (Ecken ziehen)', 140, 90, 75, 'box', { color: WOOD.hellgrau[1], shape: 'poly', points: [[-70, -45], [70, -45], [70, 5], [40, 45], [-40, 45], [-70, 5]] }),
  f('column', 'Raum', 'Säule oder Kamin', 40, 40, 250, 'box', { color: '#e9e7e2' }),
  f('beam', 'Raum', 'Deckenbalken', 300, 16, 16, 'box', { z: 234, color: WOOD.eiche[1] })
].forEach(m => { MODELS[m.key] = m; });

/* plants: size, pot colour, how much light they want */
const PLANTS = {
  monstera: { name: 'Monstera', w: 70, h: 120, need: 'hell, keine pralle Mittagssonne', lux: 800 },
  geigenfeige: { name: 'Geigenfeige', w: 55, h: 170, need: 'sehr hell', lux: 1500 },
  strelitzie: { name: 'Strelitzie', w: 70, h: 160, need: 'sehr hell, gern Sonne', lux: 2000 },
  bogenhanf: { name: 'Bogenhanf', w: 35, h: 80, need: 'genügsam, auch halbschattig', lux: 150 },
  efeutute: { name: 'Efeutute (hängend)', w: 35, h: 45, need: 'halbschattig', lux: 300, z: 170 },
  olivenbaum: { name: 'Olivenbaum', w: 60, h: 150, need: 'so sonnig wie möglich', lux: 3000 },
  gummibaum: { name: 'Gummibaum', w: 50, h: 130, need: 'hell bis halbschattig', lux: 600 },
  kaktus: { name: 'Säulenkaktus', w: 25, h: 60, need: 'sonnig', lux: 2500 }
};
Object.entries(PLANTS).forEach(([k, p]) => { MODELS['plant_' + k] = f('plant_' + k, 'Pflanzen', p.name, p.w, p.w, p.h, 'plant', { shape: 'round', z: p.z || 0, color: k === 'efeutute' ? '#e9e5dc' : '#b5653f', opts: { species: k } }); });

/* lamps: dist = how the light leaves the fixture */
const l = (key, name, w, d, h, z, lm, dist, extra) => Object.assign({ key: 'lamp_' + key, group: 'Lampen', name, kind: 'lamp', w, d, h, z, shape: 'round', build: 'lamp_' + key, lm, kelvin: 2700, dist, color: '#f1f0ec', color2: TEXTILE.leinen[1], opts: {} }, extra || {});
[
  l('ceiling', 'Deckenleuchte', 40, 40, 10, null, 1500, 'down', { kelvin: 3000 }),
  l('pendant', 'Pendelleuchte', 35, 35, 25, null, 800, 'shade', { opts: { shade: 'stoff', drop: 60 } }),
  l('floor', 'Stehlampe', 40, 40, 160, 0, 1000, 'updown', {}),
  l('table', 'Tischlampe', 25, 25, 45, 0, 400, 'updown', {}),
  l('wall', 'Wandleuchte', 20, 12, 20, 170, 400, 'updown', { shape: 'rect' }),
  l('spot', 'Spot (richtbar)', 10, 10, 12, null, 350, 'spot', { color: '#2a2a2a', opts: {} }),
  l('strip', 'LED-Streifen', 150, 1.5, 1, 100, 600, 'panel', { shape: 'rect', opts: { aim: 'wand' } }),
  l('bulb', 'Glühbirne (nackt)', 8, 8, 12, null, 800, 'omni', { opts: { drop: 40 } })
].forEach(m => { MODELS[m.key] = m; });

const GROUP_ORDER = ['IKEA', 'Schlafen', 'Arbeiten', 'Aufbewahrung', 'Wohnen', 'Textilien', 'Deko', 'Pflanzen', 'Lampen', 'Raum'];
const GROUPS = GROUP_ORDER.map(g => ({ group: g, items: Object.values(MODELS).filter(m => m.group === g) })).filter(g => g.items.length);

const FLOORS = {
  eiche_hell: { name: 'Parkett Eiche hell', hex: '#c9a77c', pattern: 'planks' }, eiche: { name: 'Parkett Eiche natur', hex: '#a97c4f', pattern: 'planks' },
  eiche_dunkel: { name: 'Parkett Eiche dunkel', hex: '#6b4a33', pattern: 'planks' }, fischgrat: { name: 'Fischgrät Eiche', hex: '#b48a5c', pattern: 'herringbone' },
  dielen_weiss: { name: 'Dielen weiß', hex: '#e4dfd4', pattern: 'wide' }, laminat_grau: { name: 'Laminat grau', hex: '#9b968e', pattern: 'planks' },
  vinyl: { name: 'Vinyl hell', hex: '#d8cdb9', pattern: 'planks' }, teppich: { name: 'Teppichboden', hex: '#8f8a82', pattern: 'carpet' },
  fliesen: { name: 'Fliesen hell', hex: '#d9d6cf', pattern: 'tiles' }, beton: { name: 'Betonoptik', hex: '#a5a29c', pattern: 'plain' }
};
const FINISH = { matt: { name: 'Matt', rough: 0.95 }, seidenmatt: { name: 'Seidenmatt', rough: 0.75 }, seidenglanz: { name: 'Seidenglanz', rough: 0.45 } };
const KELVIN = [[1800, 'Kerze'], [2200, 'Glühbirne gedimmt'], [2700, 'Warmweiß wie Glühbirne'], [3000, 'Warmweiß'], [4000, 'Neutralweiß'], [5000, 'Kaltweiß'], [6500, 'Tageslichtweiß']];
const PLACES = [['Berlin', 52.52, 13.405], ['Hamburg', 53.55, 9.99], ['München', 48.14, 11.58], ['Köln', 50.94, 6.96], ['Frankfurt', 50.11, 8.68], ['Leipzig', 51.34, 12.37],
  ['Dresden', 51.05, 13.74], ['Stuttgart', 48.78, 9.18], ['Düsseldorf', 51.23, 6.78], ['Wien', 48.21, 16.37], ['Zürich', 47.37, 8.54]];
const OPENING_TYPES = { window: 'Fenster', door: 'Tür', bay: 'Erker', niche: 'Wandnische', openwall: 'Durchgang (ohne Tür)', roof: 'Dachfenster in der Schräge', skylight: 'Oberlicht in flacher Decke' };

RP.catalog = { PLANTS, MODELS, GROUPS, WOOD, TEXTILE, ENUMS, RANGES, FLOORS, FINISH, KELVIN, PLACES, OPENING_TYPES };
})(typeof window !== 'undefined' ? window : globalThis);
