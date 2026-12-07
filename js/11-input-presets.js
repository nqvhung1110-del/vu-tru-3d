// ==================== TƯƠNG TÁC CHUỘT 3D ====================
const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2();
let draggedBody = null, dragPlane = new THREE.Plane(), isLaunching = false, launchStartPos = new THREE.Vector3(), launchArrow = null;
let launchPredLine = null, launchHitRing = null;
const launchHud = (() => {
  const el = document.createElement('div');
  el.id = 'launch-hud';
  el.style.cssText = 'position:fixed;z-index:55;pointer-events:none;display:none;padding:6px 10px;border-radius:8px;background:rgba(6,11,24,0.92);border:1px solid rgba(56,189,248,0.5);color:#e2e8f0;font-size:11.5px;line-height:1.45;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,0.5)';
  document.body.appendChild(el);
  return el;
})();

function clearLaunchArrow() {
  if (launchArrow) { scene.remove(launchArrow); launchArrow = null; }
  if (launchPredLine) { scene.remove(launchPredLine); launchPredLine.geometry.dispose(); launchPredLine.material.dispose(); launchPredLine = null; }
  if (launchHitRing) { scene.remove(launchHitRing); launchHitRing.geometry.dispose(); launchHitRing.material.dispose(); launchHitRing = null; }
  launchHud.style.display = 'none';
  isLaunching = false;
}

