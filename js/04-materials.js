function createEarthMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uSunPos: { value: new THREE.Vector3() },
      uSunColor: { value: new THREE.Color(1.0, 0.97, 0.92) }, uImpactHeat: { value: 0 },
      uCryo: { value: 0 }, uCivLevel: { value: 1.0 },
      uOcc0: { value: new THREE.Vector4() }, uOcc1: { value: new THREE.Vector4() }, uSunRad: { value: 9.8 }
    },
    vertexShader: `
      uniform vec3 uSunPos; varying vec3 vObj, vSunO, vViewO, vWPos;
      void main(){
        vObj = position; mat3 M = mat3(modelMatrix);
        vec3 s = max(vec3(length(M[0]), length(M[1]), length(M[2])), vec3(1e-6));
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        vWPos = wp;
        vec3 Ls = uSunPos - modelMatrix[3].xyz, Vw = cameraPosition - wp;
        vSunO = vec3(dot(M[0], Ls), dot(M[1], Ls), dot(M[2], Ls)) / s;
        vViewO = vec3(dot(M[0], Vw), dot(M[1], Vw), dot(M[2], Vw)) / s;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uImpactHeat, uCryo, uCivLevel; uniform vec3 uSunColor, uSunPos; varying vec3 vObj, vSunO, vViewO, vWPos;
      ${sharedNoiseGLSL} ${eclipseShadowGLSL}
      float earthH(vec3 p){
        vec3 w = p * 1.7;
        vec3 q = w + 0.6 * vec3(noise3(w * 1.6 + 3.1), noise3(w * 1.6 + 7.7), noise3(w * 1.6 + 1.3));
        float v = 0.0, a = 0.5; vec3 x = q * 1.25;
        for (int i = 0; i < 6; i++) { v += a * noise3(x); x = x * 2.03 + vec3(5.2, 1.3, 8.1); a *= 0.5; }
        return v;
      }
      vec3 rotY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
      float cloudAt(vec3 p){
        vec3 q = rotY(p, uTime * 0.012);
        float c = fbm3(q * 3.0 + vec3(0.0, 0.0, 4.0) + 0.5 * vec3(noise3(q * 2.0), noise3(q * 2.0 + 5.0), 0.0));
        return smoothstep(0.5, 0.74, c + 0.07 * sin(p.y * 14.0));
      }
      void main(){
        vec3 P = normalize(vObj), L = normalize(vSunO), V = normalize(vViewO);
        float SEA = 0.545, eps = 0.004;
        float h = earthH(P);
        vec3 up = abs(P.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 t1 = normalize(cross(P, up)), t2 = cross(P, t1);
        float h1 = earthH(normalize(P + t1 * eps)), h2 = earthH(normalize(P + t2 * eps));
        float e = h - SEA;
        float landK = smoothstep(-0.004, 0.006, e);
        vec3 g = ((h1 - h) * t1 + (h2 - h) * t2) / eps;
        vec3 N = normalize(P - 0.16 * landK * g);
        float lat = abs(P.y);
        float m = fbm3(P * 3.2 + 9.0);
        float tmp = 1.0 - pow(lat, 1.6) * 1.2 - max(e, 0.0) * 1.8 + (noise3(P * 6.0) - 0.5) * 0.12;
        float shelf = smoothstep(-0.10, 0.0, e);
        vec3 ocean = mix(vec3(0.005, 0.035, 0.14), vec3(0.04, 0.32, 0.46), shelf * shelf);
        vec3 sand = vec3(0.72, 0.58, 0.34);
        vec3 land = mix(vec3(0.05, 0.19, 0.06), vec3(0.26, 0.40, 0.12), smoothstep(0.38, 0.62, m));
        float des = smoothstep(0.50, 0.38, m) * smoothstep(0.10, 0.28, lat) * (1.0 - smoothstep(0.5, 0.72, lat));
        land = mix(land, sand * (0.85 + 0.3 * noise3(P * 25.0)), des);
        land = mix(land, vec3(0.42, 0.45, 0.36), smoothstep(0.62, 0.82, lat));
        land = mix(land, vec3(0.38, 0.34, 0.30), smoothstep(0.09, 0.2, e));
        land = mix(land, sand, 1.0 - smoothstep(0.004, 0.02, e));
        land = mix(land, vec3(0.93, 0.95, 0.98), smoothstep(0.18, 0.0, tmp));
        vec3 albedo = mix(ocean, land, landK);
        float ice = smoothstep(0.88, 0.93, lat + (noise3(P * 8.0) - 0.5) * 0.08);
        albedo = mix(albedo, vec3(0.9, 0.95, 1.0), ice);
        float oceanMask = (1.0 - landK) * (1.0 - ice);

        float ngl = dot(P, L), ndl = max(dot(N, L), 0.0);
        vec3 ecl = eclipseFactor(vWPos, uSunPos);
        float cl = cloudAt(P), cs = cloudAt(normalize(P + L * 0.03));
        vec3 col = albedo * (0.012 + ndl * 1.12 * uSunColor * ecl * mix(1.0, 0.52, cs));
        vec3 H = normalize(L + V);
        col += uSunColor * ecl * pow(max(dot(N, H), 0.0), 130.0) * 0.95 * oceanMask * (1.0 - cl) * step(0.0, ngl);
        col += vec3(0.25, 0.52, 0.96) * uSunColor * ecl * pow(1.0 - max(dot(P, V), 0.0), 3.8) * 0.55 * smoothstep(-0.2, 0.4, ngl);
        vec3 cloudCol = vec3(0.96, 0.97, 1.0) * uSunColor * (0.018 + smoothstep(-0.12, 0.7, ngl) * 1.05 * ecl);
        col = mix(col, cloudCol, cl * 0.90);
        float night = smoothstep(0.05, -0.2, ngl);
        float city = smoothstep(0.55, 0.8, fbm3(P * 11.0 + 4.0)) * smoothstep(0.66, 0.85, noise3(P * 70.0)) * landK * (1.0 - ice) * (1.0 - smoothstep(0.65, 0.85, lat));
        col += vec3(1.0, 0.72, 0.38) * city * night * (1.0 - cl * 0.85) * 1.55 * clamp(uCivLevel, 0.0, 1.5);
        col += vec3(1.0, 0.45, 0.15) * exp(-ngl * ngl * 36.0) * 0.06 * (cl + oceanMask * 0.5);
        if (uCryo > 0.01) {
          float frost = clamp(uCryo * (0.65 + 0.55 * fbm3(P * 6.0)), 0.0, 1.0);
          vec3 iceC = vec3(0.82, 0.92, 1.0) * (0.04 + max(ndl, 0.0) * 1.08 * uSunColor * ecl);
          col = mix(col, iceC, frost * 0.92);
        }
        if (uImpactHeat > 0.01) {
          float crack = pow(clamp(1.0 - abs(fbm3(P * 7.5 + 2.0) * 2.0 - 1.0), 0.0, 1.0), 4.0);
          float lava = clamp(uImpactHeat * (0.35 + 0.95 * crack), 0.0, 1.0);
          col = mix(col, mix(vec3(1.1, 0.24, 0.02), vec3(1.8, 0.85, 0.25), lava), lava * 0.85);
        }
        gl_FragColor = vec4(col, 1.0);
      }`
  });
}

