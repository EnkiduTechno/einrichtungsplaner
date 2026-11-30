/* The app shell: state, undo, autosave, files and links, dialogs, toolbar, painting surfaces. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

const LS_PROJ = 'einrichtungsplaner:project', LS_UI = 'einrichtungsplaner:ui';
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const parse = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

const savedUI = parse(lsGet(LS_UI)) || {};
const ui = {
  mode: ['plan', '3d', 'split', 'wall'].includes(savedUI.mode) ? savedUI.mode : 'split', layer: null, wallSurface: null,
  snap: savedUI.snap || 5, layers: Object.assign({ dims: true }, savedUI.layers || {}), theme: savedUI.theme || '',
  tab: 'room', sel: null, draw: null,
  view: savedUI.view === 'photo' ? 'photo' : 'eye', ev: U.clamp(U.num(savedUI.ev, 0), -3, 3),
  active: savedUI.active && RP.color.normHex(savedUI.active.hex) ? savedUI.active : { hex: '#9ca88c', name: 'Salbei', code: '', src: 'Grundfarben' },
  recent: Array.isArray(savedUI.recent) ? savedUI.recent.filter(p => p && RP.color.normHex(p.hex)).slice(0, 12) : [],
  brush: false, palette: savedUI.palette || 'grund', lightmap: ['now', 'hours'].includes(savedUI.lightmap) ? savedUI.lightmap : null
};
const saveUI = () => lsSet(LS_UI, JSON.stringify({ mode: ui.mode, snap: ui.snap, layers: ui.layers, theme: ui.theme, view: ui.view, ev: ui.ev, active: ui.active, recent: ui.recent, palette: ui.palette, lightmap: ui.lightmap }));

let proj = RP.project.fromTemplate('rect', 400, 500, 250);
let last = JSON.stringify(proj), undoStack = [], redoStack = [], saveTimer = null;

/* ---------------------------------------------------------------- state changes */
function setStatus(t) { const el = $('#status'); if (el) el.textContent = t; }
function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(() => setStatus(lsSet(LS_PROJ, last) ? 'Im Browser gespeichert' : 'Nicht gespeichert: Datei › Projekt speichern'), 300); }
/* call after changing the project; records an undo step */
function commit() {
  const s = JSON.stringify(proj); if (s === last) return false;
  undoStack.push(last); if (undoStack.length > 150) undoStack.shift();
  redoStack = []; last = s; updUndo(); persist(); return true;
}
function restore(json) { proj = RP.project.normalize(JSON.parse(json)); last = json; fixSel(); renderAll(); updUndo(); persist(); }
function undo() { if (!undoStack.length) return; redoStack.push(last); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(last); restore(redoStack.pop()); }
function updUndo() { $('#undoBtn').disabled = !undoStack.length; $('#redoBtn').disabled = !redoStack.length; }
function replaceProject(next, message) {
  undoStack.push(last); redoStack = [];
  proj = next; last = JSON.stringify(proj); ui.sel = null; ui.draw = null;
  updUndo(); persist(); RP.plan.fit(); renderAll(); RP.view3d.fit();
  if (message) toast(message);
}

