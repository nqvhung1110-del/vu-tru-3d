// ==================== LƯỚI KHÔNG-THỜI GIAN 3D MƯỢT ====================
const MAX_WELLS = 16;
const spacetimeUniforms = {
  uWells: { value: Array.from({ length: MAX_WELLS }, () => new THREE.Vector4(0, 0, 0, 1)) },
  uWellCount: { value: 0 },
  uTime: { value: 0 }
};

const spacetimeMesh = (function createSpacetimeFabric() {
  const size = 820;
  const segs = 120;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: spacetimeUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform vec4 uWells[${MAX_WELLS}];
      uniform int uWellCount;
      varying vec3 vWorldPos;
      varying float vCurvature;
      varying float vViewDist;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float totalDip = 0.0;
        for (int i = 0; i < ${MAX_WELLS}; i++) {
          if (i >= uWellCount) break;
          vec2 d = wp.xz - uWells[i].xy;
          float distSq = dot(d, d);
          float depth = uWells[i].z;
          float soft = uWells[i].w;
          totalDip += depth / sqrt(distSq + soft * soft);
        }
        wp.y -= totalDip;
        vWorldPos = wp.xyz;
        vCurvature = totalDip;
        vec4 mvPos = viewMatrix * wp;
        vViewDist = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      varying float vCurvature;
      varying float vViewDist;

      float gridLine(vec2 coord, float spacing, float width) {
        vec2 g = abs(fract(coord / spacing - 0.5) - 0.5) * spacing;
        return 1.0 - smoothstep(0.0, width, min(g.x, g.y));
      }

      void main() {
        float radialFade = 1.0 - smoothstep(230.0, 405.0, length(vWorldPos.xz));
        if (radialFade <= 0.001) discard;

        float aa = clamp(vViewDist * 0.0012, 0.2, 0.55);
        float grid = max(gridLine(vWorldPos.xz, 12.0, aa) * 0.45, gridLine(vWorldPos.xz, 48.0, aa * 1.4) * 0.88);
        float stress = clamp(abs(vCurvature) / 22.0, 0.0, 1.0);
        vec3 baseColor = vec3(0.14, 0.44, 0.85);
        vec3 wellColor = vCurvature >= 0.0 ? vec3(0.7, 0.92, 1.0) : vec3(0.82, 0.45, 1.0);
        gl_FragColor = vec4(mix(baseColor, wellColor, stress), grid * radialFade * (0.26 + stress * 0.52));
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -4.2;
  scene.add(mesh);
  return mesh;
})();

// ==================== GLSL SHADERS ====================
let sharedNoiseGLSL = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, amp = 0.5;
    for (int i = 0; i < 5; i++) { v += amp * noise(p); p = p * 2.04 + vec2(1.7, 9.2); amp *= 0.5; }
    return v;
  }
