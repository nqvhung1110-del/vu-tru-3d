// ==================== HÀNH TINH VỠ THÀNH MẢNG LỚN (chỉ khi Q/Q* >= 1; hình ảnh minh họa) ====================
// Cầu được chia thành các mảng kiểu Voronoi; mỗi mảng gồm mặt vỏ + mặt gãy nóng đỏ nối về lõi.
(function () {
  const PIECES = 30, LIFE = 20;
  let lastQ = 0, lastColor = '#a8a29e', breaks = [];
  const _outcome = impactOutcome;
  impactOutcome = function () { const o = _outcome.apply(this, arguments); lastQ = o.q; return o; };
  const _resolve = resolveImpact;
  resolveImpact = function (big, small) { if (!big._hit && !small._hit) lastColor = (big.cfg && big.cfg.color) || '#a8a29e'; _resolve(big, small); };

  const vs = `attribute float aIn; varying float vIn; varying vec3 vP, vW;
    void main(){ vIn = aIn; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const fbmGLSL = `float fbm(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise3(p); p = p * 2.17 + 1.3; a *= 0.5; } return v; }`;
  const fs = `uniform float uT; uniform vec3 uColor, uSun, uCore; varying float vIn; varying vec3 vP, vW; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      float e = 0.025, h0 = fbm(vP * 11.0);                          // gồ ghề giả bằng nhiễu
      vec3 gr = vec3(fbm((vP + vec3(e,0,0)) * 11.0), fbm((vP + vec3(0,e,0)) * 11.0), fbm((vP + vec3(0,0,e)) * 11.0)) - h0;
      n = normalize(n - (gr - n * dot(gr, n)) * 7.0);
      float sun = max(dot(n, normalize(uSun - vW)), 0.0), back = max(dot(n, normalize(uCore - vW)), 0.0), heat = exp(-uT * 0.13);
      float g = fbm(vP * 5.0);
      vec3 rock = mix(uColor * 0.55, vec3(0.16, 0.13, 0.11), vIn) * (0.35 + 1.3 * g * g * 1.6);
      vec3 c = rock * (0.045 + 1.35 * sun) + vec3(1.0, 0.27, 0.03) * back * heat * 0.45 * (0.3 + g);
      float vein = pow(clamp(1.0 - abs(fbm(vP * 4.5 + g * 2.0) * 2.0 - 0.97), 0.0, 1.0), 24.0);
      float depth = clamp((0.96 - length(vP)) * 2.6, 0.0, 1.0);
      float h = clamp((vein * (0.35 + vIn) + vIn * depth * depth * smoothstep(0.35, 0.7, g)) * heat * 1.5, 0.0, 1.0);
      c = mix(c, vec3(0.75, 0.09, 0.0), smoothstep(0.04, 0.35, h));
      c = mix(c, vec3(1.6, 0.55, 0.05), smoothstep(0.35, 0.7, h));
      c = mix(c, vec3(1.8, 1.5, 0.9), smoothstep(0.75, 1.0, h));
      gl_FragColor = vec4(c, 1.0); }`;
  const coreFS = `uniform float uT; varying vec3 vP; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){ float g = fbm(vP * 4.0 + uT * 0.25), h = clamp((g - 0.3) * 2.2, 0.0, 1.0) * exp(-uT * 0.1);
      vec3 c = mix(vec3(0.12, 0.02, 0.01), vec3(1.2, 0.25, 0.01), smoothstep(0.05, 0.55, h));
      gl_FragColor = vec4(mix(c, vec3(1.8, 1.4, 0.7), smoothstep(0.6, 1.0, h)), 1.0); }`;
  // khói bụi + lửa: hạt lớn, rìa loang theo nhiễu
  const dustVS = `attribute vec3 aDir; attribute float aSp, aSeed; uniform float uT, uR, uPR; varying float vSeed;
    void main(){ vec3 p = aDir * uR * (0.5 + aSp * ((1.0 - exp(-uT * 0.7)) * 2.4 + uT * 0.1));
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(uR * (0.35 + aSeed * 0.7) * (0.6 + uT * 0.22) * uPR * 900.0 / -mv.z, 1.0, 220.0); vSeed = aSeed; }`;
  const dustFS = `uniform float uT; varying float vSeed; ${sharedNoiseGLSL} ${fbmGLSL}
    void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
      float puff = smoothstep(0.28, 0.72, fbm(vec3(q * 4.5, vSeed * 30.0 + uT * 0.12))) * (1.0 - smoothstep(0.35, 1.0, d));
      float fire = exp(-uT * (0.5 + vSeed * 0.7));
      vec3 c = mix(vec3(0.14, 0.1, 0.085), vec3(1.5, 0.5, 0.07), fire);
      gl_FragColor = vec4(c, puff * (0.13 + 0.2 * fire) * (1.0 - smoothstep(7.0, 17.0, uT))); }`;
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
    const uni = { uT: f.uT, uColor: { value: new THREE.Color(lastColor) }, uSun: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, extensions: { derivatives: true } });
    const axis = f.glow.material.uniforms.uAxis.value;
    const list = chunks().map((c) => {
      const holder = new THREE.Group(), mesh = new THREE.Mesh(c.g, mat);
      mesh.position.copy(c.mid).negate(); mesh.updateMatrix(); holder.add(mesh); scene.add(holder);   // xoay quanh tâm của chính mảng
      const near = Math.max(0, c.dir.dot(axis));
      return { holder, mid: c.mid, dir: c.dir, sp: 0.45 + near * 0.9 + Math.random() * 0.4, spin: rnd(), w: 0.05 + Math.random() * 0.3, delay: (1 - near) * 0.45 + Math.random() * 0.15 };
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: { uT: f.uT },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: coreFS }));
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
    breaks.push({ f, list, mat, hidden, core, dust });
  }
  const drop = (b) => { for (const o of [b.core, b.dust]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } b.hidden.forEach(x => { x.group.visible = true; }); for (const c of b.list) { scene.remove(c.holder); c.holder.children[0].geometry.dispose(); } b.mat.dispose(); };
  function place(b) {
    const t = b.f.uT.value, R = b.f.R, star = bodies.find(x => x.kind === 'star');
    b.mat.uniforms.uSun.value.copy(star ? star.pos : camera.position);
    const s = R * (1 - THREE.MathUtils.smoothstep(t, LIFE * 0.7, LIFE));
    b.mat.uniforms.uCore.value.copy(b.f.pts.position);
    b.core.position.copy(b.f.pts.position); b.dust.position.copy(b.f.pts.position);
    b.core.scale.setScalar(Math.max(1e-4, R * 0.55 * (1 - THREE.MathUtils.smoothstep(t, 2, 12))));
    for (const c of b.list) {
      const u = Math.max(0, t - c.delay), spread = (1 - Math.exp(-u * 0.55)) * 1.9 + u * 0.06;
      c.holder.position.copy(c.mid).multiplyScalar(R).addScaledVector(c.dir, R * spread * c.sp).add(b.f.pts.position);
      c.holder.scale.setScalar(Math.max(1e-4, s));
      c.holder.quaternion.setFromAxisAngle(c.spin, u * c.w);
    }
  }
  const _step = stepPhysics;
  stepPhysics = function (dt) {
    _step(dt);
    for (const f of IMPACT.fx) if (!f.broke) { f.broke = true; if (lastQ >= 1) create(f); }
    for (const b of breaks.slice()) {
      if (!IMPACT.fx.includes(b.f) || b.f.uT.value > LIFE) { drop(b); breaks.splice(breaks.indexOf(b), 1); continue; }
      place(b);
      if (b.f.uT.value > 7) b.hidden.forEach(x => { x.group.visible = true; });
    }
  };
  const _load = loadScenario;
  loadScenario = function (name) { breaks.forEach(drop); breaks = []; _load(name); };
  window.SHATTER = { get breaks() { return breaks; }, get lastQ() { return lastQ; } };
})();
