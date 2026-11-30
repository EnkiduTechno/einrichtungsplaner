/* The 3D view: physically based light (sun, sky through every window, lamps, interreflection estimate), rendered in HDR,
   then exposure from the measured scene brightness, chromatic adaptation (CAT16, "eye") or none ("photo"), and the
   Khronos PBR Neutral tone mapping, which keeps base colours true. Renders only when something changed. */
(function (root) {
'use strict';
const RP = root.RP;
const T = () => root.THREE;
const app = () => RP.app, proj = () => RP.app.proj, ui = () => RP.app.ui;
const LM = () => RP.lightmodel, C = () => RP.color;
const M = v => v / 100;
const S = { ready: false, need: { build: true, light: true }, raf: 0, orbit: { theta: -0.75, phi: 0.95, r: 9, tx: 2, ty: 1, tz: 2.5 }, built: null, info: {} };
let wrap, canvas;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POST = `
uniform sampler2D tHDR; uniform mat3 uCAT; uniform float uExposure; uniform vec3 uBg; varying vec2 vUv;
vec3 neutral(vec3 color){
  const float startCompression = 0.8 - 0.04; const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b)); float offset = x < 0.08 ? x - 6.25 * x * x : 0.04; color -= offset;
  float peak = max(color.r, max(color.g, color.b)); if (peak < startCompression) return color;
  const float d = 1.0 - startCompression; float newPeak = 1.0 - d * d / (peak + d - startCompression); color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0); return mix(color, newPeak * vec3(1.0), g);
}
vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
float rnd(vec2 co){ return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec4 c = texture2D(tHDR, vUv);
  vec3 col = toSRGB(neutral(max(uCAT * c.rgb, 0.0) * uExposure)) + (rnd(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(mix(uBg, col, clamp(c.a, 0.0, 1.0)), 1.0);
}`;
const LUM = `
uniform sampler2D tHDR; varying vec2 vUv;
void main(){ vec4 c = texture2D(tHDR, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(log(max(l, 1e-4)), step(0.5, c.a), 0.0, 1.0); }`;

function note(text) { let n = wrap.querySelector('.overlay'); if (!text) { if (n) n.remove(); return; } if (!n) { n = document.createElement('div'); n.className = 'overlay'; wrap.appendChild(n); } n.textContent = text; }
const visible = () => wrap && !wrap.hidden && wrap.clientWidth > 0;

function setup() {
  const THREE = T();
  if (!THREE) { note('Die 3D-Ansicht konnte nicht geladen werden.'); return false; }
  let r;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); }
  catch (e) { note('Dieser Browser kann die 3D-Ansicht nicht starten (WebGL fehlt).'); return false; }
  S.renderer = r;
  r.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
  THREE.RectAreaLightUniformsLib.init();
  S.scene = new THREE.Scene();
  S.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
  S.lights = new THREE.Group(); S.scene.add(S.lights);
  S.hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  S.lumRT = new THREE.WebGLRenderTarget(32, 32, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  S.lumBuf = new Float32Array(32 * 32 * 4);
  S.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = mat => { const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); return sc; };
  S.postMat = new THREE.ShaderMaterial({ uniforms: { tHDR: { value: S.hdr.texture }, uCAT: { value: new THREE.Matrix3() }, uExposure: { value: 1 }, uBg: { value: new THREE.Vector3(0.9, 0.9, 0.9) } }, vertexShader: VERT, fragmentShader: POST, depthTest: false, depthWrite: false });
  S.lumMat = new THREE.ShaderMaterial({ uniforms: { tHDR: { value: S.hdr.texture } }, vertexShader: VERT, fragmentShader: LUM, depthTest: false, depthWrite: false });
  S.post = quad(S.postMat); S.lumScene = quad(S.lumMat);
  bindOrbit();
  new ResizeObserver(() => { resize(); request(); }).observe(canvas.parentElement);
  S.ready = true; return true;
}

