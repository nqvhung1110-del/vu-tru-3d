// ==================== N-BODY NHANH: sắp xếp theo x, cắt tỉa an toàn, cây Barnes–Hut ====================
// Cùng dữ liệu `nb` của js/13. Ba hàm đầu cho KẾT QUẢ GIỐNG HỆT vét cạn O(n²) (chỉ bỏ các cặp chắc chắn không ảnh hưởng):
//  - nbTimestepFast: t² nhỏ nhất theo cặp. Cặp cách nhau dx theo trục x có t² >= min(R^3/(G(mi+mmax)), R²/(4 vmax²)) với R² = dx²+ε²,
//    nên duyệt theo x tăng dần và dừng khi cả hai cận đều lớn hơn t²min hiện có.
//  - nbFindCollisionFast: cặp chạm có |dx| <= rad_i + rad_max, nên chỉ xét cửa sổ hẹp; chọn cặp có chỉ số (i,j) nhỏ nhất như vòng cũ.
//  - nbAccelTree: Barnes–Hut (θ = NB_THETA) cho lực. XẤP XỈ (sai số lực vài phần nghìn ở θ=0,5), nên chỉ dùng khi n >= NB_TREE_MIN
//    và không có vật đẩy (khối lượng âm làm trọng tâm khối vô nghĩa). Dưới ngưỡng, app vẫn dùng tổng cặp chính xác.
const NB_FAST_MIN = 64;       // từ số vật này mới đáng dùng sắp xếp theo x
const NB_TREE_MIN = 1500;     // từ số vật này mới dùng cây Barnes–Hut (đo thực tế: hoà vốn ở ~2000 vật, dưới đó tổng cặp nhanh hơn)
const NB_THETA = 0.5;         // tiêu chí mở nút: kích thước/khoảng cách < θ  (θ <= 0,577 bảo đảm vật nằm trong ô luôn mở ô đó)

function nbSortX() {          // hoán vị chỉ số theo x tăng dần; sắp chèn trên thứ tự cũ nên gần O(n) khi vị trí đổi ít
  const n = nb.n, x = nb.x;
  if (!nb.ord || nb.ord.length < n || nb.ordN !== n) {
    if (!nb.ord || nb.ord.length < n) nb.ord = new Int32Array(Math.max(n, 64) * 2);
    for (let i = 0; i < n; i++) nb.ord[i] = i;
    nb.ordN = n;
  }
  const o = nb.ord;
  for (let a = 1; a < n; a++) {
    const idx = o[a], xv = x[idx * 3]; let b = a - 1;
    while (b >= 0 && x[o[b] * 3] > xv) { o[b + 1] = o[b]; b--; }
    o[b + 1] = idx;
  }
  return o;
}