const item = id => proj.items.find(i => i.id === id);
const selectedItem = () => ui.sel && ui.sel.t === 'item' ? item(ui.sel.id) : null;
function fixSel() {
  const s = ui.sel; if (!s) return;
  if ((s.t === 'item' && !item(s.id)) || (s.t === 'open' && !proj.room.openings.find(o => o.id === s.id)) ||
      (s.t === 'slope' && !proj.room.slopes.find(o => o.id === s.id)) || ((s.t === 'wall' || s.t === 'corner') && !(s.id < proj.room.points.length)) ||
      (s.t === 'surface' && !surfaceExists(s.id))) ui.sel = null;
}
function select(sel, opts) {
  const before = surfaceOf(ui.sel), after = surfaceOf(sel);
  if (before !== after && !(opts && opts.layer)) ui.layer = null;
  ui.sel = sel;
  if (!(opts && opts.keepTab)) {
    if (sel && (sel.t === 'wall' || sel.t === 'slope' || sel.t === 'corner')) ui.tab = 'room';
    if (sel && sel.t === 'open') ui.tab = 'openings';
  }
  RP.panels.render(); RP.plan.render(); if (ui.mode === 'wall') RP.wallview.render();
}
function renderAll() { $('#projName').value = proj.name; RP.panels.render(); RP.plan.render(); RP.view3d.schedule(); RP.lightbar.render(); if (ui.mode === 'wall') RP.wallview.render(); }
/* cheap updates while something is dragged or typed */
function live() { RP.plan.render(); RP.panels.syncInspector(); RP.view3d.schedule(); if (ui.mode === 'wall') RP.wallview.render(); }
function changed(what) { commit(); if (what === 'light') { RP.view3d.relight(); RP.lightbar.render(); RP.plan.render(); } else { RP.view3d.schedule(); RP.plan.render(); } RP.panels.render(); }