/* ---------------------------------------------------------------- building */
function clearLights() { while (S.lights.children.length) { const l = S.lights.children[0]; S.lights.remove(l); if (l.dispose) l.dispose(); } }
function rebuild() {
  const THREE = T(), P = proj();
  S.need.build = false; S.need.light = true;
  if (S.built) { S.scene.remove(S.built.group); RP.scene3d.dispose(S.built.group); }
  clearLights();
  const b = S.built = RP.scene3d.build(P), g = b.g;
  S.scene.add(b.group);
  // sun
  const sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = true;
  const half = Math.hypot(b.size.x, b.size.z, b.size.y) / 2 + 0.6;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: 80 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.015;
  S.lights.add(sun, sun.target); S.sun = sun;
  // sky through each pane
  S.panes = LM().windows(P, g).map(pn => {
    const L = new THREE.RectAreaLight(0xffffff, 0, M(pn.w), M(pn.h)), c = pn.center, n = pn.normalIn;
    L.position.set(M(c[0]) + n[0] * 0.01, M(c[2]) + n[2] * 0.01, M(c[1]) + n[1] * 0.01);
    if (Math.abs(n[2]) > 0.99) L.up.set(0, 0, 1);
    L.lookAt(L.position.x + n[0], L.position.y + n[2], L.position.z + n[1]);
    S.lights.add(L); return L;
  });
  // lamps
  S.lampLights = b.lamps.map((L, k) => lampLights(L, k));
  S.amb = new THREE.AmbientLight(0xffffff, 0); S.lights.add(S.amb);
  S.surfaces = LM().roomSurfaces(P, g);
}
function lampLights(L, k) {
  const THREE = T(), an = L.anchors[0], out = []; if (!an) return { L, out };
  const cast = k < 3, rad = d => d * Math.PI / 180;
  const shadowCfg = l => { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.camera.near = 0.04; l.shadow.camera.far = 15; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.01; };
  const spot = (dir, deg, pen, share, sh) => {
    const s = new THREE.SpotLight(0xffffff, 0, 0, rad(deg), pen, 2); s.position.copy(an.pos); s.target.position.copy(an.pos).add(dir);
    if (sh) shadowCfg(s); S.lights.add(s, s.target);
    out.push({ light: s, share, omega: 2 * Math.PI * (1 - Math.cos(rad(deg) * (1 - pen / 2))) });
  };
  const point = (share, sh) => { const p = new THREE.PointLight(0xffffff, 0, 0, 2); p.position.copy(an.pos); if (sh) shadowCfg(p); S.lights.add(p); out.push({ light: p, share, omega: 4 * Math.PI }); };
  const down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
  switch (L.dist) {
    case 'omni': point(1, cast); break;
    case 'down': spot(an.dir || down, 80, 1, 1, cast); break;
    case 'spot': spot(an.dir || down, 20, 0.35, 1, cast); break;
    case 'updown': spot(down, 62, 0.8, 0.6, cast); spot(up, 55, 0.8, 0.25, false); point(0.15, false); break;
    case 'shade': spot(down, 60, 0.8, 0.75, cast); point(0.25, false); break;
    case 'panel': {
      const pw = M(an.panel.w), ph = M(Math.max(1.5, an.panel.h)), R = new THREE.RectAreaLight(0xffffff, 0, pw, ph);
      R.position.copy(an.pos); const d = an.dir || up; if (Math.abs(d.y) > 0.99) R.up.set(Math.sin(L.it.rot * Math.PI / 180) * -1, 0, Math.cos(L.it.rot * Math.PI / 180));
      R.lookAt(an.pos.clone().add(d)); S.lights.add(R); out.push({ light: R, share: 1, area: pw * ph }); break;
    }
    default: point(1, cast);
  }
  return { L, out };
}

/* ---------------------------------------------------------------- light levels */
function relight() {
  S.need.light = false;
  const THREE = T(), P = proj(), b = S.built, day = LM().daylightFor(P);
  const srcs = LM().sources(P, b.g, day);
  S.day = day; S.srcs = srcs;
  const sd = RP.sun.planDir(day.az, P.light.north), el = day.el * Math.PI / 180;
  const dir = new THREE.Vector3(sd[0] * Math.cos(el), Math.sin(el), sd[1] * Math.cos(el));
  S.sun.position.copy(b.center).addScaledVector(dir, 30); S.sun.target.position.copy(b.center); S.sun.target.updateMatrixWorld();
  S.sun.intensity = day.sunLux * P.light.glass; S.sun.color.setRGB(...C().kelvinToLinear(day.sunK, 'daylight'));
  S.sun.visible = day.sunLux > 0;
  srcs.filter(s => s.kind === 'sky').forEach((s, i) => { const L = S.panes[i]; if (!L) return; L.intensity = s.lux * P.light.glass * (s.t == null ? 1 : s.t) / Math.PI; L.color.setRGB(...s.rgb); });
  S.lampLights.forEach(({ L, out }) => {
    const it = L.it, c = LM().lampColor(it), Y = C().luminance(c), lm = it.on ? it.lm * Y : 0;
    out.forEach(o => {
      o.light.color.setRGB(...(Y > 0 ? c.map(v => v / Y) : [1, 1, 1]));
      o.light.intensity = o.area ? o.share * lm / (Math.PI * o.area) : o.share * lm / o.omega;
    });
  });
  const ind = LM().indirect(srcs, S.surfaces), Yi = C().luminance(ind);
  S.amb.intensity = Yi; S.amb.color.setRGB(...(Yi > 0 ? ind.map(v => v / Yi) : [1, 1, 1]));
  S.white = LM().adaptingWhite(srcs, ind, S.surfaces.reduce((a, x) => a + x.area, 0));
  S.info = { day, indirectLux: Yi, white: S.white, srcs };
  if (RP.lightbar) RP.lightbar.info(S.info);
}

