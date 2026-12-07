// ==================== BÁN KÍNH ROCHE THẬT & MẢNH VỠ THỦY TRIỀU ====================
// Giới hạn Roche (thể lỏng): d = 2.44·r_v·(M/m)^(1/3); thể rắn: 1.26·r_v·(M/m)^(1/3) — dùng bán kính/khối lượng THẬT (km, M☉).
// Tiêu chí Hills: nếu d nằm TRONG chân trời/bề mặt vật chủ thì vật bị nuốt nguyên khối, không bị xé.
const UNIT_KM = KM_PER_AU / AU_UNITS;                 // 1 đơn vị cảnh ≈ 2,34 triệu km (nhất quán với G_PHYSICAL)
function horizonKm(p) { return (p.kind === 'blackhole' || p.kind === 'quasar') ? calcSchwarzschildKm(p.solarMass) : p.radiusKm; }
// Chỉ các vật này mới có thể làm "chủ thủy triều" (điều kiện cần của isTidalPrimary, không phụ thuộc nạn nhân): dùng để lọc 1 lần mỗi khung.
function isTidalCandidate(p) { return p.kind === 'blackhole' || p.kind === 'quasar' || p.kind === 'neutron' || p.kind === 'magnetar' || (p.kind === 'planet' && p.solarMass > 40 / EARTH_PER_SUN); }
function isTidalPrimary(victim, p) {
  if (p === victim || p.solarMass <= victim.solarMass * 1.1) return false;
  if (HOOKS.tidalBlocked(victim, p)) return false;
  const compact = p.kind === 'blackhole' || p.kind === 'quasar' || p.kind === 'neutron' || p.kind === 'magnetar';
  const gasGiant = p.kind === 'planet' && p.solarMass > 40 / EARTH_PER_SUN && (victim.kind === 'planet' || victim.kind === 'moon');
  if (!compact && !gasGiant) return false;
  if ((victim.kind === 'neutron' || victim.kind === 'magnetar') && p.kind !== 'blackhole' && p.kind !== 'quasar') return false;
  return true;
}
function rocheKm(victim, p) {
  const gas = victim.cfg && victim.cfg.texStyle === 'gas';
  const fluid = (victim.kind !== 'planet' && victim.kind !== 'moon') || gas || victim.solarMass * EARTH_PER_SUN > 15;
  return (fluid ? 2.44 : 1.26) * victim.radiusKm * Math.cbrt(p.solarMass / victim.solarMass);
}
function rocheUnits(victim, p) { const km = rocheKm(victim, p); return km > horizonKm(p) ? km / UNIT_KM : 0; }

function spawnTidalDebris(v, att, count = 150) {
  const axis = new THREE.Vector3().subVectors(att.pos, v.pos);
  if (axis.lengthSq() < 1e-9) axis.set(1, 0, 0);
  axis.normalize();
  const side = new THREE.Vector3(-axis.z, 0, axis.x); if (side.lengthSq() < 1e-6) side.set(0, 0, 1); side.normalize();
  const up = new THREE.Vector3().crossVectors(axis, side);
  const base = new THREE.Color(v.color || '#94a3b8'), hot = new THREE.Color(0xfbbf24), c = new THREE.Color();
  const share = v.solarMass / count, R = Math.max(0.6, v.radius);
  for (let i = 0; i < count; i++) {
    let ux, uy, uz; do { ux = Math.random() * 2 - 1; uy = Math.random() * 2 - 1; uz = Math.random() * 2 - 1; } while (ux * ux + uy * uy + uz * uz > 1);
    const along = ux * R * 3.0, a = uy * R * 0.8, b = uz * R * 0.8;       // bị kéo giãn dọc trục hướng về vật chủ
    c.copy(base).lerp(hot, Math.random() * 0.7);
    debEmit(2, v.pos.x + axis.x * along + side.x * a + up.x * b, v.pos.y + axis.y * along + side.y * a + up.y * b, v.pos.z + axis.z * along + side.z * a + up.z * b,
      v.vel.x, v.vel.y, v.vel.z, 35 + Math.random() * 25, 0.5 + Math.random() * 0.6, c.r, c.g, c.b, share);
  }
}

