// node tests/verify-nbody-fast.js : so nbody nhanh (js/13a) với vét cạn. Thời gian giả lập, không cần trình duyệt.
const fs = require('fs'), vm = require('vm'), path = require('path');
const SOFT2 = 0.0025, ETA_DT = 0.05;
const ctx = { nb: {} };       // nb dùng chung; mã nạp trong closure (hàm cục bộ) để đo tốc độ công bằng như trình duyệt
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '13a-nbody-fast.js'), 'utf8');
ctx.api = new Function('nb', 'SOFT2', 'ETA_DT', 'rockyBody', 'collisionCounts', src + ';return {nbTimestepFast,nbFindCollisionFast,nbAccelTree,nbSortX,NB_THETA};')(ctx.nb, SOFT2, ETA_DT, b => b.rocky, () => true);
const { nbTimestepFast, nbFindCollisionFast, nbAccelTree } = ctx.api;
let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const G = 1.3e-4; let ok = true; const fail = (m) => { ok = false; console.log('  ✗ ' + m); };

function makeSystem(n, kind) {
  const nb = ctx.nb; nb.n = n; nb.x = new Float64Array(n * 3); nb.v = new Float64Array(n * 3); nb.a = new Float64Array(n * 3);
  nb.m = new Float64Array(n); nb.rad = new Float64Array(n); nb.dyn = new Uint8Array(n); nb.gal = new Uint8Array(n); nb.rep = new Uint8Array(n); nb.ord = null; nb.list = [];
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    if (kind === 'disk') { const r = 5 + rnd() * 150, t = rnd() * 6.283; nb.x[k] = r * Math.cos(t); nb.x[k + 1] = (rnd() - 0.5) * 3; nb.x[k + 2] = r * Math.sin(t); const vc = Math.sqrt(G * 1e4 / r); nb.v[k] = -vc * Math.sin(t); nb.v[k + 2] = vc * Math.cos(t); }
    else { nb.x[k] = (rnd() - 0.5) * 100; nb.x[k + 1] = (rnd() - 0.5) * 100; nb.x[k + 2] = (rnd() - 0.5) * 100; nb.v[k] = (rnd() - 0.5) * 0.02; nb.v[k + 1] = (rnd() - 0.5) * 0.02; nb.v[k + 2] = (rnd() - 0.5) * 0.02; }
    nb.m[i] = i === 0 && kind === 'disk' ? 1e4 : Math.exp(rnd() * 6) * 0.01; nb.rad[i] = 0.2 + rnd() * 0.8; nb.dyn[i] = rnd() < 0.97 ? 1 : 0; nb.gal[i] = rnd() < 0.1 ? 1 : 0;
    nb.list.push({ rocky: rnd() < 0.5 });
  }
}
const brute = {
  timestep() { const { n, x, v, m, dyn, gal } = ctx.nb; let t2min = Infinity;
    for (let i = 0; i < n; i++) { const k = i * 3; for (let j = i + 1; j < n; j++) { if ((!dyn[i] && !dyn[j]) || gal[i] !== gal[j]) continue; const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], r2 = dx * dx + dy * dy + dz * dz + SOFT2, tff2 = r2 * Math.sqrt(r2) / (G * (m[i] + m[j])), dvx = v[l] - v[k], dvy = v[l + 1] - v[k + 1], dvz = v[l + 2] - v[k + 2], vv = dvx * dvx + dvy * dvy + dvz * dvz, t2 = vv > 0 ? Math.min(tff2, r2 / vv) : tff2; if (t2 < t2min) t2min = t2; } }
    return ETA_DT * Math.sqrt(t2min); },
  collision() { const { n, x, rad, gal, list } = ctx.nb;
    for (let i = 0; i < n; i++) { const k = i * 3; for (let j = i + 1; j < n; j++) { if (gal[i] !== gal[j]) continue; const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], c = (rad[i] + rad[j]) * (list[i].rocky && list[j].rocky ? 1 : 0.85); if (dx * dx + dy * dy + dz * dz < c * c) return [list[i], list[j]]; } } return null; },
  accel() { const { n, x, m, a, dyn, gal } = ctx.nb; a.fill(0, 0, n * 3);
    for (let i = 0; i < n; i++) { const k = i * 3; for (let j = i + 1; j < n; j++) { if ((!dyn[i] && !dyn[j]) || gal[i] !== gal[j]) continue; const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], r2 = dx * dx + dy * dy + dz * dz + SOFT2, inv = G / (r2 * Math.sqrt(r2)); if (dyn[i]) { const s = m[j] * inv; a[k] += dx * s; a[k + 1] += dy * s; a[k + 2] += dz * s; } if (dyn[j]) { const s = m[i] * inv; a[l] -= dx * s; a[l + 1] -= dy * s; a[l + 2] -= dz * s; } } } }
};

