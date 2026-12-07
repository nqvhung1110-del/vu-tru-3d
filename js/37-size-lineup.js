// ==================== CHẾ ĐỘ XẾP HÀNG SO SÁNH KÍCH THƯỚC (SIZE LINEUP · PHÍM L) ====================
// Tạm dừng mô phỏng, xếp các thiên thể thành hàng ngang theo đường kính thật (km) để so sánh trực quan, thoát là trả nguyên trạng 100%.
(function () {
  const $ = (id) => document.getElementById(id);
  let active = false, trueRatio = true, saved = null, ordered = [];

  const css = document.createElement('style');
  css.textContent = `
    #lineup-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:66;display:none;flex-direction:column;gap:6px;
      width:min(820px,94vw);padding:10px 14px;border-radius:14px;background:rgba(6,11,24,0.94);border:1px solid rgba(56,189,248,0.5);color:#e2e8f0;font-size:12px;box-shadow:0 12px 36px rgba(0,0,0,0.65)}
    #lineup-bar.show{display:flex}
    #lineup-bar .lu-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    #lineup-bar .lu-chips{display:flex;gap:5px;overflow-x:auto;padding:2px 0}
    #lineup-bar .lu-chip{flex:0 0 auto;background:rgba(15,23,42,0.9);border:1px solid rgba(148,163,184,0.28);border-radius:8px;padding:4px 8px;color:#cbd5e1;font-size:11px;cursor:pointer;text-align:left;transition:border-color .15s}
    #lineup-bar .lu-chip:hover{border-color:#38bdf8;color:#fff}
    #lineup-bar .lu-chip b{color:#7dd3fc;display:block}
  `;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.id = 'lineup-bar';
  bar.innerHTML = `
    <div class="lu-head">
      <span><b style="color:#7dd3fc">📏 So Sánh Kích Thước</b> · <span id="lu-mode-desc" style="color:#94a3b8">Tỉ lệ đường kính THẬT (1:1 theo km)</span></span>
      <div style="display:flex;gap:6px">
        <button class="btn active" id="lu-true">🔬 Tỉ lệ 1:1</button>
        <button class="btn" id="lu-compact">👁 Nén dễ nhìn</button>
        <button class="btn btn-warn" id="lu-exit">✕ Thoát (Esc)</button>
      </div>
    </div>
    <div class="lu-chips" id="lu-chips"></div>
  `;
  document.body.appendChild(bar);

  const btn = document.createElement('button');
  btn.className = 'btn'; btn.id = 'btn-lineup';
  btn.textContent = '📏'; btn.title = 'Xếp hàng so sánh kích thước thiên thể (phím L)';
  btn.setAttribute('aria-label', 'So sánh kích thước thiên thể');
  const scaleBtn = $('btn-scale');
  if (scaleBtn) scaleBtn.insertAdjacentElement('afterend', btn);

  function layoutBodies() {
    const list = bodies.filter(b => b.kind !== 'galaxy');
    if (!list.length) return;
    ordered = [...list].sort((a, b) => (b.radiusKm || 1) - (a.radiusKm || 1));
    const maxKm = Math.max(1, ordered[0].radiusKm || 1);
    const maxVis = 34;

    // Tính bán kính hiển thị cho từng thiên thể
    const radii = ordered.map(b => {
      const km = Math.max(0.5, b.radiusKm || 1);
      if (trueRatio) {
        // Đúng tỉ lệ km tuyệt đối so với vật lớn nhất (có sàn 0.04 để vẫn bấm/zoom tới được vật cực nhỏ)
        return Math.max(0.04, (km / maxKm) * maxVis);
      }
      // Nén lũy thừa 0.32 để mọi thiên thể (từ Mặt Trăng tới Mặt Trời) cùng rõ trong 1 khung hình
      return Math.max(0.9, Math.pow(km / maxKm, 0.32) * 26);
    });

    // Đặt nối tiếp dọc trục X với khe hở tỷ lệ
    let cursorX = 0;
    const xs = [];
    for (let i = 0; i < ordered.length; i++) {
      const r = radii[i];
      if (i > 0) cursorX += radii[i - 1] + r + Math.max(1.2, Math.min(8, (radii[i - 1] + r) * 0.25));
      xs.push(cursorX);
    }
    const midX = cursorX * 0.5;
    for (let i = 0; i < ordered.length; i++) {
      const b = ordered[i], r = radii[i];
      b.pos.set(xs[i] - midX, 0, 0);
      b.group.position.copy(b.pos);
      b.radius = r;
      b.group.scale.setScalar(r / b.baseRadius);
      if (b.trailLine) b.trailLine.visible = false;
    }

    // Đặt camera bao quát hàng
    const span = Math.max(30, cursorX + radii[0] + radii[radii.length - 1]);
    camera.position.set(0, span * 0.16, span * 0.82);
    controls.target.set(0, 0, 0);
    cameraFlyGoal = null;

    // Tạo danh sách chip bấm để bay cận cảnh từng vật
    const chips = $('lu-chips');
    chips.textContent = '';
    ordered.forEach((b) => {
      const c = document.createElement('button');
      c.className = 'lu-chip';
      const re = (b.radiusKm / 6371);
      const ratioStr = re >= 100 ? `×${Math.round(re).toLocaleString('vi-VN')} R⊕` : re >= 1 ? `×${re.toFixed(2)} R⊕` : `×${re.toFixed(3)} R⊕`;
      c.innerHTML = `<b>${b.name}</b>Ø ${formatRadiusDisplay(b.radiusKm * 2)} · ${ratioStr}`;
      c.addEventListener('click', () => {
        selectBody(b);
        const dist = Math.max(0.25, b.radius * 4.2);
        cameraFlyGoal = { body: b, offset: new THREE.Vector3(0, b.radius * 0.35, dist) };
      });
      chips.appendChild(c);
    });
    $('lu-true').classList.toggle('active', trueRatio);
    $('lu-compact').classList.toggle('active', !trueRatio);
    $('lu-mode-desc').textContent = trueRatio ? 'Tỉ lệ đường kính THẬT (1:1 theo km) — bấm thẻ bên dưới để zoom cận cảnh vật nhỏ' : 'Tỉ lệ nén gọn (xem chung toàn hàng, hiển thị đường kính thật bên dưới)';
  }

  function enter() {
    if (active) return;
    if ((typeof merger !== 'undefined' && merger) || (window.MW && MW.state)) {
      showToast('Chế độ này không có thiên thể rời để xếp hàng so sánh');
      return;
    }
    const list = bodies.filter(b => b.kind !== 'galaxy');
    if (list.length < 2) { showToast('Cần ít nhất 2 thiên thể để so sánh kích thước'); return; }
    if (window.SURFACE_VIEW && SURFACE_VIEW.active) SURFACE_VIEW.exit();

    saved = {
      paused: isPaused,
      camPos: camera.position.clone(),
      camTarget: controls.target.clone(),
      gridVis: spacetimeMesh.visible,
      orbitsVis: staticLines.map(l => l.visible),
      bodies: bodies.map(b => ({
        b, pos: b.pos.clone(), vel: b.vel.clone(), radius: b.radius,
        scale: b.group.scale.clone(), pinned: b.isPinned, parent: b.parentBody
      }))
    };

    isPaused = true;
    const bp = $('btn-pause');
    if (bp) { bp.classList.add('active'); bp.textContent = '▶ Tiếp tục'; }
    spacetimeMesh.visible = false;
    staticLines.forEach(l => { l.visible = false; });

    active = true;
    btn.classList.add('active');
    bar.classList.add('show');
    layoutBodies();
    showToast('📏 Đã xếp hàng so sánh kích thước — bấm thẻ thiên thể để bay tới, bấm Esc để trả lại vũ trụ');
  }

  function exit() {
    if (!active) return;
    active = false;
    btn.classList.remove('active');
    bar.classList.remove('show');
    cameraFlyGoal = null;
    if (saved) {
      for (const s of saved.bodies) {
        if (!bodies.includes(s.b)) continue;
        s.b.pos.copy(s.pos); s.b.vel.copy(s.vel);
        s.b.radius = s.radius; s.b.group.position.copy(s.pos);
        s.b.group.scale.copy(s.scale);
        s.b.isPinned = s.pinned; s.b.parentBody = s.parent;
      }
      spacetimeMesh.visible = saved.gridVis;
      staticLines.forEach((l, i) => { if (saved.orbitsVis[i] !== undefined) l.visible = saved.orbitsVis[i]; });
      camera.position.copy(saved.camPos); controls.target.copy(saved.camTarget);
      isPaused = saved.paused;
      const bp = $('btn-pause');
      if (bp) { bp.classList.toggle('active', isPaused); bp.textContent = isPaused ? '▶ Tiếp tục' : '⏸ Dừng'; }
      saved = null;
    }
    showToast('Đã khôi phục nguyên trạng quỹ đạo vũ trụ');
  }

  btn.addEventListener('click', () => { btn.blur(); active ? exit() : enter(); });
  $('lu-true').addEventListener('click', () => { trueRatio = true; if (active) layoutBodies(); });
  $('lu-compact').addEventListener('click', () => { trueRatio = false; if (active) layoutBodies(); });
  $('lu-exit').addEventListener('click', exit);

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (/INPUT|SELECT|TEXTAREA/.test(t.tagName) || t.isContentEditable)) return;
    if (active && e.key === 'Escape') { e.preventDefault(); exit(); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'l' || e.key === 'L')) { active ? exit() : enter(); }
  });

  // Nếu đổi cảnh thì tự thoát sạch
  HOOKS.load('size-lineup', { before() { if (active) { active = false; saved = null; btn.classList.remove('active'); bar.classList.remove('show'); } } }, 37);

  window.LINEUP = { enter, exit, toggle: () => active ? exit() : enter(), get active() { return active; } };
})();
