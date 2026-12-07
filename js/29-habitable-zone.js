// ==================== VÙNG SỐNG ĐƯỢC (HZ) & SO SÁNH HÀNH TINH ====================
// Biên HZ theo Kopparapu et al. 2013 (hành tinh 1 M⊕), dòng thông lượng S_eff = S + aT + bT² + cT³ + dT⁴, T = Teff − 5780 K, khoảng cách d = √(L/S_eff) AU.
//   bảo thủ: runaway greenhouse (trong) → maximum greenhouse (ngoài); mở rộng: recent Venus (trong) → early Mars (ngoài).
// Công thức chỉ đúng cho 2600 K ≤ Teff ≤ 7200 K (ngoài đó dùng giá trị cận và ghi cảnh báo). Bỏ qua: tự quay đồng bộ, mây, độ lệch tâm quỹ đạo, khối lượng hành tinh khác 1 M⊕.
// <hz>
const HZ_COEF = {
  recentVenus: [1.7753, 1.4316e-4, 2.9875e-9, -7.5702e-12, -1.1635e-15],
  runaway: [1.0512, 1.3242e-4, 1.5418e-8, -7.9895e-12, -1.8328e-15],
  maxGreenhouse: [0.3438, 5.8942e-5, 1.6558e-9, -3.0045e-12, -5.2983e-16],
  earlyMars: [0.3179, 5.4513e-5, 1.5313e-9, -2.7786e-12, -4.8997e-16]
};
function hzBounds(L, Teff) {
  const T = Math.min(7200, Math.max(2600, Teff)) - 5780, out = { inRange: Teff >= 2600 && Teff <= 7200 };
  for (const k in HZ_COEF) { const [S, a, b, c, d] = HZ_COEF[k], Seff = S + a * T + b * T * T + c * T * T * T + d * T * T * T * T; out[k] = Math.sqrt(Math.max(1e-12, L) / Seff); }
  return out;
}
function hzClassify(d, hz) {
  return d < hz.recentVenus ? 'hot' : d < hz.runaway ? 'inner-edge' : d <= hz.maxGreenhouse ? 'hz' : d <= hz.earlyMars ? 'outer-edge' : 'cold';
}
// </hz>

