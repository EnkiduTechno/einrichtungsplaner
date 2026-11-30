/* The 2D floor plan: drawing, dragging, resizing, editing walls and custom shapes, drawing a room, north arrow, image export. */
(function (root) {
'use strict';
const RP = root.RP;
const U = RP.util, G = RP.geom;
const { r1, clamp, esc, fmtLen } = U;

let planEl, boxEl;
const VIEW = { x: -60, y: -60, k: 1.2 };
let drag = null, pinch = null;
const pointers = new Map();
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
const geo = () => G.build(proj().room);
const snap = v => Math.round(v / ui().snap) * ui().snap;
const toWorld = p => ({ x: p.x / VIEW.k + VIEW.x, y: p.y / VIEW.k + VIEW.y });
const local = e => { const r = planEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const NORTH = { x: () => boxEl.clientWidth - 36, y: () => 36, r: 19 };

function fit() {
  if (!boxEl) return;
  const g = geo(), W = boxEl.clientWidth || 600, H = boxEl.clientHeight || 400, pad = clamp(Math.min(W, H) * 0.1, 34, 64);
  const bw = Math.max(50, g.bbox.x1 - g.bbox.x0), bh = Math.max(50, g.bbox.y1 - g.bbox.y0);
  VIEW.k = clamp(Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh), 0.08, 10);
  VIEW.x = g.bbox.x0 - (W / VIEW.k - bw) / 2; VIEW.y = g.bbox.y0 - (H / VIEW.k - bh) / 2;
}
function zoomAt(px, py, f) { const k2 = clamp(VIEW.k * f, 0.08, 12), wx = px / VIEW.k + VIEW.x, wy = py / VIEW.k + VIEW.y; VIEW.k = k2; VIEW.x = wx - px / k2; VIEW.y = wy - py / k2; render(); }

/* light colour of a lamp as a CSS colour, for the plan symbol */
function lampCss(it) {
  const c = RP.lightmodel.lampColor(it), m = Math.max(...c) || 1;
  return RP.color.linearToHex(c.map(v => v / m));
}

/* ---------------------------------------------------------------- drawing */
function render() {
  if (!planEl) return;
  const W = boxEl.clientWidth, H = boxEl.clientHeight; if (!W || !H) return;
  const P = proj(), u = ui(), g = geo(), sel = u.sel;
  planEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const k = VIEW.k, X = x => (x - VIEW.x) * k, Y = y => (y - VIEW.y) * k;
  const pt = p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1);
  const path = pts => 'M' + pts.map(pt).join('L') + 'Z';
  const o = [], late = [];
  o.push('<defs>', '<pattern id="hatchGlass" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="6" height="6" style="fill:var(--glass);fill-opacity:.12"/><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--glass);stroke-opacity:.5;stroke-width:1.5"/></pattern>');
  g.slopes.forEach((si, i) => { const w = si.w; o.push(`<linearGradient id="sg${i}" gradientUnits="userSpaceOnUse" x1="${X(w.x1)}" y1="${Y(w.y1)}" x2="${X(w.x1 + w.nx * si.run)}" y2="${Y(w.y1 + w.ny * si.run)}"><stop offset="0" style="stop-color:var(--slope);stop-opacity:.36"/><stop offset="1" style="stop-color:var(--slope);stop-opacity:.04"/></linearGradient>`); });
  o.push(`<clipPath id="rc"><path d="${path(g.pts)}"/></clipPath></defs>`);
  const wx0 = VIEW.x, wy0 = VIEW.y, wx1 = VIEW.x + W / k, wy1 = VIEW.y + H / k;
  const grid = step => { let d = ''; for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) d += `M${X(x).toFixed(1)} 0V${H}`; for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) d += `M0 ${Y(y).toFixed(1)}H${W}`; return d; };
  if (10 * k >= 12) o.push(`<path class="g1" d="${grid(10)}"/>`);
  if (50 * k >= 12) o.push(`<path class="g2" d="${grid(50)}"/>`);
  o.push(`<path class="g3" d="${grid(100)}"/>`);
  o.push(`<path class="floor" d="${path(g.pts)}"/>`);
  P.room.openings.forEach(op => {
    if (!['window', 'bay', 'niche'].includes(op.type) || op.depth < 3) return;
    const poly = G.recessPoly(g, op); if (!poly) return;
    o.push(`<g class="open${sel && sel.t === 'open' && sel.id === op.id ? ' sel' : ''}" data-hit="open:${esc(op.id)}"><path class="recess" d="${path(poly)}"/></g>`);
  });
  // daylight map under everything else
  if (u.lightmap) {
    const cells = mapCells(P, g, u.lightmap), col = u.lightmap === 'hours' ? hoursColor : luxColor;
    o.push(cells.map(c => `<rect class="lmcell" x="${X(c.x - c.s / 2).toFixed(1)}" y="${Y(c.y - c.s / 2).toFixed(1)}" width="${(c.s * k + 0.6).toFixed(1)}" height="${(c.s * k + 0.6).toFixed(1)}" style="fill:${col(c.v)};fill-opacity:.62"/>`).join(''));
  }
  // slopes
  g.slopes.forEach((si, idx) => {
    const w = si.w, a0 = -si.extA, a1 = w.len + si.extB, at = (a, t) => [w.x1 + w.ux * a + w.nx * t, w.y1 + w.uy * a + w.ny * t];
    o.push(`<path d="${path([at(a0, 0), at(a1, 0), at(a1, si.run), at(a0, si.run)])}" style="fill:url(#sg${idx})" clip-path="url(#rc)" pointer-events="none"/>`);
    if (si.k > 0) {
      const every = Math.max(1, Math.ceil(52 / ((25 / si.k) * k)));
      for (let z = Math.ceil((si.knee + 0.01) / 25) * 25; z < g.flat - 0.01; z += 25) {
        const t = (z - si.knee) / si.k, p0 = at(a0, t), p1 = at(a1, t);
        o.push(`<line class="contour" x1="${X(p0[0])}" y1="${Y(p0[1])}" x2="${X(p1[0])}" y2="${Y(p1[1])}" clip-path="url(#rc)"/>`);
        if (Math.round(z / 25) % every === 0) { const lp = at(a0 + (a1 - a0) * 0.05, t); if (G.pip(lp[0], lp[1], g.pts)) late.push(`<text class="slopetxt halo" x="${X(lp[0])}" y="${Y(lp[1]) - 3}" text-anchor="middle" pointer-events="none">${esc(fmtLen(z))}</text>`); }
      }
    }
    const b0 = at(a0, si.run), b1 = at(a1, si.run);
    o.push(`<line class="breakline" x1="${X(b0[0])}" y1="${Y(b0[1])}" x2="${X(b1[0])}" y2="${Y(b1[1])}" clip-path="url(#rc)"/>`);
    const cp = at(a0 + (a1 - a0) * 0.3, Math.min(si.run * 0.75, Math.max(60, 100 / k))), label = `Schräge ab ${fmtLen(si.knee)} · ${Math.round(U.deg(Math.atan(si.k)))}°`;
    const tw = label.length * 6.4 + 12, isSel = sel && sel.t === 'slope' && sel.id === si.id;
    late.push(`<g class="chipbox${isSel ? ' sel' : ''}" data-hit="slope:${esc(si.id)}" transform="translate(${X(cp[0]).toFixed(1)},${Y(cp[1]).toFixed(1)})"><rect x="${-tw / 2}" y="-9" width="${tw}" height="18" rx="9"/><text x="0" y="4" text-anchor="middle">${esc(label)}</text></g>`);
  });
  // items, from the floor up; lamps last
  const rank = it => it.kind === 'lamp' ? 9 : it.h <= 2 ? 0 : 1 + it.z / 1000;
  P.items.slice().sort((a, b) => rank(a) - rank(b)).forEach(it => {
    const isSel = sel && sel.t === 'item' && sel.id === it.id;
    const cls = ['it', it.kind, it.h <= 2 ? 'flat' : '', it.locked ? 'locked' : '', isSel ? 'sel' : '', it.kind === 'lamp' && !it.on ? 'off' : ''].join(' ');
    let s = `<g class="${esc(cls)}" data-hit="item:${esc(it.id)}">`;
    if (it.kind === 'lamp') {
      const cx = X(it.x), cy = Y(it.y), r = Math.max(6, Math.min(14, (it.model === 'lamp_strip' ? 8 : it.w / 2) * k)), lc = lampCss(it);
      if (it.model === 'lamp_strip') { G.itemPolys(it).forEach(p => { s += `<path class="body" d="${path(p)}" style="fill:${lc}"/>`; }); }
      else {
        if (it.on) s += `<circle class="lampglow" cx="${cx}" cy="${cy}" r="${r * 2.1}" style="fill:${lc};fill-opacity:.28"/>`;
        s += `<circle class="body" cx="${cx}" cy="${cy}" r="${r}" style="fill:${lc}"/>`;
        s += `<path d="M${cx - r * 0.5},${cy - r * 0.5}L${cx + r * 0.5},${cy + r * 0.5}M${cx + r * 0.5},${cy - r * 0.5}L${cx - r * 0.5},${cy + r * 0.5}" style="stroke:var(--ink);stroke-width:1.2" pointer-events="none"/>`;
      }
    } else G.itemPolys(it).forEach(p => { s += `<path class="body" d="${path(p)}" style="fill:${esc(it.color)}"/>`; });
    if (it.model === 'pax' && it.pax && it.pax.front === 'hinged') RP.pax.doors(it.pax).forEach(d => {
      const W = RP.pax.width(it.pax), hx = -W / 2 + d.x0 + (d.hinge === 'left' ? 0 : d.w), dir = d.hinge === 'left' ? 1 : -1, y0 = it.d / 2;
      let arc = ''; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI / 2, q = G.toWorld(it, hx + dir * d.w * Math.cos(a), y0 + d.w * Math.sin(a)); arc += (k ? 'L' : 'M') + pt(q); }
      s += `<path class="doorarc" d="${arc}" pointer-events="none"/>`;
    });
    const minSide = Math.min(it.w, it.d) * k, maxSide = Math.max(it.w, it.d) * k;
    if (it.kind !== 'lamp' && minSide > 18 && it.name.length * 6 < maxSide && !isSel) {
      const dark = RP.color.lrv(it.color) < 30;
      s += `<text class="itlabel" x="${X(it.x)}" y="${Y(it.y) + 4}" text-anchor="middle"${dark ? ' style="fill:#f4f4f2"' : ''}>${esc(it.name)}</text>`;
    }
    if (isSel) s += `<text class="itlabel halo" x="${X(it.x)}" y="${Y(it.y) - (it.kind === 'lamp' ? 22 : G.itemRadius(it) * k + 10)}" text-anchor="middle">${esc(it.name)}${it.locked ? ' · gesperrt' : ''}</text>`;
    o.push(s + '</g>');
  });
  // planning checks: red outlines and the space that is missing
  if (u.layers.checks !== false && P.items.length) RP.checks.run(P, g).forEach(f => {
    if (f.kind === 'slope' || f.kind === 'tip') { const it2 = P.items.find(i => i.id === f.id); if (it2) G.itemPolys(it2).forEach(p => o.push(`<path class="chk-item" d="${path(p)}" pointer-events="none"/>`)); }
    [f.zone, f.zone2].filter(Boolean).forEach(z => o.push(`<path class="chk-zone" d="${path(z)}" pointer-events="none"/>`));
  });
  // walls with their paint on the inside
  g.walls.forEach(w => {
    const isSel = sel && ((sel.t === 'wall' && sel.id === w.i) || (sel.t === 'surface' && sel.id === 'wall:' + w.i));
    const off = 5.5 / k, paint = P.room.walls[w.i].paint.hex;
    o.push(`<line class="paint" x1="${X(w.x1 + w.nx * off)}" y1="${Y(w.y1 + w.ny * off)}" x2="${X(w.x2 + w.nx * off)}" y2="${Y(w.y2 + w.ny * off)}" style="stroke:${esc(paint)}" clip-path="url(#rc)"/>`);
    o.push(`<line class="wall${isSel ? ' sel' : ''}" x1="${X(w.x1)}" y1="${Y(w.y1)}" x2="${X(w.x2)}" y2="${Y(w.y2)}"/><line class="whit" data-hit="wall:${w.i}" x1="${X(w.x1)}" y1="${Y(w.y1)}" x2="${X(w.x2)}" y2="${Y(w.y2)}"/>`);
  });
  // openings
  P.room.openings.forEach(op => {
    const isSel = sel && sel.t === 'open' && sel.id === op.id;
    let s = `<g class="open${isSel ? ' sel' : ''}" data-hit="open:${esc(op.id)}">`;
    if (op.type === 'roof') {
      const ng = G.roofNiche(g, op); if (!ng) return; const w = ng.w, at = (a, t) => [w.x1 + w.ux * a + w.nx * t, w.y1 + w.uy * a + w.ny * t];
      const outline = [at(ng.a0, Math.min(0, ng.W0[0])), at(ng.a1, Math.min(0, ng.W0[0])), at(ng.a1, ng.T[0]), at(ng.a0, ng.T[0])];
      ng.parts.forEach(p => { if (p.type === 'win') s += `<path class="glass" d="${path([at(p.a0, ng.W0[0]), at(p.a1, ng.W0[0]), at(p.a1, ng.W1[0]), at(p.a0, ng.W1[0])])}" style="fill:url(#hatchGlass)" pointer-events="none"/>`; });
      s += `<path class="niche" d="${path(outline)}" pointer-events="none"/><path class="ohit" d="${path(outline)}"/>`;
      const c = at((ng.a0 + ng.a1) / 2, ng.T[0] + 14);
      s += `<text class="halo" x="${X(c[0])}" y="${Y(c[1]) + 4}" text-anchor="middle" style="fill:var(--glass)" pointer-events="none">${esc(op.label || (op.count > 1 ? op.count + ' Dachfenster' : 'Dachfenster'))}</text>`;
    } else if (op.type === 'skylight') {
      const hw = op.width / 2, hl = op.length / 2, poly = [[op.x - hw, op.y - hl], [op.x + hw, op.y - hl], [op.x + hw, op.y + hl], [op.x - hw, op.y + hl]];
      s += `<path class="glass" d="${path(poly)}" style="fill:url(#hatchGlass);stroke-dasharray:6 3"/>`;
    } else {
      const w = g.walls[op.wall]; if (!w) return;
      const a0 = clamp(op.offset, 0, w.len), a1 = clamp(op.offset + op.width, 0, w.len), at = a => [w.x1 + w.ux * a, w.y1 + w.uy * a], A = at(a0), B = at(a1);
      const line = (cls, p, q, extra) => `<line class="${cls}" x1="${X(p[0])}" y1="${Y(p[1])}" x2="${X(q[0])}" y2="${Y(q[1])}"${extra || ''}/>`;
      if (op.type === 'door' || op.type === 'openwall') {
        s += line('doorgap', A, B);
        if (op.type === 'door' && op.style === 'sliding') {
          const off = 5 / k, mid = (a0 + a1) / 2;
          s += line('doorleaf', [at(a0)[0] + w.nx * off, at(a0)[1] + w.ny * off], [at(mid + 6)[0] + w.nx * off, at(mid + 6)[1] + w.ny * off]);
          s += line('doorleaf', [at(mid - 6)[0] + w.nx * off * 2.2, at(mid - 6)[1] + w.ny * off * 2.2], [at(a1)[0] + w.nx * off * 2.2, at(a1)[1] + w.ny * off * 2.2]);
        } else if (op.type === 'door') {
          const dir = op.swing === 'out' ? -1 : 1, nx = w.nx * dir, ny = w.ny * dir;
          const leaf = (hinge, other) => {
            const wd = Math.hypot(other[0] - hinge[0], other[1] - hinge[1]) || 1, ux = (other[0] - hinge[0]) / wd, uy = (other[1] - hinge[1]) / wd;
            let d = ''; for (let i = 0; i <= 16; i++) { const t = i / 16 * Math.PI / 2; d += (i ? 'L' : 'M') + pt([hinge[0] + wd * (Math.cos(t) * ux + Math.sin(t) * nx), hinge[1] + wd * (Math.cos(t) * uy + Math.sin(t) * ny)]); }
            return line('doorleaf', hinge, [hinge[0] + nx * wd, hinge[1] + ny * wd]) + `<path class="doorarc" d="${d}"/>`;
          };
          if (op.style === 'double') { const Mid = at((a0 + a1) / 2); s += leaf(A, Mid) + leaf(B, Mid); }
          else s += op.hinge === 'right' ? leaf(B, A) : leaf(A, B);
        } else s += line('doorarc', A, B, ' style="stroke-width:3"');
      } else if (op.depth >= 3) { const poly = G.recessPoly(g, op); s += line('doorgap', A, B); s += line(op.type === 'niche' ? 'wall' : 'glassline', poly[3], poly[2]); }
      else s += line('glassline', A, B);
      s += line('ohit', A, B);
    }
    o.push(s + '</g>');
  });
  o.push(...late);
  // wall labels
  g.walls.forEach(w => {
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, px = X(mx) - w.nx * 20, py = Y(my) - w.ny * 20;
    if (w.len * k < 34) return;
    const isSel = sel && ((sel.t === 'wall' && sel.id === w.i) || (sel.t === 'surface' && sel.id === 'wall:' + w.i)), txt = `${w.letter} ${fmtLen(w.len)}`, tw = txt.length * 6.6 + 12;
    o.push(`<g class="wpill${isSel ? ' sel' : ''}" data-hit="wall:${w.i}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})"><rect x="${-tw / 2}" y="-9" width="${tw}" height="18" rx="4"/><text x="0" y="4" text-anchor="middle">${esc(txt)}</text></g>`);
  });
  // sun direction
  const day = RP.lightmodel.daylightFor(P);
  if (day.el > 0) {
    const d = RP.sun.planDir(day.az, P.light.north), cx = (g.bbox.x0 + g.bbox.x1) / 2, cy = (g.bbox.y0 + g.bbox.y1) / 2, R = Math.hypot(g.bbox.x1 - g.bbox.x0, g.bbox.y1 - g.bbox.y0) / 2 + 45 / k;
    const sx = X(cx + d[0] * R), sy = Y(cy + d[1] * R), ex = X(cx + d[0] * (R - 60 / k)), ey = Y(cy + d[1] * (R - 60 / k));
    o.push(`<g pointer-events="none"><line class="sunray" x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}"/><circle class="sundot" cx="${sx}" cy="${sy}" r="8"/><text class="suntxt halo" x="${sx}" y="${sy - 13}" text-anchor="middle">Sonne ${Math.round(day.el)}°</text></g>`);
  }
  // selection: distances, rotate, resize, shape corners
  const it = app().selectedItem();
  if (it) {
    if (u.layers.dims && it.kind !== 'lamp') {
      const cs = G.itemPoints(it), xs = cs.map(c => c[0]), ys = cs.map(c => c[1]), minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      [[maxX, it.y, 1, 0], [minX, it.y, -1, 0], [it.x, maxY, 0, 1], [it.x, minY, 0, -1]].forEach(([sx, sy, dx, dy]) => {
        const h = G.rayHit(g, sx - dx * 0.02, sy - dy * 0.02, dx, dy); if (!isFinite(h.d)) return; const d = Math.max(0, h.d - 0.02), ex = sx + dx * d, ey = sy + dy * d;
        o.push(`<g pointer-events="none"><line class="dim" x1="${X(sx)}" y1="${Y(sy)}" x2="${X(ex)}" y2="${Y(ey)}"/><line class="dim" x1="${X(ex) - dy * 5}" y1="${Y(ey) - dx * 5}" x2="${X(ex) + dy * 5}" y2="${Y(ey) + dx * 5}"/>${d * k > 30 ? `<text class="dimtxt halo" x="${(X(sx) + X(ex)) / 2 + (dy ? 6 : 0)}" y="${(Y(sy) + Y(ey)) / 2 + (dx ? -5 : 4)}" text-anchor="${dy ? 'start' : 'middle'}">${esc(fmtLen(d))}</text>` : ''}</g>`);
      });
    }
    if (!it.locked) {
      const f = U.fwd(it.rot), R = Math.max(it.w, it.d) / 2 * k + 26, hx = X(it.x) + f[0] * R, hy = Y(it.y) + f[1] * R;
      o.push(`<line class="rotline" x1="${X(it.x)}" y1="${Y(it.y)}" x2="${hx}" y2="${hy}"/><circle class="rot" data-hit="rot:${esc(it.id)}" cx="${hx}" cy="${hy}" r="7"><title>Ziehen zum Drehen (Shift: 15°-Schritte). Der Strich zeigt nach vorn.</title></circle>`);
      if (it.shape === 'poly') {
        const pts = it.points.map(([a, b]) => G.toWorld(it, a, b));
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; o.push(`<circle class="vmid" data-hit="vmid:${esc(it.id)}:${i}" cx="${X((p[0] + q[0]) / 2)}" cy="${Y((p[1] + q[1]) / 2)}" r="4.5"><title>Ziehen fügt eine Ecke hinzu</title></circle>`); });
        pts.forEach((p, i) => o.push(`<circle class="vtx" data-hit="vtx:${esc(it.id)}:${i}" cx="${X(p[0])}" cy="${Y(p[1])}" r="6"><title>Ziehen verschiebt · Alt-Klick entfernt</title></circle>`));
      } else if (it.kind === 'furniture' || it.model === 'lamp_strip') {
        const c = G.toWorld(it, it.w / 2, it.d / 2);
        o.push(`<rect class="size" data-hit="size:${esc(it.id)}" x="${X(c[0]) - 5.5}" y="${Y(c[1]) - 5.5}" width="11" height="11" rx="2"><title>Ziehen ändert die Größe</title></rect>`);
      }
    }
  }
  // room corners, while the Room tab is open
  if (u.tab === 'room' && !u.draw) {
    g.walls.forEach(w => { if (w.len * k > 60) o.push(`<g data-hit="cmid:${w.i}" style="cursor:copy"><circle class="vmid" cx="${X(w.x1 + w.ux * w.len * 0.82)}" cy="${Y(w.y1 + w.uy * w.len * 0.82)}" r="7"/><text x="${X(w.x1 + w.ux * w.len * 0.82)}" y="${Y(w.y1 + w.uy * w.len * 0.82) + 4}" text-anchor="middle" style="fill:var(--sheet);font-weight:700" pointer-events="none">+</text><title>Hier eine Ecke einfügen</title></g>`); });
    g.pts.forEach((p, i) => { const isSel = sel && sel.t === 'corner' && sel.id === i; o.push(`<circle class="vtx" data-hit="corner:${i}" cx="${X(p[0])}" cy="${Y(p[1])}" r="${isSel ? 8 : 6}"${isSel ? ' style="fill:var(--ink)"' : ''}><title>Ziehen verschiebt diese Ecke</title></circle>`); });
  }
  if (u.draw) {
    const pts = u.draw.pts.slice(); if (u.draw.hover) pts.push(u.draw.hover);
    if (pts.length > 1) o.push(`<path class="drawline" d="M${pts.map(pt).join('L')}"/>`);
    u.draw.pts.forEach((p, i) => o.push(`<circle class="drawpt" cx="${X(p[0])}" cy="${Y(p[1])}" r="${i === 0 ? 8 : 5}"/>`));
    if (u.draw.hover && u.draw.pts.length) { const a = u.draw.pts[u.draw.pts.length - 1], b = u.draw.hover; o.push(`<text class="dimtxt halo" x="${(X(a[0]) + X(b[0])) / 2 + 8}" y="${(Y(a[1]) + Y(b[1])) / 2 - 6}">${esc(fmtLen(Math.hypot(b[0] - a[0], b[1] - a[1])))}</text>`); }
  }
  // north arrow (drag to turn)
  const nx = NORTH.x(), ny = NORTH.y(), nr = NORTH.r, na = P.light.north * Math.PI / 180, tip = [nx + Math.sin(na) * (nr - 3), ny - Math.cos(na) * (nr - 3)], bl = [nx + Math.sin(na + 2.6) * (nr - 8), ny - Math.cos(na + 2.6) * (nr - 8)], br = [nx + Math.sin(na - 2.6) * (nr - 8), ny - Math.cos(na - 2.6) * (nr - 8)];
  o.push(`<g class="north" data-hit="north"><circle cx="${nx}" cy="${ny}" r="${nr}"/><path d="M${tip}L${bl}L${nx},${ny}L${br}Z"/><text x="${nx + Math.sin(na) * (nr + 9)}" y="${ny - Math.cos(na) * (nr + 9) + 4}" text-anchor="middle">N</text><title>Norden: ziehen zum Drehen</title></g>`);
  planEl.innerHTML = o.join('');
  planEl.classList.toggle('drawing', !!u.draw);
  legend();
}

