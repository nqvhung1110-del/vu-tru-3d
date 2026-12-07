// ==================== ẢNH BỀ MẶT THẬT ====================
const TEX_BASE = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/textures/planets/';
const texCache = {};
function loadTex(url) {
  if (!texCache[url]) texCache[url] = new Promise((ok, fail) => {
    const l = new THREE.TextureLoader(); l.setCrossOrigin('anonymous');
    l.load(url, (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      ok(t);
    }, undefined, () => { delete texCache[url]; fail(new Error(url)); });
  });
  return texCache[url];
}
function createPhotoMaterial(map, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map }, uClouds: { value: opts.clouds || null }, uSpec: { value: opts.spec || null },
      uSunPos: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color(1.0, 0.97, 0.92) },
      uTime: { value: 0 }, uImpactHeat: { value: 0 }, uCryo: { value: 0 }, uCivLevel: { value: opts.earth ? 1.0 : 0.0 },
      uOcc0: { value: new THREE.Vector4() }, uOcc1: { value: new THREE.Vector4() }, uSunRad: { value: 9.8 }
    },
    defines: Object.assign({}, opts.clouds ? { CLOUDS: 1 } : {}, opts.spec ? { SPEC: 1 } : {}, opts.emissive ? { EMISSIVE: 1 } : {}, opts.earth ? { EARTH_PHOTO: 1 } : {}),
    vertexShader: `
      uniform vec3 uSunPos; varying vec2 vUv; varying vec3 vP, vN, vT, vB, vS, vV, vWPos;
      void main(){
        vUv = uv; vP = normalize(position);
        mat3 M = mat3(modelMatrix);
        vec3 s2 = max(vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2])), vec3(1e-6));
        vec3 t = vec3(position.z, 0.0, -position.x); t = length(t) < 1e-5 ? vec3(1.0, 0.0, 0.0) : normalize(t);
        vN = normalize(M * (normal / s2)); vT = normalize(M * t); vB = normalize(M * cross(vP, t));
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWPos = w.xyz;
        vS = uSunPos - modelMatrix[3].xyz; vV = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D uMap, uClouds, uSpec; uniform float uTime, uImpactHeat, uCryo, uCivLevel; uniform vec3 uSunColor, uSunPos;
      varying vec2 vUv; varying vec3 vP, vN, vT, vB, vS, vV, vWPos;
      ${sharedNoiseGLSL} ${eclipseShadowGLSL}
      void main(){
        vec3 N0 = normalize(vN), T = normalize(vT), B = normalize(vB), L = normalize(vS + vec3(1e-4)), V = normalize(vV), P = normalize(vP);
        vec3 a = texture2D(uMap, vUv).rgb;
      #ifdef EMISSIVE
        gl_FragColor = vec4(a * (0.5 + 0.7 * max(dot(N0, V), 0.0)) * 1.2, 1.0);
      #else
        // Tạo độ nổi bề mặt nhẹ từ gradient độ sáng của ảnh thật
        vec2 du = vec2(0.0012, 0.0), dv = vec2(0.0, 0.0024);
        float lumR = dot(texture2D(uMap, vUv + du).rgb, vec3(0.3, 0.59, 0.11));
        float lumL = dot(texture2D(uMap, vUv - du).rgb, vec3(0.3, 0.59, 0.11));
        float lumU = dot(texture2D(uMap, vUv + dv).rgb, vec3(0.3, 0.59, 0.11));
        float lumD = dot(texture2D(uMap, vUv - dv).rgb, vec3(0.3, 0.59, 0.11));
        float ocean = 0.0;
      #ifdef SPEC
        ocean = texture2D(uSpec, vUv).r;
      #endif
        float bumpScale = (1.0 - ocean) * 1.35;
        vec3 N = normalize(N0 - bumpScale * (T * (lumR - lumL) + B * (lumU - lumD)));
        float ndl0 = dot(N0, L), day = smoothstep(-0.08, 0.18, ndl0);
        float diff = max(dot(N, L), 0.0) * day;
        float cloudShade = 1.0;
      #ifdef CLOUDS
        vec2 cuv = vec2(fract(vUv.x + uTime * 0.0014), vUv.y);
        float cl = texture2D(uClouds, cuv).a;
        vec2 off = vec2(dot(L, T) * 0.0035, dot(L, B) * 0.0035);
        float cs = texture2D(uClouds, vec2(fract(cuv.x + off.x), clamp(cuv.y + off.y, 0.0, 1.0))).a;
        cloudShade = mix(1.0, 0.52, cs);
      #endif
        vec3 ecl = eclipseFactor(vWPos, uSunPos);
        float term = exp(-ndl0 * ndl0 * 24.0);
        vec3 sunTint = mix(uSunColor, vec3(1.0, 0.52, 0.22), term * 0.42) * ecl;
        vec3 col = a * (0.012 + diff * 1.18 * cloudShade * sunTint);
      #ifdef SPEC
        vec3 H = normalize(L + V);
        float nh = max(dot(N0, H), 0.0);
        col += sunTint * ocean * cloudShade * (pow(nh, 140.0) * 0.95 + pow(nh, 24.0) * 0.12) * step(0.0, ndl0);
      #endif
      #ifdef EARTH_PHOTO
        // Tán xạ Rayleigh viền khí quyển & ánh đèn thành phố mặt đêm
        float rim = pow(1.0 - clamp(dot(N0, V), 0.0, 1.0), 3.6);
        col += vec3(0.26, 0.54, 0.98) * uSunColor * rim * 0.52 * smoothstep(-0.22, 0.4, ndl0);
        float night = smoothstep(0.05, -0.22, ndl0);
        float landMask = clamp(1.0 - ocean * 1.1, 0.0, 1.0) * (1.0 - smoothstep(0.68, 0.88, abs(P.y)));
        float city = smoothstep(0.56, 0.80, fbm3(P * 11.0 + 4.0)) * smoothstep(0.66, 0.84, noise3(P * 72.0)) * landMask;
        float clHide = 1.0;
        #ifdef CLOUDS
          clHide = 1.0 - cl * 0.82;
        #endif
        col += vec3(1.0, 0.72, 0.36) * city * night * clHide * 1.45 * clamp(uCivLevel, 0.0, 1.5);
      #endif
      #ifdef CLOUDS
        vec3 cloudCol = vec3(0.96, 0.97, 1.0) * mix(uSunColor, vec3(1.0, 0.56, 0.28), term * 0.55) * (0.018 + smoothstep(-0.14, 0.65, ndl0) * 1.06 * ecl);
        col = mix(col, cloudCol, cl * 0.90);
      #endif
        if (uCryo > 0.01) {
          float frost = clamp(uCryo * (0.65 + 0.55 * fbm3(P * 6.0)), 0.0, 1.0);
          vec3 iceC = vec3(0.82, 0.92, 1.0) * (0.04 + max(ndl0, 0.0) * 1.06 * uSunColor * ecl);
          col = mix(col, iceC, frost * 0.90);
        }
        if (uImpactHeat > 0.01) {
          float crack = pow(clamp(1.0 - abs(fbm3(P * 7.5 + 2.0) * 2.0 - 1.0), 0.0, 1.0), 3.8);
          float lava = clamp(uImpactHeat * (0.35 + 0.95 * crack), 0.0, 1.0);
          col = mix(col, mix(vec3(1.1, 0.24, 0.02), vec3(1.85, 0.88, 0.26), lava), lava * 0.88);
        }
        gl_FragColor = vec4(col, 1.0);
      #endif
      }`
  });
}
function setSurface(body, mat) {
  const ud = body.group.userData, mesh = ud.planetMesh || ud.starMesh;
  const prev = mesh.material;
  mesh.material = mat; animatedShaders.push(mat);
  if (prev && prev !== mat) {
    const idx = animatedShaders.indexOf(prev);
    if (idx !== -1) animatedShaders.splice(idx, 1);
    prev.dispose();
  }
  if (ud.planetMesh) { ud.surfMat = mat; delete ud.earthMat; }
}
function applyRealTexture(body) {
  const box = document.getElementById('chk-photo');
  if (!box || !box.checked || !body.group.userData.planetMesh) return;
  let job = null;
  if (body.cfg.texStyle === 'earth') job = Promise.all([loadTex(TEX_BASE + 'earth_atmos_2048.jpg'), loadTex(TEX_BASE + 'earth_clouds_1024.png'), loadTex(TEX_BASE + 'earth_specular_2048.jpg')]).then(([m, c, sp]) => createPhotoMaterial(m, { clouds: c, spec: sp, earth: true }));
  else if (body.kind === 'moon' && body.name.includes('(Moon)')) job = loadTex(TEX_BASE + 'moon_1024.jpg').then(m => createPhotoMaterial(m));
  if (job) job.then(mat => { if (bodies.includes(body)) setSurface(body, mat); })
    .catch(() => showToast('⚠ Không tải được ảnh bề mặt (kiểm tra mạng) — dùng đồ họa tính toán'));
}