/* ---------------------------------------------------------------- frame */
function request() { if (!S.ready || S.raf) return; S.raf = requestAnimationFrame(frame); }
function frame() {
  S.raf = 0; if (!S.ready || !visible()) return;
  const THREE = T(), r = S.renderer;
  if (S.need.build) rebuild();
  if (S.need.light) relight();
  const cam = S.camera.position;
  if (!S.photo) S.built.detail.forEach(d => { if (d.p) d.obj.visible = cam.clone().sub(d.p).dot(d.n) > -0.02; });
  if (S.photo && S.pt) {
    try { S.pt.renderSample(); } catch (e) { stopPhoto(); }
    if (S.photo) { let tex = S.pt.target.texture; if (S.den) try { tex = S.den.run(S.pt.target, S.scene, S.camera); } catch (e) { S.den = null; } S.postMat.uniforms.tHDR.value = tex; }
    if (S.photo && (S.pt.samples >= 8 && S.photo.metered < 1 || S.pt.samples >= 32 && S.photo.metered < 2)) { const La = photoLa(); if (La) S.photo.La = La; S.photo.metered++; }
  }
  if (!S.photo) { r.setRenderTarget(S.hdr); r.setClearColor(0x000000, 0); r.clear(); r.render(S.scene, S.camera); }
  let La = S.photo ? S.photo.La : 20;
  if (!S.photo) try {
    r.setRenderTarget(S.lumRT); r.render(S.lumScene, S.postCam);
    r.readRenderTargetPixels(S.lumRT, 0, 0, 32, 32, S.lumBuf);
    let sum = 0, n = 0; for (let i = 0; i < 1024; i++) if (S.lumBuf[i * 4 + 1] > 0.5 && Number.isFinite(S.lumBuf[i * 4])) { sum += S.lumBuf[i * 4]; n++; }
    if (n > 20) La = Math.exp(sum / n);
  } catch (e) { /* no float read-back: keep a fixed adaptation level */ }
  La = Math.max(0.02, La);
  const u = ui(), key = Math.min(0.5, Math.max(0.12, 1.03 - 2 / (2 + Math.log10(La + 1))));   // Reinhard's automatic key: brighter scenes look brighter
  let exposure = key / La * Math.pow(2, u.ev || 0); if (!Number.isFinite(exposure)) exposure = 1;
  const D = u.view === 'photo' ? 0 : LM().degree(La);
  const m = C().adaptMatrix(S.white || [1, 1, 1], D);
  S.postMat.uniforms.uCAT.value.set(...m); S.postMat.uniforms.uExposure.value = exposure;
  const bg = C().hexToSrgb((getComputedStyle(document.documentElement).getPropertyValue('--bg3d') || '#d9d9d7').trim());
  S.postMat.uniforms.uBg.value.set(bg[0], bg[1], bg[2]);
  S.info.La = La; S.info.D = D;
  r.setRenderTarget(null); r.render(S.post, S.postCam);
  if (S.photo) { if (S.pt.samples < PHOTO_SAMPLES) request(); if (RP.lightbar) RP.lightbar.progress(photoProgress()); }
}

