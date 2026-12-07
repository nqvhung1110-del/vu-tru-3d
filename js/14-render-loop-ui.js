// ==================== VÒNG LẶP RENDER ====================
const clock = new THREE.Clock();

// ---- Độ phân giải thích ứng: tự hạ/nâng pixel-ratio theo thời gian khung hình thực ----
const QUALITY = { levels: [2.0, 1.5, 1.25, 1.0, 0.8, 0.65], idx: 0, ema: 16.7, cool: 0, steps: [240, 200, 160, 110, 80, 60] };
QUALITY.idx = Math.max(0, QUALITY.levels.findIndex(v => v <= BASE_PR + 1e-6));
function applyQuality() {
  const pr = Math.min(QUALITY.levels[QUALITY.idx], BASE_PR);
  renderer.setPixelRatio(pr);
  if (composer) { composer.setPixelRatio(pr); composer.setSize(window.innerWidth, window.innerHeight); }
  else renderer.setSize(window.innerWidth, window.innerHeight);
  fxUniforms.uPR.value = pr;
  if (typeof starUniforms !== 'undefined') starUniforms.uPR.value = pr;
  if (gradePass && gradePass.uniforms.uTexel) gradePass.uniforms.uTexel.value.set(1 / Math.max(1, window.innerWidth * pr), 1 / Math.max(1, window.innerHeight * pr));
  if (lensPass) lensPass.uniforms.uSteps.value = QUALITY.steps[QUALITY.idx];
}
function adaptQuality(rawDt) {
  const ms = Math.min(100, rawDt * 1000);
  QUALITY.ema += (ms - QUALITY.ema) * 0.06;
  if (QUALITY.cool > 0) { QUALITY.cool -= rawDt; return; }
  if (document.hidden) return;
  if (QUALITY.ema > 24 && QUALITY.idx < QUALITY.levels.length - 1) { QUALITY.idx++; QUALITY.cool = 1.5; QUALITY.ema = 16.7; applyQuality(); }
  else if (QUALITY.ema < 13.5 && QUALITY.idx > 0 && Math.min(QUALITY.levels[QUALITY.idx - 1], BASE_PR) > renderer.getPixelRatio() + 1e-6) { QUALITY.idx--; QUALITY.cool = 6; QUALITY.ema = 16.7; applyQuality(); }
}
applyQuality();

// ---- Bảng sai số năng lượng ----
const nbEls = { err: document.getElementById('nb-err'), cv: document.getElementById('nb-chart'), info: document.getElementById('nb-info'), sel: document.getElementById('sel-integrator') };
const nbCtx = nbEls.cv.getContext('2d');
nbEls.sel.addEventListener('change', () => {
  nb.mode = nbEls.sel.value; nbResetBaseline(true);
  showToast(nb.mode === 'yoshida4' ? '⚡ Đã chuyển sang Yoshida bậc 4 (đối xứng O(h⁴), bước lớn & siêu chính xác)' : nb.mode === 'verlet' ? '✅ Đã chuyển sang Velocity Verlet (thích ứng)' : '⚠️ Euler nửa ẩn bước cố định — năng lượng sẽ trôi');
});
let _nbDrawT = 0, _uiT = 0;
function drawNbPanel(now) {
  if (now - _nbDrawT < 250) return; _nbDrawT = now;
  const fmt = v => v === 0 ? '0' : v < 1e-12 ? '<1e-12' : v.toExponential(1);
  if (!nb.conservative) { nbEls.err.textContent = 'n/a (có lực đẩy)'; nbEls.info.textContent = 'Có vật đẩy: hệ không bảo toàn năng lượng'; }
  else {
    nbEls.err.textContent = nb.hist.length ? `${fmt(nb.curErr)} (max ${fmt(nb.maxErr)})` : '—';
    const mLabel = nb.mode === 'yoshida4' ? 'Yoshida-4' : nb.mode === 'verlet' ? 'Verlet' : 'Euler';
    nbEls.info.textContent = `${mLabel} · ${nb.n} vật · ${nb.steps} bước/khung · h=${nb.h ? nb.h.toPrecision(2) : '—'} s${nb.achieved < 0.999 ? ' · ⚠ quá tải: chạy chậm lại để giữ chính xác' : ''}`;
  }
  const W = nbEls.cv.width, H = nbEls.cv.height, h = nb.hist;
  nbCtx.clearRect(0, 0, W, H);
  nbCtx.strokeStyle = 'rgba(148,163,184,0.18)'; nbCtx.lineWidth = 1;
  for (let d = -12; d <= 0; d += 4) { const y = H - ((d + 14) / 14) * H; nbCtx.beginPath(); nbCtx.moveTo(0, y); nbCtx.lineTo(W, y); nbCtx.stroke(); }
  if (h.length < 2 || !nb.conservative) return;
  nbCtx.strokeStyle = nb.mode === 'yoshida4' ? '#34d399' : nb.mode === 'verlet' ? '#38bdf8' : '#f97316'; nbCtx.lineWidth = 1.5; nbCtx.beginPath();
  for (let i = 0; i < h.length; i++) {
    const l = Math.log10(Math.max(h[i], 1e-14));                 // trục log: -14 … 0
    const x = (i / 239) * W, y = H - ((l + 14) / 14) * H;
    i ? nbCtx.lineTo(x, y) : nbCtx.moveTo(x, y);
  }
  nbCtx.stroke();
}

