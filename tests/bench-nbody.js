// node tests/bench-nbody.js — Benchmark hiệu năng N-body (ms/bước) ở mốc 100 / 400 / 1000 / 2000 vật thể
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const { performance } = require('perf_hooks');

const src13 = fs.readFileSync(path.join(root, 'js/13-nbody.js'), 'utf8');
const src13a = fs.readFileSync(path.join(root, 'js/13a-nbody-fast.js'), 'utf8');

const env = `
  const EARTH_PER_SUN = 332946, G_PHYSICAL = 1.0, AU_UNITS = 64, SECONDS_PER_YEAR = 31557600;
  let bodies = [], isPaused = false, timeSpeed = 86400, gravityMult = 1, elapsedSimSeconds = 0;
  const HOOKS = { collideBlocked: () => false, emit: () => {}, runStep: (dt, c) => c(dt) };
`;
const core = src13.slice(0, src13.indexOf('function stepPhysics'));
const api = new Function('performance', env + core + '\n' + src13a + '\nreturn { nb, nbEnsure, nbAccel, nbTimestep, nbFindCollision, nbVerlet, nbYoshida4, nbEnergy };')(performance);

function seedBodies(N) {
  api.nbEnsure(N);
  const { x, v, m, rad, dyn, rep, gal } = api.nb;
  api.nb.n = N; api.nb.conservative = true;
  api.nb.list = new Array(N);
  let s = 42;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) {
    const r = 10 + rnd() * 260, a = rnd() * Math.PI * 2;
    x[i * 3] = Math.cos(a) * r; x[i * 3 + 1] = (rnd() - 0.5) * 8; x[i * 3 + 2] = Math.sin(a) * r;
    v[i * 3] = -Math.sin(a) * 0.2; v[i * 3 + 1] = 0; v[i * 3 + 2] = Math.cos(a) * 0.2;
    m[i] = i === 0 ? 1.0 : 1e-6 * (1 + rnd() * 10);
    rad[i] = i === 0 ? 5 : 0.3;
    dyn[i] = 1; rep[i] = 0; gal[i] = 0;
    api.nb.list[i] = { kind: i === 0 ? 'star' : 'planet', solarMass: m[i], isBeingDragged: false, coolDown: 0 };
  }
}

console.log('N     | Thuật toán       | Accel (ms) | Timestep (ms) | Collide (ms) | 1 Verlet (ms) | Ước lượng FPS (16 sub)');
for (const [N, iters] of [[100, 30], [400, 12], [1000, 4], [2000, 3]]) {
  seedBodies(N);
  const tA0 = performance.now(); for (let i = 0; i < iters; i++) api.nbAccel(1.0); const tA = (performance.now() - tA0) / iters;
  const tT0 = performance.now(); for (let i = 0; i < iters; i++) api.nbTimestep(1.0); const tT = (performance.now() - tT0) / iters;
  const tC0 = performance.now(); for (let i = 0; i < iters; i++) api.nbFindCollision(); const tC = (performance.now() - tC0) / iters;
  const tV0 = performance.now(); for (let i = 0; i < iters; i++) api.nbVerlet(0.01, 1.0); const tV = (performance.now() - tV0) / iters;
  const algo = api.nb.tree ? 'Barnes-Hut θ=0.5' : 'Exact O(N²)+Fast';
  const fps = Math.min(60, 1000 / Math.max(1, (tV + tT + tC) * 16));
  console.log(
    String(N).padEnd(5), '|', algo.padEnd(16), '|',
    tA.toFixed(2).padStart(10), '|', tT.toFixed(2).padStart(13), '|',
    tC.toFixed(2).padStart(12), '|', tV.toFixed(2).padStart(13), '|',
    fps.toFixed(1).padStart(8) + ' fps'
  );
}
// So sánh sai số năng lượng 2 vật (quỹ đạo lệch tâm e=0.6): Verlet vs Yoshida bậc 4
seedBodies(2);
api.nb.x.set([0,0,0, 10,0,0]); api.nb.v.set([0,0,0, 0,0,Math.sqrt(1/10)*0.65]); api.nb.m.set([1, 1e-6]);
const e0v = api.nbEnergy(1.0).e; api.nbAccel(1.0);
for (let i = 0; i < 400; i++) api.nbVerlet(0.15, 1.0);
const errV = Math.abs(api.nbEnergy(1.0).e - e0v) / Math.abs(e0v);
api.nb.x.set([0,0,0, 10,0,0]); api.nb.v.set([0,0,0, 0,0,Math.sqrt(1/10)*0.65]);
const e0y = api.nbEnergy(1.0).e;
for (let i = 0; i < 400; i++) api.nbYoshida4(0.15, 1.0);
const errY = Math.abs(api.nbEnergy(1.0).e - e0y) / Math.abs(e0y);
console.log(`Độ chính xác quỹ đạo e=0.6 (h=0.15): Verlet |ΔE/E|=${errV.toExponential(2)} vs Yoshida-4 |ΔE/E|=${errY.toExponential(2)}`);
if (!(errY < errV * 0.2)) { console.error('YOSHIDA-4 KHÔNG CHÍNH XÁC HƠN VERLET'); process.exit(1); }
console.log('BENCHMARK: ĐẠT');
