/* The project file: one JSON document with the room, its paints, the furniture and lamps, and the daylight settings.
   normalize() accepts anything (files and share links come from other people) and returns a safe, complete project. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});

const APP = 'einrichtungsplaner', VERSION = 1;
const KINDS = ['furniture', 'lamp'];
const SHAPES = ['rect', 'round', 'tri', 'lshape', 'ushape', 'poly'];
const OPENINGS = ['window', 'door', 'bay', 'niche', 'openwall', 'roof', 'skylight'];
const FINISHES = ['matt', 'seidenmatt', 'seidenglanz'];
const WEATHER = ['clear', 'partly', 'overcast'];
const MAX = { points: 64, items: 400, openings: 80, slopes: 16 };

const u = () => RP.util, cat = () => RP.catalog, col = () => RP.color;
const n = (v, d, a, b) => u().clamp(u().num(v, d), a, b);
const s = (v, d, m) => u().str(v, d, m || 80);
const p = (v, list, d) => u().pick(v, list, d);
const id = v => (typeof v === 'string' && /^[\w-]{1,32}$/.test(v)) ? v : u().uid();
const arr = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];
const hex = (v, d) => col().normHex(v) || d;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

const WHITE = { hex: '#f3f1ec', name: 'Kalkweiß', code: '', src: 'Grundfarben', finish: 'matt' };
function normPaint(pt, fb) {
  pt = obj(pt); fb = fb || WHITE;
  const h = col().normHex(pt.hex);
  if (!h) return Object.assign({}, fb);
  return { hex: h, name: s(pt.name, '', 60), code: s(pt.code, '', 30), src: s(pt.src, '', 60), finish: p(pt.finish, FINISHES, fb.finish || 'matt') };
}
const todayYMD = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* model settings: only keys the model knows, numbers clamped, words from their list */
function normOpts(model, o) {
  o = obj(o); const out = {}, E = cat().ENUMS, R = cat().RANGES;
  Object.entries(model.opts || {}).forEach(([k, def]) => {
    if (typeof def === 'number') { const r = R[k] || [-1e4, 1e4]; out[k] = n(o[k], def, r[0], r[1]); }
    else if (typeof def === 'string') out[k] = E[k] ? p(o[k], E[k], def) : s(o[k], def, 40);
    else if (typeof def === 'boolean') out[k] = o[k] == null ? def : !!o[k];
  });
  return out;
}

function normItem(i) {
  i = obj(i);
  const kind = p(i.kind, KINDS, 'furniture'), M = cat().MODELS;
  let key = s(i.model, '', 40);
  if (kind === 'lamp' && key && !key.startsWith('lamp_')) key = 'lamp_' + key;
  let m = M[key];
  if (!m || m.kind !== kind) { key = kind === 'lamp' ? 'lamp_ceiling' : 'box'; m = M[key]; }
  const o = { id: id(i.id), kind, model: key, name: s(i.name, m.name, 60),
    x: n(i.x, 100, -5000, 20000), y: n(i.y, 100, -5000, 20000), rot: u().norm360(n(i.rot, 0, -3600, 3600)),
    z: n(i.z, m.z == null ? 0 : m.z, 0, 1000), w: n(i.w, m.w, 1, 3000), d: n(i.d, m.d, 0.5, 3000), h: n(i.h, m.h, 0, 1000),
    shape: p(i.shape, SHAPES, m.shape || 'rect'), color: hex(i.color, m.color), color2: hex(i.color2, m.color2), opts: normOpts(m, i.opts) };
  if (i.locked) o.locked = true;
  if (key === 'pax' && RP.pax) { o.pax = RP.pax.norm(i.pax); o.w = RP.pax.width(o.pax); o.d = RP.pax.depth(o.pax); o.h = o.pax.h; o.shape = 'rect'; }
  if ((key === 'art') && typeof i.img === 'string' && i.img.length < 1.6e6 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i.img)) o.img = i.img;
  if (o.shape === 'poly') {
    const pts = arr(i.points || m.points, 48).filter(q => Array.isArray(q) && q.length >= 2).map(q => [n(q[0], 0, -1500, 1500), n(q[1], 0, -1500, 1500)]);
    if (pts.length >= 3) o.points = pts; else o.shape = 'rect';
  }
  if (o.shape === 'lshape' || o.shape === 'ushape') { o.backDepth = n(i.backDepth, o.d / 3, 1, o.d); o.armWidth = n(i.armWidth, o.w / 3, 1, o.w); if (o.shape === 'lshape') o.mirror = !!i.mirror; }
  if (kind === 'lamp') {
    o.on = i.on !== false; o.lm = n(i.lm, m.lm, 10, 20000); o.kelvin = Math.round(n(i.kelvin, m.kelvin, 1000, 10000));
    o.mode = p(i.mode, ['weiss', 'rgb'], 'weiss'); o.rgb = hex(i.rgb, '#ff9a3c'); o.tilt = n(i.tilt, 0, -90, 90);
    o.ceil = i.ceil == null ? m.z == null : !!i.ceil;   // hangs from the ceiling: z follows the ceiling height
  }
  return o;
}

