// ==================== TÍCH PHÂN N-BODY: Velocity Verlet, bước thời gian thích ứng ====================
const SOFT2 = 0.0025;               // làm mềm Plummer ε² (đơn vị cảnh²) — chỉ chống chia cho 0
const ETA_DT = 0.05;                // bước ≤ 5% thời gian rơi tự do/băng ngang cục bộ (~125 bước / quỹ đạo tròn)
const MAX_SUBSTEPS = 240;           // trần số bước/khung hình; vượt thì chạy chậm lại thay vì mất chính xác
const PHYS_MAX_ADVANCE = 86400 * 45;
const nb = { cap: 0, n: 0, list: [], x: null, v: null, a: null, m: null, rad: null, dyn: null, rep: null, gal: null,
  sig: '', sigBase: null, e0: 0, escale: 1, hist: [], maxErr: 0, curErr: 0, sampleAcc: 0, conservative: true,
  h: 0, steps: 0, achieved: 1, mode: 'verlet' };
function nbEnsure(n) {
  if (n <= nb.cap) return;
  const c = Math.max(n, nb.cap * 2, 32); nb.cap = c;
  nb.x = new Float64Array(c * 3); nb.v = new Float64Array(c * 3); nb.a = new Float64Array(c * 3);
  nb.m = new Float64Array(c); nb.rad = new Float64Array(c);
  nb.dyn = new Uint8Array(c); nb.rep = new Uint8Array(c); nb.gal = new Uint8Array(c);
}
function nbResetBaseline(clear) { nb.sigBase = null; if (clear) { nb.hist.length = 0; nb.maxErr = 0; nb.curErr = 0; } }
function nbGather(G) {
  const list = nb.list; list.length = 0;
  for (const b of bodies) if (!b._rails) list.push(b);
  const n = list.length; nbEnsure(n);
  const { x, v, m, rad, dyn, rep, gal } = nb;
  let msum = 0, nPin = 0, nDrag = 0, nRep = 0;
  for (let i = 0; i < n; i++) {
    const b = list[i], k = i * 3;
    x[k] = b.pos.x; x[k + 1] = b.pos.y; x[k + 2] = b.pos.z;
    const d = (b.isPinned || b.isBeingDragged) ? 0 : 1;
    if (d) { v[k] = b.vel.x; v[k + 1] = b.vel.y; v[k + 2] = b.vel.z; } else { v[k] = v[k + 1] = v[k + 2] = 0; }
    m[i] = b.solarMass; rad[i] = b.radius; dyn[i] = d; rep[i] = b.isRepulsor ? 1 : 0; gal[i] = b.kind === 'galaxy' ? 1 : 0;
    msum += b.solarMass; if (b.isPinned) nPin++; if (b.isBeingDragged) nDrag++; if (b.isRepulsor) nRep++;
  }
  nb.n = n; nb.conservative = nRep === 0;
  nb.sig = n + '|' + msum.toPrecision(10) + '|' + nPin + '|' + nDrag + '|' + nRep + '|' + G.toExponential(5);
}
function nbAccel(G) {
  if (nb.n >= NB_TREE_MIN && nb.conservative) { nb.tree = true; return nbAccelTree(G); }   // hàng nghìn vật: Barnes–Hut (xấp xỉ, js/13a)
  nb.tree = false;
  const { n, x, m, a, dyn, rep, gal } = nb;
  a.fill(0, 0, n * 3);
  for (let i = 0; i < n; i++) {
    const k = i * 3, di = dyn[i];
    for (let j = i + 1; j < n; j++) {
      const dj = dyn[j];
      if ((!di && !dj) || gal[i] !== gal[j]) continue;
      const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2];
      const r2 = dx * dx + dy * dy + dz * dz + SOFT2, inv = G / (r2 * Math.sqrt(r2));
      if (di) { const s = m[j] * inv * (rep[j] ? -1 : 1); a[k] += dx * s; a[k + 1] += dy * s; a[k + 2] += dz * s; }
      if (dj) { const s = m[i] * inv * (rep[i] ? -1 : 1); a[l] -= dx * s; a[l + 1] -= dy * s; a[l + 2] -= dz * s; }
    }
  }
}
function nbTimestep(G) {
  if (nb.n >= NB_FAST_MIN) return nbTimestepFast(G);   // cùng kết quả, cắt tỉa theo trục x (js/13a)
  const { n, x, v, m, dyn, gal } = nb; let t2min = Infinity;
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    for (let j = i + 1; j < n; j++) {
      if ((!dyn[i] && !dyn[j]) || gal[i] !== gal[j]) continue;
      const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2];
      const r2 = dx * dx + dy * dy + dz * dz + SOFT2;
      const tff2 = r2 * Math.sqrt(r2) / (G * (m[i] + m[j]));
      const dvx = v[l] - v[k], dvy = v[l + 1] - v[k + 1], dvz = v[l + 2] - v[k + 2], vv = dvx * dvx + dvy * dvy + dvz * dvz;
      const t2 = vv > 0 ? Math.min(tff2, r2 / vv) : tff2;
      if (t2 < t2min) t2min = t2;
    }
  }
  return ETA_DT * Math.sqrt(t2min);
}
function nbVerlet(h, G) {                         // kick–drift–kick (a đã hợp lệ ở đầu bước, cập nhật cuối bước)
  const { n, x, v, a, dyn } = nb, hh = 0.5 * h;
  for (let i = 0; i < n; i++) if (dyn[i]) { const k = i * 3;
    v[k] += a[k] * hh; v[k + 1] += a[k + 1] * hh; v[k + 2] += a[k + 2] * hh;
    x[k] += v[k] * h; x[k + 1] += v[k + 1] * h; x[k + 2] += v[k + 2] * h; }
  nbAccel(G);
  for (let i = 0; i < n; i++) if (dyn[i]) { const k = i * 3; v[k] += a[k] * hh; v[k + 1] += a[k + 1] * hh; v[k + 2] += a[k + 2] * hh; }
}
function nbEuler(h, G) {                          // bộ tích phân cũ (Euler nửa ẩn, bước cố định) — giữ lại để so sánh
  nbAccel(G);
  const { n, x, v, a, dyn } = nb;
  for (let i = 0; i < n; i++) if (dyn[i]) { const k = i * 3;
    v[k] += a[k] * h; v[k + 1] += a[k + 1] * h; v[k + 2] += a[k + 2] * h;
    x[k] += v[k] * h; x[k + 1] += v[k + 1] * h; x[k + 2] += v[k + 2] * h; }
}
function nbEnergy(G) {
  const { n, x, v, m, dyn, gal } = nb; let ke = 0, pe = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    if (dyn[i]) ke += 0.5 * m[i] * (v[k] * v[k] + v[k + 1] * v[k + 1] + v[k + 2] * v[k + 2]);
    for (let j = i + 1; j < n; j++) {
      if ((!dyn[i] && !dyn[j]) || gal[i] !== gal[j]) continue;
      const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2];
      pe -= G * m[i] * m[j] / Math.sqrt(dx * dx + dy * dy + dz * dz + SOFT2);   // cùng thế Plummer với lực => bảo toàn thật
    }
  }
  return { e: ke + pe, scale: ke + Math.abs(pe) };
}
function nbSampleEnergy(G, dtReal) {
  nb.sampleAcc += dtReal;
  if (nb.sampleAcc < 0.25 && nb.sig === nb.sigBase) return;
  nb.sampleAcc = 0;
  const en = nbEnergy(G);
  if (nb.sig !== nb.sigBase) { nb.sigBase = nb.sig; nb.e0 = en.e; nb.escale = Math.max(en.scale, 1e-300); nb.hist.length = 0; nb.maxErr = 0; }
  const err = Math.abs(en.e - nb.e0) / nb.escale;
  nb.curErr = err; if (err > nb.maxErr) nb.maxErr = err;
  nb.hist.push(err); if (nb.hist.length > 240) nb.hist.shift();
}
function nbFindCollision() {
  if (nb.n >= NB_FAST_MIN) return nbFindCollisionFast();   // cùng kết quả, quét theo trục x (js/13a)
  const { n, x, rad, gal } = nb, list = nb.list;
  for (let i = 0; i < n; i++) {
    const k = i * 3;
    for (let j = i + 1; j < n; j++) {
      if (gal[i] !== gal[j]) continue;
      const l = j * 3, dx = x[l] - x[k], dy = x[l + 1] - x[k + 1], dz = x[l + 2] - x[k + 2], c = (rad[i] + rad[j]) * (rockyBody(list[i]) && rockyBody(list[j]) ? 1 : 0.85);   // đá: chạm tại đúng bề mặt để bắt được va sượt
      if (dx * dx + dy * dy + dz * dz < c * c && collisionCounts(list[i], list[j])) return [list[i], list[j]];
    }
  }
  return null;
}
function nbScatter() {
  const { n, x, v, dyn } = nb, list = nb.list;
  for (let i = 0; i < n; i++) if (dyn[i]) { const b = list[i], k = i * 3; b.pos.set(x[k], x[k + 1], x[k + 2]); b.vel.set(v[k], v[k + 1], v[k + 2]); }
}
function updateRails(adv, G) {                    // vệ tinh "đi trên ray" quanh hành tinh mẹ (quỹ đạo giải tích, không phải N-body)
  for (const b of bodies) if (b._rails) {
    const P = b.parentBody, R = b.orbitRadius, omega = Math.sqrt(G * P.solarMass / Math.pow(R, 3));
    b.orbitAngle += omega * adv;
    const c = Math.cos(b.orbitAngle), s = Math.sin(b.orbitAngle);
    b.pos.set(P.pos.x + c * R, P.pos.y, P.pos.z + s * R);
    b.vel.set(-s * omega * R + P.vel.x, P.vel.y, c * omega * R + P.vel.z);
  }
}

