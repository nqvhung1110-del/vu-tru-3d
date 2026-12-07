// ==================== HÌNH ẢNH HÀNH TINH TỰ TẠO: địa hình nổi, biển phản chiếu, mây + bóng mây, tán xạ viền ====================
// Chỉ là đồ họa (không đổi vật lý). Độ phủ mây là quy ước theo trạng thái nước/khí, không phải mô phỏng khí hậu.
(function () {
  const NOISE = `
    float lh(vec3 p){ p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float ln(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float lf(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * ln(p); p = p * 2.07 + 1.9; a *= 0.5; } return v; }
    uniform float uTime, uCover, uBand, uSeed, uRing;
    float ringD(float r){                                   // mật độ vành theo bán kính (đơn vị bán kính hành tinh), có khe hở
      float e = smoothstep(1.36, 1.46, r) * (1.0 - smoothstep(2.22, 2.35, r));
      float b = 0.62 + 0.2 * sin(r * 41.0 + uSeed) + 0.13 * sin(r * 97.0) + 0.08 * sin(r * 233.0);
      return e * clamp(b, 0.0, 1.0) * (1.0 - 0.92 * (1.0 - smoothstep(0.012, 0.03, abs(r - 1.93))));
    }
    float cloudAt(vec3 d){
      if (uCover <= 0.0) return 0.0;
      float a = uTime * 0.006 + sin(d.y * 7.0) * 0.12, c = cos(a), s = sin(a);
      d = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
      vec3 q = d * vec3(2.6, 2.6 + uBand * 7.0, 2.6) + uSeed;
      vec3 w = vec3(lf(q + 3.1), lf(q + 7.7), lf(q + 12.3)) - 0.5;          // bóp méo miền => mây cuộn xoáy
      float n = lf(q * 1.25 + w * 2.6) + (lf(d * 17.0 + w * 3.0) - 0.5) * 0.28;
      float edge = mix(0.74, 0.24, uCover);
      return smoothstep(edge, edge + 0.24, n);
    }`;
  const VS = `varying vec2 vUv; varying vec3 vP, vN, vT, vB, vS, vV, vWPos; uniform vec3 uSunPos;
    void main(){ vUv = uv; vP = normalize(position); mat3 M = mat3(modelMatrix);
      vec3 s2 = max(vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2])), vec3(1e-6));
      vec3 t = vec3(position.z, 0.0, -position.x); t = length(t) < 1e-5 ? vec3(1.0, 0.0, 0.0) : normalize(t);
      vN = normalize(M * (vP / s2)); vT = normalize(M * t); vB = normalize(M * cross(vP, t));
      vec4 w = modelMatrix * vec4(position, 1.0); vWPos = w.xyz; vS = uSunPos - modelMatrix[3].xyz; vV = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FS = `uniform sampler2D uMap, uData; uniform vec3 uAtmo, uSunColor, uSunPos; uniform float uAir, uImpactHeat, uCryo, uCivLevel; uniform vec2 uTexel;
    varying vec2 vUv; varying vec3 vP, vN, vT, vB, vS, vV, vWPos; ${NOISE} ${eclipseShadowGLSL}
    void main(){
      vec3 N0 = normalize(vN), T = normalize(vT), B = normalize(vB), L = normalize(vS + vec3(1e-4)), V = normalize(vV), P = normalize(vP);
      vec4 d = texture2D(uData, vUv); float water = d.g;
      float sinT = max(0.2, sqrt(max(0.0, 1.0 - P.y * P.y)));
      float hx = (texture2D(uData, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uData, vUv - vec2(uTexel.x, 0.0)).r) / sinT;
      float hy = texture2D(uData, vUv + vec2(0.0, uTexel.y)).r - texture2D(uData, vUv - vec2(0.0, uTexel.y)).r;
      float g0 = lf(P * 38.0), e = 0.006;                                     // chi tiết mịn khi nhìn gần
      vec3 pt = normalize(vec3(P.z, 0.0, -P.x) + vec3(1e-5)), pb = cross(P, pt);
      float gx = lf((P + pt * e) * 38.0) - g0, gy = lf((P + pb * e) * 38.0) - g0;
      float land = (1.0 - water) * (1.0 - uBand * step(0.99, uBand));   // hành tinh khí (uBand = 1): bề mặt phẳng
      vec3 N = normalize(N0 - land * (T * (hx * 22.0 + gx * 1.6) + B * (hy * 22.0 + gy * 1.6)));
      vec3 a = texture2D(uMap, vUv).rgb * (1.0 + (g0 - 0.5) * 0.45 * land);
      float ndl0 = dot(N0, L), day = smoothstep(-0.08, 0.22, ndl0), diff = max(dot(N, L), 0.0) * day;
      vec3 Lo = vec3(dot(L, T) * pt + dot(L, B) * pb + ndl0 * P);
      float shade = 1.0 - 0.6 * cloudAt(normalize(P + (Lo - P * ndl0) * 0.03));
      if (uRing > 0.5 && abs(Lo.y) > 1e-4) { float k = -P.y / Lo.y; if (k > 0.0) shade *= 1.0 - 0.8 * ringD(length(P.xz + Lo.xz * k)); }   // bóng vành đai
      vec3 ecl = eclipseFactor(vWPos, uSunPos);
      float term = exp(-ndl0 * ndl0 * 18.0) * uAir;
      vec3 sunC = mix(uSunColor, vec3(1.0, 0.52, 0.24), clamp(term, 0.0, 1.0)) * ecl;
      vec3 col = a * (0.012 + diff * 1.25 * shade * sunC);
      vec3 H = normalize(L + V); float nh = max(dot(N0, H), 0.0);
      col += sunC * water * day * shade * (pow(nh, 220.0) * 1.1 + pow(nh, 24.0) * 0.12);
      float rim = pow(1.0 - clamp(dot(N0, V), 0.0, 1.0), 2.4);
      col = mix(col, uAtmo * uSunColor * (0.15 + 0.95 * max(ndl0, 0.0)) * day, clamp(rim * uAir * 0.85 + 0.05 * uAir * day, 0.0, 0.92));
      if (uCryo > 0.01) {
        float frost = clamp(uCryo * (0.65 + 0.55 * lf(P * 6.0 + uSeed)), 0.0, 1.0);
        vec3 iceC = vec3(0.82, 0.92, 1.0) * (0.04 + max(ndl0, 0.0) * 1.06 * sunC);
        col = mix(col, iceC, frost * 0.90);
      }
      if (uCivLevel > 0.02) {
        float night = smoothstep(0.05, -0.22, ndl0);
        float city = smoothstep(0.56, 0.80, lf(P * 11.0 + uSeed)) * smoothstep(0.65, 0.84, ln(P * 65.0)) * land * (1.0 - smoothstep(0.68, 0.88, abs(P.y)));
        col += vec3(1.0, 0.74, 0.36) * city * night * min(1.5, uCivLevel) * 1.5;
      }
      if (uImpactHeat > 0.01) {
        float crack = pow(clamp(1.0 - abs(lf(P * 8.0 + uSeed) * 2.0 - 1.0), 0.0, 1.0), 3.6);
        float lava = clamp(uImpactHeat * (0.35 + 0.95 * crack), 0.0, 1.0);
        col = mix(col, mix(vec3(1.1, 0.24, 0.02), vec3(1.85, 0.88, 0.26), lava), lava * 0.88);
      }
      gl_FragColor = vec4(col, 1.0); }`;
  const CFS = `uniform vec3 uCloudColor; varying vec2 vUv; varying vec3 vP, vN, vT, vB, vS, vV; ${NOISE}
    void main(){
      vec3 N = normalize(vN), L = normalize(vS + vec3(1e-4)), P = normalize(vP);
      float c = cloudAt(P); if (c < 0.004) discard;
      float ndl = dot(N, L), day = smoothstep(-0.15, 0.35, ndl), term = exp(-ndl * ndl * 14.0);
      vec3 col = uCloudColor * mix(vec3(1.0), vec3(1.0, 0.55, 0.3), term * 0.8) * (0.015 + day * (0.35 + 0.75 * max(ndl, 0.0)));
      col *= 0.82 + 0.28 * lf(P * 26.0);
      float thin = smoothstep(0.0, 0.25, dot(N, normalize(vV)));
      gl_FragColor = vec4(col, c * 0.93 * mix(0.6, 1.0, thin)); }`;

  const RVS = `uniform vec3 uSunPos; uniform float uR; varying vec3 vQ, vLo;
    void main(){ vQ = position / uR; mat3 M = mat3(modelMatrix); vec3 S = uSunPos - modelMatrix[3].xyz;
      vLo = vec3(dot(M[0], S) / dot(M[0], M[0]), dot(M[1], S) / dot(M[1], M[1]), dot(M[2], S) / dot(M[2], M[2]));
      gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
  const RFS = `varying vec3 vQ, vLo; ${NOISE}
    void main(){ float r = length(vQ), d = ringD(r); if (d < 0.01) discard;
      vec3 L = normalize(vLo + vec3(1e-5)); float b = dot(vQ, L), miss = length(vQ - L * b);
      float lit = b < 0.0 ? smoothstep(0.97, 1.03, miss) : 1.0;           // bóng hành tinh đổ lên vành
      vec3 col = mix(vec3(0.46, 0.37, 0.28), vec3(0.92, 0.85, 0.72), 0.5 + 0.5 * sin(r * 23.0 + uSeed * 2.0));
      col *= (0.05 + lit * (0.55 + 0.55 * abs(L.y))) * (0.88 + 0.24 * ln(vec3(r * 160.0, 0.0, 0.0)));
      gl_FragColor = vec4(col, clamp(d * 1.2, 0.0, 0.96)); }`;

  function params(p, ph, cl) {
    if (!ph.holdsAtmo) return { cover: 0, band: 0, air: 0, color: [1, 1, 1] };
    if (ph.rEnv > 0 && p.gas > 2) return { cover: 0.26, band: 1, air: 0.9, color: [0.93, 0.94, 0.98] };
    if (cl.state === 'steam') return { cover: 0.95, band: 0.2, air: 1, color: [0.96, 0.87, 0.66] };
    const cover = cl.state === 'liquid' ? 0.3 + 0.25 * Math.min(1, p.ocean / 100) : cl.state === 'ice' ? 0.22 : 0.08;
    return { cover, band: 0, air: cl.state === 'dry' ? 0.3 : 0.75, color: cl.state === 'dry' ? [0.86, 0.7, 0.5] : [1, 1, 1] };
  }

  function dropExtras(mesh) { for (const k of ['clouds', 'ring']) { const c = mesh.userData[k]; if (c) { mesh.remove(c); c.geometry.dispose(); c.material.dispose(); delete mesh.userData[k]; } } }
  function apply(b, colorCv, dataCv, p, ph, cl, atmoHex) {
    const ud = b.group.userData, mesh = ud.planetMesh, q = params(p, ph, cl), an = renderer.capabilities.getMaxAnisotropy();
    const tex = new THREE.CanvasTexture(colorCv), data = new THREE.CanvasTexture(dataCv);
    tex.anisotropy = data.anisotropy = an; tex.wrapS = data.wrapS = THREE.RepeatWrapping;
    for (const t of ud.labTex || []) t.dispose();
    ud.labTex = [tex, data];
    const shared = { uSunPos: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color(1.0, 0.97, 0.92) }, uImpactHeat: { value: 0 }, uCryo: { value: 0 }, uCivLevel: { value: 0 }, uOcc0: { value: new THREE.Vector4() }, uOcc1: { value: new THREE.Vector4() }, uSunRad: { value: 9.8 }, uTime: { value: 0 }, uCover: { value: q.cover }, uBand: { value: q.band }, uSeed: { value: (p.seed % 997) / 31 }, uRing: { value: p.rings ? 1 : 0 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: Object.assign({
      uMap: { value: tex }, uData: { value: data }, uTexel: { value: new THREE.Vector2(1 / dataCv.width, 1 / dataCv.height) },
      uAtmo: { value: new THREE.Color(atmoHex) }, uAir: { value: q.air } }, shared) });
    setSurface(b, mat);                                    // setSurface đã tự dispose material cũ và gỡ khỏi animatedShaders
    dropExtras(mesh);
    mesh.rotation.order = 'ZYX'; mesh.rotation.z = p.rings ? 0.45 : 0;          // trục nghiêng để thấy vành; quay quanh trục đã nghiêng
    if (p.rings) {
      const R = mesh.geometry.parameters.radius, g = new THREE.RingGeometry(R * 1.35, R * 2.36, 192, 1); g.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RVS, fragmentShader: RFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: Object.assign({ uR: { value: R } }, shared) }));
      mesh.add(ring); mesh.userData.ring = ring;
    }
    if (q.cover > 0) {
      const R = mesh.geometry.parameters.radius;
      const clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.018, 80, 60), new THREE.ShaderMaterial({
        vertexShader: VS, fragmentShader: CFS, transparent: true, depthWrite: false,
        uniforms: Object.assign({ uCloudColor: { value: new THREE.Vector3(...q.color) } }, shared) }));
      mesh.add(clouds); mesh.userData.clouds = clouds;
    }
  }
  window.LABVIS = { VS, FS, CFS, RVS, RFS, params, apply };
})();
