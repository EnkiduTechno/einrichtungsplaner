/* Denoiser for the photo mode: an edge-aware "à-trous" wavelet filter (Dammertz et al. 2010).
   The path tracer's image is divided by the surface colour first, so only the light is smoothed and colour borders,
   wall designs and textures stay sharp; normals and depth keep edges between surfaces apart. GPU only, no tests. */
(function (root) {
'use strict';
const RP = root.RP;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const ND_VERT = 'varying vec3 vN; varying float vZ; void main(){ vN = mat3(modelMatrix) * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }';
const ND_FRAG = 'varying vec3 vN; varying float vZ; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n, vZ); }';
const FLOOR = '0.03';   // darkest surface colour we divide by
// a single broken sample (NaN or infinite) would stay in the path tracer's average forever: such pixels become holes (-1) that the filter fills
const OK = 'bool ok(vec3 c){ return c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r < 1e20 && c.g < 1e20 && c.b < 1e20; }';
const DEMOD = `uniform sampler2D tPT, tAlb; varying vec2 vUv; ${OK}
void main(){ vec4 c = texture2D(tPT, vUv); vec3 a = max(texture2D(tAlb, vUv).rgb, vec3(${FLOOR})); gl_FragColor = ok(c.rgb) ? vec4(c.rgb / a, 1.0) : vec4(-1.0); }`;
const ATROUS = `uniform sampler2D tIn, tND; uniform vec2 uTexel; uniform float uStep, uSigL; varying vec2 vUv; ${OK}
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main(){
  vec4 nd = texture2D(tND, vUv), c = texture2D(tIn, vUv);
  if (nd.w <= 0.0) { gl_FragColor = c; return; }
  bool hole = !ok(c.rgb);
  float lp = lum(c.rgb), ws = 0.0; vec3 sum = vec3(0.0);
  float k[3]; k[0] = 0.375; k[1] = 0.25; k[2] = 0.0625;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 uv = vUv + vec2(float(i), float(j)) * uStep * uTexel;
    vec4 q = texture2D(tIn, uv), ndq = texture2D(tND, uv);
    if (ndq.w <= 0.0 || !ok(q.rgb)) continue;
    float w = k[i < 0 ? -i : i] * k[j < 0 ? -j : j];
    w *= pow(max(0.0, dot(nd.xyz, ndq.xyz)), 64.0);
    w *= exp(-abs(nd.w - ndq.w) / (0.02 * nd.w * uStep + 0.01));
    float lq = lum(q.rgb);
    if (uSigL > 0.0 && !hole) w *= exp(-abs(lp - lq) / (uSigL * max(lp, lq) + 1e-3));
    sum += q.rgb * w; ws += w;
  }
  gl_FragColor = ws > 0.0 ? vec4(sum / ws, 1.0) : c;
}`;
const REMOD = `uniform sampler2D tIn, tPT, tAlb, tND; varying vec2 vUv; ${OK}
void main(){ vec4 pt = texture2D(tPT, vUv), f = texture2D(tIn, vUv); vec3 a = max(texture2D(tAlb, vUv).rgb, vec3(${FLOOR}));
  bool good = ok(pt.rgb); vec3 c = ok(f.rgb) ? f.rgb * a : vec3(0.0);
  gl_FragColor = texture2D(tND, vUv).w > 0.0 ? vec4(c, good ? pt.a : 1.0) : vec4(good ? pt.rgb : vec3(0.0), good ? pt.a : 0.0); }`;
// step 1 smooths by geometry only (the raw samples are too noisy to compare brightness), then brightness keeps shadow edges
const PASSES = [[1, 0], [2, 0.35], [4, 0.35], [8, 0.35], [16, 0.35]];

function create(THREE, renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = mat => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)); return s; };
  const sm = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  const demod = sm(DEMOD, { tPT: { value: null }, tAlb: { value: null } });
  const atrous = sm(ATROUS, { tIn: { value: null }, tND: { value: null }, uTexel: { value: new THREE.Vector2() }, uStep: { value: 1 }, uSigL: { value: 0 } });
  const remod = sm(REMOD, { tIn: { value: null }, tPT: { value: null }, tAlb: { value: null }, tND: { value: null } });
  const qDemod = quad(demod), qAtrous = quad(atrous), qRemod = quad(remod);
  const ndMat = new THREE.ShaderMaterial({ vertexShader: ND_VERT, fragmentShader: ND_FRAG, side: THREE.DoubleSide });
  const albedo = new WeakMap();   // materials are rebuilt with the room; old ones may go
  const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  let size = [0, 0], targets = null, gbuf = false;

  function ensure(w, h) {
    if (targets && size[0] === w && size[1] === h) return;
    if (targets) Object.values(targets).forEach(t => t.dispose());
    targets = { nd: rt(w, h), alb: rt(w, h), a: rt(w, h), b: rt(w, h), out: rt(w, h) }; size = [w, h]; gbuf = false;
  }
  function basic(m) {
    let b = albedo.get(m);
    if (!b) { b = new THREE.MeshBasicMaterial({ color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1), map: m.map || null, side: THREE.DoubleSide }); albedo.set(m, b); }
    else { if (m.color) b.color.copy(m.color); b.map = m.map || null; }
    return b;
  }
  // normals + depth and surface colours of what the path tracer sees, once per photo (the camera stands still)
  function gbuffer(scene, camera) {
    const bg = scene.background, prev = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    scene.background = null; renderer.setClearColor(0x000000, 0);
    scene.overrideMaterial = ndMat; renderer.setRenderTarget(targets.nd); renderer.clear(); renderer.render(scene, camera); scene.overrideMaterial = null;
    const swapped = [];
    scene.traverse(o => { if (o.isMesh && o.material) { swapped.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(basic) : basic(o.material); } });
    renderer.setRenderTarget(targets.alb); renderer.clear(); renderer.render(scene, camera);
    swapped.forEach(([o, m]) => { o.material = m; });
    scene.background = bg; renderer.setClearColor(clear, alpha); renderer.setRenderTarget(prev);
    gbuf = true;
  }
  // returns the denoised texture (same units as the path tracer's)
  function run(ptTarget, scene, camera) {
    const w = ptTarget.width, h = ptTarget.height; ensure(w, h);
    if (!gbuf) gbuffer(scene, camera);
    const prev = renderer.getRenderTarget(), T = targets;
    demod.uniforms.tPT.value = ptTarget.texture; demod.uniforms.tAlb.value = T.alb.texture;
    renderer.setRenderTarget(T.a); renderer.render(qDemod, cam);
    let src = T.a, dst = T.b;
    atrous.uniforms.tND.value = T.nd.texture; atrous.uniforms.uTexel.value.set(1 / w, 1 / h);
    PASSES.forEach(([step, sig]) => {
      atrous.uniforms.tIn.value = src.texture; atrous.uniforms.uStep.value = step; atrous.uniforms.uSigL.value = sig;
      renderer.setRenderTarget(dst); renderer.render(qAtrous, cam); const t = src; src = dst; dst = t;
    });
    remod.uniforms.tIn.value = src.texture; remod.uniforms.tPT.value = ptTarget.texture; remod.uniforms.tAlb.value = T.alb.texture; remod.uniforms.tND.value = T.nd.texture;
    renderer.setRenderTarget(T.out); renderer.render(qRemod, cam);
    renderer.setRenderTarget(prev);
    return T.out.texture;
  }
  return { run, reset() { gbuf = false; } };
}

RP.denoise = { create };
})(typeof window !== 'undefined' ? window : globalThis);
