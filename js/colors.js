/* The Farben tab: the active colour, palettes (built-in and imported), own colours, painting mode and the list of
   every paintable surface in the room. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util, C = RP.color;
const { esc } = U;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
const $ = (s, r) => (r || document).querySelector(s);
let search = '', family = '';
const MAX_SHOWN = 600;

function palette() { return RP.palettes.get(ui().palette) || RP.palettes.BUILTIN; }
function filtered(pal) {
  const q = search.trim().toLowerCase();
  return pal.colors.map((c, i) => Object.assign({ i }, c)).filter(c => (!q || (c.name + ' ' + c.code + ' ' + c.group + ' ' + c.hex).toLowerCase().includes(q)) && (!family || C.hueFamily(c.hex) === family));
}
const tip = c => `${c.name}${c.code ? ' · ' + c.code : ''}${c.group ? ' · ' + c.group : ''} · Hellbezugswert ${Math.round(C.lrv(c.hex))}`;
function grid() {
  const pal = palette(), list = filtered(pal), act = ui().active;
  if (!list.length) return `<p class="hint">Keine Farbe passt zur Suche.</p>`;
  return `<div class="swgrid">${list.slice(0, MAX_SHOWN).map(c => `<button class="swatch${c.hex === act.hex && c.name === act.name ? ' on' : ''}" style="background:${esc(c.hex)}" data-act="pickColor" data-i="${c.i}" title="${esc(tip(c))}" aria-label="${esc(c.name)}"></button>`).join('')}</div>${list.length > MAX_SHOWN ? `<p class="hint">${list.length - MAX_SHOWN} weitere: Suche eingrenzen.</p>` : ''}`;
}
function surfaceIds() {
  const P = proj(), out = P.room.walls.map((_, i) => 'wall:' + i);
  P.room.slopes.forEach(s => out.push('slope:' + s.id));
  out.push('ceiling');
  P.room.openings.forEach(o => {
    if (o.type === 'roof' || ((o.type === 'window' || o.type === 'bay' || o.type === 'niche') && o.depth >= 3)) out.push('reveal:' + o.id);
    if (o.type === 'door') out.push('door:' + o.id);
  });
  return out;
}

function tabHTML() {
  const u = ui(), act = u.active, selSurf = app().surfaceOf(u.sel), pal = palette(), pals = RP.palettes.list();
  let h = `<section class="sec"><div class="active"><div class="big" style="background:${esc(act.hex)}"></div><div><div class="nm">${esc(act.name)}</div><div class="meta">${esc([act.code, act.src].filter(Boolean).join(' · ') || act.hex)}</div><div class="meta">Hellbezugswert ${Math.round(C.lrv(act.hex))}</div></div></div>
    <div class="row"><button class="btn small${u.brush ? '' : ' primary'}" data-act="brushToggle" aria-pressed="${u.brush}">${u.brush ? 'Malen beenden' : 'Malen: Flächen anklicken'}</button>${selSurf && !selSurf.startsWith('floor') ? `<button class="btn small" data-act="applySel">Auf ${esc(app().surfaceLabel(selSurf))}</button>` : ''}<button class="btn small" data-act="applyAllWalls">Auf alle Wände</button></div>
    <div class="row"><button class="btn small" data-act="swatchCard" data-hex="${esc(act.hex)}" data-name="${esc(act.name)}">Musterkarte unter Licht…</button></div>
    <p class="hint">Farbe wählen, dann eine Wand im Grundriss oder in 3D auswählen und anwenden. Ist ein Farbfeld der Gestaltung ausgewählt, bekommt es die Farbe. Oder <b>Malen</b> einschalten und nacheinander Wände, Decke, Laibungen oder Möbel anklicken.</p></section>`;
  if (u.recent.length) h += `<section class="sec"><h3>Zuletzt benutzt</h3><div class="swgrid small">${u.recent.map((c, i) => `<button class="swatch" style="background:${esc(c.hex)}" data-act="pickRecent" data-i="${i}" title="${esc(c.name)}" aria-label="${esc(c.name)}"></button>`).join('')}</div></section>`;
  h += `<section class="sec"><div class="sec-h"><h3>Palette</h3><span class="hint">${pal.colors.length} Farben</span></div>
    <span class="inp"><select id="palSel" aria-label="Palette">${pals.map(p => `<option value="${esc(p.id)}"${p.id === pal.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></span>
    <span class="inp"><input type="search" id="colSearch" placeholder="Suchen: Name, Nummer…" value="${esc(search)}" aria-label="Farbe suchen"></span>
    <div class="families"><button class="chip" data-act="family" data-v="" aria-pressed="${!family}">Alle</button>${Object.entries(C.FAMILIES).map(([k, n]) => `<button class="chip" data-act="family" data-v="${k}" aria-pressed="${family === k}">${n}</button>`).join('')}</div>
    <div id="colGrid">${grid()}</div>${pal.note ? `<p class="hint">${esc(pal.note)}</p>` : ''}</section>`;
  h += `<section class="sec"><h3>Eigene Farbe</h3><div class="colorrow"><input type="color" id="ownColor" value="${esc(act.hex)}"><span class="inp" style="width:110px"><input type="text" id="ownHex" value="${esc(act.hex)}" aria-label="Hex-Wert" maxlength="7"></span><button class="btn small" data-act="useOwn">Verwenden</button></div></section>`;
  h += `<section class="sec"><h3>Flächen im Raum</h3><div>${surfaceIds().map(id => { const p = app().surfacePaint(id); if (!p) return ''; const on = selSurf === id; return `<div class="surf${on ? ' is-sel' : ''}" data-act="selSurface" data-id="${esc(id)}"><i style="background:${esc(p.hex)}"></i><span class="nm">${esc(app().surfaceLabel(id))} <span>· ${esc(p.name || p.hex)}</span></span><button class="btn small" data-act="applyTo" data-id="${esc(id)}" title="${esc(act.name)} anwenden">anwenden</button></div>`; }).join('')}</div></section>`;
  h += estimateHTML();
  const own = pals.filter(p => !p.builtin);
  h += `<section class="sec"><h3>Paletten verwalten</h3><div class="row"><button class="btn small" data-act="importPalette">Palette importieren…</button></div>
    ${own.map(p => `<div class="pal"><span style="color:var(--ink);font:inherit">${esc(p.name)}</span><span>${p.colors.length} Farben <button class="x" data-act="removePalette" data-id="${esc(p.id)}" aria-label="Palette entfernen">×</button></span></div>`).join('')}
    <p class="hint">Importierte Paletten bleiben nur in diesem Browser. Format: JSON mit <code>name</code> und <code>colors</code> (je <code>name</code>, <code>hex</code>, optional <code>code</code>, <code>group</code>) oder eine CSV-Tabelle mit Name und Hex-Wert. Farbwerte von Herstellern sind Bildschirm-Annäherungen: Vor dem Streichen eine Probe an der Wand ansehen.</p></section>`;
  return h;
}
function refresh() { RP.panels.render(); }

/* ---------------------------------------------------------------- paint estimate and shopping list */
const fmtL = v => (Math.round(v * 10) / 10).toLocaleString('de-DE');
const packTxt = packs => packs.map(([v, n]) => `${n} × ${String(v).replace('.', ',')} l`).join(' + ');
function estimate() { const P = proj(); return RP.design.estimate(P, RP.geom.build(P.room)); }
function estimateHTML() {
  const e = estimate(), c = proj().paintCalc;
  return `<section class="sec"><h3>Farbbedarf</h3><div class="fields"><label class="fld">Verbrauch je Anstrich<span class="inp"><input type="number" data-k="calc||mlPerM2" value="${c.mlPerM2}" min="40" max="400" step="5"><i>ml/m²</i></span></label><label class="fld">Anstriche<span class="inp"><input type="number" data-k="calc||coats" value="${c.coats}" min="1" max="4"></span></label></div>
    <table class="est" style="width:100%;border-collapse:collapse"><thead><tr><th>Farbe</th><th style="text-align:right">Fläche</th><th style="text-align:right">Menge</th></tr></thead><tbody>${e.colors.map(r => `<tr><td><i style="background:${esc(r.hex)}"></i>${esc(r.name)}</td><td class="n">${fmtL(r.m2)} m²</td><td class="n">${fmtL(r.litres)} l</td></tr>`).join('')}</tbody></table>
    <p class="hint">Wände, Schrägen und Decke ohne Fenster und Türen. Kreppband für Farbkanten etwa <b>${Math.ceil(e.tapeM)} m</b>. Händlerangabe für Designfarbe: 80–125 ml/m² je Anstrich; auf saugendem Untergrund mehr.</p>
    <div class="row"><button class="btn small" data-act="shoppingList">Einkaufsliste…</button></div></section>`;
}
function shoppingText(e, furn) {
  const lines = ['Einkaufsliste – ' + proj().name, '', 'Farben (' + e.calc.coats + ' Anstriche, ' + e.calc.mlPerM2 + ' ml/m²):'];
  e.colors.forEach(r => lines.push(`- ${r.name}${r.code ? ' (' + r.code + ')' : ''}${r.src ? ', ' + r.src : ''}: ${fmtL(r.m2)} m², ${fmtL(r.litres)} l → ${packTxt(r.packs)}`));
  lines.push(`- Kreppband: etwa ${Math.ceil(e.tapeM)} m`);
  if (furn.length) { lines.push('', 'Möbel und Lampen:'); furn.forEach(([n, k]) => lines.push(`- ${k} × ${n}`)); }
  lines.push('', 'Mengen sind Schätzungen. Farbtöne vor dem Kauf an einer Probe prüfen.');
  return lines.join('\n');
}
function shoppingList() {
  const e = estimate(), counts = {};
  proj().items.forEach(it => { counts[it.name] = (counts[it.name] || 0) + 1; });
  const furn = Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0], 'de'));
  const text = shoppingText(e, furn);
  const body = app().modal(app().dialogHead('Einkaufsliste') +
    `<table class="est" style="width:100%;border-collapse:collapse"><thead><tr><th>Farbe</th><th>Nummer, Quelle</th><th style="text-align:right">Fläche</th><th style="text-align:right">Menge</th><th>Gebinde</th></tr></thead><tbody>${e.colors.map(r => `<tr><td><i style="background:${esc(r.hex)}"></i>${esc(r.name)}</td><td>${esc([r.code, r.src].filter(Boolean).join(' · '))}</td><td class="n">${fmtL(r.m2)} m²</td><td class="n">${fmtL(r.litres)} l</td><td>${esc(packTxt(r.packs))}</td></tr>`).join('')}
    <tr><td>Kreppband</td><td></td><td></td><td class="n">≈ ${Math.ceil(e.tapeM)} m</td><td></td></tr></tbody></table>
    ${furn.length ? `<h3>Möbel und Lampen</h3><ul>${furn.map(([n, k]) => `<li>${k} × ${esc(n)}</li>`).join('')}</ul>` : ''}
    <p class="hint">Mengen sind Schätzungen (${e.calc.coats} Anstriche, ${e.calc.mlPerM2} ml/m²). Gebindegrößen gibt es nicht bei jeder Farbe; Mischtöne lassen sich im Baumarkt meist in 1, 2,5, 5 oder 10 l anmischen.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" id="shopCopy">Als Text kopieren</button><button class="btn" onclick="window.print()">Drucken</button></div>`, { wide: true });
  body.querySelector('#shopCopy').addEventListener('click', () => { if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => app().toast('Einkaufsliste kopiert'), () => app().toast('Kopieren ging nicht')); });
}