/* ---------------------------------------------------------------- daylight map */
const LUX = [[0, '#20283a'], [50, '#33506e'], [200, '#4f7f8c'], [500, '#8fb07a'], [1500, '#e3cf62'], [5000, '#f6e8a8'], [20000, '#fffdf2']];
const HRS = [[0, '#20283a'], [1, '#3f6380'], [2, '#6e9a83'], [4, '#c9c066'], [6, '#f0d36a'], [9, '#fff3c4']];
function ramp(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i], t = (v - a) / (b - a); return RP.color.srgbToHex(RP.color.hexToSrgb(ca).map((x, j) => x + (RP.color.hexToSrgb(cb)[j] - x) * t)); }
  return stops[stops.length - 1][1];
}
const luxColor = v => ramp(LUX, v), hoursColor = v => ramp(HRS, v);
let mapCache = { key: '', cells: [] };
function mapCells(P, g, mode) {
  const key = mode + JSON.stringify([P.room, mode === 'hours' ? Object.assign({}, P.light, { time: 0 }) : P.light, P.items.filter(i => i.model === 'curtain').map(i => [i.x, i.y, i.w, i.opts])]);
  if (mapCache.key !== key) { const area = (g.bbox.x1 - g.bbox.x0) * (g.bbox.y1 - g.bbox.y0); mapCache = { key, cells: RP.lightmap.grid(P, g, mode, Math.max(15, Math.round(Math.sqrt(area / (mode === 'hours' ? 500 : 1500))))) }; }
  return mapCache.cells;
}
function legend() {
  const el = document.getElementById('mapLegend'), m = ui().lightmap; if (!el) return;
  el.hidden = !m; if (!m) return;
  const stops = m === 'hours' ? HRS : LUX;
  el.innerHTML = `<b>${m === 'hours' ? 'Sonnenstunden am ' + esc(proj().light.date.split('-').reverse().join('.')) : 'Tageslicht jetzt (lx, 75 cm hoch)'}</b><div class="bar">${stops.map(s2 => `<i style="background:${s2[1]}"></i>`).join('')}</div><div class="ticks">${stops.map(s2 => `<span>${m === 'hours' ? s2[0] + ' h' : s2[0] >= 1000 ? s2[0] / 1000 + 'k' : s2[0]}</span>`).join('')}</div><span>Ohne Schatten von Möbeln und Laibungen.</span>`;
}

