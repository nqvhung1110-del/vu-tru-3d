// ==================== SỬA VẬT LÝ: KÉO DÃN KHI RƠI VÀO HỐ ĐEN · THIÊN HÀ HÚT SAO · MẶT TRỜI TỰ DO ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const isBH = (b) => b.kind === 'blackhole' || b.kind === 'quasar';

  // ---------- 1. "Spaghetti hóa": vật chạm vùng bắt của hố đen không còn biến mất kèm vụ nổ ----------
  // Trước đây collision được kiểm tra theo bán kính HIỂN THỊ của hố đen (≥ 4,8 đơn vị) nên vật bị nuốt trước khi thủy triều kịp tác dụng.
  // Giờ vật được kéo dãn dọc phương hướng tâm (tỉ lệ ×11), xoáy vào, rồi vỡ thành dòng mảnh vỡ rơi theo hấp dẫn thật (spawnTidalDebris),
  // khối lượng được cộng dần vào hố đen khi từng mảnh chạm chân trời.
  const _cc = collisionCounts;
  collisionCounts = function (a, b) { return (a._infall || b._infall) ? false : _cc(a, b); };
  const _rc = resolveCollision;
  resolveCollision = function (bi, bj) {
    const big = bi.solarMass >= bj.solarMass ? bi : bj, small = big === bi ? bj : bi;
    const on = $('chk-spaghetti') && $('chk-spaghetti').checked;
    if (on && isBH(big) && !isBH(small) && small.kind !== 'galaxy' && big.kind !== 'galaxy') { startInfall(small, big); return; }
    _rc(bi, bj);
  };
  // đường xé do ứng suất Roche cũng dùng kéo dãn (trước đây xoá vật ngay kèm sóng nổ)
  const compact = (b) => isBH(b) || b.kind === 'neutron' || b.kind === 'magnetar';
  const _tp = isTidalPrimary;
  isTidalPrimary = function (v, p) { return v._infall ? false : _tp(v, p); };
  const _shred = shredPlanet;
  shredPlanet = function (victim, mode, attractor) {
    if (victim && victim._infall) return;
    const on = $('chk-spaghetti') && $('chk-spaghetti').checked;
    if (on && mode === 'tidal' && victim && attractor && compact(attractor)) { startInfall(victim, attractor); return; }
    _shred(victim, mode, attractor);
  };
  function startInfall(small, big) {
    const p0 = new THREE.Vector3().subVectors(small.pos, big.pos);
    if (p0.lengthSq() < 1e-6) p0.set(1, 0, 0);
    const len0 = p0.length(), lenEnd = Math.max(big.radius * 1.15, big.radius + 1.5);
    small._infall = { big, t: 0, dur: 2.0 + Math.min(2.2, small.radius * 0.06), p0, len0: Math.max(len0, lenEnd * 1.05), lenEnd, dir: (Math.random() < 0.5 ? -1 : 1) };
    small.isPinned = true; small.parentBody = null; small.isBeingDragged = false;
    showToast(`🌀 ${small.name} đang bị lực thủy triều của ${big.name} kéo dãn…`);
  }
  function updateInfalls(dt) {
    for (const b of bodies.slice()) {
      const f = b._infall; if (!f) continue;
      if (!bodies.includes(f.big)) { delete b._infall; b.isPinned = false; b.group.scale.setScalar(b.radius / b.baseRadius); continue; }
      if (!isPaused) f.t += Math.min(dt, 0.05);
      const u = Math.min(1, f.t / f.dur), ue = Math.pow(u, 1.6);
      const len = f.len0 * (1 - ue) + f.lenEnd * ue, th = f.dir * 2.6 * u * u, c = Math.cos(th), s = Math.sin(th);
      const v = new THREE.Vector3(f.p0.x * c - f.p0.z * s, f.p0.y * (1 - u), f.p0.x * s + f.p0.z * c).normalize().multiplyScalar(len);
      b.pos.copy(f.big.pos).add(v); b.vel.copy(f.big.vel); b.group.position.copy(b.pos);
      b.group.lookAt(f.big.pos);
      const base = b.radius / b.baseRadius, st = 1 + 10 * u * u, sq = 1 / Math.sqrt(st), g = Math.max(0.3, 1 - 0.6 * u);
      b.group.scale.set(base * sq * g, base * sq * g, base * st * g);
      b.tidalStress = 0.5; b.tidalAttractor = f.big;                     // bật dòng vật chất bồi tụ có sẵn + chặn xoay tự quay làm lệch trục kéo dãn
      const dm = f.big.group.userData.diskMat; if (dm) dm.uniforms.uFlareBoost.value = Math.max(dm.uniforms.uFlareBoost.value, 0.9 * u);
      if (u >= 1) finishInfall(b, f);
    }
  }
  function finishInfall(b, f) {
    const big = f.big;
    const info = { pos: b.pos.clone(), vel: computeCircularOrbitVelocity(b.pos, big).multiplyScalar(0.7), radius: Math.max(b.radius, 1.5), solarMass: b.solarMass, color: (b.cfg && b.cfg.color) || '#94a3b8' };
    const name = b.name;
    removeBody(b);
    spawnTidalDebris(info, big, 190);
    showToast(`🌊 ${name} bị xé thành dòng mảnh vỡ và rơi xoáy vào ${big.name}`);
  }

  // ---------- 2. Thiên hà tác dụng lên sao / hành tinh ----------
  // Trước đây nbAccel bỏ qua mọi cặp (thiên hà, vật không phải thiên hà) nên thiên hà "vô hình" với Mặt Trời.
  // Khối lượng thật 10¹² M☉ ở cách vài trăm đơn vị cảnh sẽ nghiền nát mọi quỹ đạo ngay lập tức, vì cảnh này nén kích thước thiên hà xuống cỡ vài chục AU.
  // Nên lực tác dụng lên vật nhỏ dùng khối lượng hiệu dụng M_eff = 10⁻¹⁰ · M_thiên hà và làm mềm Plummer theo bán kính hiển thị.
  const GAL_K = 1e-10, GAL_SOFT = 0.35;
  const galOn = () => $('chk-gal-pull') && $('chk-gal-pull').checked;
  const _nbAccel = nbAccel;
  nbAccel = function (G) {
    _nbAccel(G);
    if (!galOn()) return;
    const { n, x, m, a, dyn, gal, rad } = nb;
    for (let j = 0; j < n; j++) {
      if (!gal[j]) continue;
      const l = j * 3, eps2 = Math.pow(GAL_SOFT * rad[j], 2), me = m[j] * GAL_K;
      for (let i = 0; i < n; i++) {
        if (gal[i] || !dyn[i]) continue;
        const k = i * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], r2 = dx * dx + dy * dy + dz * dz + eps2, s = G * me / (r2 * Math.sqrt(r2));
        a[k] += dx * s; a[k + 1] += dy * s; a[k + 2] += dz * s;
      }
    }
  };
  const _nbEnergy = nbEnergy;
  nbEnergy = function (G) {
    const r = _nbEnergy(G); if (!galOn()) return r;
    const { n, x, m, dyn, gal, rad } = nb; let pe = 0;
    for (let j = 0; j < n; j++) if (gal[j]) for (let i = 0; i < n; i++) {
      if (gal[i] || !dyn[i]) continue;
      const k = i * 3, l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2];
      pe -= G * m[i] * m[j] * GAL_K / Math.sqrt(dx * dx + dy * dy + dz * dz + Math.pow(GAL_SOFT * rad[j], 2));
    }
    return { e: r.e + pe, scale: r.scale + Math.abs(pe) };
  };
  const _nbTimestep = nbTimestep;
  nbTimestep = function (G) {
    let h = _nbTimestep(G); if (!galOn()) return h;
    const { n, x, v, m, dyn, gal, rad } = nb;
    for (let j = 0; j < n; j++) if (gal[j]) for (let i = 0; i < n; i++) {
      if (gal[i] || !dyn[i]) continue;
      const k = i * 3, l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], r2 = dx * dx + dy * dy + dz * dz + Math.pow(GAL_SOFT * rad[j], 2);
      const t2 = r2 * Math.sqrt(r2) / (G * m[j] * GAL_K), vv = v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2];
      h = Math.min(h, 0.05 * Math.sqrt(vv > 0 ? Math.min(t2, r2 / vv) : t2));
    }
    return h;
  };

  // ---------- 3. Mặt Trời tự do (bỏ ghim) ----------
  // Mặt Trời trong kịch bản gốc bị ghim cứng nên không thể bị hố đen / thiên hà kéo đi. Bỏ ghim và triệt tiêu động lượng tổng để hệ không tự trôi.
  function applySunFree(free, zeroMomentum) {
    const stars = bodies.filter(b => b.kind === 'star' && b.cfg && b.cfg.isPinned);
    for (const s of stars) s.isPinned = !free;
    if (free && zeroMomentum && stars.length === 1) {
      const s = stars[0], P = new THREE.Vector3();
      for (const b of bodies) if (b.kind !== 'galaxy' && !b._rails && !b.parentBody) P.addScaledVector(b.vel, b.solarMass);
      s.vel.addScaledVector(P, -1 / s.solarMass);
    }
    nbResetBaseline(true);
    if (selectedBody) syncInspectorInputs(selectedBody);
  }
  $('chk-sun-free').addEventListener('change', (e) => { applySunFree(e.target.checked, true); showToast(e.target.checked ? '☀️ Mặt Trời tự do: bị hố đen/thiên hà kéo đi theo hấp dẫn thật' : '📌 Mặt Trời bị ghim đứng yên'); });

  const _step = stepPhysics;
  stepPhysics = function (dt) { _step(dt); updateInfalls(dt); };
  const _load = loadScenario;
  loadScenario = function (name) { _load(name); if (name !== 'merger' && name !== 'gwmerger' && $('chk-sun-free').checked) applySunFree(true, true); };
  if ($('chk-sun-free').checked) applySunFree(true, true);

  // animate() trước đây được gọi ở cuối 17-textures-save.js, trước khi các module sau nạp xong (gây lỗi 'simEpochMs is not defined' ở khung hình đầu)
  animate();
})();