/* ---------------------------------------------------------------- swatch card */
let cardD = 0.9;
function swatchCard(hex, name) {
  const lin = C.hexToLinear(hex), L = RP.spectral.LIGHTS, ref = C.linearToHex(RP.spectral.render(lin, L.ref.spd, cardD));
  const word = d => d < 2 ? 'kaum anders' : d < 5 ? 'sichtbar anders' : 'deutlich anders';
  const tiles = Object.entries(L).map(([k, l]) => { const out = C.linearToHex(RP.spectral.render(lin, l.spd, cardD)), d = RP.spectral.deltaE(out, ref);
    return `<div class="swcard"><div style="background:${out}"></div><p>${esc(l.name)}<span>${k === 'ref' ? 'Vergleich' : `${d.toFixed(1)} · ${word(d)}`}</span></p></div>`; }).join('');
  app().modal(app().dialogHead(`Musterkarte: ${name}`) +
    `<div class="seg" role="group"><button data-act="cardD" data-v="0.9" data-hex="${esc(hex)}" data-name="${esc(name)}" aria-pressed="${cardD > 0}">Wie das Auge</button><button data-act="cardD" data-v="0" data-hex="${esc(hex)}" data-name="${esc(name)}" aria-pressed="${cardD === 0}">Wie ein Foto</button></div>
    <div class="cardrow">${tiles}</div>
    <p class="hint">Dieselbe Farbe unter verschiedenen Lichtquellen, spektral angenähert. <b>Wie das Auge</b>: an das jeweilige Licht gewöhnt, so wie man es im Raum empfindet; die Unterschiede zeigen dann vor allem, wie gut die Lampe Farben wiedergibt (Ra). <b>Wie ein Foto</b>: ohne Gewöhnung, mit dem vollen Farbstich. Echte Lampen und Farben weichen ab: vor dem Streichen eine Probe bei eigenem Licht ansehen.</p>`, { wide: true });
}
function onInput(e) {
  const el = e.target;
  if (el.id === 'colSearch') { search = el.value; const g = $('#colGrid'); if (g) g.innerHTML = grid(); return true; }
  if (el.id === 'ownColor') { const h = $('#ownHex'); if (h) h.value = el.value; return true; }
  if (el.id === 'ownHex') return true;
  return false;
}
function applyActiveTo(id) { if (app().paintSurface(id, ui().active)) { app().commit(); RP.view3d.schedule(); RP.plan.render(); refresh(); } }
function choose(c) {
  app().useColor(c);
  const s = app().surfaceOf(ui().sel), lo = s && RP.design.layersOf(proj(), s), layer = lo && lo.layers.find(l => l.id === ui().layer);
  if (layer && !ui().brush) { layer.paint = RP.project.normPaint(Object.assign({}, ui().active, { finish: layer.paint.finish })); app().commit(); RP.view3d.schedule(); RP.plan.render(); if (ui().mode === 'wall') RP.wallview.render(); refresh(); }
  else if (s && !s.startsWith('floor') && !ui().brush) applyActiveTo(s); else refresh();
  if (ui().brush) app().setBrush(true);
}

