const topHud = document.getElementById('top-hud');
function syncHudOffset() {
  document.documentElement.style.setProperty('--hud-offset', (topHud.offsetHeight + 16) + 'px');
}
new ResizeObserver(syncHudOffset).observe(topHud);
window.addEventListener('load', syncHudOffset);

const container = document.getElementById('canvas-container');
const labelsLayer = document.getElementById('labels-layer');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010308);
scene.fog = null;

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 45000);
camera.position.set(0, 125, 225);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
const BASE_PR = Math.min(window.devicePixelRatio || 1, 2.0);
renderer.setPixelRatio(BASE_PR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

let composer = null, bloomPass = null, gradePass = null, lensPass = null;
const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBHPos: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
    uBHN: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 1, 0)) },
    uBHData: { value: Array.from({ length: 4 }, () => new THREE.Vector3(1, 0, 0)) }, // rs, quasar, flare
    uBHSpin: { value: Array.from({ length: 4 }, () => new THREE.Vector2()) }, // a*, ẩn đĩa
    uCount: { value: 0 }, uSteps: { value: 240 }, uTime: { value: 0 }, uCamPos: { value: new THREE.Vector3() },
    uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uViewProj: { value: new THREE.Matrix4() }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec3 uBHPos[4], uBHN[4], uBHData[4], uCamPos; uniform int uCount, uSteps; uniform float uTime;
    uniform vec2 uBHSpin[4];
    uniform mat4 uInvProj, uCamWorld, uViewProj; varying vec2 vUv;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1.0,0.0)), f.x), mix(h21(i+vec2(0.0,1.0)), h21(i+vec2(1.0,1.0)), f.x), f.y); }
    // lấy nền theo hướng tia sau khi bị bẻ cong
    vec3 background(vec3 pt, vec3 dir){
      vec4 c = uViewProj * vec4(pt, 1.0);
      vec3 res = vec3(0.0);
      if (c.w > 0.0) { vec2 uv = c.xy / c.w * 0.5 + 0.5; uv = 1.0 - abs(mod(uv, 2.0) - 1.0); res = texture2D(tDiffuse, uv).rgb; }
      else {
      vec2 s = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 160.0;
      res = vec3(0.006, 0.009, 0.02) + vec3(pow(h21(floor(s)), 90.0)) * 0.9;
      }
      return res;
    }
    // đĩa bồi tụ mỏng: nhiệt độ Novikov-Thorne (xấp xỉ), Doppler + dịch chuyển đỏ hấp dẫn
    vec4 disk(vec3 hit, vec3 v, vec3 n, float rs, float quasar, float flare){
      float r = length(hit), x = r / rs;
      if (x < 3.0 || x > 12.5) return vec4(0.0);
      float T = pow(x / 3.0, -0.75) * pow(max(1.0 - sqrt(3.0 / x), 0.0), 0.25) / 0.488;
      float beta = sqrt(0.5 / (x - 1.0));                         // vận tốc quỹ đạo / c
      vec3 e1 = normalize(cross(n, vec3(0.0, 0.0, 1.0) + vec3(0.001, 0.0, 0.0))), e2 = cross(n, e1);
      vec3 vel = normalize(cross(n, hit));
      float g = sqrt(1.0 - 1.0 / x) * sqrt(1.0 - beta * beta) / (1.0 - beta * dot(vel, -normalize(v)));
      float ang = atan(dot(hit, e2), dot(hit, e1)) - uTime * 9.0 * pow(x, -1.5);
      vec2 q = vec2(cos(ang), sin(ang)) * (2.0 + x * 0.35);
      float turb = 0.55 * vn(q * 2.2 + x * 1.9) + 0.3 * vn(q * 6.0 + x * 5.3) + 0.15 * vn(q * 15.0 + x * 13.0);
      float Tobs = T * g;
      vec3 warm = mix(mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.55, 0.16), smoothstep(0.2, 0.7, Tobs)), vec3(1.0, 0.95, 0.88), smoothstep(0.7, 1.25, Tobs));
      vec3 cool = mix(mix(vec3(0.35, 0.08, 0.7), vec3(0.2, 0.65, 1.0), smoothstep(0.2, 0.7, Tobs)), vec3(0.92, 0.97, 1.0), smoothstep(0.7, 1.25, Tobs));
      float I = pow(g, 4.0) * pow(T, 2.0) * (0.35 + 1.4 * turb) * (1.55 + flare * 1.4);
      float a = smoothstep(3.0, 3.35, x) * (1.0 - smoothstep(7.5, 12.5, x)) * clamp(0.45 + turb * 0.75, 0.0, 0.96);
      return vec4(mix(warm, cool, quasar) * I, a);
    }
    // ---- Kerr: trắc địa null trong toạ độ Kerr-Schild, đơn vị GM/c² = 1, trục quay = z ----
    // Dò ngược từ camera = đi xuôi trong metric có spin -a (đối xứng t, phi), nên tia qua chân trời không bị kỳ dị.
    float ksR(vec3 x, float a){ float q = dot(x, x) - a * a; return sqrt(max(0.5 * (q + sqrt(q * q + 4.0 * a * a * x.z * x.z)), 1e-4)); }
    void ksDeriv(vec3 x, vec3 p, float a, out vec3 dx, out vec3 dp){
      float r = ksR(x, a), r2 = r * r, a2 = a * a, q = dot(x, x) - a2;
      vec3 dr = vec3(x.x * r2, x.y * r2, x.z * (r2 + a2)) / (r * max(2.0 * r2 - q, 1e-4));
      float den = r2 * r2 + a2 * x.z * x.z, f = 2.0 * r2 * r / den, D = r2 + a2;
      vec3 df = f * (3.0 * dr / r - (4.0 * r2 * r * dr + vec3(0.0, 0.0, 2.0 * a2 * x.z)) / den);
      vec3 l = vec3((r * x.x + a * x.y) / D, (r * x.y - a * x.x) / D, x.z / r);
      float N = r * (x.x * p.x + x.y * p.y) + a * (x.y * p.x - x.x * p.y);
      float L = dot(l, p) + 1.0;
      vec3 dlp = dr * ((x.x * p.x + x.y * p.y) / D - 2.0 * r * N / (D * D) - x.z * p.z / r2)
               + vec3(r * p.x - a * p.y, r * p.y + a * p.x, 0.0) / D + vec3(0.0, 0.0, p.z / r);
      dx = p - f * L * l;
      dp = 0.5 * df * L * L + f * L * dlp;
    }
    float kerrIsco(float a){
      float z1 = 1.0 + pow(1.0 - a * a, 1.0 / 3.0) * (pow(1.0 + a, 1.0 / 3.0) + pow(max(1.0 - a, 0.0), 1.0 / 3.0));
      float z2 = sqrt(3.0 * a * a + z1 * z1);
      return 3.0 + z2 - sqrt((3.0 - z1) * (3.0 + z1 + 2.0 * z2));
    }
    vec4 kerrDisk(float r, float phi, float lz, float a, float ri, float quasar, float flare){
      float sr = sqrt(r), Om = 1.0 / (r * sr + a);
      float ut = (r * sr + a) / (pow(r, 0.75) * sqrt(max(r * sr - 3.0 * sr + 2.0 * a, 1e-3)));
      float g = 1.0 / (ut * max(1.0 - Om * lz, 0.05));            // Doppler + hấp dẫn + kéo lê hệ quy chiếu
      float T = pow(r / max(ri, 4.0), -0.75) * pow(max(1.0 - sqrt(ri / r), 0.0), 0.25) / 0.488;
      float ang = phi - uTime * 25.0 * Om;
      vec2 q = vec2(cos(ang), sin(ang)) * (2.0 + r * 0.17);
      float turb = 0.55 * vn(q * 2.2 + r * 0.95) + 0.3 * vn(q * 6.0 + r * 2.6) + 0.15 * vn(q * 15.0 + r * 6.5);
      float Tobs = T * g;
      vec3 warm = mix(mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.55, 0.16), smoothstep(0.2, 0.7, Tobs)), vec3(1.0, 0.95, 0.88), smoothstep(0.7, 1.25, Tobs));
      vec3 cool = mix(mix(vec3(0.35, 0.08, 0.7), vec3(0.2, 0.65, 1.0), smoothstep(0.2, 0.7, Tobs)), vec3(0.92, 0.97, 1.0), smoothstep(0.7, 1.25, Tobs));
      float I = pow(g, 4.0) * T * T * (0.35 + 1.4 * turb) * (1.55 + flare * 1.4);
      float al = smoothstep(ri, ri * 1.12, r) * (1.0 - smoothstep(15.0, 25.0, r)) * clamp(0.45 + turb * 0.75, 0.0, 0.96);
      return vec4(mix(warm, cool, quasar) * I, al);
    }
    vec3 traceKerr(vec3 c, vec3 n, vec3 data, float aS, float noDisk, vec3 rd){
      float M = 0.5 * data.x, a = -aS;
      vec3 e1 = normalize(cross(n, abs(n.x) < 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0))), e2 = cross(n, e1);
      vec3 o = uCamPos - c;
      vec3 x = vec3(dot(o, e1), dot(o, e2), dot(o, n)) / M, d = vec3(dot(rd, e1), dot(rd, e2), dot(rd, n));
      float R = 80.0, tca = -dot(x, d);
      if (length(x) > R) x += d * (tca - sqrt(max(R * R - (dot(x, x) - tca * tca), 0.0)));
      float r = ksR(x, a), D = r * r + a * a;
      vec3 l = vec3((r * x.x + a * x.y) / D, (r * x.y - a * x.x) / D, x.z / r);
      float f = 2.0 * r * r * r / (r * r * r * r + a * a * x.z * x.z), cl = dot(l, d), A = 1.0 - f * cl * cl;
      vec3 p = d * (f * cl + sqrt(max(f * f * cl * cl + A * (1.0 + f), 0.0))) / A;
      float rp = 1.0 + sqrt(1.0 - aS * aS), ri = kerrIsco(aS), trans = 1.0;
      vec3 col = vec3(0.0), v = d; bool captured = false;
      for (int i = 0; i < 240; i++) {
        if (i >= max(uSteps, 200)) break;   // dưới 200 bước bóng đen Kerr sai rõ (tests/verify.js)
        r = ksR(x, a);
        if (r < rp * 1.02) { captured = true; break; }
        if (r > R * 1.001 && dot(x, v) > 0.0) break;
        float h = clamp(0.09 * (r - 0.8 * rp), 0.02, 0.15 * r);
        vec3 k1x, k1p, k2x, k2p;
        ksDeriv(x, p, a, k1x, k1p);
        ksDeriv(x + 0.5 * h * k1x, p + 0.5 * h * k1p, a, k2x, k2p);
        vec3 xn = x + h * k2x; p += h * k2p; v = k2x;
        if (noDisk < 0.5 && x.z * xn.z < 0.0 && trans > 0.02) {
          vec3 q = mix(x, xn, x.z / (x.z - xn.z));
          float rd2 = sqrt(max(dot(q.xy, q.xy) - a * a, 0.0));
          if (rd2 > ri && rd2 < 25.0) {
            vec4 dk = kerrDisk(rd2, atan(q.y, q.x), -(q.x * p.y - q.y * p.x), aS, ri, data.y, data.z);
            col += trans * dk.a * dk.rgb; trans *= 1.0 - dk.a;
          }
        }
        x = xn;
        if (i == max(uSteps, 200) - 1 && length(x) < 8.0) captured = true;
      }
      if (!captured) {
        vec3 dir = normalize(e1 * v.x + e2 * v.y + n * v.z);
        vec3 pt = c + (e1 * x.x + e2 * x.y + n * x.z) * M;
        col += trans * background(pt + dir * length(o) * 3.0, dir);
      }
      return col;
    }
    void main(){
      vec4 vv = uInvProj * vec4(vUv * 2.0 - 1.0, 0.5, 1.0);
      vec3 rd = normalize((uCamWorld * vec4(normalize(vv.xyz / vv.w), 0.0)).xyz);
      vec3 c = vec3(0.0), n = vec3(0.0, 1.0, 0.0), data = vec3(1.0, 0.0, 0.0); float best = 1e20;
      vec2 spin = vec2(0.0);
      for (int i = 0; i < 4; i++) {
        if (i >= uCount) break;
        vec3 oc = uCamPos - uBHPos[i]; float tca = -dot(oc, rd), rs = uBHData[i].x;
        if (tca < 0.0 && length(oc) > 40.0 * rs) continue;
        float score = length(oc + rd * tca) / rs;
        if (score < best) { best = score; c = uBHPos[i]; n = normalize(uBHN[i]); data = uBHData[i]; spin = uBHSpin[i]; }
      }
      if (best > 1e19) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      float rs = data.x, R = 40.0 * rs;
      vec3 oc = uCamPos - c; float dist = length(oc), tca = -dot(oc, rd); vec3 perp = oc + rd * tca; float b = length(perp);
      if (b >= R && dist > R) {   // trường yếu: góc lệch alpha = 2 rs / b
        vec3 dir = normalize(rd - perp / b * (2.0 * rs / b));
        gl_FragColor = vec4(background(c + perp + dir * dist * 3.0, dir), 1.0); return;
      }
      if (spin.x > 0.01) { gl_FragColor = vec4(traceKerr(c, n, data, spin.x, spin.y, rd), 1.0); return; }
      vec3 p = oc; if (dist > R) p += rd * (tca - sqrt(R * R - b * b));
      vec3 v = rd, hv = cross(p, v); float h2 = dot(hv, hv);
      vec3 col = vec3(0.0); float trans = 1.0; bool captured = false;
      for (int i = 0; i < 240; i++) {
        if (i >= uSteps) break;
        float r = length(p);
        if (r < rs * 1.01) { captured = true; break; }
        if (r > R * 1.001 && dot(p, v) > 0.0) break;
        float dt = clamp(0.085 * (r - 0.75 * rs), 0.04 * rs, 0.12 * r);
        // trắc địa ánh sáng Schwarzschild: d2x/dl2 = -3/2 rs h^2 x / r^5
        v += -1.5 * rs * h2 * p / (r * r * r * r * r) * dt;
        vec3 pn = p + v * dt;
        float s0 = dot(p, n), s1 = dot(pn, n);
        if (spin.y < 0.5 && s0 * s1 < 0.0 && trans > 0.02) {
          vec4 d = disk(mix(p, pn, s0 / (s0 - s1)), v, n, rs, data.y, data.z);
          col += trans * d.a * d.rgb; trans *= 1.0 - d.a;
        }
        p = pn;
        if (i == uSteps - 1 && length(p) < 4.0 * rs) captured = true;
      }
      if (!captured) { vec3 dir = normalize(v); col += trans * background(c + p + dir * dist * 3.0, dir); }
      gl_FragColor = vec4(col, 1.0);
    }`
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 },
    uChroma: { value: 0.0008 }, uVignette: { value: 0.16 }, uGrain: { value: 0.003 },
    uTexel: { value: new THREE.Vector2(1 / Math.max(1, window.innerWidth), 1 / Math.max(1, window.innerHeight)) },
    uSharp: { value: 0.18 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uFlash, uChroma, uVignette, uGrain, uSharp;
    uniform vec2 uTexel; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float d = dot(c, c);
      vec2 off = c * d * uChroma;
      vec3 center = texture2D(tDiffuse, vUv).rgb;
      vec3 col = uChroma > 1e-5
        ? vec3(texture2D(tDiffuse, vUv + off).r, center.g, texture2D(tDiffuse, vUv - off).b)
        : center;
      if (uSharp > 0.001) {
        vec3 blur = 0.25 * (
          texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb +
          texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb
        );
        col = max(vec3(0.0), col + (col - blur) * uSharp);
      }
      col += vec3(1.0, 0.85, 0.65) * uFlash * (1.0 - d * 1.2);
      col = aces(col * 1.14);
      col = pow(col, vec3(0.95));
      col *= 1.0 - smoothstep(0.22, 0.88, d * 1.6) * uVignette;
      if (uGrain > 0.0001) col += (h(vUv * 1024.0 + uTime) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};
try {
  if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
    const pr = renderer.getPixelRatio();
    let rt;
    if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget) {
      const opts = { format: THREE.RGBAFormat };
      if (renderer.extensions.has('EXT_color_buffer_float')) opts.type = THREE.HalfFloatType;
      rt = new THREE.WebGLMultisampleRenderTarget(window.innerWidth * pr, window.innerHeight * pr, opts);
      rt.samples = Math.min(4, renderer.capabilities.maxSamples || 4);
    }
    renderer.toneMapping = THREE.NoToneMapping; // Tránh double-ACES: GradeShader đảm nhiệm 1 lần ACES chuẩn
    composer = new THREE.EffectComposer(renderer, rt);
    composer.addPass(new THREE.RenderPass(scene, camera));
    lensPass = new THREE.ShaderPass(LensShader); lensPass.enabled = false; composer.addPass(lensPass);
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.52, 0.55, 0.95);
    composer.addPass(bloomPass);
    gradePass = new THREE.ShaderPass(GradeShader);
    gradePass.renderToScreen = true;
    composer.addPass(gradePass);
    composer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
  }
} catch (err) { composer = null; gradePass = null; renderer.toneMapping = THREE.ACESFilmicToneMapping; }

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxDistance = 9000;

scene.add(new THREE.AmbientLight(0x162033, 0.36));
const sunLight = new THREE.PointLight(0xfff4e0, 2.15, 6500, 0.08);
scene.add(sunLight);

function createSoftCircleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(235,248,255,0.82)');
  g.addColorStop(0.68, 'rgba(180,220,255,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const softStarSpriteTex = createSoftCircleTexture();

const starUniforms = { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() } };
(function createStarfield() {
  const geo = new THREE.BufferGeometry();
  const count = 12000;
  const pos = new Float32Array(count * 3), cols = new Float32Array(count * 3), sizes = new Float32Array(count), phases = new Float32Array(count);
  const palette = [0xffffff, 0xbae6fd, 0xfef08a, 0xfed7aa, 0xc4b5fd, 0xfca5a5];
  for (let i = 0; i < count; i++) {
    const r = 3600 + Math.random() * 7500, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th); pos[i * 3 + 2] = r * Math.cos(ph);
    const c = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    const dim = 0.4 + Math.random() * 0.6;
    cols[i * 3] = c.r * dim; cols[i * 3 + 1] = c.g * dim; cols[i * 3 + 2] = c.b * dim;
    sizes[i] = 1.3 + Math.pow(Math.random(), 10) * 9;
    phases[i] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: starUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uPR; attribute vec3 aColor; attribute float aSize, aPhase;
      varying vec3 vC; varying float vS;
      void main(){
        float tw = 0.78 + 0.22 * sin(uTime * (1.2 + aPhase * 2.5) + aPhase * 60.0);
        vC = aColor * tw; vS = aSize;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPR * 1.15;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vS;
      void main(){
        vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0;
        float core = exp(-r * r * 7.0), halo = exp(-r * 3.5) * 0.3;
        float spike = (exp(-abs(p.x) * 55.0) + exp(-abs(p.y) * 55.0)) * exp(-r * 2.2) * smoothstep(7.0, 10.0, vS);
        float a = core + halo + spike * 0.8;
        gl_FragColor = vec4(vC * (1.0 + step(5.0, vS) * 1.2), a);
      }`
  }));
  pts.frustumCulled = false;
  scene.add(pts);
})();

