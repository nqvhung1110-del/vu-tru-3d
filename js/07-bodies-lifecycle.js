// ==================== THÊM & TIẾN HÓA THIÊN THỂ ====================
function addBody(cfg) { return HOOKS.runBodyAdd(cfg, addBodyCore); }
function addBodyCore(cfg) {
  HOOKS.emit('before-change', 'thêm thiên thể', 'user');
  const solarMass = cfg.solarMass !== undefined ? cfg.solarMass : 1;
  const radiusKm = cfg.radiusKm !== undefined
    ? cfg.radiusKm
    : computePhysicalRadiusFromMass(cfg.kind, solarMass, cfg.isRedGiant, cfg.giantFactor || 1);

  const visualR = calcVisualRadiusFromReal(cfg.kind, solarMass, radiusKm);
  cfg.radius = visualR;

  const { group, hitMesh } = buildCelestialMesh(cfg);
  group.position.set(cfg.x || 0, cfg.y || 0, cfg.z || 0);

  const maxTrail = cfg.kind === 'moon' ? 45 : 140;
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxTrail * 3), 3));
  const trailLine = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({
    color: cfg.trailColor || cfg.color || 0x38bdf8, transparent: true, opacity: cfg.kind === 'moon' ? 0.3 : 0.45
  }));
  trailLine.visible = document.getElementById('chk-trails').checked;
  scene.add(trailLine);

  const labelEl = document.createElement('div');
  labelEl.className = 'body-label' + (cfg.kind === 'moon' ? ' moon-label' : '');
  labelEl.textContent = cfg.name;
  labelEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    selectBody(body);
    if (interactionMode === 'drag') startDraggingBody(body);
  });
  labelEl.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    selectBody(body);
    flyCameraToBody(body);
  });
  labelsLayer.appendChild(labelEl);

  const mainSeqLifeYears = cfg.kind === 'star' ? Math.max(3e6, 1e10 * Math.pow(Math.max(0.15, solarMass), -2.5)) : 0;
  const startAgeYears = cfg.ageYears !== undefined ? cfg.ageYears : (cfg.isRedGiant ? mainSeqLifeYears * 0.92 : mainSeqLifeYears * 0.46);

  const body = {
    id: Math.random().toString(36).slice(2),
    name: cfg.name,
    typeLabel: cfg.typeLabel || 'Thiên thể',
    kind: cfg.kind || 'planet',
    solarMass,
    radiusKm,
    radius: visualR,
    baseRadius: visualR,
    luminosity: cfg.luminosity !== undefined ? cfg.luminosity : (cfg.kind === 'star' ? Math.pow(solarMass, 3.5) : 0),
    baseTempK: cfg.baseTempK !== undefined ? cfg.baseTempK : (cfg.kind === 'star' ? 5778 * Math.pow(solarMass, 0.5) : 288),
    greenhouseK: cfg.greenhouseK || 0,
    albedo: cfg.albedo !== undefined ? cfg.albedo : 0.30,
    internalHeatK: cfg.internalHeatK || 0,
    impactHeatK: cfg.impactHeatK || 0,
    orbitIncl: cfg.orbitIncl || 0,
    distStr: cfg.distStr || '1.00 AU',
    redshift: cfg.redshift || null,
    desc: cfg.desc || 'Thiên thể trong vũ trụ mô phỏng.',
    pos: new THREE.Vector3(cfg.x || 0, cfg.y || 0, cfg.z || 0),
    vel: new THREE.Vector3(cfg.vx || 0, cfg.vy || 0, cfg.vz || 0),
    parentBody: cfg.parentBody || null,
    orbitRadius: cfg.orbitRadius || 0,
    orbitAngle: cfg.orbitAngle || 0,
    group,
    hitMesh,
    trailLine,
    trailPoints: [],
    maxTrail,
    labelEl,
    isBeingDragged: false,
    isPinned: cfg.isPinned || false,
    isRepulsor: cfg.isRepulsor || (cfg.kind === 'wormhole'),
    flareTimer: 0,
    ageYears: startAgeYears,
    mainSeqLifeYears,
    isRedGiant: cfg.isRedGiant || false,
    giantExpansion: cfg.giantExpansion || 1.0,
    tidalStress: 0,
    tidalAttractor: null
  };

  if (hitMesh) hitMesh.userData.bodyRef = body;
  body.cfg = Object.assign({}, cfg, { parentBody: null });
  body.coolDown = 0;
  bodies.push(body);
  applyRealTexture(body);
  return body;
}

