/* The wall view: one surface seen straight on, with its colour layers, windows and doors, and the furniture standing
   in front of it. Layers are moved and resized by dragging; values snap to the grid and to window, door and
   furniture edges nearby. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util, G = RP.geom, D = RP.design;
const { esc, r1, fmtLen } = U;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
let svg, box, drag = null, view = null, guide = null;
const MAGNET = 4;

/* which surface the wall view shows: the selected one, else the last one, else wall A */
function surfaceId() {
  const s = app().surfaceOf(ui().sel);
  if (s && s !== 'floor' && !s.startsWith('reveal') && !s.startsWith('door')) ui().wallSurface = s;
  const id = ui().wallSurface;
  return id && D.layersOf(proj(), id) ? id : 'wall:0';
}
function allSurfaces() { const P = proj(); return P.room.walls.map((_, i) => 'wall:' + i).concat(P.room.slopes.map(s => 'slope:' + s.id), ['ceiling']); }

const ON_WALL = ['art', 'mirror', 'ledge', 'curtain'];
const buildOf = it => (RP.catalog.MODELS[it.model] || {}).build;
/* pictures, mirrors, ledges and curtains hanging on this wall: [{ it, a0, a1, z0, z1 }] */
function wallItems(fr) {
  if (fr.kind !== 'wall') return [];
  const g = G.build(proj().room), w = g.walls[fr.wall];
  return proj().items.filter(it => ON_WALL.includes(buildOf(it))).map(it => {
    const t = (it.x - w.x1) * w.nx + (it.y - w.y1) * w.ny, a = (it.x - w.x1) * w.ux + (it.y - w.y1) * w.uy, f = U.fwd(it.rot);
    if (t > it.d / 2 + 15 || t < -2 || f[0] * w.nx + f[1] * w.ny < 0.9) return null;
    return { it, a0: a - it.w / 2, a1: a + it.w / 2, z0: it.z, z1: it.z + it.h };
  }).filter(Boolean);
}
/* furniture standing in front of a wall, projected onto it: [{ name, a0, a1, z0, z1 }] */
function furnitureOn(fr) {
  if (fr.kind !== 'wall') return [];
  const g = G.build(proj().room), w = g.walls[fr.wall], out = [];
  proj().items.forEach(it => {
    if (it.kind === 'lamp' && it.ceil) return;
    if (ON_WALL.includes(buildOf(it)) || buildOf(it) === 'cushion') return;
    const pts = G.itemPoints(it), ts = pts.map(([x, y]) => (x - w.x1) * w.nx + (y - w.y1) * w.ny), as = pts.map(([x, y]) => (x - w.x1) * w.ux + (y - w.y1) * w.uy);
    if (Math.min(...ts) > 60 || Math.max(...ts) < -5) return;
    const a0 = Math.max(0, Math.min(...as)), a1 = Math.min(w.len, Math.max(...as)); if (a1 - a0 < 2) return;
    const head = it.opts && (it.opts.style === 'kopfteil' || it.opts.style === 'polster') ? it.opts.headH || 0 : 0;
    const z0 = it.z, z1 = Math.max(it.z + it.h, head);
    out.push({ name: it.name, a0, a1, z0, z1, id: it.id, opts: it.opts, model: it.model });
  });
  return out;
}
/* snap targets along x (a) and y (z) */
function targets(fr, furn) {
  const xs = [fr.x0, fr.x1, (fr.x0 + fr.x1) / 2], ys = [fr.y0, fr.y1];
  fr.openings.forEach(o => { xs.push(o.a0, o.a1, (o.a0 + o.a1) / 2); ys.push(o.zb, o.zt); });
  furn.forEach(f => { xs.push(f.a0, f.a1, (f.a0 + f.a1) / 2); ys.push(f.z1); if (f.model && f.model.startsWith('bed') && f.opts && f.opts.headH) ys.push(f.opts.headH); });
  return { xs, ys };
}
function snapV(v, list, axis) {
  const s = ui().snap || 5; let best = Math.round(v / s) * s, d = Infinity, hit = null;
  list.forEach(t => { const dd = Math.abs(t - v); if (dd < MAGNET && dd < d) { d = dd; best = t; hit = t; } });
  guide = hit == null ? null : { axis, v: hit };
  return r1(best);
}