function formatCosmicTelemetry() {
  const totalYears = elapsedSimSeconds / SECONDS_PER_YEAR;
  const timeEl = document.getElementById('sim-datetime');
  if (totalYears < 10000) {
    const d = new Date(simEpochMs + elapsedSimSeconds * 1000);
    timeEl.textContent = isNaN(d) ? '—' : d.toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  } else {
    timeEl.textContent = `+${formatPhysicalNumber(totalYears)} năm`;
  }
  document.getElementById('universe-age').textContent = `${(13.787 + totalYears / 1e9).toFixed(4)} Tỷ Năm`;
}

const _prevFollow = new THREE.Vector3(), _lp = new THREE.Vector3(), _sT = new THREE.Vector3(), _sR = new THREE.Vector3(), _sP = new THREE.Vector3();
const _goalTarget = new THREE.Vector3(), _goalCamPos = new THREE.Vector3(), _deltaMove = new THREE.Vector3(), _shk = new THREE.Vector3();
const _bhList = [], _labelSort = [], _occ0 = new THREE.Vector4(), _occ1 = new THREE.Vector4();
let _simAnimTime = 0, _lastCamNear = 0.05;

function precompileScene() {
  try { renderer.compile(scene, camera); } catch (e) {}
}
window.addEventListener('load', () => setTimeout(precompileScene, 120));