(function () {
  const $ = (id) => document.getElementById(id);
  const SI = { G: 6.674e-11, MSUN: 1.98847e30 };
  const LABEL = { hot: ['Quá nóng', '#f87171'], 'inner-edge': ['Rìa trong (mở rộng)', '#fbbf24'], hz: ['Vùng sống được', '#34d399'], 'outer-edge': ['Rìa ngoài (mở rộng)', '#a3e635'], cold: ['Quá lạnh', '#60a5fa'] };
  const rings = new Map();                                   // sao -> { opt, con, L, T }

  function makeRing(r0, r1, color, opacity) {
    const g = new THREE.RingGeometry(Math.max(0.01, r0), Math.max(r0 + 0.01, r1), 192, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.renderOrder = 2; m.frustumCulled = false; return m;
  }
  function disposeRing(r) { for (const m of [r.opt, r.con]) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
  function stars() { return bodies.filter(b => b.kind === 'star'); }

  function updateRings() {
    const on = $('chk-hz') && $('chk-hz').checked;
    for (const [s, r] of rings) if (!bodies.includes(s)) { disposeRing(r); rings.delete(s); }
    for (const s of stars()) {
      const L = s.luminosity || 1, T = s.baseTempK || 5778;
      let r = rings.get(s);
      if (!r || Math.abs(r.L / L - 1) > 0.005 || Math.abs(r.T - T) > 5) {
        if (r) disposeRing(r);
        const hz = hzBounds(L, T), u = AU_UNITS;
        r = { opt: makeRing(hz.recentVenus * u, hz.earlyMars * u, 0x34d399, 0.07), con: makeRing(hz.runaway * u, hz.maxGreenhouse * u, 0x34d399, 0.2), L, T, hz };
        scene.add(r.opt, r.con); rings.set(s, r);
      }
      r.opt.visible = r.con.visible = on;
      r.opt.position.copy(s.pos); r.con.position.copy(s.pos);
    }
  }

  // ---------- giao diện ----------
  const css = document.createElement('style');
  css.textContent = `#hz-panel{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:30;width:min(680px,calc(100vw - 32px));max-height:42vh;overflow:auto;background:rgba(8,13,26,.94);border:1px solid #1e3a5f;border-radius:12px;padding:12px 14px;color:#e2e8f0;font-size:12px;display:none}
    #hz-panel.show{display:block} #hz-panel table{width:100%;border-collapse:collapse;margin-top:6px} #hz-panel td,#hz-panel th{padding:3px 6px;border-bottom:1px solid #16263f;text-align:right;white-space:nowrap} #hz-panel td:first-child,#hz-panel th:first-child{text-align:left}
    #hz-panel .x{float:right;cursor:pointer} #hz-panel .note{color:#94a3b8;margin-top:6px}`;
  document.head.appendChild(css);
  const panel = document.createElement('div'); panel.id = 'hz-panel';
  panel.innerHTML = '<span class="x" id="hz-close">✕</span><b>🌿 Vùng sống được & so sánh hành tinh</b><label style="display:block;margin-top:6px"><input type="checkbox" id="chk-hz" checked> Vẽ vành HZ (đậm: bảo thủ · nhạt: mở rộng)</label><div id="hz-body"></div>';
  document.body.appendChild(panel);
  const btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'btn-hz'; btn.style.cssText = 'width:100%;margin-top:8px'; btn.textContent = '🌿 Vùng sống được';
  const hint = $('mode-hint'); hint.parentNode.insertBefore(btn, hint.nextSibling);
  let open = false;                                          // vành chỉ hiện khi bảng đang mở
  const toggle = (v) => { open = v; panel.classList.toggle('show', v); refresh(); };
  btn.addEventListener('click', () => toggle(!open));
  $('hz-close').addEventListener('click', () => toggle(false));

  const esc = (s) => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  function refresh() {
    if (!open) return;
    const ss = stars();
    if (!ss.length) { $('hz-body').innerHTML = '<div class="note">Cảnh này không có sao.</div>'; return; }
    let html = '', warn = false;
    for (const s of ss.slice(0, 4)) {
      const hz = hzBounds(s.luminosity || 1, s.baseTempK || 5778); warn = warn || !hz.inRange;
      html += `<div style="margin-top:6px">⭐ ${esc(s.name)}: L = ${(s.luminosity || 1).toPrecision(3)} L☉ · HZ bảo thủ <b>${hz.runaway.toFixed(2)}–${hz.maxGreenhouse.toFixed(2)} AU</b> · mở rộng ${hz.recentVenus.toFixed(2)}–${hz.earlyMars.toFixed(2)} AU${hz.inRange ? '' : ' ⚠'}</div>`;
    }
    const rows = bodies.filter(b => b.kind === 'planet').map(p => {
      let s = null, best = -1;
      for (const o of ss) { const f = (o.luminosity || 1) / Math.max(1e-6, p.pos.distanceToSquared(o.pos)); if (f > best) { best = f; s = o; } }
      const d = p.pos.distanceTo(s.pos) / AU_UNITS, cls = hzClassify(d, hzBounds(s.luminosity || 1, s.baseTempK || 5778));
      const Tnow = computeBodyTemperatureK(p);
      const heated = (p.impactHeatK || 0) > 140 && Tnow > 373.15;
      const c = heated ? ['🔥 Nung nóng (va chạm)', '#fb923c'] : LABEL[cls];
      const m = p.solarMass * EARTH_PER_SUN, R = p.radiusKm / 6371, g = SI.G * p.solarMass * SI.MSUN / Math.pow(p.radiusKm * 1000, 2);
      return { d, html: `<tr><td>${esc(p.name)}</td><td>${d.toFixed(2)}</td><td style="color:${c[1]}">${c[0]}</td><td>${Math.round(Tnow - 273.15)} °C</td><td>${m.toPrecision(3)}</td><td>${R.toFixed(2)}</td><td>${g.toFixed(1)}</td></tr>` };
    }).sort((a, b) => a.d - b.d);
    html += rows.length ? `<table><tr><th>Hành tinh</th><th>AU</th><th>Vùng</th><th>Nhiệt độ*</th><th>M⊕</th><th>R⊕</th><th>g (m/s²)</th></tr>${rows.map(r => r.html).join('')}</table>` : '<div class="note">Chưa có hành tinh.</div>';
    html += `<div class="note">Biên theo Kopparapu và cs. 2013. *Nhiệt độ là xấp xỉ riêng của app. Nằm trong HZ không bảo đảm có sự sống.${warn ? ' ⚠ Sao ngoài khoảng 2600–7200 K: biên chỉ là ước lượng.' : ''}</div>`;
    $('hz-body').innerHTML = html;
  }
  let last = 0;
  (function tick(now) {
    if (open || rings.size) updateRings();
    if (!open) for (const r of rings.values()) r.opt.visible = r.con.visible = false;
    if (open && now - last > 500) { last = now; refresh(); }
    requestAnimationFrame(tick);
  })(0);
  $('chk-hz').addEventListener('change', updateRings);
  window.HZ = { rings, update: updateRings, open: toggle };
})();
