// ==================== BỘ ĐỒ CHƠI PHÁ HỦY "GOD-MODE": LASER NHIỆT · ĐÓNG BĂNG · OANH TẠC · BULLET-TIME · TUA LẠI 10S ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const css = document.createElement('style');
  css.textContent = `
    #god-panel{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.78);border:1px solid rgba(249,115,22,0.38);display:none;flex-direction:column;gap:7px;font-size:11.5px}
    #god-panel.show{display:flex}
    #god-panel .gp-title{font-weight:700;color:#fdba74;display:flex;justify-content:space-between;align-items:center}
    #god-panel .gp-row{display:grid;grid-template-columns:1fr 1fr;gap:5px}
    #god-panel label{display:flex;flex-direction:column;gap:3px;color:#cbd5e1}
    #god-panel input[type=range]{width:100%}
    body.bullet-time::after{content:'⏱ BULLET-TIME 0.06× (B)';position:fixed;left:50%;top:var(--hud-offset,84px);transform:translateX(-50%);z-index:58;
      padding:3px 12px;border-radius:999px;background:rgba(14,116,144,0.85);border:1px solid #38bdf8;color:#e0f2fe;font-size:11px;font-weight:600;pointer-events:none;box-shadow:0 0 18px rgba(56,189,248,0.45)}
    #rewind-pop{position:fixed;left:50%;top:var(--hud-offset,84px);transform:translateX(-50%);z-index:62;display:none;align-items:center;gap:8px;
      padding:8px 14px;border-radius:12px;background:rgba(6,11,24,0.95);border:1px solid rgba(56,189,248,0.5);color:#e2e8f0;font-size:12px;box-shadow:0 10px 30px rgba(0,0,0,0.65)}
    #rewind-pop.show{display:flex}
    #rewind-pop input[type=range]{width:170px}
  `;
  document.head.appendChild(css);

  // ---------- 1. Thêm 2 nút chế độ phá hủy vào bảng Trái ----------
  const modeGrid = document.querySelector('#left-panel .mode-grid');
  if (modeGrid) {
    const bLaser = document.createElement('button');
    bLaser.className = 'btn'; bLaser.id = 'mode-laser'; bLaser.textContent = '🔥 Tia Laser';
    bLaser.title = 'Giữ chuột đốt nóng chảy hành tinh, kích nổ lõi hoặc đóng băng tức thì';
    bLaser.addEventListener('click', () => setInteractionMode('laser'));

    const bBrush = document.createElement('button');
    bBrush.className = 'btn'; bBrush.id = 'mode-brush'; bBrush.textContent = '☄️ Oanh Tạc';
    bBrush.title = 'Quét chuột rải vành đai tiểu hành tinh hoặc gọi mưa thiên thạch oanh tạc mục tiêu';
    bBrush.addEventListener('click', () => setInteractionMode('brush'));

    modeGrid.appendChild(bLaser);
    modeGrid.appendChild(bBrush);
  }

  // Bảng cấu hình nhanh công cụ God-Mode (chỉ hiện khi bật Laser hoặc Oanh Tạc)
  const godPanel = document.createElement('div');
  godPanel.id = 'god-panel';
  godPanel.innerHTML = `
    <div id="gp-laser-box" style="display:none;flex-direction:column;gap:6px">
      <div class="gp-title"><span>🔥 Vũ Khí Chùm Tia</span><span id="gp-pwr-v">6×</span></div>
      <div class="gp-row">
        <button class="btn active" id="gp-beam-heat">🔥 Laser Nhiệt</button>
        <button class="btn" id="gp-beam-cryo">❄️ Tia Đóng Băng</button>
      </div>
      <label>Công suất chùm tia:<input type="range" id="gp-pwr" min="1" max="20" step="1" value="6"></label>
      <div style="color:#94a3b8;font-size:10.5px">Giữ chuột lên hành tinh → nung nóng chảy vỏ &amp; nổ tung thành 30 mảnh lúc &gt;3.200 K. Chiếu vào sao → kích nổ Siêu Tân Tinh!</div>
    </div>
    <div id="gp-brush-box" style="display:none;flex-direction:column;gap:6px">
      <div class="gp-title"><span>☄️ Cọ Thiên Thạch</span><span id="gp-spd-v">35 km/s</span></div>
      <div class="gp-row">
        <button class="btn active" id="gp-br-bomb">🎯 Oanh Tạc Mục Tiêu</button>
        <button class="btn" id="gp-br-ring">🌀 Rải Vành Đai</button>
      </div>
      <div class="gp-row">
        <button class="btn active" id="gp-mat-rock">🪨 Đá Nặng</button>
        <button class="btn" id="gp-mat-comet">☄️ Sao Chổi Băng</button>
      </div>
      <label>Tốc độ bắn (chế độ Oanh Tạc):<input type="range" id="gp-spd" min="12" max="95" step="1" value="35"></label>
      <button class="btn btn-warn" id="gp-salvo">☄️ Gọi Mưa Thiên Thạch (12 viên)</button>
    </div>
  `;
  const hint = $('mode-hint');
  if (hint) hint.insertAdjacentElement('afterend', godPanel);

  // ---------- 2. Bullet-Time (phím B) & Tua Ngược 10s trên thanh Thời Gian ----------
  const timeGrp = document.querySelector('#top-hud .time-controls');
  let bulletOn = false;
  window.SIM_SLOWMO = 1.0;

  const btnBullet = document.createElement('button');
  btnBullet.className = 'btn'; btnBullet.id = 'btn-bullet';
  btnBullet.textContent = '⏱️ 0.06×'; btnBullet.title = 'Bullet-Time quay chậm tức thì (phím B)';
  const btnRewind = document.createElement('button');
  btnRewind.className = 'btn'; btnRewind.id = 'btn-rewind';
  btnRewind.textContent = '⏪ Tua lại'; btnRewind.title = 'Tua ngược 10 giây gần nhất để xem lại vụ nổ';
  if (timeGrp) {
    timeGrp.appendChild(btnBullet);
    timeGrp.appendChild(btnRewind);
  }

  function setBulletTime(on) {
    bulletOn = !!on;
    window.SIM_SLOWMO = bulletOn ? 0.06 : 1.0;
    document.body.classList.toggle('bullet-time', bulletOn);
    btnBullet.classList.toggle('active', bulletOn);
    showToast(bulletOn ? '⏱️ BULLET-TIME (0.06×) — Quay chậm khoảnh khắc hủy diệt!' : '▶ Trở lại tốc độ bình thường');
  }
  btnBullet.addEventListener('click', () => { btnBullet.blur(); setBulletTime(!bulletOn); });

  // Bộ đệm vòng Tua Lại 10 giây (20 khung × 0.5s)
  const RW_MAX = 20, RW_STEP = 0.5;
  const rwBuf = [];
  let rwAcc = 0, rwBusy = false;

  const rwPop = document.createElement('div');
  rwPop.id = 'rewind-pop';
  rwPop.innerHTML = `<b>⏪ Tua lại 10s</b><input type="range" id="rw-slider" min="0" max="0" value="0"><span id="rw-label" style="min-width:46px">-0.0s</span><button class="btn" id="rw-back3">-3s</button><button class="btn" id="rw-close">✕</button>`;
  document.body.appendChild(rwPop);

  function recordRewindFrame(dtReal) {
    if (isPaused || rwBusy || !bodies.length || bodies.length > 120) return;
    if ((window.GWSIM && GWSIM.state) || (typeof merger !== 'undefined' && merger) || (window.MW && MW.state)) return;
    if (window.LINEUP && LINEUP.active) return;
    rwAcc += dtReal;
    if (rwAcc < RW_STEP) return;
    rwAcc = 0;
    try {
      rwBuf.push({ t: performance.now(), json: JSON.stringify(serializeUniverse(true)) });
      if (rwBuf.length > RW_MAX) rwBuf.shift();
    } catch (e) {}
  }

  function restoreRewindIdx(idx) {
    if (!rwBuf.length) return;
    const clamped = Math.max(0, Math.min(rwBuf.length - 1, idx));
    rwBusy = true;
    try {
      restoreUniverse(JSON.parse(rwBuf[clamped].json));
      const secAgo = ((rwBuf.length - 1 - clamped) * RW_STEP).toFixed(1);
      $('rw-label').textContent = `-${secAgo}s`;
    } finally { rwBusy = false; }
  }

  btnRewind.addEventListener('click', () => {
    if (rwBuf.length < 2) { showToast('Chưa đủ dữ liệu để tua lại (chạy mô phỏng vài giây trước)'); return; }
    const show = !rwPop.classList.contains('show');
    rwPop.classList.toggle('show', show);
    if (show) {
      const sl = $('rw-slider');
      sl.max = rwBuf.length - 1;
      sl.value = Math.max(0, rwBuf.length - 7); // mặc định nhảy lùi ~3 giây
      restoreRewindIdx(+sl.value);
    }
  });
  $('rw-slider').addEventListener('input', (e) => restoreRewindIdx(+e.target.value));
  $('rw-back3').addEventListener('click', () => {
    const sl = $('rw-slider');
    const next = Math.max(0, (+sl.value) - 6);
    sl.value = next;
    restoreRewindIdx(next);
  });
  $('rw-close').addEventListener('click', () => rwPop.classList.remove('show'));

  // ---------- 3. Trạng thái & Đồ họa Tia Laser Nhiệt / Đóng Băng ----------
  let beamType = 'heat', beamPower = 6, firingBeam = false, beamClientX = 0, beamClientY = 0;
  let brushMode = 'bomb', brushMat = 'rock', brushSpeed = 35, brushing = false, brushCool = 0;
  let starWarned = new WeakSet();

  const beamGroup = new THREE.Group();
  beamGroup.visible = false;
  const beamCoreGeo = new THREE.CylinderGeometry(0.18, 0.42, 1, 16, 1, true);
  beamCoreGeo.translate(0, 0.5, 0); beamCoreGeo.rotateX(Math.PI / 2);
  const beamCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamGlowGeo = new THREE.CylinderGeometry(0.65, 1.35, 1, 16, 1, true);
  beamGlowGeo.translate(0, 0.5, 0); beamGlowGeo.rotateX(Math.PI / 2);
  const beamGlowMat = new THREE.MeshBasicMaterial({ color: 0xff4510, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamCore = new THREE.Mesh(beamCoreGeo, beamCoreMat);
  const beamGlow = new THREE.Mesh(beamGlowGeo, beamGlowMat);
  const beamSpot = new THREE.Sprite(new THREE.SpriteMaterial({ map: starburstTex, color: 0xff7b29, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  beamGroup.add(beamCore, beamGlow, beamSpot);
  scene.add(beamGroup);

  const _bOrigin = new THREE.Vector3(), _bHit = new THREE.Vector3(), _bRight = new THREE.Vector3(), _bUp = new THREE.Vector3(), _bFwd = new THREE.Vector3();

  function updateBeamVisual(hitPt, radiusScale) {
    camera.updateMatrixWorld();
    _bFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _bRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _bUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _bOrigin.copy(camera.position).addScaledVector(_bFwd, 1.2).addScaledVector(_bRight, 0.9).addScaledVector(_bUp, -0.55);

    const dist = _bOrigin.distanceTo(hitPt);
    beamGroup.visible = true;
    beamCore.position.copy(_bOrigin); beamCore.lookAt(hitPt);
    beamGlow.position.copy(_bOrigin); beamGlow.lookAt(hitPt);
    const w = Math.max(0.18, Math.min(2.2, radiusScale * 0.25)) * (0.85 + 0.3 * Math.sin(performance.now() * 0.04));
    beamCore.scale.set(w * 0.45, w * 0.45, dist);
    beamGlow.scale.set(w * 1.4, w * 1.4, dist);

    const isCryo = beamType === 'cryo';
    beamCoreMat.color.setHex(isCryo ? 0xe0f8ff : 0xfff3d6);
    beamGlowMat.color.setHex(isCryo ? 0x38bdf8 : 0xff3b14);
    beamSpot.material.color.setHex(isCryo ? 0x7dd3fc : 0xff8833);
    beamSpot.position.copy(hitPt);
    beamSpot.scale.setScalar(Math.max(1.8, radiusScale * 2.8) * (0.9 + 0.2 * Math.random()));
  }

  function stepLaser(dtReal) {
    if (!firingBeam || interactionMode !== 'laser') {
      beamGroup.visible = false;
      if (window.AUDIO_FX && AUDIO_FX.setBeamSound) AUDIO_FX.setBeamSound(false, false);
      return;
    }
    updateMouseNDC(beamClientX, beamClientY);
    const hits = raycaster.intersectObjects(bodies.map(b => b.hitMesh).filter(Boolean), false);
    if (!hits.length || !hits[0].object.userData.bodyRef) {
      // Chiếu ra khoảng không theo hướng chuột
      const farPt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 260);
      updateBeamVisual(farPt, 0.7);
      if (window.AUDIO_FX && AUDIO_FX.setBeamSound) AUDIO_FX.setBeamSound(true, beamType === 'cryo');
      return;
    }

    const body = hits[0].object.userData.bodyRef;
    const hitPt = hits[0].point.clone();
    // Ép điểm chạm nằm ngay trên bề mặt hiển thị của thiên thể
    const dirSurf = hitPt.clone().sub(body.pos);
    if (dirSurf.lengthSq() > 1e-6) hitPt.copy(body.pos).addScaledVector(dirSurf.normalize(), body.radius * 1.01);
    updateBeamVisual(hitPt, Math.max(0.8, body.radius * 0.6));
    if (window.AUDIO_FX && AUDIO_FX.setBeamSound) AUDIO_FX.setBeamSound(true, beamType === 'cryo');

    const isCryo = beamType === 'cryo';
    const power = beamPower;
    // Phun tia lửa plasma / tinh thể băng tại điểm chiếu
    if (Math.random() < 0.85) {
      const nrm = hitPt.clone().sub(body.pos).normalize();
      for (let k = 0; k < 3; k++) {
        const sp = Math.max(1.5, body.radius * 1.6) * (0.6 + Math.random() * 1.4);
        const vx = (nrm.x + (Math.random() - 0.5) * 0.9) * sp;
        const vy = (nrm.y + (Math.random() - 0.5) * 0.9) * sp;
        const vz = (nrm.z + (Math.random() - 0.5) * 0.9) * sp;
        if (isCryo) fxEmit(hitPt.x, hitPt.y, hitPt.z, vx, vy, vz, 0.45 + Math.random() * 0.5, body.radius * 0.22, 0.85, 0.4, 0.8, 0.5, 0.88, 1.0);
        else fxEmit(hitPt.x, hitPt.y, hitPt.z, vx, vy, vz, 0.5 + Math.random() * 0.6, body.radius * 0.25, 1.15, 0.6, 0.6, 1.0, 0.62, 0.22);
      }
    }

    impactLight.position.copy(hitPt);
    impactLight.color.setHex(isCryo ? 0x38bdf8 : 0xff6b2b);
    impactLight.intensity = Math.max(impactLight.intensity, 4 + power * 0.7);
    camShake = Math.max(camShake, 0.04 + power * 0.006);

    if (body.kind === 'planet' || body.kind === 'moon') {
      if (isCryo) {
        body.impactHeatK = Math.max(0, (body.impactHeatK || 0) - dtReal * power * 280);
        body.cryoCoolK = Math.min(900, (body.cryoCoolK || 0) + dtReal * power * 58);
        if (body.civ && window.LIVING_CIV) LIVING_CIV.damage(body, dtReal * power * 5.5, '❄️ Đóng băng bởi Tia Cryo');
      } else {
        body.cryoCoolK = Math.max(0, (body.cryoCoolK || 0) - dtReal * power * 180);
        body.impactHeatK = Math.min(3600, (body.impactHeatK || 0) + dtReal * power * 115);
        // Làm bay hơi khí quyển và nước
        if (body.greenhouseK > 0) body.greenhouseK = Math.max(0, body.greenhouseK - dtReal * power * 2.5);
        if (body.cfg && body.cfg.lab && body.cfg.lab.water > 0) body.cfg.lab.water = Math.max(0, body.cfg.lab.water - dtReal * power * 0.15);
        if (body.civ && window.LIVING_CIV) LIVING_CIV.damage(body, dtReal * power * 9.5, '🔥 Tia Laser Nhiệt thiêu đốt');

        // Đạt ngưỡng nóng chảy lõi (>3.200 K): kích nổ Voronoi thật sự thành 30 mảnh vỡ!
        if (computeBodyTemperatureK(body) >= 3200) {
          HOOKS.emit('before-change', 'laser nổ vỡ ' + body.name, 'user');
          const bName = body.name;
          const ax = hitPt.clone().sub(body.pos).normalize();
          if (window.SHATTER && SHATTER.explodeBody) SHATTER.explodeBody(body, ax);
          removeBody(body);
          showToast(`💥 Tia Laser Nhiệt đã nung chảy lõi và làm nổ tung ${bName} thành 30 mảnh!`);
          firingBeam = false;
        }
      }
    } else if (body.kind === 'star' && !isCryo) {
      // Chiếu laser vào sao làm mất ổn định lõi -> Khổng Lồ Đỏ -> Siêu Tân Tinh!
      body.ageYears += body.mainSeqLifeYears * dtReal * power * 0.025;
      if (!body.isRedGiant && body.ageYears / body.mainSeqLifeYears >= 0.88) {
        enterRedGiantPhase(body);
      } else if (body.ageYears >= body.mainSeqLifeYears) {
        if (body.solarMass < 8) body.solarMass = 12; // ép nổ siêu tân tinh cho đã mắt khi người chơi chủ động bắn phá sao!
        endStarLifecycle(body);
        firingBeam = false;
      } else if (!starWarned.has(body)) {
        starWarned.add(body);
        showToast(`⚠️ Đang gây bất ổn định lõi ${body.name} — giữ tiếp để kích nổ Siêu Tân Tinh!`);
      }
    } else if ((body.kind === 'blackhole' || body.kind === 'quasar') && !isCryo) {
      if (body.group.userData.diskMat) body.group.userData.diskMat.uniforms.uFlareBoost.value = Math.min(2.6, body.group.userData.diskMat.uniforms.uFlareBoost.value + dtReal * 0.6);
    }
  }

  // ---------- 4. Cọ Rải Tiểu Hành Tinh & Oanh Tạc Mục Tiêu ----------
  const MAX_BRUSH_BODIES = 110;
  function spawnMeteorAt(pt, targetBody) {
    if (bodies.length >= MAX_BRUSH_BODIES) {
      showToast(`⚠ Đã đạt giới hạn ${MAX_BRUSH_BODIES} thiên thể để giữ FPS mượt`);
      return null;
    }
    const isComet = brushMat === 'comet';
    const massE = isComet ? (0.0008 + Math.random() * 0.004) : (0.003 + Math.random() * 0.035);
    let vx = 0, vy = 0, vz = 0;
    const spawnPos = pt.clone();
    spawnPos.x += (Math.random() - 0.5) * 2.2;
    spawnPos.y += (Math.random() - 0.5) * 1.4;
    spawnPos.z += (Math.random() - 0.5) * 2.2;

    if (brushMode === 'bomb' && targetBody && bodies.includes(targetBody)) {
      const dir = targetBody.pos.clone().sub(spawnPos);
      if (dir.lengthSq() < 1) dir.set(1, 0, 0);
      dir.normalize();
      const sp = brushSpeed * (AU_UNITS / KM_PER_AU);
      vx = targetBody.vel.x + dir.x * sp;
      vy = targetBody.vel.y + dir.y * sp;
      vz = targetBody.vel.z + dir.z * sp;
    } else {
      let main = null;
      for (const b of bodies) if (b.kind !== 'galaxy' && (!main || b.solarMass > main.solarMass)) main = b;
      if (main) {
        const v = computeCircularOrbitVelocity(spawnPos, main);
        vx = v.x * (0.94 + Math.random() * 0.12);
        vy = (Math.random() - 0.5) * v.length() * 0.05;
        vz = v.z * (0.94 + Math.random() * 0.12);
      }
    }

    const b = addBody({
      name: isComet ? `Sao Chổi #${Math.floor(Math.random() * 900 + 100)}` : `Tiểu Hành Tinh #${Math.floor(Math.random() * 900 + 100)}`,
      typeLabel: isComet ? 'Sao chổi băng' : 'Tiểu hành tinh đá',
      kind: 'moon',
      solarMass: massE / EARTH_PER_SUN,
      color: isComet ? '#bae6fd' : '#a8a29e',
      secColor: isComet ? '#38bdf8' : '#57534e',
      albedo: isComet ? 0.65 : 0.12,
      desc: isComet ? 'Sao chổi giàu băng nước phóng từ Cọ Oanh Tạc.' : 'Thiên thạch đá phóng từ Cọ Oanh Tạc.',
      x: spawnPos.x, y: spawnPos.y, z: spawnPos.z, vx, vy, vz
    });
    return b;
  }

  function launchMeteorSalvo() {
    const target = (selectedBody && bodies.includes(selectedBody)) ? selectedBody : bodies.find(b => b.kind === 'planet');
    if (!target) { showToast('Hãy chọn 1 hành tinh làm mục tiêu trước!'); return; }
    HOOKS.emit('before-change', 'mưa thiên thạch lên ' + target.name, 'user');
    const prevMode = brushMode; brushMode = 'bomb';
    const R = Math.max(12, target.radius * 5.5);
    let spawned = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = R * (0.9 + Math.random() * 0.7);
      const pt = new THREE.Vector3(target.pos.x + Math.cos(a) * dist, target.pos.y + (Math.random() - 0.5) * R * 0.45, target.pos.z + Math.sin(a) * dist);
      if (spawnMeteorAt(pt, target)) spawned++;
    }
    brushMode = prevMode;
    showToast(`☄️ Đã phóng loạt ${spawned} thiên thạch oanh tạc ${target.name}!`);
  }

  // ---------- 5. Sự kiện Chuột & UI ----------
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if ((window.SURFACE_VIEW && SURFACE_VIEW.active) || (window.SPACESHIP && SPACESHIP.active)) return;
    if (interactionMode === 'laser') {
      firingBeam = true; beamClientX = e.clientX; beamClientY = e.clientY;
      controls.enabled = false;
    } else if (interactionMode === 'brush') {
      brushing = true; brushCool = 0; beamClientX = e.clientX; beamClientY = e.clientY;
      controls.enabled = false;
      updateMouseNDC(e.clientX, e.clientY);
      const pt = getSmartWorldPoint();
      if (pt) spawnMeteorAt(pt, selectedBody || bodies.find(b => b.kind === 'planet'));
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (firingBeam || brushing) { beamClientX = e.clientX; beamClientY = e.clientY; }
  });
  window.addEventListener('pointerup', () => {
    if (firingBeam || brushing) {
      firingBeam = false; brushing = false;
      beamGroup.visible = false;
      if (window.AUDIO_FX && AUDIO_FX.setBeamSound) AUDIO_FX.setBeamSound(false, false);
      if (!(window.SURFACE_VIEW && SURFACE_VIEW.active) && !(window.SPACESHIP && SPACESHIP.active)) controls.enabled = true;
    }
  });

  // Wire God-Mode panel UI
  $('gp-beam-heat').addEventListener('click', () => { beamType = 'heat'; $('gp-beam-heat').classList.add('active'); $('gp-beam-cryo').classList.remove('active'); });
  $('gp-beam-cryo').addEventListener('click', () => { beamType = 'cryo'; $('gp-beam-cryo').classList.add('active'); $('gp-beam-heat').classList.remove('active'); });
  $('gp-pwr').addEventListener('input', (e) => { beamPower = +e.target.value; $('gp-pwr-v').textContent = beamPower + '×'; });
  $('gp-br-bomb').addEventListener('click', () => { brushMode = 'bomb'; $('gp-br-bomb').classList.add('active'); $('gp-br-ring').classList.remove('active'); });
  $('gp-br-ring').addEventListener('click', () => { brushMode = 'ring'; $('gp-br-ring').classList.add('active'); $('gp-br-bomb').classList.remove('active'); });
  $('gp-mat-rock').addEventListener('click', () => { brushMat = 'rock'; $('gp-mat-rock').classList.add('active'); $('gp-mat-comet').classList.remove('active'); });
  $('gp-mat-comet').addEventListener('click', () => { brushMat = 'comet'; $('gp-mat-comet').classList.add('active'); $('gp-mat-rock').classList.remove('active'); });
  $('gp-spd').addEventListener('input', (e) => { brushSpeed = +e.target.value; $('gp-spd-v').textContent = brushSpeed + ' km/s'; });
  $('gp-salvo').addEventListener('click', launchMeteorSalvo);

  HOOKS.on('mode-change', (mode) => {
    const isL = mode === 'laser', isB = mode === 'brush';
    godPanel.classList.toggle('show', isL || isB);
    $('gp-laser-box').style.display = isL ? 'flex' : 'none';
    $('gp-brush-box').style.display = isB ? 'flex' : 'none';
    if (!isL) { firingBeam = false; beamGroup.visible = false; }
    if (!isB) brushing = false;
  });

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (/INPUT|SELECT|TEXTAREA/.test(t.tagName) || t.isContentEditable)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'b' || e.key === 'B')) setBulletTime(!bulletOn);
  });

  // Thêm phím B vào bảng phím tắt
  const kbTbl = document.querySelector('#kb-help table');
  if (kbTbl) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><kbd>B</kbd></td><td>Bật / tắt Bullet-Time (quay chậm 0.06×)</td>';
    kbTbl.appendChild(tr);
  }

  let _lastReal = performance.now();
  HOOKS.step('god-tools', () => {
    const now = performance.now(), dtReal = Math.min(0.05, (now - _lastReal) / 1000);
    _lastReal = now;
    stepLaser(dtReal);
    if (brushing && interactionMode === 'brush') {
      brushCool -= dtReal;
      if (brushCool <= 0) {
        brushCool = 0.14;
        updateMouseNDC(beamClientX, beamClientY);
        const pt = getSmartWorldPoint();
        if (pt) spawnMeteorAt(pt, selectedBody || bodies.find(b => b.kind === 'planet'));
      }
    }
    recordRewindFrame(dtReal);
  }, 39);

  HOOKS.load('god-tools', {
    before() {
      firingBeam = false; brushing = false; beamGroup.visible = false;
      rwBuf.length = 0; rwAcc = 0; rwPop.classList.remove('show');
    }
  }, 39);

  window.GOD_TOOLS = { setBulletTime, launchMeteorSalvo, get bulletTime() { return bulletOn; }, get rewindFrames() { return rwBuf.length; } };
})();