`;

sharedNoiseGLSL += `
  float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x){
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1.0,0.0,0.0)), f.x), mix(hash3(i + vec3(0.0,1.0,0.0)), hash3(i + vec3(1.0,1.0,0.0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0.0,0.0,1.0)), hash3(i + vec3(1.0,0.0,1.0)), f.x), mix(hash3(i + vec3(0.0,1.0,1.0)), hash3(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.02 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }
`;

// ---- Skydome: Ngân Hà + tinh vân ----
const skyBakeMesh = new THREE.Mesh(new THREE.SphereGeometry(20000, 48, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    varying vec3 vDir; ${sharedNoiseGLSL}
    void main(){
      vec3 d = normalize(vDir);
      float lat = dot(d, normalize(vec3(0.3, 1.0, 0.2)));
      float band = exp(-lat * lat * 12.0);
      float milky = band * (0.35 + 0.9 * fbm3(d * 9.0));
      milky *= 1.0 - 0.7 * smoothstep(0.52, 0.78, fbm3(d * 14.0 + 7.0)) * band;
      vec3 col = vec3(0.008, 0.012, 0.028);
      col += vec3(0.50, 0.50, 0.66) * milky * 0.24;
      col += vec3(0.95, 0.62, 0.40) * pow(band, 3.0) * 0.14 * fbm3(d * 5.0 + 2.0);
      col += vec3(0.60, 0.10, 0.38) * smoothstep(0.55, 0.9, fbm3(d * 2.2 + 11.0)) * 0.16;
      col += vec3(0.10, 0.32, 0.70) * smoothstep(0.55, 0.9, fbm3(d * 2.6 - 5.0)) * 0.15;
      col += vec3(0.9) * pow(noise3(d * 260.0), 22.0) * 0.9 * (0.4 + band);
      gl_FragColor = vec4(col, 1.0);
    }`
}));
// Bầu trời tính bằng fbm rất nặng nếu vẽ mỗi khung hình -> nướng 1 lần vào cube map rồi chỉ lấy mẫu.
const skyMesh = (function bakeSky() {
  const bakeScene = new THREE.Scene(); bakeScene.add(skyBakeMesh);
  const half = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  const rtOpts = { format: THREE.RGBAFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  if (half) rtOpts.type = THREE.HalfFloatType;
  const cubeRT = new THREE.WebGLCubeRenderTarget(1024, rtOpts);
  new THREE.CubeCamera(1, 40000, cubeRT).update(renderer, bakeScene);
  skyBakeMesh.geometry.dispose(); skyBakeMesh.material.dispose();
  const m = new THREE.Mesh(new THREE.SphereGeometry(20000, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uCube: { value: cubeRT.texture } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp samplerCube; uniform samplerCube uCube; varying vec3 vDir; void main(){ gl_FragColor = vec4(textureCube(uCube, normalize(vDir)).rgb, 1.0); }`
  }));
  m.renderOrder = -10; scene.add(m); return m;
})();

// ---- Sprite tia sáng cho sao ----
function createStarburstTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,240,200,0.5)');
  g.addColorStop(0.4, 'rgba(255,200,120,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'lighter';
  for (let a = 0; a < 4; a++) {
    x.save(); x.translate(128, 128); x.rotate(a * Math.PI / 4 + 0.2);
    const lg = x.createLinearGradient(-128, 0, 128, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, `rgba(255,255,255,${a % 2 ? 0.22 : 0.5})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg; x.fillRect(-128, -1.2, 256, 2.4); x.restore();
  }
  return new THREE.CanvasTexture(c);
}
const starburstTex = createStarburstTexture();

// ---- Khí quyển phụ thuộc hướng Mặt Trời ----
const _ORIGIN = new THREE.Vector3();
function nearestLightPos(b) {
  let best = null, bd = 1e30;
  for (const o of bodies) {
    if (o.kind === 'star' || o.kind === 'whitedwarf' || o.kind === 'quasar') {
      const d = o.pos.distanceToSquared(b.pos);
      if (d < bd) { bd = d; best = o; }
    }
  }
  return best ? best.pos : _ORIGIN;
}
function createAtmosphereMaterial(colorHex, power, intensity) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uPower: { value: power }, uIntensity: { value: intensity }, uSunPos: { value: new THREE.Vector3() } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `
      varying vec3 vNV, vVP, vWN, vWC;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vVP = -mv.xyz; vNV = normalize(normalMatrix * normal);
        vWN = normalize(mat3(modelMatrix) * normal); vWC = modelMatrix[3].xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor, uSunPos; uniform float uPower, uIntensity;
      varying vec3 vNV, vVP, vWN, vWC;
      void main(){
        float rim = clamp(dot(-normalize(vNV), normalize(vVP)), 0.0, 1.0);
        float lit = dot(normalize(vWN), normalize(uSunPos - vWC));
        float day = smoothstep(-0.3, 0.5, lit), term = exp(-lit * lit * 6.76);
        vec3 col = mix(uColor, vec3(1.0, 0.5, 0.22), term * 0.55);
        gl_FragColor = vec4(col * 1.3, clamp(pow(rim, uPower) * uIntensity * (0.05 + 0.95 * day), 0.0, 1.0));
      }`
  });
}

