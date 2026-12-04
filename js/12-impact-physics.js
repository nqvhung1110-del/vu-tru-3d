// ==================== VA CHẠM THEO NĂNG LƯỢNG (Leinhardt & Stewart 2012) ====================
const G_SI = 6.674e-11, MSUN_KG = 1.98847e30;
function impactOutcome(m1, r1, m2, r2, vInfKms) {       // khối lượng M☉, bán kính km
  const M1 = m1 * MSUN_KG, M2 = m2 * MSUN_KG, Mt = M1 + M2;
  const vEsc = Math.sqrt(2 * G_SI * Mt / ((r1 + r2) * 1000));
  const vImp = Math.hypot(vInfKms * 1000, vEsc);
  const QR = 0.5 * (M1 * M2 / Mt) * vImp * vImp / Mt;     // năng lượng riêng
  const RC1 = Math.cbrt(3 * Mt / (4 * Math.PI * 1000));
  const gam = Math.min(M1, M2) / Math.max(M1, M2), mu = 0.36;
  const Qstar = 1.9 * 0.8 * Math.PI * 1000 * G_SI * RC1 * RC1 * Math.pow(Math.pow(gam + 1, 2) / (4 * gam), 2 / (3 * mu) - 1);
  const q = QR / Qstar;
  const fLR = Math.max(0, Math.min(1, q < 1.8 ? 1 - 0.5 * q : 0.1 * Math.pow(q / 1.8, -1.5))); // phần khối lượng của mảnh lớn nhất
  const regime = q < 0.1 ? 'Sáp nhập / bồi tụ' : q < 1 ? 'Xói mòn một phần' : q < 1.8 ? 'Phá hủy thảm khốc' : 'Nghiền vụn siêu thảm khốc';
  return { vEsc: vEsc / 1000, vImp: vImp / 1000, QR, Qstar, q, fLR, regime };
}
function resolveImpact(big, small) {
  const vInf = big.vel.clone().sub(small.vel).length() / UNIT_PER_KMS;
  const o = impactOutcome(big.solarMass, big.radiusKm, small.solarMass, small.radiusKm, vInf);
  const Mt = big.solarMass + small.solarMass;
  const vcm = big.vel.clone().multiplyScalar(big.solarMass).add(small.vel.clone().multiplyScalar(small.solarMass)).divideScalar(Mt);
  const pos = small.pos.clone(), center = big.pos.clone(), contact = big.radius + small.radius;
  const names = `${big.name} ✕ ${small.name}`, base = big.name.replace(/^Mảnh vỡ .*? của /, '');
  const survives = o.fLR >= 0.1, debris = Mt * (1 - (survives ? o.fLR : 0));
  const col = (big.cfg && big.cfg.color) || '#a8a29e', sec = (big.cfg && big.cfg.secColor) || '#57534e';
  for (const x of bodies) if (x.parentBody === small || (!survives && x.parentBody === big)) x.parentBody = null;
  removeBody(small);
  if (survives) {
    if (!big.isPinned) big.vel.copy(vcm);
    big.coolDown = 8;
    updateBodyPhysicalParams(big, Mt * o.fLR, null, true);
    if (selectedBody === big) syncInspectorInputs(big);
  } else removeBody(big);

  let made = 0;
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
      const frag = addBody({ name: `Mảnh vỡ ${String.fromCharCode(65 + k)} của ${base}`, typeLabel: 'Mảnh vỡ va chạm', kind: 'moon', solarMass: debris * 0.7 * weights[k] / wsum,
        color: col, secColor: sec, x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, desc: `Mảnh sinh ra từ va chạm ${names}.` });
      frag.coolDown = 8;
    }
  }
  spawnShockwave(pos, o.q > 1 ? 0xfbbf24 : 0xf97316, 8 + Math.min(30, o.q * 14));
  spawnDebrisCloud(pos, vcm, Math.round(25 + Math.min(1, o.q) * 80), [0x94a3b8, 0xd97706, 0xef4444, 0xfde047], 9, 10, null);
  showImpactReport(names, o, Mt, survives, made);
}
function showImpactReport(names, o, Mt, survives, made) {
  const el = document.getElementById('impact-report');
  document.getElementById('impact-body').textContent = [
    names,
    `Vận tốc va chạm: ${fnum(o.vImp)} km/s (vận tốc thoát chung ${fnum(o.vEsc)} km/s)`,
    `Năng lượng riêng Q: ${o.QR.toExponential(2)} J/kg`,
    `Ngưỡng phá hủy Q*: ${o.Qstar.toExponential(2)} J/kg → Q/Q* = ${fnum(o.q)}`,
    `Chế độ: ${o.regime}`,
    survives ? `Mảnh lớn nhất giữ ${(o.fLR * 100).toFixed(1)}% = ${formatMassDisplay(Mt * o.fLR)}` : 'Cả hai vật thể bị phá hủy',
    `Mảnh vỡ theo dõi được: ${made}`,
    'Giả định: va chạm trực diện, vật thể đá, không xét góc va chạm.'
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