function normRoom(r) {
  r = obj(r);
  let points = arr(r.points, MAX.points).filter(q => Array.isArray(q) && q.length >= 2).map(q => [u().r1(n(q[0], 0, -5000, 20000)), u().r1(n(q[1], 0, -5000, 20000))]);
  points = points.filter((q, i) => { const prev = points[(i + points.length - 1) % points.length]; return points.length < 2 || Math.hypot(q[0] - prev[0], q[1] - prev[1]) > 0.5; });
  if (points.length < 3) points = [[0, 0], [400, 0], [400, 500], [0, 500]];
  const nW = points.length, wallsIn = arr(r.walls, MAX.points);
  const des = v => RP.design ? RP.design.normLayers(v) : [];
  const walls = points.map((_, i) => ({ paint: normPaint(obj(wallsIn[i]).paint, WHITE), design: des(obj(wallsIn[i]).design) }));
  const height = n(r.height, 250, 150, 1000);
  const slopes = arr(r.slopes, MAX.slopes).filter(x => x && typeof x === 'object').map(x => ({ id: id(x.id), wall: Math.round(n(x.wall, 0, 0, nW - 1)), knee: n(x.knee, 100, 0, height), run: n(x.run, 150, 1, 2000),
    extA: n(x.extA, 0, -2000, 2000), extB: n(x.extB, 0, -2000, 2000), paint: normPaint(x.paint, WHITE), design: des(x.design) }));
  const openings = arr(r.openings, MAX.openings).filter(o => o && typeof o === 'object').map(o => {
    const type = p(o.type, OPENINGS, 'window');
    const out = { id: id(o.id), type, wall: Math.round(n(o.wall, 0, 0, nW - 1)), offset: n(o.offset, 50, -100, 5000), width: n(o.width, 100, 5, 2000),
      zb: n(o.zb, type === 'door' || type === 'openwall' || type === 'niche' ? 0 : 90, 0, 1000), zt: n(o.zt, 210, 1, 1000), label: s(o.label, '', 40),
      depth: n(o.depth, type === 'bay' ? 60 : type === 'niche' ? 40 : 0, 0, 500), splay: n(o.splay, type === 'bay' ? 30 : 0, 0, 500),
      hinge: o.hinge === 'right' ? 'right' : 'left', swing: p(o.swing, ['in', 'out'], 'in'), style: p(o.style, ['single', 'double', 'sliding'], 'single'),
      count: Math.round(n(o.count, 1, 1, 8)), beam: n(o.beam, 10, 0, 200), beamDepth: n(o.beamDepth, 16, 0, 200), length: n(o.length, 120, 10, 600),
      sillWall: n(o.sillWall, 90, 0, 1000), sillReveal: n(o.sillReveal, 16, 0, 200),
      revealPaint: o.revealPaint ? normPaint(o.revealPaint, WHITE) : null, leafHex: hex(o.leafHex, '#f2f1ec') };
    if (type === 'skylight') { out.x = n(o.x, 150, -5000, 20000); out.y = n(o.y, 150, -5000, 20000); }
    if (out.zt <= out.zb) out.zt = out.zb + 10;
    return out;
  });
  const fl = obj(r.floor);
  return { points, walls, height, slopes, openings, ceilPaint: normPaint(r.ceilPaint, WHITE), ceilDesign: des(r.ceilDesign),
    floor: { type: p(fl.type, Object.keys(cat().FLOORS), 'eiche_hell'), hex: col().normHex(fl.hex) || null }, frameHex: hex(r.frameHex, '#f4f4f1') };
}
function normLight(l) {
  l = obj(l);
  const date = typeof l.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.date) && !isNaN(new Date(l.date + 'T12:00').getTime()) ? l.date : todayYMD();
  return { lat: n(l.lat, 52.52, -80, 80), lon: n(l.lon, 13.405, -180, 180), place: s(l.place, 'Berlin', 40), north: u().norm360(n(l.north, 0, -3600, 3600)),
    date, time: Math.round(n(l.time, 14 * 60, 0, 1439)), weather: p(l.weather, WEATHER, 'clear'), glass: n(l.glass, 0.7, 0.2, 0.95) };
}