// Dự báo quỹ đạo bằng Velocity Verlet nháp (180 bước) cho cả Bắn Quỹ Đạo và Kéo Thả
function updateTrajectoryPreview(startPos, v0, cfgOrBody, excludeBody, clientX, clientY, icon) {
  const vx0 = v0.x, vy0 = v0.y, vz0 = v0.z;
  const isGal = cfgOrBody.kind === 'galaxy';
  const G = G_PHYSICAL * gravityMult;
  const massPeers = bodies.filter(b => b !== excludeBody && (b.kind === 'galaxy') === isGal && b.solarMass > 0);
  let main = null;
  for (const b of massPeers) if (!main || b.solarMass > main.solarMass) main = b;

  const STEPS = 180;
  const pts = new Float32Array((STEPS + 1) * 3);
  let px = startPos.x, py = startPos.y, pz = startPos.z;
  let vx = vx0, vy = vy0, vz = vz0;
  pts[0] = px; pts[1] = py; pts[2] = pz;

  const probe = excludeBody || victimProbe(cfgOrBody);
  const probeR = excludeBody ? excludeBody.radius : calcVisualRadiusFromReal(cfgOrBody.kind, cfgOrBody.solarMass, probe.radiusKm);
  let hitBody = null, rocheBody = null, used = 1;
  const acc = (x, y, z, out) => {
    let ax = 0, ay = 0, az = 0;
    for (let i = 0; i < massPeers.length; i++) {
      const b = massPeers[i];
      const dx = b.pos.x - x, dy = b.pos.y - y, dz = b.pos.z - z;
      const r2 = dx * dx + dy * dy + dz * dz + SOFT2;
      const inv = G * b.solarMass / (r2 * Math.sqrt(r2)) * (b.isRepulsor ? -1 : 1);
      ax += dx * inv; ay += dy * inv; az += dz * inv;
    }
    out[0] = ax; out[1] = ay; out[2] = az;
  };
  const a0 = [0, 0, 0], a1 = [0, 0, 0];
  acc(px, py, pz, a0);
  const baseH = main ? Math.max(86400 * 0.15, Math.min(86400 * 12, 0.035 * Math.sqrt(Math.pow(Math.max(4, startPos.distanceTo(main.pos)), 3) / Math.max(1e-12, G * main.solarMass)))) : 86400;

  for (let s = 1; s <= STEPS; s++) {
    // Bước thích ứng cục bộ theo khoảng cách vật nặng gần nhất
    let minD2 = Infinity, nearM = 1e-12;
    for (let i = 0; i < massPeers.length; i++) {
      const b = massPeers[i], dx = b.pos.x - px, dy = b.pos.y - py, dz = b.pos.z - pz;
      const d2 = dx * dx + dy * dy + dz * dz + SOFT2;
      if (d2 < minD2) { minD2 = d2; nearM = Math.max(1e-12, b.solarMass); }
    }
    const h = Math.min(baseH * 1.4, Math.max(baseH * 0.08, 0.045 * Math.sqrt(minD2 * Math.sqrt(minD2) / (G * nearM))));
    const hh = 0.5 * h;
    vx += a0[0] * hh; vy += a0[1] * hh; vz += a0[2] * hh;
    px += vx * h; py += vy * h; pz += vz * h;
    acc(px, py, pz, a1);
    vx += a1[0] * hh; vy += a1[1] * hh; vz += a1[2] * hh;
    a0[0] = a1[0]; a0[1] = a1[1]; a0[2] = a1[2];

    pts[s * 3] = px; pts[s * 3 + 1] = py; pts[s * 3 + 2] = pz;
    used = s + 1;

    for (let i = 0; i < massPeers.length; i++) {
      const b = massPeers[i], d = Math.hypot(b.pos.x - px, b.pos.y - py, b.pos.z - pz);
      if (d < (b.radius + probeR) * 0.95) { hitBody = b; break; }
      if (!rocheBody && isTidalPrimary(probe, b)) {
        const rd = rocheUnits(probe, b);
        if (rd > 0 && d < rd) rocheBody = b;
      }
    }
    if (hitBody) break;
  }

  const lineCol = hitBody ? 0xf97316 : rocheBody ? 0xfacc15 : 0x38bdf8;
  if (!launchPredLine) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.LineDashedMaterial({ color: lineCol, dashSize: 3.2, gapSize: 1.8, transparent: true, opacity: 0.88, depthWrite: false });
    launchPredLine = new THREE.Line(geo, mat);
    launchPredLine.frustumCulled = false;
    scene.add(launchPredLine);
  } else {
    launchPredLine.geometry.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    launchPredLine.material.color.setHex(lineCol);
  }
  launchPredLine.geometry.setDrawRange(0, used);
  launchPredLine.computeLineDistances();

  if (hitBody) {
    if (!launchHitRing) {
      const rg = new THREE.RingGeometry(1.4, 2.2, 32); rg.rotateX(-Math.PI / 2);
      launchHitRing = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      scene.add(launchHitRing);
    }
    launchHitRing.position.set(pts[(used - 1) * 3], pts[(used - 1) * 3 + 1], pts[(used - 1) * 3 + 2]);
    launchHitRing.visible = true;
  } else if (launchHitRing) {
    launchHitRing.visible = false;
  }

  const vKms = Math.hypot(vx0, vy0, vz0) * (KM_PER_AU / AU_UNITS);
  let status = 'Quỹ đạo tự do';
  if (hitBody) status = `<span style="color:#fb923c">💥 Sắp va chạm: ${hitBody.name}</span>`;
  else if (rocheBody) status = `<span style="color:#facc15">🌀 Đi vào vùng Roche: ${rocheBody.name}</span>`;
  else if (main) {
    const r0 = Math.max(0.1, startPos.distanceTo(main.pos));
    const vRel2 = Math.pow(vx0 - main.vel.x, 2) + Math.pow(vy0 - main.vel.y, 2) + Math.pow(vz0 - main.vel.z, 2);
    const eps = 0.5 * vRel2 - G * main.solarMass / r0;
    status = eps < 0 ? '<span style="color:#34d399">⭕ Quỹ đạo Elip (khép kín)</span>' : '<span style="color:#c084fc">↗ Quỹ đạo Hyperbol (thoát)</span>';
  }
  launchHud.innerHTML = `<b>${icon || '🏹'} ${cfgOrBody.name}</b> · v = <b>${vKms.toFixed(2)} km/s</b><br>${status}`;
  launchHud.style.left = Math.min(window.innerWidth - 240, clientX + 16) + 'px';
  launchHud.style.top = Math.max(12, clientY - 48) + 'px';
  launchHud.style.display = 'block';
}
function updateLaunchPrediction(startPos, dragVec, clientX, clientY) {
  const baseOrbitalSpeed = (2 * Math.PI * AU_UNITS) / SECONDS_PER_YEAR;
  const v0 = new THREE.Vector3(dragVec.x * baseOrbitalSpeed * 0.035, dragVec.y * baseOrbitalSpeed * 0.035, dragVec.z * baseOrbitalSpeed * 0.035);
  updateTrajectoryPreview(startPos, v0, activeConfig(), null, clientX, clientY, '🏹');
}
function updateDragPrediction(body, clientX, clientY) {
  if (!body || body.isPinned || body.isRepulsor || bodies.length < 2) { clearLaunchArrow(); return; }
  let attractor = null;
  for (const b of bodies) if (b !== body && (b.kind === 'galaxy') === (body.kind === 'galaxy') && (!attractor || b.solarMass > attractor.solarMass)) attractor = b;
  const autoOrb = document.getElementById('chk-spawn-orbit').checked;
  const v0 = (autoOrb && attractor) ? computeCircularOrbitVelocity(body.pos, attractor) : new THREE.Vector3(0, 0, 0);
  updateTrajectoryPreview(body.pos, v0, body, body, clientX, clientY, '✋');
}