/* ---------------------------------------------------------------- surfaces and paint */
/* surface ids: wall:i, slope:<id>, ceiling, floor, reveal:<openingId>, door:<openingId> */
function surfaceOf(sel) {
  if (!sel) return null;
  if (sel.t === 'surface') return sel.id;
  if (sel.t === 'wall') return 'wall:' + sel.id;
  if (sel.t === 'slope') return 'slope:' + sel.id;
  return null;
}
function surfaceExists(id) {
  const [k, v] = id.split(':');
  if (k === 'wall') return +v < proj.room.walls.length;
  if (k === 'slope') return proj.room.slopes.some(s => s.id === v);
  if (k === 'reveal' || k === 'door') return proj.room.openings.some(o => o.id === v);
  return k === 'ceiling' || k === 'floor';
}
function surfaceLabel(id) {
  const [k, v] = id.split(':'), R = proj.room;
  if (k === 'wall') return `Wand ${U.letter(+v)}`;
  if (k === 'slope') { const s = R.slopes.find(x => x.id === v); return s ? `Schräge über Wand ${U.letter(s.wall)}` : 'Schräge'; }
  if (k === 'ceiling') return 'Decke';
  if (k === 'floor') return 'Boden';
  const op = R.openings.find(o => o.id === v);
  if (k === 'door') return `Türblatt${op ? ' in Wand ' + U.letter(op.wall) : ''}`;
  if (k === 'reveal') return op ? `${op.type === 'roof' ? 'Dachfenster-Nische' : op.type === 'niche' ? 'Wandnische' : 'Fensterlaibung'} (Wand ${U.letter(op.wall)})` : 'Laibung';
  return id;
}
/* the paint of a surface ({hex, name, code, src, finish}); door leaves and the floor give a bare colour */
function surfacePaint(id) {
  const [k, v] = id.split(':'), R = proj.room;
  if (k === 'wall') return R.walls[+v] && R.walls[+v].paint;
  if (k === 'slope') { const s = R.slopes.find(x => x.id === v); return s && s.paint; }
  if (k === 'ceiling') return R.ceilPaint;
  if (k === 'floor') { const f = RP.catalog.FLOORS[R.floor.type]; return { hex: R.floor.hex || f.hex, name: f.name, code: '', src: '', finish: 'matt' }; }
  const op = R.openings.find(o => o.id === v); if (!op) return null;
  if (k === 'door') return { hex: op.leafHex, name: 'Türblatt', code: '', src: '', finish: 'seidenglanz' };
  if (op.revealPaint) return op.revealPaint;
  if (op.type === 'roof') { const s = R.slopes.find(x => x.wall === op.wall); if (s) return s.paint; }
  return R.walls[op.wall] && R.walls[op.wall].paint;
}
/* apply a colour to a surface; keeps that surface's finish unless one is given */
function paintSurface(id, paint, opts) {
  const [k, v] = id.split(':'), R = proj.room, hex = RP.color.normHex(paint.hex); if (!hex) return false;
  const old = surfacePaint(id) || {};
  const p = RP.project.normPaint({ hex, name: paint.name, code: paint.code, src: paint.src, finish: paint.finish || old.finish });
  if (k === 'wall' && R.walls[+v]) R.walls[+v].paint = p;
  else if (k === 'slope') { const s = R.slopes.find(x => x.id === v); if (!s) return false; s.paint = p; }
  else if (k === 'ceiling') R.ceilPaint = p;
  else if (k === 'floor') { if (!(opts && opts.floor)) { toast('Den Boden stellst du im Raum-Tab unter „Boden“ ein.'); return false; } R.floor.hex = hex; }
  else { const op = R.openings.find(o => o.id === v); if (!op) return false; if (k === 'door') op.leafHex = hex; else op.revealPaint = p; }
  return true;
}
function useColor(paint) {
  ui.active = { hex: paint.hex, name: paint.name || paint.hex, code: paint.code || '', src: paint.src || '' };
  ui.recent = [ui.active].concat(ui.recent.filter(r => r.hex !== paint.hex || r.name !== ui.active.name)).slice(0, 12); saveUI();
}
/* a click on the 3D view (h = { surface } or { item } or null) */
/* the colour layer under a 3D hit (uv on the surface), or null */
function layerAtHit(h) {
  if (!h || !h.surface || !h.uv) return null;
  const lo = RP.design.layersOf(proj, h.surface); if (!lo || !lo.layers.length) return null;
  const fr = RP.design.frame(proj, RP.geom.build(proj.room), h.surface); if (!fr) return null;
  return RP.design.layerAt(fr, lo.layers, fr.x0 + h.uv[0] * (fr.x1 - fr.x0), fr.y0 + h.uv[1] * (fr.y1 - fr.y0));
}
function pick3d(h) {
  if (ui.brush) {
    if (!h) return;
    const layer = layerAtHit(h);
    if (layer) { layer.paint = RP.project.normPaint(Object.assign({}, ui.active, { finish: layer.paint.finish })); commit(); RP.view3d.schedule(); RP.panels.render(); if (ui.mode === 'wall') RP.wallview.render(); return; }
    if (h.surface) { if (paintSurface(h.surface, ui.active)) { commit(); RP.view3d.schedule(); RP.panels.render(); RP.plan.render(); if (ui.mode === 'wall') RP.wallview.render(); } }
    else if (h.item) { const it = item(h.item); if (it && it.kind === 'furniture') { it.color = ui.active.hex; commit(); RP.view3d.schedule(); RP.panels.render(); RP.plan.render(); } }
    return;
  }
  if (!h) { select(null, { keepTab: true }); return; }
  if (h.item) select({ t: 'item', id: h.item }, { keepTab: true });
  else if (h.surface) { const [k, v] = h.surface.split(':'), layer = layerAtHit(h); ui.layer = layer ? layer.id : null; select(k === 'wall' ? { t: 'wall', id: +v } : k === 'slope' ? { t: 'slope', id: v } : { t: 'surface', id: h.surface }, { keepTab: true, layer: true }); }
}
function setBrush(on) {
  ui.brush = !!on; const bar = $('#brushbar');
  bar.hidden = !ui.brush;
  if (ui.brush) bar.innerHTML = `<i style="background:${U.esc(ui.active.hex)}"></i><span>Malen mit <b>${U.esc(ui.active.name)}</b>: Wand, Decke oder Möbel anklicken</span><button class="btn small" data-act="brushOff">Fertig</button>`;
  $('#plan').classList.toggle('brush', ui.brush);
  RP.panels.render();
}

