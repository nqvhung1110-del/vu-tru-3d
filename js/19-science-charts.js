// ==================== BẢNG ĐỒ THỊ KHOA HỌC (mục 5) ====================
// • Biểu đồ Hertzsprung–Russell: nhiệt độ hiệu dụng (trục log, đảo chiều) – độ sáng (L☉, trục log) + vết tiến hóa của từng sao.
// • Khoảng cách – thời gian và vận tốc – thời gian của mọi thiên thể so với vật gốc (mặc định: vật nặng nhất / hành tinh mẹ).
// • Xuất toàn bộ dữ liệu đã ghi ra CSV (UTF-8 BOM, mở trực tiếp bằng Excel).
// Dữ liệu lấy mẫu mỗi ~50 ms thời gian thật, tự thưa dần (giữ ≤ 2400 điểm/đường) nên chạy lâu không tốn bộ nhớ.
const SCI = (function () {
  const MAXN = 2400, KM_PER_KPC = 3.0857e16, KM_PER_C = 299792.458;
  const store = { series: new Map(), lastT: -Infinity, firstT: 0, lastReal: 0, minDt: 0, count: 0 };
  const ui = { tab: 'hr', logY: true, ref: 'auto', hidden: new Set(), mouse: null, open: false, sig: '' };
  const providers = [];                                   // nguồn dữ liệu phụ: { active(), time() [giây], samples() }
  const PALETTE = ['#38bdf8', '#f97316', '#a3e635', '#e879f9', '#facc15', '#2dd4bf', '#f43f5e', '#818cf8', '#fb923c', '#4ade80', '#f0abfc', '#67e8f9', '#fda4af', '#d9f99d'];
  const $ = (id) => document.getElementById(id);

  // ---------- thu thập ----------
  function bodySamples() {
    const list = bodies.filter(b => b.kind !== 'galaxy');
    if (!list.length) return [];
    let g = ui.ref !== 'auto' ? list.find(b => b.id === ui.ref) : null;
    if (!g) g = list.reduce((a, b) => (b.solarMass > a.solarMass ? b : a));
    return list.map(b => {
      const stellar = b.kind === 'star' || b.kind === 'whitedwarf' || b.kind === 'neutron' || b.kind === 'magnetar';
      let T = NaN, L = NaN;
      if (stellar) {
        T = computeBodyTemperatureK(b);
        L = b.kind === 'star' ? b.luminosity : Math.pow(b.radiusKm / KM_PER_RSUN, 2) * Math.pow(T / 5778, 4);   // Stefan–Boltzmann
      }
      const ref = (ui.ref === 'auto' && b.parentBody && bodies.includes(b.parentBody)) ? b.parentBody : g;
      const isRef = b === ref;
      return { id: b.id, name: b.name, kind: b.kind, ref: isRef ? '—' : ref.name,
        d: isRef ? NaN : b.pos.distanceTo(ref.pos) * UNIT_KM, v: isRef ? NaN : b.vel.distanceTo(ref.vel) * UNIT_KM, T, L, m: b.solarMass };
    });
  }
  const mergerProvider = {
    active: () => typeof merger !== 'undefined' && merger !== null,
    time: () => merger.st.t * 1e6 * SECONDS_PER_YEAR,
    samples: () => {
      const [A, B] = merger.st.cores;
      const D = Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]);
      const V = Math.hypot(B.v[0] - A.v[0], B.v[1] - A.v[1], B.v[2] - A.v[2]) * KMS_PER_KPCMYR;
      return [{ id: 'merger-cores', name: 'Lõi thiên hà 2 so với lõi 1', kind: 'galaxy', ref: 'Lõi thiên hà 1', d: D * KM_PER_KPC, v: V, T: NaN, L: NaN, m: A.M + B.M }];
    }
  };
  providers.push(mergerProvider);

  function clearData() { store.series.clear(); store.lastT = -Infinity; store.minDt = 0; store.count = 0; refreshMeta(); }
  function activeProvider() { for (let i = providers.length - 1; i >= 0; i--) if (providers[i].active()) return providers[i]; return null; }
  function sample() {
    const prov = activeProvider();
    const t = prov ? prov.time() : elapsedSimSeconds;
    if (!isFinite(t)) return;
    if (t < store.lastT - 1e-9) clearData();               // đặt lại / chạy lại kịch bản
    if (t === store.lastT) return;
    const nowR = performance.now();
    if (nowR - store.lastReal < 50 || t - store.lastT < store.minDt) return;
    store.lastReal = nowR;
    const rows = prov ? prov.samples() : bodySamples();
    if (store.lastT === -Infinity) store.firstT = t;
    store.lastT = t; store.count++;
    let longest = 0;
    for (const r of rows) {
      let s = store.series.get(r.id);
      if (!s) { s = { id: r.id, name: r.name, kind: r.kind, ref: r.ref, color: PALETTE[store.series.size % PALETTE.length], t: [], d: [], v: [], T: [], L: [], m: [] }; store.series.set(r.id, s); }
      s.name = r.name; s.ref = r.ref;
      s.t.push(t); s.d.push(r.d); s.v.push(r.v); s.T.push(r.T); s.L.push(r.L); s.m.push(r.m);
      longest = Math.max(longest, s.t.length);
    }
    if (longest > MAXN) {                                   // thưa dần: giữ mỗi điểm thứ 2, nhân đôi bước lấy mẫu
      for (const s of store.series.values()) for (const k of ['t', 'd', 'v', 'T', 'L', 'm']) s[k] = s[k].filter((_, i) => i % 2 === 0);
      store.minDt = Math.max(store.minDt * 2, (store.lastT - store.firstT) / (MAXN * 0.5));
    }
  }

  // ---------- định dạng ----------
  const TIME_UNITS = [['ms', 1e-3], ['giây', 1], ['phút', 60], ['giờ', 3600], ['ngày', 86400], ['năm', SECONDS_PER_YEAR], ['nghìn năm', SECONDS_PER_YEAR * 1e3], ['triệu năm', SECONDS_PER_YEAR * 1e6], ['tỷ năm', SECONDS_PER_YEAR * 1e9]];
  function pickTimeUnit(span) { let u = TIME_UNITS[0]; for (const x of TIME_UNITS) if (span >= x[1] * 1.5) u = x; return u; }
  function pickDistUnit(maxKm) {
    if (maxKm >= KM_PER_KPC * 0.5) return ['kpc', KM_PER_KPC];
    if (maxKm >= KM_PER_LY * 0.5) return ['năm ánh sáng', KM_PER_LY];
    if (maxKm >= 1.5e7) return ['AU', KM_PER_AU];
    return ['km', 1];
  }
  function pickVelUnit(maxKms) { return maxKms > 3e4 ? ['c', KM_PER_C] : ['km/s', 1]; }
  const fmt = (v) => { const a = Math.abs(v); return a === 0 ? '0' : (a >= 1e5 || a < 1e-2) ? v.toExponential(1) : +v.toPrecision(3) + ''; };
  function niceTicks(lo, hi, n) {
    const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p, out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toPrecision(12));
    return out;
  }
  function prepCanvas(cv) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
    const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W: r.width, H: r.height };
  }
  function tempColor(T) { return T >= 20000 ? '#60a5fa' : T >= 8500 ? '#e0f2fe' : T >= 5200 ? '#fde047' : T >= 3900 ? '#fb923c' : '#f87171'; }

  // ---------- vẽ ----------
  const PAD = { l: 58, r: 14, t: 26, b: 38 };
  function frame(ctx, W, H, xlabel, ylabel) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(2,6,23,0.55)'; ctx.fillRect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(PAD.l + 0.5, PAD.t + 0.5, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    ctx.fillStyle = '#94a3b8'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(xlabel, PAD.l + (W - PAD.l - PAD.r) / 2, H - 6);
    ctx.save(); ctx.translate(13, PAD.t + (H - PAD.t - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(ylabel, 0, 0); ctx.restore();
  }
  function emptyMsg(ctx, W, H, msg) {
    ctx.fillStyle = '#64748b'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    const lines = msg.split('\n'); lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * 17));
  }
  function tooltip(ctx, W, H, x, y, lines) {
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
    const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 14, h = lines.length * 15 + 8;
    let tx = x + 12, ty = y - h - 6; if (tx + w > W - 4) tx = x - w - 12; if (ty < 2) ty = y + 12;
    ctx.fillStyle = 'rgba(8,13,26,0.94)'; ctx.strokeStyle = 'rgba(56,189,248,0.6)';
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(tx, ty, w, h, 6) : ctx.rect(tx, ty, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e2e8f0'; lines.forEach((l, i) => ctx.fillText(l, tx + 7, ty + 15 + i * 15));
  }

  function drawHR(cv) {
    const { ctx, W, H } = prepCanvas(cv);
    frame(ctx, W, H, 'Nhiệt độ hiệu dụng (K)  ← nóng        lạnh →', 'Độ sáng L / L☉');
    const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b;
    const lT0 = Math.log10(60000), lT1 = Math.log10(1500), lL0 = -5, lL1 = 7;
    const X = (T) => PAD.l + (lT0 - Math.log10(T)) / (lT0 - lT1) * pw, Y = (L) => PAD.t + (1 - (Math.log10(L) - lL0) / (lL1 - lL0)) * ph;
    ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const T of [50000, 30000, 20000, 10000, 7000, 5000, 3000, 2000]) {
      ctx.strokeStyle = 'rgba(148,163,184,0.14)'; ctx.beginPath(); ctx.moveTo(X(T), PAD.t); ctx.lineTo(X(T), PAD.t + ph); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.fillText(T >= 1000 ? T / 1000 + 'k' : T, X(T), PAD.t + ph + 13);
    }
    ctx.textAlign = 'right';
    for (let e = lL0; e <= lL1; e += 2) {
      const y = PAD.t + (1 - (e - lL0) / (lL1 - lL0)) * ph;
      ctx.strokeStyle = 'rgba(148,163,184,0.14)'; ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(PAD.l + pw, y); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.fillText('10' + String(e).replace('-', '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]), PAD.l - 5, y + 3);
    }
    // vạch phân loại quang phổ
    ctx.textAlign = 'center'; ctx.fillStyle = '#64748b';
    [['O', 45000], ['B', 18000], ['A', 8700], ['F', 6700], ['G', 5550], ['K', 4400], ['M', 2800]].forEach(([c, T]) => ctx.fillText(c, X(T), PAD.t - 8));
    // dãy chính (mô hình trong mô phỏng: T ∝ M^0.5, L ∝ M^3.5  =>  L = (T/5778)^7)
    ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(125,211,252,0.55)'; ctx.beginPath();
    for (let T = 2800, k = 0; T <= 45000; T *= 1.06, k++) { const L = Math.pow(T / 5778, 7); k ? ctx.lineTo(X(T), Y(L)) : ctx.moveTo(X(T), Y(L)); }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(125,211,252,0.7)'; ctx.font = '10px system-ui'; ctx.textAlign = 'left';
    ctx.fillText('Dãy chính', X(20000) + 6, Y(Math.pow(20000 / 5778, 7)) + 10);
    ctx.fillStyle = 'rgba(251,146,60,0.6)'; ctx.fillText('Nhánh khổng lồ đỏ', X(4300), Y(2000));
    ctx.fillStyle = 'rgba(226,232,240,0.55)'; ctx.fillText('Sao lùn trắng', X(22000), Y(3e-3));

    const hover = [];
    let n = 0;
    for (const s of store.series.values()) {
      if (ui.hidden.has(s.id) || !s.T.some(Number.isFinite)) continue;
      n++;
      ctx.strokeStyle = s.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.4; ctx.beginPath(); let started = false;
      for (let i = 0; i < s.t.length; i++) {
        if (!(s.T[i] > 0 && s.L[i] > 0)) continue;
        const x = X(Math.min(60000, Math.max(1500, s.T[i]))), y = Math.min(PAD.t + ph, Math.max(PAD.t, Y(s.L[i])));
        started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
      }
      ctx.stroke(); ctx.globalAlpha = 1;
      let i = s.t.length - 1; while (i > 0 && !(s.T[i] > 0 && s.L[i] > 0)) i--;
      if (!(s.T[i] > 0 && s.L[i] > 0)) continue;
      const x = X(Math.min(60000, Math.max(1500, s.T[i]))), y = Math.min(PAD.t + ph, Math.max(PAD.t, Y(s.L[i])));
      ctx.fillStyle = tempColor(s.T[i]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, s.kind === 'star' ? 5.5 : 4, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e2e8f0'; ctx.font = '10px system-ui'; ctx.textAlign = 'left'; ctx.fillText(s.name.replace(/ \(.*\)/, ''), x + 8, y + 3);
      hover.push({ x, y, lines: [s.name, `T = ${Math.round(s.T[i]).toLocaleString('vi-VN')} K`, `L = ${fmt(s.L[i])} L☉`, `M = ${fmt(s.m[i])} M☉`] });
    }
    if (!n) emptyMsg(ctx, W, H, 'Chưa có ngôi sao / sao lùn trắng / sao neutron nào.\nĐặt thêm "Sao 1 M☉" hoặc bấm tiến hóa Mặt Trời (tốc độ 1 tỷ năm/s) để thấy vết đi trên giản đồ.');
    if (ui.mouse) { let best = null, bd = 18; for (const h of hover) { const d = Math.hypot(h.x - ui.mouse.x, h.y - ui.mouse.y); if (d < bd) { bd = d; best = h; } } if (best) tooltip(ctx, W, H, best.x, best.y, best.lines); }
  }

  function drawLines(cv, key) {
    const { ctx, W, H } = prepCanvas(cv);
    const vis = [...store.series.values()].filter(s => !ui.hidden.has(s.id) && s[key].some(Number.isFinite));
    const isD = key === 'd';
    if (!vis.length) { frame(ctx, W, H, 'Thời gian mô phỏng', isD ? 'Khoảng cách' : 'Vận tốc'); emptyMsg(ctx, W, H, 'Chưa có dữ liệu. Bấm ▶ (bỏ tạm dừng) để bắt đầu ghi.'); return; }
    let t0 = Infinity, t1 = -Infinity, ymax = 0;
    for (const s of vis) { t0 = Math.min(t0, s.t[0]); t1 = Math.max(t1, s.t[s.t.length - 1]); for (const y of s[key]) if (y > ymax) ymax = y; }
    const [tu, tuS] = pickTimeUnit(t1 - t0), [yu, yuS] = isD ? pickDistUnit(ymax) : pickVelUnit(ymax);
    const log = ui.logY && vis.every(s => s[key].every(y => !Number.isFinite(y) || y > 0));
    let ymin = Infinity; for (const s of vis) for (const y of s[key]) if (y > 0 && y < ymin) ymin = y;
    let a = (log ? ymin : 0) / yuS, b = ymax / yuS; if (b <= a) b = a * 1.5 + 1e-9;
    if (log) { a = Math.pow(10, Math.floor(Math.log10(a) - 0.05)); b = Math.pow(10, Math.ceil(Math.log10(b) + 0.05)); } else b *= 1.06;
    const ta = (t0 - t0) / tuS, tb = Math.max((t1 - t0) / tuS, 1e-12);
    frame(ctx, W, H, `Thời gian mô phỏng (${tu})`, `${isD ? 'Khoảng cách' : 'Vận tốc'} (${yu})${log ? ' — log' : ''}`);
    const pw = W - PAD.l - PAD.r, ph = H - PAD.t - PAD.b;
    const X = (t) => PAD.l + ((t - t0) / tuS - ta) / (tb - ta) * pw;
    const Y = (y) => { const v = y / yuS; return PAD.t + (1 - (log ? (Math.log10(v) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) : (v - a) / (b - a))) * ph; };
    ctx.font = '10px system-ui'; ctx.fillStyle = '#94a3b8'; ctx.strokeStyle = 'rgba(148,163,184,0.14)';
    ctx.textAlign = 'center'; for (const v of niceTicks(ta, tb, 6)) { const x = PAD.l + (v - ta) / (tb - ta) * pw; ctx.beginPath(); ctx.moveTo(x, PAD.t); ctx.lineTo(x, PAD.t + ph); ctx.stroke(); ctx.fillText(fmt(v), x, PAD.t + ph + 13); }
    ctx.textAlign = 'right';
    const yt = log ? (() => { const o = []; for (let e = Math.round(Math.log10(a)); e <= Math.round(Math.log10(b)); e++) o.push(Math.pow(10, e)); return o; })() : niceTicks(a, b, 5);
    for (const v of yt) { const y = Y(v * yuS); if (y < PAD.t - 1 || y > PAD.t + ph + 1) continue; ctx.beginPath(); ctx.moveTo(PAD.l, y); ctx.lineTo(PAD.l + pw, y); ctx.stroke(); ctx.fillText(fmt(v), PAD.l - 5, y + 3); }
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, pw, ph); ctx.clip();
    ctx.lineWidth = 1.6; let best = null, bd = 14;
    for (const s of vis) {
      ctx.strokeStyle = s.color; ctx.beginPath(); let st = false;
      for (let i = 0; i < s.t.length; i++) {
        const y = s[key][i]; if (!(y > 0) && log || !Number.isFinite(y)) { st = false; continue; }
        const px = X(s.t[i]), py = Y(y); st ? ctx.lineTo(px, py) : ctx.moveTo(px, py); st = true;
        if (ui.mouse) { const d = Math.hypot(px - ui.mouse.x, py - ui.mouse.y); if (d < bd) { bd = d; best = { px, py, s, i }; } }
      }
      ctx.stroke();
    }
    ctx.restore();
    if (best) {
      const { px, py, s, i } = best; ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 6.2832); ctx.fill();
      tooltip(ctx, W, H, px, py, [s.name, `t = ${fmt((s.t[i] - t0) / tuS)} ${tu}`, `${isD ? 'd' : 'v'} = ${fmt(s[key][i] / yuS)} ${yu}`, `so với: ${s.ref}`]);
    }
  }

  // ---------- Đường cong quay Ngân Hà (Có vs Không có Vật Chất Tối) ----------
  function drawMWCurve(cv) {
    const { ctx, W, H } = setupCanvas(cv);
    const pad = { l: 56, r: 22, t: 24, b: 36 }, pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const G = 4.3009e-6, M = { bh: 4.3e6, bulge: 9e9, ab: 0.5, disk: 6.5e10, ad: 3, bd: 0.3, halo: 6.2e11, rs: 16 };
    const k = M.ad + M.bd;
    const vBary = (R) => Math.sqrt(G * M.bh / R + G * M.bulge * R / Math.pow(R + M.ab, 2) + G * M.disk * R * R / Math.pow(R * R + k * k, 1.5));
    const vDM = (R) => { const x = R / M.rs; return Math.sqrt(Math.max(0, G * M.halo * (Math.log(1 + x) - x / (1 + x)) / R)); };
    const vTot = (R) => (window.MW && MW.vc) ? MW.vc(R) : Math.hypot(vBary(R), vDM(R));
    const maxR = 25, maxV = 300;
    const X = (R) => pad.l + (R / maxR) * pw, Y = (V) => pad.t + ph - (V / maxV) * ph;

    ctx.strokeStyle = 'rgba(148,163,184,0.14)'; ctx.lineWidth = 1;
    ctx.font = '10px system-ui'; ctx.fillStyle = '#94a3b8';
    for (let r = 0; r <= maxR; r += 5) {
      const x = X(r); ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(r + ' kpc', x, pad.t + ph + 14);
    }
    for (let v = 0; v <= maxV; v += 50) {
      const y = Y(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(v + '', pad.l - 6, y + 3);
    }
    ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.strokeRect(pad.l, pad.t, pw, ph);
    ctx.fillStyle = '#cbd5e1'; ctx.textAlign = 'center'; ctx.fillText('Bán kính tính từ tâm Ngân Hà (kpc)', pad.l + pw / 2, H - 6);
    ctx.save(); ctx.translate(14, pad.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('Vận tốc quỹ đạo tròn (km/s)', 0, 0); ctx.restore();

    const plot = (fn, color, dash, width) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 1; i <= 160; i++) {
        const R = 0.25 + (i / 160) * (maxR - 0.25), x = X(R), y = Y(Math.min(maxV, fn(R)));
        i === 1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.restore();
    };
    plot(vTot, '#38bdf8', null, 2.4);
    plot(vBary, '#f97316', [6, 4], 1.8);
    plot(vDM, '#c084fc', [3, 3], 1.6);

    // Đánh dấu Mặt Trời (R = 8.2 kpc)
    const rSun = 8.2, vSun = vTot(rSun);
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(X(rSun), Y(vSun), 4.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.textAlign = 'left'; ctx.fillText(`☀ Mặt Trời (${rSun} kpc, ${vSun.toFixed(0)} km/s)`, X(rSun) + 8, Y(vSun) - 6);

    // Chú giải nhanh góc trên phải
    const lg = [['Tổng thực tế (có vật chất tối)', '#38bdf8'], ['Chỉ vật chất thấy được (sao + hố đen)', '#f97316'], ['Riêng quầng vật chất tối (NFW)', '#c084fc']];
    lg.forEach(([txt, col], idx) => {
      ctx.fillStyle = col; ctx.fillRect(pad.l + pw - 215, pad.t + 8 + idx * 15, 12, 3);
      ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left'; ctx.fillText(txt, pad.l + pw - 198, pad.t + 13 + idx * 15);
    });

    if (ui.mouse && ui.mouse.x >= pad.l && ui.mouse.x <= pad.l + pw && ui.mouse.y >= pad.t && ui.mouse.y <= pad.t + ph) {
      const R = Math.max(0.25, ((ui.mouse.x - pad.l) / pw) * maxR);
      const vt = vTot(R), vb = vBary(R), vd = vDM(R);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(ui.mouse.x, pad.t); ctx.lineTo(ui.mouse.x, pad.t + ph); ctx.stroke();
      tooltip(ctx, W, H, ui.mouse.x, Y(vt), [
        `R = ${R.toFixed(2)} kpc (${(R * 3261.56).toFixed(0)} ly)`,
        `Tổng (có DM): ${vt.toFixed(1)} km/s`,
        `Chỉ sao/khí: ${vb.toFixed(1)} km/s`,
        `Quầng DM (NFW): ${vd.toFixed(1)} km/s`
      ]);
    }
  }

  // ---------- giao diện ----------
  function refreshLegend() {
    const box = $('sci-legend'); const sig = [...store.series.values()].map(s => s.id + s.name + ui.hidden.has(s.id) + ui.tab).join('|');
    if (box._sig === sig) return; box._sig = sig; box.textContent = '';
    for (const s of store.series.values()) {
      if (ui.tab === 'hr' && !s.T.some(Number.isFinite)) continue;
      if (ui.tab !== 'hr' && !s[ui.tab].some(Number.isFinite)) continue;
      const chip = document.createElement('button'); chip.className = 'sci-chip' + (ui.hidden.has(s.id) ? ' off' : '');
      const dot = document.createElement('i'); dot.style.background = s.color; chip.append(dot, document.createTextNode(s.name.replace(/ \(.*\)/, '')));
      chip.title = s.name; chip.addEventListener('click', () => { ui.hidden.has(s.id) ? ui.hidden.delete(s.id) : ui.hidden.add(s.id); render(); });
      box.appendChild(chip);
    }
  }
  function refreshRefSelect() {
    const list = bodies.filter(b => b.kind !== 'galaxy'), sig = list.map(b => b.id).join(',') + ui.ref;
    const sel = $('sci-ref'); if (sel._sig === sig) return; sel._sig = sig;
    sel.textContent = ''; const o = document.createElement('option'); o.value = 'auto'; o.textContent = 'Tự động (vật nặng nhất / hành tinh mẹ)'; sel.appendChild(o);
    for (const b of list) { const e = document.createElement('option'); e.value = b.id; e.textContent = b.name; sel.appendChild(e); }
    sel.value = list.some(b => b.id === ui.ref) ? ui.ref : 'auto';
  }
  function refreshMeta() {
    const el = $('sci-meta'); if (!el) return;
    const n = Math.max(0, ...[...store.series.values()].map(s => s.t.length));
    el.textContent = n ? `${n} mẫu · ${store.series.size} đường` : 'đang chờ dữ liệu…';
  }
  function render() {
    if (!ui.open) return;
    const cv = $('sci-canvas'); refreshRefSelect(); refreshLegend(); refreshMeta();
    $('sci-ctrl-line').style.display = (ui.tab === 'hr' || ui.tab === 'mw') ? 'none' : '';
    $('sci-legend').style.display = ui.tab === 'mw' ? 'none' : '';
    $('sci-note').textContent = ui.tab === 'hr'
      ? 'Mô hình sao trong mô phỏng: T ∝ M^0,5 và L ∝ M^3,5 trên dãy chính; lúc khổng lồ đỏ T ≈ 3.150 K; lùn trắng tính L theo Stefan–Boltzmann. Muốn thấy vết tiến hóa: chọn tốc độ "1 tỷ năm/s".'
      : ui.tab === 'mw'
      ? 'Đường cong quay phẳng của Ngân Hà (hố đen + phần phình Hernquist + đĩa Miyamoto–Nagai + quầng vật chất tối NFW). Thiếu vật chất tối, tốc độ quay ngoài rìa sẽ giảm kiểu Kepler.'
      : (ui.tab === 'd' ? 'Khoảng cách tính từ vật gốc (vật nặng nhất, hoặc hành tinh mẹ với vệ tinh). Rê chuột lên đường để xem giá trị.' : 'Độ lớn vận tốc tương đối so với vật gốc. Rê chuột lên đường để xem giá trị.');
    if (ui.tab === 'hr') drawHR(cv); else if (ui.tab === 'mw') drawMWCurve(cv); else drawLines(cv, ui.tab);
  }
  function exportCSV() {
    if (!store.series.size) { showToast('Chưa có dữ liệu để xuất'); return; }
    const rows = [['thoi_gian_s', 'thoi_gian_nam', 'ten_vat_the', 'loai', 'vat_goc', 'khoang_cach_km', 'khoang_cach_AU', 'van_toc_km_s', 'nhiet_do_K', 'do_sang_Lsun', 'khoi_luong_Msun']];
    const num = (v) => Number.isFinite(v) ? (+v.toPrecision(9)).toString() : '';
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const all = [];
    for (const s of store.series.values()) for (let i = 0; i < s.t.length; i++) all.push([s.t[i], s, i]);
    all.sort((x, y) => x[0] - y[0]);
    for (const [t, s, i] of all) rows.push([num(t), num(t / SECONDS_PER_YEAR), q(s.name), s.kind, q(s.ref), num(s.d[i]), num(s.d[i] / KM_PER_AU), num(s.v[i]), num(s.T[i]), num(s.L[i]), num(s.m[i])]);
    const blob = new Blob(['\ufeff' + rows.map(r => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'), ts = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    a.href = URL.createObjectURL(blob); a.download = `universe-sandbox_${currentScenario}_${ts}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast(`📥 Đã xuất ${all.length.toLocaleString('vi-VN')} dòng dữ liệu (CSV)`);
  }
  function setOpen(on) {
    ui.open = on; const p = $('sci-panel'); p.classList.toggle('show', on); $('btn-sci').classList.toggle('active', on);
    if (on) { if (!p._placed) { p._placed = true; const w = Math.min(640, window.innerWidth - 24); p.style.width = w + 'px'; p.style.left = Math.max(8, (window.innerWidth - w) / 2) + 'px'; p.style.top = Math.max(70, window.innerHeight - 560) + 'px'; } render(); }
  }
  function init() {
    $('btn-sci').addEventListener('click', () => setOpen(!ui.open));
    $('sci-close').addEventListener('click', () => setOpen(false));
    document.querySelectorAll('#sci-tabs [data-tab]').forEach(b => b.addEventListener('click', () => {
      ui.tab = b.dataset.tab; document.querySelectorAll('#sci-tabs [data-tab]').forEach(x => x.classList.toggle('active', x === b)); render();
    }));
    $('sci-log').addEventListener('change', (e) => { ui.logY = e.target.checked; render(); });
    $('sci-ref').addEventListener('change', (e) => { ui.ref = e.target.value; clearData(); render(); });
    $('sci-clear').addEventListener('click', () => { clearData(); render(); });
    $('sci-csv').addEventListener('click', exportCSV);
    const cv = $('sci-canvas');
    cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); ui.mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; render(); });
    cv.addEventListener('pointerleave', () => { ui.mouse = null; render(); });
    const head = $('sci-head'), p = $('sci-panel'); let drag = null;
    head.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = { dx: e.clientX - p.offsetLeft, dy: e.clientY - p.offsetTop }; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', (e) => { if (!drag) return; p.style.left = Math.min(window.innerWidth - 60, Math.max(-p.offsetWidth + 80, e.clientX - drag.dx)) + 'px'; p.style.top = Math.min(window.innerHeight - 40, Math.max(0, e.clientY - drag.dy)) + 'px'; });
    head.addEventListener('pointerup', () => { drag = null; });
    setInterval(() => { if (ui.open && !ui.mouse) render(); }, 250);
    window.addEventListener('resize', render);
  }

  // móc vào vòng mô phỏng và đổi kịch bản
  HOOKS.step('charts', sample, 19);
  HOOKS.load('charts', { after(name) { clearData(); ui.hidden.clear(); ui.ref = 'auto'; const l = $('sci-legend'); if (l) l._sig = ''; if (ui.open) render(); } }, 19);
  init();
  return { clear: clearData, sample, addProvider: (p) => providers.push(p), exportCSV, setOpen, _store: store };
})();