function updateDebris(dt, adv, G) {
  if (debTop === 0) return;
  const att = [];
  const cand = bodies.filter(b => b.kind !== 'galaxy' && !b.isRepulsor).sort((a, b) => b.solarMass - a.solarMass).slice(0, 4);
  for (const b of cand) att.push({ b, x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: b.vel.x, vy: b.vel.y, vz: b.vel.z, gm: G * b.solarMass, cap2: Math.pow(b.radius * 0.9, 2), pend: 0 });
  const na = att.length;
  for (let i = 0; i < debTop; i++) {
    const mode = debMode[i]; if (!mode) continue;
    const k = i * 3;
    debAge[i] += dt;
    const t = debAge[i] / debLife[i];
    if (t >= 1) { if (mode === 2 && na > 0) att[0].pend += debMass[i]; debMode[i] = 0; debGSize[i] = 0; continue; }   // hết hạn hiển thị: vật chất vẫn thuộc vật chủ (bảo toàn khối lượng)
    if (mode === 1) {
      const d = Math.exp(-0.25 * dt);
      debV[k] *= d; debV[k + 1] *= d; debV[k + 2] *= d;
      debP[k] += debV[k] * dt; debP[k + 1] += debV[k + 1] * dt; debP[k + 2] += debV[k + 2] * dt;
    } else if (adv > 0 && na > 0) {
      let tau2 = Infinity;
      for (let q = 0; q < na; q++) {
        const a = att[q], dx = a.x - debP[k], dy = a.y - debP[k + 1], dz = a.z - debP[k + 2];
        const r2 = dx * dx + dy * dy + dz * dz + SOFT2, tt = r2 * Math.sqrt(r2) / a.gm;
        if (tt < tau2) tau2 = tt;
      }
      const n = Math.min(24, Math.max(1, Math.ceil(adv / (0.03 * Math.sqrt(tau2))))), h = adv / n;
      let dead = false;
      for (let s = 0; s < n && !dead; s++) {
        const back = adv - (s + 0.5) * h;                       // vị trí vật chủ tại giữa bước (ngoại suy theo vận tốc)
        let ax = 0, ay = 0, az = 0, hit = -1;
        for (let q = 0; q < na; q++) {
          const a = att[q], dx = a.x - a.vx * back - debP[k], dy = a.y - a.vy * back - debP[k + 1], dz = a.z - a.vz * back - debP[k + 2];
          const raw = dx * dx + dy * dy + dz * dz;
          if (raw < a.cap2) { hit = q; break; }
          const r2 = raw + SOFT2, inv = a.gm / (r2 * Math.sqrt(r2));
          ax += dx * inv; ay += dy * inv; az += dz * inv;
        }
        if (hit >= 0) { att[hit].pend += debMass[i]; dead = true; break; }
        debV[k] += ax * h; debV[k + 1] += ay * h; debV[k + 2] += az * h;
        debP[k] += debV[k] * h; debP[k + 1] += debV[k + 1] * h; debP[k + 2] += debV[k + 2] * h;
      }
      if (dead) { debMode[i] = 0; debGSize[i] = 0; continue; }
    }
    if (Math.abs(debP[k]) > 30000 || Math.abs(debP[k + 1]) > 30000 || Math.abs(debP[k + 2]) > 30000) { if (mode === 2 && na > 0) att[0].pend += debMass[i]; debMode[i] = 0; debGSize[i] = 0; continue; }
    const f = Math.min(1, t / 0.04) * (1 - t) * (1 - t) * 1.6;
    debGPos[k] = debP[k]; debGPos[k + 1] = debP[k + 1]; debGPos[k + 2] = debP[k + 2];
    debGCol[k] = debRGB[k] * f; debGCol[k + 1] = debRGB[k + 1] * f; debGCol[k + 2] = debRGB[k + 2] * f;
    debGSize[i] = debSize[i];
  }
  while (debTop > 0 && !debMode[debTop - 1]) debTop--;
  for (const a of att) if (a.pend > 0 && bodies.includes(a.b)) {      // khối lượng rơi vào hố đen được cộng dần, không cộng "phép thuật"
    updateBodyPhysicalParams(a.b, a.b.solarMass + a.pend, null, true);
    if (a.b.group.userData.diskMat) a.b.group.userData.diskMat.uniforms.uFlareBoost.value = Math.max(a.b.group.userData.diskMat.uniforms.uFlareBoost.value, 0.9);
  }
  debGeo.setDrawRange(0, debTop);
  debPosAttr.needsUpdate = debColAttr.needsUpdate = debSizeAttr.needsUpdate = true;
}

