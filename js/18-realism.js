// ==================== TỈ LỆ THẬT & LỊCH THIÊN VĂN (JPL) ====================
// Nguồn: NASA/JPL SSD "Keplerian Elements for Approximate Positions of the Major Planets"
// (E.M. Standish), bảng 1 — hiệu lực 1800–2050 AD. Mỗi mục: [giá trị tại J2000, tốc độ/thế kỷ].
// a (AU), e, I (°), L (°), ϖ = kinh độ cận điểm (°), Ω (°). Trái Đất dùng tâm khối Trái Đất–Mặt Trăng.
const JPL_ELEMENTS = {
  'Sao Thủy':        { a:[0.38709927,0.00000037],  e:[0.20563593,0.00001906],  I:[7.00497902,-0.00594749], L:[252.25032350,149472.67411175], w:[77.45779628,0.16047689],   O:[48.33076593,-0.12534081] },
  'Sao Kim':         { a:[0.72333566,0.00000390],  e:[0.00677672,-0.00004107], I:[3.39467605,-0.00078890], L:[181.97909950,58517.81538729],  w:[131.60246718,0.00268329],  O:[76.67984255,-0.27769418] },
  'Trái Đất':        { a:[1.00000261,0.00000562],  e:[0.01671123,-0.00004392], I:[-0.00001531,-0.01294668],L:[100.46457166,35999.37244981],  w:[102.93768193,0.32327364],  O:[0.0,0.0] },
  'Sao Hỏa':         { a:[1.52371034,0.00001847],  e:[0.09339410,0.00007882],  I:[1.84969142,-0.00813131], L:[-4.55343205,19140.30268499],   w:[-23.94362959,0.44441088],  O:[49.55953891,-0.29257343] },
  'Sao Mộc':         { a:[5.20288700,-0.00011607], e:[0.04838624,-0.00013253], I:[1.30439695,-0.00183714], L:[34.39644051,3034.74612775],    w:[14.72847983,0.21252668],   O:[100.47390909,0.20469106] },
  'Sao Thổ':         { a:[9.53667594,-0.00125060], e:[0.05386179,-0.00050991], I:[2.48599187,0.00193609],  L:[49.95424423,1222.49362201],    w:[92.59887831,-0.41897216],  O:[113.66242448,-0.28867794] },
  'Sao Thiên Vương': { a:[19.18916464,-0.00196176],e:[0.04725744,-0.00004397], I:[0.77263783,-0.00242939], L:[313.23810451,428.48202785],    w:[170.95427630,0.40805281],  O:[74.01692503,0.04240589] },
  'Sao Hải Vương':   { a:[30.06992276,0.00026291], e:[0.00859048,0.00005105],  I:[1.77004347,0.00035372],  L:[-55.12002969,218.45945325],    w:[44.96476227,-0.32241464],  O:[131.78422574,-0.00508664] }
};
const DEG = Math.PI / 180;
let simEpochMs = Date.UTC(2026, 0, 1);   // mốc thời gian thật ứng với elapsedSimSeconds = 0
let realScale = false;                   // false = "dễ nhìn", true = "tỉ lệ thật"
let jplDateMs = Date.now();

// Trạng thái (vị trí, vận tốc) nhật tâm, hệ tọa độ cảnh (đơn vị cảnh, đơn vị cảnh/giây). mu = G·M☉ trong đơn vị cảnh.
function jplState(el, dateMs, mu) {
  const T = ((dateMs / 86400000 + 2440587.5) - 2451545.0) / 36525;
  const v = (k) => el[k][0] + el[k][1] * T;
  const aU = v('a') * AU_UNITS, e = v('e'), I = v('I') * DEG, L = v('L'), wb = v('w'), Om = v('O') * DEG;
  const om = wb * DEG - Om;
  let M = (((L - wb) % 360) + 540) % 360 - 180; M *= DEG;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const n = Math.sqrt(mu / (aU * aU * aU)), den = 1 - e * Math.cos(E), s = Math.sqrt(1 - e * e);
  const xp = aU * (Math.cos(E) - e), yp = aU * s * Math.sin(E);
  const vxp = -aU * n * Math.sin(E) / den, vyp = aU * n * s * Math.cos(E) / den;
  const co = Math.cos(om), so = Math.sin(om), cO = Math.cos(Om), sO = Math.sin(Om), cI = Math.cos(I), sI = Math.sin(I);
  const rot = (x, y) => [
    (co * cO - so * sO * cI) * x + (-so * cO - co * sO * cI) * y,
    (co * sO + so * cO * cI) * x + (-so * sO + co * cO * cI) * y,
    (so * sI) * x + (co * sI) * y];
  const p = rot(xp, yp), q = rot(vxp, vyp);
  // hoàng đạo (X,Y,Z) -> cảnh (x,y,z) = (X, Z, -Y): phải-tay, Z hoàng đạo hướng lên
  return { pos: [p[0], p[2], -p[1]], vel: [q[0], q[2], -q[1]], aU, e, rot, om, s };
}

