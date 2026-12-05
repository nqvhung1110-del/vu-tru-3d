// ==================== BỀ MẶT THỦ TỤC (nét ở mọi mức zoom) ====================
function createPlanetSurfaceMaterial(style, baseHex, secHex, seed) {
  return new THREE.ShaderMaterial({
    uniforms: { uSunPos: { value: new THREE.Vector3() }, uC1: { value: new THREE.Color(baseHex || '#94a3b8') }, uC2: { value: new THREE.Color(secHex || '#64748b') }, uSeed: { value: seed }, uTime: { value: 0 } },
    defines: style === 'gas' ? { GAS: 1 } : {},
    extensions: { derivatives: true },
    vertexShader: `
      uniform vec3 uSunPos; varying vec3 vObj, vSunO, vViewO;
      void main(){
        vObj = position; mat3 M = mat3(modelMatrix);
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 Ls = uSunPos - modelMatrix[3].xyz, Vw = cameraPosition - wp;
        vSunO = vec3(dot(M[0], Ls), dot(M[1], Ls), dot(M[2], Ls));
        vViewO = vec3(dot(M[0], Vw), dot(M[1], Vw), dot(M[2], Vw));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uC1, uC2; uniform float uSeed, uTime; varying vec3 vObj, vSunO, vViewO; ${sharedNoiseGLSL}
      // fbm tự lược bỏ các tầng nhỏ hơn 1 pixel để không bị nhấp nháy/răng cưa
      float dfbm(vec3 p, float px){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 8; i++) { v += a * mix(noise3(p), 0.5, smoothstep(0.35, 1.0, px)); p = p * 2.03 + vec3(5.2, 1.3, 8.1); px *= 2.03; a *= 0.5; }
        return v;
      }
      float craters(vec3 p, float px){
        if (px > 0.5) return 0.0;
        vec3 i = floor(p - 0.5); float h = 0.0;
        for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) for (int z = 0; z < 2; z++) {
          vec3 c = i + vec3(float(x), float(y), float(z));
          vec3 o = vec3(hash3(c), hash3(c + 17.1), hash3(c + 31.7));
          float rad = 0.12 + 0.34 * hash3(c + 5.3);
          float d = length(p - c - o) / rad;
          if (d < 1.5 && hash3(c + 9.9) > 0.35) h += (d < 1.0 ? (d * d - 1.0) * 0.7 : 0.0) + 0.35 * exp(-(d - 1.0) * (d - 1.0) * 30.0);
        }
        return h * (1.0 - smoothstep(0.2, 0.5, px));
      }
      float height(vec3 P, float px){
        vec3 p = P + uSeed;
        return dfbm(p * 3.0, px * 3.0) * 0.9 + craters(p * 4.0, px * 4.0) * 0.20 + craters(p * 11.0 + 3.0, px * 11.0) * 0.10 + craters(p * 29.0 + 7.0, px * 29.0) * 0.045;
      }
      void main(){
        vec3 P = normalize(vObj), L = normalize(vSunO + vec3(1e-4, 2e-4, 1e-4)), V = normalize(vViewO);
        float px = length(fwidth(P));
        float ngl = dot(P, L);
        vec3 col;
      #ifdef GAS
        vec3 p = P + uSeed;
        float turb = dfbm(p * vec3(2.5, 7.0, 2.5), px * 7.0);
        float fine = dfbm(p * vec3(7.0, 26.0, 7.0) + turb * 3.0, px * 26.0);
        float lat = P.y + (turb - 0.5) * 0.14 + (fine - 0.5) * 0.045;
        float band = 0.5 + 0.34 * sin(lat * 23.0) + 0.16 * sin(lat * 53.0 + 1.7);
        vec3 albedo = mix(uC2 * 0.8, uC1, smoothstep(0.1, 0.9, band));
        albedo = mix(albedo, vec3(0.95, 0.88, 0.74), smoothstep(0.62, 0.95, band) * 0.5);
        albedo *= 0.78 + 0.45 * fine;
        vec3 sc = normalize(vec3(0.75, -0.34, 0.56)); vec3 dv = (P - sc) * vec3(1.0, 2.1, 1.0);
        float sd = length(dv) / 0.24;
        float swirl = noise3(vec3(sd * 9.0 + turb * 4.0, atan(dv.y, dv.x) * 2.0, 1.0));
        albedo = mix(albedo, vec3(0.72, 0.27, 0.14) * (0.7 + 0.65 * swirl), 1.0 - smoothstep(0.65, 1.0, sd));
        albedo = mix(albedo, albedo * vec3(0.55, 0.62, 0.78), smoothstep(0.7, 0.98, abs(P.y)));
        float diff = max(ngl, 0.0);
        col = albedo * (0.012 + diff * 1.05) * (0.55 + 0.45 * pow(max(dot(P, V), 0.0), 0.35));
      #else
        float e = max(0.0025, px * 0.8);
        vec3 t1 = normalize(cross(P, vec3(0.0, 1.0, 0.013))), t2 = cross(P, t1);
        float h = height(P, px), h1 = height(normalize(P + t1 * e), px), h2 = height(normalize(P + t2 * e), px);
        vec3 N = normalize(P - 0.11 * ((h1 - h) * t1 + (h2 - h) * t2) / e);
        float mare = smoothstep(0.44, 0.62, dfbm(P * 1.6 + uSeed + 11.0, px * 1.6));
        vec3 albedo = mix(uC2 * 0.65, uC1 * 0.95, smoothstep(0.2, 0.65, h));
        albedo = mix(albedo, uC2 * 0.42, mare * 0.75);
        albedo *= 0.8 + 0.4 * dfbm(P * 17.0 + uSeed, px * 17.0);
        float diff = max(dot(N, L), 0.0) * smoothstep(-0.08, 0.12, ngl);
        col = albedo * (0.014 + diff * 1.12);
      #endif
        gl_FragColor = vec4(col, 1.0);
      }`
  });
}

