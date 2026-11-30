/* Side panel: Raum, Fenster & Türen, Möbel and Licht tabs, the inspector (furniture, lamps, surfaces) and all input binding.
   The Farben tab lives in colors.js. Every value that comes from a project goes through esc() before it reaches innerHTML. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util, G = RP.geom, CAT = RP.catalog;
const { esc, r1, clamp, fmtLen, lenValue, parseLen } = U;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
let tabbody, inspector;
const geo = () => G.build(proj().room);
const $ = (s, r) => (r || document).querySelector(s);

/* ---------------------------------------------------------------- inputs */
const fid = k => 'f-' + k.replace(/[^a-z0-9]/gi, '-');
function lenIn(label, k, cm, opts) {
  opts = opts || {};
  return `<label class="fld${opts.full ? ' full' : ''}">${label}<span class="inp"><input type="text" inputmode="decimal" id="${fid(k)}" data-k="${esc(k)}" data-len="1" value="${esc(lenValue(cm))}"${opts.min != null ? ` data-min="${opts.min}"` : ''}${opts.max != null ? ` data-max="${opts.max}"` : ''}><i>cm</i></span></label>`;
}
function numIn(label, k, v, unit, opts) {
  opts = opts || {};
  return `<label class="fld${opts.full ? ' full' : ''}">${label}<span class="inp"><input type="number" id="${fid(k)}" data-k="${esc(k)}" value="${esc(v)}" step="${opts.step || 1}"${opts.min != null ? ` min="${opts.min}"` : ''}${opts.max != null ? ` max="${opts.max}"` : ''}>${unit ? `<i>${unit}</i>` : ''}</span></label>`;
}
function selIn(label, k, v, options, opts) {
  return `<label class="fld${opts && opts.full ? ' full' : ''}">${label}<span class="inp"><select id="${fid(k)}" data-k="${esc(k)}">${options.map(([val, l]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></span></label>`;
}
function textIn(label, k, v, ph, opts) {
  return `<label class="fld${opts && opts.full ? ' full' : ''}">${label}<span class="inp"><input type="text" class="txt" id="${fid(k)}" data-k="${esc(k)}" value="${esc(v)}" placeholder="${esc(ph || '')}" maxlength="60"></span></label>`;
}
const colorIn = (label, k, hex) => `<label class="fld">${label}<span class="inp" style="padding:2px"><input type="color" data-k="${esc(k)}" value="${esc(hex)}" style="height:24px;padding:0;cursor:pointer"></span></label>`;
const check = (label, k, v) => `<label class="check"><input type="checkbox" id="${fid(k)}" data-k="${esc(k)}"${v ? ' checked' : ''}> ${label}</label>`;
const wallOpts = () => geo().walls.map((w, i) => [i, `Wand ${w.letter} (${fmtLen(w.len)})`]);
const entries = o => Object.entries(o);
const swatchBtn = (hex, act, extra, title) => `<button class="swatch" style="background:${esc(hex)};width:22px;height:22px;aspect-ratio:auto" data-act="${act}" ${extra || ''} title="${esc(title || '')}" aria-label="${esc(title || hex)}"></button>`;