console.log('1) Bước thời gian: nhanh == vét cạn (bit-exact), nhiều hệ');
for (const [n, kind] of [[70, 'cube'], [300, 'cube'], [300, 'disk'], [1200, 'disk']]) {
  for (let rep = 0; rep < 3; rep++) { makeSystem(n, kind); const a = brute.timestep(), b = nbTimestepFast(G); if (a !== b) fail(`n=${n} ${kind}: ${a} vs ${b}`); }
}
console.log('2) Va chạm: cặp trả về giống hệt vét cạn (kể cả khi nhiều cặp chạm cùng lúc)');
for (const n of [70, 300, 1200]) for (let rep = 0; rep < 20; rep++) {
  makeSystem(n, 'cube'); const sc = 0.25 + rnd() * 2; for (let i = 0; i < n; i++) ctx.nb.rad[i] *= sc;
  const a = brute.collision(), b = nbFindCollisionFast(); if ((a && a[0]) !== (b && b[0]) || (a && a[1]) !== (b && b[1])) fail(`n=${n} rep=${rep}`);
}
console.log('3) Cây Barnes–Hut: sai số lực so với tổng cặp');
for (const [n, kind] of [[300, 'cube'], [1000, 'cube'], [1000, 'disk'], [3000, 'disk']]) {
  makeSystem(n, kind); brute.accel(); const ref = Float64Array.from(ctx.nb.a.subarray(0, n * 3)); nbAccelTree(G);
  let num = 0, den = 0, worst = 0; for (let i = 0; i < n; i++) { const k = i * 3, e = Math.hypot(ctx.nb.a[k] - ref[k], ctx.nb.a[k + 1] - ref[k + 1], ctx.nb.a[k + 2] - ref[k + 2]), r = Math.hypot(ref[k], ref[k + 1], ref[k + 2]); num += e * e; den += r * r; if (r > 0) worst = Math.max(worst, e / r); }
  const rms = Math.sqrt(num / den); console.log(`   n=${n} ${kind}: sai số RMS ${(rms * 100).toFixed(3)}%  tệ nhất ${(worst * 100).toFixed(2)}%`);
  if (rms > 0.01) fail(`RMS ${rms}`);
}
console.log('4) Tốc độ (ms/lần, node)');
for (const n of [400, 1000, 3000]) { makeSystem(n, 'disk'); const T = (f, r) => { for (let w = 0; w < 15; w++) f(); const t = process.hrtime.bigint(); for (let i = 0; i < r; i++) f(); return Number(process.hrtime.bigint() - t) / 1e6 / r; };
  const r = n > 1000 ? 5 : 30; console.log(`   n=${n}: lực vét cạn ${T(brute.accel, r).toFixed(2)} | cây ${T(() => nbAccelTree(G), r).toFixed(2)} | bước t vét cạn ${T(brute.timestep, r).toFixed(2)} | nhanh ${T(() => nbTimestepFast(G), r).toFixed(2)} | va chạm vét cạn ${T(brute.collision, r).toFixed(2)} | nhanh ${T(nbFindCollisionFast, r).toFixed(2)}`); }
console.log(ok ? 'N-body nhanh: ĐẠT' : 'N-body nhanh: KHÔNG ĐẠT'); process.exit(ok ? 0 : 1);
