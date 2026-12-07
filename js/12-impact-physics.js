// ==================== VA CHẠM THEO NĂNG LƯỢNG (Leinhardt & Stewart 2012) ====================
const G_SI = 6.674e-11, MSUN_KG = 1.98847e30;
// Góc va chạm (Leinhardt & Stewart 2012): sinθ = b/(R1+R2), b = tham số va chạm. Chỉ phần đạn trong vùng chồng lấn (chỏm cầu) tham gia:
//  l = (R1+R2)(1−sinθ), α = (3·rp·l² − l³)/(4·rp³), α = 1 nếu l ≥ 2rp. Ngưỡng phá hủy xiên Q*' = Q*·(μ/μα)^(2−3·0,36/2).
//  "Đụng rồi chạy": sinθ > R1/(R1+R2) và V ≥ 1,2·V_thoát => cả hai vật còn lại (ngưỡng 1,2 là xấp xỉ).
//  Bỏ qua: hội tụ hấp dẫn trước va chạm, tự quay, cấu trúc lõi/vỏ. Hình học lấy theo bán kính HIỂN THỊ.
function impactGeometry(a, b) {                          // a là vật lớn
  const rel = b.pos.clone().sub(a.pos), v = b.vel.clone().sub(a.vel), vl = v.length(), sum = a.radius + b.radius;
  const bpar = vl > 1e-12 ? rel.clone().cross(v).length() / vl : 0;
  const sinT = Math.min(1, bpar / sum), l = sum * (1 - sinT), rp = b.radius;
  const alpha = l >= 2 * rp ? 1 : Math.max(0, (3 * rp * l * l - l * l * l) / (4 * rp * rp * rp));
  const vhat = vl > 1e-12 ? v.clone().divideScalar(vl) : null;
  let perp = null;
  if (vhat) { perp = rel.clone().addScaledVector(vhat, -rel.dot(vhat)); if (perp.lengthSq() < 1e-12) perp.set(-vhat.z, 0, vhat.x); if (perp.lengthSq() < 1e-12) perp.set(1, 0, 0); perp.normalize(); }
  return { rel, vhat, perp, b: bpar, sum, sinT, bcrit: a.radius / sum, alpha, theta: Math.asin(sinT) * 180 / Math.PI };
}
let impactGeoOverride = null;                            // js/24 ghi hình học lúc vừa chạm (trước hoạt cảnh)
function impactOutcome(m1, r1, m2, r2, vInfKms, geo) {  // khối lượng M☉, bán kính km; m1 >= m2
  const M1 = m1 * MSUN_KG, M2 = m2 * MSUN_KG, Mt = M1 + M2;
  const vEsc = Math.sqrt(2 * G_SI * Mt / ((r1 + r2) * 1000));
  const vImp = Math.hypot(vInfKms * 1000, vEsc);
  const QR = 0.5 * (M1 * M2 / Mt) * vImp * vImp / Mt;     // năng lượng riêng
  const RC1 = Math.cbrt(3 * Mt / (4 * Math.PI * 1000));
  const gam = Math.min(M1, M2) / Math.max(M1, M2), mu = 0.36;
  const Qstar = 1.9 * 0.8 * Math.PI * 1000 * G_SI * RC1 * RC1 * Math.pow(Math.pow(gam + 1, 2) / (4 * gam), 2 / (3 * mu) - 1);
  const alpha = geo ? Math.max(1e-3, geo.alpha) : 1;
  const muRatio = alpha * (M1 + M2) / (alpha * M2 + M1);   // μα/μ
  const QstarOb = Qstar * Math.pow(1 / muRatio, 2 - 1.5 * mu);
  const q = QR / QstarOb;
  const hitRun = !!geo && geo.sinT > geo.bcrit && vImp >= 1.2 * vEsc && q < 1;
  const fLR = Math.max(0, Math.min(1, q < 1.8 ? 1 - 0.5 * q : 0.1 * Math.pow(q / 1.8, -1.5))); // phần khối lượng của mảnh lớn nhất
  const regime = hitRun ? 'Đụng rồi chạy (hit-and-run)' : q < 0.1 ? 'Sáp nhập / bồi tụ' : q < 1 ? 'Xói mòn một phần' : q < 1.8 ? 'Phá hủy thảm khốc' : 'Nghiền vụn siêu thảm khốc';
  return { vEsc: vEsc / 1000, vImp: vImp / 1000, QR, Qstar: QstarOb, q, fLR, regime, hitRun, alpha, theta: geo ? geo.theta : 0 };
}
// ---- Bụi đĩa: có khối lượng thật, bồi tụ dần về vật còn lại (hằng số thời gian DUST_TAU giây màn hình) ----
const DUST_TAU = 20;
let dustLedger = [];                                     // { target, mass (M☉) }
function dustClear() { dustLedger = []; }
function dustMass() { return dustLedger.reduce((s, d) => s + d.mass, 0); }
function processDust(dt) {
  for (let i = dustLedger.length - 1; i >= 0; i--) {
    const d = dustLedger[i];
    if (!bodies.includes(d.target)) {                    // vật chủ biến mất: chuyển cho vật đá gần chỗ cũ nhất
      const near = bodies.filter(rockyBody).sort((a, b) => a.pos.distanceToSquared(d.target.pos) - b.pos.distanceToSquared(d.target.pos))[0];
      if (!near) { dustLedger.splice(i, 1); continue; }  // không còn vật đá: bụi coi như thất thoát
      d.target = near;
    }
    let m = d.mass * (1 - Math.exp(-dt / DUST_TAU));
    if (d.mass - m < d.first * 0.02) m = d.mass;
    if (!(m > 0)) continue;
    d.mass -= m;
    updateBodyPhysicalParams(d.target, d.target.solarMass + m, null, true);
    if (d.mass <= 0) dustLedger.splice(i, 1);
  }
}
function addDust(target, mass) { if (target && mass > 0) dustLedger.push({ target, mass, first: mass }); }