function updateMouseNDC(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouseNDC, camera);
}

function getSmartWorldPoint() {
  const horizPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(horizPlane, pt) && pt.distanceTo(controls.target) < 520) return pt;
  const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir);
  raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(camDir.negate(), controls.target), pt);
  return pt;
}

function startDraggingBody(body) {
  HOOKS.emit('before-change', 'kéo ' + (body && body.name), 'user');
  draggedBody = body; body.isBeingDragged = true; body.isPinned = false; body.parentBody = null;
  controls.enabled = false; selectBody(body);
  showToast(`✋ Đang kéo: ${body.name} (giữ Shift để nâng/hạ)`);
}

// Kéo thường: bám mặt phẳng quỹ đạo (ngang, qua vật nặng nhất). Giữ Shift: chỉ đổi độ cao.
function dragPoint(body, vertical) {
  const pt = new THREE.Vector3();
  if (vertical) {
    const n = new THREE.Vector3(); camera.getWorldDirection(n); n.y = 0;
    if (n.lengthSq() < 1e-4) return null;                       // nhìn thẳng từ trên xuống: không xác định được độ cao
    dragPlane.setFromNormalAndCoplanarPoint(n.normalize(), body.pos);
    return raycaster.ray.intersectPlane(dragPlane, pt) ? new THREE.Vector3(body.pos.x, pt.y, body.pos.z) : null;
  }
  let main = null;
  for (const b of bodies) if (b !== body && (b.kind === 'galaxy') === (body.kind === 'galaxy') && (!main || b.solarMass > main.solarMass)) main = b;
  dragPlane.set(new THREE.Vector3(0, 1, 0), -(main ? main.pos.y : 0));
  if (!raycaster.ray.intersectPlane(dragPlane, pt)) return null;
  return pt.distanceTo(camera.position) < 8000 ? pt : null;     // camera gần ngang mặt phẳng: bỏ qua điểm quá xa
}

function victimProbe(cfg) {
  const radiusKm = cfg.radiusKm !== undefined ? cfg.radiusKm : computePhysicalRadiusFromMass(cfg.kind, cfg.solarMass, cfg.isRedGiant, cfg.giantFactor || 1);
  return { kind: cfg.kind, solarMass: cfg.solarMass, radiusKm, cfg };
}

