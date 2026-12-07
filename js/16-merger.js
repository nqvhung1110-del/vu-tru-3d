// ==================== SÁP NHẬP THIÊN HÀ ====================
const G_GAL = 4.4985e-12;            // kpc³ / (M☉ · Myr²)
const KPC_VIS = 3, KMS_PER_KPCMYR = 977.8;
const mergerParams = { q: 0.6, rp: 12, incl: 45, rate: 80 };
let merger = null;
function erfApprox(x) { const t = 1 / (1 + 0.3275911 * x); return 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); }
function createMergerState(prm, nStars) {
  const M1 = 1e12, M2 = M1 * prm.q, a1 = 6, a2 = 6 * Math.sqrt(prm.q), Mt = M1 + M2, D0 = 80;
  const speed = 0.95 * Math.sqrt(2 * G_GAL * Mt / D0);                 // gần quỹ đạo parabol
  const vt = Math.min(speed, Math.sqrt(2 * G_GAL * Mt * prm.rp) / D0), vr = -Math.sqrt(speed * speed - vt * vt);
  const rel = [D0, 0, 0], relV = [vr, 0, vt];
  const core = (M, a, f) => ({ M, a, p: rel.map(c => c * f), v: relV.map(c => c * f) });
  const cores = [core(M1, a1, -M2 / Mt), core(M2, a2, M1 / Mt)];
  const n1 = Math.round(nStars / (1 + Math.sqrt(prm.q))), counts = [n1, nStars - n1];
  const pos = new Float64Array(nStars * 3), vel = new Float64Array(nStars * 3), owner = new Uint8Array(nStars);
  let k = 0;
  cores.forEach((c, g) => {
    const inc = (g === 0 ? 15 : prm.incl) * Math.PI / 180, ci = Math.cos(inc), si = Math.sin(inc);
    const Rd = 4 * Math.sqrt(c.M / M1);
    for (let i = 0; i < counts[g]; i++, k++) {
      let r; do { r = -Rd * Math.log(Math.random() * Math.random() + 1e-12); } while (r > Rd * 4.5 || r < 0.6); // đĩa hàm mũ
      const arm = (i % 2) * Math.PI + Math.log(r) * 2.6 + (Math.random() - 0.5) * 2.2;
      const th = i % 3 === 0 ? Math.random() * Math.PI * 2 : arm;
      const vc = Math.sqrt(G_GAL * c.M * r * r / Math.pow(r * r + c.a * c.a, 1.5));
      const lp = [r * Math.cos(th), (Math.random() - 0.5) * 0.3, r * Math.sin(th)];
      const lv = [-vc * Math.sin(th), 0, vc * Math.cos(th)];
      const rot = (u) => [u[0], u[1] * ci - u[2] * si, u[1] * si + u[2] * ci];
      const wp = rot(lp), wv = rot(lv);
      for (let d = 0; d < 3; d++) { pos[k * 3 + d] = c.p[d] + wp[d]; vel[k * 3 + d] = c.v[d] + wv[d]; }
      owner[k] = g;
    }
  });
  return { cores, pos, vel, owner, n: nStars, t: 0 };
}
function stepMerger(st, dt) {
  const [A, B] = st.cores;
  const d = [0, 1, 2].map(i => B.p[i] - A.p[i]), D2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const soft2 = D2 + A.a * A.a + B.a * B.a, inv = G_GAL / Math.pow(soft2, 1.5);
  const dv = [0, 1, 2].map(i => B.v[i] - A.v[i]), V = Math.hypot(...dv) + 1e-12;
  // ma sát động lực Chandrasekhar, tác dụng lên chuyển động tương đối
  const ah2 = A.a * A.a * 4, rho = 3 * A.M / (4 * Math.PI * Math.pow(ah2, 1.5)) * Math.pow(1 + D2 / ah2, -2.5);
  const sigma = Math.sqrt(G_GAL * (A.M + B.M) / (6 * Math.sqrt(D2 + ah2))), X = V / (Math.SQRT2 * sigma);
  const F = erfApprox(X) - 2 * X / Math.sqrt(Math.PI) * Math.exp(-X * X);
  const df = Math.min(1 / (4 * dt), 4 * Math.PI * G_GAL * G_GAL * B.M * rho * 0.45 * F / (V * V * V)); // hệ số hiệu dụng (lnΛ) hiệu chỉnh để sáp nhập sau ~1,5–3 tỷ năm
  const wa = B.M / (A.M + B.M), wb = A.M / (A.M + B.M);
  for (let i = 0; i < 3; i++) {
    const aA = d[i] * inv * B.M + wa * df * dv[i], aB = -d[i] * inv * A.M - wb * df * dv[i];
    A.v[i] += aA * dt; B.v[i] += aB * dt;
  }
  for (const c of st.cores) for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt;
  const P = st.pos, W = st.vel;
  const ax = A.p[0], ay = A.p[1], az = A.p[2], bx = B.p[0], by = B.p[1], bz = B.p[2];
  const ka = G_GAL * A.M * dt, kb = G_GAL * B.M * dt, a2 = A.a * A.a, b2 = B.a * B.a;
  for (let j = 0; j < st.n * 3; j += 3) {
    const x1 = ax - P[j], y1 = ay - P[j + 1], z1 = az - P[j + 2], x2 = bx - P[j], y2 = by - P[j + 1], z2 = bz - P[j + 2];
    let s1 = x1 * x1 + y1 * y1 + z1 * z1 + a2, s2 = x2 * x2 + y2 * y2 + z2 * z2 + b2;
    s1 = ka / (s1 * Math.sqrt(s1)); s2 = kb / (s2 * Math.sqrt(s2));
    W[j] += x1 * s1 + x2 * s2; W[j + 1] += y1 * s1 + y2 * s2; W[j + 2] += z1 * s1 + z2 * s2;
    P[j] += W[j] * dt; P[j + 1] += W[j + 1] * dt; P[j + 2] += W[j + 2] * dt;
  }
  st.t += dt;
}
function startMerger(targetT) {
  stopMerger();
  const st = createMergerState(mergerParams, 14000);
  if (targetT > 0) {
    const steps = Math.min(240, Math.max(1, Math.ceil(targetT / 4.0)));
    const dt = targetT / steps;
    for (let i = 0; i < steps; i++) stepMerger(st, dt);
  }
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(st.n * 3), col = new Float32Array(st.n * 3);
  const palette = [[0.35, 0.62, 1.0], [1.0, 0.6, 0.35]];
  for (let k = 0; k < st.n; k++) { const c = palette[st.owner[k]], f = 0.35 + Math.random() * 0.5; col.set([c[0] * f + 0.1, c[1] * f + 0.1, c[2] * f + 0.1], k * 3); }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.1, map: softStarSpriteTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  points.frustumCulled = false; scene.add(points);
  const glows = st.cores.map((c, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: galaxyGlowTex, color: i ? 0xffc58a : 0xfff0bd, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.setScalar(30 * Math.sqrt(c.M / 1e12)); scene.add(sp); return sp; });
  merger = { st, points, glows };
  camera.position.set(0, 270, 250); controls.target.set(0, 0, 0);
  document.getElementById('merger-panel').classList.add('show');
  drawMerger();
}
function stopMerger() {
  if (!merger) return;
  scene.remove(merger.points); merger.glows.forEach(g => scene.remove(g)); merger.points.geometry.dispose(); merger = null;
  document.getElementById('merger-panel').classList.remove('show');
}
function drawMerger() {
  const { st, points, glows } = merger, attr = points.geometry.attributes.position;
  for (let j = 0; j < st.n * 3; j++) attr.array[j] = st.pos[j] * KPC_VIS;
  attr.needsUpdate = true;
  st.cores.forEach((c, i) => glows[i].position.set(c.p[0] * KPC_VIS, c.p[1] * KPC_VIS, c.p[2] * KPC_VIS));
  const [A, B] = st.cores;
  const D = Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]), V = Math.hypot(B.v[0] - A.v[0], B.v[1] - A.v[1], B.v[2] - A.v[2]) * KMS_PER_KPCMYR;
  document.getElementById('merger-stats').textContent = `t = ${(st.t / 1000).toFixed(2)} tỷ năm · khoảng cách ${D.toFixed(1)} kpc · vận tốc ${V.toFixed(0)} km/s${D < 3 && V < 150 ? ' · ĐÃ SÁP NHẬP' : ''}`;
}
function updateMerger(dt) {
  if (!merger) return;
  spacetimeMesh.visible = false;
  if (isPaused) return;
  const total = dt * mergerParams.rate, steps = Math.max(1, Math.ceil(total / 1.2));
  for (let i = 0; i < steps; i++) stepMerger(merger.st, total / steps);
  drawMerger();
}