function updateBodyPhysicalParams(body, newSolarMass, customRadiusKm = null, autoScaleRadius = true) {
  return HOOKS.runBodyUpdate(body, newSolarMass, customRadiusKm, autoScaleRadius, updateBodyPhysicalParamsCore);
}
function updateBodyPhysicalParamsCore(body, newSolarMass, customRadiusKm = null, autoScaleRadius = true) {
  HOOKS.emit('before-change', 'sửa thông số ' + (body && body.name), 'user');
  body.solarMass = Math.max(1e-9, newSolarMass);

  // Giới hạn Chandrasekhar (1.44 M☉) cho Sao Lùn Trắng -> Nổ Siêu tân tinh loại Ia!
  if (body.kind === 'whitedwarf' && body.solarMass > 1.44) {
    showToast(`💥 ${body.name} vượt giới hạn Chandrasekhar (1.44 M☉) và bùng nổ Siêu Tân Tinh Loại Ia!`);
    const pos = body.pos.clone();
    const vel = body.vel.clone();
    removeBody(body);
    spawnShockwave(pos, 0xffffff, 55);
    spawnShockwave(pos, 0x38bdf8, 100);
    spawnDebrisCloud(pos, vel, 180, [0xffffff, 0x38bdf8, 0xfef08a, 0xf43f5e], 24, 15, null);
    return;
  }

  // Giới hạn TOV (2.5 M☉) cho Sao Neutron -> Sụp đổ thành Hố Đen
  if (body.kind === 'neutron' && body.solarMass > 2.5) {
    showToast(`⚠️ ${body.name} vượt giới hạn TOV (2.5 M☉) và sụp đổ thành Hố Đen!`);
    const pos = body.pos.clone();
    const m = body.solarMass;
    removeBody(body);
    const bh = addBody({ name: 'Hố Đen Sụp Đổ Từ Sao Neutron', typeLabel: 'Hố đen khối lượng sao', kind: 'blackhole', solarMass: m, isPinned: true, x: pos.x, y: pos.y, z: pos.z });
    selectBody(bh);
    return;
  }

  if (customRadiusKm !== null) body.radiusKm = Math.max(0.1, customRadiusKm);
  else if (autoScaleRadius) body.radiusKm = computePhysicalRadiusFromMass(body.kind, body.solarMass, body.isRedGiant, body.giantExpansion);

  if (body.kind === 'blackhole' || body.kind === 'quasar') {
    body.radiusKm = calcSchwarzschildKm(body.solarMass);
    body.baseTempK = 6.17e-8 / body.solarMass;
  } else if (body.kind === 'star') {
    body.mainSeqLifeYears = Math.max(3e6, 1e10 * Math.pow(Math.max(0.15, body.solarMass), -2.5));
    if (!body.isRedGiant) {
      body.luminosity = Math.pow(body.solarMass, 3.5);
      body.baseTempK = Math.min(45000, Math.max(2800, 5778 * Math.pow(body.solarMass, 0.5)));
      updateStarAppearanceByTemp(body, body.baseTempK);
    }
  }

  const newVisualR = calcVisualRadiusFromReal(body.kind, body.solarMass, body.radiusKm);
  body.radius = newVisualR;
  body.group.scale.setScalar(newVisualR / body.baseRadius);
}

function updateStarAppearanceByTemp(star, tempK) {
  if (!star.group.userData.starMat) return;
  let hex = '#fde047';
  if (tempK >= 20000) hex = '#60a5fa';
  else if (tempK >= 8500) hex = '#e0f2fe';
  else if (tempK >= 5200) hex = '#fde047';
  else if (tempK >= 3900) hex = '#fb923c';
  else hex = '#ef4444';

  if (star.group.userData.starMat.uniforms) {
    star.group.userData.starMat.uniforms.uColor.value.copy(new THREE.Color(hex));
    star.group.userData.starMat.uniforms.uIsRedGiant.value = star.isRedGiant ? 1.0 : 0.0;
  }
  if (star.group.userData.coronaMat && star.group.userData.coronaMat.uniforms) {
    star.group.userData.coronaMat.uniforms.uColor.value.copy(new THREE.Color(star.isRedGiant ? '#ea580c' : hex));
  }
}

function enterRedGiantPhase(star) {
  if (!star || star.kind !== 'star' || star.isRedGiant) return;
  star.isRedGiant = true;
  star.giantExpansion = 28;
  star.baseTempK = 3150;
  star.luminosity = Math.max(star.luminosity * 35, 45);
  star.typeLabel = star.solarMass >= 8 ? 'Sao Siêu Khổng Lồ Đỏ (Sắp nổ)' : 'Sao Khổng Lồ Đỏ (Cuối đời)';
  star.desc = `${star.name} đã cạn kiệt Hydro ở lõi, phình to gấp hàng chục lần và chuyển sang màu đỏ cam rực (3.150 K).`;

  updateBodyPhysicalParams(star, star.solarMass, null, true);
  updateStarAppearanceByTemp(star, star.baseTempK);
  spawnShockwave(star.pos, 0xea580c, star.radius * 2.2);

  if (selectedBody === star) {
    document.getElementById('insp-type').textContent = star.typeLabel;
    document.getElementById('insp-desc').textContent = star.desc;
    syncInspectorInputs(star);
  }
  showToast(`🔴 ${star.name} đã tiến vào giai đoạn SAO KHỔNG LỒ ĐỎ!`);
}