function resolveImpact(big, small) {
  if (typeof HOOKS !== 'undefined' && HOOKS.runImpact) return HOOKS.runImpact(big, small, resolveImpactCore);
  return resolveImpactCore(big, small);
}
function resolveImpactCore(big, small) {
  const geo = impactGeoOverride || impactGeometry(big, small);
  const vInf = big.vel.clone().sub(small.vel).length() / UNIT_PER_KMS;
  const o = impactOutcome(big.solarMass, big.radiusKm, small.solarMass, small.radiusKm, vInf, geo);
  const Mt = big.solarMass + small.solarMass;
  const vcm = big.vel.clone().multiplyScalar(big.solarMass).add(small.vel.clone().multiplyScalar(small.solarMass)).divideScalar(Mt);
  const pos = small.pos.clone(), center = big.pos.clone(), contact = big.radius + small.radius;
  const names = `${big.name} ✕ ${small.name}`, base = big.name.replace(/^Mảnh vỡ .*? của /, '');
  if (o.hitRun && geo.vhat) { resolveHitAndRun(big, small, geo, o, vcm, names); return; }
  const survives = o.fLR >= 0.1, debris = Mt * (1 - (survives ? o.fLR : 0));
  const col = (big.cfg && big.cfg.color) || '#a8a29e', sec = (big.cfg && big.cfg.secColor) || '#57534e';
  for (const x of bodies) if (x.parentBody === small || (!survives && x.parentBody === big)) x.parentBody = null;
  removeBody(small);
  if (survives) {
    if (!big.isPinned) big.vel.copy(vcm);
    big.coolDown = 8;
    const heatAdd = Math.min(2500, 220 + o.q * 1150);
    big.impactHeatK = Math.min(3100, (big.impactHeatK || 0) + heatAdd);
    if (o.q > 0.35 && big.greenhouseK) big.greenhouseK *= Math.max(0.25, 1 - 0.45 * Math.min(1, o.q));
    if (o.q > 0.4 && big.cfg && big.cfg.lab && big.cfg.lab.water > 0) big.cfg.lab.water = Math.max(0, +(big.cfg.lab.water * Math.max(0.2, 1 - 0.5 * o.q)).toFixed(3));
    updateBodyPhysicalParams(big, Mt * o.fLR, null, true);
    if (selectedBody === big) syncInspectorInputs(big);
  } else removeBody(big);

  const FRAG_SHARE = 0.7;
  let made = 0, first = null;
  if (debris / Mt > 0.04) {
    const want = Math.min(6, 2 + Math.floor(debris / Mt * 5));
    made = Math.max(0, Math.min(want, 36 - bodies.length));
    const weights = Array.from({ length: made }, (_, k) => 1 / (k + 1.3)), wsum = weights.reduce((a, c) => a + c, 0);
    const eject = Math.max(8, o.vEsc) * UNIT_PER_KMS;   // tốc độ văng tối thiểu được phóng đại để dễ quan sát
    const phase = Math.random() * Math.PI * 2;
    for (let k = 0; k < made; k++) {
      const ang = phase + (k / made) * Math.PI * 2;
      const dir = new THREE.Vector3(Math.cos(ang), (Math.random() - 0.5) * 0.4, Math.sin(ang)).normalize();
      const at = center.clone().addScaledVector(dir, contact * 1.5 + 1);
      const v = vcm.clone().addScaledVector(dir, eject * (0.7 + Math.random() * 0.6));
      const frag = addBody({ name: `Mảnh vỡ ${String.fromCharCode(65 + k)} của ${base}`, typeLabel: 'Mảnh vỡ va chạm', kind: 'moon', solarMass: debris * FRAG_SHARE * weights[k] / wsum,
        color: col, secColor: sec, x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, desc: `Mảnh sinh ra từ va chạm ${names}.` });
      frag.coolDown = 8;
      if (!first) first = frag;
    }
  }
  const dust = debris - (made ? debris * FRAG_SHARE : 0);
  addDust(survives ? big : first, dust);
  o.ledger = { remnant: survives ? Mt * o.fLR : 0, fragments: debris - dust, dust };
  spawnShockwave(pos, o.q > 1 ? 0xfbbf24 : 0xf97316, 8 + Math.min(30, o.q * 14));
  spawnDebrisCloud(pos, vcm, Math.round(25 + Math.min(1, o.q) * 80), [0x94a3b8, 0xd97706, 0xef4444, 0xfde047], 9, 10, null);
  showImpactReport(names, o, Mt, survives, made);
  if (typeof HOOKS !== 'undefined' && HOOKS.emit) HOOKS.emit('impact-done', { big, small, names, o, Mt, survives, made, pos });
}
function resolveHitAndRun(big, small, geo, o, vcm, names) {
  const M = big.solarMass, m = small.solarMass;
  const lost = m * o.alpha * Math.min(0.5, o.q), mp = m - lost;             // phần đạn bị gọt thành bụi
  const vrel = small.vel.clone().sub(big.vel).multiplyScalar(1 - 0.5 * o.alpha);  // mất năng lượng theo phần tương tác
  const contact = big.pos.clone(), b = Math.min(geo.b, geo.sum * 0.999);
  if (!small.isPinned) {
    small.pos.copy(big.pos).addScaledVector(geo.perp, b).addScaledVector(geo.vhat, Math.sqrt(geo.sum * geo.sum - b * b) * 1.05);
    small.group.position.copy(small.pos);
  }
  if (big.isPinned) small.vel.copy(big.vel).add(vrel);                      // vật ghim đóng vai "tường": không bảo toàn động lượng
  else { small.vel.copy(vcm).addScaledVector(vrel, M / (M + mp)); big.vel.copy(vcm).addScaledVector(vrel, -mp / (M + mp)); }
  small.parentBody = null; big.coolDown = small.coolDown = 8;
  big.impactHeatK = Math.min(2600, (big.impactHeatK || 0) + 140 + o.q * 600);
  small.impactHeatK = Math.min(2600, (small.impactHeatK || 0) + 200 + o.q * 800);
  if (lost > 0) { updateBodyPhysicalParams(small, mp, null, true); addDust(big, lost); }
  o.ledger = { remnant: M, projectile: mp, fragments: 0, dust: lost };
  spawnShockwave(contact, 0xf97316, 6);
  spawnDebrisCloud(small.pos.clone(), vcm, 30, [0x94a3b8, 0xd97706, 0xfde047], 7, 8, null);
  showImpactReport(names, o, M + m, true, 0);
  if (typeof HOOKS !== 'undefined' && HOOKS.emit) HOOKS.emit('impact-done', { big, small, names, o, Mt: M + m, survives: true, made: 0, pos: contact });
}
function showImpactReport(names, o, Mt, survives, made) {
  const el = document.getElementById('impact-report');
  document.getElementById('impact-body').textContent = [
    names,
    `Vận tốc va chạm: ${fnum(o.vImp)} km/s (vận tốc thoát chung ${fnum(o.vEsc)} km/s)`,
    `Năng lượng riêng Q: ${o.QR.toExponential(2)} J/kg`,
    `Ngưỡng phá hủy Q*: ${o.Qstar.toExponential(2)} J/kg → Q/Q* = ${fnum(o.q)}`,
    `Chế độ: ${o.regime}`,
    `Góc va: ${o.theta.toFixed(0)}° · phần đạn tham gia α = ${(o.alpha * 100).toFixed(0)}%`,
    o.hitRun ? `Hai vật đều còn lại; bụi gọt ra ${formatMassDisplay(o.ledger.dust)}` : survives ? `Mảnh lớn nhất giữ ${(o.fLR * 100).toFixed(1)}% = ${formatMassDisplay(Mt * o.fLR)}` : 'Cả hai vật thể bị phá hủy',
    `Mảnh vỡ theo dõi được: ${made} · bụi đĩa ${formatMassDisplay(o.ledger.dust)} (bồi tụ dần)`,
    'Giả định: vật thể đá; góc va tính theo bán kính hiển thị, bỏ qua tự quay.'
  ].join('\n');
  el.classList.add('show');
}

// ==================== ĐỘNG LỰC HỌC VẬT LÝ & HÚT THỦY TRIỀU ====================
function moonShouldRelease(b) {
  const P = b.parentBody; let dom = null, best = 0;
  for (const o of bodies) {
    if (o === P || o === b || o.kind === 'galaxy') continue;
    const f = o.solarMass / Math.max(1, o.pos.distanceToSquared(P.pos));
    if (f > best) { best = f; dom = o; }
  }
  for (const o of bodies) {
    if (o === P || o === b || o === dom || o.solarMass < 0.05) continue;
    if (o.pos.distanceTo(P.pos) < Math.max(60, b.orbitRadius * 10)) return true;
  }
  return false;
}