function getPresetConfig(presetKey) {
  const presets = {
    moon: { name: 'Mặt Trăng Mới', typeLabel: 'Vệ tinh tự nhiên (Mặt Trăng)', kind: 'moon', solarMass: 0.0123 / EARTH_PER_SUN, color: '#cbd5e1', secColor: '#64748b', desc: 'Vệ tinh đá tự nhiên.' },
    rocky: { name: 'Hành Tinh Đá Mới', typeLabel: 'Hành tinh đất đá', kind: 'planet', solarMass: 1 / EARTH_PER_SUN, greenhouseK: 15, color: '#38bdf8', secColor: '#0284c7', desc: 'Hành tinh đất đá khối lượng 1 M⊕.' },
    gas: { name: 'Khí Khổng Lồ Mới', typeLabel: 'Khí khổng lồ', kind: 'planet', solarMass: 300 / EARTH_PER_SUN, greenhouseK: 12, texStyle: 'gas', hasRings: true, color: '#f59e0b', secColor: '#b45309', desc: 'Hành tinh khí khổng lồ có vành đai băng.' },
    sun: { name: 'Sao Dãy Chính (1 M☉)', typeLabel: 'Sao dãy chính (G2V)', kind: 'star', solarMass: 1.0, ageYears: 4.6e9, color: '#fde047', desc: 'Ngôi sao giống Mặt Trời (< 8 M☉), kết thúc vòng đời thành Sao Lùn Trắng.' },
    whitedwarf: { name: 'Sao Lùn Trắng (0.6 M☉)', typeLabel: 'Sao Lùn Trắng suy biến', kind: 'whitedwarf', solarMass: 0.6, radiusKm: 6200, luminosity: 0.02, baseTempK: 30000, color: '#e0f2fe', desc: 'Tàn dư lõi sao đặc như Trái Đất. Tăng khối lượng > 1.44 M☉ sẽ nổ Siêu tân tinh loại Ia!' },
    bluegiant: { name: 'Sao Siêu Lớn Xanh (22 M☉)', typeLabel: 'Sao siêu khổng lồ xanh', kind: 'star', solarMass: 22, ageYears: 1e6, color: '#60a5fa', desc: 'Ngôi sao khối lượng lớn (≥ 20 M☉) sẽ nổ Siêu tân tinh và sụp đổ thành Hố Đen!' },
    neutron: { name: 'Sao Neutron Pulsar', typeLabel: 'Sao Neutron siêu đặc', kind: 'neutron', solarMass: 1.5, baseTempK: 700000, color: '#38bdf8', desc: 'Vật thể suy biến siêu đặc tạo giếng không-thời gian cực sâu.' },
    blackhole: { name: 'Hố Đen (10 M☉)', typeLabel: 'Hố đen khối lượng sao', kind: 'blackhole', solarMass: 10, isPinned: true, color: '#f97316', desc: 'Hố đen bẻ cong không-thời gian cực đại.' },
    quasar: { name: 'Quasar Chuẩn Tinh', typeLabel: 'Quái vật hố đen phun tia plasma', kind: 'quasar', solarMass: 500000000, isPinned: true, color: '#38bdf8', desc: 'Hố đen siêu khối lượng phun hai luồng tia plasma.' },
    magnetar: { name: 'Sao Từ Magnetar', typeLabel: 'Quái vật từ trường vũ trụ', kind: 'magnetar', solarMass: 2.1, baseTempK: 1200000, color: '#e879f9', desc: 'Phát xung chấn động từ trường.' },
    hypergiant: { name: 'Siêu Khổng Lồ Đỏ 2-18', typeLabel: 'Sao Siêu Khổng Lồ Đỏ', kind: 'star', solarMass: 28, isRedGiant: true, giantExpansion: 45, baseTempK: 3200, color: '#ea580c', desc: 'Ngôi sao siêu khổng lồ đỏ cực dễ bị Hố đen hút xé lớp vỏ khí!' },
    wormhole: { name: 'Lỗ Giun (Wormhole)', typeLabel: 'Cổng phản hấp dẫn (-G)', kind: 'wormhole', solarMass: 45000, isPinned: true, isRepulsor: true, color: '#a855f7', desc: 'Tạo trường phản hấp dẫn đẩy vồng không-thời gian.' },
    galaxy: { name: 'Thiên Hà Xoắn Ốc Mới', typeLabel: 'Thiên hà xoắn ốc', kind: 'galaxy', solarMass: 1.2e12, radiusKm: 55000 * KM_PER_LY, diskScale: 1.9, baseTempK: 15, isPinned: true, color: '#fef08a', armColor: '#c084fc', desc: 'Thiên hà xoắn ốc chứa hàng trăm tỷ ngôi sao.' }
  };
  return presets[presetKey] || presets.rocky;
}