/* ---------------------------------------------------------------- Raum */
function roomTab() {
  const P = proj(), g = geo(), sel = ui().sel, fl = CAT.FLOORS[P.room.floor.type];
  let h = `<section class="sec"><div class="row"><button class="btn small" data-act="newProject">Neuer Raum…</button><button class="btn small" data-act="draw">Wände zeichnen</button><button class="btn small" data-act="measure">Maße eintippen</button></div>
    <p class="hint">Runde Griffe im Grundriss verschieben Ecken, <b>+</b> fügt eine ein. Fläche ${U.fmtArea(g.area)} · Rauminhalt etwa ${U.fmtVol(G.volume(g, P.room.openings))}</p></section>`;
  if (G.selfIntersects(g.pts)) h += `<p class="hint warn-text">Die Wände kreuzen sich. Verschiebe eine Ecke, damit sich der Umriss nicht überlappt.</p>`;
  if (sel && sel.t === 'corner') {
    const p = g.pts[sel.id];
    if (p) h += `<div class="card is-sel"><div class="card-h"><span>Ecke zwischen Wand ${g.walls[(sel.id + g.walls.length - 1) % g.walls.length].letter} und ${g.walls[sel.id].letter}</span></div><div class="fields">${lenIn('x', `corner|${sel.id}|0`, p[0])}${lenIn('y', `corner|${sel.id}|1`, p[1])}</div><div class="row"><button class="btn small danger" data-act="delCorner" data-i="${sel.id}">Ecke entfernen</button></div></div>`;
  }
  h += `<section class="sec"><div class="sec-h"><h3>Wände</h3><span class="hint">Länge · Farbe</span></div><div class="walls">`;
  g.walls.forEach((w, i) => {
    const isSel = sel && ((sel.t === 'wall' && sel.id === i) || (sel.t === 'surface' && sel.id === 'wall:' + i));
    h += `<div class="wrow${isSel ? ' is-sel' : ''}"><button class="wl" data-act="selwall" data-i="${i}" title="Wand ${w.letter} auswählen">${w.letter}</button>` +
      `<span class="inp"><input type="text" inputmode="decimal" id="w-len-${i}" data-k="wlen|${i}" data-len="1" data-min="5" value="${esc(lenValue(w.len))}" aria-label="Länge von Wand ${w.letter}"><i>cm</i></span>` +
      swatchBtn(P.room.walls[i].paint.hex, 'selwall', `data-i="${i}"`, `${P.room.walls[i].paint.name || ''} (Wand ${w.letter} auswählen)`) +
      `<button class="x" data-act="delCorner" data-i="${(i + 1) % g.walls.length}" title="Wand ${w.letter} mit der nächsten zusammenlegen" aria-label="Wand ${w.letter} entfernen">×</button></div>`;
  });
  h += `</div><p class="hint">Eine geänderte Länge verschiebt die nächste Wand mit.</p></section>`;
  h += `<section class="sec"><h3>Höhe, Decke, Boden</h3><div class="fields">${lenIn('Raumhöhe', 'room||height', P.room.height, { min: 150, max: 1000 })}
    <label class="fld">Decke<span class="row">${swatchBtn(P.room.ceilPaint.hex, 'selsurf', 'data-id="ceiling"', 'Decke auswählen')}<span class="hint">${esc(P.room.ceilPaint.name || P.room.ceilPaint.hex)}</span></span></label>
    ${selIn('Boden', 'floor||type', P.room.floor.type, entries(CAT.FLOORS).map(([k, f]) => [k, f.name]), { full: true })}</div>
    <div class="colorrow"><span class="hint">Farbton des Bodens</span><input type="color" data-k="floor||hex" value="${esc(P.room.floor.hex || fl.hex)}">${P.room.floor.hex ? '<button class="btn small" data-act="floorReset">wie Vorlage</button>' : ''}</div></section>`;
  h += `<section class="sec"><h3>Dachschrägen</h3>`;
  if (!P.room.slopes.length) h += `<p class="hint">Für Dachgeschosse: Wähle die Wand, zu der das Dach herunterkommt, und füge die Schräge hinzu.</p>`;
  P.room.slopes.forEach(s => {
    const si = g.slopes.find(x => x.id === s.id), isSel = sel && sel.t === 'slope' && sel.id === s.id, K = f => `slope|${s.id}|${f}`;
    h += `<div class="card${isSel ? ' is-sel' : ''}"><div class="card-h"><span class="row">${swatchBtn(s.paint.hex, 'selslope', `data-id="${esc(s.id)}"`, 'Schräge auswählen')} Schräge über Wand ${U.letter(s.wall)}</span><button class="x" data-act="delSlope" data-id="${esc(s.id)}" aria-label="Schräge entfernen">×</button></div><div class="fields">` +
      selIn('Kommt herunter zu', K('wall'), s.wall, wallOpts(), { full: true }) + lenIn('Kniestock (Höhe an der Wand)', K('knee'), s.knee, { min: 0 }) + lenIn('Erreicht flache Decke nach', K('run'), s.run, { min: 1 }) +
      numIn('Neigung', K('pitch'), r1(si ? U.deg(Math.atan(si.k)) : 45), '°', { min: 1, max: 89, step: 0.5 }) +
      `</div><details class="more"><summary>Nur über einem Teil der Wand</summary><div class="fields">${lenIn('Über Anfangsecke hinaus', K('extA'), s.extA)}${lenIn('Über Endecke hinaus', K('extB'), s.extB)}</div></details></div>`;
  });
  h += `<div class="row"><span class="inp" style="flex:1"><select id="newSlopeWall" aria-label="Wand für neue Schräge">${wallOpts().map(([v, l]) => `<option value="${v}"${(sel && sel.t === 'wall' && sel.id === v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></span><button class="btn small" data-act="addSlope">+ Schräge</button></div></section>`;
  h += `<p class="hint">Einen Raum aus dem Akustikplaner übernimmst du mit Datei › Projekt öffnen (die .room.json-Datei).</p>`;
  return h;
}
function measureDialog() {
  const g = geo();
  const turns = g.walls.map((w, i) => { const n = g.walls[(i + 1) % g.walls.length]; return Math.round(U.deg(Math.atan2(w.ux * n.uy - w.uy * n.ux, w.ux * n.ux + w.uy * n.uy)) * 10) / 10; });
  const body = app().modal(app().dialogHead('Maße eintippen') +
    `<p class="hint">Eine Wand pro Zeile, einmal im Uhrzeigersinn um den Raum: <b>Länge</b>, dann die <b>Drehung</b> am Ende der Wand in Grad (90 = rechts abbiegen, −90 = links). Längen in cm, auch 1,2m geht.</p>
    <textarea id="measText" spellcheck="false"></textarea><p class="computed" id="measGap"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-act="closeModal">Abbrechen</button><button class="btn primary" id="measApply">Diese Wände übernehmen</button></div>
    <p class="hint">Das ersetzt den Umriss. Schrägen und Fenster werden entfernt, Möbel bleiben.</p>`);
  const ta = $('#measText', body); ta.value = g.walls.map((w, i) => `${lenValue(w.len)} ${turns[i]}`).join('\n');
  const read = () => {
    const list = ta.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.*?)(?:\s+(-?\d+(?:[.,]\d+)?))?\s*°?$/); return m ? { len: parseLen(m[1].trim()), turn: m[2] == null ? 90 : parseFloat(m[2].replace(',', '.')) } : null; });
    if (list.length < 3 || list.some(r => !r || !(r.len > 0))) return null;
    return G.fromMeasurements(list.slice(0, 60));
  };
  const show = () => { const r = read(); $('#measGap', body).textContent = !r ? 'Mindestens drei Zeilen „Länge Drehung“.' : r.gap < 1 ? 'Die Wände schließen genau.' : `Die letzte Wand endet ${fmtLen(r.gap)} vom Anfang entfernt${r.gap <= 5 ? ' (normale Messungenauigkeit).' : ' – eine zusätzliche Wand schließt die Lücke.'}`; };
  ta.addEventListener('input', show); show();
  $('#measApply', body).addEventListener('click', () => {
    const r = read(); if (!r) return;
    if (G.selfIntersects(r.pts)) { app().toast('Diese Wände kreuzen sich. Prüfe die Drehungen.'); return; }
    const room = proj().room, paint = room.walls[0].paint; room.points = r.pts; room.walls = r.pts.map((_, i) => ({ paint: Object.assign({}, (room.walls[i] || {}).paint || paint) })); room.slopes = []; room.openings = [];
    app().closeModal(); app().commit(); RP.plan.fit(); app().renderAll();
  });
}

/* ---------------------------------------------------------------- Fenster & Türen */
function openingsTab() {
  const P = proj(), sel = ui().sel, g = geo();
  let h = `<section class="sec"><div class="row">${entries(CAT.OPENING_TYPES).map(([k, l]) => `<button class="btn small" data-act="addOpening" data-type="${k}">+ ${l}</button>`).join('')}</div>
    <p class="hint">Neue kommen an die ausgewählte Wand. Im Grundriss an der Wand entlang ziehen oder Maße eintippen. „Ab Ecke“ zählt vom Anfang der Wand (im Uhrzeigersinn).</p>
    <div class="colorrow"><span class="hint">Fensterrahmen und Türzargen</span><input type="color" data-k="room||frameHex" value="${esc(P.room.frameHex)}"></div></section>`;
  if (!P.room.openings.length) h += `<p class="hint">Noch nichts eingefügt.</p>`;
  P.room.openings.forEach(op => {
    const isSel = sel && sel.t === 'open' && sel.id === op.id, K = f => `open|${op.id}|${f}`, w = g.walls[op.wall];
    const corner = w ? `${g.walls[(op.wall + g.walls.length - 1) % g.walls.length].letter}/${w.letter}` : '';
    h += `<div class="card${isSel ? ' is-sel' : ''}"><div class="card-h"><span>${CAT.OPENING_TYPES[op.type]}${op.type === 'skylight' ? '' : ` · Wand ${U.letter(op.wall)}`}</span><button class="x" data-act="delOpening" data-id="${esc(op.id)}" aria-label="Entfernen">×</button></div><div class="fields">`;
    h += selIn('Art', K('type'), op.type, entries(CAT.OPENING_TYPES));
    if (op.type !== 'skylight') h += selIn('Wand', K('wall'), op.wall, wallOpts()) + lenIn(`Ab Ecke ${corner}`, K('offset'), op.offset);
    if (op.type === 'window') {
      h += lenIn('Breite', K('width'), op.width, { min: 5 }) + lenIn('Brüstungshöhe', K('zb'), op.zb, { min: 0 }) + lenIn('Oberkante', K('zt'), op.zt) + lenIn('Nischentiefe (Fenster zurückgesetzt)', K('depth'), op.depth, { min: 0 });
      if (op.depth >= 3) h += lenIn('Laibung schräg, je Seite', K('splay'), op.splay, { min: 0 });
    } else if (op.type === 'door') {
      h += lenIn('Breite', K('width'), op.width, { min: 20 }) + lenIn('Höhe', K('zt'), op.zt, { min: 50 }) + selIn('Art', K('style'), op.style, [['single', 'Einflügelig'], ['double', 'Zweiflügelig'], ['sliding', 'Schiebetür']]);
      if (op.style === 'single') h += selIn('Scharnier', K('hinge'), op.hinge, [['left', 'Am Anfang'], ['right', 'Am Ende']]);
      if (op.style !== 'sliding') h += selIn('Öffnet', K('swing'), op.swing, [['in', 'Nach innen'], ['out', 'Nach außen']]);
      h += `<label class="fld">Türblatt<span class="inp" style="padding:2px"><input type="color" data-k="${esc(K('leafHex'))}" value="${esc(op.leafHex)}" style="height:24px;padding:0"></span></label>`;
    } else if (op.type === 'bay') {
      h += lenIn('Breite an der Wand', K('width'), op.width, { min: 20 }) + lenIn('Tiefe nach außen', K('depth'), op.depth, { min: 5 }) + lenIn('Seiten schräg, je', K('splay'), op.splay, { min: 0 }) + lenIn('Unterkante', K('zb'), op.zb, { min: 0 }) + lenIn('Oberkante', K('zt'), op.zt);
    } else if (op.type === 'niche') {
      h += lenIn('Breite', K('width'), op.width, { min: 5 }) + lenIn('Tiefe', K('depth'), op.depth, { min: 3 }) + lenIn('Unterkante', K('zb'), op.zb, { min: 0 }) + lenIn('Oberkante', K('zt'), op.zt) + lenIn('Seiten schräg, je', K('splay'), op.splay, { min: 0 });
    } else if (op.type === 'openwall') {
      h += lenIn('Breite', K('width'), op.width, { min: 20 }) + lenIn('Höhe', K('zt'), op.zt, { min: 50 });
    } else if (op.type === 'roof') {
      h += numIn('Fenster nebeneinander', K('count'), op.count, '', { min: 1, max: 8 }) + lenIn('Breite je Fenster', K('width'), op.width, { min: 5 }) + lenIn('Länge die Schräge hoch', K('length'), op.length, { min: 10 }) + lenIn('Senkrechte Wand darunter bis', K('sillWall'), op.sillWall, { min: 0 }) + lenIn('Absatz bis zum Glas', K('sillReveal'), op.sillReveal, { min: 0 }) + lenIn('Balken zwischen Fenstern', K('beam'), op.beam, { min: 0 }) + lenIn('Balken bis Glas', K('beamDepth'), op.beamDepth, { min: 0 });
    } else {
      h += lenIn('Mitte x', K('x'), op.x) + lenIn('Mitte y', K('y'), op.y) + lenIn('Breite', K('width'), op.width, { min: 10 }) + lenIn('Länge', K('length'), op.length, { min: 10 }) + lenIn('Schachttiefe', K('depth'), op.depth, { min: 0 });
    }
    h += textIn('Bezeichnung', K('label'), op.label, 'optional', { full: true }) + '</div>';
    if (op.type === 'roof') h += `<div data-niche="${esc(op.id)}">${nicheInfo(op)}</div>`;
    h += '</div>';
  });
  return h;
}
function nicheInfo(op) {
  const g = geo(), ng = G.roofNiche(g, op);
  if (!ng) return `<p class="hint warn-text">Über Wand ${U.letter(op.wall)} gibt es noch keine Dachschräge. Füge sie im Raum-Tab hinzu.</p>`;
  let h = `<div class="computed">Glas ${fmtLen(ng.D)} hinter der Schrägfläche · von ${fmtLen(ng.W0[1])} bis ${fmtLen(ng.W1[1])} Höhe · Neigung ${r1(ng.pitch)}°</div>`;
  if (ng.clipped) h += `<p class="hint warn-text">Die senkrechte Wand ist niedriger als der Beginn der Schräge, die Nische beginnt daher an der Schräge.</p>`;
  if (ng.tooHigh) h += `<p class="hint warn-text">Das Fenster reicht über das Ende der Schräge hinaus.</p>`;
  if (ng.pastWall) h += `<p class="hint warn-text">Die Fenster reichen über das Ende der Wand hinaus.</p>`;
  const si = ng.si, flat = g.flat, tMin = Math.min(ng.W0[0], 0) - 30, tMax = Math.max(si.run, ng.T[0]) + 40, zTop = flat + 18;
  const vbW = tMax - tMin, vbH = zTop + 22, fs = vbW / 22, X = t => (t - tMin).toFixed(1), Y = z => (zTop - z).toFixed(1), path = pts => pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]) + ',' + Y(p[1])).join('');
  const txt = (t, z, s, anchor) => `<text x="${X(t)}" y="${Y(z)}" font-size="${fs.toFixed(1)}" text-anchor="${anchor || 'start'}">${esc(s)}</text>`;
  let s = `<svg class="section" viewBox="0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}" role="img" aria-label="Schnitt durch das Dachfenster">`;
  s += `<path class="sx-out" d="${path([[tMin + 4, 0], [tMax - 4, 0]])}"/><path class="sx-room" d="${path([[tMax - 4, 0], [0, 0], [0, si.knee], [si.run, flat], [tMax - 4, flat]])}"/><path class="sx-niche" d="${path(ng.sec)}"/>`;
  if (ng.parts.some(p => p.type === 'beam')) s += `<path class="sx-beam" d="${path([ng.B0, ng.B1])}"/>`;
  s += `<path class="sx-glass" d="${path([ng.W0, ng.W1])}"/>` + txt(tMax - 6, fs * 0.6 + 4, 'Raum →', 'end') + txt(tMin + 6, fs * 0.6 + 4, '← außen');
  return h + s + '</svg>';
}

/* ---------------------------------------------------------------- Möbel */
let addSearch = '';
const catDims = c => c.kind === 'lamp' ? `${c.lm} lm` : `${r1(c.w)} × ${r1(c.d)} × ${r1(c.h)}`;
function catList() {
  const q = addSearch.trim().toLowerCase(); let h = '';
  CAT.GROUPS.forEach(gr => {
    const items = gr.items.filter(i => !q || (i.name + ' ' + gr.group).toLowerCase().includes(q));
    if (!items.length) return;
    h += `<section class="sec"><h3>${esc(gr.group)}</h3><div class="cat">${items.map(i => `<button class="cat-item" data-act="add" data-key="${i.key}"><span>${esc(i.name)}</span><span>${catDims(i)}</span></button>`).join('')}</div></section>`;
  });
  return h || `<p class="hint">Nichts gefunden. „Block (beliebig)“ oder „Eigene Form“ passen auf alles.</p>`;
}
/* ---------------------------------------------------------------- PAX, pictures, plants, curtains */
const actionsRow = (it, extra) => `<div class="row">${extra || ''}<button class="btn small" data-act="rot90">90° drehen</button><button class="btn small" data-act="dup">Duplizieren</button><button class="btn small" data-act="lock">${it.locked ? 'Entsperren' : 'Sperren'}</button><button class="btn small danger" data-act="del">Löschen</button></div>`;
const findingsFor = it => { const P = proj(); return RP.checks.run(P, geo()).filter(f => f.id === it.id); };
const findingsHTML = it => findingsFor(it).map(f => `<p class="hint warn-text">⚠ ${esc(f.text)}</p>`).join('');
function paxInspector(it, K) {
  const c = it.pax, X = RP.pax, PK = f => `pax|${it.id}|${f}`, W = X.width(c);
  let h = `<div class="computed">Gesamt <b>${W} × ${X.depth(c)} × ${c.h} cm</b> (B × T × H)</div>`;
  h += `<div class="fields">${selIn('Höhe', PK('h'), c.h, [[236, '236 cm'], [201, '201 cm']])}${selIn('Tiefe', PK('d'), c.d, [[58, '58 cm'], [35, '35 cm']])}${selIn('Fronten', PK('front'), c.front, [['hinged', 'Drehtüren'], ['sliding', X.slidingOK(c) ? 'Schiebetüren' : 'Schiebetüren (nur 150/200 cm breit)'], ['open', 'Offen, ohne Türen']])}${c.front !== 'open' ? selIn('Türen', PK('style'), c.style, X.STYLES.map(k => [k, X.STYLE_NAMES[k]])) : ''}</div>`;
  if (c.front !== 'open') h += check('Türen geöffnet zeigen (Innenausstattung sehen)', PK('open'), c.open);
  h += `<div class="fld">Korpus${presetRow(K('color'), it.color, { weiss: CAT.WOOD.weiss, eiche_weiss: CAT.WOOD.eiche_weiss, schwarzbraun: CAT.WOOD.schwarzbraun, dunkelgrau: CAT.WOOD.dunkelgrau })}</div><div class="fld">Fronten${presetRow(K('color2'), it.color2, CAT.WOOD)}</div>`;
  h += `<div class="sec-h"><h3 style="font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3);margin:0">Korpusse und Innenausstattung</h3><button class="btn small" data-act="paxAdd">+ Korpus</button></div>`;
  c.sections.forEach((sec, si) => {
    h += `<div class="card"><div class="card-h"><span class="row">Korpus ${si + 1} ${selIn('', `paxsec|${it.id}|${si}`, sec.w, X.WIDTHS.map(w => [w, w + ' cm']))}</span>${c.sections.length > 1 ? `<button class="x" data-act="paxDel" data-i="${si}" aria-label="Korpus entfernen">×</button>` : ''}</div>`;
    h += sec.parts.slice().reverse().map(p => { const pi = sec.parts.indexOf(p); return `<div class="row" style="flex-wrap:nowrap"><span class="inp" style="flex:1"><select data-k="paxpart|${it.id}|${si}|${pi}|t">${Object.entries(X.PART).filter(([k]) => k !== 'trouser' || c.d === 58).map(([k, v]) => `<option value="${k}"${k === p.t ? ' selected' : ''}>${v.name}</option>`).join('')}</select></span><span class="inp" style="width:92px"><input type="text" inputmode="decimal" data-k="paxpart|${it.id}|${si}|${pi}|z" data-len="1" value="${p.z}"><i>cm</i></span><button class="x" data-act="paxPartDel" data-s="${si}" data-p="${pi}" aria-label="Entfernen">×</button></div>`; }).join('');
    h += `<div class="row"><span class="inp" style="flex:1"><select id="paxNew${si}">${Object.entries(X.PART).filter(([k]) => k !== 'trouser' || c.d === 58).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></span><button class="btn small" data-act="paxPartAdd" data-s="${si}">+ Teil</button><button class="btn small" data-act="paxPreset" data-s="${si}" data-v="std">Standard</button><button class="btn small" data-act="paxPreset" data-s="${si}" data-v="boeden">Böden</button><button class="btn small" data-act="paxPreset" data-s="${si}" data-v="haengen">2 Stangen</button></div></div>`;
  });
  if (c.d === 35) h += `<p class="hint">35 cm tief: Kleiderbügel passen nur mit einer Auszugstange, Hosenauszüge gar nicht.</p>`;
  h += `<p class="hint">Höhen der Teile zählen ab dem Sockel. Maße nach IKEA-Kaufhilfe; Ausführungen und Farben je nach Sortiment.</p>`;
  return h + findingsHTML(it) + actionsRow(it, '<button class="btn small" data-act="toWall">An die Wand</button>');
}
const FORMATS = [[21, 29.7, 'A4'], [30, 40, '30 × 40'], [40, 50, '40 × 50'], [50, 70, '50 × 70'], [61, 91, '61 × 91'], [70, 100, '70 × 100'], [100, 140, '100 × 140']];
function artInspector(it, K, O, m) {
  const mirror = m.build === 'mirror', upright = it.h >= it.w;
  let h = `<div class="fields three">${lenIn('Breite', K('w'), it.w, { min: 5 })}${lenIn('Höhe', K('h'), it.h, { min: 5 })}${lenIn('Unterkante', K('z'), it.z, { min: 0 })}</div>`;
  if (!mirror) {
    h += `<div class="krow">${FORMATS.map(([w, hh, n]) => `<button data-act="artFormat" data-w="${upright ? w : hh}" data-h="${upright ? hh : w}">${n}</button>`).join('')}<button data-act="artTurn">${upright ? 'Quer' : 'Hoch'}</button></div>`;
    h += `<div class="fields">${numIn('Rahmenbreite', O('fw'), it.opts.fw, 'cm', { min: 0.5, max: 12, step: 0.5 })}${numIn('Passepartout', O('mat'), it.opts.mat, 'cm', { min: 0, max: 20, step: 0.5 })}${selIn('Motiv', O('motif'), it.opts.motif, [['abstrakt', 'Abstrakt'], ['kreise', 'Kreise'], ['landschaft', 'Landschaft'], ['linien', 'Linienzeichnung'], ['foto', 'Eigenes Foto']])}</div>`;
    h += `<div class="row"><button class="btn small" data-act="artUpload">${it.img ? 'Anderes Foto…' : 'Eigenes Foto…'}</button>${it.img ? '<button class="btn small" data-act="artNoImg">Foto entfernen</button>' : ''}<span class="hint">Fotos bleiben in diesem Browser und in der Projektdatei, nicht im Teilen-Link.</span></div>`;
  }
  h += `<div class="fld">Rahmen${presetRow(K('color'), it.color, { schwarz: ['Schwarz', '#1f1f1f'], weiss: ['Weiß', '#f2f1ec'], eiche: CAT.WOOD.eiche, nuss: CAT.WOOD.nussbaum, gold: ['Messing', '#b49a5c'], alu: ['Aluminium', '#a9abad'] })}</div>`;
  if (!mirror && it.opts.mat > 0) h += `<div class="colorrow"><span class="hint">Passepartout</span><input type="color" data-k="${esc(K('color2'))}" value="${esc(it.color2)}"></div>`;
  return h + findingsHTML(it) + actionsRow(it, '<button class="btn small" data-act="toWall">An die Wand</button><button class="btn small" data-act="artCenter">Mitte auf 150 cm</button><button class="btn small" data-act="openWallViewItem">In der Wandansicht</button>');
}
function plantInspector(it, K) {
  const sp = it.opts.species, info = CAT.PLANTS[sp], lux = RP.decor.plantLight(proj(), geo(), it.x, it.y), ok = lux >= info.lux * 0.8;
  let h = `<div class="fields">${selIn('Pflanze', `plant|${it.id}|species`, sp, Object.entries(CAT.PLANTS).map(([k, p]) => [k, p.name]))}${lenIn('Höhe', K('h'), it.h, { min: 10 })}${lenIn('Durchmesser', K('w'), it.w, { min: 10 })}</div>`;
  h += `<p class="hint">Standort: <b>${RP.decor.lightWord(lux)}</b>, etwa ${Math.round(lux).toLocaleString('de-DE')} lx bei bedecktem Himmel mittags. ${esc(info.name)} mag es ${esc(info.need)}: <b class="${ok ? '' : 'warn-text'}">${ok ? 'passt' : 'eher zu dunkel'}</b>.</p>`;
  h += `<div class="fld">Topf${presetRow(K('color'), it.color, { terracotta: ['Terracotta', '#b5653f'], weiss: ['Weiß', '#ecebe6'], beton: ['Beton', '#a5a29c'], schwarz: ['Schwarz', '#2b2b2b'], salbei: CAT.WOOD.salbei, korb: ['Korb', '#c8a878'] })}</div>`;
  return h + findingsHTML(it) + actionsRow(it);
}
function curtainInspector(it, K, O) {
  let h = `<label class="fld">Zugezogen: ${Math.round(it.opts.closed)} %<input type="range" class="full" data-k="${esc(O('closed'))}" min="0" max="100" step="5" value="${it.opts.closed}"></label>`;
  h += check('Halbtransparent (Voile)', O('sheer'), it.opts.sheer);
  h += `<div class="fields three">${lenIn('Breite', K('w'), it.w, { min: 20 })}${lenIn('Länge', K('h'), it.h, { min: 20 })}${lenIn('Unterkante', K('z'), it.z, { min: 0 })}</div>`;
  h += `<div class="fld">Stoff${presetRow(K('color'), it.color, CAT.TEXTILE)}</div>`;
  return h + actionsRow(it, '<button class="btn small primary" data-act="curtainToWindow">An Fenster setzen</button>');
}
function readImage(file) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type)) { rej(new Error('kein Bild')); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res({ data: c.toDataURL('image/jpeg', 0.85), ar: img.width / img.height }); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('nicht lesbar')); };
    img.src = url;
  });
}
function checksHTML() {
  const P = proj(), list = RP.checks.run(P, geo()); if (!P.items.length) return '';
  const icon = { slope: 'Schräge', space: 'Platz', door: 'Tür', tip: 'Aufbau' };
  return `<section class="sec"><h3>Prüfung</h3>${list.length ? list.map(f => `<div class="lamprow" data-act="selitem" data-id="${esc(f.id)}" style="grid-template-columns:62px minmax(0,1fr)"><span class="pill warn">${icon[f.kind]}</span><span style="color:var(--ink);font:inherit;white-space:normal">${esc(f.text)}</span></div>`).join('') : '<p class="hint">Alles passt: nichts ragt in eine Schräge, vor Schränken, Schubladen, Betten und dem Schreibtisch ist genug Platz.</p>'}</section>`;
}

function addTab() {
  return `<span class="inp"><input type="search" id="addSearch" placeholder="Suchen: Bett, ALEX, Lampe…" value="${esc(addSearch)}" aria-label="Möbel suchen"></span>
    <p class="hint">Größen sind Startwerte: Nach dem Einfügen lassen sich Maße, Farben und Ausführung ändern. Das Quadrat am Möbel ändert die Größe, der runde Griff dreht.</p>
    ${checksHTML()}<div id="catList" style="display:grid;gap:18px">${catList()}</div>`;
}
function roomSpot() {
  const g = geo(); let p = RP.plan.viewCenter();
  if (!G.pip(p.x, p.y, g.pts)) p = { x: (g.bbox.x0 + g.bbox.x1) / 2, y: (g.bbox.y0 + g.bbox.y1) / 2 };
  return { x: Math.round(p.x), y: Math.round(p.y) };
}
function nearestWall(g, x, y) { let best = null; g.walls.forEach(w => { const d = G.distSeg(x, y, w.x1, w.y1, w.x2, w.y2); if (!best || d < best.d) best = { d, w }; }); return best.w; }
/* back against the nearest wall, facing into the room */
function snapToWall(it) {
  const g = geo(), w = nearestWall(g, it.x, it.y);
  const along = clamp((it.x - w.x1) * w.ux + (it.y - w.y1) * w.uy, Math.min(it.w / 2, w.len / 2), Math.max(w.len - it.w / 2, w.len / 2));
  const depth = it.model === 'lamp_strip' ? 3 : it.d / 2 + 0.5;
  it.x = r1(w.x1 + w.ux * along + w.nx * depth); it.y = r1(w.y1 + w.uy * along + w.ny * depth);
  it.rot = r1(U.norm360(U.deg(Math.atan2(-w.nx, w.ny))));
}
const TO_WALL = ['alex132', 'alex100', 'desk', 'bed140', 'bed90', 'bed160', 'dresser', 'dresser_wide', 'wardrobe', 'shelf', 'wall_shelf', 'kallax24', 'kallax44', 'sofa', 'sofa2', 'tv', 'radiator', 'nightstand', 'lamp_wall', 'pax', 'billy', 'malm3', 'malm6', 'hemnes8', 'lack_shelf', 'mosslanda', 'art', 'mirror', 'curtain'];
function addFromCatalog(key) {
  const c = CAT.MODELS[key]; if (!c) return; const P = proj(), p = roomSpot();
  const it = RP.project.normItem({ kind: c.kind, model: key, x: p.x, y: p.y, rot: 0 });
  if (TO_WALL.includes(key)) snapToWall(it);
  P.items.push(it); app().commit(); app().select({ t: 'item', id: it.id }, { keepTab: true }); RP.view3d.schedule();
  app().toast(`${it.name} eingefügt`);
}

/* ---------------------------------------------------------------- Licht */
const DIRS = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const compass = az => DIRS[Math.round(((az % 360) + 360) % 360 / 45) % 8];
const hm = m => m == null ? '—' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
function lightTab() {
  const P = proj(), L = P.light, day = RP.lightmodel.daylightFor(P), t = RP.sun.sunTimes(L.date, L.lat, L.lon), sel = ui().sel;
  const place = CAT.PLACES.find(p => p[0] === L.place) ? L.place : '';
  let h = `<section class="sec"><h3>Tageslicht</h3><div class="fields">
    ${selIn('Ort', 'light||place', place, CAT.PLACES.map(p => [p[0], p[0]]).concat([['', 'Eigener Ort…']]))}
    ${numIn('Norden zeigt im Grundriss nach', 'light||north', Math.round(L.north), '°', { min: 0, max: 359 })}`;
  if (!place) h += numIn('Breitengrad', 'light||lat', L.lat, '°', { step: 0.01, min: -80, max: 80 }) + numIn('Längengrad', 'light||lon', L.lon, '°', { step: 0.01, min: -180, max: 180 });
  h += `<label class="fld">Datum<span class="inp"><input type="date" data-k="light||date" value="${esc(L.date)}"></span></label>
    ${selIn('Wetter', 'light||weather', L.weather, [['clear', 'Klar, Sonne'], ['partly', 'Leicht bewölkt'], ['overcast', 'Bedeckt']])}
    ${numIn('Glas lässt durch', 'light||glass', Math.round(L.glass * 100), '%', { min: 20, max: 95 })}</div>
    <p class="hint">Den Nordpfeil oben rechts im Grundriss kannst du auch drehen. Uhrzeit und Wetter stellst du über der 3D-Ansicht ein.</p>
    <dl class="kv"><dt>Sonnenaufgang · -untergang</dt><dd>${hm(t.rise)} · ${hm(t.set)}</dd>
    <dt>Sonne jetzt</dt><dd>${day.el > 0 ? `${Math.round(day.el)}° hoch, aus ${compass(day.az)}` : day.el > -6 ? 'Dämmerung' : 'Nacht'}</dd>
    ${day.sunLux > 0 ? `<dt>Direkte Sonne</dt><dd>${Math.round(day.sunLux / 1000)} 000 lx · ${Math.round(day.sunK / 100) * 100} K</dd>` : ''}
    <dt>Himmel</dt><dd>${day.skyLux >= 1 ? Math.round(day.skyLux).toLocaleString('de-DE') + ' lx' : 'dunkel'}</dd></dl></section>`;
  const lamps = P.items.filter(i => i.kind === 'lamp');
  h += `<section class="sec"><div class="sec-h"><h3>Lampen</h3>${lamps.length ? `<span class="row"><button class="btn small" data-act="lampsAll" data-on="1">Alle an</button><button class="btn small" data-act="lampsAll" data-on="0">Alle aus</button></span>` : ''}</div>`;
  if (!lamps.length) h += `<p class="hint">Noch keine Lampe im Raum.</p>`;
  h += lamps.map(it => `<div class="lamprow${it.on ? '' : ' off'}${sel && sel.t === 'item' && sel.id === it.id ? ' is-sel' : ''}" data-act="selitem" data-id="${esc(it.id)}"><button class="switch" data-act="lampToggle" data-id="${esc(it.id)}" aria-pressed="${it.on}" aria-label="${esc(it.name)} ein/aus"></button><i style="background:${esc(RP.plan.lampCss(it))}"></i><span style="color:var(--ink);font:inherit">${esc(it.name)}</span><span>${it.lm} lm · ${it.mode === 'rgb' ? 'Farbe' : it.kelvin + ' K'}</span></div>`).join('');
  h += `<div class="row">${CAT.GROUPS.find(g => g.group === 'Lampen').items.map(m => `<button class="btn small" data-act="add" data-key="${m.key}">+ ${esc(m.name)}</button>`).join('')}</div></section>`;
  h += `<section class="sec"><h3>Lichtszenen</h3>${P.lightScenes.length ? P.lightScenes.map(sc => `<div class="pal"><span style="color:var(--ink);font:inherit">${esc(sc.name)}</span><span class="row"><button class="btn small" data-act="sceneApply" data-id="${esc(sc.id)}">Einschalten</button><button class="x" data-act="sceneDel" data-id="${esc(sc.id)}" aria-label="Löschen">×</button></span></div>`).join('') : '<p class="hint">Merke dir, welche Lampen wie hell und in welcher Farbe leuchten, zum Beispiel „Abends gemütlich“ und „Arbeiten“.</p>'}
    <div class="row"><span class="inp" style="flex:1"><input type="text" class="txt" id="sceneName" maxlength="40" placeholder="Name, z. B. Abends gemütlich" aria-label="Name der Lichtszene"></span><button class="btn small" data-act="sceneSave">Lampen speichern</button></div></section>`;
  h += `<section class="sec"><h3>Darstellung</h3><div class="seg" role="group"><button data-act="view" data-v="eye" aria-pressed="${ui().view === 'eye'}">Wie das Auge</button><button data-act="view" data-v="photo" aria-pressed="${ui().view === 'photo'}">Wie ein Foto</button></div>
    <p class="hint"><b>Wie das Auge</b> rechnet die Gewöhnung an die Lichtfarbe ein: Weiß bleibt unter warmem Licht fast weiß, so wie man es im Raum empfindet. <b>Wie ein Foto</b> zeigt den ungefilterten Farbstich.</p>
    <label class="fld">Belichtung ${ui().ev > 0 ? '+' : ''}${ui().ev} <input type="range" class="full" id="evRange" min="-3" max="3" step="0.25" value="${ui().ev}"></label></section>`;
  return h;
}

/* ---------------------------------------------------------------- inspector */
const C2LABEL = { bed: 'Bettwäsche', sofa: 'Füße', alex: 'Gestell', desk: 'Beine', officechair: 'Bezug' };
const TEXTILE_BUILD = ['sofa', 'rug'];
function presetRow(k, current, set) {
  return `<div class="swgrid small">${Object.values(set).map(([n, hex]) => `<button class="swatch${hex === current ? ' on' : ''}" style="background:${hex}" data-act="setColor" data-k="${esc(k)}" data-hex="${hex}" title="${esc(n)}" aria-label="${esc(n)}"></button>`).join('')}<input type="color" data-k="${esc(k)}" value="${esc(current)}" title="Eigene Farbe" style="width:100%;height:100%;min-height:22px;padding:0;border:1px solid var(--line);border-radius:6px;cursor:pointer"></div>`;
}
const wattEq = lm => lm < 300 ? '≈ 25-W-Glühbirne' : lm < 600 ? '≈ 40-W-Glühbirne' : lm < 950 ? '≈ 60-W-Glühbirne' : lm < 1300 ? '≈ 75-W-Glühbirne' : lm < 1800 ? '≈ 100-W-Glühbirne' : 'heller als eine 100-W-Glühbirne';
function itemInspector(it) {
  const K = f => `item|${it.id}|${f}`, O = f => `opt|${it.id}|${f}`, m = CAT.MODELS[it.model] || {};
  let h = `<div class="insp-h">${it.kind === 'lamp' ? `<button class="switch" data-act="lampToggle" data-id="${esc(it.id)}" aria-pressed="${it.on}" aria-label="ein/aus"></button>` : `<span class="kdot" style="background:${esc(it.color)}"></span>`}<input id="i-name" data-k="${esc(K('name'))}" value="${esc(it.name)}" aria-label="Name" maxlength="60"><button class="x" data-act="desel" aria-label="Schließen">×</button></div>`;
  if (m.note) h += `<p class="hint">${esc(m.note)}</p>`;
  if (it.kind === 'lamp') return h + lampInspector(it, K, O, m);
  if (it.model === 'pax') return h + paxInspector(it, K);
  if (m.build === 'art' || m.build === 'mirror') return h + artInspector(it, K, O, m);
  if (m.build === 'plant') return h + plantInspector(it, K);
  if (m.build === 'curtain') return h + curtainInspector(it, K, O);
  h += `<div class="fields three">${lenIn(it.shape === 'round' ? 'Durchmesser' : 'Breite', K('w'), it.w, { min: 2 })}${it.shape === 'round' ? '' : lenIn('Tiefe', K('d'), it.d, { min: 1 })}${lenIn('Höhe', K('h'), it.h, { min: 0 })}</div>`;
  h += `<div class="fields three">${lenIn('x', K('x'), it.x)}${lenIn('y', K('y'), it.y)}${numIn('Drehung', K('rot'), r1(it.rot), '°')}</div>`;
  if (m.build === 'box' || it.z > 0) h += `<div class="fields">${lenIn('Abstand zum Boden', K('z'), it.z, { min: 0 })}${m.build === 'box' ? selIn('Form', K('shape'), it.shape, [['rect', 'Rechteck'], ['round', 'Rund'], ['tri', 'Dreieck'], ['lshape', 'L-Form'], ['ushape', 'U-Form'], ['poly', 'Eigener Umriss']]) : ''}</div>`;
  h += `<div class="fld">${m.build === 'bed' ? 'Bettgestell' : m.build === 'sofa' ? 'Bezug' : 'Farbe'}${presetRow(K('color'), it.color, TEXTILE_BUILD.includes(m.build) ? CAT.TEXTILE : CAT.WOOD)}</div>`;
  if (C2LABEL[m.build]) h += `<div class="fld">${C2LABEL[m.build]}${presetRow(K('color2'), it.color2, m.build === 'bed' || m.build === 'officechair' ? CAT.TEXTILE : CAT.WOOD)}</div>`;
  const o = it.opts, f = [];
  if ('style' in o) f.push(selIn('Ausführung', O('style'), o.style, [['schlicht', 'Schlicht'], ['kopfteil', 'Mit Kopfteil'], ['polster', 'Polsterbett'], ['futon', 'Niedrig / Futon']]));
  if ('mh' in o) f.push(lenIn('Matratzenhöhe', O('mh'), o.mh, { min: 5, max: 40 }));
  if ('headH' in o && (o.style === 'kopfteil' || o.style === 'polster')) f.push(lenIn('Kopfteil hoch', O('headH'), o.headH, { min: 0, max: 150 }));
  if ('pillows' in o) f.push(numIn('Kissen', O('pillows'), o.pillows, '', { min: 0, max: 4 }));
  if ('drawers' in o) f.push(numIn(m.build === 'desk' ? 'Schubladen' : 'Schubladen übereinander', O('drawers'), o.drawers, '', { min: m.build === 'desk' ? 0 : 1, max: 8 }));
  if ('drawerSide' in o || m.build === 'desk') f.push(selIn('Schubladen', O('drawerSide'), o.drawerSide || 'rechts', [['rechts', 'Rechts'], ['links', 'Links']]));
  if ('cols' in o) f.push(numIn(m.build === 'cubes' ? 'Fächer nebeneinander' : 'Spalten', O('cols'), o.cols, '', { min: 1, max: 6 }));
  if ('rows' in o) f.push(numIn('Fächer übereinander', O('rows'), o.rows, '', { min: 1, max: 6 }));
  if ('doors' in o) f.push(numIn('Türen', O('doors'), o.doors, '', { min: 0, max: 4 }));
  if ('shelves' in o) f.push(numIn('Fächer', O('shelves'), o.shelves, '', { min: 1, max: 12 }));
  if ('seats' in o) f.push(numIn('Sitze', O('seats'), o.seats, '', { min: 1, max: 4 }));
  if (f.length) h += `<div class="fields">${f.join('')}</div>`;
  if (m.build === 'bed') {
    const mz = RP.furniture3d.mattressOf(it);
    h += `<div class="computed">Matratze passt: <b>${r1(mz.w)} × ${r1(mz.d)} cm</b></div><div class="row">${[[90, 200], [140, 200], [160, 200], [180, 200]].map(([w, d]) => `<button class="btn small" data-act="mattress" data-w="${w}" data-d="${d}">${w} × ${d}</button>`).join('')}</div>`;
  }
  if (it.shape === 'poly') h += `<p class="hint">Eckpunkte im Grundriss ziehen; einen blassen Punkt ziehen fügt eine Ecke hinzu; Alt-Klick entfernt eine.</p>`;
  h += `<div class="row"><button class="btn small" data-act="toWall">An die Wand</button><button class="btn small" data-act="rot90">90° drehen</button><button class="btn small" data-act="dup">Duplizieren</button><button class="btn small" data-act="lock">${it.locked ? 'Entsperren' : 'Sperren'}</button><button class="btn small danger" data-act="del">Löschen</button></div>`;
  return h;
}
function lampInspector(it, K, O, m) {
  let h = `<div class="fields"><label class="fld full">Helligkeit: ${it.lm} lm <span class="hint">${wattEq(it.lm)}</span><input type="range" class="full" data-k="${esc(K('lm'))}" min="50" max="4000" step="50" value="${it.lm}"></label></div>`;
  h += `<div class="seg" role="group" aria-label="Lichtfarbe"><button data-act="lampMode" data-v="weiss" aria-pressed="${it.mode === 'weiss'}">Weißes Licht</button><button data-act="lampMode" data-v="rgb" aria-pressed="${it.mode === 'rgb'}">Farbiges Licht (LED)</button></div>`;
  if (it.mode === 'weiss') {
    h += `<label class="fld">Lichtfarbe: ${it.kelvin} K<input type="range" class="full" data-k="${esc(K('kelvin'))}" min="1800" max="6500" step="100" value="${it.kelvin}"></label>`;
    h += `<div class="krow">${CAT.KELVIN.map(([k, n]) => { const c = RP.color.kelvinToLinear(k), mx = Math.max(...c); return `<button data-act="setKelvin" data-v="${k}" aria-pressed="${it.kelvin === k}"><i style="background:${RP.color.linearToHex(c.map(v => v / mx))}"></i>${k} K · ${esc(n)}</button>`; }).join('')}</div>`;
  } else h += `<div class="colorrow"><span class="hint">LED-Farbe</span><input type="color" data-k="${esc(K('rgb'))}" value="${esc(it.rgb)}"><span class="hint">Dunklere Farben leuchten schwächer.</span></div>`;
  const f = [lenIn('x', K('x'), it.x), lenIn('y', K('y'), it.y)];
  if (it.model === 'lamp_pendant' || it.model === 'lamp_bulb') f.push(lenIn('Abhängung (Kabel)', O('drop'), it.opts.drop, { min: 0, max: 300 }));
  else if (!it.ceil) f.push(lenIn(it.model === 'lamp_table' ? 'Steht auf (0 = automatisch)' : it.model === 'lamp_floor' ? 'Abstand zum Boden' : 'Höhe', K('z'), it.z, { min: 0 }));
  if (it.model === 'lamp_spot') f.push(numIn('Neigung', K('tilt'), it.tilt, '°', { min: -90, max: 90, step: 5 }), numIn('Richtung', K('rot'), r1(it.rot), '°'));
  if (it.model === 'lamp_strip') f.push(lenIn('Länge', K('w'), it.w, { min: 10 }), selIn('Leuchtet', O('aim'), it.opts.aim, [['wand', 'zur Wand (indirekt)'], ['unten', 'nach unten'], ['oben', 'nach oben'], ['raum', 'in den Raum']]), numIn('Drehung', K('rot'), r1(it.rot), '°'));
  if (it.model === 'lamp_pendant') f.push(selIn('Schirm', O('shade'), it.opts.shade, [['stoff', 'Stoff'], ['metall', 'Metall (nur nach unten)'], ['glas', 'Glaskugel']]));
  if (['lamp_ceiling', 'lamp_pendant', 'lamp_floor', 'lamp_table'].includes(it.model)) f.push(lenIn('Durchmesser', K('w'), it.w, { min: 5 }));
  if (it.model === 'lamp_floor' || it.model === 'lamp_table') f.push(lenIn('Höhe', K('h'), it.h, { min: 10 }));
  if (it.model === 'lamp_wall') f.push(numIn('Drehung', K('rot'), r1(it.rot), '°'));
  h += `<div class="fields">${f.join('')}</div>`;
  if (['lamp_floor', 'lamp_table', 'lamp_wall'].includes(it.model) || (it.model === 'lamp_pendant' && it.opts.shade === 'stoff')) h += `<div class="fld">Schirm${presetRow(K('color2'), it.color2, CAT.TEXTILE)}</div>`;
  if (it.model !== 'lamp_strip') h += `<div class="fld">Gestell${presetRow(K('color'), it.color, CAT.WOOD)}</div>`;
  h += `<div class="row">${it.model === 'lamp_wall' || it.model === 'lamp_strip' ? '<button class="btn small" data-act="toWall">An die Wand</button>' : ''}<button class="btn small" data-act="dup">Duplizieren</button><button class="btn small danger" data-act="del">Löschen</button></div>`;
  return h;
}
function surfaceInspector(id) {
  const p = app().surfacePaint(id); if (!p) return '';
  const [k] = id.split(':'), lrv = RP.color.lrv(p.hex);
  let h = `<div class="insp-h"><span class="kdot" style="background:${esc(p.hex)}"></span><span class="ttl">${esc(app().surfaceLabel(id))}</span><button class="x" data-act="desel" aria-label="Schließen">×</button></div>`;
  h += `<div class="active"><div class="big" style="background:${esc(p.hex)}"></div><div><div class="nm">${esc(p.name || p.hex)}</div><div class="meta">${esc([p.code, p.src].filter(Boolean).join(' · '))}</div><div class="meta">${esc(p.hex)} · Hellbezugswert ${Math.round(lrv)}${lrv < 25 ? ' (dunkel, schluckt viel Licht)' : lrv > 80 ? ' (sehr hell)' : ''}</div></div></div>`;
  if (k === 'floor') h += `<p class="hint">Bodenbelag und Farbton stellst du im Raum-Tab ein.</p>`;
  else if (k !== 'door') h += `<div class="fields">${selIn('Glanzgrad', `paint|${id}|finish`, p.finish, Object.entries(CAT.FINISH).map(([v, f]) => [v, f.name]))}</div>`;
  if (k !== 'floor') h += `<div class="row"><button class="btn small primary" data-act="applyActive" data-id="${esc(id)}"><span class="kdot" style="background:${esc(ui().active.hex)};display:inline-block;vertical-align:-2px;margin-right:5px"></span>${esc(ui().active.name)} anwenden</button>${k === 'wall' ? '<button class="btn small" data-act="sameAllWalls">Auf alle Wände</button>' : ''}${k === 'reveal' && proj().room.openings.find(o => 'reveal:' + o.id === id && o.revealPaint) ? '<button class="btn small" data-act="revealReset">Wie die Wand</button>' : ''}${ui().tab !== 'colors' ? '<button class="btn small" data-act="tab" data-tab="colors">Farbe wählen…</button>' : ''}</div>`;
  if (k !== 'floor') h += `<div class="row"><button class="btn small" data-act="swatchCard" data-hex="${esc(p.hex)}" data-name="${esc(p.name || p.hex)}">Unter verschiedenem Licht…</button></div>`;
  return h + designEditor(id);
}
/* ---------------------------------------------------------------- colour layers of a surface */
const SIDE = { split_h: [['below', 'Unterhalb'], ['above', 'Oberhalb']], split_v: [['left', 'Links davon'], ['right', 'Rechts davon']], diagonal: [['below', 'Unterhalb / rechts'], ['above', 'Oberhalb / links']] };
function layerFields(id, l, kind) {
  const K = f => `layer|${id}|${l.id}|${f}`, up = kind === 'slope' ? 'die Schräge hinauf' : kind === 'ceiling' ? 'y' : 'Höhe', along = kind === 'ceiling' ? 'x' : 'von links';
  const f = [];
  switch (l.type) {
    case 'split_h': f.push(lenIn(kind === 'slope' ? 'Abstand die Schräge hinauf' : 'Höhe der Teilung', K('z'), l.z), selIn('Farbe', K('side'), l.side, SIDE.split_h)); break;
    case 'split_v': f.push(lenIn('Abstand ' + along, K('a'), l.a), selIn('Farbe', K('side'), l.side, SIDE.split_v)); break;
    case 'diagonal': f.push(lenIn('Punkt ' + along, K('a'), l.a), lenIn('Punkt ' + up, K('z'), l.z), numIn('Winkel', K('angle'), l.angle, '°', { min: -180, max: 180 }), selIn('Farbe', K('side'), l.side, SIDE.diagonal)); break;
    case 'rect': f.push(lenIn('Links ' + along, K('a'), l.a), lenIn(kind === 'wall' ? 'Unterkante' : 'Unten ' + up, K('z'), l.z), lenIn('Breite', K('w'), l.w, { min: 0 }), lenIn('Höhe', K('h'), l.h, { min: 0 }), lenIn('Ecken rund', K('r'), l.r, { min: 0 })); break;
    case 'arch': f.push(lenIn('Links ' + along, K('a'), l.a), lenIn(kind === 'wall' ? 'Unterkante' : 'Unten ' + up, K('z'), l.z), lenIn('Breite', K('w'), l.w, { min: 0 }), lenIn('Höhe bis Scheitel', K('h'), l.h, { min: 0 })); break;
    case 'circle': f.push(lenIn('Mitte ' + along, K('a'), l.a), lenIn('Mitte ' + up, K('z'), l.z), lenIn('Radius', K('r'), l.r, { min: 0 })); break;
    case 'stripes': f.push(selIn('Richtung', K('angle'), String(l.angle), [['90', 'Senkrecht'], ['0', 'Waagerecht'], ['45', 'Schräg /'], ['135', 'Schräg \\']]), lenIn('Streifenbreite', K('w'), l.w, { min: 0 }), lenIn('Abstand', K('gap'), l.gap, { min: 0 }), lenIn('Verschieben', K('offset'), l.offset)); break;
    case 'frame': f.push(lenIn('Rahmenbreite', K('b'), l.b, { min: 0 })); break;
    case 'ombre': f.push(lenIn('Volle Farbe bis', K('z0'), l.z0), lenIn('Ausgeblendet ab', K('z1'), l.z1)); break;
    case 'topband': f.push(lenIn('Breite des Bands', K('h'), l.h, { min: 0 })); break;
    case 'edgeband': f.push(lenIn('Breite des Bands', K('w'), l.w, { min: 0 })); break;
  }
  let h = `<div class="fields">${f.join('')}</div>`;
  if (l.type === 'circle') h += check('Halbkreis (nur die obere Hälfte)', K('half'), l.half);
  h += `<div class="colorrow"><span class="kdot" style="background:${esc(l.paint.hex)};width:22px;height:22px"></span><span class="hint" style="flex:1">${esc(l.paint.name || l.paint.hex)}${l.paint.code ? ' · ' + esc(l.paint.code) : ''}</span><input type="color" data-k="${esc(K('hex'))}" value="${esc(l.paint.hex)}" title="Eigene Farbe"></div>`;
  h += `<div class="row"><button class="btn small" data-act="layerUseActive"><span class="kdot" style="background:${esc(ui().active.hex)};display:inline-block;vertical-align:-2px;margin-right:5px"></span>${esc(ui().active.name)} übernehmen</button>${l.type === 'split_h' && kind === 'wall' ? '<button class="btn small" data-act="splitAllWalls">Gleiche Teilung auf allen Wänden</button>' : ''}<button class="btn small" data-act="swatchCard" data-hex="${esc(l.paint.hex)}" data-name="${esc(l.paint.name || l.paint.hex)}">Unter Licht…</button></div>`;
  return h;
}
function designEditor(id) {
  const P = proj(), lo = RP.design.layersOf(P, id); if (!lo) return '';
  const g = geo(), fr = RP.design.frame(P, g, id); if (!fr) return '';
  const sel = ui().layer, kind = fr.kind, T = RP.design.TYPES;
  let h = `<div class="sec-h" style="margin-top:4px"><h3 style="font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--ink-3);margin:0">Gestaltung</h3>${ui().mode !== 'wall' ? '<button class="btn small" data-act="openWallView">Wand gestalten</button>' : ''}</div>`;
  if (!lo.layers.length) h += `<p class="hint">Einfarbig. Füge Teilungen, Farbfelder oder eine Vorlage hinzu.</p>`;
  else h += `<div class="layers">${lo.layers.slice().reverse().map(l => `<div class="layrow${l.id === sel ? ' is-sel' : ''}" data-act="layerSel" data-id="${esc(l.id)}"><i style="background:${esc(l.paint.hex)}"></i><span>${esc(T[l.type].name)} <span style="color:var(--ink-3)">· ${esc(l.paint.name || l.paint.hex)}</span></span><span><button class="x" data-act="layerMove" data-id="${esc(l.id)}" data-d="1" title="Nach vorn" aria-label="Nach vorn">↑</button><button class="x" data-act="layerMove" data-id="${esc(l.id)}" data-d="-1" title="Nach hinten" aria-label="Nach hinten">↓</button><button class="x" data-act="layerDel" data-id="${esc(l.id)}" title="Entfernen" aria-label="Entfernen">×</button></span></div>`).join('')}</div>`;
  const presets = RP.design.presets(fr), types = Object.entries(T).filter(([key]) => kind === 'ceiling' ? ['rect', 'circle', 'split_v', 'split_h', 'stripes', 'edgeband'].includes(key) : key !== 'edgeband' && !(kind === 'slope' && key === 'frame' && !fr.openings.length) && !(key === 'frame' && !fr.openings.length));
  h += `<div class="row"><span class="inp" style="flex:1"><select id="addLayerSel" aria-label="Gestaltung hinzufügen"><optgroup label="Vorlagen">${presets.map(pr => `<option value="preset:${pr.key}">${esc(pr.name)}</option>`).join('')}</optgroup><optgroup label="Einzelne Form">${types.map(([key, t]) => `<option value="type:${key}">${esc(t.name)}</option>`).join('')}</optgroup>${P.templates.length ? `<optgroup label="Meine Vorlagen">${P.templates.map(t => `<option value="tpl:${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>` : ''}</select></span><button class="btn small primary" data-act="addLayer">+ Hinzufügen</button></div>`;
  const l = lo.layers.find(x => x.id === sel);
  if (l) h += `<div class="card is-sel">${layerFields(id, l, kind)}</div>`;
  if (lo.layers.length) h += `<div class="row">${kind === 'wall' ? '<button class="btn small" data-act="designAllWalls">Auf alle Wände übertragen</button>' : ''}<button class="btn small" data-act="saveTemplate">Als Vorlage speichern</button><button class="btn small danger" data-act="designClear">Gestaltung entfernen</button></div>`;
  return h;
}
function renderInspector() {
  const sel = ui().sel, it = app().selectedItem(), surf = app().surfaceOf(sel);
  inspector.innerHTML = it ? itemInspector(it) : surf ? surfaceInspector(surf) : '';
}

/* ---------------------------------------------------------------- binding */
function target(k) {
  const [type, id, key] = k.split('|'), P = proj(); let obj = null;
  if (type === 'layer') { const parts = k.split('|'), lo = RP.design.layersOf(P, parts[1]); return { type, id: parts[1], lid: parts[2], key: parts[3], obj: lo && lo.layers.find(l => l.id === parts[2]) }; }
  if (type === 'calc') return { type, key, obj: P.paintCalc };
  if (type === 'pax' || type === 'paxsec' || type === 'paxpart' || type === 'plant') { const parts = k.split('|'); return { type, id: parts[1], key: parts.slice(2).join('|'), obj: P.items.find(i => i.id === parts[1]) }; }
  if (type === 'item') obj = P.items.find(i => i.id === id);
  else if (type === 'opt') { const it = P.items.find(i => i.id === id); obj = it && it.opts; }
  else if (type === 'wlen') obj = P.room;
  else if (type === 'corner') obj = P.room.points[+id];
  else if (type === 'open') obj = P.room.openings.find(o => o.id === id);
  else if (type === 'slope') obj = P.room.slopes.find(o => o.id === id);
  else if (type === 'room') obj = P.room;
  else if (type === 'floor') obj = P.room.floor;
  else if (type === 'light') obj = P.light;
  else if (type === 'paint') obj = app().surfacePaint(id);
  return { type, id, key, obj };
}
const STRUCT = new Set(['type', 'shape', 'style', 'wall', 'depth', 'mode', 'shade', 'place', 'drawers', 'cols', 'rows', 'doors', 'shelves', 'seats', 'pillows', 'drawerSide', 'aim', 'style']);
function readValue(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.dataset.len) { const v = parseLen(el.value); if (v == null) return null; let x = Math.round(v * 10) / 10; if (el.dataset.min != null) x = Math.max(+el.dataset.min, x); if (el.dataset.max != null) x = Math.min(+el.dataset.max, x); return x; }
  if (el.type === 'number' || el.type === 'range') { const v = parseFloat(el.value); if (!isFinite(v)) return null; let x = v; if (el.min !== '') x = Math.max(+el.min, x); if (el.max !== '') x = Math.min(+el.max, x); return x; }
  return el.value;
}
function apply(el, isCommit) {
  const t = target(el.dataset.k); if (!t.obj) return;
  let v = readValue(el); if (v === null) return;
  const P = proj(), key = t.key; let kind = 'build';
  if (t.type === 'wlen') setWallLength(+t.id, Math.max(5, v));
  else if (t.type === 'corner') t.obj[+key] = v;
  else if (t.type === 'paint') {
    const surf = t.id, p = Object.assign({}, app().surfacePaint(surf), { [key]: v }); app().paintSurface(surf, p);
  } else if (t.type === 'slope' && key === 'pitch') {
    const kn = Math.min(t.obj.knee, P.room.height); t.obj.run = r1(Math.max(1, (P.room.height - kn) / Math.tan(U.rad(clamp(v, 1, 89)))));
  } else if (t.type === 'light') {
    kind = 'light';
    if (key === 'place') { const pl = CAT.PLACES.find(p => p[0] === v); t.obj.place = v; if (pl) { t.obj.lat = pl[1]; t.obj.lon = pl[2]; } }
    else if (key === 'glass') t.obj.glass = clamp(v / 100, 0.2, 0.95);
    else if (key === 'north') t.obj.north = U.norm360(v);
    else if (key === 'date') { if (/^\d{4}-\d{2}-\d{2}$/.test(v)) t.obj.date = v; else return; }
    else t.obj[key] = v;
  } else if (t.type === 'floor') { if (key === 'hex') t.obj.hex = RP.color.normHex(v); else { t.obj.type = v; t.obj.hex = null; } }
  else if (t.type === 'item') {
    const it = t.obj;
    if (key === 'rot') v = U.norm360(v);
    if (key === 'shape') {
      if (v === 'poly' && !it.points) { const w = it.w / 2, d = it.d / 2; it.points = [[-w, -d], [w, -d], [w, d], [-w, d]]; }
      if (v === 'lshape' || v === 'ushape') { it.backDepth = it.backDepth || Math.round(it.d / 2.5); it.armWidth = it.armWidth || Math.round(it.w / 3.5); }
    }
    if ((key === 'w' || key === 'd') && it.shape === 'poly') { const k = v / (it[key] || 1), ax = key === 'w' ? 0 : 1; it.points.forEach(p => { p[ax] = r1(p[ax] * k); }); }
    if (key === 'w' && (it.shape === 'round' || (it.kind === 'lamp' && it.model !== 'lamp_strip' && it.model !== 'lamp_wall'))) it.d = v;
    if ((key === 'color' || key === 'color2' || key === 'rgb')) { v = RP.color.normHex(v); if (!v) return; }
    if (key === 'kelvin' || key === 'lm') { v = Math.round(v); kind = 'lamp'; }
    it[key] = v;
  } else if (t.type === 'opt') { const it = P.items.find(i => i.id === t.id); const n = RP.project.normOpts(CAT.MODELS[it.model], Object.assign({}, t.obj, { [key]: v })); Object.assign(t.obj, n); }
  else if (t.type === 'layer') {
    const l = t.obj;
    if (key === 'hex') { const hx = RP.color.normHex(v); if (!hx) return; l.paint = RP.project.normPaint({ hex: hx, name: 'Eigene Farbe ' + hx, finish: l.paint.finish }); }
    else l[key] = key === 'angle' ? +v : v;
    Object.assign(l, RP.design.normLayer(l));
    if (isCommit) app().commit();
    RP.view3d.schedule(); if (ui().mode === 'wall') RP.wallview.render();
    if (isCommit && (key === 'hex' || key === 'side' || key === 'angle' || key === 'half')) render(); else syncInspector();
    return;
  }
  else if (t.type === 'pax' || t.type === 'paxsec' || t.type === 'paxpart') {
    const it = t.obj, c = JSON.parse(JSON.stringify(it.pax));
    if (t.type === 'pax') c[key] = key === 'open' ? !!v : key === 'h' || key === 'd' ? +v : v;
    else if (t.type === 'paxsec') c.sections[+key].w = +v;
    else { const [si, pi, f] = key.split('|'); const part = c.sections[+si].parts[+pi]; if (part) part[f] = f === 'z' ? +v : v; }
    if (t.type === 'pax' && key === 'front' && v === 'sliding' && !RP.pax.slidingOK(RP.pax.norm(c))) app().toast('Schiebetüren gibt es nur für 150 oder 200 cm breite und 58 cm tiefe Schränke.');
    setPax(it, c);
    if (isCommit) app().commit(); RP.view3d.schedule(); RP.plan.render(); if (isCommit) render(); return;
  }
  else if (t.type === 'plant') {
    const it = t.obj, info = CAT.PLANTS[v]; if (!info) return;
    it.model = 'plant_' + v; it.opts.species = v; it.w = it.d = info.w; it.h = info.h; it.z = info.z || 0;
    const old = Object.values(CAT.PLANTS).some(p => p.name === it.name); if (old) it.name = info.name;
    if (isCommit) app().commit(); RP.view3d.schedule(); RP.plan.render(); if (isCommit) render(); return;
  }
  else if (t.type === 'calc') { t.obj[key] = key === 'coats' ? Math.round(clamp(v, 1, 4)) : clamp(v, 40, 400); if (isCommit) { app().commit(); render(); } return; }
  else if (t.type === 'room' && key === 'frameHex') { const hx = RP.color.normHex(v); if (hx) t.obj.frameHex = hx; }
  else if (t.type === 'open' && key === 'leafHex') { const hx = RP.color.normHex(v); if (hx) t.obj.leafHex = hx; }
  else {
    if (key === 'wall') v = +v;
    t.obj[key] = v;
    if (t.type === 'open' && key === 'type') { const n = RP.project.normRoom(Object.assign({}, P.room, { openings: [Object.assign({}, t.obj, { depth: undefined, splay: undefined })] })).openings[0]; Object.assign(t.obj, n); }
  }
  if (isCommit) app().commit();
  if (kind === 'light') { RP.view3d.relight(); RP.lightbar.render(); RP.plan.render(); if (isCommit) render(); return; }
  RP.view3d.schedule(); RP.plan.render();
  if (isCommit && (STRUCT.has(key) || t.type === 'paint' || t.type === 'floor' || key === 'color' || key === 'color2' || key === 'rgb')) render(); else syncAll(t.type);
  if (isCommit && ui().tab === 'light') render();
}
function setWallLength(i, len) {
  const room = proj().room, g = geo(), w = g.walls[i], n = room.points.length, dl = len - w.len;
  const move = idx => { room.points[idx] = [r1(room.points[idx][0] + w.ux * dl), r1(room.points[idx][1] + w.uy * dl)]; };
  move((i + 1) % n); if (n > 3) move((i + 2) % n);
}
function sync(rootEl) {
  rootEl.querySelectorAll('input[data-k],select[data-k]').forEach(el => {
    if (el === document.activeElement || el.type === 'color') return;
    const t = target(el.dataset.k); if (!t.obj) return;
    let v;
    if (t.type === 'wlen') v = geo().walls[+t.id] ? geo().walls[+t.id].len : null;
    else if (t.type === 'corner') v = t.obj[+t.key];
    else if (t.type === 'slope' && t.key === 'pitch') { const flat = proj().room.height, kn = Math.min(t.obj.knee, flat); v = r1(U.deg(Math.atan((flat - kn) / Math.max(1, t.obj.run)))); }
    else if (t.type === 'light' && t.key === 'glass') v = Math.round(t.obj.glass * 100);
    else v = t.obj[t.key];
    if (v == null) return;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = el.dataset.len ? lenValue(v) : typeof v === 'number' ? r1(v) : v;
  });
}
function syncAll(type) {
  syncInspector();
  if (['open', 'slope', 'room', 'wlen', 'corner'].includes(type)) { sync(tabbody); tabbody.querySelectorAll('[data-niche]').forEach(el => { const op = proj().room.openings.find(o => o.id === el.dataset.niche); if (op) el.innerHTML = nicheInfo(op); }); }
}
function syncInspector() { sync(inspector); }
const syncRoom = () => { if (ui().tab === 'room' || ui().tab === 'openings') sync(tabbody); };

/* ---------------------------------------------------------------- render */
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === ui().tab)));
  const keepScroll = tabbody.dataset.tab === ui().tab ? tabbody.scrollTop : 0;
  renderInspector();
  const t = ui().tab;
  tabbody.innerHTML = t === 'room' ? roomTab() : t === 'openings' ? openingsTab() : t === 'add' ? addTab() : t === 'light' ? lightTab() : RP.colors.tabHTML();
  tabbody.dataset.tab = t; tabbody.scrollTop = keepScroll;
}