function render() {
  if (!svg || box.clientWidth === 0) return;
  const P = proj(), g = G.build(P.room), id = surfaceId(), fr = D.frame(P, g, id), lo = D.layersOf(P, id);
  const W = box.clientWidth, H = box.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!fr || !lo) { svg.innerHTML = `<text x="20" y="40">Diese Fläche lässt sich hier nicht zeigen.</text>`; return; }
  const pad = 46, fw = Math.max(1, fr.x1 - fr.x0), fh = Math.max(1, fr.y1 - fr.y0);
  const k = Math.min((W - 2 * pad) / fw, (H - 2 * pad - 24) / fh), ox = (W - fw * k) / 2, oy = H - pad - (H - 2 * pad - 24 - fh * k) / 2;
  const X = a => ox + (a - fr.x0) * k, Y = y => fr.kind === 'ceiling' ? (oy - fh * k) + (y - fr.y0) * k : oy - (y - fr.y0) * k;
  view = { fr, k, X, Y, ix: px => fr.x0 + (px - ox) / k, iy: py => fr.kind === 'ceiling' ? fr.y0 + (py - (oy - fh * k)) / k : fr.y0 + (oy - py) / k, id, lo };
  const path = pts => 'M' + pts.map(([a, b]) => X(a).toFixed(1) + ',' + Y(b).toFixed(1)).join('L') + 'Z';
  const furn = furnitureOn(fr), sel = ui().layer, o = [];
  o.push('<defs><clipPath id="wvclip">' + fr.outer.map(p => `<path d="${path(p)}"/>`).join('') + '</clipPath>');
  const comp = D.compile(fr, lo.layers);
  comp.forEach((c, i) => c.shapes.forEach(s => { if (s.gradient) o.push(`<linearGradient id="wvg${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${Y(s.gradient.y0)}" x2="0" y2="${Y(s.gradient.y1)}"><stop offset="0" stop-color="${esc(c.hex)}" stop-opacity="1"/><stop offset="1" stop-color="${esc(c.hex)}" stop-opacity="0"/></linearGradient>`); }));
  o.push('</defs>');
  // grid inside the frame
  const step = k * 10 >= 8 ? 10 : 50; let gd = '';
  for (let a = Math.ceil(fr.x0 / step) * step; a <= fr.x1; a += step) gd += `M${X(a).toFixed(1)} ${Y(fr.y0)}V${Y(fr.y1)}`;
  for (let y = Math.ceil(fr.y0 / step) * step; y <= fr.y1; y += step) gd += `M${X(fr.x0)} ${Y(y).toFixed(1)}H${X(fr.x1)}`;
  o.push(`<path class="g1" d="${gd}"/>`);
  // the surface and its layers
  // outline under the surface: a thick stroke of every piece, half of it covered by the fills, so seams between pieces vanish
  o.push('<g class="wv-edge">' + fr.outer.map(p => `<path d="${path(p)}"/>`).join('') + '</g>');
  o.push(`<g data-hit="base">` + fr.outer.map(p => `<path d="${path(p)}" style="fill:${esc(lo.base.hex)};stroke:${esc(lo.base.hex)};stroke-width:0.6"/>`).join('') + '</g>');
  o.push('<g clip-path="url(#wvclip)">');
  comp.forEach((c, i) => {
    const isSel = c.l.id === sel;
    o.push(`<g class="lay${isSel ? ' sel' : ''}" data-hit="layer:${esc(c.l.id)}">` + c.shapes.map(s => s.stroke
      ? `<path d="${path(s.stroke.pts)}" style="fill:none;stroke:${esc(c.hex)};stroke-width:${(2 * s.stroke.w * k).toFixed(1)}"/>`
      : `<path d="${path(s.poly)}" style="fill:${s.gradient ? `url(#wvg${i})` : esc(c.hex)}"/>`).join('') + '</g>');
  });
  o.push('</g>');
  fr.holes.forEach(h => o.push(`<path class="wv-glass" d="${path(h)}"/>`));
  fr.openings.forEach(op => { if (op.type === 'door' || op.type === 'openwall' || op.type === 'roof' || op.type === 'skylight') o.push(`<path class="${op.type === 'door' ? 'wv-door' : 'wv-glass'}" d="${path([[op.a0, op.zb], [op.a1, op.zb], [op.a1, op.zt], [op.a0, op.zt]])}"/>`); });
  // pictures and mirrors on the wall
  const wit = wallItems(fr), selItem = app().selectedItem();
  if (wit.some(w => buildOf(w.it) === 'art')) o.push(`<line class="wv-mid" x1="${X(fr.x0)}" y1="${Y(150)}" x2="${X(fr.x1)}" y2="${Y(150)}"/>`);
  wit.forEach(({ it, a0, a1, z0, z1 }) => {
    const b = buildOf(it), isSel = selItem && selItem.id === it.id, fw = b === 'art' ? it.opts.fw : 3, m = b === 'art' ? it.opts.mat : 0;
    let s = `<g class="wv-item${isSel ? ' sel' : ''}" data-hit="item:${esc(it.id)}"><rect class="fr" x="${X(a0)}" y="${Y(z1)}" width="${(a1 - a0) * k}" height="${(z1 - z0) * k}" style="fill:${esc(b === 'curtain' ? it.color : it.color)};${b === 'curtain' ? 'opacity:.75' : ''}"/>`;
    if (b === 'art' || b === 'mirror') {
      const ix = a0 + fw, iz = z0 + fw, iw = a1 - a0 - 2 * fw, ih = z1 - z0 - 2 * fw;
      if (m > 0) s += `<rect x="${X(ix)}" y="${Y(iz + ih)}" width="${iw * k}" height="${ih * k}" style="fill:${esc(it.color2)}"/>`;
      const px = ix + m, pz = iz + m, pw = Math.max(1, iw - 2 * m), ph = Math.max(1, ih - 2 * m);
      s += b === 'mirror' ? `<rect x="${X(px)}" y="${Y(pz + ph)}" width="${pw * k}" height="${ph * k}" style="fill:#cfd6da"/>`
        : it.img ? `<image href="${it.img}" x="${X(px)}" y="${Y(pz + ph)}" width="${pw * k}" height="${ph * k}" preserveAspectRatio="xMidYMid slice"/>` : `<rect x="${X(px)}" y="${Y(pz + ph)}" width="${pw * k}" height="${ph * k}" style="fill:#d9d2c3"/>`;
    }
    o.push(s + `</g>`);
    if (isSel) o.push(`<text class="wv-dim halo" x="${X((a0 + a1) / 2)}" y="${Y(z1) - 6}" text-anchor="middle">${esc(it.name)} · Mitte ${esc(fmtLen((z0 + z1) / 2))}</text>`);
  });
  // furniture in front
  furn.forEach(f => o.push(`<g class="wv-furn"><path d="${path([[f.a0, f.z0], [f.a1, f.z0], [f.a1, f.z1], [f.a0, f.z1]])}"/><text x="${(X(f.a0) + X(f.a1)) / 2}" y="${Y(f.z1) - 4}" text-anchor="middle">${esc(f.name)} · ${esc(fmtLen(f.z1))}</text></g>`));
  // selected layer: outline, handles, dimensions
  const sl = lo.layers.find(l => l.id === sel);
  if (sl) o.push(handles(sl, fr, X, Y, k));
  if (guide) o.push(guide.axis === 'x' ? `<line class="wv-guide" x1="${X(guide.v)}" y1="${Y(fr.y0) + 10}" x2="${X(guide.v)}" y2="${Y(fr.y1) - 10}"/>` : `<line class="wv-guide" x1="${X(fr.x0) - 10}" y1="${Y(guide.v)}" x2="${X(fr.x1) + 10}" y2="${Y(guide.v)}"/>`);
  // labels
  const label = `${app().surfaceLabel(id)} · ${fmtLen(fw)} breit${fr.kind === 'wall' ? ` · bis ${fmtLen(fr.y1)} hoch` : ''}`;
  o.push(`<text class="wv-title" x="${pad}" y="22">${esc(label)}</text>`);
  svg.innerHTML = o.join('');
}
function handles(l, fr, X, Y, k) {
  const h = [], dot = (x, y, kind, title) => h.push(`<circle class="wv-h" data-hit="h:${kind}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"><title>${esc(title)}</title></circle>`);
  const txt = (x, y, s, anchor) => h.push(`<text class="wv-dim halo" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor || 'start'}">${esc(s)}</text>`);
  const line = (x1, y1, x2, y2, kind, title) => h.push(`<line class="wv-hline" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" pointer-events="none"/><line class="wv-hit${kind === 'a' ? ' ew' : ''}" data-hit="h:${kind}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><title>${esc(title)}</title></line>`);
  const xm = (fr.x0 + fr.x1) / 2;
  switch (l.type) {
    case 'split_h': line(X(fr.x0), Y(l.z), X(fr.x1), Y(l.z), 'z', 'Ziehen: Höhe der Teilung'); txt(X(fr.x0) + 6, Y(l.z) - 6, fmtLen(l.z) + ' hoch'); break;
    case 'split_v': line(X(l.a), Y(fr.y0), X(l.a), Y(fr.y1), 'a', 'Ziehen: Lage der Teilung'); txt(X(l.a) + 6, Y(fr.y1) + 14, fmtLen(l.a - fr.x0) + ' vom Rand'); break;
    case 'diagonal': {
      const t = l.angle * Math.PI / 180, L = 70 / k;
      h.push(`<line class="wv-hline" x1="${X(l.a - Math.cos(t) * 2000)}" y1="${Y(l.z - Math.sin(t) * 2000)}" x2="${X(l.a + Math.cos(t) * 2000)}" y2="${Y(l.z + Math.sin(t) * 2000)}" pointer-events="none"/>`);
      dot(X(l.a), Y(l.z), 'pt', 'Ziehen: Linie verschieben'); dot(X(l.a + Math.cos(t) * L), Y(l.z + Math.sin(t) * L), 'angle', 'Ziehen: Winkel (Shift: 15°-Schritte)');
      txt(X(l.a) + 10, Y(l.z) + 18, `${r1(l.angle)}°`); break;
    }
    case 'rect': case 'arch': {
      h.push(`<path class="wv-sel" d="M${X(l.a)},${Y(l.z)}H${X(l.a + l.w)}V${Y(l.z + l.h)}H${X(l.a)}Z" pointer-events="none"/>`);
      dot(X(l.a + l.w), Y(l.z + l.h), 'size', 'Ziehen: Größe'); txt(X(l.a + l.w / 2), Y(l.z + l.h) - 8, `${fmtLen(l.w)} × ${fmtLen(l.h)}`, 'middle');
      if (l.z > 1) txt(X(l.a) - 6, Y(l.z) + 4, `ab ${fmtLen(l.z)}`, 'end'); break;
    }
    case 'circle': dot(X(l.a + l.r), Y(l.z), 'r', 'Ziehen: Radius'); txt(X(l.a), Y(l.z + (l.half ? 0 : 0)) + 16, `Ø ${fmtLen(2 * l.r)}`, 'middle'); break;
    case 'ombre': line(X(fr.x0), Y(l.z0), X(fr.x1), Y(l.z0), 'z0', 'Ziehen: volle Farbe bis'); line(X(fr.x0), Y(l.z1), X(fr.x1), Y(l.z1), 'z1', 'Ziehen: ausgeblendet ab');
      txt(X(fr.x0) + 6, Y(l.z0) - 6, `voll bis ${fmtLen(l.z0)}`); txt(X(fr.x0) + 6, Y(l.z1) - 6, `weg ab ${fmtLen(l.z1)}`); break;
    case 'topband': if (fr.top.length) { const top = topAt(fr, xm); line(X(fr.x0), Y(top - l.h), X(fr.x1), Y(top - l.h), 'h', 'Ziehen: Breite des Bands'); txt(X(xm), Y(top - l.h) + 16, `${fmtLen(l.h)} breit`, 'middle'); } break;
    case 'stripes': txt(X(xm), Y(fr.y1) - 8, `${fmtLen(l.w)} Streifen · ${fmtLen(l.gap)} Abstand · ziehen verschiebt`, 'middle'); break;
  }
  return h.join('');
}
function topAt(fr, a) { const t = fr.top; for (let i = 0; i < t.length - 1; i++) if (a <= t[i + 1][0]) return t[i][1] + (t[i + 1][1] - t[i][1]) * Math.max(0, Math.min(1, (a - t[i][0]) / ((t[i + 1][0] - t[i][0]) || 1))); return t.length ? t[t.length - 1][1] : 0; }

/* ---------------------------------------------------------------- pointer */
const local = e => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function onDown(e) {
  if (!view || e.button === 2) return;
  const hitEl = e.target.closest && e.target.closest('[data-hit]'), p = local(e);
  try { svg.setPointerCapture(e.pointerId); } catch (_) {}
  const hit = hitEl ? hitEl.dataset.hit : '', [t, v] = hit.split(':');
  const layer = id => view.lo.layers.find(l => l.id === id);
  if (t === 'h') { const l = layer(ui().layer); if (l) drag = { kind: v, l, start: { x: view.ix(p.x), y: view.iy(p.y) }, orig: Object.assign({}, l), moved: false, sx: p.x, sy: p.y }; return; }
  if (t === 'item') {
    const it = proj().items.find(i => i.id === v); if (!it) return;
    if (!(ui().sel && ui().sel.t === 'item' && ui().sel.id === v)) app().select({ t: 'item', id: v }, { keepTab: true });
    const w = G.build(proj().room).walls[view.fr.wall], a = (it.x - w.x1) * w.ux + (it.y - w.y1) * w.uy;
    drag = { kind: 'item', it, w, start: { x: view.ix(p.x), y: view.iy(p.y) }, orig: { a, z: it.z }, moved: false, sx: p.x, sy: p.y };
    return;
  }
  if (t === 'layer') {
    const l = layer(v); if (!l) return;
    if (ui().brush) { l.paint = RP.project.normPaint(Object.assign({}, ui().active, { finish: l.paint.finish })); app().commit(); RP.view3d.schedule(); render(); RP.panels.render(); return; }
    if (ui().layer !== v) { ui().layer = v; RP.panels.render(); render(); }
    drag = { kind: 'move', l, start: { x: view.ix(p.x), y: view.iy(p.y) }, orig: Object.assign({}, l), moved: false, sx: p.x, sy: p.y };
    return;
  }
  if (t === 'base' && ui().brush) { if (app().paintSurface(view.id, ui().active)) { app().commit(); RP.view3d.schedule(); render(); RP.panels.render(); } return; }
  if (ui().layer) { ui().layer = null; RP.panels.render(); render(); }
}
function onMove(e) {
  if (!drag || !view) return;
  const p = local(e); if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 3) return; drag.moved = true;
  const x = view.ix(p.x), y = view.iy(p.y), dx = x - drag.start.x, dy = y - drag.start.y, l = drag.l, o = drag.orig, fr = view.fr;
  const T = targets(fr, furnitureOn(fr)), sx = v => snapV(v, T.xs, 'x'), sy = v => snapV(v, T.ys, 'y');
  if (drag.kind === 'item') {
    const it = drag.it, w = drag.w, others = wallItems(fr).filter(o2 => o2.it.id !== it.id);
    const xs = T.xs.concat(...others.map(o2 => [o2.a0, o2.a1, (o2.a0 + o2.a1) / 2])), ys = T.ys.concat(...others.map(o2 => [o2.z0, o2.z1]));
    let a = drag.orig.a + dx, z = drag.orig.z + dy;
    const ca = snapV(a, xs, 'x'), cl = snapV(a - it.w / 2, xs, 'x') + it.w / 2, cr = snapV(a + it.w / 2, xs, 'x') - it.w / 2;
    a = [ca, cl, cr].sort((p1, p2) => Math.abs(p1 - a) - Math.abs(p2 - a))[0];
    const zm = snapV(z + it.h / 2, ys.concat([150]), 'y') - it.h / 2, zb = snapV(z, ys, 'y');
    z = Math.abs(zm - z) <= Math.abs(zb - z) ? zm : zb;
    a = Math.max(it.w / 2, Math.min(w.len - it.w / 2, a)); z = Math.max(0, r1(z));
    const off = it.d / 2 + 0.5; it.x = r1(w.x1 + w.ux * a + w.nx * off); it.y = r1(w.y1 + w.uy * a + w.ny * off); it.z = z;
    render(); RP.view3d.schedule(); RP.plan.render(); RP.panels.syncInspector(); return;
  }
  switch (drag.kind) {
    case 'z': l.z = sy(y); break;
    case 'a': l.a = sx(x); break;
    case 'z0': l.z0 = sy(y); break;
    case 'z1': l.z1 = sy(y); break;
    case 'h': l.h = Math.max(1, r1(topAt(fr, (fr.x0 + fr.x1) / 2) - sy(y))); break;
    case 'r': l.r = Math.max(1, r1(Math.hypot(x - l.a, y - l.z))); guide = null; break;
    case 'size': l.w = Math.max(5, r1(sx(x) - l.a)); l.h = Math.max(5, r1(sy(y) - l.z)); break;
    case 'pt': l.a = sx(o.a + dx); l.z = sy(o.z + dy); break;
    case 'angle': { let a = U.deg(Math.atan2(y - l.z, x - l.a)); a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a); l.angle = a; guide = null; break; }
    case 'move':
      if (l.type === 'split_h') l.z = sy(o.z + dy);
      else if (l.type === 'split_v') l.a = sx(o.a + dx);
      else if (l.type === 'stripes') { const t = l.angle * Math.PI / 180; l.offset = r1(o.offset + (-Math.sin(t) * dx + Math.cos(t) * dy)); guide = null; }
      else if (l.type === 'ombre') { l.z0 = sy(o.z0 + dy); l.z1 = r1(o.z1 + (l.z0 - o.z0)); }
      else if ('a' in l && 'z' in l) {
        // snap the left edge, the centre or the right edge, whichever is closest to a target
        const w = l.type === 'circle' ? 0 : (l.w || 0), na = o.a + dx;
        const cands = [na, na + w / 2, na + w].map((v, i) => ({ v: sx(v), d: guide ? Math.abs(guide.v - v) : Infinity, off: [0, w / 2, w][i], g: guide }));
        const best = cands.filter(c => c.g).sort((p1, p2) => p1.d - p2.d)[0];
        l.a = best ? r1(best.v - best.off) : r1(Math.round(na / (ui().snap || 5)) * (ui().snap || 5));
        const gx = best ? best.g : null; l.z = sy(o.z + dy); if (!guide && gx) guide = gx;
      }
      break;
  }
  Object.assign(l, D.normLayer(l));
  render(); RP.view3d.schedule(); RP.panels.syncInspector();
}
function onUp() { if (!drag) return; const moved = drag.moved; drag = null; guide = null; if (moved) { app().commit(); RP.panels.render(); } render(); }