function updateDynamicNearPlane() {
  if (window.SURFACE_VIEW && SURFACE_VIEW.active) {
    if (_lastCamNear !== 0.002) { _lastCamNear = 0.002; camera.near = 0.002; camera.updateProjectionMatrix(); }
    return;
  }
  const d = Math.max(0.004, camera.position.distanceTo(controls.target));
  const want = (typeof realScale !== 'undefined' && realScale)
    ? Math.max(0.0008, Math.min(1.5, d * 0.015))
    : Math.max(0.05, Math.min(2.5, d * 0.004));
  if (Math.abs(want - _lastCamNear) / _lastCamNear > 0.12) {
    _lastCamNear = want;
    camera.near = want;
    camera.updateProjectionMatrix();
  }
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const slowmo = (typeof window.SIM_SLOWMO === 'number' && window.SIM_SLOWMO > 0) ? window.SIM_SLOWMO : 1.0;
  const dt = Math.min(rawDt, 0.05) * slowmo;
  const simDt = isPaused ? 0 : dt;
  const elapsed = clock.elapsedTime;
  _simAnimTime += simDt;
  const nowMs = performance.now();
  adaptQuality(rawDt);

  spacetimeUniforms.uTime.value = _simAnimTime;
  starUniforms.uTime.value = elapsed;
  skyMesh.position.copy(camera.position);
  fxUniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  if (!isPaused) {
    updateFX(dt);
    impactLight.intensity *= Math.exp(-4 * dt);
  }
  if (gradePass) {
    gradePass.uniforms.uTime.value = elapsed;
    if (!isPaused) gradePass.uniforms.uFlash.value *= Math.exp(-5 * dt);
  }
  for (let i = 0; i < animatedShaders.length; i++) {
    const sh = animatedShaders[i];
    if (sh && sh.uniforms && sh.uniforms.uTime) sh.uniforms.uTime.value = _simAnimTime;
  }

  if (followTarget) _prevFollow.copy(followTarget.pos);
  const prevFollowPos = followTarget ? _prevFollow : null;
  stepPhysics(dt);
  updateSpacetimeWells();
  updateMerger(dt);

  const camLockedExt = (window.SURFACE_VIEW && SURFACE_VIEW.active) || (window.SPACESHIP && SPACESHIP.active);
  if (!camLockedExt) {
    if (cameraFlyGoal) {
      _goalTarget.copy(cameraFlyGoal.body.pos);
      _goalCamPos.copy(_goalTarget).add(cameraFlyGoal.offset);
      controls.target.lerp(_goalTarget, 0.12);
      camera.position.lerp(_goalCamPos, 0.12);
      if (camera.position.distanceTo(_goalCamPos) < 0.6) cameraFlyGoal = null;
    } else if (followTarget && prevFollowPos && !followTarget.isBeingDragged) {
      _deltaMove.subVectors(followTarget.pos, prevFollowPos);
      camera.position.add(_deltaMove);
      controls.target.add(_deltaMove);
    }
  }

  const showLabels = document.getElementById('chk-labels').checked;
  const showTrails = document.getElementById('chk-trails').checked;
  const placedBoxes = [];
  _labelSort.length = 0;
  for (let i = 0; i < bodies.length; i++) _labelSort.push(bodies[i]);
  if (showLabels) _labelSort.sort((a, b) => (b === selectedBody ? 1e30 : b.solarMass) - (a === selectedBody ? 1e30 : a.solarMass));

  for (let bi = 0; bi < bodies.length; bi++) {
    const b = bodies[bi];
    b.group.position.copy(b.pos);
    if (b.kind === 'planet' || b.kind === 'moon') {
      const li = nearestLightInfo(b), ud = b.group.userData;
      findOccluders(b, li, _occ0, _occ1);
      const heatN = Math.min(1, (b.impactHeatK || 0) / 1400);
      const cryoN = Math.min(1, (b.cryoCoolK || 0) / 190);
      const civN = b.civ ? b.civ.light : (b.cfg && b.cfg.texStyle === 'earth' ? 1.0 : 0.0);
      const mats = [ud.atmoMat, ud.earthMat, ud.surfMat, ud.ringMat];
      for (let mi = 0; mi < mats.length; mi++) {
        const m = mats[mi]; if (!m || !m.uniforms) continue;
        if (m.uniforms.uSunPos) m.uniforms.uSunPos.value.copy(li.pos);
        if (m.uniforms.uSunColor) m.uniforms.uSunColor.value.copy(li.color);
        if (m.uniforms.uImpactHeat) m.uniforms.uImpactHeat.value = heatN;
        if (m.uniforms.uCryo) m.uniforms.uCryo.value = cryoN;
        if (m.uniforms.uCivLevel) m.uniforms.uCivLevel.value = civN;
        if (m.uniforms.uOcc0) m.uniforms.uOcc0.value.copy(_occ0);
        if (m.uniforms.uOcc1) m.uniforms.uOcc1.value.copy(_occ1);
        if (m.uniforms.uSunRad) m.uniforms.uSunRad.value = li.rad;
      }
    }

    if (b.group.userData.planetaryNebula && !isPaused) {
      const pn = b.group.userData.planetaryNebula;
      pn.scale = Math.min(1.65, pn.scale + dt * 0.025);
      pn.inner.scale.setScalar(pn.scale);
      pn.outer.scale.setScalar(pn.scale * 1.04);
    }

    const streamPts = b.group.userData.accretionStream;
    if (streamPts) {
      if (b.tidalStress > 0.04 && b.tidalAttractor && bodies.includes(b.tidalAttractor)) {
        streamPts.visible = true;
        streamPts.material.color.setHex(b.kind === 'star' ? 0xfb923c : (b.kind === 'whitedwarf' || b.kind === 'neutron' ? 0xbae6fd : (b.kind === 'magnetar' ? 0xe879f9 : 0xfbbf24)));
        const attr = streamPts.geometry.attributes.position;
        const count = attr.count;
        const bhPos = b.tidalAttractor.pos;
        const rVec = _sR.subVectors(b.pos, bhPos);
        const tang = _sT.set(-rVec.z, 0, rVec.x).normalize();
        for (let k = 0; k < count; k++) {
          const frac = ((k / count) + _simAnimTime * 0.85) % 1.0;
          const p = _sP.lerpVectors(b.pos, bhPos, Math.pow(frac, 0.85));
          p.addScaledVector(tang, Math.sin(frac * Math.PI) * rVec.length() * 0.32);
          p.y += Math.sin(frac * Math.PI * 2 + k) * 0.8;
          attr.setXYZ(k, p.x, p.y, p.z);
        }
        attr.needsUpdate = true;
      } else {
        streamPts.visible = false;
      }
    }

    if (b.kind === 'blackhole' || b.kind === 'quasar') {
      if (b.group.userData.lensMesh) b.group.userData.lensMesh.lookAt(camera.position);
    } else if (b.kind === 'wormhole' && b.group.userData.throatRing) {
      b.group.userData.throatRing.lookAt(camera.position);
      if (!isPaused) b.group.userData.throatRing.rotation.z += dt * 2.5;
    } else if ((b.kind === 'neutron' || b.kind === 'magnetar') && b.group.userData.pulsarRotor) {
      if (!isPaused) b.group.userData.pulsarRotor.rotation.y += dt * 18;
    } else if (b.kind === 'galaxy' && b.group.userData.spiralPoints) {
      if (!isPaused) b.group.userData.spiralPoints.rotation.y += dt * 0.08;
    } else if (b.tidalStress <= 0.01 && !isPaused) {
      const sh = SPIN_HOURS[b.name] || 24, sg = sh < 0 ? -1 : 1;
      const sr = (2 * Math.PI / (Math.abs(sh) * 3600)) * timeSpeed;
      const spinTarget = b.group.userData.planetMesh || b.group;
      spinTarget.rotation.y += dt * sg * Math.min(4.5, sr);
      if (b.group.userData.cloudMesh) b.group.userData.cloudMesh.rotation.y += dt * 0.14;
    }

    b.trailLine.visible = showTrails;
    if (showTrails && !isPaused && !b.isBeingDragged && !b.isPinned && b.vel.lengthSq() > 0) {
      const tp = b.trailPoints;
      if (tp.length === 0 || b.pos.distanceToSquared(tp[tp.length - 1]) > 0.1225) {
        if (tp.length >= b.maxTrail) { const recycled = tp.shift(); recycled.copy(b.pos); tp.push(recycled); }
        else tp.push(b.pos.clone());
        const attr = b.trailLine.geometry.attributes.position;
        for (let i = 0; i < b.maxTrail; i++) {
          const pt = tp[i] || b.pos;
          attr.setXYZ(i, pt.x, pt.y, pt.z);
        }
        attr.needsUpdate = true;
      }
    }
  }

  for (let i = 0; i < _labelSort.length; i++) {
    const b = _labelSort[i];
    if (!showLabels) { b.labelEl.style.display = 'none'; continue; }
    const proj = _lp.copy(b.pos).project(camera);
    if (proj.z > 1) { b.labelEl.style.display = 'none'; continue; }
    if (b.kind === 'moon' && b !== selectedBody && camera.position.distanceTo(b.pos) > 130) { b.labelEl.style.display = 'none'; continue; }

    const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    const box = { x1: sx - 52, y1: sy - 24, x2: sx + 52, y2: sy - 4 };
    const overlaps = b !== selectedBody && placedBoxes.some(p => !(box.x2 < p.x1 || box.x1 > p.x2 || box.y2 < p.y1 || box.y1 > p.y2));
    if (overlaps) { b.labelEl.style.display = 'none'; }
    else { placedBoxes.push(box); const lx = Math.round(sx), ly = Math.round(sy); if (b._lx !== lx || b._ly !== ly) { b._lx = lx; b._ly = ly; b.labelEl.style.left = lx + 'px'; b.labelEl.style.top = ly + 'px'; } b.labelEl.style.display = 'block'; }
  }

  if (!isPaused) {
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.age += dt * (sw.speed || 1.5);
      const ease = 1 - Math.pow(1 - Math.min(1, sw.age), 3);
      sw.mesh.scale.setScalar(1 + ease * sw.maxScale);
      sw.mesh.material.uniforms.uFade.value = Math.max(0, 1 - sw.age);
      if (sw.age >= 1) { scene.remove(sw.mesh); disposeObject(sw.mesh); shockwaves.splice(i, 1); }
    }
  }

  if (nowMs - _uiT > 120) { _uiT = nowMs; formatCosmicTelemetry(); updateInspectorLive(); }
  drawNbPanel(nowMs);
  if (window.SURFACE_VIEW && SURFACE_VIEW.active) SURFACE_VIEW.updateCamera(simDt);
  else if (window.SPACESHIP && SPACESHIP.active) SPACESHIP.updateCamera(Math.min(rawDt, 0.05));
  else controls.update();
  updateDynamicNearPlane();
  _shk.set(0, 0, 0);
  if (camShake > 0.01) {
    _shk.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(camShake * camera.position.distanceTo(controls.target) * 0.01);
    camera.position.add(_shk);
    if (!isPaused) camShake *= Math.exp(-3 * dt);
  }
  updateBlackHolePass(_simAnimTime);
  if (composer) composer.render(); else renderer.render(scene, camera);
  camera.position.sub(_shk);
}