renderer.domElement.addEventListener('dblclick', (e) => {
  updateMouseNDC(e.clientX, e.clientY);
  const hits = raycaster.intersectObjects(bodies.map(b => b.hitMesh).filter(Boolean), false);
  if (hits.length > 0 && hits[0].object.userData.bodyRef) { selectBody(hits[0].object.userData.bodyRef); flyCameraToBody(hits[0].object.userData.bodyRef); }
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (interactionMode === 'laser' || interactionMode === 'brush') return;
  if ((window.SURFACE_VIEW && SURFACE_VIEW.active) || (window.SPACESHIP && SPACESHIP.active)) return;
  clearLaunchArrow(); cameraFlyGoal = null;
  updateMouseNDC(e.clientX, e.clientY);

  if (interactionMode === 'select') {
    const hits = raycaster.intersectObjects(bodies.map(b => b.hitMesh).filter(Boolean), false);
    if (hits.length > 0 && hits[0].object.userData.bodyRef) selectBody(hits[0].object.userData.bodyRef);
  } else if (interactionMode === 'drag') {
    const hits = raycaster.intersectObjects(bodies.map(b => b.hitMesh).filter(Boolean), false);
    if (hits.length > 0 && hits[0].object.userData.bodyRef) startDraggingBody(hits[0].object.userData.bodyRef);
  } else if (merger) {
    showToast('Đang ở chế độ sáp nhập thiên hà — đổi kịch bản để đặt thiên thể');
    return;
  } else if (interactionMode === 'place') {
    const pt = getSmartWorldPoint();
    const cfg = activeConfig();
    // thiên hà lớn hơn hệ Mặt Trời cỡ trăm triệu lần: đặt vào cảnh có sao/hành tinh thì chuyển sang góc nhìn cỡ thiên hà
    if (cfg.kind === 'galaxy' && bodies.some(b => b.kind !== 'galaxy')) {
      loadScenario('milkyway'); document.getElementById('scenario-select').value = 'milkyway'; setInteractionMode('select');
      showToast('🔭 Đã thu nhỏ ra cỡ thiên hà (Ngân Hà). Cả hệ Mặt Trời chỉ còn là một chấm.');
      return;
    }
    cfg.x = pt.x; cfg.y = pt.y; cfg.z = pt.z;
    if (cfg.__place === 'free' || cfg.__place === 'custom') {
      if (cfg.__place === 'custom') {
        const sp = cfg.__speed * UNIT_PER_KMS, an = cfg.__ang * Math.PI / 180;
        cfg.vx = Math.cos(an) * sp; cfg.vz = Math.sin(an) * sp;
      }
      showToast(`📍 Đã đặt ${cfg.name} (${cfg.__place === 'custom' ? cfg.__speed + ' km/s' : 'đứng yên'})`);
      selectBody(addBody(cfg));
      return;
    }
    const forceOrbit = cfg.__place === 'circ';

    const peers = bodies.filter(b => (b.kind === 'galaxy') === (cfg.kind === 'galaxy'));
    if (peers.length > 0 && !cfg.isRepulsor && !cfg.isPinned) {
      let attractor = null;
      if (cfg.kind === 'moon') {
        let minDist = Infinity;
        for (const b of bodies) if ((b.kind === 'planet' || b.kind === 'star') && pt.distanceTo(b.pos) < minDist) { minDist = pt.distanceTo(b.pos); attractor = b; }
      }
      if (!attractor) {
        attractor = peers[0];
        for (const b of peers) if (b.solarMass > attractor.solarMass) attractor = b;
      }

      const probe = victimProbe(cfg);
      const rd = isTidalPrimary(probe, attractor) ? rocheUnits(probe, attractor) : 0;
      const note = rd > 0 ? (pt.distanceTo(attractor.pos) < rd ? ` — nằm TRONG bán kính Roche (${rd.toFixed(1)} đv), sẽ bị xé` : ` — bán kính Roche = ${rd.toFixed(1)} đv`) : '';
      if (forceOrbit || document.getElementById('chk-spawn-orbit').checked) {
        const vOrb = computeCircularOrbitVelocity(pt, attractor);
        cfg.vx = vOrb.x; cfg.vy = vOrb.y; cfg.vz = vOrb.z;
        showToast(`📍 Đã đặt ${cfg.name} vào quỹ đạo quanh ${attractor.name}${note}`);
      } else {
        showToast(`📍 Đã đặt ${cfg.name} (rơi tự do)${note}`);
      }
    } else {
      showToast(`📍 Đã đặt: ${cfg.name}`);
    }
    const placed = addBody(cfg); selectBody(placed);
    if (placed.kind === 'galaxy' && camera.position.distanceTo(placed.pos) < placed.group.userData.galaxyR * 2.2) flyCameraToBody(placed);
  } else if (interactionMode === 'launch') {
    const pt = getSmartWorldPoint();
    isLaunching = true; controls.enabled = false; launchStartPos.copy(pt);
    launchArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), launchStartPos, 1, 0x38bdf8, 4, 2.5);
    scene.add(launchArrow);
  }
});

