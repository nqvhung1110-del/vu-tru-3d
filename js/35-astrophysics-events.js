// ==================== SỰ KIỆN VẬT LÝ THIÊN VĂN CỰC ĐOAN (KILONOVA · TDE · BH MERGER · TYPE Ia · BLUE STRAGGLER) ====================
(function () {
  const activeEffects = []; // { obj, age, life, kind, follow, onUpdate }
  const isNS = (b) => b && (b.kind === 'neutron' || b.kind === 'magnetar');
  const isBH = (b) => b && (b.kind === 'blackhole' || b.kind === 'quasar');

  function addTempEffect(obj, life, onUpdate, follow) {
    scene.add(obj);
    activeEffects.push({ obj, age: 0, life, onUpdate, follow: follow || null });
  }
  function clearEffects() {
    for (const e of activeEffects) { scene.remove(e.obj); disposeObject(e.obj); }
    activeEffects.length = 0;
  }

  // Tạo cặp tia phản lực tương đối tính (dùng cho sGRB của Kilonova và TDE Jet khi Hố Đen xé sao)
  function spawnTwinJets(pos, axis, radius, length, colorHex, life, followBody) {
    const grp = new THREE.Group();
    grp.position.copy(pos);
    const up = new THREE.Vector3(0, 1, 0);
    const dir = (axis && axis.lengthSq() > 1e-6) ? axis.clone().normalize() : new THREE.Vector3(0, 1, 0);
    grp.quaternion.setFromUnitVectors(up, dir);

    const geo = new THREE.CylinderGeometry(radius * 2.2, radius * 0.25, length, 28, 1, true);
    const mat = createVolumetricJetMaterial(colorHex);
    animatedShaders.push(mat);
    const jN = new THREE.Mesh(geo, mat); jN.position.y = length * 0.5;
    const jS = new THREE.Mesh(geo, mat); jS.position.y = -length * 0.5; jS.rotation.z = Math.PI;
    grp.add(jN, jS);

    addTempEffect(grp, life, (e, t) => {
      if (e.follow && bodies.includes(e.follow)) e.obj.position.copy(e.follow.pos);
      const grow = Math.min(1, t / 0.08);
      const fade = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
      e.obj.scale.set(0.6 + 0.5 * grow, Math.max(0.05, grow * fade), 0.6 + 0.5 * grow);
    }, followBody);
  }

  // Tạo đám mây nguyên tố nặng r-process (Vàng, Bạch Kim, Lanthanide) đổi màu xanh lam → tím → đỏ cam của KILONOVA
  function spawnKilonovaCloud(pos, R) {
    const N = 4200;
    const dir = new Float32Array(N * 3), spd = new Float32Array(N), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const eq = 0.65 + 0.6 * (1 - Math.abs(u)); // vật chất giàu lanthanide phóng mạnh hơn ở mặt phẳng xích đạo
      dir[i * 3] = s * Math.cos(a) * eq; dir[i * 3 + 1] = u * 0.75; dir[i * 3 + 2] = s * Math.sin(a) * eq;
      spd[i] = 0.35 + Math.pow(Math.random(), 0.7) * 0.9;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    geo.setAttribute('aSpd', new THREE.BufferAttribute(spd, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uR: { value: R }, uPR: { value: renderer.getPixelRatio() } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aDir; attribute float aSpd, aSeed; uniform float uT, uR, uPR; varying float vSeed, vT;
        void main(){
          float grow = uR * (1.0 - exp(-uT * 0.55)) + uT * 1.4;
          vec4 mv = modelViewMatrix * vec4(aDir * aSpd * grow, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((1.6 + aSeed * 2.4) * (1.0 + uT * 0.06) * uPR * 240.0 / max(1.0, -mv.z), 1.5, 52.0);
          vSeed = aSeed; vT = uT;
        }`,
      fragmentShader: `varying float vSeed, vT;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          // Quá trình r-process: chớp xanh-tím ban đầu -> chuyển sang đỏ-vàng (lanthanide / vàng / bạch kim)
          vec3 blueHot = vec3(0.42, 0.78, 1.0);
          vec3 violet = vec3(0.76, 0.35, 1.0);
          vec3 goldRed = vec3(1.0, 0.48, 0.16);
          vec3 col = mix(mix(blueHot, violet, smoothstep(0.0, 4.0, vT)), goldRed, smoothstep(3.5, 14.0, vT));
          col = mix(col, vec3(1.0, 0.92, 0.65), vSeed * 0.35);
          float a = exp(-d * d * 2.8) * (0.28 + 0.42 * vSeed) * (1.0 - smoothstep(14.0, 24.0, vT));
          gl_FragColor = vec4(col, a);
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.position.copy(pos); pts.frustumCulled = false;
    addTempEffect(pts, 24, (e) => { e.obj.material.uniforms.uT.value = e.age; e.obj.rotation.y += 0.002; });
  }

  // ---------- 1. KILONOVA (2 Sao Neutron / Magnetar hợp nhất) ----------
  function triggerKilonova(big, small) {
    const Mt = big.solarMass + small.solarMass;
    const pos = big.pos.clone().multiplyScalar(big.solarMass).addScaledVector(small.pos, small.solarMass).divideScalar(Mt);
    const vel = big.vel.clone().multiplyScalar(big.solarMass).addScaledVector(small.vel, small.solarMass).divideScalar(Mt);
    const relP = small.pos.clone().sub(big.pos), relV = small.vel.clone().sub(big.vel);
    const angMom = relP.clone().cross(relV);
    const jetAxis = angMom.lengthSq() > 1e-10 ? angMom.normalize() : new THREE.Vector3(0, 1, 0);
    const names = `${big.name} × ${small.name}`;
    const wasPinned = big.isPinned && small.isPinned;

    removeBody(small); removeBody(big);

    // ~6% khối lượng bức xạ thành sóng hấp dẫn + phóng vật chất r-process (vàng, bạch kim, urani)
    const ejectedM = Mt * 0.04;
    const radM = Mt * 0.025;
    const Mf = Mt - ejectedM - radM;
    const goldEarth = Math.round(ejectedM * EARTH_PER_SUN * 0.015);

    spawnKilonovaCloud(pos, 58);
    spawnTwinJets(pos, jetAxis, 2.2, 190, 0xc084fc, 12, null); // Short Gamma-Ray Burst (sGRB)
    spawnShockwave(pos, 0x7dd3fc, 130);
    spawnShockwave(pos, 0xc084fc, 85);
    spawnShockwave(pos, 0xfef08a, 45);
    if (gradePass) gradePass.uniforms.uFlash.value = 0.72;
    camShake = Math.max(camShake, 1.35);

    // Thổi nóng các hành tinh xung quanh
    for (const b of bodies) {
      if (b.kind !== 'planet' && b.kind !== 'moon') continue;
      const d = b.pos.distanceTo(pos);
      if (d < 260) b.impactHeatK = Math.min(3100, (b.impactHeatK || 0) + 2200 / (1 + d / 35));
    }

    let remnant;
    if (Mf > 2.5) {
      // Vượt giới hạn TOV -> sụp đổ thành Hố Đen Kerr đang quay nhanh!
      remnant = addBody({
        name: `Hố Đen Kilonova (${Mf.toFixed(2)} M☉)`, typeLabel: 'Hố đen Kerr sau Kilonova', kind: 'blackhole',
        solarMass: Mf, spin: 0.78, isPinned: wasPinned,
        desc: `Hình thành từ vụ nổ Kilonova (${names}). Tổng khối lượng vượt giới hạn TOV (2.5 M☉) nên sụp đổ thành Hố Đen quay nhanh (a* ≈ 0.78), phóng chớp Gamma (sGRB) và tổng hợp ~${goldEarth.toLocaleString('vi-VN')} lần khối lượng Trái Đất nguyên tố nặng (Vàng, Bạch Kim)!`,
        x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z
      });
      remnant.accretionFuel = 1.6;
    } else {
      remnant = addBody({
        name: `Siêu Magnetar Kilonova (${Mf.toFixed(2)} M☉)`, typeLabel: 'Siêu Sao Từ sau Kilonova', kind: 'magnetar',
        solarMass: Mf, baseTempK: 2200000, isPinned: wasPinned,
        desc: `Siêu sao từ quay cực nhanh hình thành sau vụ hợp nhất Kilonova (${names}), tổng hợp lượng lớn nguyên tố nặng r-process.`,
        x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z
      });
    }
    selectBody(remnant);
    HOOKS.emit('kilonova', { names, Mf, radM, goldEarth, collapsedBH: Mf > 2.5, pos });
    showToast(`💥 KILONOVA! ${names} bùng nổ tia Gamma (sGRB), rèn nguyên tố nặng & ${Mf > 2.5 ? 'sụp đổ thành Hố Đen Kerr!' : 'tạo Siêu Magnetar!'}`);
  }

  // ---------- 2. SÁP NHẬP HAI HỐ ĐEN TRONG N-BODY THẬT (Kerr + Bức xạ Sóng Hấp Dẫn) ----------
  function triggerBHMerger(big, small) {
    const M1 = big.solarMass, M2 = small.solarMass, Mt = M1 + M2;
    const eta = (M1 * M2) / (Mt * Mt);
    // Công thức khớp tương đối số (Buonanno-Kidder-Lehner / Barausse-Rezzolla)
    const fracRad = (1 - Math.sqrt(8 / 9)) * eta + 0.543 * eta * eta;
    const Mf = Mt * (1 - fracRad);
    const radM = Mt * fracRad;
    const orbitalSpin = 2 * Math.sqrt(3) * eta - 3.871 * eta * eta + 4.028 * Math.pow(eta, 3);
    const oldSpin = ((big.spin || 0) * M1 * M1 + (small.spin || 0) * M2 * M2) / (Mt * Mt);
    const af = Math.max(0, Math.min(0.998, orbitalSpin + oldSpin * 0.7));

    const pos = big.pos.clone().multiplyScalar(M1).addScaledVector(small.pos, M2).divideScalar(Mt);
    const vel = big.vel.clone().multiplyScalar(M1).addScaledVector(small.vel, M2).divideScalar(Mt);
    // Giật lùi bất đối xứng do sóng hấp dẫn (GW recoil kick)
    const asym = eta * eta * Math.sqrt(Math.max(0, 1 - 4 * eta));
    if (!big.isPinned && asym > 0.005) {
      const kickKms = Math.min(250, asym * 2800);
      const dir = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.2, Math.random() - 0.5).normalize();
      vel.addScaledVector(dir, kickKms * (AU_UNITS / KM_PER_AU));
    }

    const names = `${big.name} × ${small.name}`;
    removeBody(small);
    big.pos.copy(pos);
    if (!big.isPinned) big.vel.copy(vel);
    big.spin = af;
    big.accretionFuel = Math.max(big.accretionFuel || 0, 1.2);
    updateBodyPhysicalParams(big, Mf, null, true);
    big.desc = `Hố đen Kerr sau hợp nhất (${names}): M = ${formatMassDisplay(Mf)}, spin a* = ${af.toFixed(2)}. Đã chuyển hóa ${formatMassDisplay(radM)}c² thành Sóng Hấp Dẫn!`;
    if (selectedBody === big) syncInspectorInputs(big);

    spawnShockwave(pos, 0x38bdf8, Math.max(45, big.radius * 7));
    spawnShockwave(pos, 0xffffff, Math.max(20, big.radius * 3));
    if (gradePass) gradePass.uniforms.uFlash.value = 0.42;
    camShake = Math.max(camShake, 0.9);

    HOOKS.emit('gw-merger', { Mf, af, radiated: radM, names, fQnm: 250 });
    showToast(`🌊 SÁP NHẬP HỐ ĐEN! Bức xạ ${formatMassDisplay(radM)}c² thành Sóng Hấp Dẫn · Spin mới a* = ${af.toFixed(2)}`);
  }

  // ---------- 3. HỢP NHẤT 2 SAO LÙN TRẮNG -> SIÊU TÂN TINH LOẠI Ia ----------
  function triggerWDMerger(big, small) {
    const Mt = big.solarMass + small.solarMass;
    const pos = big.pos.clone().multiplyScalar(big.solarMass).addScaledVector(small.pos, small.solarMass).divideScalar(Mt);
    const vel = big.vel.clone().multiplyScalar(big.solarMass).addScaledVector(small.vel, small.solarMass).divideScalar(Mt);
    const names = `${big.name} × ${small.name}`;
    if (Mt > 1.44) {
      // Vượt giới hạn Chandrasekhar -> nổ nhiệt hạch hoàn toàn, KHÔNG để lại lõi!
      removeBody(small); removeBody(big);
      spawnShockwave(pos, 0xffffff, 75);
      spawnShockwave(pos, 0x38bdf8, 125);
      spawnDebrisCloud(pos, vel, 220, [0xffffff, 0x38bdf8, 0x93c5fd, 0xfef08a], 28, 18, null);
      if (gradePass) gradePass.uniforms.uFlash.value = 0.78;
      camShake = Math.max(camShake, 1.2);
      for (const b of bodies) {
        if (b.kind !== 'planet' && b.kind !== 'moon') continue;
        const d = b.pos.distanceTo(pos);
        if (d < 250) b.impactHeatK = Math.min(3100, (b.impactHeatK || 0) + 2100 / (1 + d / 35));
      }
      HOOKS.emit('supernova-boom', { pos, mass: Mt, name: names, R: 95, typeIa: true });
      showToast(`💥 SIÊU TÂN TINH LOẠI Ia! ${names} vượt giới hạn Chandrasekhar (1.44 M☉) — nổ tan hoàn toàn không để lại lõi!`);
    } else {
      removeBody(small);
      if (!big.isPinned) big.vel.copy(vel);
      big.baseTempK = Math.min(90000, (big.baseTempK || 30000) * 1.45);
      updateBodyPhysicalParams(big, Mt, null, true);
      spawnShockwave(pos, 0xbae6fd, 35);
      showToast(`⚪ Hai Sao Lùn Trắng hợp nhất thành lõi nặng ${Mt.toFixed(2)} M☉ (dưới giới hạn 1.44 M☉).`);
    }
  }

  // ---------- 4. HỢP NHẤT 2 NGÔI SAO THƯỜNG -> SAO XANH LẠC LOÀI (BLUE STRAGGLER) + LUMINOUS RED NOVA ----------
  function triggerStellarMerger(big, small) {
    const Mt = big.solarMass + small.solarMass;
    const pos = big.pos.clone().multiplyScalar(big.solarMass).addScaledVector(small.pos, small.solarMass).divideScalar(Mt);
    const vel = big.vel.clone().multiplyScalar(big.solarMass).addScaledVector(small.vel, small.solarMass).divideScalar(Mt);
    const names = `${big.name} × ${small.name}`;
    removeBody(small);
    if (!big.isPinned) big.vel.copy(vel);
    big.pos.copy(pos);

    if (Mt >= 120) {
      big.solarMass = Mt;
      showToast(`☢️ Tổng khối lượng vượt 120 M☉! Kích hoạt Siêu Tân Tinh Bất Ổn Định Cặp!`);
      endStarLifecycle(big);
      return;
    }

    const Mf = Mt * 0.92; // ~8% vỏ khí bị đẩy văng tạo Luminous Red Nova
    big.isRedGiant = false;
    big.giantExpansion = 1.0;
    big.ageYears = Math.min(big.ageYears, big.mainSeqLifeYears * 0.25); // trẻ hóa nhờ trộn nhiên liệu Hydro tươi
    big.name = `Sao Xanh Lạc Loài (${Mf.toFixed(1)} M☉)`;
    big.labelEl.textContent = big.name;
    big.typeLabel = 'Sao hợp nhất (Blue Straggler)';
    big.desc = `Ngôi sao trẻ hóa, nóng và sáng hơn sau khi hợp nhất từ ${names}, đồng thời đẩy ~8% vỏ khí ra ngoài tạo Tân Tinh Đỏ Sáng (Luminous Red Nova).`;
    updateBodyPhysicalParams(big, Mf, null, true);
    if (selectedBody === big) {
      document.getElementById('insp-name').textContent = big.name;
      document.getElementById('insp-type').textContent = big.typeLabel;
      document.getElementById('insp-desc').textContent = big.desc;
      syncInspectorInputs(big);
    }

    spawnShockwave(pos, 0xfb923c, Math.max(32, big.radius * 4.5));
    spawnShockwave(pos, 0xfef08a, Math.max(18, big.radius * 2.5));
    spawnDebrisCloud(pos, vel, 120, [0xfb923c, 0xf43f5e, 0xfef08a, 0x93c5fd], 15, 14, null);
    if (gradePass) gradePass.uniforms.uFlash.value = 0.35;
    HOOKS.emit('stellar-merger', { names, Mf, pos });
    showToast(`🌟 TÂN TINH ĐỎ SÁNG! ${names} hợp nhất thành Sao Xanh Lạc Loài (${Mf.toFixed(1)} M☉) nóng & trẻ hơn!`);
  }

  // ---------- 5. SỰ KIỆN XÉ THỦY TRIỀU TDE: HỐ ĐEN HÚT SAO TẠO ĐĨA BỒI TỤ & TIA PHẢN LỰC ----------
  function triggerTDE(attractor, victimInfo) {
    const wasDormant = !!attractor.noDisk;
    const isStar = victimInfo.kind === 'star' || victimInfo.kind === 'whitedwarf';
    attractor.noDisk = false; // Bật đĩa bồi tụ thật nếu trước đó hố đen đang "ngủ" không có đĩa!
    if (attractor.cfg) attractor.cfg.noDisk = false;
    attractor.accretionFuel = Math.min(2.6, (attractor.accretionFuel || 0) + (isStar ? 2.1 : 1.0));
    if (attractor.group.userData.diskMat) {
      attractor.group.userData.diskMat.uniforms.uFlareBoost.value = Math.max(
        attractor.group.userData.diskMat.uniforms.uFlareBoost.value,
        isStar ? 2.4 : 1.5
      );
    }

    if (isStar) {
      // Lấy trục vuông góc đĩa bồi tụ của hố đen để phóng 2 tia phản lực tương đối tính (Relativistic TDE Jet)
      const disk = attractor.group.userData.diskMesh;
      const axis = new THREE.Vector3(0, 1, 0);
      if (disk) {
        attractor.group.updateMatrixWorld(true);
        const q = new THREE.Quaternion();
        disk.getWorldQuaternion(q);
        axis.set(0, 0, 1).applyQuaternion(q).normalize();
      }
      spawnTwinJets(attractor.pos, axis, Math.max(1.2, attractor.radius * 0.45), Math.max(90, attractor.radius * 18), 0x38bdf8, 22, attractor);
      if (gradePass) gradePass.uniforms.uFlash.value = Math.max(gradePass.uniforms.uFlash.value, 0.35);
      camShake = Math.max(camShake, 0.65);
      HOOKS.emit('tde-event', { attractor: attractor.name, victim: victimInfo.name, wasDormant, isStar: true });
      showToast(`🌀 SỰ KIỆN TDE! ${attractor.name} xé toạc ${victimInfo.name} → ${wasDormant ? 'hình thành Đĩa Bồi Tụ mới' : 'đĩa bồi tụ bùng sáng dữ dội'} & phóng Tia Phản Lực!`);
    } else {
      HOOKS.emit('tde-event', { attractor: attractor.name, victim: victimInfo.name, wasDormant, isStar: false });
      showToast(`🕳️ ${attractor.name} xé nát ${victimInfo.name} thành dòng vật chất bồi tụ vào đĩa!`);
    }
  }

  function resolveSpecialCollision(big, small) {
    if (isNS(big) && isNS(small)) { triggerKilonova(big, small); return true; }
    if (isBH(big) && isBH(small)) { triggerBHMerger(big, small); return true; }
    if (big.kind === 'whitedwarf' && small.kind === 'whitedwarf') { triggerWDMerger(big, small); return true; }
    if (big.kind === 'star' && small.kind === 'star') { triggerStellarMerger(big, small); return true; }
    return false;
  }

  HOOKS.step('astro-events', (dt) => {
    if (isPaused) return;
    const h = Math.min(dt, 0.05);
    for (let i = activeEffects.length - 1; i >= 0; i--) {
      const e = activeEffects[i];
      e.age += h;
      const t = Math.min(1, e.age / e.life);
      if (e.onUpdate) e.onUpdate(e, t);
      if (e.age >= e.life) {
        scene.remove(e.obj); disposeObject(e.obj);
        activeEffects.splice(i, 1);
      }
    }
  }, 35);
  HOOKS.load('astro-events', { before: clearEffects }, 35);

  window.ASTRO_EVENTS = { resolveSpecialCollision, triggerKilonova, triggerBHMerger, triggerWDMerger, triggerStellarMerger, triggerTDE };
})();