/* ---------------------------------------------------------------- camera */
function resize() {
  if (!S.ready) return; const box = canvas.parentElement, w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  S.renderer.setSize(w, h, false); const pr = S.renderer.getPixelRatio(); S.hdr.setSize(Math.round(w * pr), Math.round(h * pr));
  S.camera.aspect = w / h; S.camera.updateProjectionMatrix(); updCam();
}
function updCam() {
  const w = S.walk;
  if (w) {
    if (S.camera.fov !== 68) { S.camera.fov = 68; S.camera.updateProjectionMatrix(); }
    S.camera.position.set(M(w.x), w.eye, M(w.y));
    S.camera.lookAt(M(w.x) + Math.cos(w.yaw) * Math.cos(w.pitch), w.eye + Math.sin(w.pitch), M(w.y) + Math.sin(w.yaw) * Math.cos(w.pitch));
  } else {
    if (S.camera.fov !== 50) { S.camera.fov = 50; S.camera.updateProjectionMatrix(); }
    const o = S.orbit; S.camera.position.set(o.tx + o.r * Math.sin(o.phi) * Math.sin(o.theta), o.ty + o.r * Math.cos(o.phi), o.tz + o.r * Math.sin(o.phi) * Math.cos(o.theta)); S.camera.lookAt(o.tx, o.ty, o.tz);
  }
  stopPhoto(); request();
}
/* ---------------------------------------------------------------- walking through the room */
function walkStart() {
  const P = proj(), g = RP.geom.build(P.room), cx = (g.bbox.x0 + g.bbox.x1) / 2, cy = (g.bbox.y0 + g.bbox.y1) / 2;
  let x = cx, y = cy;
  const door = P.room.openings.find(o => o.type === 'door' || o.type === 'openwall'), w = door && g.walls[door.wall];
  if (w) { const a = door.offset + door.width / 2; x = w.x1 + w.ux * a + w.nx * 60; y = w.y1 + w.uy * a + w.ny * 60; }
  if (!RP.variants.okAt(g, x, y)) { x = cx; y = cy; }
  return { x, y, yaw: Math.atan2(cy - y, cx - x) || 0, pitch: -0.08, eye: 1.6 };
}
function setWalk(on) {
  if (on && !S.walk) S.walk = walkStart(); else if (!on) S.walk = null;
  if (S.ready) updCam();
  if (RP.lightbar) RP.lightbar.render();
}
function walkMove(fwd, side) {
  const w = S.walk; if (!w) return;
  const g = RP.geom.build(proj().room), d = [Math.cos(w.yaw) * fwd - Math.sin(w.yaw) * side, Math.sin(w.yaw) * fwd + Math.cos(w.yaw) * side];
  const p = RP.variants.walkStep(g, [w.x, w.y], d); w.x = p[0]; w.y = p[1]; updCam();
}
const keys = new Set(); let keyLoop = 0, lastT = 0;
function keyTick(t) {
  keyLoop = 0; if (!S.walk || !keys.size) return;
  const dt = Math.min(0.05, (t - (lastT || t)) / 1000) || 0.016; lastT = t;
  const k = c => keys.has(c), speed = 120 * dt;
  if (k('ArrowLeft') || k('q')) { S.walk.yaw -= 1.6 * dt; } if (k('ArrowRight') || k('e')) { S.walk.yaw += 1.6 * dt; }
  walkMove(((k('ArrowUp') || k('w')) ? speed : 0) - ((k('ArrowDown') || k('s')) ? speed : 0), (k('d') ? speed : 0) - (k('a') ? speed : 0));
  keyLoop = requestAnimationFrame(keyTick);
}
function bindKeys() {
  const typing = e => /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || '');
  const WALK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'q', 'e'];
  document.addEventListener('keydown', e => {
    if (!S.walk || typing(e) || ui().mode === 'plan' || app().modalOpen()) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!WALK.includes(key)) return;
    e.preventDefault(); e.stopImmediatePropagation(); keys.add(key); if (!keyLoop) { lastT = 0; keyLoop = requestAnimationFrame(keyTick); }
  }, true);
  document.addEventListener('keyup', e => { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
  addEventListener('blur', () => keys.clear());
}

/* ---------------------------------------------------------------- photo mode (path tracing) */
const PT_URL = 'vendor/pathtracer.iife.min.js';
let ptLoading = null;
function loadPT() {
  if (root.PT) return Promise.resolve();
  if (!ptLoading) ptLoading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = PT_URL; sc.onload = res; sc.onerror = () => { ptLoading = null; sc.remove(); rej(new Error('load')); }; document.head.appendChild(sc); });
  return ptLoading;
}
const PHOTO_SAMPLES = 256;
function shellSides(double) {
  const THREE = T();
  S.built.group.traverse(o => {
    if (!o.isMesh) return;
    if (o.userData.twin) { o.visible = !double; return; }
    // window glass: its transmission is already in the light levels, and the path tracer would block the sun with it
    if (o.material && o.material.transparent && o.material.opacity < 0.3) { o.visible = !double; return; }
    if (double) [].concat(o.material).forEach(m => { if (m.side === THREE.FrontSide) { m.userData.wasFront = true; m.side = THREE.DoubleSide; m.needsUpdate = true; } });
    else [].concat(o.material).forEach(m => { if (m.userData.wasFront) { m.side = THREE.FrontSide; delete m.userData.wasFront; m.needsUpdate = true; } });
  });
}
// The path tracer picks one light at random per bounce, so lights that add nothing (switched off, the sky at night)
// or less than 3 % next to the daylight only make the photo noisier. They stay out of the photo.
function quietLights() {
  const all = [], off = [], dayLm = ((S.info && S.info.srcs) || []).filter(s => s.kind !== 'lamp').reduce((a, s) => a + (s.lm || 0), 0);
  S.lights.traverse(l => { if (l.isLight && !l.isAmbientLight && l.visible) all.push(l); });
  const weak = new Set();
  S.lampLights.forEach(({ L, out }) => { if (L.it.lm < 0.03 * dayLm) out.forEach(o => weak.add(o.light)); });
  all.forEach(l => { if (!(l.intensity > 0) || weak.has(l)) off.push(l); });
  if (off.length === all.length) return [];
  off.forEach(l => { l.visible = false; });
  return off;
}
async function photo() {
  if (!S.ready) return;
  if (!S.walk) setWalk(true);
  note('Foto-Modus wird geladen…');
  try { await loadPT(); } catch (e) { note(''); app().toast('Der Foto-Modus konnte nicht geladen werden.'); return; }
  note('');
  if (S.need.build) rebuild(); if (S.need.light) relight();
  try {
    if (!S.pt) { S.pt = new root.PT.WebGLPathTracer(S.renderer); Object.assign(S.pt, { renderToCanvas: false, renderDelay: 0, minSamples: 1, fadeDuration: 0, dynamicLowRes: false, rasterizeScene: false }); S.pt.bounces = 4; S.pt.filterGlossyFactor = 0.5; S.pt.tiles.set(1, 1); }
    S.pt.renderScale = 0.75 / S.renderer.getPixelRatio();   // below screen pixels: about seven samples a second on a laptop
    S.built.detail.forEach(d => { d.obj.visible = true; });
    shellSides(true);
    S.scene.updateMatrixWorld(true);
    const off = quietLights();
    try { S.pt.setScene(S.scene, S.camera); } finally { off.forEach(l => { l.visible = true; }); }
    if (!S.den && RP.denoise) S.den = RP.denoise.create(T(), S.renderer);
    if (S.den) S.den.reset();
    S.photo = { started: performance.now(), La: S.info.La || 20, metered: 0 };   // start with the live view's exposure, then meter the photo itself
    S.postMat.uniforms.tHDR.value = S.pt.target.texture; S.lumMat.uniforms.tHDR.value = S.pt.target.texture;
  } catch (e) { stopPhoto(); app().toast('Dieser Browser kann den Foto-Modus nicht berechnen.'); return; }
  if (RP.lightbar) RP.lightbar.render();
  request();
}
function stopPhoto() {
  if (!S.photo) return;
  S.photo = null; shellSides(false);
  S.postMat.uniforms.tHDR.value = S.hdr.texture; S.lumMat.uniforms.tHDR.value = S.hdr.texture;
  if (RP.lightbar) RP.lightbar.render();
}
// Adaptation level of the photo itself: average 16 x 16 pixel blocks first, so the noise of the first samples does not pull the log average down.
function photoLa() {
  try {
    const T = S.pt.target, w = T.width, h = T.height, buf = new Float32Array(w * h * 4), B = 16;
    S.renderer.readRenderTargetPixels(T, 0, 0, w, h, buf);
    let sum = 0, n = 0;
    for (let by = 0; by + B <= h; by += B) for (let bx = 0; bx + B <= w; bx += B) {
      let s = 0; for (let y = by; y < by + B; y += 2) for (let x = bx; x < bx + B; x += 2) { const i = (y * w + x) * 4; s += 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; }
      s /= B * B / 4; if (Number.isFinite(s) && s > 1e-4) { sum += Math.log(s); n++; }
    }
    return n > 20 ? Math.exp(sum / n) : null;
  } catch (e) { return null; }
}
const photoProgress = () => S.photo && S.pt ? Math.min(1, S.pt.samples / PHOTO_SAMPLES) : 0;
function fit() {
  if (!S.ready) return; S.walk = null; const g = RP.geom.build(proj().room), o = S.orbit;
  o.tx = M((g.bbox.x0 + g.bbox.x1) / 2); o.tz = M((g.bbox.y0 + g.bbox.y1) / 2); o.ty = 0.9;
  o.r = Math.max(M(g.bbox.x1 - g.bbox.x0), M(g.bbox.y1 - g.bbox.y0)) * 1.45 + 2.2; o.phi = Math.min(o.phi, 1.1); updCam();
}
function bindOrbit() {
  let d = null;
  canvas.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pan: e.button === 2 || e.shiftKey, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!d) { hover(e); return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true; if (!d.moved) return;
    if (S.walk) { S.walk.yaw += dx * 0.005; S.walk.pitch = Math.max(-1.2, Math.min(1.2, S.walk.pitch - dy * 0.005)); updCam(); return; }
    const o = S.orbit;
    if (d.pan) { const k = o.r / 900; o.tx -= (Math.cos(o.theta) * dx - Math.sin(o.theta) * dy * Math.cos(o.phi)) * k; o.tz -= (-Math.sin(o.theta) * dx - Math.cos(o.theta) * dy * Math.cos(o.phi)) * k; }
    else { o.theta -= dx * 0.008; o.phi = Math.min(1.55, Math.max(0.05, o.phi - dy * 0.008)); }
    updCam();
  });
  const end = e => { if (d && !d.moved && e.type === 'pointerup') pick(e); d = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (S.walk) { walkMove(-e.deltaY * 0.25, 0); return; } S.orbit.r = Math.min(60, Math.max(0.3, S.orbit.r * Math.exp(e.deltaY * 0.0015))); updCam(); }, { passive: false });
}

