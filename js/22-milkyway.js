// ==================== CẢNH NGÂN HÀ THEO TỈ LỆ THẬT ====================
// Đơn vị: kpc, km/s, triệu năm. Thế hấp dẫn: hố đen + phần phình (Hernquist) + đĩa (Miyamoto-Nagai) + quầng tối (NFW).
// Sao đĩa đi quỹ đạo tròn với vận tốc tính từ lực tổng. Nhánh xoắn là sóng mật độ (quay cứng) - mô hình hoá, không tự hình thành.
(function () {
  const G = 4.3009e-6, KPC_PER_MYR = 1.0227e-3, S = 8, MYR_PER_SEC = 10, R_SUN = 8.2, PATTERN = 25;
  const M = { bh: 4.3e6, bulge: 9e9, ab: 0.5, disk: 6.5e10, ad: 3, bd: 0.3, halo: 6.2e11, rs: 16 };
  function vc(R) {                                   // vận tốc tròn (km/s) tại bán kính R (kpc) trong mặt đĩa
    const x = R / M.rs, k = M.ad + M.bd;
    return Math.sqrt(G * M.bh / R + G * M.bulge * R / ((R + M.ab) ** 2) + G * M.disk * R * R / Math.pow(R * R + k * k, 1.5) + G * M.halo * (Math.log(1 + x) - x / (1 + x)) / R);
  }
  let mw = null;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());

  // góc quay tính trên GPU: CPU chỉ gửi thời gian mỗi khung hình
  const uT = { value: 0 }, uPR = { value: 1 };
  const starVS = `attribute float aR, aPh, aOm, aB; uniform float uT, uPR, uSize; varying float vB;
    void main(){ float a = aPh + aOm * uT; vec3 p = vec3(cos(a) * aR, position.y, sin(a) * aR);
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(uSize * (0.5 + aB) * uPR * 800.0 / -mv.z, 1.5, 70.0); vB = aB; }`;
  const starFS = `uniform vec3 uColor; uniform float uAlpha; varying float vB;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      gl_FragColor = vec4(mix(uColor, vec3(1.0), vB * vB * 0.5), uAlpha * pow(1.0 - d, 1.1) * (0.9 + vB)); }`;
  function cloud(n, color, size, gen, omegaOf, alpha = 0.75) {
    const pos = new Float32Array(n * 3), R = new Float32Array(n), ph = new Float32Array(n), om = new Float32Array(n), br = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [r, a, y] = gen(); R[i] = r * S; ph[i] = a; om[i] = omegaOf(r); br[i] = Math.pow(Math.random(), 3); pos[i * 3 + 1] = y * S;
    }
    const g = new THREE.BufferGeometry();
    for (const [k, arr, sz] of [['position', pos, 3], ['aR', R, 1], ['aPh', ph, 1], ['aOm', om, 1], ['aB', br, 1]]) g.setAttribute(k, new THREE.BufferAttribute(arr, sz));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT, uPR, uSize: { value: size }, uColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha } },
      vertexShader: starVS, fragmentShader: starFS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false; scene.add(pts);
    return { pts };
  }
  const omega = (r) => vc(r) / r * KPC_PER_MYR;      // rad / triệu năm
  const diskR = () => Math.min(16, Math.max(0.3, -2.9 * Math.log((1 - Math.random()) * (1 - Math.random()))));

  function label(text) { const d = document.createElement('div'); d.className = 'mw-label'; d.textContent = text; labelsLayer.appendChild(d); return d; }

  function place() {
    uT.value = mw.t; uPR.value = renderer.getPixelRatio();
    const a = omega(R_SUN) * mw.t;
    mw.sun.position.set(Math.cos(a) * R_SUN * S, 0, Math.sin(a) * R_SUN * S);
  }
  function drawLabels() {
    for (const [el, p] of [[mw.lSun, mw.sun.position], [mw.lBH, mw.bh.position]]) {
      const v = p.clone().project(camera);
      el.style.display = v.z < 1 ? 'block' : 'none';
      el.style.left = (v.x + 1) / 2 * window.innerWidth + 'px'; el.style.top = (1 - v.y) / 2 * window.innerHeight + 'px';
    }
  }

  function start() {
    const arms = cloud(14000, 0x9cc4ff, 0.75, () => {
      const r = 3 + Math.random() * 11.5, arm = Math.floor(Math.random() * 4);
      return [r, arm * Math.PI / 2 + Math.log(r / 3) / Math.tan(12.5 * Math.PI / 180) + gauss() * 0.16, gauss() * 0.08];
    }, () => PATTERN * KPC_PER_MYR);
    const armGen = (spread) => () => {
      const r = 3 + Math.random() * 10, arm = Math.floor(Math.random() * 4);
      return [r, arm * Math.PI / 2 + Math.log(r / 3) / Math.tan(12.5 * Math.PI / 180) + gauss() * spread, gauss() * 0.05];
    };
    const nebula = cloud(500, 0xff6f9c, 1.6, armGen(0.08), () => PATTERN * KPC_PER_MYR, 0.55);
    const haze = cloud(1400, 0x4a6fd0, 7, armGen(0.2), () => PATTERN * KPC_PER_MYR, 0.07);
    const disk = cloud(16000, 0xffe3b8, 0.55, () => [diskR(), Math.random() * 6.2832, gauss() * 0.18], omega);
    const bulge = cloud(6000, 0xffc477, 0.7, () => {
      const q = Math.sqrt(Math.random() * 0.8), r = Math.min(2.5, M.ab * q / (1 - q));
      return [r, Math.random() * 6.2832, gauss() * r * 0.35];
    }, (r) => omega(Math.max(0.2, r)));
    const dot = (color, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color, fog: false })); scene.add(m); return m; };
    mw = { t: 0, clouds: [arms, disk, bulge, nebula, haze], sun: dot(0xffee55, 0.9), bh: dot(0xff5533, 0.7),
      lSun: label('☀️ Mặt Trời · 26.700 năm ánh sáng'), lBH: label('Sagittarius A* · 4,3 triệu M☉'),
      grid: document.getElementById('chk-spacetime').checked };
    document.getElementById('chk-spacetime').checked = false;
    camera.position.set(0, 190, 170); controls.target.set(0, 0, 0);
    const box = document.getElementById('mw-info'); box.style.display = 'block';
    place();
  }
  function stop() {
    if (!mw) return;
    for (const o of [...mw.clouds.map(c => c.pts), mw.sun, mw.bh]) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    mw.lSun.remove(); mw.lBH.remove();
    document.getElementById('chk-spacetime').checked = mw.grid;
    document.getElementById('mw-info').style.display = 'none';
    mw = null;
  }
  function info() {
    const v = vc(R_SUN), T = 6.2832 * R_SUN / (v * KPC_PER_MYR);
    document.getElementById('mw-info').innerHTML = `<b>Ngân Hà</b> · t = ${mw.t.toFixed(0)} triệu năm<br>Mặt Trời: ${v.toFixed(0)} km/s · 1 vòng ≈ ${T.toFixed(0)} triệu năm<br>Hố đen · phần phình · đĩa · quầng vật chất tối (vô hình)<br>Tốc độ: ${MYR_PER_SEC} triệu năm/giây · Nhánh xoắn: mô hình sóng mật độ`;
  }

  HOOKS.step('milkyway', (dt) => {
    if (!mw) return;
    if (!isPaused) { mw.t += Math.min(dt, 0.05) * MYR_PER_SEC; place(); }
    drawLabels(); info();
  }, 22);
  HOOKS.load('milkyway', { before() { stop(); }, after(name) { if (name === 'milkyway') start(); } }, 22);
  function restoreMW(saved) {
    stop(); start();
    if (mw && saved && isFinite(saved.t)) { mw.t = saved.t; place(); info(); }
  }
  window.MW = { vc, restore: restoreMW, stop, get state() { return mw; } };
})();