function normalize(raw) {
  raw = obj(raw);
  return { app: APP, v: VERSION, name: s(raw.name, 'Mein Zimmer', 80), room: normRoom(raw.room),
    items: arr(raw.items, MAX.items).filter(i => i && typeof i === 'object' && KINDS.includes(i.kind)).map(normItem), light: normLight(raw.light),
    templates: arr(raw.templates, 30).filter(t => t && typeof t === 'object').map(t => ({ id: id(t.id), name: s(t.name, 'Vorlage', 40), layers: RP.design ? RP.design.normLayers(t.layers) : [], x0: n(t.x0, 0, -5000, 5000), width: n(t.width, 400, 10, 5000) })).filter(t => t.layers.length),
    paintCalc: { mlPerM2: n(obj(raw.paintCalc).mlPerM2, 120, 40, 400), coats: Math.round(n(obj(raw.paintCalc).coats, 2, 1, 4)) },
    variants: arr(raw.variants, 12).filter(v => v && typeof v === 'object' && v.snap && v.snap.room).map(v => ({ id: id(v.id), name: s(v.name, 'Variante', 40), savedAt: s(v.savedAt, '', 30),
      snap: { room: normRoom(v.snap.room), items: arr(v.snap.items, MAX.items).filter(i => i && typeof i === 'object' && KINDS.includes(i.kind)).map(normItem) } })),
    lightScenes: arr(raw.lightScenes, 12).filter(l => l && typeof l === 'object' && l.lamps && typeof l.lamps === 'object').map(l => {
      const lamps = {};
      Object.entries(l.lamps).slice(0, 60).forEach(([k, v]) => { if (!/^[\w-]{1,32}$/.test(k) || !v || typeof v !== 'object') return; lamps[k] = { on: v.on !== false, lm: n(v.lm, 800, 10, 20000), kelvin: Math.round(n(v.kelvin, 2700, 1000, 10000)), mode: p(v.mode, ['weiss', 'rgb'], 'weiss'), rgb: hex(v.rgb, '#ff9a3c') }; });
      return { id: id(l.id), name: s(l.name, 'Lichtszene', 40), lamps };
    }),
    views: arr(raw.views, 12).filter(v => v && typeof v === 'object' && v.cam && typeof v.cam === 'object').map(v => {
      const c = obj(v.cam), num = (k, d, a, b) => n(c[k], d, a, b);
      return { id: id(v.id), name: s(v.name, 'Ansicht', 40), cam: { mode: c.mode === 'walk' ? 'walk' : 'orbit', theta: num('theta', 0, -100, 100), phi: num('phi', 1, 0, 3.2), r: num('r', 8, 0.1, 100), tx: num('tx', 2, -100, 200), ty: num('ty', 1, -10, 20), tz: num('tz', 2, -100, 200), x: num('x', 2, -100, 200), y: num('y', 2, -100, 200), yaw: num('yaw', 0, -100, 100), pitch: num('pitch', 0, -1.6, 1.6) } };
    }) };
}

/* ---- rooms to start from ---- */
const rectPts = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]];
const TEMPLATES = {
  rect: { label: 'Rechteck', room: (w, d, h) => ({ points: rectPts(w, d), height: h }) },
  lshape: { label: 'L-Form', room: (w, d, h) => ({ points: [[0, 0], [w, 0], [w, d * 0.55], [w * 0.6, d * 0.55], [w * 0.6, d], [0, d]], height: h }) },
  shed: { label: 'Eine Dachschräge', room: (w, d, h) => ({ points: rectPts(w, d), height: h, slopes: [{ wall: 1, knee: 90, run: Math.min(200, w / 2) }] }) },
  attic: { label: 'Dachgeschoss (zwei Schrägen)', room: (w, d, h) => ({ points: rectPts(w, d), height: h, slopes: [{ wall: 1, knee: 100, run: Math.min(150, w / 3) }, { wall: 3, knee: 100, run: Math.min(150, w / 3) }] }) }
};
function fromTemplate(key, w, d, h) {
  const t = TEMPLATES[key] || TEMPLATES.rect;
  return normalize({ name: 'Mein Zimmer', room: t.room(w || 400, d || 500, h || 250), items: [] });
}