function nbTimestepFast(G) {
  // Tách vài vật NẶNG NHẤT ra xét với mọi vật (vét cạn O(nH)); các cặp còn lại là "nhẹ–nhẹ" dùng cận khối lượng nhẹ nhất nên cắt tỉa hiệu quả
  // (nếu không, một vật khổng lồ làm cận R³/(G(mi+mmax)) quá nhỏ và không cắt được gì). Kết quả vẫn bằng đúng vét cạn.
  const { n, x, v, m, dyn, gal } = nb, o = nbSortX(), H = Math.min(6, n);
  const heavy = nb.heavy || (nb.heavy = new Int32Array(8)), isH = nb.isH && nb.isH.length >= n ? nb.isH : (nb.isH = new Uint8Array(Math.max(n, 64) * 2));
  isH.fill(0, 0, n);
  for (let h = 0; h < H; h++) { let bj = -1; for (let i = 0; i < n; i++) if (!isH[i] && (bj < 0 || m[i] > m[bj])) bj = i; heavy[h] = bj; isH[bj] = 1; }
  let mL = 0, vMax2 = 0;                                       // mL: khối lượng lớn nhất trong nhóm nhẹ
  for (let i = 0; i < n; i++) {
    if (!isH[i] && m[i] > mL) mL = m[i];
    const k = i * 3, vv = v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]; if (vv > vMax2) vMax2 = vv;
  }
  let t2min = Infinity;
  const pair = (i, j) => {
    if ((!dyn[i] && !dyn[j]) || gal[i] !== gal[j]) return;
    const k = i * 3, l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], r2 = dx * dx + dy * dy + dz * dz + SOFT2;
    const tff2 = r2 * Math.sqrt(r2) / (G * (m[i] + m[j]));
    const dvx = v[l] - v[k], dvy = v[l + 1] - v[k + 1], dvz = v[l + 2] - v[k + 2], vv = dvx * dvx + dvy * dvy + dvz * dvz;
    const t2 = vv > 0 ? Math.min(tff2, r2 / vv) : tff2; if (t2 < t2min) t2min = t2;
  };
  for (let h = 0; h < H; h++) { const i = heavy[h]; for (let j = 0; j < n; j++) if (j !== i) pair(i, j); }   // trùng cặp nặng–nặng vô hại: min là idempotent
  for (let a = 0; a < n; a++) {
    const i = o[a]; if (isH[i]) continue;
    const k = i * 3, xi = x[k];
    for (let b = a + 1; b < n; b++) {
      const j = o[b]; if (isH[j]) continue;
      const dxs = x[j * 3] - xi, R2 = dxs * dxs + SOFT2;
      if (t2min < Infinity) {
        const b1 = R2 * Math.sqrt(R2) / (G * (m[i] + mL)), b2 = vMax2 > 0 ? R2 / (4 * vMax2) : Infinity, lim = t2min * (1 + 1e-9);
        if (b1 > lim && b2 > lim) break;
      }
      pair(i, j);
    }
  }
  return ETA_DT * Math.sqrt(t2min);
}

function nbFindCollisionFast() {
  const { n, x, rad, gal } = nb, list = nb.list, o = nbSortX();
  let rMax = 0; for (let i = 0; i < n; i++) if (rad[i] > rMax) rMax = rad[i];
  let bi = -1, bj = -1;
  for (let a = 0; a < n; a++) {
    const i = o[a], k = i * 3;
    for (let b = a + 1; b < n; b++) {
      const j = o[b], l = j * 3, dx = x[l] - x[k];
      if (dx > rad[i] + rMax) break;
      if (gal[i] !== gal[j]) continue;
      const dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2];
      const c = (rad[i] + rad[j]) * (rockyBody(list[i]) && rockyBody(list[j]) ? 1 : 0.85);
      if (dx * dx + dy * dy + dz * dz < c * c) {
        const lo = i < j ? i : j, hi = i < j ? j : i;
        if ((bi < 0 || lo < bi || (lo === bi && hi < bj)) && collisionCounts(list[lo], list[hi])) { bi = lo; bj = hi; }
      }
    }
  }
  return bi < 0 ? null : [list[bi], list[bj]];
}