/* ---------------------------------------------------------------- dialogs */
let toastTimer = null;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2800); }
function modal(html, opts) {
  const r = $('#modalRoot');
  r.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-box${opts && opts.wide ? ' wide' : ''}">${html}</div></div>`;
  const f = r.querySelector('[autofocus]'); if (f) f.focus();
  return r.querySelector('.modal-box');
}
const closeModal = () => { $('#modalRoot').innerHTML = ''; };
const modalOpen = () => !!$('#modalRoot').firstChild;
const dialogHead = title => `<div class="card-h"><h2>${U.esc(title)}</h2><button class="x" data-act="closeModal" aria-label="Schließen">×</button></div>`;

const TPL_ICONS = {
  rect: '<svg viewBox="0 0 64 48"><path d="M6 6H58V42H6Z"/></svg>', lshape: '<svg viewBox="0 0 64 48"><path d="M6 6H58V24H36V42H6Z"/></svg>',
  shed: '<svg viewBox="0 0 64 48"><path d="M6 42V8H40L58 30V42Z"/></svg>', attic: '<svg viewBox="0 0 64 48"><path d="M4 42V28L20 8H44L60 28V42Z"/></svg>',
  draw: '<svg viewBox="0 0 64 48"><path d="M8 40L12 10L34 6L38 20L56 22L52 42Z" stroke-dasharray="4 3"/></svg>'
};
function newRoomDialog(first) {
  const body = modal(
    (first ? `<h2>Willkommen</h2><p>Lege deinen Raum an, gib den Wänden Farben und stelle Möbel und Lampen hinein. Die 3D-Ansicht zeigt die Farben bei Tageslicht zu jeder Uhrzeit und bei Lampenlicht. Alles bleibt in diesem Browser.</p>` : dialogHead('Neuer Raum')) +
    `<div><h3>Raumform</h3><div class="tpl">` +
    [['rect', 'Rechteck'], ['lshape', 'L-Form'], ['shed', 'Eine Schräge'], ['attic', 'Dachgeschoss'], ['draw', 'Selbst zeichnen']].map(([k, l], i) => `<button type="button" data-tpl="${k}" aria-pressed="${i === 0}">${TPL_ICONS[k]}<span>${l}</span></button>`).join('') + `</div></div>` +
    `<div><h3>Größe</h3><div class="fields three">` +
    `<label class="fld">Breite<span class="inp"><input id="nw" type="number" value="400"><i>cm</i></span></label>` +
    `<label class="fld">Länge<span class="inp"><input id="nd" type="number" value="500"><i>cm</i></span></label>` +
    `<label class="fld">Raumhöhe<span class="inp"><input id="nh" type="number" value="250"><i>cm</i></span></label></div></div>` +
    `<label class="check"><input type="checkbox" id="nbasic" checked> Mit einem Fenster, einer Tür und einer Deckenleuchte beginnen</label>` +
    `<div class="row" style="justify-content:space-between"><div class="row"><button class="btn" data-act="openFile">Projekt oder Akustikplaner-Raum öffnen…</button>${first ? '' : '<button class="btn" data-act="closeModal">Abbrechen</button>'}</div><button class="btn primary" id="ncreate" autofocus>Raum anlegen</button></div>`
  );
  let key = 'rect';
  $$('.tpl button', body).forEach(b => b.addEventListener('click', () => { key = b.dataset.tpl; $$('.tpl button', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
  $('#ncreate', body).addEventListener('click', () => {
    const w = U.clamp(U.num($('#nw', body).value, 400), 150, 3000), d = U.clamp(U.num($('#nd', body).value, 500), 150, 3000), h = U.clamp(U.num($('#nh', body).value, 250), 180, 800);
    const next = RP.project.fromTemplate(key === 'draw' ? 'rect' : key, Math.round(w), Math.round(d), Math.round(h));
    if ($('#nbasic', body).checked && key !== 'draw') addBasics(next);
    closeModal(); replaceProject(next);
    ui.tab = key === 'draw' ? 'room' : 'colors'; RP.panels.render();
    if (key === 'draw') RP.plan.startDraw();
  });
}
/* a window on the longest wall without a slope, a door on the opposite wall, a ceiling lamp in the middle */
function addBasics(p) {
  const g = RP.geom.build(p.room), sloped = new Set(p.room.slopes.map(s => s.wall));
  const walls = g.walls.slice().sort((a, b) => b.len - a.len), win = walls.find(w => !sloped.has(w.i)) || walls[0];
  const door = g.walls.find(w => w.i !== win.i && !sloped.has(w.i) && Math.abs(w.ux + win.ux) < 0.1 && Math.abs(w.uy + win.uy) < 0.1) || g.walls.find(w => w.i !== win.i && !sloped.has(w.i)) || g.walls[(win.i + 1) % g.walls.length];
  const ww = Math.min(140, win.len - 40);
  p.room.openings.push({ id: U.uid(), type: 'window', wall: win.i, offset: Math.round((win.len - ww) / 2), width: ww, zb: 85, zt: Math.min(p.room.height - 25, 215), depth: 20, splay: 0 });
  p.room.openings.push({ id: U.uid(), type: 'door', wall: door.i, offset: 20, width: 85, zb: 0, zt: 201 });
  p.room = RP.project.normRoom(p.room);
  p.items.push(RP.project.normItem({ kind: 'lamp', model: 'lamp_ceiling', x: Math.round((g.bbox.x0 + g.bbox.x1) / 2), y: Math.round((g.bbox.y0 + g.bbox.y1) / 2) }));
}
function helpDialog() {
  modal(dialogHead('So funktioniert der Einrichtungsplaner') +
    `<ol><li><b>Raum</b>: Ecken im Grundriss ziehen, mit <b>+</b> eine Ecke einfügen oder Wandlängen eintippen. Dachschrägen und Raumhöhe einstellen, Boden wählen.</li>
    <li><b>Fenster &amp; Türen</b>: Fenster (auch mit tiefer, schräger Nische), Dachfenster in der Schräge, Türen, Nischen. Im Grundriss an der Wand entlang ziehen.</li>
    <li><b>Farben</b>: Farbe wählen und eine Wand auswählen, oder <b>Malen</b> einschalten und Wände, Decke, Laibungen und Möbel in der 3D-Ansicht anklicken. <b>Wand gestalten</b> (oben) zeigt eine Wand frontal: halbe Höhe, Diagonale, Streifen, Bogen und mehr. Eigene Paletten lassen sich importieren.</li>
    <li><b>Möbel</b>: IKEA-Möbel (der PAX lässt sich frei zusammenstellen), Betten mit Matratze, Bilder, Pflanzen, Lampen und beliebige Blöcke. <b>Prüfen</b> über dem Grundriss zeigt, wo Platz fehlt.</li>
    <li><b>Licht</b>: Uhrzeit, Datum, Wetter und Himmelsrichtung oben in der 3D-Ansicht. Lampen ein- und ausschalten, Lichtfarbe (Kelvin) oder LED-Farbe wählen, als Lichtszene speichern. Die <b>Lichtkarte</b> zeigt im Grundriss, wohin die Sonne fällt.</li>
    <li><b>Ansehen</b>: <b>Begehen</b> geht auf Augenhöhe durch den Raum (ziehen schaut, Pfeiltasten oder WASD gehen). <b>Foto</b> berechnet das Licht genau, mit indirektem Licht, in etwa einer halben Minute. <b>Varianten</b> (oben) speichert Ideen und vergleicht sie mit einem Schieber.</li></ol>
    <p><b>„Wie das Auge“ und „Wie ein Foto“</b>: Das Auge gewöhnt sich an die Lichtfarbe. Eine weiße Wand wirkt unter einer Glühbirne warm, aber nicht orange. „Wie ein Foto“ zeigt den Farbstich ohne diese Gewöhnung.</p>
    <p class="hint"><b>Wie genau ist das?</b> Licht und Farben sind physikalisch angenähert: Sonnenstand, Himmelslicht je nach Himmelsrichtung, Lampen in Lumen und Kelvin, und wie viel Licht die Wandfarben zurückwerfen. Trotzdem ist ein Bildschirm keine Wand: Helligkeit, Bildschirmeinstellung und Umgebung verändern, wie eine Farbe wirkt. Nutze das Tool, um die Auswahl einzugrenzen, und entscheide mit einer Probedose an der echten Wand.</p>
    <p class="hint"><b>Speichern:</b> Alles wird automatisch in diesem Browser gespeichert. Zum Sichern oder Weitergeben: Datei › Projekt speichern oder Link zum Teilen kopieren.</p>
    <p class="hint"><b>Tasten:</b> <kbd>R</kbd> drehen · Pfeiltasten schieben (Shift ×10) · <kbd>Entf</kbd> löschen · <kbd>⌘ D</kbd> duplizieren · <kbd>L</kbd> sperren · <kbd>⌘ Z</kbd> rückgängig · <kbd>Esc</kbd> Malen beenden</p>
    <p class="hint">Kostenlos und Open Source (MIT-Lizenz). Kein Konto, kein Tracking. Nicht verbunden mit IKEA oder Farbherstellern; Produktnamen beschreiben nur Größe und Form.</p>`);
}

/* ---------------------------------------------------------------- files and links */
const safeName = () => (proj.name || 'raum').replace(/[^\wäöüÄÖÜß\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'raum';
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function saveFile() { download(`${safeName()}.einrichtung.json`, new Blob([JSON.stringify(proj, null, 1)], { type: 'application/json' })); toast('Projekt in deinen Downloads gespeichert'); }
function openFile(file) {
  if (!file) return;
  if (file.size > 8e6) { toast('Die Datei ist zu groß für ein Projekt.'); return; }
  file.text().then(text => {
    const data = parse(text);
    if (data && (data.colors || data.farben || (Array.isArray(data) && data.length && data[0] && data[0].hex))) { importPalette(text, file.name); return; }
    const next = RP.project.load(data);
    if (!next) { toast('Das ist keine Projektdatei des Einrichtungs- oder Akustikplaners.'); return; }
    closeModal(); replaceProject(next, data && data.app === 'room-acoustics-planner' ? `Raum „${next.name}“ aus dem Akustikplaner übernommen (Lautsprecher und Akustik-Elemente weggelassen)` : `„${next.name}“ geöffnet (Rückgängig holt den vorigen Raum zurück)`);
  });
}
function importPalette(text, name) {
  const pal = RP.palettes.parse(text, name);
  if (!pal) { toast('In der Datei wurden keine Farben gefunden (erwartet: Name und Hex-Wert wie #A1B2C3).'); return; }
  const added = RP.palettes.add(Object.assign({}, pal, { source: pal.source || name }));
  if (!added) { toast('Zu viele Paletten. Entferne zuerst eine im Farben-Tab.'); return; }
  ui.palette = added.id; saveUI(); ui.tab = 'colors'; RP.panels.render();
  toast(`Palette „${added.name}“ mit ${added.colors.length} Farben importiert`);
}
async function shareLink() {
  if (location.protocol === 'file:') { modal(dialogHead('Link zum Teilen') + `<p>Links zum Teilen gehen nur in der Online-Version. Von einer lokalen Kopie aus speicherst du das Projekt als Datei und schickst diese.</p><div class="row"><button class="btn primary" data-act="saveFile">Projekt speichern</button></div>`); return; }
  const url = location.href.split('#')[0] + '#p=' + await RP.project.encodeShare(proj);
  const show = () => { modal(dialogHead('Link zum Teilen') + `<p class="hint">Wer den Link öffnet, bekommt eine Kopie des Raums. Der Raum steckt im Link selbst, nichts wird hochgeladen.</p><textarea id="shareText" readonly></textarea>`); const t = $('#shareText'); t.value = url; t.focus(); t.select(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => toast('Link kopiert'), show); else show();
}
async function openSharedFromHash() {
  const m = location.hash.match(/^#p=(.+)$/); if (!m) return false;
  const next = await RP.project.decodeShare(m[1]);
  history.replaceState(null, '', location.pathname + location.search);
  if (!next) { toast('Der Link konnte nicht gelesen werden.'); return false; }
  const current = parse(lsGet(LS_PROJ));
  if (current && current.items && current.items.length && JSON.stringify(current) !== JSON.stringify(next)) {
    const body = modal(dialogHead('Geteilten Raum öffnen?') + `<p>„${U.esc(next.name)}“ ersetzt deinen offenen Raum. Speichere deinen vorher als Datei, wenn du ihn behalten willst.</p><div class="row"><button class="btn" data-act="saveFile">Meinen erst speichern</button><span class="spacer"></span><button class="btn" data-act="closeModal">Meinen behalten</button><button class="btn primary" id="useShared">Geteilten öffnen</button></div>`);
    $('#useShared', body).addEventListener('click', () => { closeModal(); replaceProject(next, 'Geteilter Raum geöffnet'); });
  } else replaceProject(next, 'Geteilter Raum geöffnet');
  return true;
}
function export3d() {
  if (ui.mode === 'plan') setMode('split');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const url = RP.view3d.snapshot(); if (!url) { toast('Die 3D-Ansicht ist nicht bereit.'); return; }
    fetch(url).then(r => r.blob()).then(b => { download(`${safeName()}-3d.png`, b); toast('3D-Bild in deinen Downloads gespeichert'); });
  }));
}

/* ---------------------------------------------------------------- toolbar, keyboard, boot */
function setMode(m) {
  ui.mode = m; saveUI(); $('#views').dataset.mode = m;
  $('#planWrap').hidden = m === '3d' || m === 'wall'; $('#wallWrap').hidden = m !== 'wall'; $('#threeWrap').hidden = m === 'plan';
  $$('.viewbar .seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('#snapGroup').hidden = m === '3d'; $('#dimsChip').hidden = m === '3d' || m === 'wall'; $('#checksChip').hidden = m === '3d' || m === 'wall'; $('#mapGroup').hidden = m === '3d' || m === 'wall';
  requestAnimationFrame(() => { RP.plan.fit(); RP.plan.render(); if (m === 'wall') RP.wallview.render(); if (m !== 'plan') RP.view3d.show(); });
}
function applyTheme() { if (ui.theme) document.documentElement.dataset.theme = ui.theme; else delete document.documentElement.dataset.theme; }
function buildSnap() {
  const opts = [[1, '1 cm'], [5, '5 cm'], [10, '10 cm'], [25, '25 cm']];
  if (!opts.some(o => o[0] === ui.snap)) ui.snap = 5;
  $('#snapSel').innerHTML = opts.map(([v, l]) => `<option value="${v}"${v === ui.snap ? ' selected' : ''}>${l}</option>`).join('');
}

const ACTIONS = {
  newProject: () => newRoomDialog(false), openFile: () => $('#fileInput').click(), saveFile: () => { closeModal(); saveFile(); },
  shareLink: () => shareLink(), exportImage: () => RP.plan.exportImage(), export3d: () => export3d(), closeModal: () => closeModal(),
  brushOff: () => setBrush(false), importPalette: () => $('#paletteInput').click()
};
function onAction(name, fn) { ACTIONS[name] = fn; }

function bindShell() {
  document.addEventListener('click', e => {
    const menu = $('#fileMenu'), btn = e.target.closest && e.target.closest('#fileBtn');
    if (btn) { menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); return; }
    if (!menu.hidden) { menu.hidden = true; $('#fileBtn').setAttribute('aria-expanded', 'false'); }
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const fn = ACTIONS[b.dataset.act]; if (fn) fn(b, e);
  });
  let downOnBackdrop = false;
  $('#modalRoot').addEventListener('pointerdown', e => { downOnBackdrop = e.target.classList && e.target.classList.contains('modal'); });
  $('#modalRoot').addEventListener('click', e => { if (downOnBackdrop && e.target.classList && e.target.classList.contains('modal')) closeModal(); downOnBackdrop = false; });
  $('#undoBtn').addEventListener('click', undo); $('#redoBtn').addEventListener('click', redo);
  $('#helpBtn').addEventListener('click', helpDialog);
  $('#themeBtn').addEventListener('click', () => { const dark = ui.theme ? ui.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; ui.theme = dark ? 'light' : 'dark'; applyTheme(); saveUI(); RP.view3d.request(); RP.plan.render(); });
  $('#projName').addEventListener('change', e => { proj.name = e.target.value.slice(0, 80) || 'Mein Zimmer'; commit(); });
  $('#fileInput').addEventListener('change', e => { openFile(e.target.files[0]); e.target.value = ''; });
  $('#paletteInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 5e6) { toast('Die Datei ist zu groß.'); return; } f.text().then(t => importPalette(t, f.name)); });
  let depth = 0; const veil = $('#dropveil'), hasFile = e => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  addEventListener('dragenter', e => { if (!hasFile(e)) return; depth++; veil.hidden = false; });
  addEventListener('dragleave', e => { if (!hasFile(e)) return; if (--depth <= 0) veil.hidden = true; });
  addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
  addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; veil.hidden = true; const f = e.dataTransfer.files[0]; if (!f) return; if (/\.(csv|tsv|txt)$/i.test(f.name)) f.text().then(t => importPalette(t, f.name)); else openFile(f); });
  $$('.viewbar .seg button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#snapSel').addEventListener('change', e => { ui.snap = +e.target.value; saveUI(); });
  const dims = $('#ly-dims'); dims.checked = !!ui.layers.dims; dims.addEventListener('change', () => { ui.layers.dims = dims.checked; saveUI(); RP.plan.render(); });
  const ms = $('#mapSel'); ms.value = ui.lightmap || ''; ms.addEventListener('change', () => { ui.lightmap = ms.value || null; saveUI(); if (ui.lightmap === 'hours') toast('Sonnenstunden werden berechnet…'); setTimeout(() => RP.plan.render(), 30); });
  const chk = $('#ly-checks'); chk.checked = ui.layers.checks !== false; chk.addEventListener('change', () => { ui.layers.checks = chk.checked; saveUI(); RP.plan.render(); });
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '', typing = /INPUT|SELECT|TEXTAREA/.test(tag), mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); return; }
    if (modalOpen()) { if (e.key === 'Escape') { e.preventDefault(); closeModal(); } return; }
    if (RP.plan.drawKey(e)) return;
    if (typing) return;
    if (e.key === 'Escape' && ui.brush) { setBrush(false); return; }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    RP.panels.key(e);
  });
}

async function start() {
  applyTheme();
  const saved = parse(lsGet(LS_PROJ)), had = saved && RP.project.load(saved);
  if (had) proj = had;
  last = JSON.stringify(proj);
  bindShell(); buildSnap(); updUndo();
  RP.plan.init(); RP.panels.init(); RP.view3d.init(); RP.lightbar.init(); RP.wallview.init();
  setMode(ui.mode);
  renderAll(); RP.plan.fit(); RP.plan.render();
  const shared = await openSharedFromHash();
  if (!had && !shared) newRoomDialog(true);
  addEventListener('hashchange', () => openSharedFromHash());
}

RP.app = {
  start, get proj() { return proj; }, ui, saveUI, commit, undo, redo, replaceProject, renderAll, live, changed, select, selectedItem, item, fixSel, setMode,
  toast, modal, closeModal, modalOpen, dialogHead, onAction, newRoomDialog, saveFile, download, safeName, $, $$,
  surfaceOf, surfaceLabel, surfacePaint, paintSurface, useColor, pick3d, setBrush, importPalette, layerAtHit
};
})(window);