function createRingMaterial(planetR) {
  return new THREE.ShaderMaterial({
    uniforms: { uSunPos: { value: new THREE.Vector3() }, uR: { value: planetR } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    extensions: { derivatives: true },
    vertexShader: `
      uniform float uR; varying vec2 vP; varying vec3 vW, vC; varying float vPR;
      void main(){
        vP = position.xy / uR; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = modelMatrix[3].xyz;
        vPR = uR * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uSunPos; varying vec2 vP; varying vec3 vW, vC; varying float vPR; ${sharedNoiseGLSL}
      void main(){
        float r = length(vP), t = (r - 1.35) / 1.05, w = fwidth(r);
        float d = 0.62 + 0.55 * (noise(vec2(r * 14.0, 0.5)) - 0.5);
        d += 0.55 * (noise(vec2(r * 55.0, 3.5)) - 0.5) * (1.0 - smoothstep(0.006, 0.018, w));
        d += 0.40 * (noise(vec2(r * 190.0, 7.5)) - 0.5) * (1.0 - smoothstep(0.0018, 0.0055, w));
        d *= 1.0 - 0.9 * (smoothstep(0.60 - w * 20.0, 0.62, t) - smoothstep(0.67, 0.69 + w * 20.0, t));
        d *= smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.93, 1.0, t)) * mix(0.45, 1.0, smoothstep(0.1, 0.35, t));
        vec3 L = normalize(uSunPos - vC + vec3(1e-4)), oc = vW - vC;
        float tc = -dot(oc, L);
        float shadow = tc > 0.0 ? smoothstep(vPR * 0.97, vPR * 1.04, length(oc + L * tc)) : 1.0;
        vec3 col = mix(vec3(0.55, 0.44, 0.32), vec3(0.93, 0.85, 0.70), noise(vec2(r * 9.0, 12.0)));
        gl_FragColor = vec4(col * (0.06 + 0.94 * shadow), clamp(d, 0.0, 0.95));
      }`
  });
}

// ==================== THIÊN HÀ ====================
function createGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 16; i++) { const t = i / 16; g.addColorStop(t, `rgba(255,255,255,${(Math.exp(-t * t * 9) * (1 - t)).toFixed(3)})`); }
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
const galaxyGlowTex = createGlowTexture();