// KẾT THÚC VÒNG ĐỜI SAO CHUẨN VẬT LÝ THIÊN VĂN:
// - M < 8 M☉ (như Mặt Trời 1 M☉) -> Tinh Vân Hành Tinh + SAO LÙN TRẮNG (White Dwarf)
// - 8 <= M < 20 M☉ -> Siêu Tân Tinh + SAO NEUTRON (Pulsar)
// - M >= 20 M☉ -> Siêu Tân Tinh + HỐ ĐEN (Black Hole)
function endStarLifecycle(star) { return HOOKS.runStarEnd(star, endStarLifecycleCore); }
function endStarLifecycleCore(star) {
  HOOKS.emit('before-change', 'sao kết thúc vòng đời', 'auto');
  if (!star) return;
  const pos = star.pos.clone();
  const vel = star.vel.clone();
  const mSolar = star.solarMass;
  const name = star.name;
  const wasPinned = star.isPinned;
  removeBody(star);

  if (mSolar < 8.0) {
    // Sao khối lượng thấp/trung bình (như Mặt Trời): thổi bay lớp vỏ khí tạo Tinh Vân Hành Tinh nhẹ nhàng, lõi sụp đổ thành Sao Lùn Trắng!
    const wdMass = Math.max(0.52, Math.min(1.1, mSolar * 0.58));
    const wdRadKm = Math.round(6200 * Math.pow(0.6 / wdMass, 0.33));

    spawnShockwave(pos, 0x38bdf8, 42);
    spawnShockwave(pos, 0xf43f5e, 60);
    spawnDebrisCloud(pos, vel, 85, [0x38bdf8, 0xc084fc, 0xf43f5e, 0xbae6fd], 5, 16, null);

    if (currentScenario === 'solar') sunLight.intensity = 0.65;

    const wd = addBody({
      name: `Sao Lùn Trắng (${name})`,
      typeLabel: 'Sao Lùn Trắng & Tinh Vân Hành Tinh',
      kind: 'whitedwarf',
      solarMass: wdMass,
      radiusKm: wdRadKm,
      luminosity: 0.02,
      baseTempK: 32000,
      hasPlanetaryNebula: true,
      isPinned: wasPinned,
      color: '#e0f2fe',
      desc: `Lõi Carbon-Oxy siêu đặc còn sót lại sau khi ${name} trút bỏ lớp vỏ khí tạo thành Tinh Vân Hành Tinh. Khối lượng ~${wdMass.toFixed(2)} M☉ nén gọn trong kích thước tương đương Trái Đất!`,
      x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z
    });
    selectBody(wd);
    showToast(`⚪ ${name} đã trút bỏ lớp vỏ khí tạo Tinh Vân Hành Tinh và sụp đổ thành SAO LÙN TRẮNG!`);
    return;
  }

  // Sao khối lượng lớn (>= 8 M☉): Bùng nổ Siêu Tân Tinh thực sự!
  sunLight.intensity = 6.0;
  setTimeout(() => { sunLight.intensity = 2.15; }, 500);

  spawnShockwave(pos, 0xffffff, 50);
  spawnShockwave(pos, 0x38bdf8, 95);
  spawnShockwave(pos, 0xf43f5e, 140);
  spawnDebrisCloud(pos, vel, 200, [0xffffff, 0x38bdf8, 0xfbbf24, 0xf43f5e, 0xc084fc], 25, 16, null);

  for (const b of bodies) {
    if (b.isPinned) continue;
    const diff = new THREE.Vector3().subVectors(b.pos, pos);
    const d = Math.max(10, diff.length());
    if (d < 240) b.vel.addScaledVector(diff.normalize(), 160 / d);
  }

  if (mSolar >= 20) {
    const bh = addBody({
      name: `Hố Đen Tàn Dư (${name})`, typeLabel: 'Hố đen sau Siêu tân tinh', kind: 'blackhole',
      solarMass: Math.max(8, mSolar * 0.4), isPinned: wasPinned,
      desc: `Lõi của ngôi sao siêu lớn ${name} (≥ 20 M☉) sụp đổ thành Hố Đen sau vụ nổ Siêu tân tinh.`,
      x: pos.x, y: pos.y, z: pos.z
    });
    selectBody(bh);
    showToast(`☢️ SIÊU TÂN TINH! Ngôi sao siêu lớn ${name} đã sụp đổ thành HỐ ĐEN!`);
  } else {
    const ns = addBody({
      name: `Pulsar Tàn Dư (${name})`, typeLabel: 'Sao Neutron sau Siêu tân tinh', kind: 'neutron',
      solarMass: 1.45, baseTempK: 850000, isPinned: wasPinned,
      desc: `Lõi Sao Neutron siêu đặc còn sót lại sau vụ nổ Siêu tân tinh của ${name} (8–20 M☉).`,
      x: pos.x, y: pos.y, z: pos.z
    });
    selectBody(ns);
    showToast(`☢️ SIÊU TÂN TINH! ${name} đã nổ tung và để lại SAO NEUTRON (Pulsar)!`);
  }
}