const _diskQ = new THREE.Quaternion();
function updateBlackHolePass(elapsed) {
  if (!lensPass) return;
  camera.updateMatrixWorld();
  const u = lensPass.uniforms;
  let n = 0;
  _bhList.length = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.kind === 'blackhole' || b.kind === 'quasar') _bhList.push(b);
  }
  _bhList.sort((a, b) => camera.position.distanceToSquared(a.pos) - camera.position.distanceToSquared(b.pos));
  const holes = _bhList;
  for (const b of holes) {
    const disk = b.group.userData.diskMesh;
    if (n >= 4) { disk.visible = !b.noDisk; continue; }
    disk.visible = false; // đĩa được vẽ trong bộ dò tia
    b.group.updateMatrixWorld(true);
    disk.getWorldQuaternion(_diskQ);
    u.uBHN.value[n].set(0, 0, 1).applyQuaternion(_diskQ);
    u.uBHPos.value[n].copy(b.pos);
    // bán kính bóng đen = 3√3/2 rs ≈ 2,598 rs
    u.uBHData.value[n].set(b.group.scale.x * b.baseRadius / 2.598, b.kind === 'quasar' ? 1 : 0, b.group.userData.diskMat.uniforms.uFlareBoost.value);
    u.uBHSpin.value[n].set(b.spin || 0, b.noDisk ? 1 : 0);
    n++;
  }
  u.uCount.value = n; u.uTime.value = elapsed; u.uCamPos.value.copy(camera.position);
  u.uInvProj.value.copy(camera.projectionMatrixInverse);
  u.uCamWorld.value.copy(camera.matrixWorld);
  u.uViewProj.value.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix);
  lensPass.enabled = n > 0;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._timer); t._timer = setTimeout(() => t.classList.remove('show'), 3800);
}

