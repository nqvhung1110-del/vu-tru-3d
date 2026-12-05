// ==================== MẢNH ĐÁ 3D SAU VA CHẠM (chỉ là hình ảnh, không có khối lượng) ====================
// InstancedMesh: mỗi loại hình đá 1 draw call. Thời gian lấy từ IMPACT.fx nên tự đứng yên khi bấm Dừng.
(function () {
  const COUNT = 140, SHAPES = 3;                       // mỗi hình 140 viên
  let sets = [];
  const vs = `attribute float aHot; varying vec3 vW; varying float vHot;
    void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vHot = aHot; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const fs = `uniform vec3 uSun, uCore; uniform float uT; varying vec3 vW; varying float vHot; ${sharedNoiseGLSL}
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));                       // pháp tuyến phẳng => góc cạnh
      float sun = max(dot(n, normalize(uSun - vW)), 0.0);
      float glowLit = max(dot(n, normalize(uCore - vW)), 0.0) * exp(-uT * 0.15);   // ánh đỏ hắt từ bề mặt nóng
      float grain = noise3(vW * 9.0);
      vec3 c = vec3(0.30, 0.25, 0.22) * (0.7 + 0.6 * grain) * (0.12 + 1.25 * sun) + vec3(1.0, 0.3, 0.04) * glowLit * 0.55;
      float h = vHot * exp(-uT * 0.22);
      c += vec3(1.0, 0.42, 0.06) * h * smoothstep(0.42, 0.75, noise3(vW * 4.0)) * 1.8;     // vệt nóng chảy
      gl_FragColor = vec4(c, 1.0); }`;

  const geos = Array.from({ length: SHAPES }, () => {  // khối 20 mặt bị bóp méo
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, k = new Map();
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i), key = v.toArray().map(n => n.toFixed(3)).join();
      if (!k.has(key)) k.set(key, 0.6 + Math.random() * 0.75);
      v.multiplyScalar(k.get(key)); p.setXYZ(i, v.x, v.y * 0.75, v.z);
    }
    return g;
  });
  const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();

  function create(f) {
    const axis = f.glow.material.uniforms.uAxis.value;
    const uni = { uSun: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uT: f.uT };
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, extensions: { derivatives: true } });
    const meshes = geos.map((base) => {
      const g = base.clone(), hot = new Float32Array(COUNT), rocks = [];
      for (let i = 0; i < COUNT; i++) {
        const orbit = i % 3 === 0;
        rocks.push({ orbit, dir: rnd().addScaledVector(axis, 1.25).normalize(), sp: 0.15 + Math.pow(Math.random(), 1.7) * 1.4,
          ang: Math.random() * 6.2832, rr: 1.35 + Math.random() * 1.2, y: (Math.random() - 0.5) * 0.16,
          size: 0.014 + Math.pow(Math.random(), 5) * 0.13, spin: rnd(), w: 0.4 + Math.random() * 3 });
        hot[i] = Math.pow(Math.random(), 1.5);
      }
      g.setAttribute('aHot', new THREE.InstancedBufferAttribute(hot, 1));
      const m = new THREE.InstancedMesh(g, mat, COUNT); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m); return { m, rocks };
    });
    sets.push({ f, meshes, mat });
  }
  const drop = (s) => { for (const { m } of s.meshes) { scene.remove(m); m.geometry.dispose(); } s.mat.dispose(); };

  const dummy = new THREE.Object3D();
  function place(s) {
    const t = s.f.uT.value, R = s.f.R, c = s.f.pts.position;
    const star = bodies.find(b => b.kind === 'star');
    s.mat.uniforms.uSun.value.copy(star ? star.pos : camera.position); s.mat.uniforms.uCore.value.copy(c);
    const fade = 1 - THREE.MathUtils.smoothstep(t, 15, 22);
    for (const { m, rocks } of s.meshes) {
      rocks.forEach((r, i) => {
        if (r.orbit) {
          const a = r.ang + t * 1.8 / Math.pow(r.rr, 1.5), rr = R * r.rr;
          dummy.position.set(Math.cos(a) * rr, r.y * R, Math.sin(a) * rr);
          dummy.scale.setScalar(R * r.size * fade * Math.min(1, t / 2));
        } else {
          dummy.position.copy(r.dir).multiplyScalar(R * (1 + r.sp * ((1 - Math.exp(-t * 0.9)) * 1.6 + t * 0.07)));
          dummy.scale.setScalar(R * r.size * fade);
        }
        dummy.position.add(c);
        dummy.quaternion.setFromAxisAngle(r.spin, t * r.w);
        dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  }
  const _step = stepPhysics;
  stepPhysics = function (dt) {
    _step(dt);
    for (const f of IMPACT.fx) if (!f.rocks) { f.rocks = true; create(f); }
    for (const s of sets.slice()) {
      if (!IMPACT.fx.includes(s.f)) { drop(s); sets.splice(sets.indexOf(s), 1); continue; }
      place(s);
    }
  };
  const _load = loadScenario;
  loadScenario = function (name) { sets.forEach(drop); sets = []; _load(name); };
  window.ROCKS = { get sets() { return sets; } };
})();
