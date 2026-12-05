// ==================== ẢNH BỀ MẶT THẬT ====================
const TEX_BASE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/textures/planets/';
const texCache = {};
function loadTex(url) {
  if (!texCache[url]) texCache[url] = new Promise((ok, fail) => {
    const l = new THREE.TextureLoader(); l.setCrossOrigin('anonymous');
    l.load(url, (t) => { t.anisotropy = renderer.capabilities.getMaxAnisotropy(); ok(t); }, undefined, () => { delete texCache[url]; fail(new Error(url)); });
  });
  return texCache[url];
}
function createPhotoMaterial(map, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uClouds: { value: opts.clouds || null }, uSpec: { value: opts.spec || null }, uSunPos: { value: new THREE.Vector3() }, uTime: { value: 0 } },
    defines: Object.assign({}, opts.clouds ? { CLOUDS: 1 } : {}, opts.spec ? { SPEC: 1 } : {}, opts.emissive ? { EMISSIVE: 1 } : {}),
    vertexShader: `
      uniform vec3 uSunPos; varying vec2 vUv; varying vec3 vN, vS, vV;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal);
        vS = uSunPos - modelMatrix[3].xyz; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform sampler2D uMap, uClouds, uSpec; uniform float uTime; varying vec2 vUv; varying vec3 vN, vS, vV;
      void main(){
        vec3 N = normalize(vN), L = normalize(vS + vec3(1e-4)), V = normalize(vV);
        vec3 a = texture2D(uMap, vUv).rgb;
      #ifdef EMISSIVE
        gl_FragColor = vec4(a * (0.5 + 0.7 * max(dot(N, V), 0.0)) * 1.2, 1.0);
      #else
        float ndl = dot(N, L), day = max(ndl, 0.0);
        vec3 col = a * (0.015 + day * 1.15);
      #ifdef SPEC
        col += vec3(1.0, 0.95, 0.85) * texture2D(uSpec, vUv).r * pow(max(dot(N, normalize(L + V)), 0.0), 90.0) * 0.55 * step(0.0, ndl);
      #endif
      #ifdef CLOUDS
        float cl = texture2D(uClouds, vUv + vec2(uTime * 0.0018, 0.0)).a;
        col = mix(col, vec3(0.96) * (0.02 + smoothstep(-0.1, 0.7, ndl)), cl * 0.9);
      #endif
        gl_FragColor = vec4(col, 1.0);
      #endif
      }`
  });
}
function setSurface(body, mat) {
  const ud = body.group.userData, mesh = ud.planetMesh || ud.starMesh;
  mesh.material = mat; animatedShaders.push(mat);
  if (ud.planetMesh) { ud.surfMat = mat; delete ud.earthMat; }
}
function applyRealTexture(body) {
  const box = document.getElementById('chk-photo');
  if (!box || !box.checked || !body.group.userData.planetMesh) return;
  let job = null;
  if (body.cfg.texStyle === 'earth') job = Promise.all([loadTex(TEX_BASE + 'earth_atmos_2048.jpg'), loadTex(TEX_BASE + 'earth_clouds_1024.png'), loadTex(TEX_BASE + 'earth_specular_2048.jpg')]).then(([m, c, sp]) => createPhotoMaterial(m, { clouds: c, spec: sp }));
  else if (body.kind === 'moon' && body.name.includes('(Moon)')) job = loadTex(TEX_BASE + 'moon_1024.jpg').then(m => createPhotoMaterial(m));
  if (job) job.then(mat => { if (bodies.includes(body)) setSurface(body, mat); })
    .catch(() => showToast('⚠ Không tải được ảnh bề mặt (kiểm tra mạng) — dùng đồ họa tính toán'));
}