function applyRealMassFromUI() {
  if (!selectedBody) return;
  const val = parseFloat(document.getElementById('real-mass-input').value);
  const unit = document.getElementById('real-mass-unit').value;
  if (isNaN(val) || val <= 0) return;

  let solarMass = val;
  if (unit === 'earth') solarMass = val / EARTH_PER_SUN;
  else if (unit === 'million_sun') solarMass = val * 1e6;
  else if (unit === 'billion_sun') solarMass = val * 1e9;

  updateBodyPhysicalParams(selectedBody, solarMass, null, true);
  if (selectedBody) syncInspectorInputs(selectedBody);
}

document.getElementById('real-mass-input').addEventListener('change', applyRealMassFromUI);
document.getElementById('real-mass-unit').addEventListener('change', applyRealMassFromUI);

document.getElementById('real-mass-slider').addEventListener('input', (e) => {
  if (!selectedBody) return;
  const exp = parseFloat(e.target.value);
  if (!selectedBody._sliderBaseMass) selectedBody._sliderBaseMass = selectedBody.solarMass;
  updateBodyPhysicalParams(selectedBody, selectedBody._sliderBaseMass * Math.pow(10, exp), null, true);
  if (selectedBody) { syncInspectorInputs(selectedBody); document.getElementById('real-mass-slider').value = exp; }
});
document.getElementById('real-mass-slider').addEventListener('pointerup', () => { if (selectedBody) delete selectedBody._sliderBaseMass; });