function shredPlanet(planet, mode = 'shatter', attractor = null) {
  HOOKS.emit('before-change', 'xé/vỡ ' + (planet && planet.name), 'auto');
  if (!planet) return;
  const pos = planet.pos.clone();
  const vel = planet.vel.clone();
  const name = planet.name;
  const mass = planet.solarMass;
  const victimInfo = { pos: pos.clone(), vel: vel.clone(), radius: planet.radius, solarMass: mass, kind: planet.kind, name, color: (planet.cfg && planet.cfg.color) || '#94a3b8' };
  removeBody(planet);

  if (mode === 'swallow' && attractor) {
    spawnShockwave(pos, 0x93c5fd, 60);
    updateBodyPhysicalParams(attractor, attractor.solarMass + mass, null, true);
    if (attractor.group.userData.diskMat) attractor.group.userData.diskMat.uniforms.uFlareBoost.value = 1.6;
    showToast(`🌊 ${attractor.name} nuốt trọn ${name}, phát ra sóng hấp dẫn!`);
  } else if (mode === 'tidal') {
    spawnShockwave(pos, 0xf97316, 22);
    if (attractor) {
      const isStarVictim = victimInfo.kind === 'star' || victimInfo.kind === 'whitedwarf';
      spawnTidalDebris(victimInfo, attractor, isStarVictim ? 260 : 150);   // mảnh vỡ rơi theo hấp dẫn thật, khối lượng cộng dần khi chạm vật chủ
      if (attractor.group.userData.diskMat) attractor.group.userData.diskMat.uniforms.uFlareBoost.value = Math.max(attractor.group.userData.diskMat.uniforms.uFlareBoost.value, isStarVictim ? 2.2 : 1.5);
      if (window.ASTRO_EVENTS && ASTRO_EVENTS.triggerTDE && (attractor.kind === 'blackhole' || attractor.kind === 'quasar')) {
        ASTRO_EVENTS.triggerTDE(attractor, victimInfo);
      } else {
        showToast(`🕳️ ${attractor.name} đã xé toạc ${name} — mảnh vỡ đang rơi xoáy theo hấp dẫn thật!`);
      }
    } else {
      spawnDebrisCloud(pos, vel, 95, [0xfbbf24, 0xf97316, 0xef4444, 0x94a3b8], 5, 12);
      showToast(`🌀 ${name} bị lực thủy triều xé thành vành mảnh vỡ!`);
    }
  } else if (mode === 'vaporize') {
    spawnShockwave(pos, 0x38bdf8, 18);
    spawnDebrisCloud(pos, vel, 50, [0xbae6fd, 0xfef08a, 0xffffff], 7, 8, null);
    showToast(`🔥 ${name} đã bốc hơi hoàn toàn do nhiệt độ vượt quá 3.200 K!`);
  } else {
    spawnShockwave(pos, 0xfbbf24, 24);
    spawnDebrisCloud(pos, vel, 75, [0x94a3b8, 0xd97706, 0xef4444, 0xfde047], 13, 11, null);
    showToast(`💥 ${name} đã vỡ vụn thành đám tiểu hành tinh!`);
  }
}

// giải phóng geometry/material (không đụng texture dùng chung và geometry chung của Sprite)
function disposeObject(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) {
      m.dispose();
      const i = animatedShaders.indexOf(m); if (i !== -1) animatedShaders.splice(i, 1);
    }
  });
}

function removeBody(body) { return HOOKS.runBodyRemove(body, removeBodyCore); }
function removeBodyCore(body) {
  HOOKS.emit('before-change', 'xóa ' + (body && body.name), 'user');
  const idx = bodies.indexOf(body);
  if (idx === -1) return;
  scene.remove(body.group);
  scene.remove(body.trailLine);
  if (body.group.userData.accretionStream) scene.remove(body.group.userData.accretionStream);
  if (body.labelEl) body.labelEl.remove();
  disposeObject(body.group); disposeObject(body.trailLine); disposeObject(body.group.userData.accretionStream);
  bodies.splice(idx, 1);
  if (selectedBody === body) { selectedBody = null; document.getElementById('right-panel').classList.add('hidden'); }
  if (followTarget === body) followTarget = null;
}

function clearUniverse() {
  stopMerger();
  const rep_ = document.getElementById('impact-report'); if (rep_) rep_.classList.remove('show');
  while (bodies.length > 0) removeBody(bodies[0]);
  debrisClear(); dustClear(); nbResetBaseline(true);
  staticLines.forEach(l => { scene.remove(l); disposeObject(l); }); staticLines = [];
  shockwaves.forEach(s => { scene.remove(s.mesh); disposeObject(s.mesh); }); shockwaves = [];
  selectedBody = null; followTarget = null; cameraFlyGoal = null;
  document.getElementById('right-panel').classList.add('hidden');
}

