// ==================== HỆ HẠT VA CHẠM (cầu lửa, tia lửa, bụi) ====================
const FX_MAX = 6000;
const fxPos = new Float32Array(FX_MAX * 3), fxInfo = new Float32Array(FX_MAX * 3), fxTint = new Float32Array(FX_MAX * 3), fxVel = new Float32Array(FX_MAX * 3);
const fxAge = new Float32Array(FX_MAX), fxLife = new Float32Array(FX_MAX), fxS0 = new Float32Array(FX_MAX), fxHeat = new Float32Array(FX_MAX), fxGrow = new Float32Array(FX_MAX), fxDrag = new Float32Array(FX_MAX);
for (let i = 0; i < FX_MAX; i++) fxInfo[i * 3] = 1;
let fxHead = 0, fxLive = 0, camShake = 0;
const fxGeo = new THREE.BufferGeometry();
const fxPosAttr = new THREE.BufferAttribute(fxPos, 3).setUsage(THREE.DynamicDrawUsage);
const fxInfoAttr = new THREE.BufferAttribute(fxInfo, 3).setUsage(THREE.DynamicDrawUsage);
fxGeo.setAttribute('position', fxPosAttr);
fxGeo.setAttribute('aInfo', fxInfoAttr);
fxGeo.setAttribute('aTint', new THREE.BufferAttribute(fxTint, 3).setUsage(THREE.DynamicDrawUsage));
const fxUniforms = { uScale: { value: 800 }, uPR: { value: renderer.getPixelRatio() } };
const fxPoints = new THREE.Points(fxGeo, new THREE.ShaderMaterial({
  uniforms: fxUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uScale, uPR; attribute vec3 aInfo, aTint; varying vec3 vC;
    void main(){
      float t = aInfo.x;
      if (t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec3(0.0); return; }
      float heat = aInfo.z * (1.0 - t * 0.85);
      vec3 c = heat > 0.75 ? mix(vec3(1.0, 0.8, 0.45), vec3(1.0, 0.97, 0.9), (heat - 0.75) * 4.0)
             : heat > 0.4 ? mix(vec3(1.0, 0.4, 0.08), vec3(1.0, 0.8, 0.45), (heat - 0.4) / 0.35)
             : mix(vec3(0.16, 0.05, 0.035), vec3(1.0, 0.4, 0.08), heat / 0.4);
      float fade = smoothstep(0.0, 0.05, t) * (1.0 - t) * (1.0 - t);
      vC = c * aTint * (0.35 + heat * 2.4) * fade;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(max(1.4 * uPR, aInfo.y * uScale / max(0.1, -mv.z)), 0.0, 320.0);
    }`,
  fragmentShader: `
    varying vec3 vC;
    void main(){ vec2 p = gl_PointCoord - 0.5; float a = exp(-dot(p, p) * 20.0); gl_FragColor = vec4(vC, a); }`
}));
fxPoints.frustumCulled = false;
scene.add(fxPoints);

function fxEmit(px, py, pz, vx, vy, vz, life, size, heat, grow, drag, tr, tg, tb) {
  const i = fxHead, k = i * 3; fxHead = (fxHead + 1) % FX_MAX;
  fxPos[k] = px; fxPos[k + 1] = py; fxPos[k + 2] = pz;
  fxVel[k] = vx; fxVel[k + 1] = vy; fxVel[k + 2] = vz;
  fxTint[k] = tr; fxTint[k + 1] = tg; fxTint[k + 2] = tb;
  fxAge[i] = 0; fxLife[i] = life; fxS0[i] = size; fxHeat[i] = heat; fxGrow[i] = grow; fxDrag[i] = drag;
  fxInfo[k] = 0; fxInfo[k + 1] = size; fxInfo[k + 2] = heat; fxLive++;
}
function updateFX(dt) {
  if (fxLive <= 0) return;
  let alive = 0;
  for (let i = 0; i < FX_MAX; i++) {
    if (fxAge[i] >= fxLife[i]) continue;
    const k = i * 3;
    fxAge[i] += dt;
    const t = fxAge[i] / fxLife[i];
    if (t >= 1) { fxInfo[k] = 1; continue; }
    const d = Math.exp(-fxDrag[i] * dt);
    fxVel[k] *= d; fxVel[k + 1] *= d; fxVel[k + 2] *= d;
    fxPos[k] += fxVel[k] * dt; fxPos[k + 1] += fxVel[k + 1] * dt; fxPos[k + 2] += fxVel[k + 2] * dt;
    fxInfo[k] = t; fxInfo[k + 1] = fxS0[i] * (1 + fxGrow[i] * t);
    alive++;
  }
  fxLive = alive;
  fxPosAttr.needsUpdate = true; fxInfoAttr.needsUpdate = true;
}
const impactLight = new THREE.PointLight(0xffa860, 0, 400, 1.2);
scene.add(impactLight);

function spawnImpactFX(pos, R, hex) {
  const tint = new THREE.Color(hex).lerp(new THREE.Color(1, 1, 1), 0.55);
  const r = Math.random;
  const dir = new THREE.Vector3();
  const rs = () => { const u = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - u * u); return dir.set(q * Math.cos(a), u, q * Math.sin(a)); };
  fxEmit(pos.x, pos.y, pos.z, 0, 0, 0, 0.4, R * 10, 1.3, 0.5, 0, 1, 0.95, 0.85);
  for (let i = 0; i < 60; i++) {
    rs(); const sp = R * (0.4 + r() * 1.6);
    fxEmit(pos.x + dir.x * R * 0.3, pos.y + dir.y * R * 0.3, pos.z + dir.z * R * 0.3, dir.x * sp, dir.y * sp, dir.z * sp, 1.6 + r() * 2.4, R * (1.6 + r() * 2.2), 0.85 + r() * 0.3, 1.2, 1.1, tint.r, tint.g, tint.b);
  }
  for (let i = 0; i < 260; i++) {
    rs(); const sp = R * (2 + Math.pow(r(), 2) * 9);
    fxEmit(pos.x, pos.y, pos.z, dir.x * sp, dir.y * sp, dir.z * sp, 1.5 + r() * 4, R * (0.1 + r() * 0.22), 0.6 + r() * 0.5, -0.4, 0.35, tint.r, tint.g, tint.b);
  }
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.2832, sp = R * (1.2 + r() * 2.2);
    fxEmit(pos.x, pos.y, pos.z, Math.cos(a) * sp, (r() - 0.5) * 0.3 * sp, Math.sin(a) * sp, 3 + r() * 3, R * (0.9 + r() * 1.2), 0.35 + r() * 0.25, 1.8, 0.8, tint.r, tint.g, tint.b);
  }
  impactLight.position.copy(pos); impactLight.color.copy(tint);
  impactLight.distance = 200 + R * 40;
  impactLight.intensity = Math.max(impactLight.intensity, Math.min(40, 6 + R * 3));
  camShake = Math.max(camShake, Math.min(1.2, R * 0.08));
  if (gradePass) gradePass.uniforms.uFlash.value = Math.max(gradePass.uniforms.uFlash.value, Math.min(0.35, R * 0.03));
}


// ==================== MẢNH VỠ: 1 draw call, hấp dẫn thật cho dòng thủy triều ====================
const DEB_MAX = 2600;
const debP = new Float64Array(DEB_MAX * 3), debV = new Float64Array(DEB_MAX * 3), debRGB = new Float32Array(DEB_MAX * 3);
const debAge = new Float32Array(DEB_MAX), debLife = new Float32Array(DEB_MAX), debMass = new Float32Array(DEB_MAX), debSize = new Float32Array(DEB_MAX);
const debMode = new Uint8Array(DEB_MAX);          // 0 trống · 1 đạn đạo (giây thực) · 2 rơi theo hấp dẫn (giây mô phỏng)
const debGPos = new Float32Array(DEB_MAX * 3), debGCol = new Float32Array(DEB_MAX * 3), debGSize = new Float32Array(DEB_MAX);
let debHead = 0, debTop = 0;
const debGeo = new THREE.BufferGeometry();
const debPosAttr = new THREE.BufferAttribute(debGPos, 3).setUsage(THREE.DynamicDrawUsage);
const debColAttr = new THREE.BufferAttribute(debGCol, 3).setUsage(THREE.DynamicDrawUsage);
const debSizeAttr = new THREE.BufferAttribute(debGSize, 1).setUsage(THREE.DynamicDrawUsage);
debGeo.setAttribute('position', debPosAttr); debGeo.setAttribute('aColor', debColAttr); debGeo.setAttribute('aSize', debSizeAttr);
const debPoints = new THREE.Points(debGeo, new THREE.ShaderMaterial({
  uniforms: { uScale: fxUniforms.uScale, uPR: fxUniforms.uPR }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uScale, uPR; attribute vec3 aColor; attribute float aSize; varying vec3 vC;
    void main(){
      if (aSize <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec3(0.0); return; }
      vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = aColor;
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 1.8 * uPR, 40.0 * uPR);
    }`,
  fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC, exp(-d * d * 3.5) * (1.0 - smoothstep(0.8, 1.0, d))); }`
}));
debPoints.frustumCulled = false; debPoints.renderOrder = 5;
scene.add(debPoints);

function debEmit(mode, px, py, pz, vx, vy, vz, life, size, r, g, b, mass) {
  const i = debHead, k = i * 3; debHead = (debHead + 1) % DEB_MAX;
  debP[k] = px; debP[k + 1] = py; debP[k + 2] = pz; debV[k] = vx; debV[k + 1] = vy; debV[k + 2] = vz;
  debRGB[k] = r; debRGB[k + 1] = g; debRGB[k + 2] = b;
  debAge[i] = 0; debLife[i] = life; debSize[i] = size; debMode[i] = mode; debMass[i] = mass || 0;
  if (i + 1 > debTop) debTop = i + 1;
}
function debrisClear() {
  debMode.fill(0); debTop = 0; debHead = 0; debGSize.fill(0); debSizeAttr.needsUpdate = true;
}