/* ---------------------------------------------------------------- editing the room outline */
function insertCorner(i, p) {
  const room = proj().room;
  room.points.splice(i + 1, 0, [r1(p[0]), r1(p[1])]);
  room.walls.splice(i + 1, 0, { paint: Object.assign({}, room.walls[i].paint) });
  const len = Math.hypot(p[0] - room.points[i][0], p[1] - room.points[i][1]);
  room.openings.forEach(o => { if (o.wall > i) o.wall++; else if (o.wall === i && o.offset >= len) { o.wall = i + 1; o.offset = r1(o.offset - len); } });
  room.slopes.forEach(s => { if (s.wall > i) s.wall++; });
}
function removeCorner(i) {
  const room = proj().room; if (room.points.length <= 3) { app().toast('Ein Raum braucht mindestens 3 Wände.'); return false; }
  const n = room.points.length, prev = (i + n - 1) % n;
  room.points.splice(i, 1); room.walls.splice(i, 1);
  const map = w => { if (w === i) return prev > i ? prev - 1 : prev; return w > i ? w - 1 : w; };
  room.openings.forEach(o => { o.wall = map(o.wall); });
  room.slopes.forEach(s => { s.wall = map(s.wall); });
  return true;
}
function startDraw() {
  ui().draw = { pts: [], hover: null }; app().select(null, { keepTab: true });
  if (ui().mode === '3d') app().setMode('split');
  const bar = app().$('#drawbar'); bar.hidden = false;
  bar.innerHTML = `<span>Klicke für jede Ecke. Klick auf die erste Ecke schließt den Raum.</span><button class="btn small" data-act="drawUndo">Ecke zurück</button><button class="btn small" data-act="drawDone">Fertig</button><button class="btn small" data-act="drawCancel">Abbrechen</button>`;
  render();
}
function endDraw(apply) {
  const d = ui().draw; if (!d) return;
  if (apply) {
    if (d.pts.length < 3) { app().toast('Setze mindestens 3 Ecken.'); return; }
    if (G.selfIntersects(d.pts)) { app().toast('Die Wände kreuzen sich. Nimm eine Ecke zurück und versuch es noch mal.'); return; }
    const room = proj().room, paint = room.walls[0].paint;
    room.points = d.pts.map(p => [r1(p[0]), r1(p[1])]); room.walls = room.points.map(() => ({ paint: Object.assign({}, paint) })); room.slopes = []; room.openings = [];
  }
  ui().draw = null; app().$('#drawbar').hidden = true;
  if (apply) { app().commit(); fit(); ui().tab = 'room'; }
  app().renderAll();
}
function snapAngle(from, p, free) {
  if (!from || free) return [snap(p[0]), snap(p[1])];
  const dx = p[0] - from[0], dy = p[1] - from[1], len = snap(Math.hypot(dx, dy)), a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return [r1(from[0] + Math.cos(a) * len), r1(from[1] + Math.sin(a) * len)];
}
function drawKey(e) {
  if (!ui().draw) return false;
  if (e.key === 'Escape') { endDraw(false); return true; }
  if (e.key === 'Enter') { endDraw(true); return true; }
  if (e.key === 'Backspace') { e.preventDefault(); ui().draw.pts.pop(); render(); return true; }
  return false;
}