function applyRealRadiusFromUI() {
  if (!selectedBody) return;
  const val = parseFloat(document.getElementById('real-rad-input').value);
  const unit = document.getElementById('real-rad-unit').value;
  if (isNaN(val) || val <= 0) return;

  let radKm = val;
  if (unit === 'au') radKm = val * KM_PER_AU;
  else if (unit === 'rsun') radKm = val * KM_PER_RSUN;
  else if (unit === 'ly') radKm = val * KM_PER_LY;

  if (selectedBody.kind === 'blackhole' || selectedBody.kind === 'quasar') {
    updateBodyPhysicalParams(selectedBody, radKm / 2.95325, radKm, false);
    syncInspectorInputs(selectedBody);
  } else {
    updateBodyPhysicalParams(selectedBody, selectedBody.solarMass, radKm, false);
  }
}

document.getElementById('real-rad-input').addEventListener('change', applyRealRadiusFromUI);
document.getElementById('real-rad-unit').addEventListener('change', applyRealRadiusFromUI);

document.querySelectorAll('#bh-real-presets button').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!selectedBody) return;
    document.getElementById('real-mass-input').value = btn.dataset.bhmass;
    document.getElementById('real-mass-unit').value = btn.dataset.bhunit;
    selectedBody.name = btn.dataset.bhname;
    selectedBody.labelEl.textContent = btn.dataset.bhname;
    document.getElementById('insp-name').textContent = btn.dataset.bhname;
    applyRealMassFromUI();
    showToast(`Đã chuyển thông số sang ${btn.dataset.bhname}`);
  });
});

document.getElementById('btn-red-giant').addEventListener('click', () => {
  if (selectedBody && selectedBody.kind === 'star') enterRedGiantPhase(selectedBody);
});

document.getElementById('btn-end-star').addEventListener('click', () => {
  if (!selectedBody || selectedBody.kind !== 'star') return;
  if (!selectedBody.isRedGiant) {
    const targetStar = selectedBody;
    enterRedGiantPhase(targetStar);
    setTimeout(() => { if (bodies.includes(targetStar)) endStarLifecycle(targetStar); }, 1800);
  } else {
    endStarLifecycle(selectedBody);
  }
});