window.addEventListener('pointermove', (e) => {
  if (draggedBody) {
    updateMouseNDC(e.clientX, e.clientY);
    const pt = dragPoint(draggedBody, e.shiftKey || !!window.MOBILE_ELEV_MODE);
    if (pt) {
      draggedBody.pos.copy(pt); draggedBody.group.position.copy(pt);
      draggedBody.vel.set(0, 0, 0); draggedBody.trailPoints = [];
      updateDragPrediction(draggedBody, e.clientX, e.clientY);
    }
    return;
  }
  if (isLaunching && launchArrow) {
    updateMouseNDC(e.clientX, e.clientY);
    const pullVec = new THREE.Vector3().subVectors(getSmartWorldPoint(), launchStartPos);
    if (pullVec.length() > 0.5) {
      launchArrow.setDirection(pullVec.clone().normalize());
      launchArrow.setLength(Math.min(pullVec.length(), 120), 5, 3);
      updateLaunchPrediction(launchStartPos, pullVec, e.clientX, e.clientY);
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (draggedBody) {
    draggedBody.isBeingDragged = false;
    if (!draggedBody.isPinned && !draggedBody.isRepulsor && bodies.length > 1) {
      let attractor = null;
      for (const b of bodies) if (b !== draggedBody && (b.kind === 'galaxy') === (draggedBody.kind === 'galaxy') && (!attractor || b.solarMass > attractor.solarMass)) attractor = b;
      if (attractor) {
        const rd = isTidalPrimary(draggedBody, attractor) ? rocheUnits(draggedBody, attractor) : 0;
        if (document.getElementById('chk-spawn-orbit').checked) {
          draggedBody.vel.copy(computeCircularOrbitVelocity(draggedBody.pos, attractor));
          showToast(rd > 0 && draggedBody.pos.distanceTo(attractor.pos) < rd ? `🌀 ${draggedBody.name} được thả TRONG bán kính Roche (${rd.toFixed(1)} đv) của ${attractor.name}` : `Đã thả ${draggedBody.name} vào quỹ đạo`);
        }
      }
    }
    clearLaunchArrow();
    draggedBody = null; controls.enabled = true;
  }

  if (isLaunching) {
    updateMouseNDC(e.clientX, e.clientY);
    const endPt = getSmartWorldPoint();
    clearLaunchArrow(); controls.enabled = true;
    const cfg = activeConfig();
    cfg.isPinned = false; cfg.x = launchStartPos.x; cfg.y = launchStartPos.y; cfg.z = launchStartPos.z;
    const dragVec = new THREE.Vector3().subVectors(endPt, launchStartPos);
    const baseOrbitalSpeed = (2 * Math.PI * AU_UNITS) / SECONDS_PER_YEAR;
    cfg.vx = dragVec.x * baseOrbitalSpeed * 0.035; cfg.vy = dragVec.y * baseOrbitalSpeed * 0.035; cfg.vz = dragVec.z * baseOrbitalSpeed * 0.035;
    const created = addBody(cfg); selectBody(created); showToast(`🏹 Đã phóng: ${created.name}`);
  }
});