/* ---------------------------------------------------------------- picking */
function hit(e) {
  if (!S.built) return null;
  const THREE = T(), rect = canvas.getBoundingClientRect(), rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), S.camera);
  const shown = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  for (const h of rc.intersectObjects(S.built.group.children, true)) {
    if (!shown(h.object)) continue;
    const u = h.object.userData || {};
    if (u.surface || u.item) return Object.assign({ uv: h.uv ? [h.uv.x, h.uv.y] : null }, u);
  }
  return null;
}
function pick(e) { const h = hit(e); if (RP.app.pick3d) RP.app.pick3d(h); }
function hover(e) { if (!ui().brush) { canvas.style.cursor = 'grab'; return; } const h = hit(e); canvas.style.cursor = h && h.surface ? 'crosshair' : 'not-allowed'; }

/* ---------------------------------------------------------------- public */
function init() { wrap = document.getElementById('threeWrap'); canvas = document.getElementById('three'); bindKeys(); }
function show() {
  if (!S.ready) { if (!setup()) return; resize(); fit(); }
  resize(); request();
}
function schedule() { stopPhoto(); S.need.build = true; request(); }
function relightSoon() { stopPhoto(); S.need.light = true; request(); }
function snapshot() { if (!S.ready) return null; frame(); return canvas.toDataURL('image/png'); }

function getCam() { return S.walk ? { mode: 'walk', x: S.walk.x / 100, y: S.walk.y / 100, yaw: S.walk.yaw, pitch: S.walk.pitch } : Object.assign({ mode: 'orbit' }, S.orbit); }
function setCam(c) { if (c.mode === 'walk') { S.walk = { x: c.x * 100, y: c.y * 100, yaw: c.yaw, pitch: c.pitch, eye: 1.6 }; } else { S.walk = null; ['theta', 'phi', 'r', 'tx', 'ty', 'tz'].forEach(k => { S.orbit[k] = c[k]; }); } if (S.ready) updCam(); if (RP.lightbar) RP.lightbar.render(); }
RP.view3d = { init, show, schedule, relight: relightSoon, fit, request, snapshot, state: S, orbit: o => { Object.assign(S.orbit, o); if (S.ready) updCam(); },
  setWalk, isWalk: () => !!S.walk, photo, stopPhoto, isPhoto: () => !!S.photo, photoProgress, getCam, setCam };
})(window);