// ---- Barnes–Hut ----
const nbt = { cap: 0, n: 0, cx: null, cy: null, cz: null, hs: null, ms: null, px: null, py: null, pz: null, ch: null, bi: null, cnt: null, leaf: null, stack: new Int32Array(1024), roots: [-1, -1] };
function nbtGrow(need) {
  if (need <= nbt.cap) return;
  const c = Math.max(need, nbt.cap * 2, 2048), old = nbt, f = () => new Float64Array(c);
  const g = { cx: f(), cy: f(), cz: f(), hs: f(), ms: f(), px: f(), py: f(), pz: f(), ch: new Int32Array(c * 8), bi: new Int32Array(c), cnt: new Int32Array(c), leaf: new Uint8Array(c) };
  if (old.cap) for (const k in g) g[k].set(old[k]);
  Object.assign(nbt, g); nbt.cap = c;
}
function nbtNode(cx, cy, cz, hs) {
  const id = nbt.n++; nbtGrow(id + 1);
  nbt.cx[id] = cx; nbt.cy[id] = cy; nbt.cz[id] = cz; nbt.hs[id] = hs; nbt.ms[id] = 0; nbt.px[id] = nbt.py[id] = nbt.pz[id] = 0;
  nbt.ch.fill(-1, id * 8, id * 8 + 8); nbt.bi[id] = -1; nbt.cnt[id] = 0; nbt.leaf[id] = 1;
  return id;
}
function nbtChild(node, o) {
  const h = nbt.hs[node] * 0.5;
  const id = nbtNode(nbt.cx[node] + ((o & 1) ? h : -h), nbt.cy[node] + ((o & 2) ? h : -h), nbt.cz[node] + ((o & 4) ? h : -h), h);
  nbt.ch[node * 8 + o] = id; return id;
}
function nbtOct(node, x, k) { return (x[k] >= nbt.cx[node] ? 1 : 0) | (x[k + 1] >= nbt.cy[node] ? 2 : 0) | (x[k + 2] >= nbt.cz[node] ? 4 : 0); }
function nbtAdd(node, i, x, m) { const k = i * 3, mi = m[i]; nbt.ms[node] += mi; nbt.px[node] += mi * x[k]; nbt.py[node] += mi * x[k + 1]; nbt.pz[node] += mi * x[k + 2]; nbt.cnt[node]++; }
function nbtInsert(root, i, x, m) {
  let node = root, depth = 0;
  for (;;) {
    if (nbt.cnt[node] === 0) { nbtAdd(node, i, x, m); nbt.bi[node] = i; return; }
    if (nbt.leaf[node]) {
      if (depth >= 40) { nbtAdd(node, i, x, m); return; }     // các vật trùng vị trí: gộp trong một lá
      const j = nbt.bi[node]; nbt.bi[node] = -1; nbt.leaf[node] = 0;
      const c = nbtChild(node, nbtOct(node, x, j * 3)); nbtAdd(c, j, x, m); nbt.bi[c] = j;
    }
    nbtAdd(node, i, x, m);
    const o = nbtOct(node, x, i * 3); let c = nbt.ch[node * 8 + o]; if (c < 0) c = nbtChild(node, o);
    node = c; depth++;
  }
}
function nbAccelTree(G) {
  const { n, x, m, a, dyn, gal } = nb;
  a.fill(0, 0, n * 3); nbt.n = 0;
  for (let g = 0; g < 2; g++) {                               // mỗi nhóm (thiên hà / thường) một cây riêng: chúng không tác dụng lên nhau
    let c = 0, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) if (gal[i] === g) { c++; for (let d = 0; d < 3; d++) { const v = x[i * 3 + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; } }
    if (!c) { nbt.roots[g] = -1; continue; }
    const hs = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9) * 0.5 * 1.0000001;
    const root = nbtNode((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, hs); nbt.roots[g] = root;
    for (let i = 0; i < n; i++) if (gal[i] === g) nbtInsert(root, i, x, m);
  }
  const st = nbt.stack, th2 = NB_THETA * NB_THETA;
  for (let i = 0; i < n; i++) {
    if (!dyn[i]) continue;
    const root = nbt.roots[gal[i]], k = i * 3, xi = x[k], yi = x[k + 1], zi = x[k + 2];
    let ax = 0, ay = 0, az = 0, sp = 0; st[sp++] = root;
    while (sp > 0) {
      const nd = st[--sp], ms = nbt.ms[nd]; if (ms === 0) continue;
      if (nbt.leaf[nd] && nbt.cnt[nd] === 1 && nbt.bi[nd] === i) continue;      // chính nó
      const inv = 1 / ms, dx = nbt.px[nd] * inv - xi, dy = nbt.py[nd] * inv - yi, dz = nbt.pz[nd] * inv - zi, r2 = dx * dx + dy * dy + dz * dz;
      const s = 2 * nbt.hs[nd];
      const h = nbt.hs[nd], inside = Math.abs(xi - nbt.cx[nd]) <= h && Math.abs(yi - nbt.cy[nd]) <= h && Math.abs(zi - nbt.cz[nd]) <= h;
      if (nbt.leaf[nd] || (!inside && s * s < th2 * r2)) {
        const q = r2 + SOFT2, f = G * ms / (q * Math.sqrt(q)); ax += dx * f; ay += dy * f; az += dz * f;
      } else { const b = nd * 8; for (let o = 0; o < 8; o++) { const c = nbt.ch[b + o]; if (c >= 0) st[sp++] = c; } }
    }
    a[k] += ax; a[k + 1] += ay; a[k + 2] += az;
  }
}
