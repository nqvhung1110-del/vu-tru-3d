// ==================== GÓC NHÌN ĐỨNG TRÊN BỀ MẶT (SURFACE / SKY VIEW) ====================
// Đặt camera ngay trên mặt đất hành tinh / mặt trăng, tự xoay theo hành tinh để ngắm bầu trời, nhật thực, vành đai Sao Thổ hoặc đĩa hố đen.
(function () {
  const $ = (id) => document.getElementById(id);
  let target = null, lat = 0.25, lon = 0.0, yaw = 0.0, pitch = 0.22;
  let dragging = false, lastX = 0, lastY = 0;
  let savedPos = new THREE.Vector3(), savedTarget = new THREE.Vector3(), savedFov = 46;

  const css = document.createElement('style');
  css.textContent = `
    #surf-hud{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:68;display:none;align-items:center;gap:10px;flex-wrap:wrap;
      padding:8px 14px;border-radius:12px;background:rgba(6,11,24,0.9);border:1px solid rgba(56,189,248,0.45);color:#e2e8f0;font-size:12px;box-shadow:0 8px 28px rgba(0,0,0,0.6)}
    #surf-hud.show{display:flex} #surf-hud b{color:#7dd3fc} #surf-hud .sub{color:#94a3b8;font-size:11px}
    body.surface-mode #left-panel, body.surface-mode #right-panel, body.surface-mode #labels-layer{display:none!important}
  `;
  document.head.appendChild(css);

  const hud = document.createElement('div'); hud.id = 'surf-hud';
  hud.innerHTML = `<span id="surf-title"><b>🔭 Bề mặt</b></span>
    <span class="sub" id="surf-meta">Kéo chuột nhìn 360° · Cuộn để zoom</span>
    <button class="btn" id="surf-lat" title="Chuyển vĩ độ quan sát">🌐 Xích đạo</button>
    <button class="btn" id="surf-aim" title="Hướng mắt về ngôi sao / vật chủ">☀️ Nhìn vật chủ</button>
    <button class="btn btn-warn" id="surf-exit">✕ Rời bề mặt (Esc)</button>`;
  document.body.appendChild(hud);

  // Thêm nút "Đứng Trên Bề Mặt" vào bảng Inspector bên phải
  const btn = document.createElement('button');
  btn.className = 'btn'; btn.id = 'btn-surface'; btn.style.gridColumn = 'span 2';
  btn.textContent = '🔭 Đứng Trên Bề Mặt (Ngắm Bầu Trời)';
  const skinBtn = $('btn-skin');
  if (skinBtn) skinBtn.insertAdjacentElement('beforebegin', btn);

  const _up = new THREE.Vector3(), _east = new THREE.Vector3(), _north = new THREE.Vector3();
  const _look = new THREE.Vector3(), _mat = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const _localUp = new THREE.Vector3();

  function enter(body) {
    if (!body || !bodies.includes(body)) return;
    if (body.kind !== 'planet' && body.kind !== 'moon') {
      showToast('🔭 Góc nhìn bề mặt hỗ trợ cho Hành tinh và Mặt Trăng');
      return;
    }
    savedPos.copy(camera.position); savedTarget.copy(controls.target); savedFov = camera.fov;
    target = body; lat = 0.18; lon = 0.0; yaw = 0.0; pitch = 0.24;
    controls.enabled = false;
    cameraFlyGoal = null;
    document.body.classList.add('surface-mode');
    hud.classList.add('show');
    aimAtPrimary();
    updateCamera(0);
    showToast(`🔭 Đang đứng trên bề mặt ${body.name} — kéo chuột ngắm bầu trời, bấm Esc để rời`);
  }

  function exit() {
    if (!target) return;
    target = null; dragging = false;
    document.body.classList.remove('surface-mode');
    hud.classList.remove('show');
    camera.fov = savedFov; camera.up.set(0, 1, 0);
    camera.position.copy(savedPos); controls.target.copy(savedTarget);
    camera.updateProjectionMatrix();
    controls.enabled = true;
    showToast('Đã rời góc nhìn bề mặt');
  }

  function aimAtPrimary() {
    if (!target) return;
    const ref = (target.parentBody && bodies.includes(target.parentBody)) ? target.parentBody : nearestLightInfo(target).body;
    if (!ref) return;
    const toRef = ref.pos.clone().sub(target.pos).normalize();
    // Đặt điểm đứng ở nửa bán cầu hướng về vật chủ (lệch nhẹ để thấy đường chân trời đẹp)
    lon = Math.atan2(toRef.z, toRef.x) - 0.35;
    lat = Math.max(-0.8, Math.min(0.8, Math.asin(Math.max(-1, Math.min(1, toRef.y))) + 0.12));
    yaw = 0.32; pitch = 0.28;
  }

  function updateCamera() {
    if (!target) return;
    if (!bodies.includes(target)) { exit(); return; }
    const spinNode = target.group.userData.planetMesh || target.group;
    spinNode.updateMatrixWorld(true);
    spinNode.getWorldQuaternion(_q);
    const cl = Math.cos(lat), sl = Math.sin(lat);
    _localUp.set(cl * Math.cos(lon), sl, cl * Math.sin(lon)).normalize();
    _up.copy(_localUp).applyQuaternion(_q).normalize();

    const refAxis = Math.abs(_up.y) < 0.92 ? _east.set(0, 1, 0) : _east.set(1, 0, 0);
    _east.crossVectors(refAxis, _up).normalize();
    _north.crossVectors(_up, _east).normalize();

    const alt = Math.max(0.015, target.radius * 1.035);
    camera.position.copy(target.pos).addScaledVector(_up, alt);

    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    _look.copy(_north).multiplyScalar(cp * cy)
      .addScaledVector(_east, cp * sy)
      .addScaledVector(_up, sp).normalize();
    camera.up.copy(_up);
    camera.lookAt(camera.position.x + _look.x * 100, camera.position.y + _look.y * 100, camera.position.z + _look.z * 100);

    const T = Math.round(computeBodyTemperatureK(target) - 273.15);
    $('surf-title').innerHTML = `<b>🔭 ${target.name}</b> (${(lat * 180 / Math.PI).toFixed(0)}° vĩ, ${T}°C)`;
    $('surf-meta').textContent = `Góc ngẩng ${(pitch * 180 / Math.PI).toFixed(0)}° · FOV ${camera.fov.toFixed(0)}°`;
  }

  // Điều khiển kéo chuột nhìn xung quanh + cuộn zoom FOV
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!target || e.button !== 0) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!target || !dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    yaw -= dx * 0.0045;
    pitch = Math.max(-0.12, Math.min(Math.PI * 0.48, pitch + dy * 0.0045));
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  renderer.domElement.addEventListener('wheel', (e) => {
    if (!target) return;
    e.preventDefault();
    camera.fov = Math.max(22, Math.min(88, camera.fov + e.deltaY * 0.04));
    camera.updateProjectionMatrix();
  }, { passive: false });

  btn.addEventListener('click', () => { if (selectedBody) enter(selectedBody); });
  $('surf-exit').addEventListener('click', exit);
  $('surf-aim').addEventListener('click', aimAtPrimary);
  const LATS = [[0.0, '🌐 Xích đạo'], [0.65, '🌐 Bắc 37°'], [-0.65, '🌐 Nam 37°'], [1.35, '🧊 Gần Cực']];
  let latIdx = 0;
  $('surf-lat').addEventListener('click', () => {
    latIdx = (latIdx + 1) % LATS.length;
    lat = LATS[latIdx][0]; $('surf-lat').textContent = LATS[latIdx][1];
  });
  window.addEventListener('keydown', (e) => {
    if (target && e.key === 'Escape') { e.preventDefault(); exit(); }
  });

  HOOKS.inspectorSync('surface-view', (b) => {
    btn.style.display = (b && (b.kind === 'planet' || b.kind === 'moon')) ? 'inline-flex' : 'none';
  }, 36);
  HOOKS.load('surface-view', { before: exit }, 36);

  window.SURFACE_VIEW = { enter, exit, updateCamera, get active() { return !!target; }, get body() { return target; } };
})();