/* ---- rooms from the Room Acoustics Planner: room and openings and furniture; speakers, treatment and listeners are left out ---- */
function fromAcoustics(a) {
  const r = obj(a.room);
  const room = { points: r.points, height: r.height, slopes: arr(r.slopes, MAX.slopes).map(x => Object.assign({}, x, { paint: undefined, mat: undefined })),
    openings: arr(r.openings, MAX.openings).map(o => Object.assign({}, o, { mat: undefined })) };
  const BY_TYPE = { desk: 'desk', table: 'table', round_table: 'round_table', coffee_table: 'coffee_table', chest: 'dresser', sideboard: 'dresser', wardrobe: 'wardrobe',
    bookshelf: 'shelf', wall_shelf: 'wall_shelf', sofa2: 'sofa2', sofa3: 'sofa', armchair: 'armchair', chair: 'chair', rug: 'rug', tv: 'tv', radiator: 'radiator' };
  const modelFor = it => {
    const t = String(it.type || '').toLowerCase(), nm = String(it.name || '').toLowerCase();
    if (/mattress|matratze/.test(nm)) return 'box';
    if (/bedside|nightstand|nachttisch/.test(nm)) return 'nightstand';
    if (BY_TYPE[t]) return BY_TYPE[t];
    if (/^bed/.test(t) || /\bbett\b|\bbed\b/.test(nm)) return it.w >= 155 ? 'bed160' : it.w >= 120 ? 'bed140' : 'bed90';
    if (/desk|schreibtisch/.test(nm)) return 'desk';
    if (/\btv\b|fernseh/.test(nm)) return 'tv';
    if (/sofa|couch/.test(nm)) return 'sofa';
    if (/chest|kommode|drawer/.test(nm)) return 'dresser';
    if (/shelf|regal/.test(nm)) return 'shelf';
    if (/rug|teppich/.test(nm)) return 'rug';
    return 'box';
  };
  const items = arr(a.items, MAX.items).filter(i => i && (i.kind === 'furniture' || i.kind === 'structure')).map(i => ({
    kind: 'furniture', model: modelFor(i), name: i.name, x: i.x, y: i.y, z: i.z, rot: i.rot, w: i.w, d: i.d, h: i.h, shape: i.shape, points: i.points,
    backDepth: i.backDepth, armWidth: i.armWidth, mirror: i.mirror, color: /mattress|matratze/i.test(String(i.name)) ? '#eeebe4' : undefined }));
  return normalize({ name: a.name, room, items });
}

/* accept a project, an acoustics-planner project, or nonsense */
function load(o) {
  if (o && o.app === APP) return normalize(o);
  if (o && o.app === 'room-acoustics-planner') return fromAcoustics(o);
  return null;
}

/* ---- share links: the project, compressed, in the URL fragment (which is never sent to any server) ---- */
async function pipe(bytes, stream) { const w = stream.writable.getWriter(); w.write(bytes); w.close(); return new Uint8Array(await new Response(stream.readable).arrayBuffer()); }
const b64 = bytes => { let t = ''; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function encodeShare(proj) {
  const noImg = list => list.map(i => { if (!i.img) return i; const c = Object.assign({}, i); delete c.img; return c; });
  const slim = Object.assign({}, proj, { items: noImg(proj.items), variants: (proj.variants || []).map(v => Object.assign({}, v, { snap: { room: v.snap.room, items: noImg(v.snap.items) } })) });   // pictures stay out of links
  const bytes = new TextEncoder().encode(JSON.stringify(slim));
  if (typeof CompressionStream === 'function') return '1' + b64(await pipe(bytes, new CompressionStream('deflate-raw')));
  return '0' + b64(bytes);
}
async function decodeShare(text) {
  try {
    const kind = text[0], bytes = unb64(text.slice(1));
    const raw = kind === '1' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    if (raw.length > 4e6) return null;
    return load(JSON.parse(new TextDecoder().decode(raw)));
  } catch (e) { return null; }
}

RP.project = { APP, VERSION, KINDS, MAX, FINISHES, WHITE, normalize, normItem, normRoom, normLight, normPaint, normOpts, load, fromTemplate, fromAcoustics, TEMPLATES, encodeShare, decodeShare, todayYMD };
})(typeof window !== 'undefined' ? window : globalThis);