/* ---------------------------------------------------------------- keys on the selected item */
function key(e) {
  if (e.key === 'Escape') { app().select(null, { keepTab: true }); return; }
  const it = app().selectedItem();
  if (!it) { if ((e.key === 'Delete' || e.key === 'Backspace') && ui().sel) { e.preventDefault(); deleteSelected(); } return; }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(it); return; }
  if (e.key.toLowerCase() === 'l' && !mod) { it.locked = !it.locked; app().commit(); render(); RP.plan.render(); return; }
  if (it.locked) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
  if (e.key.toLowerCase() === 'r' && !mod) { it.rot = U.norm360(it.rot + (e.shiftKey ? -15 : 15)); app().commit(); app().live(); return; }
  const step = e.shiftKey ? 10 : 1; let moved = true;
  if (e.key === 'ArrowLeft') it.x -= step; else if (e.key === 'ArrowRight') it.x += step; else if (e.key === 'ArrowUp') it.y -= step; else if (e.key === 'ArrowDown') it.y += step; else moved = false;
  if (moved) { e.preventDefault(); it.x = r1(it.x); it.y = r1(it.y); app().commit(); app().live(); }
}
function deleteSelected() {
  const s = ui().sel, P = proj(); if (!s) return;
  if (s.t === 'item') P.items = P.items.filter(i => i.id !== s.id);
  else if (s.t === 'open') P.room.openings = P.room.openings.filter(o => o.id !== s.id);
  else if (s.t === 'slope') P.room.slopes = P.room.slopes.filter(o => o.id !== s.id);
  else if (s.t === 'corner') { if (!RP.plan.removeCorner(s.id)) return; }
  else return;
  ui().sel = null; app().commit(); app().renderAll();
}
function duplicate(it) {
  const c = RP.project.normItem(Object.assign(JSON.parse(JSON.stringify(it)), { id: U.uid(), x: it.x + 30, y: it.y + 30, locked: false }));
  proj().items.push(c); app().commit(); app().select({ t: 'item', id: c.id }, { keepTab: true }); RP.view3d.schedule();
}