// ---------- va chạm ----------
function rockyBody(x) { return (x.kind === 'planet' || x.kind === 'moon') && x.solarMass < 20 / EARTH_PER_SUN; }
function collisionCounts(bi, bj) {
  if (HOOKS.collideBlocked(bi, bj)) return false;
  if (bi.isBeingDragged || bj.isBeingDragged) return false;
  if (rockyBody(bi) && rockyBody(bj) && (bi.coolDown > 0 || bj.coolDown > 0)) return false;
  return true;
}
function resolveCollision(bi, bj) {
  HOOKS.emit('before-change', 'va chạm ' + bi.name + ' × ' + bj.name, 'auto');
  const big = bi.solarMass >= bj.solarMass ? bi : bj, small = big === bi ? bj : bi;
  if (bi.kind === 'star' && bj.kind === 'star') { big.solarMass += small.solarMass; removeBody(small); endStarLifecycle(big); return; }
  if (rockyBody(bi) && rockyBody(bj)) { resolveImpact(big, small); return; }
  const tearable = ['planet', 'moon', 'star', 'whitedwarf', 'neutron', 'magnetar'].includes(small.kind);
  if (tearable && isTidalPrimary(small, big) && rocheKm(small, big) > horizonKm(big)) {   // Roche nằm ngoài chân trời => bị xé, không bị nuốt nguyên
    shredPlanet(small, 'tidal', big); return;
  }
  if (!big.isPinned) {
    const totalM = big.solarMass + small.solarMass;
    big.vel.multiplyScalar(big.solarMass).add(small.vel.clone().multiplyScalar(small.solarMass)).divideScalar(totalM);
  }
  updateBodyPhysicalParams(big, big.solarMass + small.solarMass, null, true);
  if (big.group.userData.diskMat) big.group.userData.diskMat.uniforms.uFlareBoost.value = 1.6;
  spawnShockwave(small.pos, 0xf97316, big.radius * 3.5);
  showToast(`🕳️ ${big.name} đã nuốt chửng nguyên khối ${small.name}!`);
  removeBody(small);
  if (selectedBody === big) syncInspectorInputs(big);
}