function createBackSideGlowMaterial(colorHex, power = 3.2, intensity = 1.15) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uPower: { value: power }, uIntensity: { value: intensity } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: `
      varying vec3 vNormalView, vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz; vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor; uniform float uPower, uIntensity;
      varying vec3 vNormalView, vViewPos;
      void main() {
        float rim = clamp(dot(-normalize(vNormalView), normalize(vViewPos)), 0.0, 1.0);
        gl_FragColor = vec4(uColor, clamp(pow(rim, uPower) * uIntensity, 0.0, 1.0));
      }
    `
  });
}

// Tai lửa quanh rìa sao: mặt phẳng luôn quay về camera, tâm bị chính quả cầu che
function createStarFlareMaterial(colorHex) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(colorHex) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ float s = length(modelMatrix[0].xyz); vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mv.xy += position.xy * s; vP = uv * 3.2 - 1.6; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vP; ${sharedNoiseGLSL}
      void main(){
        float r = length(vP); if (r < 0.97 || r > 1.6) discard;
        vec2 u = vP / r; float h = r - 1.0;
        float n = fbm3(vec3(u * 5.0, h * 7.0 - uTime * 0.12));
        vec3 w = vec3(u * 9.0 + (n - 0.5) * 3.0, h * 10.0 - uTime * 0.2);
        float strand = pow(clamp(1.0 - abs(fbm3(w) * 2.0 - 1.0) * 2.4, 0.0, 1.0), 3.0);
        float where_ = smoothstep(0.52, 0.72, fbm3(vec3(u * 2.2, uTime * 0.025)));       // chỉ phun ở vài vùng hoạt động
        float prom = strand * where_ * exp(-h * 6.5) * 2.6;
        float fur = exp(-h * 22.0) * (0.35 + n);                                          // viền sắc quyển lởm chởm
        float k = (prom + fur) * smoothstep(0.97, 1.0, r) * (1.0 - smoothstep(1.4, 1.6, r));
        gl_FragColor = vec4(mix(uColor * vec3(1.1, 0.55, 0.35), vec3(1.0, 0.85, 0.6), fur * 0.4) * k, 1.0);
      }`
  });
}

function createStarSurfaceMaterial(baseHex, isRedGiant = false, isWhiteDwarf = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(baseHex) },
      uIsRedGiant: { value: isRedGiant ? 1.0 : 0.0 },
      uIsWhiteDwarf: { value: isWhiteDwarf ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec2 vUv; varying vec3 vObj, vNormalView, vViewPos;
      void main() {
        vUv = uv; vObj = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz; vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    extensions: { derivatives: true },
    fragmentShader: `
      uniform float uTime, uIsRedGiant, uIsWhiteDwarf;
      uniform vec3 uColor;
      varying vec2 vUv; varying vec3 vObj, vNormalView, vViewPos;
      ${sharedNoiseGLSL}
      vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float cells(vec3 p){                                   // hạt đối lưu: khoảng cách tới biên giữa hai ô gần nhất (Worley)
        vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 g = vec3(float(x), float(y), float(z)), h = h33(i + g);
          vec3 o = g + 0.5 + 0.42 * sin(uTime * (0.25 + h * 0.35) + h * 6.2831) - f; float d = dot(o, o);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
        return sqrt(d2) - sqrt(d1);
      }
      void main() {
        vec3 q0 = normalize(vObj);
        float a = uTime * 0.012 * (1.0 - 0.35 * q0.y * q0.y), c = cos(a), s = sin(a);   // quay vi sai: xích đạo nhanh hơn cực
        vec3 q = vec3(c * q0.x - s * q0.z, q0.y, s * q0.x + c * q0.z);
        float mu = clamp(dot(normalize(vNormalView), normalize(vViewPos)), 0.0, 1.0);
        vec3 warp = vec3(fbm3(q * 5.0 + uTime * 0.03), fbm3(q * 5.0 + 9.0), fbm3(q * 5.0 + 17.0 - uTime * 0.02)) - 0.5;
        float freq = uIsRedGiant > 0.5 ? 6.0 : 26.0;          // sao khổng lồ đỏ có ô đối lưu rất lớn
        vec3 p = q * freq + warp * 1.6;
        float detail = 1.0 - smoothstep(0.35, 0.9, length(fwidth(q * freq)));    // nhìn xa: bỏ hạt để khỏi lấm tấm
        float gran = mix(0.62, smoothstep(0.02, 0.5, cells(p)), detail);
        float large = fbm3(q * 3.2 + warp + uTime * 0.015);
        float plasma = clamp(gran * 0.34 + (large - 0.5) * 1.1 + 0.46 + (fbm3(q * 60.0) - 0.5) * 0.25 * detail, 0.0, 1.0);
        vec3 surface;
        if (uIsWhiteDwarf > 0.5) surface = mix(vec3(0.72, 0.9, 1.0), vec3(1.0), smoothstep(0.2, 0.85, large));
        else if (uIsRedGiant > 0.5) surface = mix(mix(vec3(0.3, 0.035, 0.01), vec3(0.88, 0.2, 0.03), smoothstep(0.15, 0.55, plasma)), vec3(1.0, 0.6, 0.14), smoothstep(0.6, 0.95, plasma));
        else surface = mix(uColor * vec3(0.92, 0.7, 0.46), mix(uColor, vec3(1.0, 0.98, 0.9), 0.45), smoothstep(0.1, 0.95, plasma));
        float band = exp(-pow((abs(q.y) - 0.3) * 4.5, 2.0));  // vết đen tập trung ở vĩ độ trung bình
        float sn = fbm3(q * 6.5 + 7.0) + (fbm3(q * 30.0) - 0.5) * 0.12;
        float group_ = band * (1.0 - uIsWhiteDwarf);
        float pen = smoothstep(0.66, 0.695, sn) * group_, umb = smoothstep(0.718, 0.738, sn) * group_;
        surface *= 1.0 - pen * (0.38 + 0.2 * noise3(q * 90.0));
        surface = mix(surface, surface * vec3(0.22, 0.12, 0.08), umb);
        float fac = smoothstep(0.55, 0.64, sn) * (1.0 - pen) * band * (1.0 - mu);        // vùng sáng (faculae) thấy rõ gần rìa
        surface += vec3(0.45, 0.32, 0.16) * fac * (1.0 - uIsWhiteDwarf);
        vec3 limb = uIsWhiteDwarf > 0.5 ? vec3(0.75 + 0.25 * mu) : vec3(1.0) - vec3(0.5, 0.64, 0.76) * (1.0 - sqrt(mu));   // rìa tối và đỏ dần
        gl_FragColor = vec4(surface * limb * 1.55, 1.0);
      }
    `
  });
}

function createAccretionShaderMaterial(isQuasar) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uIsQuasar: { value: isQuasar ? 1.0 : 0.0 }, uFlareBoost: { value: 0.0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uIsQuasar, uFlareBoost;
      varying vec2 vUv;
      ${sharedNoiseGLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.21 || r > 1.0) discard;
        float normR = (r - 0.21) / 0.79;
        float angle = atan(p.y, p.x);
        float swirl = angle + uTime * (2.1 / (normR + 0.22)) - normR * 10.5;
        float n1 = fbm(vec2(normR * 14.0, swirl * 2.0));
        float n2 = fbm(vec2(normR * 28.0 - uTime * 0.7, swirl * 4.0));
        float density = mix(n1, n2, 0.5) * (0.55 + 0.45 * sin(normR * 44.0 + n1 * 6.5));
        float doppler = 0.3 + 1.25 * pow(0.5 + 0.5 * cos(angle + 0.55), 1.6);

        vec3 hotInner = vec3(1.0, 0.96, 0.86);
        vec3 midCol = uIsQuasar > 0.5 ? vec3(0.32, 0.82, 1.0) : vec3(1.0, 0.54, 0.14);
        vec3 outerCol = uIsQuasar > 0.5 ? vec3(0.62, 0.24, 0.95) : vec3(0.68, 0.12, 0.03);
        vec3 col = mix(mix(hotInner, midCol, smoothstep(0.0, 0.34, normR)), outerCol, smoothstep(0.34, 0.94, normR));
        col *= 1.5 * doppler * (0.85 + density * 0.95 + uFlareBoost * 0.9);
        float photonRing = exp(-pow((normR - 0.025) * 32.0, 2.0)) * 1.15;
        col += hotInner * photonRing;
        float alpha = clamp((density * 0.95 + photonRing * 0.55) * smoothstep(0.0, 0.035, normR) * pow(1.0 - normR, 1.55), 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

function createGravitationalLensShaderMaterial(isQuasar) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uIsQuasar: { value: isQuasar ? 1.0 : 0.0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime, uIsQuasar;
      varying vec2 vUv;
      ${sharedNoiseGLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.44 || r > 1.0) discard;
        float normR = (r - 0.44) / 0.56;
        float angle = atan(p.y, p.x);
        float arch = pow(abs(sin(angle)), 1.55);
        float n = fbm(vec2(normR * 12.0, angle * 3.0 + uTime * 0.9));
        vec3 col = mix(vec3(1.0, 0.94, 0.82), uIsQuasar > 0.5 ? vec3(0.4, 0.8, 1.0) : vec3(0.95, 0.45, 0.12), normR);
        float photonRing = exp(-pow(normR * 14.0, 2.0)) * 0.95;
        float haloArch = pow(1.0 - normR, 1.8) * arch * (0.45 + n * 0.55);
        gl_FragColor = vec4(col, clamp((photonRing + haloArch * 0.72) * smoothstep(0.0, 0.04, normR), 0.0, 0.92));
      }
    `
  });
}

function createVolumetricJetMaterial(colorHex) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(colorHex) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv; varying vec3 vNormalView, vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz; vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor;
      varying vec2 vUv; varying vec3 vNormalView, vViewPos;
      ${sharedNoiseGLSL}
      void main() {
        float lenFade = pow(1.0 - vUv.y, 2.2) * smoothstep(0.0, 0.07, vUv.y);
        float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.1);
        float stream = fbm(vec2(vUv.x * 8.0, vUv.y * 15.0 - uTime * 6.5));
        float coreHot = pow(edgeSoft, 2.8) * (1.0 - vUv.y * 0.75);
        vec3 col = mix(uColor, vec3(0.95, 0.98, 1.0), coreHot * 0.65);
        gl_FragColor = vec4(col, clamp(lenFade * edgeSoft * (0.38 + stream * 0.68), 0.0, 0.88));
      }
    `
  });
}

