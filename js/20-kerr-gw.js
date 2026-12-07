// ==================== HỐ ĐEN QUAY (KERR) & SÓNG HẤP DẪN (mục 6) ====================
// Phần Kerr:  mỗi hố đen có spin a* = Jc/(GM²) ∈ [0, 0.998]. Bộ dò tia (shader trong 01-core-render.js) tích phân trắc địa null
//             Kerr thật trong toạ độ Kerr–Schild => bóng đen méo chữ D, ISCO co lại, đĩa sáng lệch theo Doppler + kéo lê hệ quy chiếu.
// Phần sóng:  kịch bản "Sáp nhập hai hố đen" dùng đơn vị hình học GM/c² = 1 (G = c = 1):
//             • kỳ hợp (inspiral): công thức Peters 1964 bậc tứ cực  a(τ) = (256/5 · η · τ)^¼ ,  Φ_GW = −2 (τ / 5ℳ)^⅜
//             • hợp nhất + ringdown: khối lượng/spin cuối theo công thức khớp số trị (Barausse–Rezzolla; Buonanno–Kidder–Lehner),
//               tần số & hệ số tắt dần QNM l=m=2 theo bảng khớp của Berti–Cardoso–Will 2006. Tần số được làm liên tục tại điểm hợp nhất.
// Đây là mô hình xấp xỉ giải tích (không phải thuyết tương đối số), đủ để mô phỏng đúng thang thời gian, tần số và biên độ.
(function () {
  const $ = (id) => document.getElementById(id);
  const TSUN = 4.925491e-6;             // GM☉/c³  (giây)
  const KM_PER_MSUN_GEO = 1.476625;     // GM☉/c²  (km)
  const D_MPC = 410, D_METERS = D_MPC * 3.0857e22;

  // ---------- 1. spin mặc định & lớp bọc addBody ----------
  const SPIN_BY_NAME = [[/Sagittarius/i, 0.9], [/TON 618/i, 0.7], [/M87/i, 0.9], [/Cygnus/i, 0.95]];
  const spinFor = (name) => { const h = SPIN_BY_NAME.find(([re]) => re.test(name || '')); return h ? h[1] : 0.5; };
  HOOKS.bodyAdd('kerr-gw', {
    after(b, cfg) {
      if (!b) return;
      b.spin = (b.kind === 'blackhole' || b.kind === 'quasar') ? Math.max(0, Math.min(0.998, cfg && cfg.spin !== undefined ? cfg.spin : spinFor(cfg && cfg.name))) : 0;
      b.noDisk = !!(cfg && cfg.noDisk); b._gw = !!(cfg && cfg._gw);
    }
  }, 20);

  // ---------- 2. bảng thông số Kerr trong bảng kiểm tra ----------
  function iscoOf(a) { const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1); return 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)); }
  function kerrStats(b) {
    const a = b.spin || 0, M = b.solarMass, gm = KM_PER_MSUN_GEO * M, rp = 1 + Math.sqrt(1 - a * a), ri = iscoOf(a);
    const eff = 1 - Math.sqrt(1 - 2 / (3 * ri)), frac = 1 - Math.sqrt(rp / 2), omH = a / (2 * rp) / (TSUN * M);
    return [
      `Chân trời r₊ = ${formatRadiusDisplay(rp * gm)} (${(rp / 2).toFixed(3)} rₛ)`,
      `Ergosphere (xích đạo) = ${formatRadiusDisplay(2 * gm)} · hai cực chạm r₊`,
      `ISCO thuận chiều = ${ri.toFixed(2)} GM/c² = ${formatRadiusDisplay(ri * gm)} (Schwarzschild: 6)`,
      `Hiệu suất bồi tụ η = ${(eff * 100).toFixed(1)}% (a* = 0: 5,7%)`,
      `Năng lượng quay chiết được = ${(frac * 100).toFixed(1)}% khối lượng (${formatPhysicalNumber(M * frac)} M☉c²)`,
      `Tốc độ góc chân trời Ω_H = ${omH.toExponential(2)} rad/s`
    ];
  }
  function refreshKerrBox(b) {
    const box = $('kerr-box'); if (!box) return;
    const isBH = b && (b.kind === 'blackhole' || b.kind === 'quasar');
    box.style.display = isBH ? 'block' : 'none'; if (!isBH) return;
    $('kerr-a').value = b.spin || 0; $('kerr-a-v').textContent = (b.spin || 0).toFixed(3);
    $('kerr-stats').innerHTML = kerrStats(b).map(s => `<div>${s}</div>`).join('');
    $('kerr-a').disabled = !!b._gw;
  }
  HOOKS.inspectorSync('kerr-gw', refreshKerrBox, 20);
  $('kerr-a').addEventListener('input', (e) => { if (!selectedBody) return; selectedBody.spin = parseFloat(e.target.value); refreshKerrBox(selectedBody); });
  document.querySelectorAll('#bh-real-presets button').forEach(btn => btn.addEventListener('click', () => {
    if (!selectedBody) return; selectedBody.spin = spinFor(btn.dataset.bhname); refreshKerrBox(selectedBody);
  }));

  // ---------- 3. lưới không-thời gian: thêm gợn sóng hấp dẫn ----------
  const GLSL_GW = `
    uniform vec4 uGW, uGW2, uGW3;   // (cx, cz, t, bật) · (η, τ₀, t_hợp nhất, a_m) · (ω_rd, τ_tắt, K, c cảnh/M)
    float gwPhi(float tau, float eta){ return -2.0 * pow(tau / (5.0 * pow(eta, 0.6)), 0.625); }
    float gwDisp(vec2 xz){
      if (uGW.w < 0.5) return 0.0;
      float r = length(xz - uGW.xy), tr = uGW.z - r / uGW3.w;
      if (tr <= 0.0) return 0.0;
      float eta = uGW2.x, h;
      if (tr < uGW2.z) { float tau = uGW2.y - tr; h = eta / pow(51.2 * eta * tau, 0.25) * cos(gwPhi(tau, eta)); }
      else { float dt = tr - uGW2.z, tm = pow(uGW2.w, 4.0) / (51.2 * eta); h = eta / uGW2.w * exp(-dt / uGW3.y) * cos(uGW3.x * dt + gwPhi(tm, eta)); }
      h *= smoothstep(0.0, 60.0, tr);
      return clamp(uGW3.z * h * sqrt(40.0 / (40.0 + r)), -24.0, 24.0);
    }`;
  (function patchGrid() {
    const m = spacetimeMesh.material; let vs = m.vertexShader; if (vs.includes('gwDisp')) return;
    vs = vs.replace('uniform int uWellCount;', 'uniform int uWellCount;').replace('void main() {', GLSL_GW + '\nvoid main() {')
      .replace('wp.y -= totalDip;', 'float gwd = gwDisp(wp.xz);\n wp.y -= totalDip; wp.y += gwd;')
      .replace('vCurvature = totalDip;', 'vCurvature = totalDip + abs(gwd) * 2.2;');
    m.uniforms.uGW = { value: new THREE.Vector4(0, 0, 0, 0) }; m.uniforms.uGW2 = { value: new THREE.Vector4(0.25, 1, 1, 2.3) }; m.uniforms.uGW3 = { value: new THREE.Vector4(0.5, 10, 110, 2.4) };
    m.vertexShader = vs; m.needsUpdate = true;
  })();
  const gwU = spacetimeMesh.material.uniforms;

  // ---------- 4. mô hình sáp nhập ----------
  const VIS = { S: 7, K: 120, C: 120, T0: 5 };   // đơn vị cảnh / (GM/c²) · biên độ lưới · tốc độ sóng (đơn vị cảnh / giây) · chu kỳ quỹ đạo đầu (giây)
  const prm = { Mt: 65, q: 0.8, a0: 11, rate: 1 };
  let gw = null;

  function derive(p) {
    const eta = p.q / ((1 + p.q) * (1 + p.q));
    const af = Math.max(0, Math.min(0.998, 2 * Math.sqrt(3) * eta - 3.871 * eta * eta + 4.028 * eta ** 3));
    const Mf = 1 - (1 - Math.sqrt(8 / 9)) * eta - 0.543 * eta * eta;
    const Q = 0.7 + 1.4187 * Math.pow(1 - af, -0.499), w = (1.5251 - 1.1568 * Math.pow(1 - af, 0.1292)) / Mf;
    const am = Math.max(2.05, Math.pow(2 / w, 2 / 3));
    const tau0 = Math.pow(p.a0, 4) / (51.2 * eta), taum = Math.pow(am, 4) / (51.2 * eta);
    const kappa = Math.pow(p.a0, -1.5) * VIS.T0 / (2 * Math.PI) / p.rate;          // giây hiển thị / (GM/c³)
    return { eta, af, Mf, Q, w, taud: 2 * Q / w, am, tau0, taum, tm: tau0 - taum, kappa, Mc: Math.pow(eta, 0.6), cM: VIS.C * kappa };
  }
  const phiGW = (d, tau) => -2 * Math.pow(tau / (5 * d.Mc), 0.625);
  function waveAt(d, tr) {                                                          // h chuẩn hoá (nhân 4·GM/(c²·D) ra biên độ thật)
    if (tr <= 0) return 0;
    const ramp = Math.min(1, tr / 60), s = ramp * ramp * (3 - 2 * ramp);
    if (tr < d.tm) { const tau = d.tau0 - tr; return s * d.eta / Math.pow(51.2 * d.eta * tau, 0.25) * Math.cos(phiGW(d, tau)); }
    const dt = tr - d.tm; return s * d.eta / d.am * Math.exp(-dt / d.taud) * Math.cos(d.w * dt + phiGW(d, d.taum));
  }
  const strain21 = (Mt) => 4 * Mt * KM_PER_MSUN_GEO * 1000 / D_METERS / 1e-21;      // 4GM/(c²D) theo đơn vị 10⁻²¹

  function startGW() {
    stopGW(true);
    const d = derive(prm), m1 = prm.Mt / (1 + prm.q), m2 = prm.Mt - m1;
    const mk = (name, m) => addBody({ name, typeLabel: 'Hố đen khối lượng sao (cặp nhị phân)', kind: 'blackhole', solarMass: m, isPinned: true, noDisk: true, _gw: true, spin: 0,
      color: '#7dd3fc', desc: 'Một trong hai hố đen đang xoáy vào nhau và phát sóng hấp dẫn. Vị trí do mô hình kỳ hợp giải tích điều khiển, không phải N-body.', x: 0, y: 0, z: 0 });
    const b1 = mk(`Hố đen A (${m1.toFixed(0)} M☉)`, m1), b2 = mk(`Hố đen B (${m2.toFixed(0)} M☉)`, m2);
    gw = { d, m1, m2, b1, b2, tM: 0, merged: false, remnant: null, lastStat: 0 };
    document.getElementById('chk-spacetime').checked = true;
    camera.position.set(0, 150, 215); controls.target.set(0, 0, 0);
    $('gw-panel').classList.add('show'); updateGW(0);
  }
  function stopGW(keepBodies) {
    if (!gw) { if (!keepBodies) $('gw-panel').classList.remove('show'); return; }
    gwU.uGW.value.w = 0;
    for (const b of [gw.b1, gw.b2, gw.remnant]) if (b && bodies.includes(b)) removeBody(b);
    gw = null; if (!keepBodies) $('gw-panel').classList.remove('show');
  }

  function placeBinary(g) {
    const d = g.d, tau = d.tau0 - g.tM, a = Math.pow(51.2 * d.eta * tau, 0.25), phi = phiGW(d, tau) / 2, S = VIS.S, Mt = prm.Mt;
    const r1 = a * (g.m2 / Mt) * S, r2 = a * (g.m1 / Mt) * S, c = Math.cos(phi), s = Math.sin(phi);
    g.b1.pos.set(-c * r1, 0, -s * r1); g.b2.pos.set(c * r2, 0, s * r2);
    const om = Math.pow(a, -1.5);                                               // chỉ để hiển thị vận tốc trong bảng thông tin
    g.b1.vel.set(0, 0, 0); g.b2.vel.set(0, 0, 0);
    for (const [b, m] of [[g.b1, g.m1], [g.b2, g.m2]]) { b.radius = 5.196 * (m / Mt) * S; b.group.scale.setScalar(b.radius / b.baseRadius); b.group.position.copy(b.pos); }
    return { a, om };
  }
  function mergeNow(g) {
    g.merged = true;
    const pos = new THREE.Vector3(0, 0, 0);
    removeBody(g.b1); removeBody(g.b2);
    const Mf = g.d.Mf * prm.Mt;
    const rem = addBody({ name: `Hố đen sau hợp nhất (${Mf.toFixed(1)} M☉)`, typeLabel: 'Hố đen Kerr tàn dư', kind: 'blackhole', solarMass: Mf, isPinned: true, noDisk: true, _gw: true, spin: g.d.af,
      color: '#7dd3fc', desc: `Hố đen cuối cùng từ vụ sáp nhập: khối lượng ${Mf.toFixed(1)} M☉, spin a* ≈ ${g.d.af.toFixed(2)}. Khoảng ${((1 - g.d.Mf) * prm.Mt).toFixed(1)} M☉c² đã bị bức xạ thành sóng hấp dẫn.`,
      x: pos.x, y: 0, z: pos.z });
    rem.radius = 5.196 * g.d.Mf * VIS.S; rem.group.scale.setScalar(rem.radius / rem.baseRadius);
    g.remnant = rem; selectBody(rem);
    spawnShockwave(pos, 0x7dd3fc, 70); spawnShockwave(pos, 0xffffff, 28);
    if (gradePass) gradePass.uniforms.uFlash.value = 0.35;
    camShake = Math.max(camShake, 0.7);
    HOOKS.emit('gw-merger', { Mf, af: g.d.af, fQnm: g.d.w / (2 * Math.PI) / (prm.Mt * TSUN), radiated: (1 - g.d.Mf) * prm.Mt });
    showToast(`🌊 Hợp nhất! Bức xạ ${((1 - g.d.Mf) * prm.Mt).toFixed(1)} M☉c² dưới dạng sóng hấp dẫn — ringdown ở ${(g.d.w / (2 * Math.PI) / (prm.Mt * TSUN)).toFixed(0)} Hz`);
  }
  function updateGW(dt) {
    const g = gw; if (!g) return;
    if (!isPaused) g.tM += Math.min(dt, 0.05) / g.d.kappa;
    if (!g.merged) { if (g.tM >= g.d.tm) mergeNow(g); else placeBinary(g); }
    else { g.remnant.radius = 5.196 * g.d.Mf * VIS.S; g.remnant.group.scale.setScalar(g.remnant.radius / g.remnant.baseRadius); }
    gwU.uGW.value.set(0, 0, g.tM, 1); gwU.uGW2.value.set(g.d.eta, g.d.tau0, g.d.tm, g.d.am); gwU.uGW3.value.set(g.d.w, g.d.taud, VIS.K, g.d.cM);
    const now = performance.now(); if (now - g.lastStat > 90) { g.lastStat = now; drawStats(g); drawWave(g); }
  }

  // ---------- 5. bảng thông số + dạng sóng ----------
  function drawStats(g) {
    const d = g.d, Mt = prm.Mt, T = Mt * TSUN, tp = g.tM * T;
    const tms = `t = ${(tp * 1e3).toFixed(1)} ms`;
    let html;
    if (!g.merged) {
      const tau = d.tau0 - g.tM, a = Math.pow(51.2 * d.eta * tau, 0.25), f = 2 * Math.pow(a, -1.5) / (2 * Math.PI) / T;
      const h = waveAt(d, g.tM) * strain21(Mt) * (1);
      html = `<b>Kỳ hợp</b> · ${tms} · d = ${(a * Mt * KM_PER_MSUN_GEO).toFixed(0)} km (${a.toFixed(1)} GM/c²) · v = ${(Math.pow(a, -0.5)).toFixed(2)} c · f<sub>GW</sub> = <b>${f.toFixed(0)} Hz</b> · h ≈ ${Math.abs(h).toFixed(2)}×10⁻²¹`;
    } else {
      html = `<b>ĐÃ HỢP NHẤT</b> · ${tms} · M<sub>f</sub> = ${(d.Mf * Mt).toFixed(1)} M☉ · a*<sub>f</sub> = ${d.af.toFixed(2)} · bức xạ ${((1 - d.Mf) * Mt).toFixed(1)} M☉c² · f<sub>QNM</sub> = ${(d.w / (2 * Math.PI) / T).toFixed(0)} Hz · τ = ${(d.taud * T * 1e3).toFixed(1)} ms`;
    }
    $('gw-stats').innerHTML = html;
  }
  function drawWave(g) {
    const cv = $('gw-wave'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, d = g.d, win = 360;
    ctx.clearRect(0, 0, W, H);
    const t1 = g.tM, t0 = t1 - win, scale = strain21(prm.Mt), peak = scale * d.eta / d.am * 1.25, mid = H / 2, amp = mid - 8;
    ctx.fillStyle = 'rgba(2,6,23,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)'; ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(W, mid); ctx.stroke();
    if (g.d.tm > t0 && g.d.tm < t1) { const x = (g.d.tm - t0) / win * W; ctx.strokeStyle = 'rgba(251,146,60,0.7)'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#fb923c'; ctx.font = '10px system-ui'; ctx.fillText('hợp nhất', x + 4, 12); }
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let px = 0; px <= W; px += 2) { const h = waveAt(d, t0 + px / W * win) * scale; const y = mid - h / peak * amp; px ? ctx.lineTo(px, y) : ctx.moveTo(px, y); }
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#94a3b8'; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`+${(peak / 1.25).toFixed(1)}×10⁻²¹`, 4, 12);
    ctx.textAlign = 'right'; ctx.fillText(`h₊(t) · cửa sổ ${(win * prm.Mt * TSUN * 1e3).toFixed(0)} ms · D = ${D_MPC} Mpc · nhìn dọc trục quỹ đạo`, W - 4, H - 4);
  }

  // ---------- 6. giao diện + móc vào vòng lặp ----------
  const SL = [['gw-mt', 'Mt', (v) => v.toFixed(0) + ' M☉'], ['gw-q', 'q', (v) => v.toFixed(2)], ['gw-a0', 'a0', (v) => v.toFixed(1)], ['gw-rate', 'rate', (v) => '×' + v.toFixed(2)]];
  for (const [id, key, f] of SL) {
    const el = $(id); el.value = prm[key]; $(id + '-v').textContent = f(prm[key]);
    el.addEventListener('input', () => { prm[key] = parseFloat(el.value); $(id + '-v').textContent = f(prm[key]); });
    el.addEventListener('change', () => { if (gw) { HOOKS.emit('before-change', 'sửa tham số sóng hấp dẫn', 'user'); startGW(); } });
  }
  $('gw-restart').addEventListener('click', () => { if (gw) startGW(); });

  HOOKS.step('kerr-gw', (dt) => { if (gw) updateGW(dt); }, 20);
  HOOKS.vetoCollide('kerr-gw', (a, b) => !!(a._gw || b._gw));
  HOOKS.load('kerr-gw', {
    before() { stopGW(); },
    after(name) {
      if (name === 'gwmerger') { currentScenario = name; startGW(); return; }
      // spin mặc định theo thông tin thiên văn cho các kịch bản có sẵn
      for (const b of bodies) if (b.kind === 'blackhole' || b.kind === 'quasar') b.spin = spinFor(b.name);
      if (selectedBody) refreshKerrBox(selectedBody);
    }
  }, 20);
  SCI.addProvider({
    active: () => !!gw, time: () => gw.tM * prm.Mt * TSUN,
    samples: () => {
      const d = gw.d;
      if (gw.merged) return [{ id: 'gw-final', name: 'Hố đen sau hợp nhất', kind: 'blackhole', ref: '—', d: NaN, v: NaN, T: NaN, L: NaN, m: d.Mf * prm.Mt }];
      const a = Math.pow(51.2 * d.eta * (d.tau0 - gw.tM), 0.25);
      return [{ id: 'gw-binary', name: 'Cặp hố đen nhị phân', kind: 'blackhole', ref: 'Hố đen A ↔ B', d: a * prm.Mt * KM_PER_MSUN_GEO, v: 299792.458 * Math.pow(a, -0.5), T: NaN, L: NaN, m: prm.Mt }];
    }
  });
  function liveSignal() {
    if (!gw) return null;
    const d = gw.d, T = prm.Mt * TSUN;
    if (!gw.merged) {
      const tau = Math.max(1e-3, d.tau0 - gw.tM), a = Math.pow(51.2 * d.eta * tau, 0.25);
      const freqHz = 2 * Math.pow(a, -1.5) / (2 * Math.PI) / T;
      const amp = Math.min(1, (d.am / Math.max(d.am, a)));
      return { merged: false, freqHz, amp, h: waveAt(d, gw.tM) };
    }
    const dt = gw.tM - d.tm, decay = Math.exp(-dt / d.taud);
    const freqHz = d.w / (2 * Math.PI) / T;
    return { merged: true, freqHz, amp: decay, h: waveAt(d, gw.tM) };
  }
  function restoreGW(saved) {
    if (saved && saved.prm) {
      Object.assign(prm, saved.prm);
      for (const [id, key, f] of SL) { const el = $(id); if (el) { el.value = prm[key]; $(id + '-v').textContent = f(prm[key]); } }
    }
    startGW();
    if (gw && saved && isFinite(saved.tM) && saved.tM > 0) {
      gw.tM = saved.tM;
      if (gw.tM >= gw.d.tm && !gw.merged) mergeNow(gw);
      else updateGW(0);
    }
  }
  window.GWSIM = { derive, waveAt, prm, liveSignal, restore: restoreGW, stop: stopGW, get state() { return gw; }, start: startGW };
})();