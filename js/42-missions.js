// ==================== CHẾ ĐỘ NHIỆM VỤ & THỬ THÁCH VẬT LÝ (4 MÀN CHƠI · CHẤM ĐIỂM 1–3⭐) ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'vutru.missions.v1';
  let scores = {};
  try { scores = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { scores = {}; }
  const saveScores = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(scores)); } catch (e) {} };

  const css = document.createElement('style');
  css.textContent = `
    #mis-modal{position:fixed;inset:0;z-index:85;display:none;align-items:center;justify-content:center;background:rgba(2,6,15,0.68);backdrop-filter:blur(4px)}
    #mis-modal.show{display:flex}
    #mis-modal .box{width:min(620px,94vw);max-height:88vh;overflow:auto;background:#0b1220;border:1px solid #38bdf8;border-radius:16px;padding:16px 20px;color:#e2e8f0;font-size:12.5px}
    #mis-modal h3{margin:0 0 6px;color:#7dd3fc;display:flex;justify-content:space-between;align-items:center}
    .mis-card{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;margin-top:8px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.22)}
    .mis-card:hover{border-color:#38bdf8}
    .mis-card .m-title{font-weight:700;color:#f1f5f9;font-size:13px}
    .mis-card .m-desc{color:#94a3b8;font-size:11.5px;margin-top:2px;line-height:1.4}
    .mis-stars{color:#facc15;font-size:13px;letter-spacing:1px}
    #mis-hud{position:fixed;left:50%;top:var(--hud-offset,84px);transform:translateX(-50%);z-index:59;display:none;flex-direction:column;gap:5px;
      width:min(460px,92vw);padding:9px 14px;border-radius:12px;background:rgba(6,11,24,0.93);border:1px solid rgba(250,204,21,0.55);color:#e2e8f0;font-size:12px;box-shadow:0 10px 30px rgba(0,0,0,0.65)}
    #mis-hud.show{display:flex}
    #mis-hud .mh-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
    #mis-hud b{color:#fde047}
    #mis-prog{height:6px;border-radius:999px;background:#1e293b;overflow:hidden}
    #mis-prog-fill{height:100%;width:0%;background:linear-gradient(90deg,#f59e0b,#34d399);transition:width .2s}
  `;
  document.head.appendChild(css);

  const modal = document.createElement('div');
  modal.id = 'mis-modal';
  modal.innerHTML = `<div class="box"><h3><span>🏆 Nhiệm Vụ & Thử Thách Vật Lý</span><button class="btn" id="mis-close">✕</button></h3>
    <div style="color:#94a3b8;font-size:12px">Chinh phục 4 thử thách vật lý & phá hủy bằng bộ công cụ thật (Laser, Bắn Quỹ Đạo, Oanh Tạc, Phi Thuyền).</div>
    <div id="mis-list"></div></div>`;
  document.body.appendChild(modal);

  const hud = document.createElement('div');
  hud.id = 'mis-hud';
  hud.innerHTML = `<div class="mh-top"><b id="mh-title">🏆 Nhiệm vụ</b><div style="display:flex;gap:5px"><button class="btn" id="mh-retry">↺ Thử lại</button><button class="btn" id="mh-quit">✕</button></div></div>
    <div id="mh-obj" style="color:#cbd5e1;font-size:11.5px"></div>
    <div id="mis-prog"><div id="mis-prog-fill"></div></div>`;
  document.body.appendChild(hud);

  const btnMis = document.createElement('button');
  btnMis.className = 'btn'; btnMis.id = 'btn-missions';
  btnMis.textContent = '🏆 Nhiệm vụ'; btnMis.title = 'Mở danh sách nhiệm vụ & thử thách phá hủy';
  const shipBtn = $('btn-ship') || $('btn-scale');
  if (shipBtn) shipBtn.insertAdjacentElement('afterend', btnMis);

  let active = null, elapsed = 0, demoCount = 0;

  const MISSIONS = [
    {
      id: 'dart',
      title: '🛡️ Phòng Thủ Trái Đất (NASA DART)',
      desc: 'Tiểu hành tinh khổng lồ Apophis-X đang lao thẳng vào Trái Đất! Dùng 🔥 Tia Laser, 🏹 Bắn Quỹ Đạo hoặc ☄️ Oanh Tạc để phá hủy hoặc làm chệch hướng nó trước khi đâm vào Trái Đất.',
      setup() {
        loadScenario('solar');
        const earth = bodies.find(b => b.name.includes('Trái Đất'));
        if (!earth) return null;
        // Đặt tiểu hành tinh sát thủ lao về phía Trái Đất từ khoảng cách 48 đơn vị
        const off = new THREE.Vector3(46, 2, -26);
        const aPos = earth.pos.clone().add(off);
        const dir = earth.pos.clone().sub(aPos).normalize();
        const spd = 28 * (AU_UNITS / KM_PER_AU);
        const killer = addBody({
          name: '☄️ Apophis-X (Sát Thủ)', typeLabel: 'Tiểu hành tinh hủy diệt', kind: 'moon',
          solarMass: 0.08 / EARTH_PER_SUN, radiusKm: 2100, color: '#ef4444', secColor: '#7f1d1d',
          desc: 'Đang lao thẳng vào Trái Đất! Hãy dùng Tia Laser đốt nổ hoặc Bắn Quỹ Đạo làm lệch hướng nó.',
          x: aPos.x, y: aPos.y, z: aPos.z,
          vx: earth.vel.x + dir.x * spd, vy: earth.vel.y + dir.y * spd, vz: earth.vel.z + dir.z * spd
        });
        selectBody(killer);
        camera.position.copy(earth.pos).add(new THREE.Vector3(24, 38, 62));
        controls.target.copy(earth.pos);
        timeSpeed = 86400 * 0.25;
        return { earth, killer, earthMass0: earth.solarMass };
      },
      check(st, t) {
        if (!bodies.includes(st.earth) || (st.earth.civ && st.earth.civ.health < 30)) return { done: true, win: false, msg: 'Trái Đất đã chịu thảm họa va chạm!' };
        if (!bodies.includes(st.killer)) {
          const stars = t < 12 ? 3 : t < 22 ? 2 : 1;
          return { done: true, win: true, stars, msg: `Đã tiêu diệt Apophis-X trong ${t.toFixed(1)}s — Trái Đất an toàn 100%!` };
        }
        const d = st.killer.pos.distanceTo(st.earth.pos);
        const relV = st.killer.vel.clone().sub(st.earth.vel);
        const closing = relV.dot(st.earth.pos.clone().sub(st.killer.pos)) > 0;
        if (t > 14 && !closing && d > 20) {
          return { done: true, win: true, stars: 3, msg: 'Xuất sắc! Đã đánh lệch quỹ đạo Apophis-X bay lướt qua Trái Đất an toàn!' };
        }
        const pct = Math.min(100, Math.max(0, (1 - d / 56) * 100));
        return { done: false, pct, text: `Khoảng cách Apophis-X → Trái Đất: ${d.toFixed(1)} đv · Dùng 🔥 Laser đốt nổ hoặc 🏹 Bắn lệch hướng!` };
      }
    },
    {
      id: 'demolition',
      title: '🔥 Kẻ Hủy Diệt Hành Tinh (Demolition)',
      desc: 'Phá tan 2 hành tinh đất đá bằng bất kỳ cách nào: 🔥 Laser Nhiệt nung >3.200 K, ☄️ Gọi Mưa Thiên Thạch, 🚀 Bắn pháo Phi Thuyền hoặc 🌀 Kéo vào giới hạn Roche!',
      setup() {
        loadScenario('solar');
        demoCount = 0;
        const mars = bodies.find(b => b.name.includes('Sao Hỏa')) || bodies.find(b => b.kind === 'planet');
        if (mars) { selectBody(mars); flyCameraToBody(mars); }
        setInteractionMode('laser');
        return { target: 2, startRocky: bodies.filter(b => b.kind === 'planet').length };
      },
      check(st, t) {
        const lost = Math.max(demoCount, st.startRocky - bodies.filter(b => b.kind === 'planet').length);
        if (lost >= st.target) {
          const stars = t < 20 ? 3 : t < 40 ? 2 : 1;
          return { done: true, win: true, stars, msg: `Đã phá hủy hoàn toàn ${lost} hành tinh trong ${t.toFixed(1)}s!` };
        }
        return { done: false, pct: (lost / st.target) * 100, text: `Đã hủy diệt: ${lost} / ${st.target} hành tinh · Gợi ý: giữ 🔥 Laser hoặc bấm 💥 Nổ Vỡ / ☄️ Oanh Tạc!` };
      }
    },
    {
      id: 'slingshot',
      title: '🪐 Hỗ Trợ Hấp Dẫn (Gravity Assist)',
      desc: 'Đưa một thiên thể hoặc Phi Thuyền vượt ra ngoài bán kính 8 AU (512 đv) khỏi Mặt Trời! Gợi ý: dùng 🏹 Bắn Quỹ Đạo hoặc 🚀 Lái Tàu lượn sượt Sao Mộc để lấy đà.',
      setup() {
        loadScenario('solar');
        const sun = bodies.find(b => b.kind === 'star');
        const jup = bodies.find(b => b.name.includes('Sao Mộc'));
        setInteractionMode('launch');
        return { sun, jup, startIds: new Set(bodies.map(b => b.id)), goalAU: 8.0 };
      },
      check(st, t) {
        if (!st.sun) return { done: false, pct: 0, text: 'Thiếu Mặt Trời' };
        let bestAU = 0;
        if (window.SPACESHIP && SPACESHIP.active) bestAU = Math.max(bestAU, SPACESHIP.pos.distanceTo(st.sun.pos) / AU_UNITS);
        for (const b of bodies) {
          if (!st.startIds.has(b.id) && b.kind !== 'galaxy') {
            bestAU = Math.max(bestAU, b.pos.distanceTo(st.sun.pos) / AU_UNITS);
          }
        }
        if (bestAU >= st.goalAU) {
          const stars = t < 25 ? 3 : t < 50 ? 2 : 1;
          return { done: true, win: true, stars, msg: `Vượt mốc ${bestAU.toFixed(1)} AU thành công trong ${t.toFixed(1)}s!` };
        }
        return { done: false, pct: Math.min(100, (bestAU / st.goalAU) * 100), text: `Khoảng cách xa nhất đạt được: ${bestAU.toFixed(2)} / ${st.goalAU.toFixed(1)} AU · Hãy phóng tàu hoặc thiên thể ra ngoài!` };
      }
    },
    {
      id: 'threebody',
      title: '⚖️ Kỹ Sư Hệ Sao Đôi (Three-Body Survival)',
      desc: 'Giữ hành tinh đất đá sống sót ổn định trong hệ 2 ngôi sao hỗn loạn suốt 20 giây mà không bị văng quá xa (>3.5 AU), không rơi vào sao và không bốc hơi!',
      setup() {
        clearUniverse();
        currentScenario = 'solar';
        elapsedSimSeconds = 0;
        camera.position.set(0, 120, 195); controls.target.set(0, 0, 0);
        const sep = 34, m1 = 0.85, m2 = 0.75, Mt = m1 + m2;
        const vBin = Math.sqrt(G_PHYSICAL * gravityMult * Mt / sep);
        addBody({ name: 'Sao Alpha (0.85 M☉)', typeLabel: 'Sao đôi A', kind: 'star', solarMass: m1, color: '#fde047', x: -sep * m2 / Mt, y: 0, z: 0, vx: 0, vy: 0, vz: vBin * m2 / Mt });
        addBody({ name: 'Sao Beta (0.75 M☉)', typeLabel: 'Sao đôi B', kind: 'star', solarMass: m2, color: '#fb923c', x: sep * m1 / Mt, y: 0, z: 0, vx: 0, vy: 0, vz: -vBin * m1 / Mt });
        const pPos = new THREE.Vector3(105, 0, 0);
        const vCirc = Math.sqrt(G_PHYSICAL * gravityMult * Mt / 105);
        const world = addBody({
          name: '🌍 Hành Tinh Tam Thể', typeLabel: 'Hành tinh đất đá', kind: 'planet',
          solarMass: 1 / EARTH_PER_SUN, radiusKm: 6371, greenhouseK: 33, albedo: 0.3, texStyle: 'earth',
          color: '#38bdf8', secColor: '#16a34a', x: pPos.x, y: 0, z: 0, vx: 0, vy: 0, vz: vCirc * 0.92
        });
        selectBody(world);
        timeSpeed = 86400 * 3;
        return { world, goalSec: 20 };
      },
      check(st, t) {
        if (!bodies.includes(st.world)) return { done: true, win: false, msg: 'Hành Tinh Tam Thể đã bị phá hủy!' };
        const dAU = st.world.pos.length() / AU_UNITS;
        if (dAU > 3.8) return { done: true, win: false, msg: `Hành tinh bị hất văng ra khỏi hệ (${dAU.toFixed(1)} AU)!` };
        if (t >= st.goalSec) {
          const stars = (st.world.civ && st.world.civ.health > 80) ? 3 : 2;
          return { done: true, win: true, stars, msg: `Hành Tinh Tam Thể sống sót xuất sắc qua ${st.goalSec}s trong hệ sao đôi!` };
        }
        return { done: false, pct: (t / st.goalSec) * 100, text: `Sinh tồn: ${t.toFixed(1)} / ${st.goalSec}s · Khoảng cách tâm: ${dAU.toFixed(2)} AU (giữ < 3.8 AU; dùng ✋ Kéo Thả hoặc ❄️ Tia Đóng Băng nếu quá nóng!)` };
      }
    }
  ];

  function renderModal() {
    const list = $('mis-list');
    list.textContent = '';
    MISSIONS.forEach(m => {
      const st = scores[m.id] || 0;
      const starStr = '★'.repeat(st) + '☆'.repeat(3 - st);
      const card = document.createElement('div');
      card.className = 'mis-card';
      card.innerHTML = `<div><div class="m-title">${m.title} <span class="mis-stars">${starStr}</span></div><div class="m-desc">${m.desc}</div></div>
        <button class="btn btn-primary" style="flex:0 0 auto">▶ Chơi</button>`;
      card.querySelector('button').addEventListener('click', () => startMission(m.id));
      list.appendChild(card);
    });
  }

  function startMission(id) {
    const m = MISSIONS.find(x => x.id === id);
    if (!m) return;
    modal.classList.remove('show');
    active = null; // tránh trigger before load hook xóa nhầm
    const st = m.setup();
    if (!st) return;
    active = { m, st }; elapsed = 0;
    $('mh-title').textContent = m.title;
    hud.classList.add('show');
    showToast(`🏆 Bắt đầu nhiệm vụ: ${m.title}`);
  }

  function stopMission() {
    active = null;
    hud.classList.remove('show');
  }

  btnMis.addEventListener('click', () => { renderModal(); modal.classList.add('show'); });
  $('mis-close').addEventListener('click', () => modal.classList.remove('show'));
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) modal.classList.remove('show'); });
  $('mh-quit').addEventListener('click', stopMission);
  $('mh-retry').addEventListener('click', () => { if (active) startMission(active.m.id); });

  HOOKS.on('planet-shattered', () => { if (active && active.m.id === 'demolition') demoCount++; });
  HOOKS.on('impact-done', (ev) => { if (active && active.m.id === 'demolition' && ev && !ev.survives) demoCount++; });

  let _lastT = performance.now();
  HOOKS.step('missions', () => {
    const now = performance.now(), dtReal = Math.min(0.05, (now - _lastT) / 1000);
    _lastT = now;
    if (!active || isPaused) return;
    elapsed += dtReal;
    const res = active.m.check(active.st, elapsed);
    if (!res) return;
    if (res.done) {
      const m = active.m;
      if (res.win) {
        const s = Math.max(1, Math.min(3, res.stars || 2));
        if (s > (scores[m.id] || 0)) { scores[m.id] = s; saveScores(); }
        $('mh-obj').innerHTML = `<span style="color:#34d399;font-weight:600">✅ THẮNG (${'★'.repeat(s)}${'☆'.repeat(3 - s)}): ${res.msg}</span>`;
        $('mis-prog-fill').style.width = '100%';
        showToast(`🏆 HOÀN THÀNH ${m.title} (${'★'.repeat(s)})!`);
        HOOKS.emit('mission-win', { id: m.id, stars: s });
      } else {
        $('mh-obj').innerHTML = `<span style="color:#f87171;font-weight:600">❌ THẤT BẠI: ${res.msg}</span>`;
        showToast(`❌ Thất bại: ${res.msg}`);
        HOOKS.emit('mission-fail', { id: m.id });
      }
      active = null;
    } else {
      $('mh-obj').textContent = res.text;
      $('mis-prog-fill').style.width = `${Math.max(0, Math.min(100, res.pct || 0))}%`;
    }
  }, 42);

  window.MISSIONS = { start: startMission, stop: stopMission, open: () => { renderModal(); modal.classList.add('show'); }, get scores() { return scores; } };
})();