function jplEllipsePoints(st, count = 256) {
  const pts = [], aU = st.aU, e = st.e;
  for (let i = 0; i <= count; i++) {
    const E = (i / count) * Math.PI * 2;
    const r = st.rot(aU * (Math.cos(E) - e), aU * st.s * Math.sin(E));
    pts.push(new THREE.Vector3(r[0], r[2], -r[1]));
  }
  return pts;
}

function applyJplEpoch(dateMs) {
  if (currentScenario !== 'solar') return;
  const sun = bodies.find(b => b.kind === 'star');
  if (!sun) return;
  staticLines.forEach(l => { scene.remove(l); if (typeof disposeObject === 'function') disposeObject(l); }); staticLines.length = 0;
  const mu = G_PHYSICAL * gravityMult * sun.solarMass;
  const orbitsOn = document.getElementById('chk-orbits').checked;
  bodies.forEach(b => {
    const el = JPL_ELEMENTS[b.name];
    if (!el) return;
    const st = jplState(el, dateMs, mu);
    b.pos.set(st.pos[0], st.pos[1], st.pos[2]);
    b.vel.set(st.vel[0], st.vel[1], st.vel[2]);
    b.group.position.copy(b.pos);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(jplEllipsePoints(st)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2 }));
    line.visible = orbitsOn; scene.add(line); staticLines.push(line);
    b.distStr = `${(Math.hypot(st.pos[0], st.pos[1], st.pos[2]) / AU_UNITS).toFixed(3)} AU (JPL, e=${st.e.toFixed(3)})`;
  });
  bodies.forEach(m => {                                                   // vệ tinh theo hành tinh mẹ
    if (!m.parentBody || !JPL_ELEMENTS[m.parentBody.name]) return;
    const ang = m.orbitAngle || 0, d = m.orbitRadius || 1, P = m.parentBody;
    m.pos.set(P.pos.x + Math.cos(ang) * d, P.pos.y, P.pos.z + Math.sin(ang) * d);
    const v = computeCircularOrbitVelocity(m.pos, P);
    m.vel.copy(v); m.group.position.copy(m.pos);
  });
  // Bù động lượng cho Mặt Trời nếu đang ở chế độ Mặt Trời tự do để hệ không trôi tâm khối
  if (!sun.isPinned) {
    sun.vel.set(0, 0, 0);
    const Ptot = new THREE.Vector3();
    for (const b of bodies) if (b !== sun && b.kind !== 'galaxy' && !b._rails && !b.parentBody) Ptot.addScaledVector(b.vel, b.solarMass);
    sun.vel.addScaledVector(Ptot, -1 / sun.solarMass);
  }
  bodies.forEach(b => { if (b.trailPoints) b.trailPoints.length = 0; });   // xóa vệt cũ
  simEpochMs = dateMs; elapsedSimSeconds = 0;
  if (typeof nbResetBaseline === 'function') nbResetBaseline(true);
  camera.position.set(0, 190, 330); controls.target.set(0, 0, 0);
  showToast('Đã đặt hành tinh theo lịch JPL: ' + new Date(dateMs).toISOString().slice(0, 10));
}

function setRealScale(on) {
  realScale = !!on;
  if (realScale) { controls._minD = controls.minDistance; controls.minDistance = 0.004; }
  else { if (controls._minD !== undefined) controls.minDistance = controls._minD; }
  if (typeof updateDynamicNearPlane === 'function') updateDynamicNearPlane();
  bodies.forEach(b => {
    b.radius = calcVisualRadiusFromReal(b.kind, b.solarMass, b.radiusKm);
    b.group.scale.setScalar(b.radius / b.baseRadius);
  });
  const btn = document.getElementById('btn-scale');
  btn.textContent = realScale ? '🔬 Tỉ lệ: THẬT' : '👁 Tỉ lệ: Dễ nhìn';
  btn.classList.toggle('active', realScale);
  showToast(realScale ? 'Tỉ lệ thật: hành tinh rất nhỏ — bấm tên (nhãn) để chọn, dùng 🎯 Zoom để lại gần' : 'Kích thước phóng đại để dễ nhìn');
}

// giữ tỉ lệ thật khi tạo vật thể mới / đổi kịch bản
HOOKS.load('realism', { after(name) {
  simEpochMs = Date.UTC(2026, 0, 1);
  if (name === 'solar') applyJplEpoch(jplDateMs);
  if (realScale) setRealScale(true);
} }, 18);

(function initRealismUI() {
  const inp = document.getElementById('jpl-date');
  inp.value = new Date(jplDateMs).toISOString().slice(0, 10);
  document.getElementById('btn-scale').addEventListener('click', () => setRealScale(!realScale));
  document.getElementById('btn-jpl').addEventListener('click', () => {
    const t = Date.parse(inp.value + 'T00:00:00Z');
    if (!isFinite(t)) return showToast('Ngày không hợp lệ');
    const y = new Date(t).getUTCFullYear();
    if (y < 1800 || y > 2050) showToast('⚠ Ngoài khoảng 1800–2050: sai số của bộ phần tử JPL tăng dần');
    jplDateMs = t;
    if (currentScenario !== 'solar') { document.getElementById('scenario-select').value = 'solar'; loadScenario('solar'); }
    else applyJplEpoch(t);
  });
  if (currentScenario === 'solar') applyJplEpoch(jplDateMs);
})();