function integrateNBody(dtSim, G, dtReal) {
  for (const b of bodies) b._rails = !!(b.parentBody && !b.isPinned && !b.isBeingDragged && bodies.includes(b.parentBody));
  for (const b of bodies) if (b._rails && moonShouldRelease(b)) {
    b.parentBody = null; b._rails = false;
    showToast(`🌙 ${b.name} bị lực hấp dẫn của vật thể khối lượng lớn kéo khỏi quỹ đạo!`);
  }
  const eff = Math.min(dtSim, PHYS_MAX_ADVANCE);
  nbGather(G);
  if (nb.n === 0 || !(eff > 0)) { nb.steps = 0; nb.achieved = 1; return 0; }
  const t0 = performance.now();
  let rem = eff, steps = 0, hit = null;
  if (nb.mode === 'verlet') {
    nbAccel(G);
    while (rem > eff * 1e-9 && steps < MAX_SUBSTEPS) {
      const tau = nbTimestep(G);
      let h = rem;
      if (isFinite(tau) && tau < rem) h = Math.min(rem, Math.pow(2, Math.floor(Math.log2(Math.max(tau, 1e-3)))));   // lượng tử hoá theo lũy thừa 2 để giảm trôi do bước đổi liên tục
      nbVerlet(h, G); rem -= h; steps++; nb.h = h;
      hit = nbFindCollision(); if (hit) break;
      if ((steps & 15) === 0 && performance.now() - t0 > 9) break;
    }
  } else {
    const sub = eff > 86400 ? 24 : 8, h = eff / sub;
    for (let s = 0; s < sub; s++) { nbEuler(h, G); rem -= h; steps++; hit = nbFindCollision(); if (hit) break; }
    nb.h = h;
  }
  const adv = eff - rem;
  nbScatter();
  updateRails(adv, G);
  nb.steps = steps; nb.achieved = Math.min(1, adv / eff);
  if (hit) resolveCollision(hit[0], hit[1]); else nbSampleEnergy(G, dtReal);
  return adv;
}

