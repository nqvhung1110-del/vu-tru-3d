// ==================== GÓC QUAY ĐIỆN ẢNH + LÓE SÁNG & SÓNG XUNG KÍCH BỀ MẶT ====================
// Chỉ là hình ảnh/camera, không thay đổi vật lý. Người dùng bấm hoặc cuộn chuột là trả lại camera ngay.
(function () {
  const SHOT = 8;
  let shot = null, waves = [];
  const seen = new WeakSet();
  const waveFS = `uniform float uT; uniform vec3 uAxis; varying vec3 vP; ${sharedNoiseGLSL}
    void main(){ vec3 n = normalize(vP);
      float ang = acos(clamp(dot(n, uAxis), -1.0, 1.0)) + (noise3(n * 9.0) - 0.5) * 0.25;
      float front = uT * 1.25, band = exp(-pow((ang - front) * 11.0, 2.0)) + 0.35 * exp(-pow((ang - front + 0.22) * 6.0, 2.0));
      gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.95, 0.8), band), band * (1.0 - smoothstep(2.0, 3.1, front))); }`;
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,225,170,0.8)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();

  function burst(center, axis, R) {
    const uT = { value: 0 };
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 64, 48), new THREE.ShaderMaterial({ uniforms: { uT, uAxis: { value: axis.clone() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: waveFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    shell.position.copy(center);
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flare.position.copy(center).addScaledVector(axis, R * 1.05);
    scene.add(shell, flare); waves.push({ shell, flare, uT, R });
  }
  const drop = (w) => { scene.remove(w.shell, w.flare); w.shell.geometry.dispose(); w.shell.material.dispose(); w.flare.material.dispose(); };

  function startShot(h) {
    if (!document.getElementById('chk-cine').checked || shot) return;
    const side = new THREE.Vector3(-h.axis.z, 0, h.axis.x); if (side.lengthSq() < 1e-6) side.set(0, 0, 1); side.normalize();
    const R = Math.max(1.5, h.big.radius);
    shot = { t: 0, center: h.big.pos.clone(), big: h.big, from: camera.position.clone(), fromT: controls.target.clone(),
      dir: side.addScaledVector(h.axis, 0.45).add(new THREE.Vector3(0, 0.35, 0)).normalize(), dist: R * 11 };
  }
  const cancel = () => { shot = null; document.body.classList.remove("cine"); };
  renderer.domElement.addEventListener('pointerdown', cancel); renderer.domElement.addEventListener('wheel', cancel);

  function update(dt) {
    const step = Math.min(dt, 0.05);
    for (const h of IMPACT.hits) {
      if (!seen.has(h)) { seen.add(h); h.R = h.big.radius; h.center = h.big.pos.clone(); startShot(h); h.watch = true; waves.push({ pending: h }); }
    }
    for (const w of waves.slice()) {
      if (w.pending) {                       // chờ hai vật chạm xong mới lóe
        if (IMPACT.hits.includes(w.pending)) continue;
        waves.splice(waves.indexOf(w), 1);
        const h = w.pending; burst(h.center, h.axis, h.R);
        if (gradePass) gradePass.uniforms.uFlash.value = 0.15;
        camShake = Math.max(camShake, 1);
        continue;
      }
      if (isPaused) continue;
      w.uT.value += step;
      const t = w.uT.value;
      w.flare.scale.setScalar(w.R * (1 + 3 * (1 - Math.exp(-t * 5)))); w.flare.material.opacity = 0.7 * Math.exp(-t * 3);
      if (t > 3) { drop(w); waves.splice(waves.indexOf(w), 1); }
    }
    document.body.classList.toggle("cine", !!shot);
    if (shot && !isPaused) {
      shot.t += step;
      if (shot.big && bodies.includes(shot.big)) shot.center.copy(shot.big.pos);
      const k = Math.min(1, shot.t / 1.0), e = k * k * (3 - 2 * k);
      const d = shot.dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), shot.t * 0.09);
      const goal = shot.center.clone().addScaledVector(d, shot.dist * (1 + Math.max(0, shot.t - 2) * 0.07));
      camera.position.lerpVectors(shot.from, goal, e); controls.target.lerpVectors(shot.fromT, shot.center, e);
      if (shot.t > SHOT) shot = null;
    }
  }
  const _step = stepPhysics;
  stepPhysics = function (dt) { _step(dt); update(dt); };
  const _load = loadScenario;
  loadScenario = function (name) { cancel(); waves.filter(w => !w.pending).forEach(drop); waves = []; _load(name); };
  window.CINE = { get shot() { return shot; }, get waves() { return waves; } };
})();
