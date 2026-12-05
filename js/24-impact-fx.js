// ==================== VA CHẠM HÀNH TINH NHIỀU GIAI ĐOẠN (minh họa) ====================
// lún + móp -> phun vật chất theo hướng va -> bề mặt đỏ nóng nguội dần + đĩa mảnh vỡ. Kết cục khối lượng vẫn do resolveImpact (js/12) tính.
(function () {
  const PRESS = 1.1, LIFE = 22;
  let hits = [], fx = [];
  // kind: 0 đá/giọt nóng chảy · 1 bụi đĩa · 2 mây hơi mềm
  const vs = `attribute vec3 aVel; attribute float aSeed, aKind; uniform float uT, uPR, uR; varying float vH, vSeed, vKind;
    void main(){
      vec3 p; float size;
      if (aKind > 0.5 && aKind < 1.5) {
        float rr = uR * (1.35 + aVel.y * 1.3), a = aVel.x + uT * 1.8 / pow(rr / uR, 1.5);
        p = vec3(cos(a) * rr, aVel.z * uR * 0.05, sin(a) * rr) * mix(0.75, 1.0, smoothstep(0.0, 3.0, uT));
        size = 0.007 + pow(aSeed, 6.0) * 0.045;
      } else {
        p = aVel * uR * ((1.0 - exp(-uT * 0.9)) * 1.5 + uT * 0.07);
        size = aKind > 1.5 ? (0.25 + aSeed * 0.45) * (1.0 + uT * 0.5) : 0.006 + pow(aSeed, 8.0) * 0.08;
      }
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(uR * size * uPR * 900.0 / -mv.z, 1.0, aKind > 1.5 ? 90.0 : 12.0);
      vH = exp(-uT * (0.1 + aSeed * 0.3)); vSeed = aSeed; vKind = aKind; }`;
  const fs = `uniform float uT; varying float vH, vSeed, vKind;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      vec3 c = mix(vec3(0.45, 0.37, 0.31), vec3(0.95, 0.24, 0.03), smoothstep(0.08, 0.55, vH));
      c = mix(c, vec3(1.0, 0.9, 0.62), smoothstep(0.6, 1.0, vH * (0.6 + vSeed * 0.5)));
      float fade = 1.0 - smoothstep(13.0, 22.0, uT), a;
      if (vKind > 1.5) a = 0.075 * pow(1.0 - d, 1.5) * exp(-uT * 0.3);
      else if (vKind > 0.5) a = (0.2 + 0.4 * vSeed) * (1.0 - d * d);
      else a = (0.55 + 0.45 * vSeed) * (1.0 - smoothstep(0.5, 1.0, d));
      gl_FragColor = vec4(c, a * fade); }`;
  // bề mặt: biển magma quanh điểm va, lớp vỏ nguội đen dần, khe nứt phát sáng
  const glowFS = `uniform float uT; uniform vec3 uAxis; varying vec3 vP; ${sharedNoiseGLSL}
    float fbm(vec3 p){ float v = 0.0, a = 0.55; for (int i = 0; i < 5; i++) { v += a * noise3(p); p = p * 2.13 + 1.7; a *= 0.5; } return v; }
    void main(){ vec3 n = normalize(vP);
      float warp = fbm(n * 3.0), heat = exp(-uT * 0.11);
      float near = smoothstep(-0.35, 0.95, dot(n, uAxis) + (warp - 0.5) * 0.9);
      float ridge = 1.0 - abs(fbm(n * 6.0 + warp * 2.5) * 2.0 - 1.05);
      float crack = pow(clamp(ridge, 0.0, 1.0), 7.0);
      float sea = smoothstep(0.55, 1.0, near * heat + (fbm(n * 11.0) - 0.5) * 0.45);
      float h = clamp(max(sea, crack * (0.25 + near)) * heat * 1.15, 0.0, 1.0);
      vec3 c = mix(vec3(0.07, 0.035, 0.025), vec3(0.8, 0.12, 0.01), smoothstep(0.05, 0.45, h));
      c = mix(c, vec3(1.0, 0.55, 0.06), smoothstep(0.4, 0.75, h));
      c = mix(c, vec3(1.0, 0.93, 0.7), smoothstep(0.75, 1.0, h));
      float cover = clamp(near * 0.9 + h, 0.0, 0.96) * (1.0 - smoothstep(14.0, 22.0, uT));
      gl_FragColor = vec4(c, cover); }`;

  const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  function spawn(pos, axis, R, target) {
    const RING = 6000, JET = 2400, PUFF = 260, N = RING + JET + PUFF;
    const vel = new Float32Array(N * 3), seed = new Float32Array(N), kind = new Float32Array(N);
    const jets = Array.from({ length: 34 }, () => ({ d: rnd().addScaledVector(axis, 1.2).normalize(), sp: 0.5 + Math.random() * 1.5 }));
    const clumps = Array.from({ length: 26 }, () => [Math.random() * 6.2832, Math.random()]);
    for (let i = 0; i < N; i++) {
      seed[i] = Math.random();
      if (i < RING) {                                           // đĩa: nền mịn + cụm kéo thành vệt
        const c = clumps[i % clumps.length], clump = i % 3 === 0;
        const rr = clump ? c[1] + (Math.random() - 0.5) * 0.08 : Math.pow(Math.random(), 1.4);
        kind[i] = 1; vel.set([clump ? c[0] + (Math.random() - 0.5) * 1.3 : Math.random() * 6.2832, rr, (Math.random() + Math.random() - 1) * 2], i * 3);
      } else {                                                  // tia phun theo từng luồng
        const j = jets[i % jets.length], puff = i >= RING + JET;
        const v = j.d.clone().addScaledVector(rnd(), puff ? 0.3 : 0.11).normalize().multiplyScalar(j.sp * (puff ? 0.25 + Math.random() * 0.5 : 0.25 + Math.random() * 0.85));
        kind[i] = puff ? 2 : 0; v.toArray(vel, i * 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    const uT = { value: 0 };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT, uR: { value: R }, uPR: { value: renderer.getPixelRatio() } }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false }));
    pts.frustumCulled = false; pts.position.copy(pos); pts.rotation.x = 0.12; scene.add(pts);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ uniforms: { uT, uAxis: { value: axis.clone() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: glowFS, transparent: true, depthWrite: false }));
    glow.position.copy(pos); scene.add(glow);
    fx.push({ pts, glow, uT, target, off: target ? pos.clone().sub(target.pos) : null, R });
  }
  const drop = (f) => { for (const o of [f.pts, f.glow]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } };

  const _impact = resolveImpact;
  resolveImpact = function (big, small) {
    if (big._hit || small._hit) return;
    const axis = small.pos.clone().sub(big.pos); if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0);
    const geo = impactGeometry(big, small);
    const h = { big, small, t: 0, from: axis.length(), axis: axis.normalize(), pins: [big.isPinned, small.isPinned], geo };
    if (geo.sinT > 0.06 && geo.vhat) {                      // va xiên: đạn đi thẳng theo quỹ đạo tương đối tới điểm chạm sâu nhất
      const b = Math.min(geo.b, geo.sum * 0.999);
      h.ob = { rel0: geo.rel.clone(), pend: geo.perp.clone().multiplyScalar(geo.sinT > geo.bcrit ? b : Math.min(b, big.radius * 0.75)) };
      h.axis = geo.perp.clone().multiplyScalar(b).addScaledVector(geo.vhat, -Math.sqrt(geo.sum * geo.sum - b * b)).normalize();
    }
    big._hit = small._hit = true; big.isPinned = small.isPinned = true; small.parentBody = null;
    hits.push(h);
      };
  const _cc = collisionCounts;
  collisionCounts = function (a, b) { return (a._hit || b._hit) ? false : _cc(a, b); };
  const _tp = isTidalPrimary;
  isTidalPrimary = function (v, p) { return v._hit ? false : _tp(v, p); };

  function release(h) {
    for (const [b, pin] of [[h.big, h.pins[0]], [h.small, h.pins[1]]]) { delete b._hit; b.isPinned = pin; b.group.scale.setScalar(b.radius / b.baseRadius); }
  }
  function update(dt) {
    if (isPaused) return;
    const step = Math.min(dt, 0.05);
    for (const h of hits.slice()) {
      const { big, small } = h;
      if (!bodies.includes(big) || !bodies.includes(small)) { hits.splice(hits.indexOf(h), 1); release(h); continue; }
      h.t += step;
      const u = Math.min(1, h.t / PRESS);
      if (h.ob) small.pos.copy(big.pos).add(h.ob.rel0.clone().lerp(h.ob.pend, u));
      else small.pos.copy(big.pos).addScaledVector(h.axis, h.from + (big.radius * 0.75 - h.from) * u);
      small.group.position.copy(small.pos);
      for (const [b, k] of [[small, 0.55], [big, 0.14]]) {          // dẹt theo trục va, phình ngang
        const s = b.radius / b.baseRadius;
        b.group.lookAt(b === small ? big.pos : small.pos);
        b.group.scale.set(s * (1 + k * u * 0.6), s * (1 + k * u * 0.6), s * (1 - k * u));
      }
      if (u < 1) continue;
      hits.splice(hits.indexOf(h), 1);
      const point = big.pos.clone().addScaledVector(h.axis, big.radius), R = Math.max(1.2, big.radius), center = big.pos.clone();
      release(h);
      const before = new Set(bodies);
      const sw = spawnShockwave, sc = spawnDebrisCloud;      // bỏ vỏ cầu và đám hạt kiểu cũ
      spawnShockwave = spawnDebrisCloud = function () {};
      impactGeoOverride = h.geo;
      try { _impact(big, small); } finally { impactGeoOverride = null; spawnShockwave = sw; spawnDebrisCloud = sc; }
      const left = bodies.includes(big) ? big : null;
      spawn(center, h.axis, left ? left.radius * 1.03 : R, left);
      for (const b of bodies) if (!before.has(b)) b.pos.y += (Math.random() - 0.5) * R;   // bớt cảm giác xếp vòng đều
      spawnImpactFX(point, R, 0xff9a4a);
    }
    for (const f of fx.slice()) {
      f.uT.value += step;
      if (f.target && bodies.includes(f.target)) { f.pts.position.copy(f.target.pos); f.glow.position.copy(f.target.pos); f.glow.scale.setScalar(f.target.radius * 1.03); }
      else { f.glow.scale.setScalar(f.R); if (f.target || !f.off) f.glow.visible = false; }
      if (f.uT.value > LIFE) { drop(f); fx.splice(fx.indexOf(f), 1); }
    }
  }
  const _step = stepPhysics;
  stepPhysics = function (dt) { _step(dt); update(dt); };
  const _load = loadScenario;
  loadScenario = function (name) { hits = []; fx.forEach(drop); fx = []; _load(name); };
  window.IMPACT = { get hits() { return hits; }, get fx() { return fx; } };
})();