function buildGalaxy(group, cfg, r) {
  const R = r * 4.4 * (cfg.diskScale || 1);
  const arms = cfg.arms || 4, isEll = cfg.galaxyShape === 'elliptical';
  const cCore = new THREE.Color(cfg.color || '#fef08a'), cArm = new THREE.Color(cfg.armColor || '#38bdf8');
  const tilt = new THREE.Group(), spin = new THREE.Group();
  tilt.rotation.x = cfg.tiltX !== undefined ? cfg.tiltX : 0.38;
  tilt.rotation.z = cfg.tiltZ || 0.15;
  tilt.add(spin); group.add(tilt);

  if (!isEll) {
    const diskMat = new THREE.ShaderMaterial({
      uniforms: { uCore: { value: cCore }, uArm: { value: cArm }, uArms: { value: arms }, uR: { value: R }, uSeed: { value: Math.random() * 20 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      extensions: { derivatives: true },
      vertexShader: `uniform float uR; varying vec2 vP; void main(){ vP = position.xz / uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uCore, uArm; uniform float uArms, uSeed; varying vec2 vP; ${sharedNoiseGLSL}
        float gfbm(vec2 p, float px){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * mix(noise(p), 0.5, smoothstep(0.35, 1.0, px)); p = mat2(1.6, 1.2, -1.2, 1.6) * p; px *= 2.0; a *= 0.5; } return v; }
        void main(){
          float r = length(vP); if (r > 1.0) discard;
          float px = length(fwidth(vP));
          float a = atan(vP.y, vP.x), wind = r * 4.6;
          float cs = cos(wind), sn = sin(wind);
          vec2 q = mat2(cs, -sn, sn, cs) * vP;           // toạ độ xoáy theo nhánh, liền mạch
          float n = gfbm(q * 9.0 + uSeed, px * 9.0), n2 = gfbm(q * 26.0 - uSeed, px * 26.0);
          float phase = uArms * (a - wind) + (n - 0.5) * 3.2;
          float arm = pow(0.5 + 0.5 * cos(phase), 2.6);
          float dust = pow(0.5 + 0.5 * cos(phase + 1.25), 7.0) * smoothstep(0.38, 0.68, n2 + (n - 0.5) * 0.6) * smoothstep(0.1, 0.22, r);
          float fall = exp(-r * 3.0) * (1.0 - smoothstep(0.7, 1.0, r));
          float dens = fall * (0.22 + 1.55 * arm * (0.35 + 1.3 * n2 * n2 * 2.0));
          vec3 col = mix(uCore, uArm, smoothstep(0.08, 0.42, r)) * dens * 1.15;
          col += vec3(1.0, 0.32, 0.55) * smoothstep(0.66, 0.82, gfbm(q * 34.0 + 5.0, px * 34.0)) * arm * fall * 2.2 * smoothstep(0.15, 0.3, r);
          col *= 1.0 - 0.82 * dust;
          col += mix(vec3(1.0, 0.95, 0.82), uCore, 0.45) * (exp(-r * r * 110.0) * 1.15 + exp(-r * 13.0) * 0.55) * (1.0 - 0.45 * dust);
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    const geo = new THREE.PlaneGeometry(R * 2, R * 2, 1, 1); geo.rotateX(-Math.PI / 2);
    spin.add(new THREE.Mesh(geo, diskMat));
  }

  const count = isEll ? 16000 : 11000;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
  const gauss = () => (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
  for (let i = 0; i < count; i++) {
    let t = Math.pow(Math.random(), isEll ? 2.2 : 1.25), c;
    if (isEll) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), rad = t * R * 0.9;
      pos.set([Math.sin(ph) * Math.cos(th) * rad, Math.cos(ph) * rad * 0.62, Math.sin(ph) * Math.sin(th) * rad * 0.85], i * 3);
      c = cCore.clone().lerp(cArm, t).multiplyScalar(0.4);
    } else {
      const rad = t * R * 0.94;
      const ang = ((i % arms) / arms) * Math.PI * 2 + t * 0.94 * 4.6 + gauss() * (1.1 - t * 0.4) + (i % 4 === 0 ? Math.random() * Math.PI * 2 : 0);
      pos.set([Math.cos(ang) * rad, gauss() * R * 0.07 * (1 - t * 0.7), Math.sin(ang) * rad], i * 3);
      c = cCore.clone().lerp(cArm, Math.min(1, t * 1.8)).lerp(new THREE.Color(0xffffff), Math.random() * 0.45).multiplyScalar(0.35 + Math.random() * 0.55);
    }
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = R * (0.0022 + Math.pow(Math.random(), 9) * 0.012);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  spin.add(new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uScale: fxUniforms.uScale }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uScale; attribute vec3 aColor; attribute float aSize; varying vec3 vC;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = aSize * length(modelMatrix[0].xyz) * uScale / max(1.0, -mv.z);
        vC = aColor * min(1.0, s / 1.4); gl_PointSize = clamp(s, 1.4, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC, exp(-d * d * 3.5) * (1.0 - smoothstep(0.75, 1.0, d))); }`
  })));

  const glow = (scale, color, opacity) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: galaxyGlowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sp.scale.set(scale, scale * (isEll ? 0.75 : 0.6), 1); group.add(sp);
  };
  if (isEll) { glow(R * 1.9, cCore, 0.55); glow(R * 0.6, cCore, 0.8); }
  else glow(R * 0.34, cCore, 0.55);
  group.userData.spiralPoints = spin;
  return R;
}

