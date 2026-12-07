// ==================== XƯỞNG TẠO HÀNH TINH ====================
// Chỉnh khối lượng, thành phần (sắt/đá/nước/khí H-He), tự quay, khoảng cách sao -> bán kính, độ dẹt, nhiệt độ, bề mặt.
// Mô hình gần đúng (đã ghi rõ giả định, không phải mô phỏng cấu trúc bên trong):
//  - Bán kính phần rắn: R/R⊕ = (1.07 − 0.21·cmf)·M^0.27 (khớp Zeng et al. 2016, tốt nhất 1–8 M⊕); nước trộn tuyến tính với 1.38·M^0.263.
//  - Lớp khí H/He: R_khí = 2.06·M^-0.21·(f/5%)^0.59·F^0.044 R⊕ (Lopez & Fortney 2014, 1–20 M⊕), giảm tuyến tính khi f < 0.2%.
//  - Độ dẹt: Radau–Darwin với hệ số quán tính C = 0.33 (đúng cho Trái Đất; sai số tăng khi dẹt > 10%).
//  - Nhiệt độ: cùng công thức với bảng thông tin (2.725 + 255·F^0.25 + nhà kính); nhà kính nền 33 K, tăng theo phần khí.
// <physics>
function planetLabPhysics(p) {
  const G = 6.674e-11, ME = 5.972e24, RE = 6371e3;
  const w = p.water / 100, g = p.gas / 100, dry = Math.max(1e-6, 1 - w - g);
  const cmf = Math.min(1, Math.max(0, p.iron / 100));                       // % phần rắn khô là lõi sắt
  const wf = w / Math.max(1e-9, w + dry);                                    // tỉ lệ nước trong phần không phải khí
  const rSolid = (1.07 - 0.21 * cmf) * Math.pow(p.mass, 0.27) * (1 - wf) + 1.38 * Math.pow(p.mass, 0.263) * wf;
  let rEnv = 0;
  if (g > 0) rEnv = 2.06 * Math.pow(p.mass, -0.21) * Math.pow(Math.max(g, 5e-4) / 0.05, 0.59) * Math.pow(Math.max(p.flux || 1, 1e-3), 0.044) * Math.min(1, g / 0.002);
  const R = rSolid + rEnv, M = p.mass * ME, r = R * RE;
  const omega = 2 * Math.PI / (p.hours * 3600);
  const q = omega * omega * r * r * r / (G * M);                             // ly tâm / hấp dẫn ở xích đạo
  const f = Math.min(0.45, 2.5 * q / (1 + 6.25 * Math.pow(1 - 1.5 * 0.33, 2)));
  const vesc = Math.sqrt(2 * G * M / r) / 1000;
  return { R, rSolid, rEnv, q, f, g: G * M / (r * r), vesc, rho: M / (4 / 3 * Math.PI * r * r * r) / 1000,
    breakH: 2 * Math.PI * Math.sqrt(r * r * r / (G * M)) / 3600, rock: Math.max(0, (1 - cmf) * dry) * 100, ironPct: cmf * dry * 100,
    holdsAtmo: vesc > 5, inFit: p.gas > 0 ? (p.mass >= 1 && p.mass <= 20 && p.gas <= 20) : (p.mass >= 0.5 && p.mass <= 10) };
}
function planetLabClimate(ph, p, flux) {
  const atm = p.atm !== undefined ? Math.max(0, p.atm) : 1.0;                        // áp suất khí quyển (atm), mặc định 1 atm = Trái Đất
  const gas = Math.max(0, p.gas || 0);
  const locked = !!p.locked;
  const gasWorld = ph.rEnv > 0 && gas > 2;
  const hasAir = ph.holdsAtmo && (atm > 0.005 || gas > 0);
  const ghAtm = !hasAir ? 0 : (atm > 0 ? 33 * Math.pow(atm, 0.34) : 0);
  const ghRaw = !hasAir ? 0 : ghAtm + 800 * Math.sqrt(gas / 20);                     // atm=1, gas=0 => 33 K chuẩn Trái Đất
  const ghEff = flux > 0 ? ghRaw * Math.min(1.6, Math.pow(flux, 0.25)) : 0;
  const water = (p.water || 0) > 0 && hasAir;
  const baseAlb = gasWorld ? 0.34 : water ? 0.30 : 0.22;

  // Phản hồi Băng–Albedo (Snowball Earth): lặp 4 vòng tìm cân bằng bức xạ
  let alb = baseAlb, T = 2.725, iceFrac = 0;
  for (let it = 0; it < 4; it++) {
    const tEq = flux > 0 ? 278.5 * Math.pow(Math.max(0.05, 1 - alb) * flux, 0.25) : 0;
    T = 2.725 + tEq + ghEff;
    if (!water || gasWorld) { iceFrac = 0; break; }
    iceFrac = Math.max(0, Math.min(1, (274 - T) / 24));
    alb = baseAlb * (1 - iceFrac) + 0.66 * iceFrac;
  }
  const snowball = water && !gasWorld && !locked && iceFrac > 0.85 && T < 260;

  // Khóa thủy triều (Eyeball Planet): mặt hướng sao nóng hơn hẳn, mặt tối đóng băng vĩnh viễn
  const redist = Math.min(0.85, 0.15 + 0.25 * Math.log10(1 + atm + gas * 5));
  const Tday = locked ? T + (T - 2.725) * 0.42 * (1 - redist) : T;
  const Tnight = locked ? Math.max(25, T - (T - 2.725) * 0.55 * (1 - redist)) : T;
  const eyeball = locked && water && !gasWorld && Tday >= 273.15 && Tnight < 265;

  const state = !water ? 'dry' : eyeball ? 'liquid' : T < 273.15 ? 'ice' : T < 373.15 ? 'liquid' : 'steam';
  return { gh: ghRaw, T, Tday, Tnight, atm: hasAir ? atm : 0, albedo: alb, iceFrac, snowball, eyeball, locked, state };
}
// </physics>

