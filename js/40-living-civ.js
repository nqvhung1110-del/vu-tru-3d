// ==================== HÀNH TINH SỐNG · VĂN MINH TIẾN HÓA & TUYỆT CHỦNG HÀNG LOẠT ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const STAGES = [
    { name: 'Vô sinh', icon: '🪨', color: '#94a3b8' },
    { name: 'Vi sinh vật', icon: '🦠', color: '#2dd4bf' },
    { name: 'Sinh quyển phức tạp', icon: '🌿', color: '#34d399' },
    { name: 'Văn minh công nghiệp', icon: '🏙️', color: '#fbbf24' },
    { name: 'Văn minh không gian', icon: '🛰️', color: '#38bdf8' }
  ];

  // Tạo card Sinh Quyển & Văn Minh trong bảng Inspector bên phải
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

  function ensureSatellites(body, show) {
    let sat = body.group.userData.civSats;
    if (!show) { if (sat) sat.visible = false; return; }
    if (!sat) {
      const N = 42, pos = new Float32Array(N * 3);
      const R = body.baseRadius * 1.24;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, inc = (Math.random() - 0.5) * 0.9, rr = R * (0.96 + Math.random() * 0.14);
        pos[i * 3] = Math.cos(a) * Math.cos(inc) * rr;
        pos[i * 3 + 1] = Math.sin(inc) * rr;
        pos[i * 3 + 2] = Math.sin(a) * Math.cos(inc) * rr;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      sat = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.45, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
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
      b.civ = { stage: 4, progress: 100, health: 100, light: 1.0, lastAlert: 0, note: 'Văn minh hiện đại · Mạng lưới vệ tinh quỹ đạo đang hoạt động.' };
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
        b.group.userData.civSats.rotation.y += h * 0.65;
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
          c.note = `Nhiệt độ ổn định (${Math.round(T - 273.15)}°C) · ${c.stage === 4 ? 'Mạng lưới vệ tinh đang hoạt động.' : 'Sinh quyển đang phát triển.'}`;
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

  // Khởi tạo cho các hành tinh có sẵn lúc load script
  bodies.forEach(initBodyCiv);
  if (selectedBody) refreshInspector(selectedBody);

  window.LIVING_CIV = { damage, refreshInspector, STAGES };
})();
