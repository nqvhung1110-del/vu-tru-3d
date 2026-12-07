// ==================== HÀNH TINH SỐNG · VĂN MINH TIẾN HÓA & VỆ TINH 3D MINI ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const STAGES = [
    { name: 'Vô sinh', icon: '🪨', color: '#94a3b8' },
    { name: 'Vi sinh vật', icon: '🦠', color: '#2dd4bf' },
    { name: 'Sinh quyển phức tạp', icon: '🌿', color: '#34d399' },
    { name: 'Văn minh công nghiệp', icon: '🏙️', color: '#fbbf24' },
    { name: 'Văn minh không gian', icon: '🛰️', color: '#38bdf8' }
  ];

  const css = document.createElement('style');
  css.textContent = `
    #civ-box{display:none;flex-direction:column;gap:5px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.75);border:1px solid rgba(52,211,153,0.35);font-size:11.5px}
    #civ-box.show{display:flex}
    #civ-box .cv-head{display:flex;justify-content:space-between;align-items:center;font-weight:600}
    #civ-bar{height:6px;border-radius:999px;background:rgba(30,41,59,0.9);overflow:hidden}
    #civ-bar-fill{height:100%;width:0%;background:linear-gradient(90deg,#34d399,#38bdf8);transition:width .25s}
    #civ-status{color:#94a3b8;font-size:10.5px;line-height:1.4}
  `;
  document.head.appendChild(css);

  const civBox = document.createElement('div');
  civBox.id = 'civ-box';
  civBox.innerHTML = `
    <div class="cv-head"><span id="civ-stage">🌿 Sinh quyển</span><b id="civ-health">100%</b></div>
    <div id="civ-bar"><div id="civ-bar-fill"></div></div>
    <div id="civ-status">Đang theo dõi điều kiện sống…</div>
  `;
  const descBox = $('insp-desc');
  if (descBox) descBox.insertAdjacentElement('afterend', civBox);

  // Công tắc bật/tắt vệ tinh nhân tạo trong bảng trái
  let showSatsGlobal = true;
  const tList = document.querySelector('#left-panel .toggle-list');
  if (tList) {
    const lbl = document.createElement('label');
    lbl.className = 'toggle-item';
    lbl.innerHTML = '<span>Vệ Tinh Văn Minh (3D)</span><input type="checkbox" id="chk-civ-sats" checked>';
    tList.appendChild(lbl);
    lbl.querySelector('input').addEventListener('change', (e) => {
      showSatsGlobal = e.target.checked;
      for (const b of bodies) if (b.civ) syncLight(b);
    });
  }

  // Hình học dùng chung cho vệ tinh 3D mini: thân mạ vàng-bạc + 2 cánh pin mặt trời xanh đậm
  const SAT_COUNT = 22;
  const satBusGeo = new THREE.BoxGeometry(0.022, 0.018, 0.028);
  const satWingGeo = new THREE.BoxGeometry(0.11, 0.003, 0.024);
  const satBusMat = new THREE.MeshStandardMaterial({ color: 0xe2c785, metalness: 0.85, roughness: 0.25, emissive: 0x1e293b, emissiveIntensity: 0.35 });
  const satWingMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.72, roughness: 0.18, emissive: 0x0c4a6e, emissiveIntensity: 0.45 });
  const _dummy = new THREE.Object3D(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _look = new THREE.Vector3();

  function buildSatelliteConstellation(body) {
    const R = body.baseRadius;
    const grp = new THREE.Group();
    const bus = new THREE.InstancedMesh(satBusGeo, satBusMat, SAT_COUNT);
    const wings = new THREE.InstancedMesh(satWingGeo, satWingMat, SAT_COUNT);
    bus.frustumCulled = wings.frustumCulled = false;
    bus.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    wings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    grp.add(bus, wings);

    // Điểm phản sáng siêu nhỏ (texture tròn mượt, không bao giờ ra ô vuông)
    const glintPos = new Float32Array(SAT_COUNT * 3);
    const glintGeo = new THREE.BufferGeometry();
    glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3).setUsage(THREE.DynamicDrawUsage));
    const glintMat = new THREE.PointsMaterial({
      color: 0xe0f2fe, size: Math.max(0.05, R * 0.032), map: softStarSpriteTex,
      transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const glints = new THREE.Points(glintGeo, glintMat);
    glints.frustumCulled = false;
    grp.add(glints);

    // Quỹ đạo 3D thực (góc nghiêng + kinh độ điểm nút + vận tốc góc Kepler)
    const orbits = [];
    for (let i = 0; i < SAT_COUNT; i++) {
      const alt = i < 16 ? (1.16 + Math.random() * 0.16) : (1.38 + Math.random() * 0.28);
      const r = R * alt;
      const inc = (i % 5 === 0 ? 0.08 : 0.35 + Math.random() * 1.15) * (Math.random() < 0.5 ? 1 : -1);
      const lan = Math.random() * Math.PI * 2;
      const phase = Math.random() * Math.PI * 2;
      const omega = (0.55 / Math.pow(alt, 1.5)) * (Math.random() < 0.12 ? -1 : 1);
      const sc = R * (0.28 + Math.random() * 0.16);
      orbits.push({ r, inc, lan, phase, omega, sc });
    }
    grp.userData.satData = { bus, wings, glints, orbits, t: 0 };
    updateSatellites(grp, 0);
    return grp;
  }

  function updateSatellites(grp, dt) {
    const sd = grp && grp.userData && grp.userData.satData;
    if (!sd) return;
    sd.t += dt;
    const { bus, wings, glints, orbits, t } = sd;
    const gPos = glints.geometry.attributes.position;
    for (let i = 0; i < orbits.length; i++) {
      const o = orbits[i];
      const u = o.phase + o.omega * t;
      const cu = Math.cos(u), su = Math.sin(u);
      const ci = Math.cos(o.inc), si = Math.sin(o.inc);
      const cO = Math.cos(o.lan), sO = Math.sin(o.lan);

      // Vị trí trên quỹ đạo nghiêng 3D
      const x = o.r * (cO * cu - sO * su * ci);
      const y = o.r * (su * si);
      const z = o.r * (sO * cu + cO * su * ci);
      // Hướng tiếp tuyến vận tốc để mũi & cánh pin mặt trời xoay đúng hướng bay
      const vx = (-cO * su - sO * cu * ci) * o.omega;
      const vy = (cu * si) * o.omega;
      const vz = (-sO * su + cO * cu * ci) * o.omega;

      _p.set(x, y, z);
      _v.set(vx, vy, vz);
      _dummy.position.copy(_p);
      _look.copy(_p).add(_v);
      _dummy.up.copy(_p).normalize();
      _dummy.lookAt(_look);
      _dummy.scale.setScalar(o.sc);
      _dummy.updateMatrix();
      bus.setMatrixAt(i, _dummy.matrix);
      wings.setMatrixAt(i, _dummy.matrix);
      gPos.setXYZ(i, x, y, z);
    }
    bus.instanceMatrix.needsUpdate = true;
    wings.instanceMatrix.needsUpdate = true;
    gPos.needsUpdate = true;
  }

  function ensureSatellites(body, show) {
    const want = show && showSatsGlobal;
    let sat = body.group.userData.civSats;
    if (!want) { if (sat) sat.visible = false; return; }
    if (!sat) {
      sat = buildSatelliteConstellation(body);
      body.group.add(sat);
      body.group.userData.civSats = sat;
    }
    sat.visible = true;
  }

  function isRockyCandidate(b) {
    if (!b || b.kind !== 'planet') return false;
    if (b.cfg && b.cfg.texStyle === 'gas') return false;
    if (b.cfg && b.cfg.lab && b.cfg.lab.gas > 2) return false;
    return b.solarMass * EARTH_PER_SUN <= 15;
  }

  function initBodyCiv(b) {
    if (!isRockyCandidate(b)) return;
    if (b.civ) return;
    const isEarth = (b.cfg && b.cfg.texStyle === 'earth') || (b.name && b.name.includes('Trái Đất'));
    if (isEarth) {
      b.civ = { stage: 4, progress: 100, health: 100, light: 1.0, lastAlert: 0, note: 'Văn minh hiện đại · Mạng lưới vệ tinh 3D quỹ đạo thấp đang hoạt động.' };
      ensureSatellites(b, true);
    } else {
      const hasLiquid = b.lab && b.lab.cl && b.lab.cl.state === 'liquid';
      b.civ = { stage: hasLiquid ? 1 : 0, progress: hasLiquid ? 15 : 0, health: hasLiquid ? 100 : 0, light: 0, lastAlert: 0, note: hasLiquid ? 'Đại dương lỏng thuận lợi cho sự sống khởi sinh.' : 'Chưa có điều kiện nước lỏng ổn định.' };
    }
  }

  function damage(body, amount, reason) {
    if (!body || !body.civ || body.civ.stage === 0) return;
    const c = body.civ;
    const prevHealth = c.health;
    c.health = Math.max(0, c.health - amount);
    c.note = `⚠️ ${reason || 'Thảm họa hành tinh'}!`;
    const now = performance.now();
    if (c.health <= 0 && prevHealth > 0) {
      c.stage = 0; c.progress = 0; c.light = 0;
      ensureSatellites(body, false);
      c.note = `☠️ Tuyệt chủng hoàn toàn (${reason || 'thảm họa'}). Hành tinh đã trở thành vô sinh.`;
      if (now - c.lastAlert > 2500) {
        c.lastAlert = now;
        showToast(`☠️ TUYỆT CHỦNG HOÀN TOÀN trên ${body.name}: ${reason}!`);
        if (window.AUDIO_FX && AUDIO_FX.playChime) AUDIO_FX.playChime(false);
      }
    } else if (prevHealth > 50 && c.health <= 50 && now - c.lastAlert > 4000) {
      c.lastAlert = now;
      showToast(`⚠️ Tuyệt chủng hàng loạt trên ${body.name}: mất 50% sinh quyển (${reason})!`);
    }
    syncLight(body);
  }

  function syncLight(b) {
    const c = b.civ; if (!c) return;
    const targetLight = c.stage >= 3 ? (c.stage === 4 ? 1.15 : 0.72) * (c.health / 100) : 0;
    c.light = targetLight;
    ensureSatellites(b, c.stage >= 4 && c.health > 20);
  }

  function refreshInspector(b) {
    if (!b || !b.civ) { civBox.classList.remove('show'); return; }
    civBox.classList.add('show');
    const c = b.civ, st = STAGES[c.stage] || STAGES[0];
    $('civ-stage').textContent = `${st.icon} ${st.name}`;
    $('civ-stage').style.color = st.color;
    $('civ-health').textContent = c.stage === 0 ? '0%' : `${Math.round(c.health)}%`;
    $('civ-health').style.color = c.health < 35 ? '#f87171' : c.health < 70 ? '#fbbf24' : '#34d399';
    const fill = $('civ-bar-fill');
    fill.style.width = `${c.stage === 0 ? Math.min(100, c.progress) : c.health}%`;
    fill.style.background = c.stage === 0 ? '#64748b' : c.health < 35 ? '#ef4444' : c.health < 70 ? '#f59e0b' : 'linear-gradient(90deg,#34d399,#38bdf8)';
    $('civ-status').textContent = c.note;
  }

  HOOKS.bodyAdd('living-civ', { after(b) { initBodyCiv(b); } }, 40);
  HOOKS.inspectorSync('living-civ', refreshInspector, 40);

  HOOKS.on('impact-done', (ev) => {
    if (!ev || !ev.big || !ev.big.civ) return;
    const q = ev.o ? ev.o.q : 0.3;
    const dmg = Math.min(100, 18 + q * 95);
    damage(ev.big, dmg, `Va chạm thiên thạch (Q/Q*=${q.toFixed(2)})`);
  });
  HOOKS.on('supernova-boom', (ev) => {
    if (!ev || !ev.pos) return;
    for (const b of bodies) {
      if (!b.civ || b.civ.stage === 0) continue;
      const d = b.pos.distanceTo(ev.pos);
      if (d < 260) damage(b, Math.min(100, 160 / (1 + d / 40)), 'Bức xạ Siêu Tân Tinh');
    }
  });
  HOOKS.on('kilonova', (ev) => {
    if (!ev || !ev.pos) return;
    for (const b of bodies) {
      if (!b.civ || b.civ.stage === 0) continue;
      const d = b.pos.distanceTo(ev.pos);
      if (d < 300) damage(b, Math.min(100, 190 / (1 + d / 45)), 'Chớp Tia Gamma (Kilonova)');
    }
  });

  let uiAcc = 0;
  HOOKS.step('living-civ', (dt) => {
    if (isPaused) return;
    const h = Math.min(dt, 0.05);
    uiAcc += h;
    for (const b of bodies) {
      if (!b.civ) { if (isRockyCandidate(b)) initBodyCiv(b); else continue; }
      const c = b.civ;
      if (b.group.userData.civSats && b.group.userData.civSats.visible) {
        updateSatellites(b.group.userData.civSats, h);
      }
      const T = computeBodyTemperatureK(b);
      const temperate = T >= 255 && T <= 335 && !(b.tidalStress > 0.12);
      const hasWater = (b.cfg && b.cfg.texStyle === 'earth') || (b.cfg && b.cfg.lab && b.cfg.lab.water > 0.001) || (b.greenhouseK >= 10);

      if (temperate && hasWater) {
        if (c.stage === 0) {
          c.progress += h * (timeSpeed >= 31557600 ? 18 : 2.5);
          c.note = `Khí hậu ôn hòa (${Math.round(T - 273.15)}°C) — đang hình thành sự sống sơ khai (${Math.min(99, Math.round(c.progress))}%)…`;
          if (c.progress >= 100) {
            c.stage = 1; c.progress = 0; c.health = 100;
            showToast(`🦠 Sự sống vi sinh đã xuất hiện trên ${b.name}!`);
          }
        } else {
          c.health = Math.min(100, c.health + h * 1.8);
          if (c.stage < 4) {
            c.progress += h * (timeSpeed >= 31557600 ? 12 : 1.4);
            if (c.progress >= 100) {
              c.stage++; c.progress = 0;
              const st = STAGES[c.stage];
              showToast(`${st.icon} ${b.name} tiến hóa lên giai đoạn: ${st.name}!`);
            }
          }
          c.note = `Nhiệt độ ổn định (${Math.round(T - 273.15)}°C) · ${c.stage === 4 ? 'Mạng lưới vệ tinh 3D đang hoạt động.' : 'Sinh quyển đang phát triển.'}`;
        }
      } else if (c.stage > 0) {
        if (b.tidalStress > 0.15) damage(b, h * 30, 'Động đất thủy triều Roche');
        else if (T > 350) damage(b, h * Math.min(35, (T - 340) * 0.09), `Bốc hơi đại dương (${Math.round(T - 273.15)}°C)`);
        else if (T < 240) damage(b, h * Math.min(18, (245 - T) * 0.08), `Kỷ băng hà toàn cầu (${Math.round(T - 273.15)}°C)`);
      }
      syncLight(b);
    }
    if (uiAcc > 0.25) {
      uiAcc = 0;
      if (selectedBody) refreshInspector(selectedBody);
    }
  }, 40);

  bodies.forEach(initBodyCiv);
  if (selectedBody) refreshInspector(selectedBody);

  window.LIVING_CIV = { damage, refreshInspector, STAGES };
})();