function init() {
  svg = document.getElementById('wallsvg'); box = document.getElementById('wallBox'); if (!svg) return;
  svg.addEventListener('pointerdown', onDown); svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp); svg.addEventListener('pointercancel', onUp);
  new ResizeObserver(() => render()).observe(box);
  app().onAction('wvPrev', () => step(-1)); app().onAction('wvNext', () => step(1));
  app().onAction('gallery', () => {
    const P = proj(), id = surfaceId(), fr = D.frame(P, G.build(P.room), id); if (!fr || fr.kind !== 'wall') return;
    const arts = wallItems(fr).filter(w => buildOf(w.it) === 'art').map(w => ({ id: w.it.id, w: w.it.w, h: w.it.h, a: (w.a0 + w.a1) / 2 })).sort((p1, p2) => p1.a - p2.a);
    if (!arts.length) { app().toast('An dieser Wand hängen noch keine Bilder. Füge sie im Möbel-Tab unter Deko hinzu.'); return; }
    const w = G.build(P.room).walls[fr.wall];
    RP.decor.gallery(arts, fr, furnitureOn(fr)).forEach(pos => { const it = P.items.find(i => i.id === pos.id), off = it.d / 2 + 0.5; it.x = r1(w.x1 + w.ux * pos.a + w.nx * off); it.y = r1(w.y1 + w.uy * pos.a + w.ny * off); it.z = r1(pos.z); });
    app().commit(); render(); RP.view3d.schedule(); RP.plan.render(); app().toast(`${arts.length} Bilder angeordnet`);
  });
}
function step(d) {
  const list = allSurfaces(), i = list.indexOf(surfaceId()), id = list[(i + d + list.length) % list.length], [k, v] = id.split(':');
  ui().layer = null; app().select(k === 'wall' ? { t: 'wall', id: +v } : k === 'slope' ? { t: 'slope', id: v } : { t: 'surface', id }, { keepTab: true }); render();
}

RP.wallview = { init, render, surfaceId, wallItems };
})(window);
