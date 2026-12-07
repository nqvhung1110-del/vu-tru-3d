// ==================== SIÊU TÂN TINH NHIỀU GIAI ĐOẠN (minh họa) ====================
// co lõi -> lóe sáng + sóng xung kích -> tàn dư dạng sợi giãn chậm dần. Mọi giai đoạn đứng yên khi bấm Dừng.
(function () {
  const COLLAPSE = 1.4, LIFE = 28;
  let pending = [], remnants = [];
  const vs = `attribute vec3 aDir; attribute float aSp, aSeed; uniform float uT, uPR, uR; varying float vSp, vSeed;
    void main(){ float grow = uR * (1.0 - exp(-uT * 0.35)) + uT * 0.9;
      vec3 wob = vec3(sin(aSeed * 40.0 + uT * 0.7), sin(aSeed * 71.0 + uT * 0.5), sin(aSeed * 23.0 + uT * 0.6)) * grow * 0.025;
      vec4 mv = modelViewMatrix * vec4(aDir * aSp * grow + wob, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp((1.0 + aSeed * 1.6) * (1.0 + uT * 0.08) * uPR * 220.0 / -mv.z, 1.0, 48.0); vSp = aSp; vSeed = aSeed; }`;
  const fs = `uniform float uT, uLife; varying float vSp, vSeed;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      vec3 c = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.65, 0.2), smoothstep(0.45, 0.75, vSp));
      c = mix(c, vec3(0.95, 0.16, 0.25), smoothstep(0.78, 1.02, vSp));
      c = mix(vec3(1.0), c, smoothstep(0.0, 3.0, uT));
      float a = exp(-d * d * 3.0) * (0.2 + 0.3 * vSeed) * (1.0 - smoothstep(uLife * 0.55, uLife, uT));
      gl_FragColor = vec4(c, a); }`;

  const rndDir = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  function spawnRemnant(pos, R) {
    const FIL = 150, PER = 130, n = FIL * PER;
    const dir = new Float32Array(n * 3), sp = new Float32Array(n), seed = new Float32Array(n);
    for (let f = 0, i = 0; f < FIL; f++) {                    // mỗi sợi là một đường đi ngẫu nhiên trên vỏ cầu
      const d = rndDir(), drift = rndDir().multiplyScalar(0.006), base = 0.45 + Math.random() * 0.55;
      for (let k = 0; k < PER; k++, i++) {
        d.add(drift).addScaledVector(rndDir(), 0.008).normalize();
        d.toArray(dir, i * 3); sp[i] = base + Math.sin(k * 0.09 + f) * 0.05; seed[i] = Math.random();
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aSp', new THREE.BufferAttribute(sp, 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uLife: { value: LIFE }, uR: { value: R }, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m); pts.position.copy(pos); pts.frustumCulled = false; scene.add(pts);
    remnants.push(pts);
  }
  const drop = (p) => { scene.remove(p); p.geometry.dispose(); p.material.dispose(); };

  HOOKS.starEnd('supernova', (star, next) => {
    if (!star || star.solarMass < 8) return next(star);      // sao nhẹ: giữ tinh vân hành tinh như cũ
    if (star._sn) return;
    star._sn = true; pending.push({ star, t: 0, next });
    HOOKS.emit('supernova-collapse', { star });
    showToast(`⚠️ Lõi của ${star.name} đang sụp đổ…`);
  }, 23);
  function update(dt) {
    if (isPaused) return;
    const h = Math.min(dt, 0.05);
    for (const p of pending.slice()) {
      const s = p.star;
      if (!bodies.includes(s)) { pending.splice(pending.indexOf(p), 1); continue; }
      p.t += h;
      const u = Math.min(1, p.t / COLLAPSE);
      s.group.scale.setScalar(s.radius / s.baseRadius * (1 - 0.82 * u * u * u) * (1 + 0.04 * Math.sin(p.t * 45) * u));
      if (u < 1) continue;
      pending.splice(pending.indexOf(p), 1);
      const pos = s.pos.clone(), R = Math.max(45, Math.min(110, s.radius * 6)), mStar = s.solarMass, nameStar = s.name;
      const _sw = spawnShockwave;                            // thay 3 quả cầu cũ bằng 2 sóng lệch kích thước
      spawnShockwave = function () {};
      try { p.next(s); } finally { spawnShockwave = _sw; }
      // Liên kết chéo: bức xạ & sóng xung kích thổi bay khí quyển và nung nóng hành tinh gần đó
      for (const b of bodies) {
        if (b.kind !== 'planet' && b.kind !== 'moon') continue;
        const d = b.pos.distanceTo(pos);
        if (d < 240) {
          b.impactHeatK = Math.min(3100, (b.impactHeatK || 0) + 1900 / (1 + d / 32));
          if (b.greenhouseK) b.greenhouseK *= Math.min(0.95, 0.25 + (d / 240) * 0.7);
        }
      }
      spawnShockwave(pos, 0xffffff, R * 0.6); spawnShockwave(pos, 0x7dd3fc, R * 1.5, false);
      spawnRemnant(pos, R);
      if (gradePass) gradePass.uniforms.uFlash.value = 0.6;
      camShake = Math.max(camShake, 1);
      HOOKS.emit('supernova-boom', { pos, mass: mStar, name: nameStar, R });
    }
    for (const r of remnants.slice()) {
      r.material.uniforms.uT.value += h; r.rotation.y += h * 0.015;
      if (r.material.uniforms.uT.value > LIFE) { drop(r); remnants.splice(remnants.indexOf(r), 1); }
    }
  }
  HOOKS.step('supernova', update, 23);
  HOOKS.load('supernova', { before() { pending = []; remnants.forEach(drop); remnants = []; } }, 23);
  window.SN = { get remnants() { return remnants; }, get pending() { return pending; } };
})();