document.getElementById('btn-shatter').addEventListener('click', () => {
  if (!selectedBody) return;
  const b = selectedBody;
  if (window.SHATTER && SHATTER.explodeBody && (b.kind === 'planet' || b.kind === 'moon')) {
    SHATTER.explodeBody(b);
    if (window.AUDIO_FX && AUDIO_FX.playImpact) AUDIO_FX.playImpact(1.8);
    showToast(`💥 Đã kích nổ lõi ${b.name} vỡ tung thành 30 mảnh vỏ!`);
    removeBody(b);
  } else {
    shredPlanet(b, 'shatter');
  }
});

document.getElementById('btn-tidal-rip').addEventListener('click', () => {
  if (!selectedBody) return;
  let attractor = null;
  for (const b of bodies) if (b !== selectedBody && (b.kind === 'galaxy') === (selectedBody.kind === 'galaxy') && (!attractor || b.solarMass > attractor.solarMass)) attractor = b;
  if (attractor) {
    selectedBody.parentBody = null; selectedBody.isPinned = false;
    const dir = new THREE.Vector3().subVectors(selectedBody.pos, attractor.pos);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
    dir.normalize();
    const rd = isTidalPrimary(selectedBody, attractor) ? rocheUnits(selectedBody, attractor) : 0;
    const contact = (attractor.radius + selectedBody.radius) * 0.85;
    const d = rd > 0 ? Math.max(rd * 0.8, contact * 1.15) : contact * 1.6;
    selectedBody.pos.copy(attractor.pos).addScaledVector(dir, d);
    selectedBody.vel.copy(computeCircularOrbitVelocity(selectedBody.pos, attractor)).multiplyScalar(0.75);   // dưới tốc độ tròn => cận điểm thu hẹp dần theo hấp dẫn
    selectedBody.tidalStress = 0;
    nbResetBaseline();
    flyCameraToBody(selectedBody);
    showToast(rd > 0 ? `🌀 Đã đặt ${selectedBody.name} ở ${(d / rd * 100).toFixed(0)}% bán kính Roche (${rd.toFixed(1)} đv) của ${attractor.name}` : `ℹ️ ${selectedBody.name} nằm trong vùng Hills/không có Roche với ${attractor.name}: sẽ bị nuốt nguyên khối, không bị xé`);
  }
});

function setInteractionMode(mode) {
  interactionMode = mode; clearLaunchArrow(); updateChip();
  ['select', 'drag', 'place', 'launch', 'laser', 'brush'].forEach(m => {
    const el = document.getElementById('mode-' + m);
    if (el) el.classList.toggle('active', mode === m);
  });
  const hint = document.getElementById('mode-hint');
  if (mode === 'select') hint.innerHTML = '<b>Click</b> vào Mặt Trời để thử tiến hóa thành <b>Sao Khổng Lồ Đỏ → Tinh Vân → Sao Lùn Trắng</b>!';
  else if (mode === 'drag') hint.innerHTML = 'Nhấn giữ chuột vào sao/hành tinh rồi <b>kéo vào trong bán kính Roche</b> của Hố đen rồi thả: vật rơi theo hấp dẫn thật.';
  else if (mode === 'place') hint.innerHTML = '<b>Click gần Hố đen</b> (trong bán kính Roche thật, hiện ở thông báo) để vật bị xé thủy triều; click xa để vào quỹ đạo.';
  else if (mode === 'launch') hint.innerHTML = '<b>Nhấn giữ & kéo chuột</b> trên không gian để bắn thiên thể theo hướng tùy ý (có đường dự báo quỹ đạo).';
  else if (mode === 'laser') hint.innerHTML = '<b>Nhấn giữ chuột</b> trực tiếp lên hành tinh / sao để đốt nóng chảy lõi, làm nổ tung hoặc đóng băng tức thì!';
  else if (mode === 'brush') hint.innerHTML = '<b>Nhấn giữ & quét chuột</b> để rải vành đai tiểu hành tinh hoặc gọi mưa thiên thạch oanh tạc mục tiêu!';
  if (typeof HOOKS !== 'undefined' && HOOKS.emit) HOOKS.emit('mode-change', mode);
}

['select', 'drag', 'place', 'launch'].forEach(m => document.getElementById('mode-' + m).addEventListener('click', () => setInteractionMode(m)));