// Vòng mô phỏng thật. Các module khác KHÔNG bọc hàm này nữa mà đăng ký qua HOOKS.step (js/00-hooks.js).
function stepPhysics(dt) { HOOKS.runStep(dt, stepPhysicsCore); }
function stepPhysicsCore(dt) {
  if (isPaused) return;
  const dtSim = dt * timeSpeed;
  for (const b of bodies) if (b.coolDown > 0) b.coolDown -= dt;
  elapsedSimSeconds += dtSim;
  const dtYears = dtSim / SECONDS_PER_YEAR;
  const G = G_PHYSICAL * gravityMult;

  const allowStellarEvo = document.getElementById('chk-stellar-evo').checked;
  const allowRoche = document.getElementById('chk-roche').checked;
  const allowThermal = document.getElementById('chk-thermal').checked;

  for (const b of bodies) {
    if (b.group.userData.diskMat && b.group.userData.diskMat.uniforms.uFlareBoost.value > 0) {
      b.group.userData.diskMat.uniforms.uFlareBoost.value = Math.max(0, b.group.userData.diskMat.uniforms.uFlareBoost.value - dt * 0.35);
    }
  }

  if (allowStellarEvo) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (b.kind === 'star') {
        b.ageYears += dtYears;
        const lifeRatio = b.ageYears / b.mainSeqLifeYears;
        if (lifeRatio >= 0.88 && !b.isRedGiant) enterRedGiantPhase(b);
        if (lifeRatio >= 1.0) { endStarLifecycle(b); return; }
      }
    }
  }

  for (const b of bodies) {
    if (b.kind === 'magnetar') {
      b.flareTimer += dt;
      if (b.flareTimer > 4.5) { b.flareTimer = 0; spawnShockwave(b.pos, 0xe879f9, 55, false); }
    }
  }

  if (bodies.length === 0) return;

  const adv = integrateNBody(dtSim, G, dt);
  updateDebris(dt, adv, G);
  processDust(dt);

  // ---------- thủy triều Roche: chỉ tích lũy ứng suất & biến dạng; KHÔNG còn dịch vị trí giả ----------
  const tidalPrims = allowRoche ? bodies.filter(isTidalCandidate) : [];   // lọc 1 lần: tránh O(n²) lời gọi isTidalPrimary
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    const isNS = b.kind === 'neutron' || b.kind === 'magnetar';
    if (b.kind !== 'planet' && b.kind !== 'moon' && b.kind !== 'star' && b.kind !== 'whitedwarf' && !isNS) continue;

    let maxStressRate = 0, dominantAttractor = null;
    if (allowRoche && !b.isBeingDragged) {
      for (const other of tidalPrims) {
        if (!isTidalPrimary(b, other)) continue;
        const rd = rocheUnits(b, other);
        if (rd <= 0) continue;
        const dist = b.pos.distanceTo(other.pos);
        if (dist < rd) {
          const ratio = rd / dist;                                   // lực thủy triều ∝ 1/d³ => tốc độ tích lũy ∝ (d_R/d)³
          const rate = Math.min(2.5, 0.12 * ratio * ratio * ratio);
          if (rate > maxStressRate) { maxStressRate = rate; dominantAttractor = other; b.tidalRoche = rd; }
        }
      }
    }
    b.tidalAttractor = dominantAttractor;

    if (maxStressRate > 0 && dominantAttractor) {
      b.tidalStress = Math.min(1, b.tidalStress + dt * maxStressRate * (isNS ? 0.55 : 1));
      if (isNS && b.isPinned) { b.isPinned = false; showToast(`🕳️ Lực hấp dẫn của ${dominantAttractor.name} đã giật ${b.name} khỏi vị trí ghim!`); }

      if (!isNS) b.group.lookAt(dominantAttractor.pos);
      const stretch = 1 + b.tidalStress * 1.55;
      const squeeze = 1 / Math.sqrt(stretch);
      const targetMesh = b.group.userData.starMesh || b.group.userData.planetMesh;
      if (targetMesh) targetMesh.scale.set(squeeze, squeeze, stretch);
      b.group.scale.setScalar((b.radius / b.baseRadius) * Math.max(0.28, 1.0 - b.tidalStress * 0.65));

      if (dominantAttractor.group.userData.diskMat) {
        dominantAttractor.group.userData.diskMat.uniforms.uFlareBoost.value = Math.max(
          dominantAttractor.group.userData.diskMat.uniforms.uFlareBoost.value, b.tidalStress * 1.2
        );
      }
      if (b.tidalStress >= 1) { shredPlanet(b, 'tidal', dominantAttractor); return; }
    } else {
      b.tidalStress = Math.max(0, b.tidalStress - dt * 0.35);
      const targetMesh = b.group.userData.starMesh || b.group.userData.planetMesh;
      if (targetMesh) targetMesh.scale.set(1, 1, 1);
      b.group.scale.setScalar(b.radius / b.baseRadius);
    }

    if ((b.kind === 'planet' || b.kind === 'moon') && allowThermal && !b.isBeingDragged && computeBodyTemperatureK(b) > 3200) {
      shredPlanet(b, 'vaporize');
      return;
    }
  }
}

