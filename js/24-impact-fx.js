// ==================== VA CHẠM HÀNH TINH CHÂN THỰC (v24: ĐẠN ĐẠO HẤP DẪN THẬT · HỐ MAGMA CỤC BỘ · KHÓI HƠI ĐÁ) ====================
(function () {
  const PRESS = 0.34, LIFE = 24;
  let hits = [], fx = [];

  // Hạt va chạm gồm 3 lớp thật:
  //   kind 0 = tia lửa & giọt magma siêu mảnh bay theo parabol hấp dẫn (rơi ngược xuống bề mặt nếu chậm, văng theo quán tính nếu nhanh)
  //   kind 1 = dòng bụi mịn nghiêng đúng mặt phẳng va chạm (không còn chấm tròn bệt như hoa giấy)
  //   kind 2 = mây hơi đá silicat mềm có rìa nhiễu loang (volumetric vapor plume)
  const vs = `
    attribute vec3 aPos0, aVel; attribute float aSeed, aKind, aGrav;
    uniform float uT, uPR, uR;
    varying float vH, vSeed, vKind, vAlpha;
    void main(){
      vec3 p; float size; float fade = 1.0 - smoothstep(14.0, 24.0, uT);
      if (aKind > 0.5 && aKind < 1.5) {
        // Bụi mịn kéo thành dòng xoáy theo quỹ đạo Kepler nghiêng quanh hành tinh
        float r0 = max(1.18, aPos0.x);
        float spread = mix(0.88, 1.0 + 0.28 * aSeed, smoothstep(0.0, 4.5, uT));
        float rr = uR * r0 * spread;
        float ang = aPos0.y + uT * (1.35 / pow(r0, 1.5));
        float ecc = 0.14 * aSeed;
        float rEll = rr * (1.0 - ecc * ecc) / (1.0 + ecc * cos(ang - aPos0.z));
        // Biến đổi từ hệ tọa độ mặt phẳng va chạm sang không gian cục bộ (aVel lưu trục e1, trục pháp tuyến được đặt qua quaternion của Points)
        p = vec3(cos(ang) * rEll, aVel.y * uR * (0.04 + 0.04 * uT * 0.08), sin(ang) * rEll);
        size = (0.0045 + pow(aSeed, 7.0) * 0.018);
        vAlpha = smoothstep(0.0, 0.9, uT) * fade;
      } else if (aKind > 1.5) {
        // Mây hơi silicat nở đều theo quán tính (không khựng đột ngột)
        float tExp = pow(uT, 0.78);
        p = aPos0 * uR + aVel * uR * tExp * 0.95;
        size = (0.28 + aSeed * 0.42) * (0.7 + uT * 0.28);
        vAlpha = smoothstep(0.0, 0.35, uT) * exp(-uT * 0.22);
      } else {
        // Giọt magma & tia lửa: quỹ đạo đạn đạo thật chịu gia tốc trọng trường hướng tâm g
        vec3 base = aPos0 * uR + aVel * uR * uT;
        vec3 dir0 = normalize(aPos0 + vec3(1e-5));
        // Lực kéo trọng trường thực làm những giọt chậm uốn cong rơi ngược về bề mặt tạo màn phun (ejecta curtain)
        vec3 fall = -dir0 * (0.5 * aGrav * uR * uT * uT);
        p = base + fall;
        float len = length(p);
        float fell = step(len, uR * 0.995) * step(0.18, uT);
        if (fell > 0.5) p = normalize(p + vec3(1e-5)) * uR * 1.005;
        size = (0.005 + pow(aSeed, 6.0) * 0.022) * (1.0 - 0.35 * fell);
        vAlpha = (1.0 - fell * smoothstep(0.0, 1.5, uT)) * fade;
      }
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = uR * size * uPR * 880.0 / max(0.5, -mv.z);
      gl_PointSize = clamp(px, aKind > 1.5 ? 2.0 : 1.0, aKind > 1.5 ? 110.0 : 5.2 * uPR);
      vH = exp(-uT * (0.09 + aSeed * 0.22));
      vSeed = aSeed; vKind = aKind;
    }`;

  const fs = `
    uniform float uT; varying float vH, vSeed, vKind, vAlpha;
    ${sharedNoiseGLSL}
    vec3 blackbody(float h){
      vec3 dark = vec3(0.18, 0.14, 0.12);
      vec3 red = vec3(0.95, 0.18, 0.02);
      vec3 orange = vec3(1.0, 0.56, 0.10);
      vec3 white = vec3(1.0, 0.95, 0.82);
      vec3 c = mix(dark, red, smoothstep(0.06, 0.35, h));
      c = mix(c, orange, smoothstep(0.35, 0.72, h));
      return mix(c, white, smoothstep(0.72, 1.0, h));
    }
    void main(){
      vec2 q = gl_PointCoord - 0.5;
      float r2 = dot(q, q) * 4.0;
      if (r2 > 1.0) discard;
      vec3 col = blackbody(vH * (0.72 + 0.45 * vSeed));
      float a;
      if (vKind > 1.5) {
        // Mây hơi đá có nhiễu mềm, rìa tan mịn không bao giờ thành hình tròn cứng
        float n = fbm(q * 3.8 + vec2(vSeed * 19.0, uT * 0.06));
        float soft = exp(-r2 * 2.6) * smoothstep(0.28, 0.78, n);
        col = mix(vec3(0.32, 0.26, 0.23), vec3(1.0, 0.58, 0.22), vH * 0.85);
        a = soft * 0.14 * vAlpha;
      } else if (vKind > 0.5) {
        // Bụi mịn Gaussian siêu mềm
        a = exp(-r2 * 5.2) * (0.14 + 0.28 * vSeed) * vAlpha;
      } else {
        // Tia lửa & giọt nóng chảy lõi sáng rực, viền tan Gaussian
        float core = exp(-r2 * 6.5);
        col *= 1.15 + vH * 1.1;
        a = core * (0.45 + 0.5 * vSeed) * vAlpha;
      }
      gl_FragColor = vec4(col, a);
    }`;

  // Lớp hố va chạm cục bộ: có ánh sáng Mặt Trời thật + gồ ghề miệng hố + giữ nguyên bán cầu không bị đâm!
  const glowFS = `
    uniform float uT; uniform vec3 uAxis, uSun, uSunColor;
    varying vec3 vP, vW;
    ${sharedNoiseGLSL}
    float fbm(vec3 p){ float v = 0.0, a = 0.52; for (int i = 0; i < 5; i++) { v += a * noise3(p); p = p * 2.13 + 1.7; a *= 0.5; } return v; }
    void main(){
      vec3 P = normalize(vP);
      float ang = acos(clamp(dot(P, uAxis), -1.0, 1.0)); // 0 tại tâm va chạm, PI phía đối diện
      float warp = fbm(P * 4.2 + uAxis * 2.0);
      float fine = fbm(P * 14.0);
      float basinR = 0.42 + 0.34 * smoothstep(0.0, 1.6, uT); // miệng hố lan ra nhanh trong 1.6s đầu rồi dừng
      float d = ang + (warp - 0.5) * 0.26;
      float inBasin = 1.0 - smoothstep(basinR * 0.45, basinR * 1.15, d);
      float rim = exp(-pow((d - basinR * 0.92) * 8.5, 2.0));
      // Các tia nứt kiến tạo lan từ tâm va chạm
      vec3 t1 = normalize(cross(uAxis, abs(uAxis.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 t2 = cross(uAxis, t1);
      float az = atan(dot(P, t2), dot(P, t1));
      float rays = pow(0.5 + 0.5 * sin(az * 7.0 + warp * 5.0), 4.0) * smoothstep(basinR * 1.9, basinR * 0.6, d);
      float ridge = 1.0 - abs(fbm(P * 7.5 + warp * 2.2) * 2.0 - 1.0);
      float crack = pow(clamp(ridge, 0.0, 1.0), 9.0) * (inBasin * 0.8 + rays * 0.75 + rim * 0.9);

      // Pháp tuyến nổi cục bộ cho vỏ bazan nguội (có ánh sáng ngày-đêm thật!)
      float e = 0.012;
      float h0 = warp * 0.6 + fine * 0.4 + rim * 0.55;
      float hx = fbm((P + t1 * e) * 4.2 + uAxis * 2.0) * 0.6 - warp * 0.6;
      float hy = fbm((P + t2 * e) * 4.2 + uAxis * 2.0) * 0.6 - warp * 0.6;
      vec3 N = normalize(P - (t1 * hx + t2 * hy) * 14.0);
      vec3 L = normalize(uSun - vW + vec3(1e-4));
      float sun = max(dot(N, L), 0.0) * smoothstep(-0.12, 0.18, dot(P, L));

      float cool = exp(-uT * 0.095);
      float pool = smoothstep(0.32, 0.88, inBasin * (0.55 + 0.6 * fine) * (0.45 + 0.8 * cool));
      float heat = clamp(max(pool * cool * 1.25, crack * cool * 1.45 + rim * cool * 0.35), 0.0, 1.0);

      vec3 charredCrust = vec3(0.11, 0.095, 0.09) * (0.65 + 0.7 * fine) * (0.04 + 1.15 * sun * uSunColor);
      vec3 lava = mix(vec3(0.75, 0.08, 0.01), vec3(1.0, 0.48, 0.05), smoothstep(0.18, 0.62, heat));
      lava = mix(lava, vec3(1.0, 0.94, 0.76), smoothstep(0.68, 1.0, heat));
      vec3 col = mix(charredCrust, lava * 1.35, smoothstep(0.06, 0.55, heat));

      float mask = clamp(inBasin * 0.96 + rim * 0.65 + crack * 0.9 + rays * 0.28 * cool, 0.0, 0.97);
      float alpha = mask * smoothstep(0.0, 0.25, uT) * (1.0 - smoothstep(16.0, 24.0, uT));
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(col, alpha);
    }`;

  const rnd = () => new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();

  function spawn(pos, axis, R, target, impactNormal) {
    const RING = 3200, EJECTA = 2200, PUFF = 160, N = RING + EJECTA + PUFF;
    const pos0 = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const seed = new Float32Array(N), kind = new Float32Array(N), grav = new Float32Array(N);

    // Dựng hệ trực chuẩn từ trục va chạm (axis) để vẽ nón phun 45° thật (ejecta cone)
    const up = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const t1 = new THREE.Vector3().crossVectors(axis, up).normalize();
    const t2 = new THREE.Vector3().crossVectors(axis, t1).normalize();
    const clumps = Array.from({ length: 18 }, () => [Math.random() * 6.2832, 1.2 + Math.random() * 1.25]);

    for (let i = 0; i < N; i++) {
      seed[i] = Math.random();
      if (i < RING) {
        // Bụi mịn theo dòng xoáy nghiêng
        kind[i] = 1;
        const c = clumps[i % clumps.length], isClump = i % 3 === 0;
        const r0 = isClump ? Math.max(1.18, c[1] + (Math.random() - 0.5) * 0.14) : (1.18 + Math.pow(Math.random(), 1.35) * 1.65);
        const ang = isClump ? c[0] + (Math.random() - 0.5) * 1.1 : Math.random() * 6.2832;
        pos0.set([r0, ang, Math.random() * 6.2832], i * 3);
        vel.set([0, (Math.random() + Math.random() - 1) * 1.4, 0], i * 3);
        grav[i] = 0;
      } else if (i < RING + EJECTA) {
        // Màn phun hình nón ~45° quanh điểm va chạm + tia phun nhanh
        kind[i] = 0;
        const az = Math.random() * Math.PI * 2;
        const coneSin = 0.45 + Math.random() * 0.42; // góc mở nón phun thật
        const coneCos = Math.sqrt(Math.max(0.05, 1 - coneSin * coneSin));
        const radial = t1.clone().multiplyScalar(Math.cos(az)).addScaledVector(t2, Math.sin(az));
        const start = axis.clone().multiplyScalar(0.95).addScaledVector(radial, 0.18 + Math.random() * 0.25).normalize().multiplyScalar(1.02);
        const fast = Math.random() < 0.28;
        const spd = fast ? (0.85 + Math.random() * 1.55) : (0.28 + Math.random() * 0.65);
        const vDir = axis.clone().multiplyScalar(coneCos).addScaledVector(radial, coneSin).addScaledVector(rnd(), 0.08).normalize();
        pos0.set([start.x, start.y, start.z], i * 3);
        vel.set([vDir.x * spd, vDir.y * spd, vDir.z * spd], i * 3);
        grav[i] = fast ? 0.035 : (0.18 + Math.random() * 0.16); // giọt chậm rơi cong ngược về hành tinh!
      } else {
        // Mây hơi silicat nở mềm tại miệng hố
        kind[i] = 2;
        const az = Math.random() * Math.PI * 2;
        const radial = t1.clone().multiplyScalar(Math.cos(az)).addScaledVector(t2, Math.sin(az));
        const start = axis.clone().multiplyScalar(0.96).addScaledVector(radial, Math.random() * 0.35).normalize().multiplyScalar(1.03);
        const vDir = axis.clone().multiplyScalar(0.7 + Math.random() * 0.4).addScaledVector(radial, 0.45 + Math.random() * 0.45).normalize();
        const spd = 0.14 + Math.random() * 0.32;
        pos0.set([start.x, start.y, start.z], i * 3);
        vel.set([vDir.x * spd, vDir.y * spd, vDir.z * spd], i * 3);
        grav[i] = 0;
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aPos0', new THREE.BufferAttribute(pos0, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    g.setAttribute('aGrav', new THREE.BufferAttribute(grav, 1));

    const uT = { value: 0 };
    const ptsMat = new THREE.ShaderMaterial({
      uniforms: { uT, uR: { value: R }, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(g, ptsMat);
    pts.frustumCulled = false; pts.position.copy(pos);
    // Nghiêng đĩa bụi theo pháp tuyến mặt phẳng va chạm thật (nếu va xiên)
    const planeN = (impactNormal && impactNormal.lengthSq() > 1e-4) ? impactNormal.clone().normalize() : new THREE.Vector3(0.14, 0.98, 0.1).normalize();
    pts.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), planeN);
    scene.add(pts);

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 48),
      new THREE.ShaderMaterial({
        uniforms: { uT, uAxis: { value: axis.clone() }, uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color(1, 0.97, 0.92) } },
        vertexShader: 'varying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: glowFS, transparent: true, depthWrite: false
      })
    );
    glow.position.copy(pos); scene.add(glow);
    fx.push({ pts, glow, uT, target, off: target ? pos.clone().sub(target.pos) : null, R, planeN, axis: axis.clone() });
  }
  const drop = (f) => { for (const o of [f.pts, f.glow]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } };

  HOOKS.impact('impact-fx', (big, small, next) => {
    if (big._hit || small._hit) return;
    const axis = small.pos.clone().sub(big.pos); if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0);
    const geo = impactGeometry(big, small);
    const planeN = (geo.vhat && geo.perp) ? new THREE.Vector3().crossVectors(geo.perp, geo.vhat).normalize() : new THREE.Vector3(0, 1, 0);
    const h = { big, small, t: 0, from: axis.length(), axis: axis.normalize(), pins: [big.isPinned, small.isPinned], geo, planeN, next };
    if (geo.sinT > 0.06 && geo.vhat) {
      const b = Math.min(geo.b, geo.sum * 0.999);
      h.ob = { rel0: geo.rel.clone(), pend: geo.perp.clone().multiplyScalar(geo.sinT > geo.bcrit ? b : Math.min(b, big.radius * 0.78)) };
      h.axis = geo.perp.clone().multiplyScalar(b).addScaledVector(geo.vhat, -Math.sqrt(geo.sum * geo.sum - b * b)).normalize();
    }
    big._hit = small._hit = true; big.isPinned = small.isPinned = true; small.parentBody = null;
    hits.push(h);
  }, 24);
  HOOKS.vetoCollide('impact', (a, b) => !!(a._hit || b._hit));
  HOOKS.vetoTidal('impact', (v) => !!v._hit);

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
      else small.pos.copy(big.pos).addScaledVector(h.axis, h.from + (big.radius * 0.78 - h.from) * u);
      small.group.position.copy(small.pos);
      // Biến dạng nén va chạm nhẹ và sắc (không bị cao su nhão như trước)
      for (const [b, k] of [[small, 0.18], [big, 0.05]]) {
        const s = b.radius / b.baseRadius;
        b.group.lookAt(b === small ? big.pos : small.pos);
        b.group.scale.set(s * (1 + k * u * 0.45), s * (1 + k * u * 0.45), s * (1 - k * u));
      }
      if (u < 1) continue;
      hits.splice(hits.indexOf(h), 1);
      const point = big.pos.clone().addScaledVector(h.axis, big.radius), R = Math.max(1.2, big.radius), center = big.pos.clone();
      release(h);
      const before = new Set(bodies);
      const sw = spawnShockwave, sc = spawnDebrisCloud;
      spawnShockwave = spawnDebrisCloud = function () {};
      impactGeoOverride = h.geo;
      try { h.next(big, small); } finally { impactGeoOverride = null; spawnShockwave = sw; spawnDebrisCloud = sc; }
      const left = bodies.includes(big) ? big : null;
      spawn(center, h.axis, left ? left.radius * 1.015 : R, left, h.planeN);
      for (const b of bodies) if (!before.has(b)) b.pos.y += (Math.random() - 0.5) * R;
      spawnImpactFX(point, R, 0xff9a4a);
    }
    for (const f of fx.slice()) {
      f.uT.value += step;
      const star = bodies.find(b => b.kind === 'star' || b.kind === 'whitedwarf');
      if (f.glow.material.uniforms.uSun) {
        f.glow.material.uniforms.uSun.value.copy(star ? star.pos : camera.position);
        if (star && typeof starLightColor === 'function') starLightColor(star, f.glow.material.uniforms.uSunColor.value);
      }
      if (f.target && bodies.includes(f.target)) {
        f.pts.position.copy(f.target.pos);
        f.glow.position.copy(f.target.pos);
        f.glow.scale.setScalar(f.target.radius * 1.012);
      } else {
        f.glow.scale.setScalar(f.R);
        if (f.target || !f.off) f.glow.visible = false;
      }
      if (f.uT.value > LIFE) { drop(f); fx.splice(fx.indexOf(f), 1); }
    }
  }
  HOOKS.step('impact', update, 24);
  HOOKS.load('impact', { before() { hits = []; fx.forEach(drop); fx = []; } }, 24);
  window.IMPACT = { get hits() { return hits; }, get fx() { return fx; } };
})();