/* ---------------------------------------------------------------- pointer handling */
function onDown(e) {
  if (e.button === 2) return;
  const p = local(e), w = toWorld(p); pointers.set(e.pointerId, p);
  try { planEl.setPointerCapture(e.pointerId); } catch (_) {}
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: VIEW.k, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: VIEW.x, vy: VIEW.y }; drag = null; return; }
  const u = ui(), P = proj();
  if (u.draw) { drag = { type: 'pan', sx: p.x, sy: p.y, vx: VIEW.x, vy: VIEW.y, moved: false, draw: true, shift: e.shiftKey }; return; }
  const hit = e.target.closest && e.target.closest('[data-hit]');
  const pan = extra => Object.assign({ type: 'pan', sx: p.x, sy: p.y, vx: VIEW.x, vy: VIEW.y, moved: false }, extra);
  if (!hit) { drag = pan(); return; }
  const [t, id, idx] = hit.dataset.hit.split(':');
  if (u.brush && (t === 'wall' || t === 'item')) { drag = pan({ paint: t === 'wall' ? { surface: 'wall:' + id } : { item: id } }); return; }
  if (t === 'north') { drag = { type: 'north', sx: p.x, sy: p.y, moved: false }; return; }
  if (t === 'item') {
    const it = P.items.find(i => i.id === id); if (!it) return;
    if (!(u.sel && u.sel.t === 'item' && u.sel.id === id)) app().select({ t: 'item', id }, { keepTab: true });
    drag = it.locked ? pan({ keep: true }) : { type: 'move', id, dx: w.x - it.x, dy: w.y - it.y, sx: p.x, sy: p.y, moved: false };
  } else if (t === 'rot' || t === 'size') drag = { type: t, id, sx: p.x, sy: p.y, moved: false };
  else if (t === 'vtx') {
    const it = P.items.find(i => i.id === id);
    if (e.altKey && it && it.points.length > 3) { it.points.splice(+idx, 1); fitPoly(it); app().commit(); app().renderAll(); return; }
    drag = { type: 'vtx', id, i: +idx, sx: p.x, sy: p.y, moved: false };
  } else if (t === 'vmid') {
    const it = P.items.find(i => i.id === id); if (!it || it.points.length >= 48) return;
    const a = it.points[+idx], b = it.points[(+idx + 1) % it.points.length];
    it.points.splice(+idx + 1, 0, [r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2)]);
    drag = { type: 'vtx', id, i: +idx + 1, sx: p.x, sy: p.y, moved: true }; render();
  } else if (t === 'corner') {
    app().select({ t: 'corner', id: +id }, { keepTab: true });
    drag = { type: 'corner', i: +id, sx: p.x, sy: p.y, moved: false };
  } else if (t === 'cmid') {
    const g = geo(), wl = g.walls[+id]; insertCorner(+id, [snap(wl.x1 + wl.ux * wl.len * 0.82), snap(wl.y1 + wl.uy * wl.len * 0.82)]);
    app().select({ t: 'corner', id: +id + 1 }); drag = { type: 'corner', i: +id + 1, sx: p.x, sy: p.y, moved: true };
  } else if (t === 'open') {
    const op = P.room.openings.find(o => o.id === id); if (!op) return;
    app().select({ t: 'open', id });
    if (op.type === 'skylight') drag = { type: 'sky', id, dx: w.x - op.x, dy: w.y - op.y, sx: p.x, sy: p.y, moved: false };
    else { const wl = geo().walls[op.wall]; const a = (w.x - wl.x1) * wl.ux + (w.y - wl.y1) * wl.uy; drag = { type: 'open', id, grab: a - op.offset, sx: p.x, sy: p.y, moved: false }; }
  } else if (t === 'wall') drag = pan({ pick: { t: 'wall', id: +id } });
  else if (t === 'slope') drag = pan({ pick: { t: 'slope', id } });
}
function fitPoly(it) {
  const xs = it.points.map(p => p[0]), ys = it.points.map(p => p[1]);
  it.w = r1(Math.max(1, Math.max(...xs) - Math.min(...xs))); it.d = r1(Math.max(1, Math.max(...ys) - Math.min(...ys)));
}
function onMove(e) {
  const p = local(e), w = toWorld(p), u = ui(), P = proj(), g = geo();
  app().$('#coords').textContent = G.pip(w.x, w.y, g.pts) ? `x ${fmtLen(w.x)} · y ${fmtLen(w.y)} · Deckenhöhe ${fmtLen(G.ceilAt(g, w.x, w.y))}` : '';
  if (u.draw && !drag) { const last = u.draw.pts[u.draw.pts.length - 1]; u.draw.hover = snapAngle(last, [w.x, w.y], e.shiftKey); render(); return; }
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
  if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), k2 = clamp(pinch.k * d / (pinch.d || 1), 0.08, 12), wx = pinch.mx / pinch.k + pinch.vx, wy = pinch.my / pinch.k + pinch.vy, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; VIEW.k = k2; VIEW.x = wx - mx / k2; VIEW.y = wy - my / k2; render(); return; }
  if (!drag) return;
  if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 3) return;
  drag.moved = true;
  if (drag.type === 'pan') { VIEW.x = drag.vx - (p.x - drag.sx) / VIEW.k; VIEW.y = drag.vy - (p.y - drag.sy) / VIEW.k; render(); return; }
  if (drag.type === 'north') { let a = U.deg(Math.atan2(p.x - NORTH.x(), -(p.y - NORTH.y()))); a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a); P.light.north = U.norm360(a); render(); RP.view3d.relight(); RP.lightbar.render(); return; }
  if (drag.type === 'corner') { P.room.points[drag.i] = [snap(w.x), snap(w.y)]; app().live(); RP.panels.syncRoom(); return; }
  if (drag.type === 'open') { const op = P.room.openings.find(o => o.id === drag.id), wl = op && g.walls[op.wall]; if (!wl) return; const a = (w.x - wl.x1) * wl.ux + (w.y - wl.y1) * wl.uy; op.offset = clamp(snap(a - drag.grab), 0, Math.max(0, wl.len - G.openingSpan(op))); app().live(); RP.panels.syncRoom(); return; }
  if (drag.type === 'sky') { const op = P.room.openings.find(o => o.id === drag.id); if (!op) return; op.x = snap(w.x - drag.dx); op.y = snap(w.y - drag.dy); app().live(); return; }
  const it = P.items.find(i => i.id === drag.id); if (!it) return;
  if (drag.type === 'move') { it.x = snap(w.x - drag.dx); it.y = snap(w.y - drag.dy); }
  else if (drag.type === 'rot') { let a = U.deg(Math.atan2(-(w.x - it.x), w.y - it.y)); a = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a); it.rot = U.norm360(a); }
  else if (drag.type === 'size') {
    const [lx, ly] = G.toLocal(it, w.x, w.y);
    it.w = Math.max(10, snap(Math.abs(lx) * 2));
    if (it.model !== 'lamp_strip') it.d = it.shape === 'round' && e.shiftKey ? it.w : Math.max(4, snap(Math.abs(ly) * 2));
  } else if (drag.type === 'vtx') { const [lx, ly] = G.toLocal(it, w.x, w.y); it.points[drag.i] = [snap(lx), snap(ly)]; fitPoly(it); }
  app().live();
}
function onUp(e) {
  pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null;
  if (!drag) return;
  const d = drag; drag = null;
  const u = ui();
  if (d.draw && !d.moved && u.draw) {
    const w = toWorld(local(e)), pts = u.draw.pts, first = pts[0];
    if (first && pts.length >= 3 && Math.hypot((w.x - first[0]) * VIEW.k, (w.y - first[1]) * VIEW.k) < 14) { endDraw(true); return; }
    pts.push(snapAngle(pts[pts.length - 1], [w.x, w.y], d.shift)); render(); return;
  }
  if (d.type === 'pan') {
    if (d.moved) return;
    if (d.paint) { app().pick3d(d.paint); return; }
    if (d.pick) app().select(d.pick); else if (u.sel && !d.keep) app().select(null, { keepTab: true });
    return;
  }
  if (d.type === 'north') { if (d.moved) app().commit(); return; }
  if (!d.moved) return;
  app().commit(); RP.panels.render(); render(); RP.view3d.schedule();
}
const dragging = () => !!(drag && drag.moved && drag.type !== 'pan');