function init() {
  const on = app().onAction;
  on('pickColor', b => { const pal = palette(), c = pal.colors[+b.dataset.i]; if (c) choose({ hex: c.hex, name: c.name, code: c.code, src: pal.builtin ? 'Grundfarben' : pal.name }); });
  on('pickRecent', b => { const c = ui().recent[+b.dataset.i]; if (c) choose(c); });
  on('family', b => { family = b.dataset.v; refresh(); });
  on('brushToggle', () => { app().setBrush(!ui().brush); if (ui().brush && ui().mode === 'plan') app().setMode('split'); });
  on('applySel', () => { const s = app().surfaceOf(ui().sel); if (s) applyActiveTo(s); });
  on('applyTo', (b, e) => { e.stopPropagation(); applyActiveTo(b.dataset.id); });
  on('selSurface', (b, e) => { if (e.target.closest('[data-act="applyTo"]')) return; const id = b.dataset.id, [k, v] = id.split(':'); app().select(k === 'wall' ? { t: 'wall', id: +v } : k === 'slope' ? { t: 'slope', id: v } : { t: 'surface', id }, { keepTab: true }); });
  on('applyAllWalls', () => { proj().room.walls.forEach((w, i) => app().paintSurface('wall:' + i, ui().active)); app().commit(); RP.view3d.schedule(); RP.plan.render(); refresh(); app().toast(`Alle Wände in ${ui().active.name}`); });
  on('useOwn', () => { const hx = C.normHex(($('#ownHex') || {}).value); if (!hx) { app().toast('Bitte einen Hex-Wert wie #A1B2C3 eingeben.'); return; } choose({ hex: hx, name: `Eigene Farbe ${hx}`, code: '', src: '' }); });
  on('shoppingList', () => shoppingList());
  on('swatchCard', b => swatchCard(b.dataset.hex, b.dataset.name));
  on('cardD', b => { cardD = +b.dataset.v; swatchCard(b.dataset.hex, b.dataset.name); });
  on('removePalette', b => { RP.palettes.remove(b.dataset.id); if (ui().palette === b.dataset.id) ui().palette = 'grund'; app().saveUI(); refresh(); });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'palSel') { ui().palette = e.target.value; family = ''; search = ''; app().saveUI(); refresh(); } });
}
init();

RP.colors = { tabHTML, onInput, surfaceIds };
})(window);