// ==================== LƯU / TẢI VŨ TRỤ ====================
function serializeUniverse(keepState) {   // keepState=true: bản chụp KHÔNG đổi mô phỏng (dùng cho Hoàn tác / tự lưu)
  if (!keepState) processDust(1e9);                      // dồn bụi đĩa còn treo vào vật chủ trước khi lưu
  const data = { version: 1, scenario: currentScenario, time: elapsedSimSeconds, bodies: bodies.map(b => ({
    cfg: Object.assign({}, b.cfg, { name: b.name, typeLabel: b.typeLabel, kind: b.kind, solarMass: b.solarMass, radiusKm: b.radiusKm, luminosity: b.luminosity, baseTempK: b.baseTempK,
      ageYears: b.ageYears, isRedGiant: b.isRedGiant, giantExpansion: b.giantExpansion, giantFactor: b.giantExpansion, isPinned: b.isPinned, isRepulsor: b.isRepulsor, desc: b.desc, distStr: b.distStr, spin: b.spin,
      x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: b.vel.x, vy: b.vel.y, vz: b.vel.z, parentBody: null, orbitRadius: b.orbitRadius, orbitAngle: b.orbitAngle }),
    parent: b.parentBody ? bodies.indexOf(b.parentBody) : -1 })) };
  if (keepState) for (const d of dustLedger) {            // chụp mà không phá: cộng bụi đang treo vào vật chủ TRONG BẢN CHỤP
    const t = bodies.includes(d.target) ? d.target : bodies.filter(rockyBody).sort((a, b) => a.pos.distanceToSquared(d.target.pos) - b.pos.distanceToSquared(d.target.pos))[0];
    if (t) data.bodies[bodies.indexOf(t)].cfg.solarMass += d.mass;
  }
  return data;
}
function restoreUniverse(data) {
  HOOKS.emit('before-change', 'tải vũ trụ', 'force');
  if (!data || data.version !== 1 || !Array.isArray(data.bodies) || !data.bodies.every(e => e && e.cfg && typeof e.cfg.kind === 'string' && isFinite(e.cfg.solarMass) && isFinite(e.cfg.radiusKm))) throw new Error('bad file');
  clearUniverse();
  currentScenario = String(data.scenario || 'solar'); elapsedSimSeconds = Number(data.time) || 0;
  const made = data.bodies.map(e => addBody(Object.assign({}, e.cfg)));
  data.bodies.forEach((e, i) => { if (made[e.parent]) made[i].parentBody = made[e.parent]; });
}
document.getElementById('btn-save').addEventListener('click', () => {
  if (window.GWSIM && GWSIM.state) { showToast('Chế độ sóng hấp dẫn chưa hỗ trợ lưu'); return; }
  if (merger) { showToast('Chế độ sáp nhập thiên hà chưa hỗ trợ lưu'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(serializeUniverse(), null, 1)], { type: 'application/json' }));
  a.download = 'vu-tru.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  showToast('💾 Đã lưu vũ trụ ra file vu-tru.json');
});
document.getElementById('btn-load').addEventListener('click', () => document.getElementById('file-load').click());
document.getElementById('file-load').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => { restoreUniverse(JSON.parse(t)); showToast('📂 Đã tải vũ trụ'); }).catch(() => showToast('⚠ File lưu không hợp lệ'));
  e.target.value = '';
});
document.getElementById('btn-skin').addEventListener('click', () => {
  if (!selectedBody || !(selectedBody.group.userData.planetMesh || selectedBody.group.userData.starMesh)) { showToast('Chỉ dán ảnh được lên hành tinh, mặt trăng hoặc sao'); return; }
  document.getElementById('file-skin').click();
});
document.getElementById('file-skin').addEventListener('change', (e) => {
  const f = e.target.files[0], body = selectedBody; if (!f || !body) return;
  const rd = new FileReader();
  rd.onload = () => loadTex(rd.result).then(m => { setSurface(body, createPhotoMaterial(m, { emissive: !!body.group.userData.starMesh })); showToast('🖼️ Đã dán ảnh bề mặt'); }).catch(() => showToast('⚠ Không đọc được ảnh'));
  rd.readAsDataURL(f); e.target.value = '';
});
document.getElementById('impact-close').addEventListener('click', () => document.getElementById('impact-report').classList.remove('show'));
[['q', 'mg-q'], ['rp', 'mg-rp'], ['incl', 'mg-incl'], ['rate', 'mg-rate']].forEach(([key, id]) => {
  const el = document.getElementById(id), out = document.getElementById(id + '-v');
  el.value = mergerParams[key]; out.textContent = el.value;
  el.addEventListener('input', () => { mergerParams[key] = parseFloat(el.value); out.textContent = el.value; });
  if (key !== 'rate') el.addEventListener('change', () => { if (merger) startMerger(); });
});
document.getElementById('mg-restart').addEventListener('click', startMerger);

loadScenario('solar');
syncHudOffset();