/* ---------------------------------------------------------------- image export */
function exportImage() {
  const W = boxEl.clientWidth, H = boxEl.clientHeight; if (!W || !H) { app().toast('Schalte zuerst den Grundriss ein.'); return; }
  const prevSel = ui().sel; ui().sel = null; render();
  const clone = planEl.cloneNode(true), src = planEl.querySelectorAll('*'), dst = clone.querySelectorAll('*');
  const props = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'paint-order', 'stop-color', 'stop-opacity'];
  src.forEach((el, i) => { const cs = getComputedStyle(el); dst[i].setAttribute('style', props.map(p => `${p}:${cs.getPropertyValue(p)}`).join(';')); });
  ui().sel = prevSel; render();
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', W); clone.setAttribute('height', H);
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--sheet').trim() || '#fff';
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(b => { if (b) { app().download(`${app().safeName()}-grundriss.png`, b); app().toast('Grundriss in deinen Downloads gespeichert'); } });
  };
  img.onerror = () => app().toast('Dieser Browser konnte das Bild nicht erzeugen.');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
}

function init() {
  planEl = document.getElementById('plan'); boxEl = document.getElementById('planBox');
  planEl.addEventListener('pointerdown', onDown); planEl.addEventListener('pointermove', onMove);
  planEl.addEventListener('pointerup', onUp); planEl.addEventListener('pointercancel', onUp);
  planEl.addEventListener('pointerleave', () => { app().$('#coords').textContent = ''; });
  planEl.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  planEl.addEventListener('contextmenu', e => e.preventDefault());
  document.getElementById('zoomIn').addEventListener('click', () => zoomAt(boxEl.clientWidth / 2, boxEl.clientHeight / 2, 1.25));
  document.getElementById('zoomOut').addEventListener('click', () => zoomAt(boxEl.clientWidth / 2, boxEl.clientHeight / 2, 0.8));
  document.getElementById('zoomFit').addEventListener('click', () => { fit(); render(); RP.view3d.fit(); });
  app().onAction('drawUndo', () => { if (ui().draw) { ui().draw.pts.pop(); render(); } });
  app().onAction('drawDone', () => endDraw(true));
  app().onAction('drawCancel', () => endDraw(false));
  new ResizeObserver(() => render()).observe(boxEl);
}
const viewCenter = () => toWorld({ x: boxEl.clientWidth / 2, y: boxEl.clientHeight / 2 });

RP.plan = { init, render, fit, startDraw, drawKey, insertCorner, removeCorner, exportImage, dragging, viewCenter, fitPoly, lampCss };
})(window);