function spawnDebrisCloud(pos, baseVel, count, colorList, speedSpread, lifeSec) {
  const c = new THREE.Color(), r = Math.random;
  for (let i = 0; i < count; i++) {
    c.set(colorList[Math.floor(r() * colorList.length)]);
    debEmit(1, pos.x + (r() - 0.5) * 3.2, pos.y + (r() - 0.5) * 1.5, pos.z + (r() - 0.5) * 3.2,
      (r() - 0.5) * speedSpread, (r() - 0.5) * speedSpread * 0.5, (r() - 0.5) * speedSpread,
      lifeSec * (0.7 + r() * 0.6), 0.35 + r() * 0.5, c.r, c.g, c.b, 0);
  }
}

function addOrbitRing(radius) {
  const pts = [];
  for (let i = 0; i <= 144; i++) { const a = (i / 144) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius)); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08 }));
  line.visible = document.getElementById('chk-orbits').checked;
  scene.add(line);
  staticLines.push(line);
}

function spawnShockwave(pos, colorHex = 0xfbbf24, maxScale = 25, fx = true) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uFade: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN, vV, vObj; void main(){ vObj = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uFade; varying vec3 vN, vV, vObj; ${sharedNoiseGLSL}
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        float n = 0.55 + 0.9 * noise3(normalize(vObj) * 4.0 + uFade * 3.0);
        float rim = pow(1.0 - f, 2.2) * n, body = 0.1 * f;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.4) * (rim * 2.4 + body), (rim * 0.9 + body * 0.5) * uFade);
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat);
  mesh.position.copy(pos);
  scene.add(mesh);
  shockwaves.push({ mesh, age: 0, maxScale, speed: 0.55 });
  if (fx) spawnImpactFX(pos, Math.max(1.2, maxScale * 0.13), colorHex);
}

function computeCircularOrbitVelocity(pos, attractor) {
  const rVec = new THREE.Vector3().subVectors(pos, attractor.pos);
  const r = rVec.length();
  if (r < 0.1) return new THREE.Vector3();
  const speed = Math.sqrt((G_PHYSICAL * gravityMult * attractor.solarMass) / r);
  return new THREE.Vector3(-rVec.z, 0, rVec.x).normalize().multiplyScalar(speed).add(attractor.vel);
}

function flyCameraToBody(body) {
  followTarget = body;
  const dist = body.kind === 'galaxy' ? body.group.userData.galaxyR * 1.7 : Math.max(body.radius * 5.2, 11);
  cameraFlyGoal = { body, offset: new THREE.Vector3(dist * 0.85, dist * 0.55, dist * 1.05) };
  showToast(`🔍 Bay tới cận cảnh: ${body.name}`);
}

// ==================== LƯỚI KHÔNG-THỜI GIAN 3D MƯỢT ====================
function updateSpacetimeWells() {
  const showGrid = document.getElementById('chk-spacetime').checked;
  spacetimeMesh.visible = showGrid;
  if (!showGrid) return;

  const heavyBodies = bodies
    .filter(b => b.kind !== 'moon' && b.kind !== 'galaxy')
    .sort((a, b) => b.solarMass - a.solarMass)
    .slice(0, MAX_WELLS);

  const wellsArr = spacetimeUniforms.uWells.value;
  for (let i = 0; i < MAX_WELLS; i++) {
    if (i < heavyBodies.length) {
      const b = heavyBodies[i];
      const isCompact = (b.kind === 'blackhole' || b.kind === 'quasar' || b.kind === 'neutron' || b.kind === 'magnetar' || b.kind === 'whitedwarf');
      const mEarth = b.solarMass * EARTH_PER_SUN;
      let depth = Math.min(280, Math.pow(Math.max(0.05, mEarth), 0.25) * (isCompact ? 9.5 : 3.8) * gravityMult);
      if (b.isRepulsor) depth = -depth * 0.75;
      const softness = Math.max(22.0, b.radius * 2.2);
      wellsArr[i].set(b.pos.x, b.pos.z, depth, softness);
    } else {
      wellsArr[i].set(0, 0, 0, 1);
    }
  }
  spacetimeUniforms.uWellCount.value = heavyBodies.length;
}