function init() {
  tabbody = $('#tabbody'); inspector = $('#inspector');
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { ui().tab = b.dataset.tab; render(); RP.plan.render(); }));
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'addSearch') { addSearch = el.value; $('#catList').innerHTML = catList(); return; }
    if (el.id === 'evRange') { ui().ev = +el.value; app().saveUI(); RP.view3d.request(); RP.lightbar.render(); return; }
    if (RP.colors.onInput(e)) return;
    if (!el.dataset || !el.dataset.k || el.type === 'checkbox' || el.tagName === 'SELECT' || el.type === 'color' || el.type === 'date') return;
    if (el.type === 'range') { apply(el, false); const lab = el.closest('label'); if (lab && lab.firstChild && lab.firstChild.nodeType === 3) { const v = +el.value; lab.firstChild.textContent = /kelvin/.test(el.dataset.k) ? `Lichtfarbe: ${v} K` : `Helligkeit: ${v} lm `; } return; }
    apply(el, false);
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!el) return;
    if (el.dataset && el.dataset.k) apply(el, true);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.k) e.target.blur(); });
  const imgIn = $('#imgInput');
  if (imgIn) imgIn.addEventListener('change', e => {
    const f = e.target.files[0], it = app().selectedItem(); e.target.value = ''; if (!f || !it) return;
    readImage(f).then(({ data, ar }) => { it.img = data; it.opts.motif = 'foto'; it.h = Math.round(it.w / ar * 10) / 10; app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); app().toast('Foto eingesetzt'); }, () => app().toast('Das Bild konnte nicht gelesen werden.'));
  });

  const on = app().onAction, P = () => proj(), sel = () => app().selectedItem();
  on('desel', () => app().select(null, { keepTab: true }));
  on('del', () => deleteSelected());
  on('dup', () => { const it = sel(); if (it) duplicate(it); });
  on('lock', () => { const it = sel(); if (it) { it.locked = !it.locked; app().commit(); render(); RP.plan.render(); } });
  on('rot90', () => { const it = sel(); if (it) { it.rot = U.norm360(it.rot + 90); app().commit(); app().live(); } });
  on('toWall', () => { const it = sel(); if (it) { snapToWall(it); app().commit(); app().live(); } });
  on('add', b => addFromCatalog(b.dataset.key));
  on('tab', b => { ui().tab = b.dataset.tab; render(); RP.plan.render(); });
  on('selwall', b => app().select({ t: 'wall', id: +b.dataset.i }, { keepTab: true }));
  on('selslope', b => app().select({ t: 'slope', id: b.dataset.id }, { keepTab: true }));
  on('selsurf', b => app().select({ t: 'surface', id: b.dataset.id }, { keepTab: true }));
  on('selitem', (b, e) => { if (e.target.closest('.switch')) return; app().select({ t: 'item', id: b.dataset.id }, { keepTab: true }); });
  on('setColor', b => { const t = target(b.dataset.k); if (!t.obj) return; t.obj[t.key] = b.dataset.hex; app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); });
  on('paxAdd', () => { const it = sel(); if (!it || !it.pax) return; const c = JSON.parse(JSON.stringify(it.pax)); if (c.sections.length >= 8) return; c.sections.push({ w: 50, parts: RP.pax.defaultParts(50, c.h) }); setPax(it, c); app().commit(); app().live(); render(); });
  on('paxDel', b => { const it = sel(); if (!it || !it.pax) return; const c = JSON.parse(JSON.stringify(it.pax)); c.sections.splice(+b.dataset.i, 1); setPax(it, c); app().commit(); app().live(); render(); });
  on('paxPartDel', b => { const it = sel(); if (!it) return; const c = JSON.parse(JSON.stringify(it.pax)); c.sections[+b.dataset.s].parts.splice(+b.dataset.p, 1); setPax(it, c); app().commit(); app().live(); render(); });
  on('paxPartAdd', b => { const it = sel(); if (!it) return; const si = +b.dataset.s, t = ($('#paxNew' + si) || {}).value || 'shelf', c = JSON.parse(JSON.stringify(it.pax)), parts = c.sections[si].parts; const top = parts.length ? parts[parts.length - 1].z + RP.pax.PART[parts[parts.length - 1].t].h + 25 : 20; parts.push({ t, z: Math.min(top, c.h - 30) }); c.open = true; setPax(it, c); app().commit(); app().live(); render(); });
  on('paxPreset', b => { const it = sel(); if (!it) return; const si = +b.dataset.s, c = JSON.parse(JSON.stringify(it.pax)), sec = c.sections[si], H = c.h;
    sec.parts = b.dataset.v === 'boeden' ? Array.from({ length: Math.floor((H - 20) / 38) }, (_, k) => ({ t: 'shelf', z: 38 * (k + 1) })) : b.dataset.v === 'haengen' ? [{ t: 'rail', z: Math.round(H / 2 - 8) }, { t: 'shelf', z: Math.round(H / 2) }, { t: 'rail', z: H - 46 }, { t: 'shelf', z: H - 36 }] : RP.pax.defaultParts(sec.w, H);
    c.open = true; setPax(it, c); app().commit(); app().live(); render(); });
  on('artFormat', b => { const it = sel(); if (!it) return; const cz = it.z + it.h / 2; it.w = +b.dataset.w; it.h = +b.dataset.h; it.z = Math.max(0, Math.round(cz - it.h / 2)); it.name = `Bild ${String(it.w).replace('.', ',')} × ${String(it.h).replace('.', ',')}`; app().commit(); app().live(); render(); });
  on('artTurn', () => { const it = sel(); if (!it) return; const cz = it.z + it.h / 2; [it.w, it.h] = [it.h, it.w]; it.z = Math.max(0, Math.round(cz - it.h / 2)); app().commit(); app().live(); render(); });
  on('artCenter', () => { const it = sel(); if (!it) return; it.z = Math.max(0, Math.round(150 - it.h / 2)); app().commit(); app().live(); render(); });
  on('artNoImg', () => { const it = sel(); if (!it) return; delete it.img; if (it.opts.motif === 'foto') it.opts.motif = 'abstrakt'; app().commit(); RP.view3d.schedule(); render(); });
  on('artUpload', () => { const inp = $('#imgInput'); if (inp) inp.click(); });
  on('openWallViewItem', () => { const it = sel(); if (!it) return; const g = geo(), w = nearestWall(g, it.x, it.y); ui().wallSurface = 'wall:' + w.i; app().setMode('wall'); });
  on('curtainToWindow', () => {
    const it = sel(); if (!it) return; const g = geo(); let best = null;
    proj().room.openings.filter(o => o.type === 'window').forEach(o => { const w = g.walls[o.wall], a = o.offset + o.width / 2, x = w.x1 + w.ux * a, y = w.y1 + w.uy * a, d = Math.hypot(x - it.x, y - it.y); if (!best || d < best.d) best = { d, o, w, a }; });
    if (!best) { app().toast('Im Raum gibt es noch kein Fenster.'); return; }
    const { o, w, a } = best, rod = Math.min(G.ceilAt(g, w.x1 + w.ux * a + w.nx * 10, w.y1 + w.uy * a + w.ny * 10) - 6, o.zt + 25);
    it.w = Math.round(o.width + 40); it.h = Math.round(rod); it.z = 0; it.x = r1(w.x1 + w.ux * a + w.nx * 9); it.y = r1(w.y1 + w.uy * a + w.ny * 9); it.rot = r1(U.norm360(U.deg(Math.atan2(-w.nx, w.ny))));
    app().commit(); app().live(); render(); RP.view3d.relight();
  });
  on('mattress', b => { const it = sel(); if (!it) return; const o = RP.furniture3d.outerFor(it.opts.style, +b.dataset.w, +b.dataset.d); it.w = o.w; it.d = o.d; it.name = `Bett ${b.dataset.w}×${b.dataset.d} mit Matratze`; app().commit(); app().live(); render(); });
  on('lampToggle', b => { const it = app().item(b.dataset.id); if (!it) return; it.on = !it.on; app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); RP.lightbar.render(); });
  on('lampsAll', b => { P().items.forEach(i => { if (i.kind === 'lamp') i.on = b.dataset.on === '1'; }); app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); RP.lightbar.render(); });
  on('lampMode', b => { const it = sel(); if (!it) return; it.mode = b.dataset.v; app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); });
  on('setKelvin', b => { const it = sel(); if (!it) return; it.kelvin = +b.dataset.v; app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); });
  on('view', b => { ui().view = b.dataset.v; app().saveUI(); RP.view3d.request(); render(); RP.lightbar.render(); });
  on('applyActive', b => { if (app().paintSurface(b.dataset.id, ui().active)) { app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); } });
  on('sameAllWalls', () => { const s = app().surfaceOf(ui().sel), p = s && app().surfacePaint(s); if (!p) return; P().room.walls.forEach(w => { w.paint = Object.assign({}, p); }); app().commit(); RP.view3d.schedule(); RP.plan.render(); render(); app().toast('Alle Wände haben jetzt diese Farbe'); });
  on('revealReset', () => { const s = app().surfaceOf(ui().sel), op = s && P().room.openings.find(o => 'reveal:' + o.id === s); if (op) { op.revealPaint = null; app().commit(); RP.view3d.schedule(); render(); } });
  on('floorReset', () => { P().room.floor.hex = null; app().commit(); RP.view3d.schedule(); render(); });
  // colour layers
  const curSurf = () => app().surfaceOf(ui().sel), curLo = () => { const s = curSurf(); return s && RP.design.layersOf(P(), s); };
  const designChanged = () => { app().commit(); RP.view3d.schedule(); render(); if (ui().mode === 'wall') RP.wallview.render(); };
  on('layerSel', (b, e) => { if (e.target.closest('.x')) return; ui().layer = b.dataset.id; render(); if (ui().mode === 'wall') RP.wallview.render(); });
  on('layerMove', (b, e) => { e.stopPropagation(); const lo = curLo(); if (!lo) return; const L = lo.layers, i = L.findIndex(l => l.id === b.dataset.id), j = i + +b.dataset.d; if (i < 0 || j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; designChanged(); });
  on('layerDel', (b, e) => { e.stopPropagation(); const lo = curLo(); if (!lo) return; lo.set(lo.layers.filter(l => l.id !== b.dataset.id)); if (ui().layer === b.dataset.id) ui().layer = null; designChanged(); });
  on('addLayer', () => {
    const s = curSurf(), lo = curLo(), sel = $('#addLayerSel'); if (!lo || !sel) return;
    if (lo.layers.length >= RP.design.MAX_LAYERS) { app().toast('Mehr Ebenen passen nicht auf eine Fläche.'); return; }
    const g = geo(), fr = RP.design.frame(P(), g, s), [kind, key] = sel.value.split(':'), paint = Object.assign({}, ui().active);
    let add = [];
    if (kind === 'preset') { const pr = RP.design.presets(fr).find(x => x.key === key); if (pr) add = pr.make(paint); }
    else if (kind === 'tpl') { const tpl = P().templates.find(t => t.id === key); if (tpl) add = RP.design.adapt(tpl.layers, { x0: tpl.x0 || 0, x1: (tpl.x0 || 0) + (tpl.width || fr.x1 - fr.x0) }, fr); }
    else {
      const mid = (fr.x0 + fr.x1) / 2, midY = (fr.y0 + fr.y1) / 2, l = RP.design.normLayer({ type: key, paint });
      if ('a' in l) l.a = Math.round(key === 'circle' || key === 'diagonal' ? mid : key === 'split_v' ? mid : mid - (l.w || 0) / 2);
      if (key === 'circle' || key === 'diagonal') l.z = Math.round(fr.kind === 'wall' ? Math.min(120, midY) : midY);
      if (fr.kind === 'ceiling' && 'z' in l && key !== 'circle') l.z = Math.round(midY - (l.h || 0) / 2);
      add = [l];
    }
    if (!add.length) return;
    lo.set(lo.layers.concat(add).slice(0, RP.design.MAX_LAYERS)); ui().layer = add[add.length - 1].id; designChanged();
  });
  on('layerUseActive', () => { const lo = curLo(), l = lo && lo.layers.find(x => x.id === ui().layer); if (!l) return; l.paint = RP.project.normPaint(Object.assign({}, ui().active, { finish: l.paint.finish })); designChanged(); });
  on('splitAllWalls', () => { const lo = curLo(), l = lo && lo.layers.find(x => x.id === ui().layer); if (!l) return; const s = curSurf(); P().room.walls.forEach((w, i) => { if ('wall:' + i === s) return; w.design = w.design.filter(x => !(x.type === 'split_h' && x.side === l.side)).concat([RP.design.normLayer(Object.assign({}, l, { id: undefined }))]); }); designChanged(); app().toast(`Teilung auf ${l.z} cm an allen Wänden`); });
  on('designAllWalls', () => { const s = curSurf(), lo = curLo(); if (!lo) return; const g = geo(), from = RP.design.frame(P(), g, s); P().room.walls.forEach((w, i) => { if ('wall:' + i === s) return; const to = RP.design.frame(P(), g, 'wall:' + i); if (to) w.design = RP.design.adapt(lo.layers, from, to); }); designChanged(); app().toast('Gestaltung auf alle Wände übertragen'); });
  on('designClear', () => { const lo = curLo(); if (!lo) return; lo.set([]); ui().layer = null; designChanged(); });
  on('openWallView', () => app().setMode('wall'));
  on('saveTemplate', () => {
    const lo = curLo(); if (!lo || !lo.layers.length) return;
    const body = app().modal(app().dialogHead('Als Vorlage speichern') + `<label class="fld">Name<span class="inp"><input type="text" class="txt" id="tplName" maxlength="40" value="Meine Gestaltung ${P().templates.length + 1}" autofocus></span></label><div class="row" style="justify-content:flex-end"><button class="btn" data-act="closeModal">Abbrechen</button><button class="btn primary" id="tplSave">Speichern</button></div>`);
    $('#tplSave', body).addEventListener('click', () => {
      const fr = RP.design.frame(P(), geo(), curSurf());
      P().templates = P().templates.concat([{ id: U.uid(), name: ($('#tplName', body).value || 'Vorlage').slice(0, 40), layers: lo.layers.map(l => RP.design.normLayer(Object.assign({}, l, { id: undefined }))), x0: fr.x0, width: fr.x1 - fr.x0 }]).slice(-30);
      app().closeModal(); app().commit(); render(); app().toast('Vorlage gespeichert: Gestaltung › Meine Vorlagen');
    });
  });
  on('delCorner', b => { if (RP.plan.removeCorner(+b.dataset.i)) { ui().sel = null; app().commit(); app().renderAll(); } });
  on('draw', () => RP.plan.startDraw());
  on('measure', () => measureDialog());
  on('addSlope', () => { const w = +($('#newSlopeWall') ? $('#newSlopeWall').value : 0), wallPaint = P().room.walls[w] ? P().room.walls[w].paint : RP.project.WHITE, s = { id: U.uid(), wall: w, knee: 120, run: 150, extA: 0, extB: 0, paint: Object.assign({}, P().room.ceilPaint) }; void wallPaint; P().room.slopes = P().room.slopes.filter(x => x.wall !== w).concat([s]); app().commit(); app().select({ t: 'slope', id: s.id }); RP.view3d.schedule(); });
  on('delSlope', b => { P().room.slopes = P().room.slopes.filter(s => s.id !== b.dataset.id); ui().sel = null; app().commit(); app().renderAll(); });
  on('addOpening', b => {
    const type = b.dataset.type, room = P().room, s = ui().sel, g = geo();
    let w = s && s.t === 'wall' ? s.id : (s && s.t === 'slope' ? (room.slopes.find(x => x.id === s.id) || {}).wall : null);
    if (type === 'roof' && (w == null || !room.slopes.some(x => x.wall === w))) w = room.slopes.length ? room.slopes[0].wall : w;
    if (w == null) w = g.walls.reduce((b2, x) => (x.len > g.walls[b2].len ? x.i : b2), 0);
    const width = Math.min({ door: 85, bay: 160, niche: 100, openwall: 140, roof: 78, skylight: 80 }[type] || 120, g.walls[w].len - 10);
    const op = { id: U.uid(), type, wall: w, offset: Math.max(0, Math.round((g.walls[w].len - width) / 2)), width, zb: type === 'window' ? 85 : type === 'bay' ? 60 : 0, zt: type === 'door' ? 201 : type === 'openwall' ? 210 : 215, depth: type === 'window' ? 20 : undefined };
    if (type === 'skylight') { const p = roomSpot(); Object.assign(op, { x: p.x, y: p.y, length: 100, depth: 30 }); }
    if (type === 'roof') { const sl = room.slopes.find(x => x.wall === w); Object.assign(op, { length: 120, sillWall: sl ? Math.max(sl.knee, 60) : 90 }); if (!sl) app().toast('Füge im Raum-Tab zuerst eine Dachschräge über dieser Wand hinzu.'); }
    const n = RP.project.normRoom(Object.assign({}, room, { openings: [op] })).openings[0];
    if (n.zt > room.height) n.zt = room.height - 10;
    room.openings.push(n); app().commit(); app().select({ t: 'open', id: n.id }); RP.view3d.schedule();
  });
  on('delOpening', b => { P().room.openings = P().room.openings.filter(o => o.id !== b.dataset.id); if (ui().sel && ui().sel.t === 'open') ui().sel = null; app().commit(); app().renderAll(); });
}

/* replace a PAX configuration; keep its back and its left side where they were */
function setPax(it, c) {
  const n = RP.pax.norm(c), w = RP.pax.width(n), d = RP.pax.depth(n), dw = w - it.w, dd = d - it.d, f = U.fwd(it.rot), right = [Math.cos(U.rad(it.rot)), Math.sin(U.rad(it.rot))];
  it.x = r1(it.x + f[0] * dd / 2 + right[0] * dw / 2); it.y = r1(it.y + f[1] * dd / 2 + right[1] * dw / 2);
  it.pax = n; it.w = w; it.d = d; it.h = n.h;
}

RP.panels = { readImage, setPax, init, render, syncInspector, syncRoom, key, snapToWall, lenIn, numIn, selIn, check, swatchBtn };
})(window);
