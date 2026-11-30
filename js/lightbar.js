/* The bar above the 3D view: time of day (with sunrise and sunset), date, weather, all lamps, eye/photo and a readout. */
(function (root) {
'use strict';
const RP = root.RP;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
let bar, dragging = false, playTimer = null;
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
const DIRS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

function render() {
  if (!bar || dragging) return;
  const P = proj(), L = P.light, t = RP.sun.sunTimes(L.date, L.lat, L.lon), anyOn = P.items.some(i => i.kind === 'lamp' && i.on), hasLamps = P.items.some(i => i.kind === 'lamp');
  const w = (v, l) => `<button data-act="weather" data-v="${v}" aria-pressed="${L.weather === v}">${l}</button>`;
  bar.innerHTML = `<div class="lb-time"><button class="btn small" data-act="playDay" title="Tageslauf abspielen" aria-label="Tageslauf abspielen">${playTimer ? '❚❚' : '▶'}</button><span class="t" id="lbTime">${hm(L.time)}</span><input type="range" id="lbRange" min="0" max="1435" step="5" value="${L.time}" aria-label="Uhrzeit"><span class="lb-sun">${t.rise != null ? `↑${hm(t.rise)} ↓${hm(t.set)}` : ''}</span></div>
    <input type="date" id="lbDate" value="${L.date}" aria-label="Datum">
    <div class="seg" role="group" aria-label="Wetter">${w('clear', 'Sonne')}${w('partly', 'Wolkig')}${w('overcast', 'Bedeckt')}</div>
    ${hasLamps ? `<label class="row" style="gap:6px">Lampen <button class="switch" data-act="lbLamps" aria-pressed="${anyOn}" aria-label="Alle Lampen ein oder aus"></button></label>` : ''}
    <div class="seg" role="group" aria-label="Darstellung"><button data-act="view" data-v="eye" aria-pressed="${ui().view === 'eye'}" title="Mit Gewöhnung des Auges an die Lichtfarbe">Auge</button><button data-act="view" data-v="photo" aria-pressed="${ui().view === 'photo'}" title="Ohne Gewöhnung: der echte Farbstich">Foto</button></div>
    <div class="seg" role="group" aria-label="Kamera"><button data-act="walkToggle" aria-pressed="${RP.view3d.isWalk()}" title="Auf Augenhöhe durch den Raum gehen: ziehen schaut, Pfeiltasten oder WASD gehen">Begehen</button></div>
    <button class="btn small" id="lbPhoto" data-act="photoToggle" aria-pressed="${RP.view3d.isPhoto()}" title="Genaue Lichtberechnung mit indirektem Licht, aus der Innenansicht">${RP.view3d.isPhoto() ? 'Foto ' + Math.round(RP.view3d.photoProgress() * 100) + ' %' : 'Foto'}</button>
    <span class="inp" style="width:auto"><select id="lbViews" aria-label="Gespeicherte Ansichten"><option value="">Ansichten…</option>${P.views.map(v => `<option value="${v.id}">${RP.util.esc(v.name)}</option>`).join('')}<option value="__save">＋ Diese Ansicht speichern</option>${P.views.length ? '<option value="__del">Ansichten löschen…</option>' : ''}</select></span>
    <span class="lb-sun" id="lbInfo"></span>`;
  info();
}
function info() {
  const el = bar && bar.querySelector('#lbInfo'); if (!el) return;
  const S = RP.view3d.state, d = S && S.day; if (!d) { el.textContent = ''; return; }
  const dir = DIRS[Math.round(((d.az % 360) + 360) % 360 / 45) % 8];
  el.textContent = d.el > 0 ? `Sonne ${Math.round(d.el)}° ${dir}${d.sunLux > 0 ? ` · ${Math.round(d.sunK / 100) * 100} K` : ''}` : d.el > -6 ? 'Dämmerung' : 'Nacht';
}
function progress(p) { const b = bar && bar.querySelector('#lbPhoto'); if (b) b.textContent = p >= 1 ? 'Foto fertig' : 'Foto ' + Math.round(p * 100) + ' %'; }
function setTime(v, commit) {
  const P = proj(); P.light.time = Math.max(0, Math.min(1439, Math.round(v)));
  const lab = bar.querySelector('#lbTime'); if (lab) lab.textContent = hm(P.light.time);
  RP.view3d.relight(); RP.plan.render();
  if (commit) { app().commit(); if (ui().tab === 'light') RP.panels.render(); }
}
function play() {
  if (playTimer) { clearInterval(playTimer); playTimer = null; app().commit(); render(); return; }
  const L = proj().light, t = RP.sun.sunTimes(L.date, L.lat, L.lon), start = t.rise != null && (L.time < t.rise || L.time >= (t.set || 1439) - 10) ? Math.max(0, t.rise - 30) : L.time, end = t.set != null ? Math.min(1439, t.set + 45) : 1439;
  let cur = start; setTime(cur, false);
  playTimer = setInterval(() => {
    cur += 6; if (cur > end) { clearInterval(playTimer); playTimer = null; app().commit(); render(); return; }
    setTime(cur, false); const r = bar.querySelector('#lbRange'); if (r) r.value = cur;
  }, 60);
  render();
}
function init() {
  bar = document.getElementById('lightbar');
  bar.addEventListener('input', e => {
    if (e.target.id === 'lbRange') { dragging = true; setTime(+e.target.value, false); }
  });
  bar.addEventListener('change', e => {
    if (e.target.id === 'lbRange') { dragging = false; setTime(+e.target.value, true); render(); }
    if (e.target.id === 'lbDate' && /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { proj().light.date = e.target.value; app().changed('light'); }
    if (e.target.id === 'lbViews') {
      const v = e.target.value, P = proj(); e.target.value = '';
      if (v === '__save') {
        const body = app().modal(app().dialogHead('Ansicht speichern') + `<label class="fld">Name<span class="inp"><input type="text" class="txt" id="viewName" maxlength="40" value="${RP.view3d.isWalk() ? 'Blick' : 'Von oben'} ${P.views.length + 1}" autofocus></span></label><div class="row" style="justify-content:flex-end"><button class="btn" data-act="closeModal">Abbrechen</button><button class="btn primary" id="viewSave">Speichern</button></div>`);
        body.querySelector('#viewSave').addEventListener('click', () => { P.views = P.views.concat([{ id: RP.util.uid(), name: (body.querySelector('#viewName').value || 'Ansicht').slice(0, 40), cam: RP.view3d.getCam() }]).slice(-12); app().closeModal(); app().commit(); render(); app().toast('Ansicht gespeichert'); });
      } else if (v === '__del') {
        app().modal(app().dialogHead('Ansichten') + P.views.map(x => `<div class="pal"><span style="color:var(--ink);font:inherit">${RP.util.esc(x.name)}</span><button class="x" data-act="viewDel" data-id="${x.id}" aria-label="Löschen">×</button></div>`).join(''));
      } else { const view = P.views.find(x => x.id === v); if (view) RP.view3d.setCam(view.cam); }
    }
  });
  const on = app().onAction;
  on('weather', b => { proj().light.weather = b.dataset.v; app().changed('light'); });
  on('lbLamps', b => { const turnOn = b.getAttribute('aria-pressed') !== 'true'; proj().items.forEach(i => { if (i.kind === 'lamp') i.on = turnOn; }); app().commit(); RP.view3d.schedule(); RP.plan.render(); RP.panels.render(); render(); });
  on('playDay', () => play());
  on('walkToggle', () => { if (ui().mode === 'plan') app().setMode('split'); RP.view3d.setWalk(!RP.view3d.isWalk()); });
  on('photoToggle', () => { if (RP.view3d.isPhoto()) { RP.view3d.stopPhoto(); RP.view3d.request(); return; } if (ui().mode === 'plan') app().setMode('split'); setTimeout(() => RP.view3d.photo(), 60); });
  on('viewDel', b => { const P = proj(); P.views = P.views.filter(x => x.id !== b.dataset.id); app().commit(); app().closeModal(); render(); });
}

RP.lightbar = { init, render, info, progress };
})(window);
