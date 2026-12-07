// ==================== CẦM LÁI PHI THUYỀN 3D (KSP-LITE + PHÁO THIÊN THẠCH) ====================
// Điều khiển: W/S (ngóc/chúi), A/D (rẽ trái/phải), Q/E (nghiêng cánh), Shift (đốt động cơ), Ctrl (phanh), F (bắn đạn phá hành tinh), Esc (rời tàu).
(function () {
  const $ = (id) => document.getElementById(id);
  const css = document.createElement('style');
  css.textContent = `
    #ship-hud{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:68;display:none;flex-direction:column;gap:6px;
      width:min(760px,94vw);padding:10px 14px;border-radius:14px;background:rgba(6,11,24,0.93);border:1px solid rgba(56,189,248,0.55);color:#e2e8f0;font-size:12px;box-shadow:0 12px 36px rgba(0,0,0,0.7)}
    #ship-hud.show{display:flex}
    #ship-hud .sh-top{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    #ship-hud .sh-stats{display:flex;gap:12px;flex-wrap:wrap;color:#94a3b8;font-variant-numeric:tabular-nums}
    #ship-hud .sh-stats b{color:#7dd3fc}
    #ship-hud .sh-bar{height:6px;width:110px;border-radius:999px;background:#1e293b;overflow:hidden;display:inline-block;vertical-align:middle;margin-left:5px}
    #ship-hud .sh-bar-fill{height:100%;width:100%;background:linear-gradient(90deg,#f59e0b,#38bdf8)}
    #ship-hud .sh-btns{display:flex;gap:5px;flex-wrap:wrap}
    #ship-reticle{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:28px;height:28px;border:1.5px solid rgba(56,189,248,0.65);border-radius:50%;z-index:50;pointer-events:none;display:none}
    #ship-reticle::before,#ship-reticle::after{content:'';position:absolute;background:rgba(56,189,248,0.75)}
    #ship-reticle::before{left:50%;top:-6px;width:1px;height:40px;transform:translateX(-50%)}
    #ship-reticle::after{top:50%;left:-6px;height:1px;width:40px;transform:translateY(-50%)}
    body.ship-mode #left-panel, body.ship-mode #right-panel{display:none!important}
    body.ship-mode #ship-reticle{display:block}
  `;
  document.head.appendChild(css);

  const reticle = document.createElement('div'); reticle.id = 'ship-reticle'; document.body.appendChild(reticle);
  const hud = document.createElement('div'); hud.id = 'ship-hud';
  hud.innerHTML = `
    <div class="sh-top">
      <div class="sh-stats">
        <span>🚀 <b>Phi Thuyền</b></span>
        <span>Tốc độ: <b id="sh-vel">0 km/s</b></span>
        <span>Gần nhất: <b id="sh-near">—</b></span>
        <span>Nhiên liệu Δv:<span class="sh-bar"><span class="sh-bar-fill" id="sh-fuel-fill"></span></span> <b id="sh-fuel">100%</b></span>
      </div>
      <div class="sh-btns">
        <button class="btn" id="sh-pro" title="Tự xoay mũi theo hướng bay (tăng quỹ đạo)">⬆ Prograde</button>
        <button class="btn" id="sh-ret" title="Tự xoay ngược hướng bay (phanh hạ quỹ đạo)">⬇ Retrograde</button>
        <button class="btn" id="sh-aim" title="Xoay mũi ngắm thẳng vào thiên thể đang chọn">🎯 Ngắm mục tiêu</button>
        <button class="btn btn-warn" id="sh-fire" title="Bắn đạn thiên thạch tốc độ cao từ mũi tàu (phím F)">💥 Bắn (F)</button>
        <button class="btn" id="sh-refuel" title="Nạp đầy nhiên liệu Δv">⛽ Nạp</button>
        <button class="btn btn-danger" id="sh-exit">✕ Rời tàu (Esc)</button>
      </div>
    </div>
    <div style="color:#94a3b8;font-size:11px">Phím lái: <b>W/S</b> Ngóc-Chúi · <b>A/D</b> Trái-Phải · <b>Q/E</b> Nghiêng · <b>Shift</b> Đốt động cơ · <b>Ctrl</b> Phanh · <b>F</b> Bắn thiên thạch phá hành tinh</div>
  `;
  document.body.appendChild(hud);

  // Nút Cầm Lái Phi Thuyền trên thanh trên
  const btnShip = document.createElement('button');
  btnShip.className = 'btn'; btnShip.id = 'btn-ship';
  btnShip.textContent = '🚀 Lái Tàu'; btnShip.title = 'Cầm lái phi thuyền 3D bay quanh vũ trụ & bắn phá hành tinh';
  const lineupBtn = $('btn-lineup') || $('btn-scale');
  if (lineupBtn) lineupBtn.insertAdjacentElement('afterend', btnShip);

  let active = false, shipMesh = null, flameMesh = null, trajLine = null;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), quat = new THREE.Quaternion();
  let fuel = 100, sasMode = null, fireCool = 0;
  let savedPos = new THREE.Vector3(), savedTarget = new THREE.Vector3(), savedSpeed = 86400;
  const keys = Object.create(null);

  function buildShipMesh() {
    const g = new THREE.Group();
    // Thân tàu hình khí động học
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.28, emissive: 0x0f172a });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.5, roughness: 0.2, emissive: 0x075985 });

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 16), bodyMat);
    nose.rotation.x = -Math.PI / 2; nose.position.z = -0.52;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 16), bodyMat);
    hull.rotation.x = Math.PI / 2; hull.position.z = 0.05;
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), glassMat);
    cockpit.scale.set(0.85, 0.65, 1.4); cockpit.position.set(0, 0.12, -0.2);

    const wingGeo = new THREE.BoxGeometry(1.15, 0.025, 0.32);
    const wings = new THREE.Mesh(wingGeo, wingMat); wings.position.set(0, 0, 0.12);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.28), darkMat); fin.position.set(0, 0.18, 0.22);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.22, 16), darkMat);
    nozzle.rotation.x = Math.PI / 2; nozzle.position.z = 0.45;

    flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.95, 14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flameMesh.rotation.x = Math.PI / 2; flameMesh.position.z = 1.02; flameMesh.visible = false;

    const shipLight = new THREE.PointLight(0x7dd3fc, 1.5, 18);
    shipLight.position.set(0, 1.2, -1);

    g.add(nose, hull, cockpit, wings, fin, nozzle, flameMesh, shipLight);
    return g;
  }

  function ensureTrajectory() {
    if (trajLine) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(181 * 3), 3));
    trajLine = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 2.5, gapSize: 1.5, transparent: true, opacity: 0.78, depthWrite: false }));
    trajLine.frustumCulled = false;
    scene.add(trajLine);
  }

  function enter() {
    if (active) return;
    if ((typeof merger !== 'undefined' && merger) || (window.MW && MW.state)) {
      showToast('Hãy chuyển về cảnh có hành tinh/sao để lái phi thuyền');
      return;
    }
    if (window.SURFACE_VIEW && SURFACE_VIEW.active) SURFACE_VIEW.exit();
    if (window.LINEUP && LINEUP.active) LINEUP.exit();

    savedPos.copy(camera.position); savedTarget.copy(controls.target); savedSpeed = timeSpeed;
    // Khởi tạo tàu gần Trái Đất hoặc thiên thể đang chọn (trên quỹ đạo an toàn)
    const anchor = (selectedBody && bodies.includes(selectedBody) && selectedBody.kind !== 'galaxy')
      ? selectedBody : (bodies.find(b => b.name.includes('Trái Đất')) || bodies.find(b => b.kind === 'planet') || bodies[0]);
    if (anchor) {
      const offR = Math.max(4.5, anchor.radius * 3.2);
      pos.copy(anchor.pos).add(new THREE.Vector3(offR, offR * 0.25, 0));
      const main = anchor.kind === 'star' || anchor.kind === 'blackhole' ? anchor : (bodies.find(b => b.kind === 'star') || anchor);
      vel.copy(computeCircularOrbitVelocity(pos, main));
    } else {
      pos.set(0, 0, 40); vel.set(0.001, 0, 0);
    }

    // Đặt hướng mũi theo hướng vận tốc ban đầu
    const fwd = vel.lengthSq() > 1e-12 ? vel.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, new THREE.Vector3(0, 1, 0));
    quat.setFromRotationMatrix(m);

    if (!shipMesh) { shipMesh = buildShipMesh(); scene.add(shipMesh); }
    shipMesh.visible = true;
    ensureTrajectory();
    trajLine.visible = true;
    fuel = 100; sasMode = null; active = true;
    controls.enabled = false; cameraFlyGoal = null;
    document.body.classList.add('ship-mode');
    hud.classList.add('show');
    btnShip.classList.add('active');
    showToast('🚀 Đã lên khoang lái Phi Thuyền! W/A/S/D xoay, Shift đốt động cơ, F bắn đạn thiên thạch!');
  }

  function exit() {
    if (!active) return;
    active = false; sasMode = null;
    if (shipMesh) shipMesh.visible = false;
    if (trajLine) trajLine.visible = false;
    document.body.classList.remove('ship-mode');
    hud.classList.remove('show');
    btnShip.classList.remove('active');
    camera.up.set(0, 1, 0);
    camera.position.copy(savedPos); controls.target.copy(savedTarget);
    controls.enabled = true;
    showToast('Đã rời Phi Thuyền');
  }

  // Bắn đạn thiên thạch động năng cực mạnh từ mũi phi thuyền
  function fireCannon() {
    if (!active || fireCool > 0) return;
    fireCool = 0.28;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
    const spawn = pos.clone().addScaledVector(fwd, 1.8);
    const shotSpeed = 48 * (AU_UNITS / KM_PER_AU); // 48 km/s — đủ sức phá vỡ Q/Q* > 1!
    const v = vel.clone().addScaledVector(fwd, shotSpeed);
    const b = addBody({
      name: `Đạn Động Năng #${Math.floor(Math.random() * 900 + 100)}`,
      typeLabel: 'Đạn phá hành tinh (Phi thuyền)',
      kind: 'moon',
      solarMass: 0.04 / EARTH_PER_SUN,
      color: '#fb923c', secColor: '#9a3412',
      desc: 'Đạn động năng nặng phóng từ pháo mũi Phi Thuyền ở tốc độ 48 km/s.',
      x: spawn.x, y: spawn.y, z: spawn.z, vx: v.x, vy: v.y, vz: v.z
    });
    spawnImpactFX(spawn, 0.55, 0x38bdf8);
    if (window.AUDIO_FX && AUDIO_FX.playImpact) AUDIO_FX.playImpact(0.35);
    camShake = Math.max(camShake, 0.14);
    return b;
  }

  const _fwd = new THREE.Vector3(), _up = new THREE.Vector3(), _camGoal = new THREE.Vector3(), _lookGoal = new THREE.Vector3();
  const _qStep = new THREE.Quaternion(), _axisX = new THREE.Vector3(1, 0, 0), _axisY = new THREE.Vector3(0, 1, 0), _axisZ = new THREE.Vector3(0, 0, 1);

  function updateTrajectory() {
    if (!trajLine) return;
    const G = G_PHYSICAL * gravityMult;
    const peers = bodies.filter(b => b.kind !== 'galaxy' && b.solarMass > 0);
    const arr = trajLine.geometry.attributes.position.array;
    let px = pos.x, py = pos.y, pz = pos.z, vx = vel.x, vy = vel.y, vz = vel.z;
    arr[0] = px; arr[1] = py; arr[2] = pz;
    let main = null;
    for (const b of peers) if (!main || b.solarMass > main.solarMass) main = b;
    const baseH = main ? Math.max(86400 * 0.1, Math.min(86400 * 6, 0.03 * Math.sqrt(Math.pow(Math.max(4, pos.distanceTo(main.pos)), 3) / Math.max(1e-12, G * main.solarMass)))) : 86400;
    const acc = (x, y, z, o) => {
      let ax = 0, ay = 0, az = 0;
      for (let i = 0; i < peers.length; i++) {
        const b = peers[i], dx = b.pos.x - x, dy = b.pos.y - y, dz = b.pos.z - z;
        const r2 = dx * dx + dy * dy + dz * dz + SOFT2;
        const inv = G * b.solarMass / (r2 * Math.sqrt(r2)) * (b.isRepulsor ? -1 : 1);
        ax += dx * inv; ay += dy * inv; az += dz * inv;
      }
      o[0] = ax; o[1] = ay; o[2] = az;
    };
    const a0 = [0, 0, 0], a1 = [0, 0, 0];
    acc(px, py, pz, a0);
    let used = 1;
    for (let s = 1; s <= 180; s++) {
      const hh = 0.5 * baseH;
      vx += a0[0] * hh; vy += a0[1] * hh; vz += a0[2] * hh;
      px += vx * baseH; py += vy * baseH; pz += vz * baseH;
      acc(px, py, pz, a1);
      vx += a1[0] * hh; vy += a1[1] * hh; vz += a1[2] * hh;
      a0[0] = a1[0]; a0[1] = a1[1]; a0[2] = a1[2];
      arr[s * 3] = px; arr[s * 3 + 1] = py; arr[s * 3 + 2] = pz;
      used = s + 1;
      let crashed = false;
      for (let i = 0; i < peers.length; i++) {
        const b = peers[i];
        if (Math.hypot(b.pos.x - px, b.pos.y - py, b.pos.z - pz) < b.radius * 0.95) { crashed = true; break; }
      }
      if (crashed) break;
    }
    trajLine.geometry.attributes.position.needsUpdate = true;
    trajLine.geometry.setDrawRange(0, used);
    trajLine.computeLineDistances();
  }

  let trajTick = 0;
  function stepShip(dt) {
    if (!active) return;
    const h = Math.min(dt, 0.05);
    if (fireCool > 0) fireCool -= h;

    // Xoay tàu bằng phím W/S/A/D/Q/E
    const rotRate = 1.9 * h;
    let manualRot = false;
    if (keys['KeyW'] || keys['ArrowUp']) { _qStep.setFromAxisAngle(_axisX, -rotRate); quat.multiply(_qStep); manualRot = true; }
    if (keys['KeyS'] || keys['ArrowDown']) { _qStep.setFromAxisAngle(_axisX, rotRate); quat.multiply(_qStep); manualRot = true; }
    if (keys['KeyA'] || keys['ArrowLeft']) { _qStep.setFromAxisAngle(_axisY, rotRate); quat.multiply(_qStep); manualRot = true; }
    if (keys['KeyD'] || keys['ArrowRight']) { _qStep.setFromAxisAngle(_axisY, -rotRate); quat.multiply(_qStep); manualRot = true; }
    if (keys['KeyQ']) { _qStep.setFromAxisAngle(_axisZ, rotRate); quat.multiply(_qStep); manualRot = true; }
    if (keys['KeyE']) { _qStep.setFromAxisAngle(_axisZ, -rotRate); quat.multiply(_qStep); manualRot = true; }
    if (manualRot) { sasMode = null; $('sh-pro').classList.remove('active'); $('sh-ret').classList.remove('active'); $('sh-aim').classList.remove('active'); }

    // SAS tự động xoay hướng
    if (sasMode) {
      let dir = null;
      if (sasMode === 'pro' && vel.lengthSq() > 1e-12) dir = vel.clone().normalize();
      else if (sasMode === 'ret' && vel.lengthSq() > 1e-12) dir = vel.clone().normalize().negate();
      else if (sasMode === 'aim' && selectedBody && bodies.includes(selectedBody)) dir = selectedBody.pos.clone().sub(pos).normalize();
      if (dir) {
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0));
        const qGoal = new THREE.Quaternion().setFromRotationMatrix(m);
        quat.slerp(qGoal, Math.min(1, h * 6));
      }
    }
    quat.normalize();

    // Đốt động cơ (Shift = tiến, Ctrl = phanh)
    const thrustForward = (keys['ShiftLeft'] || keys['ShiftRight']) && fuel > 0;
    const thrustBrake = (keys['ControlLeft'] || keys['ControlRight']) && fuel > 0;
    _fwd.set(0, 0, -1).applyQuaternion(quat).normalize();
    const dvRate = 9.5 * (AU_UNITS / KM_PER_AU); // ~9.5 km/s mỗi giây giữ Shift để cảm giác lái mượt ở quy mô Hệ Mặt Trời
    if (thrustForward) {
      vel.addScaledVector(_fwd, dvRate * h);
      fuel = Math.max(0, fuel - h * 4.5);
      flameMesh.visible = true;
      flameMesh.scale.set(1, 0.8 + Math.random() * 0.55, 1);
      const tail = pos.clone().addScaledVector(_fwd, -0.8);
      if (Math.random() < 0.7) fxEmit(tail.x, tail.y, tail.z, -_fwd.x * 4, -_fwd.y * 4, -_fwd.z * 4, 0.25, 0.28, 0.95, 0.4, 1.5, 0.35, 0.82, 1.0);
    } else if (thrustBrake) {
      if (vel.lengthSq() > 1e-12) vel.addScaledVector(vel.clone().normalize(), -Math.min(vel.length(), dvRate * h));
      fuel = Math.max(0, fuel - h * 3.5);
      flameMesh.visible = false;
    } else {
      flameMesh.visible = false;
    }

    // Tích phân trọng lực N-body thật cho Phi Thuyền
    if (!isPaused) {
      const dtSim = Math.min(h * timeSpeed, 86400 * 12);
      const G = G_PHYSICAL * gravityMult;
      const sub = 6, sh = dtSim / sub;
      for (let s = 0; s < sub; s++) {
        let ax = 0, ay = 0, az = 0;
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          if (b.kind === 'galaxy' || b.solarMass <= 0) continue;
          const dx = b.pos.x - pos.x, dy = b.pos.y - pos.y, dz = b.pos.z - pos.z;
          const r2 = dx * dx + dy * dy + dz * dz + SOFT2;
          const inv = G * b.solarMass / (r2 * Math.sqrt(r2)) * (b.isRepulsor ? -1 : 1);
          ax += dx * inv; ay += dy * inv; az += dz * inv;
        }
        vel.x += ax * sh; vel.y += ay * sh; vel.z += az * sh;
        pos.x += vel.x * sh; pos.y += vel.y * sh; pos.z += vel.z * sh;
      }
      // Kiểm tra va chạm vỏ tàu
      for (const b of bodies) {
        if (b.kind === 'galaxy') continue;
        const d = pos.distanceTo(b.pos);
        if (d < b.radius * 1.04) {
          const n = pos.clone().sub(b.pos).normalize();
          pos.copy(b.pos).addScaledVector(n, b.radius * 1.12);
          vel.copy(b.vel).addScaledVector(n, vel.length() * 0.35);
          spawnImpactFX(pos, 0.8, 0xf97316);
          showToast(`⚠️ Phi thuyền sượt bề mặt ${b.name}!`);
          break;
        }
      }
    }

    shipMesh.position.copy(pos);
    shipMesh.quaternion.copy(quat);

    trajTick++;
    if (trajTick % 3 === 0) updateTrajectory();

    // Cập nhật HUD
    const vKms = vel.length() * (KM_PER_AU / AU_UNITS);
    $('sh-vel').textContent = `${vKms.toFixed(2)} km/s`;
    $('sh-fuel').textContent = `${Math.round(fuel)}%`;
    $('sh-fuel-fill').style.width = `${fuel}%`;
    let near = null, nd = Infinity;
    for (const b of bodies) {
      if (b.kind === 'galaxy') continue;
      const d = pos.distanceTo(b.pos) - b.radius;
      if (d < nd) { nd = d; near = b; }
    }
    $('sh-near').textContent = near ? `${near.name} (${(Math.max(0, nd) / AU_UNITS).toFixed(2)} AU)` : '—';
  }

  function updateCamera(dtReal) {
    if (!active) return;
    _fwd.set(0, 0, -1).applyQuaternion(quat).normalize();
    _up.set(0, 1, 0).applyQuaternion(quat).normalize();
    _camGoal.copy(pos).addScaledVector(_fwd, -3.4).addScaledVector(_up, 1.15);
    _lookGoal.copy(pos).addScaledVector(_fwd, 18.0);
    camera.position.lerp(_camGoal, Math.min(1, dtReal * 14));
    camera.up.lerp(_up, Math.min(1, dtReal * 10)).normalize();
    camera.lookAt(_lookGoal);
  }

  btnShip.addEventListener('click', () => { btnShip.blur(); active ? exit() : enter(); });
  $('sh-exit').addEventListener('click', exit);
  $('sh-refuel').addEventListener('click', () => { fuel = 100; showToast('⛽ Đã nạp đầy 100% nhiên liệu Δv!'); });
  $('sh-fire').addEventListener('click', fireCannon);
  const toggleSAS = (m, id) => {
    sasMode = sasMode === m ? null : m;
    ['sh-pro', 'sh-ret', 'sh-aim'].forEach(x => $(x).classList.toggle('active', x === id && sasMode === m));
  };
  $('sh-pro').addEventListener('click', () => toggleSAS('pro', 'sh-pro'));
  $('sh-ret').addEventListener('click', () => toggleSAS('ret', 'sh-ret'));
  $('sh-aim').addEventListener('click', () => toggleSAS('aim', 'sh-aim'));

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (/INPUT|SELECT|TEXTAREA/.test(t.tagName) || t.isContentEditable)) return;
    keys[e.code] = true;
    if (active) {
      if (e.key === 'Escape') { e.preventDefault(); exit(); }
      else if (e.code === 'KeyF') { e.preventDefault(); fireCannon(); }
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  HOOKS.step('spaceship', stepShip, 41);
  HOOKS.load('spaceship', { before: exit }, 41);

  window.SPACESHIP = { enter, exit, fireCannon, updateCamera, get active() { return active; }, get pos() { return pos; }, get vel() { return vel; } };
})();