// ==================== DỰNG MESH 3D ====================
function buildCelestialMesh(cfg) {
  const group = new THREE.Group();
  const r = cfg.radius;

  if (cfg.kind === 'blackhole' || cfg.kind === 'quasar') {
    const isQuasar = cfg.kind === 'quasar';
    { const hz = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 48), new THREE.MeshBasicMaterial({ color: 0x000000 })); hz.visible = !composer; group.add(hz); }

    const lensMat = createGravitationalLensShaderMaterial(isQuasar);
    animatedShaders.push(lensMat);
    const lensMesh = new THREE.Mesh(new THREE.RingGeometry(r * 1.01, r * 2.4, 72), lensMat);
    lensMesh.visible = !composer; group.add(lensMesh);
    group.userData.lensMesh = lensMesh;

    const diskMat = createAccretionShaderMaterial(isQuasar);
    animatedShaders.push(diskMat);
    const diskMesh = new THREE.Mesh(new THREE.RingGeometry(r * 1.15, r * (isQuasar ? 6.6 : 5.6), 192), diskMat);
    diskMesh.rotation.x = Math.PI * 0.43;
    diskMesh.rotation.y = 0.2;
    group.add(diskMesh);
    group.userData.diskMesh = diskMesh;
    group.userData.diskMat = diskMat;

    if (isQuasar) {
      const jetLen = r * 30;
      const jetGeo = new THREE.CylinderGeometry(r * 1.65, r * 0.2, jetLen, 32, 1, true);
      const jetMat = createVolumetricJetMaterial(0x38bdf8);
      animatedShaders.push(jetMat);
      const jN = new THREE.Mesh(jetGeo, jetMat); jN.position.y = jetLen * 0.5;
      const jS = new THREE.Mesh(jetGeo, jetMat); jS.position.y = -jetLen * 0.5; jS.rotation.z = Math.PI;
      group.add(jN, jS);
    }

  } else if (cfg.kind === 'wormhole') {
    group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.88, 36, 36), new THREE.MeshBasicMaterial({ color: 0x090d1a })));
    group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.35, 36, 36), createBackSideGlowMaterial(0xc084fc, 2.8, 1.1)));
    const throatRing = new THREE.Mesh(
      new THREE.TorusGeometry(r * 1.08, r * 0.12, 24, 72),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending })
    );
    group.add(throatRing);
    group.userData.throatRing = throatRing;

  } else if (cfg.kind === 'neutron' || cfg.kind === 'magnetar') {
    const isMag = cfg.kind === 'magnetar';
    group.add(new THREE.Mesh(new THREE.SphereGeometry(r, 32, 32), new THREE.MeshBasicMaterial({ color: isMag ? 0xf5d0fe : 0xe0f2fe })));
    group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.8, 32, 32), createBackSideGlowMaterial(isMag ? 0xe879f9 : 0x38bdf8, 3.0, 1.1)));
    const pulsarRotor = new THREE.Group();
    pulsarRotor.rotation.z = 0.42;
    const beamLen = r * 24;
    const beamGeo = new THREE.CylinderGeometry(r * 1.4, r * 0.15, beamLen, 28, 1, true);
    const beamMat = createVolumetricJetMaterial(isMag ? 0xe879f9 : 0x38bdf8);
    animatedShaders.push(beamMat);
    const bN = new THREE.Mesh(beamGeo, beamMat); bN.position.y = beamLen * 0.5;
    const bS = new THREE.Mesh(beamGeo, beamMat); bS.position.y = -beamLen * 0.5; bS.rotation.z = Math.PI;
    pulsarRotor.add(bN, bS);
    group.add(pulsarRotor);
    group.userData.pulsarRotor = pulsarRotor;

  } else if (cfg.kind === 'star' || cfg.kind === 'whitedwarf') {
    const isWD = cfg.kind === 'whitedwarf';
    const isRG = cfg.isRedGiant || false;
    const starMat = createStarSurfaceMaterial(cfg.color || (isWD ? '#e0f2fe' : '#fde047'), isRG, isWD);
    animatedShaders.push(starMat);
    const starMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 80, 60), starMat);
    group.add(starMesh);
    group.userData.starMesh = starMesh;
    group.userData.starMat = starMat;
    if (!isWD) {
      const fm = createStarFlareMaterial(cfg.color || '#fbbf24'); animatedShaders.push(fm);
      fm.uniforms.uColor = starMat.uniforms.uColor;                    // đổi màu theo nhiệt độ cùng bề mặt
      group.add(new THREE.Mesh(new THREE.PlaneGeometry(r * 3.2, r * 3.2), fm));
    }

    const coronaColor = isWD ? '#bae6fd' : (isRG ? '#ea580c' : (cfg.color || '#fbbf24'));
    const coronaMat = createBackSideGlowMaterial(coronaColor, isWD ? 2.8 : 3.3, isWD ? 1.35 : 1.25);
    const coronaMesh = new THREE.Mesh(new THREE.SphereGeometry(r * (isWD ? 1.65 : 1.45), 48, 36), coronaMat);
    group.add(coronaMesh);
    group.userData.coronaMat = coronaMat;
    const flareSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: starburstTex, color: new THREE.Color(coronaColor), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7, fog: false }));
    flareSprite.scale.setScalar(r * (isWD ? 6 : 8));
    group.add(flareSprite);

    // Tinh vân hành tinh (Planetary Nebula) bao quanh Sao Lùn Trắng mới hình thành
    if (cfg.hasPlanetaryNebula) {
      const nebInner = new THREE.Mesh(
        new THREE.SphereGeometry(r * 3.8, 36, 36),
        createBackSideGlowMaterial('#38bdf8', 2.4, 0.72)
      );
      const nebOuter = new THREE.Mesh(
        new THREE.SphereGeometry(r * 5.2, 36, 36),
        createBackSideGlowMaterial('#f43f5e', 2.9, 0.45)
      );
      group.add(nebInner, nebOuter);
      group.userData.planetaryNebula = { inner: nebInner, outer: nebOuter, scale: 1.0 };
    }

  } else if (cfg.kind === 'galaxy') {
    group.userData.galaxyR = buildGalaxy(group, cfg, r);

  } else {
    const isEarth = cfg.texStyle === 'earth';
    let surfMat;
    if (isEarth) { surfMat = createEarthMaterial(); group.userData.earthMat = surfMat; }
    else { surfMat = createPlanetSurfaceMaterial(cfg.texStyle, cfg.color, cfg.secColor, Math.random() * 20); group.userData.surfMat = surfMat; }
    animatedShaders.push(surfMat);
    const planetMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 80, 60), surfMat);
    group.add(planetMesh);
    group.userData.planetMesh = planetMesh;

    if (cfg.kind === 'planet') {
      const atmoMat = createAtmosphereMaterial(isEarth ? 0x4aa8ff : cfg.color, isEarth ? 2.6 : 3.2, isEarth ? 1.35 : 0.55);
      group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.16, 48, 36), atmoMat));
      group.userData.atmoMat = atmoMat;
    }

    if (cfg.hasRings) {
      const ringMat = createRingMaterial(r);
      group.userData.ringMat = ringMat;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.4, 192, 1), ringMat);
      ring.rotation.x = Math.PI * 0.42;
      group.add(ring);
    }
  }

  const streamCount = 48;
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(streamCount * 3), 3));
  const streamPoints = new THREE.Points(streamGeo, new THREE.PointsMaterial({
    size: 1.6, map: softStarSpriteTex, color: 0xfb923c, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  streamPoints.visible = false;
  scene.add(streamPoints);
  group.userData.accretionStream = streamPoints;

  const hitSphere = new THREE.Mesh(new THREE.SphereGeometry(cfg.kind === 'galaxy' ? r * 1.6 : Math.max(r * 1.75, 2.4), 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  group.add(hitSphere);
  scene.add(group);
  return { group, hitMesh: hitSphere };
}