// ==================== LƯU / TẢI VŨ TRỤ ====================
function serializeUniverse(keepState) {   // keepState=true: bản chụp KHÔNG đổi mô phỏng (dùng cho Hoàn tác / tự lưu)
  if (!keepState) processDust(1e9);                      // dồn bụi đĩa còn treo vào vật chủ trước khi lưu
  let special = null;
  if (typeof merger !== 'undefined' && merger) special = { kind: 'merger', params: Object.assign({}, mergerParams), t: merger.st.t };
  else if (window.GWSIM && GWSIM.state) special = { kind: 'gwmerger', prm: Object.assign({}, GWSIM.prm), tM: GWSIM.state.tM };
  else if (window.MW && MW.state) special = { kind: 'milkyway', t: MW.state.t };
  const data = { version: 1, scenario: currentScenario, time: elapsedSimSeconds, special, bodies: special ? [] : bodies.map(b => ({
    cfg: Object.assign({}, b.cfg, { name: b.name, typeLabel: b.typeLabel, kind: b.kind, solarMass: b.solarMass, radiusKm: b.radiusKm, luminosity: b.luminosity, baseTempK: b.baseTempK,
      greenhouseK: b.greenhouseK, albedo: b.albedo, internalHeatK: b.internalHeatK, impactHeatK: b.impactHeatK, orbitIncl: b.orbitIncl,
      ageYears: b.ageYears, isRedGiant: b.isRedGiant, giantExpansion: b.giantExpansion, giantFactor: b.giantExpansion, isPinned: b.isPinned, isRepulsor: b.isRepulsor, desc: b.desc, distStr: b.distStr, spin: b.spin,
      x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: b.vel.x, vy: b.vel.y, vz: b.vel.z, parentBody: null, orbitRadius: b.orbitRadius, orbitAngle: b.orbitAngle }),
    parent: b.parentBody ? bodies.indexOf(b.parentBody) : -1 })) };
  if (keepState && !special) for (const d of dustLedger) {            // chụp mà không phá: cộng bụi đang treo vào vật chủ TRONG BẢN CHỤP
    const t = bodies.includes(d.target) ? d.target : bodies.filter(rockyBody).sort((a, b) => a.pos.distanceToSquared(d.target.pos) - b.pos.distanceToSquared(d.target.pos))[0];
    if (t) data.bodies[bodies.indexOf(t)].cfg.solarMass += d.mass;
  }
  return data;
}
function restoreUniverse(data) {
  HOOKS.emit('before-change', 'tải vũ trụ', 'force');
  if (!data || data.version !== 1 || !Array.isArray(data.bodies) || !data.bodies.every(e => e && e.cfg && typeof e.cfg.kind === 'string' && isFinite(e.cfg.solarMass) && isFinite(e.cfg.radiusKm))) throw new Error('bad file');
  clearUniverse();
  if (window.GWSIM && GWSIM.state && GWSIM.stop) GWSIM.stop();
  if (window.MW && MW.state && MW.stop) MW.stop();
  currentScenario = String(data.scenario || 'solar'); elapsedSimSeconds = Number(data.time) || 0;
  const sel = document.getElementById('scenario-select'); if (sel && [...sel.options].some(o => o.value === currentScenario)) sel.value = currentScenario;
  if (data.special && data.special.kind === 'merger') {
    if (data.special.params) {
      Object.assign(mergerParams, data.special.params);
      [['q', 'mg-q'], ['rp', 'mg-rp'], ['incl', 'mg-incl'], ['rate', 'mg-rate']].forEach(([k, id]) => {
        const el = document.getElementById(id), out = document.getElementById(id + '-v');
        if (el) { el.value = mergerParams[k]; if (out) out.textContent = el.value; }
      });
    }
    startMerger(data.special.t || 0);
    return;
  }
  if (data.special && data.special.kind === 'gwmerger' && window.GWSIM && GWSIM.restore) {
    GWSIM.restore(data.special);
    return;
  }
  if (data.special && data.special.kind === 'milkyway' && window.MW && MW.restore) {
    MW.restore(data.special);
    return;
  }
  const made = data.bodies.map(e => addBody(Object.assign({}, e.cfg)));
  data.bodies.forEach((e, i) => { if (made[e.parent]) made[i].parentBody = made[e.parent]; });
}
document.getElementById('btn-save').addEventListener('click', () => {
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
  if (key !== 'rate') el.addEventListener('change', () => { if (merger) { HOOKS.emit('before-change', 'sửa tham số sáp nhập thiên hà', 'user'); startMerger(); } });
});
document.getElementById('mg-restart').addEventListener('click', startMerger);

loadScenario('solar');
syncHudOffset();
