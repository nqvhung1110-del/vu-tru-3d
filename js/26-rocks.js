// ==================== MẢNH ĐÁ 3D SAU VA CHẠM (v24: TEXTURE OBJECT-SPACE · QUỸ ĐẠO ĐẠN ĐẠO/KEPLER THẬT) ====================
(function () {
  const COUNT = 52, SHAPES = 5;   // 5 dáng mảnh vỡ sắc cạnh khác nhau × 52 = 260 mảnh (đỡ rối như sỏi rác, silhouette sắc hơn hẳn)
  let sets = [];

  // FIX CHÍ MẠNG v24: truyền tọa độ cục bộ vObj thay vì tọa độ thế giới vW để vân đá/dung nham dính chặt vào từng viên đá khi xoay!
  const vs = `
    attribute float aHot;
    varying vec3 vObj, vW; varying float vHot;
    void main(){
      vObj = position;
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vW = w.xyz; vHot = aHot;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;

  const fs = `
    uniform vec3 uSun, uCore; uniform float uT;
    varying vec3 vObj, vW; varying float vHot;
    ${sharedNoiseGLSL}
    void main(){
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));                       // vát cạnh tự nhiên của đá gãy
      vec3 toSun = normalize(uSun - vW + vec3(1e-4));
      vec3 toCore = normalize(uCore - vW + vec3(1e-4));
      float sun = max(dot(n, toSun), 0.0);
      float coreBounce = max(dot(n, toCore), 0.0) * exp(-uT * 0.14);
      // Vân khoáng chất tính theo vObj -> dính chặt trên đá khi đá lăn xoay!
      float g1 = noise3(vObj * 3.8 + 1.3), g2 = noise3(vObj * 10.5 + 4.1);
      vec3 basalt = mix(vec3(0.16, 0.15, 0.145), vec3(0.36, 0.31, 0.27), g1 * 0.65 + g2 * 0.35);
      vec3 c = basalt * (0.045 + 1.28 * sun) + vec3(1.0, 0.32, 0.05) * coreBounce * 0.38;
      // Chỉ các mặt gãy nóng hướng về tâm mới có vệt than hồng nguội dần (không loang vàng giả tạo cả viên)
      float h = vHot * exp(-uT * 0.24) * (0.35 + 0.65 * max(dot(n, toCore), 0.0));
      float crack = smoothstep(0.54, 0.84, noise3(vObj * 5.2 + 2.7));
      vec3 ember = mix(vec3(0.9, 0.16, 0.02), vec3(1.0, 0.68, 0.22), clamp(h * 1.2, 0.0, 1.0));
      c += ember * h * crack * 1.45;
      gl_FragColor = vec4(c, 1.0);
    }`;

  // Dựng 5 dáng phiến đá/mảnh vỡ góc cạnh rõ rệt (dẹt không đều, bị chẻ phẳng một số mặt)
  const geos = Array.from({ length: SHAPES }, (_, sIdx) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position, k = new Map();
    const sx = 0.7 + (sIdx % 3) * 0.38, sy = 0.38 + (sIdx % 2) * 0.24, sz = 0.75 + ((sIdx + 1) % 3) * 0.32;
    const cutN = new THREE.Vector3(Math.sin(sIdx * 2.1), Math.cos(sIdx * 1.7), Math.sin(sIdx * 3.3)).normalize();
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const key = v.toArray().map(n => n.toFixed(3)).join();
      if (!k.has(key)) k.set(key, 0.55 + Math.random() * 0.72);
      v.multiplyScalar(k.get(key));
      // Chẻ phẳng 1 mặt gãy sắc
      const dCut = v.dot(cutN);
      if (dCut > 0.38) v.addScaledVector(cutN, -(dCut - 0.38) * 0.85);
      p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    }
    return g;
  });

  const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();

  function create(f) {
    const axis = (f.axis || f.glow.material.uniforms.uAxis.value).clone().normalize();
    const planeN = (f.planeN || new THREE.Vector3(0.12, 0.98, 0.1)).clone().normalize();
    const qPlane = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), planeN);
    const up = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(axis, up).normalize();
    const t2 = new THREE.Vector3().crossVectors(axis, t1).normalize();

    const uni = { uSun: { value: new THREE.Vector3() }, uCore: { value: new THREE.Vector3() }, uT: f.uT };
    const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, extensions: { derivatives: true } });

    const meshes = geos.map((base) => {
      const g = base.clone(), hot = new Float32Array(COUNT), rocks = [];
      for (let i = 0; i < COUNT; i++) {
        const orbit = i % 3 === 0;
        const az = Math.random() * Math.PI * 2;
        const radial = t1.clone().multiplyScalar(Math.cos(az)).addScaledVector(t2, Math.sin(az));
        const coneSin = 0.42 + Math.random() * 0.45, coneCos = Math.sqrt(Math.max(0.05, 1 - coneSin * coneSin));
        const start = axis.clone().multiplyScalar(0.95).addScaledVector(radial, 0.16 + Math.random() * 0.25).normalize().multiplyScalar(1.02);
        const dir = axis.clone().multiplyScalar(coneCos).addScaledVector(radial, coneSin).addScaledVector(rnd(), 0.12).normalize();
        const fast = Math.random() < 0.35;
        // Phân bố kích thước kiểu lũy thừa: vài tảng lớn ấn tượng + nhiều mảnh nhỏ sắc
        const sz = 0.012 + Math.pow(Math.random(), 6.5) * 0.145;
        rocks.push({
          orbit,
          start, dir,
          sp: fast ? (0.55 + Math.random() * 1.15) : (0.22 + Math.random() * 0.48),
          grav: fast ? 0.025 : (0.14 + Math.random() * 0.14),
          ang: Math.random() * 6.2832,
          rr: 1.28 + Math.pow(Math.random(), 1.3) * 1.45,
          ecc: 0.05 + Math.random() * 0.18,
          wPeri: Math.random() * 6.2832,
          y: (Math.random() - 0.5) * 0.14,
          size: sz,
          spin: rnd(),
          w: (0.18 + Math.random() * 0.95) * (sz > 0.06 ? 0.45 : 1.0) // tảng lớn xoay chậm và nặng nề hơn!
        });
        hot[i] = Math.pow(Math.random(), 1.8);
      }
      g.setAttribute('aHot', new THREE.InstancedBufferAttribute(hot, 1));
      const m = new THREE.InstancedMesh(g, mat, COUNT);
      m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return { m, rocks };
    });
    sets.push({ f, meshes, mat, qPlane });
  }
  const drop = (s) => { for (const { m } of s.meshes) { scene.remove(m); m.geometry.dispose(); } s.mat.dispose(); };

  const dummy = new THREE.Object3D(), _tmp = new THREE.Vector3();
  function place(s) {
    const t = s.f.uT.value, R = s.f.R, c = s.f.pts.position;
    const star = bodies.find(b => b.kind === 'star' || b.kind === 'whitedwarf');
    s.mat.uniforms.uSun.value.copy(star ? star.pos : camera.position);
    s.mat.uniforms.uCore.value.copy(c);
    const fadeOut = 1 - THREE.MathUtils.smoothstep(t, 18.5, 24);
    for (const { m, rocks } of s.meshes) {
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        let sc = R * r.size * fadeOut;
        if (r.orbit) {
          const a = r.ang + t * (1.35 / Math.pow(r.rr, 1.5));
          const rEll = R * r.rr * (1 - r.ecc * r.ecc) / (1 + r.ecc * Math.cos(a - r.wPeri));
          _tmp.set(Math.cos(a) * rEll, r.y * R, Math.sin(a) * rEll).applyQuaternion(s.qPlane);
          dummy.position.copy(_tmp).add(c);
          sc *= Math.min(1, t / 1.4);
        } else {
          // Chuyển động đạn đạo chịu trọng trường thật — mảnh chậm uốn cong rơi ngược về miệng hố, mảnh nhanh trôi theo quán tính!
          _tmp.copy(r.start).multiplyScalar(R).addScaledVector(r.dir, R * r.sp * t);
          _tmp.addScaledVector(r.start, -0.5 * r.grav * R * t * t);
          if (t > 0.2 && _tmp.lengthSq() < R * R * 0.96) sc = 0;
          dummy.position.copy(_tmp).add(c);
        }
        dummy.scale.setScalar(Math.max(1e-5, sc));
        dummy.quaternion.setFromAxisAngle(r.spin, t * r.w);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
  HOOKS.step('rocks', () => {
    for (const f of IMPACT.fx) if (!f.rocks) { f.rocks = true; create(f); }
    for (const s of sets.slice()) {
      if (!IMPACT.fx.includes(s.f)) { drop(s); sets.splice(sets.indexOf(s), 1); continue; }
      place(s);
    }
  }, 26);
  HOOKS.load('rocks', { before() { sets.forEach(drop); sets = []; } }, 26);
  window.ROCKS = { get sets() { return sets; } };
})();
