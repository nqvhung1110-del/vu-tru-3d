// ==================== HÀNH TINH VỠ THÀNH MẢNG LỚN (chỉ khi Q/Q* >= 1; hình ảnh minh họa) ====================
// Cầu được chia thành các mảng kiểu Voronoi; mỗi mảng gồm mặt vỏ + mặt gãy nóng đỏ nối về lõi.
(function () {
  const PIECES = 30, LIFE = 20;
  let lastQ = 0, lastColor = '#a8a29e', lastSecColor = '#57534e', lastEarth = false, lastMapCopy = null, breaks = [];
  const dummyTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 2;
    const x = c.getContext('2d'); x.fillStyle = '#94a3b8'; x.fillRect(0, 0, 2, 2);
    return new THREE.CanvasTexture(c);
  })();
  function cloneSurfaceTex(body) {
    try {
      const mesh = body && body.group && body.group.userData && body.group.userData.planetMesh;
      const mat = mesh && mesh.material;
      const srcTex = mat && mat.uniforms && mat.uniforms.uMap && mat.uniforms.uMap.value;
      const img = srcTex && srcTex.image;
      if (!img || !(img.width || img.naturalWidth)) return null;
      const w = Math.min(1024, img.width || img.naturalWidth), h = Math.min(512, img.height || img.naturalHeight);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    } catch (e) { return null; }
  }
  const _outcome = impactOutcome;
  impactOutcome = function () { const o = _outcome.apply(this, arguments); lastQ = o.q; return o; };
  HOOKS.impact('shatter', (big, small, next) => {
    if (!big._hit && !small._hit) {
      lastColor = (big.cfg && big.cfg.color) || '#a8a29e';
      lastSecColor = (big.cfg && big.cfg.secColor) || '#57534e';
      lastEarth = !!(big.cfg && big.cfg.texStyle === 'earth');
      if (lastMapCopy) { lastMapCopy.dispose(); lastMapCopy = null; }
      lastMapCopy = cloneSurfaceTex(big);
    }
    return next(big, small);
  }, 27);

  const vs = `attribute float aIn; varying float vIn; varying vec3 vP, vW;
    void main(){ vIn = aIn; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const fbmGLSL = `float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise3(p); p = p * 2.17 + 1.3; a *= 0.5; } return v; }`;
  const fs = `uniform float uT, uHasMap, uIsEarth; uniform sampler2D uMap; uniform vec3 uColor, uSecColor, uSun, uCore; varying float vIn; varying vec3 vP, vW; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      float e = 0.025, h0 = fbm(vP * 11.0);                          // gồ ghề giả bằng nhiễu
      vec3 gr = vec3(fbm((vP + vec3(e,0,0)) * 11.0), fbm((vP + vec3(0,e,0)) * 11.0), fbm((vP + vec3(0,0,e)) * 11.0)) - h0;
      n = normalize(n - (gr - n * dot(gr, n)) * 7.0);
      float sun = max(dot(n, normalize(uSun - vW)), 0.0), back = max(dot(n, normalize(uCore - vW)), 0.0), heat = exp(-uT * 0.13);
      float g = fbm(vP * 5.0);
      vec3 pn = normalize(vP);
      vec3 shellCol;
      if (uHasMap > 0.5) {
        vec2 suv = vec2(atan(-pn.z, pn.x) / 6.2831853 + 0.5, asin(clamp(pn.y, -1.0, 1.0)) / 3.14159265 + 0.5);
        shellCol = texture2D(uMap, suv).rgb * (0.85 + 0.3 * g);
      } else if (uIsEarth > 0.5) {
        float land = smoothstep(0.47, 0.54, fbm(pn * 2.8 + 1.4));
        vec3 ocean = vec3(0.03, 0.16, 0.42), cont = mix(vec3(0.14, 0.36, 0.12), vec3(0.62, 0.50, 0.32), smoothstep(0.4, 0.72, g));
        shellCol = mix(ocean, cont, land);
        shellCol = mix(shellCol, vec3(0.92, 0.96, 1.0), smoothstep(0.84, 0.93, abs(pn.y)));
      } else {
        shellCol = mix(uSecColor * 0.65, uColor * 0.95, smoothstep(0.25, 0.75, g)) * (0.65 + 0.75 * g);
      }
      vec3 innerRock = vec3(0.16, 0.13, 0.11) * (0.35 + 1.3 * g * g * 1.6);
      vec3 rock = mix(shellCol, innerRock, vIn);
      vec3 c = rock * (0.045 + 1.35 * sun) + vec3(1.0, 0.27, 0.03) * back * heat * 0.45 * (0.3 + g);
      float vein = pow(clamp(1.0 - abs(fbm(vP * 4.5 + g * 2.0) * 2.0 - 0.97), 0.0, 1.0), 24.0);
      float depth = clamp((0.96 - length(vP)) * 2.6, 0.0, 1.0);
      float h = clamp((vein * (0.35 + vIn) + vIn * depth * depth * smoothstep(0.35, 0.7, g)) * heat * 1.5, 0.0, 1.0);
      c = mix(c, vec3(0.75, 0.09, 0.0), smoothstep(0.04, 0.35, h));
      c = mix(c, vec3(1.6, 0.55, 0.05), smoothstep(0.35, 0.7, h));
      c = mix(c, vec3(1.8, 1.5, 0.9), smoothstep(0.75, 1.0, h));
      gl_FragColor = vec4(c, 1.0); }`;
  const coreVS = `uniform float uT; varying vec3 vP, vW; ${sharedNoiseGLSL}
    void main(){
      vec3 n = normalize(position);
      float disp = 1.0 + 0.22 * (fbm3(n * 3.8 + uT * 0.18) - 0.5) + 0.10 * sin(n.x * 9.0 + n.y * 7.0);
      vec3 pos = position * disp;
      vP = pos;
      vec4 w = modelMatrix * vec4(pos, 1.0);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const coreFS = `uniform float uT; varying vec3 vP, vW; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      float g = fbm(vP * 4.2 + uT * 0.22);
      float crack = pow(clamp(1.0 - abs(fbm(vP * 6.5 - uT * 0.12) * 2.0 - 1.0), 0.0, 1.0), 3.0);
      float h = clamp((g * 0.75 + crack * 0.85 - 0.22) * 1.45, 0.0, 1.0) * exp(-uT * 0.11);
      vec3 c = mix(vec3(0.08, 0.03, 0.02), vec3(1.15, 0.22, 0.015), smoothstep(0.06, 0.50, h));
      c = mix(c, vec3(1.75, 1.32, 0.62), smoothstep(0.58, 1.0, h));
      float rim = pow(1.0 - abs(n.z), 1.6);
      gl_FragColor = vec4(c + vec3(0.55, 0.16, 0.02) * rim * exp(-uT * 0.16), 1.0);
    }`;
  // Khói hơi đá nở đều theo quán tính (không khựng đột ngột, không còn chấm tròn bệt)
  const dustVS = `attribute vec3 aDir; attribute float aSp, aSeed; uniform float uT, uR, uPR; varying float vSeed;
    void main(){
      vec3 p = aDir * uR * (0.45 + aSp * pow(uT, 0.85) * 0.85);
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(uR * (0.35 + aSeed * 0.65) * (0.65 + uT * 0.24) * uPR * 850.0 / max(1.0, -mv.z), 2.0, 190.0);
      vSeed = aSeed;
    }`;
  const dustFS = `uniform float uT; varying float vSeed; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){
      vec2 q = gl_PointCoord - 0.5; float r2 = dot(q, q) * 4.0;
      if (r2 > 1.0) discard;
      float puff = smoothstep(0.32, 0.76, fbm(vec3(q * 4.2, vSeed * 30.0 + uT * 0.1))) * exp(-r2 * 2.8);
      float fire = exp(-uT * (0.45 + vSeed * 0.65));
      vec3 c = mix(vec3(0.18, 0.13, 0.11), vec3(1.45, 0.48, 0.08), fire);
      gl_FragColor = vec4(c, puff * (0.11 + 0.18 * fire) * (1.0 - smoothstep(8.0, 19.0, uT)));
    }`;
  const noise = (v, f) => Math.sin(v.x * f + v.y * f * 0.7) * Math.sin(v.y * f * 1.3 + v.z * f * 0.8) * Math.sin(v.z * f + v.x * f * 0.6);

  const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  function chunks() {
    const base = new THREE.IcosahedronGeometry(1, 5);
    const src = base.index ? base.toNonIndexed() : base, p = src.attributes.position;
    const seeds = Array.from({ length: PIECES }, rnd);
    const jag = (v) => v.clone().multiplyScalar(1 + 0.06 * noise(v, 7) + 0.035 * noise(v, 19) + 0.015 * noise(v, 43));
    const owner = (c) => { const w = c.clone().add(new THREE.Vector3(Math.sin(c.y * 9), Math.sin(c.z * 8), Math.sin(c.x * 10)).multiplyScalar(0.2)).add(new THREE.Vector3(noise(c, 21), noise(c, 27), noise(c, 33)).multiplyScalar(0.12)).normalize();
      let best = 0, d = -2; seeds.forEach((s, i) => { const k = s.dot(w); if (k > d) { d = k; best = i; } }); return best; };
    const parts = seeds.map(() => ({ faces: [], edges: new Map() }));
    const key = (v) => v.toArray().map(n => n.toFixed(4)).join();
    for (let i = 0; i < p.count; i += 3) {
      const t = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(p, i + j));
      const part = parts[owner(t[0].clone().add(t[1]).add(t[2]).normalize())];
      part.faces.push(t.map(jag));
      for (let j = 0; j < 3; j++) {                       // cạnh chỉ xuất hiện 1 lần = đường biên mảng
        const a = t[j], b = t[(j + 1) % 3], k = [key(a), key(b)].sort().join('|');
        part.edges.has(k) ? part.edges.delete(k) : part.edges.set(k, [jag(a), jag(b)]);
      }
    }
    return parts.filter(q => q.faces.length).map((q) => {
      const pos = [], inner = [];
      const tri = (a, b, c, f) => { for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); inner.push(f); } };
      const c = new THREE.Vector3(); q.faces.forEach(f => c.add(f[0])); c.normalize();
      for (const f of q.faces) tri(f[0], f[1], f[2], 0);
      // mảng là một phiến vỏ dày không đều (không còn là hình chóp nhọn), vách gãy lởm chởm
      const deep = (v) => 0.6 + 0.13 * noise(v, 6) + 0.08 * noise(v, 15);
      const at = (v, k) => { const m = v.clone().multiplyScalar(1 + (deep(v) - 1) * k);
        return m.add(new THREE.Vector3(noise(m, 23), noise(m, 29), noise(m, 31)).multiplyScalar(0.09 * Math.sin(Math.PI * k))); };
      for (const f of q.faces) tri(at(f[2], 1), at(f[1], 1), at(f[0], 1), 1);
      for (const [a, b] of q.edges.values()) for (let k = 0; k < 4; k++) {
        const a0 = at(a, k / 4), a1 = at(a, (k + 1) / 4), b0 = at(b, k / 4), b1 = at(b, (k + 1) / 4);
        tri(b0, a0, a1, 1); tri(b0, a1, b1, 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aIn', new THREE.Float32BufferAttribute(inner, 1));
      const mid = c.clone().multiplyScalar(0.8);
      return { g, mid, dir: c };
    });
  }

  function create(f) {
    const ownMap = lastMapCopy; lastMapCopy = null;
    const uni = {
      uT: f.uT, uColor: { value: new THREE.Color(lastColor) }, uSecColor: { value: new THREE.Color(lastSecColor) },
      uHasMap: { value: ownMap ? 1.0 : 0.0 }, uIsEarth: { value: lastEarth ? 1.0 : 0.0 },
      uMap: { value: ownMap || dummyTex },
      uSun: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }
    };
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, extensions: { derivatives: true } });
    const axis = f.glow.material.uniforms.uAxis.value;
    const list = chunks().map((c) => {
      const holder = new THREE.Group(), mesh = new THREE.Mesh(c.g, mat);
      mesh.position.copy(c.mid).negate(); mesh.updateMatrix(); holder.add(mesh); scene.add(holder);   // xoay quanh tâm của chính mảng
      const near = Math.max(0, c.dir.dot(axis));
      return { holder, mid: c.mid, dir: c.dir, sp: 0.45 + near * 0.9 + Math.random() * 0.4, spin: rnd(), w: 0.05 + Math.random() * 0.3, delay: (1 - near) * 0.45 + Math.random() * 0.15 };
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.ShaderMaterial({
      uniforms: { uT: f.uT }, vertexShader: coreVS, fragmentShader: coreFS, extensions: { derivatives: true }
    }));
    const N = 170, dir = new Float32Array(N * 3), sp = new Float32Array(N), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { rnd().addScaledVector(axis, i % 2 ? 0.9 : 0.1).normalize().toArray(dir, i * 3); sp[i] = Math.pow(Math.random(), 1.4); seed[i] = Math.random(); }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    dg.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); dg.setAttribute('aSp', new THREE.BufferAttribute(sp, 1)); dg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uT: f.uT, uR: { value: f.R }, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: dustVS, fragmentShader: dustFS, transparent: true, depthWrite: false }));
    dust.frustumCulled = false; scene.add(core, dust);
    // mảnh-thiên-thể của resolveImpact hiện trễ để không chen ngang cảnh vỡ
    const hidden = bodies.filter(b => b.cfg && b.cfg.typeLabel === 'Mảnh vỡ va chạm' && b.coolDown > 0 && b.group.visible);
    hidden.forEach(b => { b.group.visible = false; });
    breaks.push({ f, list, mat, hidden, core, dust, ownMap });
  }
  const drop = (b) => { for (const o of [b.core, b.dust]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } b.hidden.forEach(x => { x.group.visible = true; }); for (const c of b.list) { scene.remove(c.holder); c.holder.children[0].geometry.dispose(); } b.mat.dispose(); if (b.ownMap) b.ownMap.dispose(); };
  function place(b) {
    const t = b.f.uT.value, R = b.f.R, star = bodies.find(x => x.kind === 'star');
    b.mat.uniforms.uSun.value.copy(star ? star.pos : camera.position);
    const s = R * (1 - THREE.MathUtils.smoothstep(t, LIFE * 0.7, LIFE));
    b.mat.uniforms.uCore.value.copy(b.f.pts.position);
    b.core.position.copy(b.f.pts.position); b.dust.position.copy(b.f.pts.position);
    b.core.scale.setScalar(Math.max(1e-4, R * 0.55 * (1 - THREE.MathUtils.smoothstep(t, 2, 12))));
    // Giãn nở theo quán tính thật (giảm tốc nhẹ bởi hấp dẫn tâm thay vì khựng lại như va vào tường không khí)
    for (const c of b.list) {
      const u = Math.max(0, t - c.delay);
      const spread = u * (0.42 + 0.18 / (1 + u * 0.35));
      c.holder.position.copy(c.mid).multiplyScalar(R).addScaledVector(c.dir, R * spread * c.sp).add(b.f.pts.position);
      c.holder.scale.setScalar(Math.max(1e-4, s));
      c.holder.quaternion.setFromAxisAngle(c.spin, u * c.w);
    }
  }
  HOOKS.step('shatter', () => {
    for (const f of IMPACT.fx) if (!f.broke) { f.broke = true; if (lastQ >= 1) create(f); }
    for (const b of breaks.slice()) {
      if (b.standalone) continue;
      if (!IMPACT.fx.includes(b.f) || b.f.uT.value > LIFE) { drop(b); breaks.splice(breaks.indexOf(b), 1); continue; }
      place(b);
      if (b.f.uT.value > 7) b.hidden.forEach(x => { x.group.visible = true; });
    }
  }, 27);
  HOOKS.load('shatter', { before() { breaks.forEach(drop); breaks = []; } }, 27);
  function explodeBody(body, axis) {
    if (!body || !bodies.includes(body)) return;
    lastColor = (body.cfg && body.cfg.color) || '#a8a29e';
    lastSecColor = (body.cfg && body.cfg.secColor) || '#57534e';
    lastEarth = !!(body.cfg && body.cfg.texStyle === 'earth');
    if (lastMapCopy) { lastMapCopy.dispose(); lastMapCopy = null; }
    lastMapCopy = cloneSurfaceTex(body);
    lastQ = 2.0;
    const pos = body.pos.clone(), vel = body.vel.clone(), R = Math.max(1.2, body.radius);
    const ax = (axis && axis.lengthSq() > 1e-6) ? axis.clone().normalize() : new THREE.Vector3(1, 0.25, 0.2).normalize();
    const uT = { value: 0 };
    const pts = new THREE.Object3D(); pts.position.copy(pos); scene.add(pts);
    const glow = { material: { uniforms: { uAxis: { value: ax } } } };
    const fakeFx = { pts, glow, uT, R, vel, standalone: true };
    create(fakeFx);
    const entry = breaks[breaks.length - 1];
    if (entry) entry.standalone = true;
    spawnImpactFX(pos, R * 1.15, 0xff8a30);
    spawnShockwave(pos, 0xfbbf24, R * 6.5);
    spawnShockwave(pos, 0xffffff, R * 3.0);
    if (gradePass) gradePass.uniforms.uFlash.value = Math.max(gradePass.uniforms.uFlash.value, 0.42);
    camShake = Math.max(camShake, 0.95);
    HOOKS.emit('planet-shattered', { name: body.name, pos, R });
  }
  HOOKS.step('shatter-standalone', (dt) => {
    if (isPaused) return;
    const h = Math.min(dt, 0.05);
    for (let i = breaks.length - 1; i >= 0; i--) {
      const b = breaks[i];
      if (!b.standalone) continue;
      b.f.uT.value += h;
      if (b.f.vel) b.f.pts.position.addScaledVector(b.f.vel, h * Math.min(timeSpeed, 86400) * 0.15);
      if (b.f.uT.value > LIFE) {
        scene.remove(b.f.pts);
        drop(b);
        breaks.splice(i, 1);
      } else {
        place(b);
      }
    }
  }, 27);
  window.SHATTER = { explodeBody, get breaks() { return breaks; }, get lastQ() { return lastQ; } };
})();
