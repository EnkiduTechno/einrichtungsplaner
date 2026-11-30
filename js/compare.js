/* Variants dialog and the before/after comparison in the 3D view. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util, { esc } = U;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
const $ = (s, r) => (r || document).querySelector(s);
const stamp = () => new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function dialog() {
  const P = proj();
  const body = app().modal(app().dialogHead('Varianten') +
    `<p class="hint">Eine Variante merkt sich Raum, Farben und Möbel, nicht das Licht. So lassen sich zwei Ideen unter demselben Licht vergleichen.</p>
    <div class="row"><span class="inp" style="flex:1"><input type="text" class="txt" id="varName" maxlength="40" value="Variante ${P.variants.length + 1}" aria-label="Name der Variante"></span><button class="btn primary" id="varSave">Aktuellen Stand speichern</button></div>
    ${P.variants.length ? P.variants.map(v => `<div class="card"><div class="card-h"><span>${esc(v.name)} <span class="hint">${esc(v.savedAt)}</span></span><button class="x" data-act="varDel" data-id="${esc(v.id)}" aria-label="Löschen">×</button></div>
      <div class="row"><button class="btn small primary" data-act="varCompare" data-id="${esc(v.id)}">Mit aktuellem Stand vergleichen</button><button class="btn small" data-act="varOpen" data-id="${esc(v.id)}">Öffnen</button><button class="btn small" data-act="varOverwrite" data-id="${esc(v.id)}">Mit aktuellem Stand überschreiben</button></div></div>`).join('') : '<p class="hint">Noch keine Variante gespeichert.</p>'}
    <p class="hint">„Öffnen“ ersetzt den aktuellen Stand; Rückgängig holt ihn zurück.</p>`);
  $('#varSave', body).addEventListener('click', () => {
    if (P.variants.length >= 12) { app().toast('Mehr als 12 Varianten passen nicht. Lösche eine.'); return; }
    P.variants = P.variants.concat([{ id: U.uid(), name: ($('#varName', body).value || 'Variante').slice(0, 40), savedAt: stamp(), snap: RP.variants.snapshot(P) }]);
    app().commit(); dialog(); app().toast('Variante gespeichert');
  });
}

/* render the current state and a variant from the same camera, then show both with a slider */
function compare(id) {
  const P = proj(), v = P.variants.find(x => x.id === id); if (!v) return;
  app().closeModal();
  if (ui().mode === 'plan' || ui().mode === 'wall') app().setMode('3d');
  setTimeout(() => {
    const a = RP.view3d.snapshot(); if (!a) { app().toast('Die 3D-Ansicht ist nicht bereit.'); return; }
    const keep = { room: P.room, items: P.items };
    const tmp = RP.variants.apply(P, v.snap); P.room = tmp.room; P.items = tmp.items;
    RP.view3d.schedule(); const b = RP.view3d.snapshot();
    P.room = keep.room; P.items = keep.items; RP.view3d.schedule(); RP.view3d.request();
    show(a, b, 'Aktueller Stand', v.name);
  }, 120);
}
function show(a, b, la, lb) {
  const wrap = document.getElementById('threeWrap'); let ov = wrap.querySelector('.cmp'); if (ov) ov.remove();
  ov = document.createElement('div'); ov.className = 'cmp';
  ov.innerHTML = `<img src="${a}" alt=""><div class="cmp-b" style="clip-path:inset(0 0 0 50%)"><img src="${b}" alt=""></div><div class="cmp-line" style="left:50%"></div>
    <span class="cmp-lab l">${esc(la)}</span><span class="cmp-lab r">${esc(lb)}</span><button class="btn small cmp-x">Vergleich schließen</button>`;
  wrap.appendChild(ov);
  const set = e => { const r = ov.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100; ov.querySelector('.cmp-b').style.clipPath = `inset(0 0 0 ${x}%)`; ov.querySelector('.cmp-line').style.left = x + '%'; };
  let down = false;
  ov.addEventListener('pointerdown', e => { if (e.target.closest('.cmp-x')) return; down = true; ov.setPointerCapture(e.pointerId); set(e); });
  ov.addEventListener('pointermove', e => { if (down) set(e); });
  ov.addEventListener('pointerup', () => { down = false; });
  ov.querySelector('.cmp-x').addEventListener('click', () => ov.remove());
}

function init() {
  const on = app().onAction;
  on('variants', () => dialog());
  on('varCompare', b => compare(b.dataset.id));
  on('varOpen', b => { const v = proj().variants.find(x => x.id === b.dataset.id); if (!v) return; app().closeModal(); app().replaceProject(RP.variants.apply(proj(), v.snap), `„${v.name}“ geöffnet (Rückgängig holt den vorigen Stand zurück)`); });
  on('varOverwrite', b => { const v = proj().variants.find(x => x.id === b.dataset.id); if (!v) return; v.snap = RP.variants.snapshot(proj()); v.savedAt = stamp(); app().commit(); dialog(); app().toast(`„${v.name}“ aktualisiert`); });
  on('varDel', b => { proj().variants = proj().variants.filter(x => x.id !== b.dataset.id); app().commit(); dialog(); });
  on('sceneSave', () => {
    const P = proj(), nm = ($('#sceneName') || {}).value || `Lichtszene ${P.lightScenes.length + 1}`;
    if (!P.items.some(i => i.kind === 'lamp')) { app().toast('Im Raum gibt es noch keine Lampe.'); return; }
    P.lightScenes = P.lightScenes.concat([Object.assign({ id: U.uid(), name: nm.slice(0, 40) }, RP.variants.captureLights(P))]).slice(-12);
    app().commit(); RP.panels.render(); app().toast(`Lichtszene „${nm}“ gespeichert`);
  });
  on('sceneApply', b => { const P = proj(), sc = P.lightScenes.find(x => x.id === b.dataset.id); if (!sc) return; RP.variants.applyLights(P, sc); app().commit(); RP.view3d.schedule(); RP.plan.render(); RP.panels.render(); RP.lightbar.render(); });
  on('sceneDel', b => { proj().lightScenes = proj().lightScenes.filter(x => x.id !== b.dataset.id); app().commit(); RP.panels.render(); });
}
init();

RP.compare = { dialog, compare, show };
})(window);