(function () {
  const $ = (id) => document.getElementById(id);
  const RE_KM = 6371;
  const P = { rings: false, locked: false, atm: 1.0, mass: 1, iron: 33, water: 0.02, gas: 0, hours: 24, ocean: 70, dist: 1, seed: 7 };
  let panel, prevCv, prevCtx, dirty = false, texTimer = 0, counter = 0;

  // ---------- bề mặt: nhiễu 3D trên mặt cầu => không có đường nối ----------
  function makeNoise(seed) {
    const S = (seed * 7919 + 13) | 0;
    const h = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 & 1274126177) ^ S; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const sm = (t) => t * t * (3 - 2 * t);
    const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k);
      const a = (dj, dk) => { const p = h(i, j + dj, k + dk), q = h(i + 1, j + dj, k + dk); return p + (q - p) * u; };
      const b0 = a(0, 0) + (a(1, 0) - a(0, 0)) * v, b1 = a(0, 1) + (a(1, 1) - a(0, 1)) * v; return b0 + (b1 - b0) * w; };
    return (x, y, z, oct) => { let s = 0, a = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { s += a * n3(x * f, y * f, z * f); t += a; a *= 0.5; f *= 2.03; } return s / t; };
  }
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function makeTexture(W, H, p, ph, cl) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), fbm = makeNoise(p.seed), fb2 = makeNoise(p.seed + 101);
    const cmf = p.iron / 100, hw = Math.min(W, 512), hh = hw >> 1, hm = new Float32Array(hw * hh);
    for (let y = 0; y < hh; y++) { const lat = (0.5 - (y + 0.5) / hh) * Math.PI, cy = Math.cos(lat), sy = Math.sin(lat);   // bản đồ độ cao tính ở ≤512 rộng (nặng nhất)
      for (let x = 0; x < hw; x++) { const lon = ((x + 0.5) / hw) * 2 * Math.PI, X = cy * Math.cos(lon), Z = cy * Math.sin(lon);
        const wx = fb2(X * 2.3 + 9, sy * 2.3, Z * 2.3, 3) - 0.5, wy = fb2(X * 2.3, sy * 2.3 + 9, Z * 2.3, 3) - 0.5;   // bóp méo miền: bờ biển, dãy núi bớt tròn đều
        const base = fbm((X + wx * 0.7) * 1.7 + 5, (sy + wy * 0.7) * 1.7, Z * 1.7, 7), ridge = 1 - Math.abs(fb2(X * 4, sy * 4, Z * 4, 4) * 2 - 1);
        hm[y * hw + x] = base * 0.82 + ridge * 0.18; } }
    const gasWorld = ph.rEnv > 0 && p.gas > 2, alb = new Float32Array(hw * hh);
    if (!gasWorld && (!ph.holdsAtmo || cl.state === 'dry')) {  // miệng hố: nhiều khi không có khí quyển/nước
      let s = (p.seed * 48271 + 7) >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
      const count = ph.holdsAtmo ? 90 : 420;
      for (let n = 0; n < count; n++) {
        const cy0 = 2 * rnd() - 1, la = Math.asin(cy0), lo = rnd() * 2 * Math.PI, rad = 0.012 + Math.pow(rnd(), 4) * 0.2, depth = 0.02 + rad * 0.45;
        const cx = Math.cos(la) * Math.cos(lo), cz = Math.cos(la) * Math.sin(lo), reach = rad * 1.5;
        const y0 = Math.max(0, Math.floor((0.5 - (la + reach) / Math.PI) * hh)), y1 = Math.min(hh - 1, Math.ceil((0.5 - (la - reach) / Math.PI) * hh));
        for (let y = y0; y <= y1; y++) { const lat = (0.5 - (y + 0.5) / hh) * Math.PI, c = Math.cos(lat), sy = Math.sin(lat);
          const half = Math.abs(la) + reach > 1.45 ? hw >> 1 : Math.ceil(reach / Math.max(0.1, c) / (2 * Math.PI) * hw), mid = Math.floor(lo / (2 * Math.PI) * hw);
          for (let k = -half; k <= half; k++) { const x = ((mid + k) % hw + hw) % hw, lon = ((x + 0.5) / hw) * 2 * Math.PI;
            const d = Math.hypot(c * Math.cos(lon) - cx, sy - cy0, c * Math.sin(lon) - cz) / rad;
            if (d < 1.5) { hm[y * hw + x] += d < 1 ? depth * (d * d - 0.7) : depth * 0.3 * (1.5 - d) * 2;
              alb[y * hw + x] += (d < 0.75 ? -0.07 : d < 1.2 ? 0.16 * (1 - Math.abs(d - 1) * 4) : 0.03) * (rad > 0.07 ? 1 : 0.7); } } } }
    }
    let hs = hm;
    if (hw !== W) { hs = new Float32Array(W * H); const sx = hw / W, sy2 = hh / H;                                      // phóng lên bằng nội suy song tuyến (chỉ làm mượt bờ)
      for (let y = 0; y < H; y++) { const fy = Math.min(hh - 1.001, Math.max(0, (y + 0.5) * sy2 - 0.5)), y0 = fy | 0, ty = fy - y0;
        for (let x = 0; x < W; x++) { let fx = (x + 0.5) * sx - 0.5; if (fx < 0) fx += hw; const x0 = fx | 0, x1 = (x0 + 1) % hw, tx = fx - x0;
          const a = hm[y0 * hw + x0] + (hm[y0 * hw + x1] - hm[y0 * hw + x0]) * tx, b = hm[(y0 + 1) * hw + x0] + (hm[(y0 + 1) * hw + x1] - hm[(y0 + 1) * hw + x0]) * tx;
          hs[y * W + x] = a + (b - a) * ty; } } }
    const eff = cl.state === 'liquid' || cl.state === 'ice' ? Math.max(p.ocean, Math.min(100, p.water * 4)) / 100 : 0;
    const samp = []; for (let i = 0; i < hs.length; i += 7) samp.push(hs[i]); samp.sort((a, b) => a - b);
    const sea = eff <= 0 ? -1 : eff >= 1 ? 2 : samp[Math.min(samp.length - 1, Math.floor(eff * samp.length))];
    const rust = [0.55, 0.27, 0.15], rockC = [0.42, 0.38, 0.32], grass = [0.16, 0.45, 0.17], dune = [0.7, 0.58, 0.36], snow = [0.96, 0.97, 1];
    const haze = ph.rEnv > 0 ? [0.55, 0.68, 0.82] : null, hazeA = Math.min(0.9, p.gas / 6);
    const storms = []; if (gasWorld) { let s = (p.seed * 69621 + 11) >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
      for (let n = 0; n < 9; n++) { const big = n === 0; storms.push({ la: (rnd() - 0.5) * (big ? 0.9 : 2.2), lo: rnd() * 2 * Math.PI, rx: big ? 0.34 : 0.05 + rnd() * 0.09, ry: big ? 0.17 : 0.025 + rnd() * 0.045,
        col: big ? [0.72, 0.36, 0.24] : rnd() < 0.6 ? [0.94, 0.95, 0.96] : [0.5, 0.36, 0.3] }); } }
    for (let y = 0; y < H; y++) { const lat = (0.5 - (y + 0.5) / H) * Math.PI, alat = Math.abs(lat);
      for (let x = 0; x < W; x++) { const hgt = hs[y * W + x]; let c;
        if (hgt < sea) { const d = Math.min(1, (sea - hgt) * 6);
          c = cl.state === 'ice' ? mixc([0.86, 0.93, 0.98], [0.7, 0.82, 0.92], d) : mixc([0.16, 0.45, 0.72], [0.02, 0.1, 0.32], d);
        } else { const e = sea < 0 ? hgt : Math.max(0, (hgt - sea) / Math.max(0.05, 1 - sea)), warm = cl.T > 300 ? 1 : 0;
          const lowland = cl.state === 'liquid' && p.water > 0.005 ? mixc(grass, dune, Math.min(1, Math.max(0, (alat < 0.35 ? 0.3 : 0.05) + warm * 0.3 + e * 0.4))) : mixc(rockC, dune, 0.4);
          c = mixc(lowland, rockC, Math.min(1, e * 1.6)); c = mixc(c, rust, Math.min(0.85, cmf * (cl.state === 'liquid' ? 0.3 : 0.9) + (cl.state === 'dry' ? 0.15 : 0)));
          if (cl.state === 'ice') c = mixc(c, snow, 0.8);
          else if (e > 0.72) c = mixc(c, snow, Math.min(1, (e - 0.72) * 5)); }
        const capAt = 1.15 - Math.min(0.3, (300 - cl.T) / 200) + (hs[y * W + ((x * 3 + y * 5) % W)] - 0.5) * 0.08 - (hgt - 0.5) * 0.55;   // rìa chỏm băng lởm chởm theo địa hình
        const cap = cl.T < 300 && cl.state !== 'steam' ? Math.min(1, Math.max(0, (alat - capAt) * 22)) : 0;
        if (cap > 0 && !cl.eyeball) c = mixc(c, snow, 0.92 * cap);
        if (cl.snowball && !gasWorld) c = mixc(c, snow, 0.88);
        if (cl.eyeball && !gasWorld) {
          // Mặt hướng sao (+X: lat=0, lon=0) ấm có đại dương mở, bán cầu tối đóng băng toàn phần tạo hình con mắt (Eyeball)
          const lon = ((x + 0.5) / W) * 2 * Math.PI;
          const muStar = Math.cos(lat) * Math.cos(lon);
          const eyeEdge = 0.25 + (hgt - 0.5) * 0.22;
          const frost = Math.min(1, Math.max(0, (eyeEdge - muStar) * 4.2));
          if (frost > 0) c = mixc(c, snow, 0.94 * frost);
        }
        if (cl.state === 'steam') c = mixc(c, [0.9, 0.82, 0.62], 0.55);
        if (gasWorld) { let warp = 0, tint = null, ta = 0; const lon = ((x + 0.5) / W) * 2 * Math.PI;
          for (const st of storms) { const dy = (lat - st.la) / st.ry; if (Math.abs(dy) > 1.8) continue;
            let dl = lon - st.lo; dl -= Math.round(dl / (2 * Math.PI)) * 2 * Math.PI; const dx = dl * Math.cos(lat) / st.rx, d = Math.hypot(dx, dy) + (hgt - 0.5) * 0.9; if (d > 1.8) continue;
            const k = Math.max(0, 1 - d / 1.8), ang = Math.atan2(dy, dx) + k * 7;                    // xoáy: góc tăng dần vào tâm
            warp += Math.sin(ang) * d * st.ry * k * 1.6;                                              // kéo cong dải mây quanh bão
            const w = Math.min(1, Math.max(0, (1.1 - d) * 2.5)); if (w > ta) { ta = w * (0.7 + 0.3 * Math.sin(ang * 2 + d * 13)); tint = st.col; } }
          const t = lat + (hgt - 0.5) * 0.22 + warp, band = 0.5 + 0.28 * Math.sin(t * 17) + 0.16 * Math.sin(t * 41 + 1.7) + 0.06 * Math.sin(t * 97);   // khí: chỉ có dải mây, không có địa hình
          c = mixc(mixc([0.22, 0.38, 0.55], [0.82, 0.86, 0.88], Math.min(1, Math.max(0, band))), [0.62, 0.52, 0.44], Math.max(0, Math.sin(t * 7 + 0.9)) * 0.35);
          if (tint) c = mixc(c, tint, ta); }
        else { if (haze) c = mixc(c, haze, hazeA);
          const a = alb[Math.floor(y * hh / H) * hw + Math.floor(x * hw / W)]; if (a) c = [c[0] * (1 + a * 2), c[1] * (1 + a * 2), c[2] * (1 + a * 2)]; }
        const k = (y * W + x) * 4; img.data[k] = c[0] * 255; img.data[k + 1] = c[1] * 255; img.data[k + 2] = c[2] * 255; img.data[k + 3] = 255; } }
    ctx.putImageData(img, 0, 0);
    if (W >= 256) {                                          // bản đồ phụ cho shader: R = độ cao, G = mặt nước lỏng
      const dv = document.createElement('canvas'); dv.width = W; dv.height = H;
      const dc = dv.getContext('2d'), di = dc.createImageData(W, H);
      for (let i = 0; i < W * H; i++) { const wet = !gasWorld && hs[i] < sea && cl.state === 'liquid', k = i * 4;
        di.data[k] = gasWorld ? 128 : Math.max(0, Math.min(1, hs[i] < sea ? sea : hs[i])) * 255; di.data[k + 1] = wet ? 255 : 0; di.data[k + 3] = 255; }
      dc.putImageData(di, 0, 0); cv.dataMap = dv;
    }
    return cv;
  }

  // ---------- chuỗi vật lý -> trạng thái ----------
  function findStars() { return bodies.filter(b => b.kind === 'star' || b.kind === 'whitedwarf'); }
  function mainStar() { let s = null; for (const b of findStars()) if (!s || b.solarMass > s.solarMass) s = b; return s; }
  function fluxAtDist(dAU) { const st = mainStar(); return st ? (st.luminosity || 0.02) / (dAU * dAU) : 1 / (dAU * dAU); }
  function fluxOf(body) { let f = 0; for (const o of findStars()) { const d = Math.max(0.05, body.pos.distanceTo(o.pos) / AU_UNITS); f += (o.luminosity || 0.02) / (d * d); } return f; }
  function evaluate(p, flux) { const ph = planetLabPhysics(Object.assign({}, p, { flux })); return { ph, cl: planetLabClimate(ph, p, flux) }; }
  function clampSpin(p, flux) { const ph = planetLabPhysics(Object.assign({}, p, { flux })); const lim = ph.breakH * 1.05; if (p.hours < lim) p.hours = +lim.toFixed(2); return ph; }

  // ---------- áp lên thiên thể ----------
  function colorsFor(p, ph, cl) {
    if (ph.rEnv > 0 && p.gas > 2) return ['#7fb2d9', '#3b6a9a'];
    return cl.state === 'liquid' ? ['#38bdf8', '#0284c7'] : cl.state === 'ice' ? ['#e0f2fe', '#7dd3fc'] : cl.state === 'steam' ? ['#facc15', '#a16207'] : ['#a8825a', '#6b4a2f'];
  }
  // Web Worker sinh texture 1024x512 ở luồng nền để không làm khựng khung hình
  let texWorker = null, workerSeq = 0;
  const workerJobs = new Map();
  function getTexWorker() {
    if (texWorker !== null) return texWorker;
    try {
      const code = `
        const makeNoise = ${makeNoise.toString()};
        const mixc = ${mixc.toString()};
        self.onmessage = function(e) {
          const { id, W, H, p, ph, cl } = e.data;
          const img = new Uint8ClampedArray(W * H * 4), dat = new Uint8ClampedArray(W * H * 4);
          const fbm = makeNoise(p.seed), fb2 = makeNoise(p.seed + 101);
          const cmf = p.iron / 100, hw = Math.min(W, 512), hh = hw >> 1, hm = new Float32Array(hw * hh);
          for (let y = 0; y < hh; y++) { const lat = (0.5 - (y + 0.5) / hh) * Math.PI, cy = Math.cos(lat), sy = Math.sin(lat);
            for (let x = 0; x < hw; x++) { const lon = ((x + 0.5) / hw) * 2 * Math.PI, X = cy * Math.cos(lon), Z = cy * Math.sin(lon);
              const wx = fb2(X * 2.3 + 9, sy * 2.3, Z * 2.3, 3) - 0.5, wy = fb2(X * 2.3, sy * 2.3 + 9, Z * 2.3, 3) - 0.5;
              const base = fbm((X + wx * 0.7) * 1.7 + 5, (sy + wy * 0.7) * 1.7, Z * 1.7, 7), ridge = 1 - Math.abs(fb2(X * 4, sy * 4, Z * 4, 4) * 2 - 1);
              hm[y * hw + x] = base * 0.82 + ridge * 0.18; } }
          const gasWorld = ph.rEnv > 0 && p.gas > 2, alb = new Float32Array(hw * hh);
          if (!gasWorld && (!ph.holdsAtmo || cl.state === 'dry')) {
            let s = (p.seed * 48271 + 7) >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
            const count = ph.holdsAtmo ? 90 : 420;
            for (let n = 0; n < count; n++) {
              const cy0 = 2 * rnd() - 1, la = Math.asin(cy0), lo = rnd() * 2 * Math.PI, rad = 0.012 + Math.pow(rnd(), 4) * 0.2, depth = 0.02 + rad * 0.45;
              const cx = Math.cos(la) * Math.cos(lo), cz = Math.cos(la) * Math.sin(lo), reach = rad * 1.5;
              const y0 = Math.max(0, Math.floor((0.5 - (la + reach) / Math.PI) * hh)), y1 = Math.min(hh - 1, Math.ceil((0.5 - (la - reach) / Math.PI) * hh));
              for (let y = y0; y <= y1; y++) { const lat = (0.5 - (y + 0.5) / hh) * Math.PI, c = Math.cos(lat), sy = Math.sin(lat);
                const half = Math.abs(la) + reach > 1.45 ? hw >> 1 : Math.ceil(reach / Math.max(0.1, c) / (2 * Math.PI) * hw), mid = Math.floor(lo / (2 * Math.PI) * hw);
                for (let k = -half; k <= half; k++) { const x = ((mid + k) % hw + hw) % hw, lon = ((x + 0.5) / hw) * 2 * Math.PI;
                  const d = Math.hypot(c * Math.cos(lon) - cx, sy - cy0, c * Math.sin(lon) - cz) / rad;
                  if (d < 1.5) { hm[y * hw + x] += d < 1 ? depth * (d * d - 0.7) : depth * 0.3 * (1.5 - d) * 2;
                    alb[y * hw + x] += (d < 0.75 ? -0.07 : d < 1.2 ? 0.16 * (1 - Math.abs(d - 1) * 4) : 0.03) * (rad > 0.07 ? 1 : 0.7); } } } }
          }
          let hs = hm;
          if (hw !== W) { hs = new Float32Array(W * H); const sx = hw / W, sy2 = hh / H;
            for (let y = 0; y < H; y++) { const fy = Math.min(hh - 1.001, Math.max(0, (y + 0.5) * sy2 - 0.5)), y0 = fy | 0, ty = fy - y0;
              for (let x = 0; x < W; x++) { let fx = (x + 0.5) * sx - 0.5; if (fx < 0) fx += hw; const x0 = fx | 0, x1 = (x0 + 1) % hw, tx = fx - x0;
                const a = hm[y0 * hw + x0] + (hm[y0 * hw + x1] - hm[y0 * hw + x0]) * tx, b = hm[(y0 + 1) * hw + x0] + (hm[(y0 + 1) * hw + x1] - hm[(y0 + 1) * hw + x0]) * tx;
                hs[y * W + x] = a + (b - a) * ty; } } }
          const eff = cl.state === 'liquid' || cl.state === 'ice' ? Math.max(p.ocean, Math.min(100, p.water * 4)) / 100 : 0;
          const samp = []; for (let i = 0; i < hs.length; i += 7) samp.push(hs[i]); samp.sort((a, b) => a - b);
          const sea = eff <= 0 ? -1 : eff >= 1 ? 2 : samp[Math.min(samp.length - 1, Math.floor(eff * samp.length))];
          const rust = [0.55, 0.27, 0.15], rockC = [0.42, 0.38, 0.32], grass = [0.16, 0.45, 0.17], dune = [0.7, 0.58, 0.36], snow = [0.96, 0.97, 1];
          const haze = ph.rEnv > 0 ? [0.55, 0.68, 0.82] : null, hazeA = Math.min(0.9, p.gas / 6);
          const storms = []; if (gasWorld) { let s = (p.seed * 69621 + 11) >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
            for (let n = 0; n < 9; n++) { const big = n === 0; storms.push({ la: (rnd() - 0.5) * (big ? 0.9 : 2.2), lo: rnd() * 2 * Math.PI, rx: big ? 0.34 : 0.05 + rnd() * 0.09, ry: big ? 0.17 : 0.025 + rnd() * 0.045,
              col: big ? [0.72, 0.36, 0.24] : rnd() < 0.6 ? [0.94, 0.95, 0.96] : [0.5, 0.36, 0.3] }); } }
          for (let y = 0; y < H; y++) { const lat = (0.5 - (y + 0.5) / H) * Math.PI, alat = Math.abs(lat);
            for (let x = 0; x < W; x++) { const hgt = hs[y * W + x]; let c;
              if (hgt < sea) { const d = Math.min(1, (sea - hgt) * 6);
                c = cl.state === 'ice' ? mixc([0.86, 0.93, 0.98], [0.7, 0.82, 0.92], d) : mixc([0.16, 0.45, 0.72], [0.02, 0.1, 0.32], d);
              } else { const e = sea < 0 ? hgt : Math.max(0, (hgt - sea) / Math.max(0.05, 1 - sea)), warm = cl.T > 300 ? 1 : 0;
                const lowland = cl.state === 'liquid' && p.water > 0.005 ? mixc(grass, dune, Math.min(1, Math.max(0, (alat < 0.35 ? 0.3 : 0.05) + warm * 0.3 + e * 0.4))) : mixc(rockC, dune, 0.4);
                c = mixc(lowland, rockC, Math.min(1, e * 1.6)); c = mixc(c, rust, Math.min(0.85, cmf * (cl.state === 'liquid' ? 0.3 : 0.9) + (cl.state === 'dry' ? 0.15 : 0)));
                if (cl.state === 'ice') c = mixc(c, snow, 0.8);
                else if (e > 0.72) c = mixc(c, snow, Math.min(1, (e - 0.72) * 5)); }
              const capAt = 1.15 - Math.min(0.3, (300 - cl.T) / 200) + (hs[y * W + ((x * 3 + y * 5) % W)] - 0.5) * 0.08 - (hgt - 0.5) * 0.55;
              const cap = cl.T < 300 && cl.state !== 'steam' ? Math.min(1, Math.max(0, (alat - capAt) * 22)) : 0;
              if (cap > 0 && !cl.eyeball) c = mixc(c, snow, 0.92 * cap);
              if (cl.snowball && !gasWorld) c = mixc(c, snow, 0.88);
              if (cl.eyeball && !gasWorld) {
                const lon = ((x + 0.5) / W) * 2 * Math.PI;
                const muStar = Math.cos(lat) * Math.cos(lon);
                const eyeEdge = 0.25 + (hgt - 0.5) * 0.22;
                const frost = Math.min(1, Math.max(0, (eyeEdge - muStar) * 4.2));
                if (frost > 0) c = mixc(c, snow, 0.94 * frost);
              }
              if (cl.state === 'steam') c = mixc(c, [0.9, 0.82, 0.62], 0.55);
              if (gasWorld) { let warp = 0, tint = null, ta = 0; const lon = ((x + 0.5) / W) * 2 * Math.PI;
                for (const st of storms) { const dy = (lat - st.la) / st.ry; if (Math.abs(dy) > 1.8) continue;
                  let dl = lon - st.lo; dl -= Math.round(dl / (2 * Math.PI)) * 2 * Math.PI; const dx = dl * Math.cos(lat) / st.rx, d = Math.hypot(dx, dy) + (hgt - 0.5) * 0.9; if (d > 1.8) continue;
                  const k = Math.max(0, 1 - d / 1.8), ang = Math.atan2(dy, dx) + k * 7;
                  warp += Math.sin(ang) * d * st.ry * k * 1.6;
                  const w = Math.min(1, Math.max(0, (1.1 - d) * 2.5)); if (w > ta) { ta = w * (0.7 + 0.3 * Math.sin(ang * 2 + d * 13)); tint = st.col; } }
                const t = lat + (hgt - 0.5) * 0.22 + warp, band = 0.5 + 0.28 * Math.sin(t * 17) + 0.16 * Math.sin(t * 41 + 1.7) + 0.06 * Math.sin(t * 97);
                c = mixc(mixc([0.22, 0.38, 0.55], [0.82, 0.86, 0.88], Math.min(1, Math.max(0, band))), [0.62, 0.52, 0.44], Math.max(0, Math.sin(t * 7 + 0.9)) * 0.35);
                if (tint) c = mixc(c, tint, ta); }
              else { if (haze) c = mixc(c, haze, hazeA);
                const a = alb[Math.floor(y * hh / H) * hw + Math.floor(x * hw / W)]; if (a) c = [c[0] * (1 + a * 2), c[1] * (1 + a * 2), c[2] * (1 + a * 2)]; }
              const k = (y * W + x) * 4; img[k] = c[0] * 255; img[k + 1] = c[1] * 255; img[k + 2] = c[2] * 255; img[k + 3] = 255; } }
          for (let i = 0; i < W * H; i++) { const wet = !gasWorld && hs[i] < sea && cl.state === 'liquid', k = i * 4;
            dat[k] = gasWorld ? 128 : Math.max(0, Math.min(1, hs[i] < sea ? sea : hs[i])) * 255; dat[k + 1] = wet ? 255 : 0; dat[k + 3] = 255; }
          self.postMessage({ id, W, H, img, dat }, [img.buffer, dat.buffer]);
        };`;
      const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
      texWorker = new Worker(url);
      texWorker.onmessage = (e) => {
        const cb = workerJobs.get(e.data.id); if (!cb) return;
        workerJobs.delete(e.data.id); cb(e.data);
      };
      texWorker.onerror = () => { texWorker = false; };
    } catch (err) { texWorker = false; }
    return texWorker;
  }
  function applyVisual(b) {
    const L = b.cfg.lab; if (!L) return;
    const ud = b.group.userData, flux = fluxOf(b), { ph, cl } = evaluate(L, flux);
    const colHex = colorsFor(L, ph, cl)[0];
    // Bản nhanh 256x128 đồng bộ (<10 ms, tránh giật UI & sẵn sàng ngay cho test), sau đó nâng cấp 1024x512 ở Web Worker
    const quick = makeTexture(256, 128, L, ph, cl);
    LABVIS.apply(b, quick, quick.dataMap, L, ph, cl, colHex);
    b.greenhouseK = cl.gh; b.cfg.greenhouseK = cl.gh;
    b.albedo = cl.albedo; b.cfg.albedo = cl.albedo;
    SPIN_HOURS[b.name] = L.locked ? 999999 : L.hours;
    b.flat = 1 - ph.f; b.lab = { ph, cl };
    if (ud.atmoMat) { ud.atmoMat.uniforms.uColor.value.set(colHex); ud.atmoMat.uniforms.uIntensity.value = !ph.holdsAtmo ? 0 : 0.7 + Math.min(1.6, L.gas / 4); }
    if (!ph.holdsAtmo && ud.atmoMat) { const am = b.group.children.find(m => m.material === ud.atmoMat); if (am) am.visible = false; }
    const tag = (b._labRev = (b._labRev || 0) + 1);
    const w = getTexWorker();
    if (w) {
      const id = ++workerSeq;
      workerJobs.set(id, ({ W, H, img, dat }) => {
        if (!bodies.includes(b) || b._labRev !== tag) return;
        const c1 = document.createElement('canvas'); c1.width = W; c1.height = H; c1.getContext('2d').putImageData(new ImageData(img, W, H), 0, 0);
        const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; c2.getContext('2d').putImageData(new ImageData(dat, W, H), 0, 0);
        LABVIS.apply(b, c1, c2, L, ph, cl, colHex);
      });
      w.postMessage({ id, W: 1024, H: 512, p: Object.assign({}, L), ph, cl });
    } else {
      setTimeout(() => {
        if (!bodies.includes(b) || b._labRev !== tag) return;
        const hi = makeTexture(1024, 512, L, ph, cl);
        LABVIS.apply(b, hi, hi.dataMap, L, ph, cl, colHex);
      }, 40);
    }
  }
  HOOKS.bodyAdd('planet-lab', {
    before(cfg) { if (cfg && cfg.lab) { cfg.texStyle = 'rocky'; SPIN_HOURS[cfg.name] = cfg.lab.hours; } },
    after(b, cfg) { if (b && cfg && cfg.lab) applyVisual(b); }
  }, 28);
  HOOKS.bodyUpdate('planet-lab', (body, m, customR, auto, next) => {
    if (body && body.cfg && body.cfg.lab && customR === null && auto) {      // sửa khối lượng ở bảng thông tin: giữ thành phần, tính lại bán kính/độ dẹt
      const L = body.cfg.lab; L.mass = Math.max(1e-4, m * EARTH_PER_SUN);
      const ph = clampSpin(L, fluxOf(body));
      next(body, m, ph.R * RE_KM, false);
      if (bodies.includes(body)) applyVisual(body);
      return;
    }
    return next(body, m, customR, auto);
  }, 28);
  HOOKS.step('planet-lab', (dt) => {                      // n-body đặt lại scale mỗi khung hình nên áp độ dẹt sau bước đó (không đè khi đang bị thủy triều kéo dãn)
    const st = mainStar();
    for (const b of bodies) {
      if (b.flat && !(b.tidalStress > 0.01)) {
        const mesh = b.group.userData.planetMesh;
        if (mesh) for (const m of mesh.parent.children) if (m.isMesh && m !== b.hitMesh && !(b.group.userData.ringMat && m.geometry && m.geometry.type === 'RingGeometry')) m.scale.set(1, b.flat, 1);
      }
      // Khóa thủy triều (Eyeball): luôn hướng mặt +X (đại dương ấm) về ngôi sao mẹ
      if (st && b.cfg && b.cfg.lab && b.cfg.lab.locked && !(b.tidalStress > 0.01)) {
        const mesh = b.group.userData.planetMesh;
        if (mesh) mesh.rotation.y = Math.atan2(-(st.pos.z - b.pos.z), st.pos.x - b.pos.x);
      }
    }
  }, 28);
  HOOKS.bodyRemove('planet-lab', {
    before(b) { if (b) b._labTexTmp = b.group && b.group.userData.labTex; },
    after(b) { if (b && b._labTexTmp) { b._labTexTmp.forEach(x => x.dispose()); delete b._labTexTmp; } }
  }, 28);

  // ---------- giao diện ----------
  const css = document.createElement('style');
  css.textContent = `
  #plab { position: fixed; z-index: 30; left: 316px; top: var(--hud-offset, 90px); width: min(340px, 94vw); max-height: calc(100vh - var(--hud-offset, 90px) - 16px); overflow: auto; display: none;
    background: rgba(8,13,26,0.96); border: 1px solid var(--border-strong, #334155); border-radius: 12px; padding: 10px 12px; font-size: 12px; color: #cbd5e1; }
  #plab.show { display: block; }
  @media (max-width: 760px) { #plab { left: 3vw; } }
  #plab .ph { display: flex; justify-content: space-between; align-items: center; color: #7dd3fc; font-weight: 600; margin-bottom: 8px; }
  #plab canvas { width: 100%; border-radius: 8px; display: block; background: #020617; }
  #plab label { display: block; margin-top: 8px; } #plab label b { color: #e2e8f0; }
  #plab input[type=range] { width: 100%; } #plab .dist { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
  #plab .dist input { width: 80px; background: #0b1220; color: #e2e8f0; border: 1px solid #334155; border-radius: 6px; padding: 3px 6px; }
  #plab .st { margin-top: 8px; padding: 8px; background: rgba(2,6,16,.6); border-radius: 8px; line-height: 1.55; color: #94a3b8; } #plab .st b { color: #7dd3fc; font-weight: 500; }
  #plab .st .warn { color: #fbbf24; } #plab .row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
  #plab button:disabled { opacity: .45; cursor: not-allowed; }`;
  document.head.appendChild(css);

  panel = document.createElement('div'); panel.id = 'plab';
  panel.innerHTML = `<div class="ph"><span>🛠️ Xưởng tạo hành tinh</span><button class="btn" id="plab-x" style="padding:3px 8px">✕</button></div>
    <canvas id="plab-prev" width="256" height="128"></canvas>
    <button class="btn" id="plab-seed" style="width:100%;margin-top:6px">🎲 Bề mặt khác</button>
    <label>Khối lượng: <b id="v-mass"></b><input type="range" id="s-mass" min="0" max="1000" step="1"></label>
    <label>Lõi sắt (% phần rắn): <b id="v-iron"></b><input type="range" id="s-iron" min="0" max="100" step="1"></label>
    <label>Nước (% khối lượng): <b id="v-water"></b><input type="range" id="s-water" min="0" max="60" step="0.01"></label>
    <label>Khí H/He (% khối lượng): <b id="v-gas"></b><input type="range" id="s-gas" min="0" max="20" step="0.05"></label>
    <label>Áp suất khí quyển (atm): <b id="v-atm"></b><input type="range" id="s-atm" min="0" max="1000" step="1"></label>
    <label>Tự quay: <b id="v-hours"></b><input type="range" id="s-hours" min="0" max="1000" step="1"></label>
    <label>Độ phủ đại dương (khi có nước lỏng): <b id="v-ocean"></b><input type="range" id="s-ocean" min="0" max="100" step="1"></label>
    <label><input type="checkbox" id="s-rings"> Vành đai (có bóng đổ)</label>
    <label><input type="checkbox" id="s-locked"> 👁️ Khóa thủy triều (Hành tinh Mắt Băng / Eyeball)</label>
    <div class="dist"><span>Cách sao (AU)</span><input type="number" id="s-dist" min="0.05" max="200" step="0.05"><span id="v-star" style="color:#64748b"></span></div>
    <div class="st" id="plab-stats"></div>
    <div class="row"><button class="btn btn-primary" id="plab-add">➕ Thêm vào vũ trụ</button><button class="btn" id="plab-apply" disabled>♻ Áp cho hành tinh đang chọn</button></div>`;
  document.body.appendChild(panel);
  prevCv = $('plab-prev'); prevCtx = prevCv.getContext('2d');

  const btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'btn-plab'; btn.style.cssText = 'width:100%;margin-top:8px'; btn.textContent = '🛠️ Xưởng tạo hành tinh';
  const hint = $('mode-hint'); hint.parentNode.insertBefore(btn, hint.nextSibling);
  btn.addEventListener('click', () => { panel.classList.toggle('show'); if (panel.classList.contains('show')) { syncDefaults(); refresh(true); } });
  $('plab-x').addEventListener('click', () => panel.classList.remove('show'));

  const massOf = (x) => 0.05 * Math.pow(10, x / 1000 * 3), massToX = (m) => Math.log10(m / 0.05) / 3 * 1000;
  const hoursOf = (x) => Math.pow(10, x / 1000 * Math.log10(400)), hoursToX = (h) => Math.log10(Math.max(1, h)) / Math.log10(400) * 1000;
  const atmOf = (x) => x <= 5 ? 0 : +(0.01 * Math.pow(10, (x / 1000) * 4)).toPrecision(2);
  const atmToX = (a) => a <= 0.005 ? 0 : Math.max(0, Math.min(1000, Math.log10(a / 0.01) / 4 * 1000));
  const fmt = (v, d = 2) => v.toFixed(d), SN = { dry: 'không có nước lỏng', ice: 'đóng băng', liquid: 'nước lỏng', steam: 'hơi nước (quá nóng)' };

  function syncDefaults() {
    $('s-mass').value = massToX(P.mass); $('s-iron').value = P.iron; $('s-water').value = P.water; $('s-gas').value = P.gas;
    $('s-atm').value = atmToX(P.atm !== undefined ? P.atm : 1); $('s-locked').checked = !!P.locked;
    $('s-hours').value = hoursToX(P.hours); $('s-ocean').value = P.ocean; $('s-dist').value = P.dist; $('s-rings').checked = !!P.rings;
  }
  function readInputs() {
    P.mass = massOf(+$('s-mass').value); P.iron = +$('s-iron').value; P.water = +$('s-water').value; P.gas = +$('s-gas').value;
    P.atm = atmOf(+$('s-atm').value); P.locked = $('s-locked').checked;
    P.hours = +hoursOf(+$('s-hours').value).toPrecision(2); P.ocean = +$('s-ocean').value; P.dist = Math.max(0.05, +$('s-dist').value || 1); P.rings = $('s-rings').checked;
  }
  function refresh(redrawNow) {
    const flux = fluxAtDist(P.dist), ph0 = planetLabPhysics(Object.assign({}, P, { flux })), lim = ph0.breakH * 1.05, clamped = P.hours < lim;
    if (clamped) { P.hours = +lim.toFixed(2); $('s-hours').value = hoursToX(P.hours); }
    const { ph, cl } = evaluate(P, flux), st = mainStar();
    $('v-mass').textContent = `${fmt(P.mass, P.mass < 1 ? 2 : 1)} M⊕`; $('v-iron').textContent = `${P.iron}%`; $('v-water').textContent = `${fmt(P.water)}%`;
    $('v-gas').textContent = `${fmt(P.gas)}%`; $('v-atm').textContent = P.atm <= 0 ? '0 atm (chân không)' : `${P.atm < 1 ? P.atm.toFixed(2) : P.atm < 10 ? P.atm.toFixed(1) : Math.round(P.atm)} atm`;
    $('v-hours').textContent = P.locked ? 'Khóa thủy triều' : `${fmt(P.hours, 1)} giờ/vòng`; $('v-ocean').textContent = `${P.ocean}%`;
    $('v-star').textContent = st ? `quanh ${st.name}` : '(chưa có sao: lấy 1 L☉)';
    const dens = ph.rho, T = cl.T;
    $('plab-stats').innerHTML = `Bán kính <b>${fmt(ph.R)} R⊕</b> (${Math.round(ph.R * RE_KM).toLocaleString('vi-VN')} km)${ph.rEnv > 0 ? ` · lớp khí +${fmt(ph.rEnv)}` : ''}<br>
      Mật độ <b>${fmt(dens)} g/cm³</b> · trọng lực <b>${fmt(ph.g)} m/s²</b> · thoát <b>${fmt(ph.vesc, 1)} km/s</b><br>
      Thành phần: sắt ${fmt(ph.ironPct, 1)}% · đá ${fmt(ph.rock, 1)}% · nước ${fmt(P.water)}% · khí ${fmt(P.gas)}%<br>
      Độ dẹt <b>${fmt(ph.f * 100)}%</b> · giới hạn vỡ do quay <b>${fmt(ph.breakH)} giờ</b><br>
      Nhiệt độ <b>${Math.round(T)} K (${Math.round(T - 273.15)}°C)</b> · Albedo <b>${fmt(cl.albedo)}</b> · ${cl.eyeball ? '👁️ Mắt Băng (ngày ' + Math.round(cl.Tday - 273.15) + '°C / đêm ' + Math.round(cl.Tnight - 273.15) + '°C)' : cl.snowball ? '❄️ Snowball Earth (đóng băng dây chuyền)' : SN[cl.state]}${!ph.holdsAtmo ? ' · <span class="warn">v thoát &lt; 5 km/s: không giữ được khí quyển</span>' : ''}
      ${clamped ? '<br><span class="warn">Tốc độ quay đã bị chặn ở 105% giới hạn vỡ.</span>' : ''}${!ph.inFit ? '<br><span class="warn">Ngoài miền mà công thức bán kính được kiểm chứng — chỉ mang tính minh họa.</span>' : ''}`;
    const sel = selectedBody && selectedBody.cfg && selectedBody.cfg.lab; $('plab-apply').disabled = !sel;
    dirty = true; if (redrawNow) drawPreview(); else { clearTimeout(texTimer); texTimer = setTimeout(drawPreview, 60); }
  }
  function drawPreview() {
    if (!dirty) return; dirty = false;
    const flux = fluxAtDist(P.dist), { ph, cl } = evaluate(P, flux);
    prevCtx.drawImage(makeTexture(256, 128, P, ph, cl), 0, 0);
  }
  panel.addEventListener('input', (e) => { if (e.target.id && e.target.id.startsWith('s-')) { readInputs(); refresh(false); } });
  $('plab-seed').addEventListener('click', () => { P.seed = (Math.random() * 1e6) | 0; refresh(true); });

  function snapshot() { return { mass: P.mass, iron: P.iron, water: P.water, gas: P.gas, atm: P.atm, locked: !!P.locked, hours: P.hours, ocean: P.ocean, seed: P.seed, rings: P.rings }; }
  $('plab-add').addEventListener('click', () => {
    readInputs(); refresh(true);
    const st = mainStar(), L = snapshot(), flux = fluxAtDist(P.dist), { ph, cl } = evaluate(P, flux), n = ++counter;
    const ang = Math.random() * Math.PI * 2, base = st ? st.pos : new THREE.Vector3();
    const pos = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).multiplyScalar(P.dist * AU_UNITS).add(base);
    const vel = st ? computeCircularOrbitVelocity(pos, st) : new THREE.Vector3(), [c1, c2] = colorsFor(P, ph, cl);
    const b = addBody({ name: `Hành Tinh Tự Tạo ${n}`, typeLabel: 'Hành tinh tự tạo', kind: 'planet', solarMass: P.mass / EARTH_PER_SUN, radiusKm: ph.R * RE_KM,
      color: c1, secColor: c2, texStyle: 'rocky', greenhouseK: cl.gh, distStr: `${fmt(P.dist)} AU`, lab: L,
      desc: `${fmt(P.mass)} M⊕, sắt ${fmt(ph.ironPct, 0)}%, đá ${fmt(ph.rock, 0)}%, nước ${fmt(P.water)}%, khí ${fmt(P.gas)}%, tự quay ${fmt(P.hours, 1)} giờ, độ dẹt ${fmt(ph.f * 100)}%.`,
      x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z });
    selectBody(b); flyCameraToBody(b); showToast(`🛠️ Đã tạo ${b.name}: ${SN[cl.state]}, ${Math.round(cl.T)} K`);
  });
  $('plab-apply').addEventListener('click', () => {
    const b = selectedBody; if (!b || !b.cfg || !b.cfg.lab) return;
    readInputs(); const L = snapshot(); b.cfg.lab = L;
    if (mainStar()) { const cur = b.pos.distanceTo(mainStar().pos) / AU_UNITS; if (Math.abs(cur - P.dist) / P.dist > 0.01) {
      const st = mainStar(), dir = new THREE.Vector3().subVectors(b.pos, st.pos); if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
      b.pos.copy(st.pos).addScaledVector(dir.normalize(), P.dist * AU_UNITS); b.vel.copy(computeCircularOrbitVelocity(b.pos, st)); b.trailPoints.length = 0; } }
    const ph = clampSpin(L, fluxOf(b)); b.cfg.radiusKm = ph.R * RE_KM;
    updateBodyPhysicalParams(b, P.mass / EARTH_PER_SUN, ph.R * RE_KM, false);
    applyVisual(b); b.desc = b.cfg.desc = `${fmt(L.mass)} M⊕, khí ${fmt(L.gas)}%, nước ${fmt(L.water)}%, tự quay ${fmt(L.hours, 1)} giờ, độ dẹt ${fmt(b.flat ? (1 - b.flat) * 100 : 0)}%.`;
    syncInspectorInputs(b); showToast(`♻ Đã cập nhật ${b.name}`);
  });
  setInterval(() => { if (!panel.classList.contains('show')) return; const sel = !!(selectedBody && selectedBody.cfg && selectedBody.cfg.lab); if ($('plab-apply').disabled === sel) $('plab-apply').disabled = !sel; }, 400);

  window.PLAB = { P, physics: planetLabPhysics, climate: planetLabClimate, evaluate, applyVisual, open: () => { panel.classList.add('show'); syncDefaults(); refresh(true); }, add: () => $('plab-add').click(), apply: () => $('plab-apply').click(), makeTexture };
  syncDefaults();
})();
