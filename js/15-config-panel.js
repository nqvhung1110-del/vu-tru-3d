// ==================== BẢNG CẤU HÌNH THIÊN THỂ ====================
const MASS_UNITS = { Me: ['M⊕', 1 / EARTH_PER_SUN], Mj: ['M♃', 317.8 / EARTH_PER_SUN], Msun: ['M☉', 1], Mmoon: ['M☾', 0.0123 / EARTH_PER_SUN] };
const UNIT_PER_KMS = ((2 * Math.PI * AU_UNITS) / SECONDS_PER_YEAR) / 29.78;
let pendingCfg = null, cfgKey = null, cfgBase = null, cfgPrevPreset = null;
const cfgEl = (id) => document.getElementById('cf-' + id);
const fnum = (v) => (v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-2)) ? v.toExponential(3) : String(Number(v.toPrecision(5)));
const cfgInput = (id, label, val, ph = '', full = false) => `<label class="cfg-field${full ? ' full' : ''}">${label}<input type="text" id="cf-${id}" value="${val}" placeholder="${ph}" autocomplete="off"></label>`;
const cfgCheck = (id, label, on) => `<label class="cfg-field cfg-check full"><input type="checkbox" id="cf-${id}" ${on ? 'checked' : ''}>${label}</label>`;
const cfgColor = (id, label, val) => `<label class="cfg-field">${label}<input type="color" id="cf-${id}" value="${val}"></label>`;
const cfgSelect = (id, label, opts, cur, full = false) => `<label class="cfg-field${full ? ' full' : ''}">${label}<select id="cf-${id}">${opts.map(o => `<option value="${o[0]}" ${o[0] === cur ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>`;

function openCfg(key) {
  const c = getPresetConfig(key), k = c.kind;
  cfgKey = key; cfgBase = c;
  const compact = (k === 'blackhole' || k === 'quasar');
  const defUnit = (k === 'planet' || k === 'moon') ? 'Me' : 'Msun';
  let h = '<div class="cfg-grid">';
  h += '<div class="cfg-sec">THÔNG SỐ CƠ BẢN</div>';
  h += cfgInput('name', 'Tên thiên thể', c.name, '', true);
  h += `<label class="cfg-field">Khối lượng<div class="cfg-row"><input type="text" id="cf-mass" style="flex:1" value="${fnum(c.solarMass / MASS_UNITS[defUnit][1])}"><select id="cf-munit" data-prev="${defUnit}">${Object.entries(MASS_UNITS).map(([u, v]) => `<option value="${u}" ${u === defUnit ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div></label>`;
  if (k === 'galaxy') h += cfgInput('size', 'Bán kính (nghìn năm ánh sáng)', fnum(c.radiusKm / KM_PER_LY / 1000));
  else if (k !== 'wormhole') h += `<label class="cfg-field">Bán kính (km)<div class="cfg-row"><input type="text" id="cf-radius" style="flex:1" disabled><label class="cfg-check" style="display:flex;gap:4px;align-items:center;white-space:nowrap"><input type="checkbox" id="cf-rauto" checked ${compact ? 'disabled' : ''}>Tự động</label></div></label>`;
  h += '<div class="cfg-sec">ĐẶC TÍNH VẬT LÝ & HIỂN THỊ</div>';
  if (k === 'planet') {
    h += cfgSelect('tex', 'Kiểu bề mặt', [['rocky', 'Đất đá có hố va chạm'], ['gas', 'Khí khổng lồ (dải mây, bão)'], ['earth', 'Giống Trái Đất (đại dương, mây)']], c.texStyle || 'rocky');
    h += cfgInput('gh', 'Hiệu ứng nhà kính (+K)', c.greenhouseK || 0);
    h += cfgColor('color', 'Màu chính', c.color) + cfgColor('sec', 'Màu phụ', c.secColor || '#64748b');
    h += cfgCheck('rings', 'Có hệ vành đai', c.hasRings);
  } else if (k === 'moon') {
    h += cfgColor('color', 'Màu chính', c.color) + cfgColor('sec', 'Màu phụ', c.secColor || '#64748b');
  } else if (k === 'star') {
    h += cfgInput('temp', 'Nhiệt độ bề mặt (K)', c.baseTempK || '', 'tự động theo khối lượng');
    h += cfgInput('lum', 'Độ sáng (L☉)', c.luminosity !== undefined ? c.luminosity : '', 'tự động ≈ M^3.5');
    h += cfgInput('age', 'Tuổi (năm)', c.ageYears !== undefined ? c.ageYears : '', 'tự động');
    h += cfgColor('color', 'Màu sao', c.color);
    h += cfgCheck('rg', 'Giai đoạn Sao Khổng Lồ Đỏ (phình to, màu đỏ)', c.isRedGiant);
  } else if (k === 'whitedwarf' || k === 'neutron' || k === 'magnetar') {
    h += cfgInput('temp', 'Nhiệt độ bề mặt (K)', c.baseTempK || '');
    h += cfgColor('color', 'Màu', c.color);
  } else if (k === 'wormhole') {
    h += cfgCheck('rep', 'Phản hấp dẫn (đẩy vật chất ra)', true);
  } else if (k === 'galaxy') {
    h += cfgInput('arms', 'Số nhánh xoắn (2–8)', c.arms || 4);
    h += cfgSelect('shape', 'Hình dạng', [['spiral', 'Xoắn ốc'], ['elliptical', 'Elip']], c.galaxyShape || 'spiral');
    h += cfgInput('tilt', 'Độ nghiêng (°)', Math.round((c.tiltX !== undefined ? c.tiltX : 0.38) * 180 / Math.PI));
    h += cfgColor('color', 'Màu lõi', c.color) + cfgColor('arm', 'Màu nhánh xoắn', c.armColor || '#38bdf8');
  }
  h += '<div class="cfg-sec">CHUYỂN ĐỘNG KHI ĐẶT</div>';
  h += cfgCheck('pin', 'Ghim cố định (không bị lực hấp dẫn kéo đi)', c.isPinned);
  h += cfgSelect('place', 'Cách đặt', [['auto', 'Tự động (theo tùy chọn "Tự vào quỹ đạo")'], ['circ', 'Quỹ đạo tròn quanh vật nặng nhất'], ['free', 'Đứng yên (rơi tự do theo hấp dẫn)'], ['custom', 'Vận tốc tùy chỉnh']], 'auto', true);
  h += `<div id="cf-customv" class="cfg-field full" style="display:none"><div class="cfg-row">${cfgInput('spd', 'Tốc độ (km/s)', 30)}${cfgInput('ang', 'Hướng (° trong mặt phẳng quỹ đạo)', 90)}</div></div>`;
  h += '</div>';
  document.getElementById('cfg-title').textContent = 'Cấu hình: ' + c.name;
  document.getElementById('cfg-body').innerHTML = h;
  document.getElementById('cfg-overlay').classList.add('open');
  refreshCfgStats();
}
function closeCfg() { document.getElementById('cfg-overlay').classList.remove('open'); }

function collectCfg() {
  const c = Object.assign({}, cfgBase), g = cfgEl;
  const n = (id) => { const el = g(id); if (!el) return undefined; const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) ? v : undefined; };
  c.name = g('name').value.trim() || cfgBase.name;
  const mass = n('mass'); if (!(mass > 0)) return null;
  c.solarMass = mass * MASS_UNITS[g('munit').value][1];
  // đổi khối lượng mà giữ nguyên tuổi mặc định -> để tuổi tự tính theo khối lượng mới
  const massChanged = Math.abs(c.solarMass / cfgBase.solarMass - 1) > 0.01;
  if (c.kind === 'galaxy') {
    c.radiusKm = Math.max(1, n('size') || 55) * 1000 * KM_PER_LY;
    c.arms = Math.max(2, Math.min(8, Math.round(n('arms') || 4)));
    c.galaxyShape = g('shape').value; c.tiltX = (n('tilt') || 0) * Math.PI / 180;
    c.color = g('color').value; c.armColor = g('arm').value;
  } else {
    if (g('rauto') && !g('rauto').checked && n('radius') > 0) c.radiusKm = n('radius'); else delete c.radiusKm;
    if (g('temp')) { const t = n('temp'); if (t > 0) c.baseTempK = t; else if (c.kind === 'star') delete c.baseTempK; }
    if (g('lum')) { const L = n('lum'); if (L !== undefined) c.luminosity = L; else delete c.luminosity; }
    if (g('age')) { const a = n('age'); if (a !== undefined && !(massChanged && a === cfgBase.ageYears)) c.ageYears = a; else delete c.ageYears; }
    if (g('rg')) {
      c.isRedGiant = g('rg').checked;
      if (c.isRedGiant) { const f = cfgBase.giantExpansion > 1 ? cfgBase.giantExpansion : 28; c.giantFactor = f; c.giantExpansion = f; if (!(n('temp') > 0)) c.baseTempK = 3150; }
      else { delete c.giantFactor; c.giantExpansion = 1; }
    }
    if (g('tex')) { c.texStyle = g('tex').value; c.greenhouseK = n('gh') || 0; c.hasRings = g('rings').checked; }
    if (g('color')) c.color = g('color').value;
    if (g('sec')) c.secColor = g('sec').value;
    if (g('rep')) c.isRepulsor = g('rep').checked;
  }
  c.isPinned = g('pin').checked;
  c.__place = g('place').value; c.__speed = n('spd') || 0; c.__ang = n('ang') || 0;
  return c;
}

function cfgStatsHTML(c) {
  const M = c.solarMass, Mkg = M * 1.98847e30, Gc = 6.674e-11, rows = [];
  const row = (k, v) => rows.push(`<div><b>${k}:</b> ${v}</div>`);
  row('Khối lượng', `${fnum(M)} M☉ · ${fnum(M * EARTH_PER_SUN)} M⊕`);
  if (c.kind === 'galaxy') {
    row('Bán kính', `${fnum(c.radiusKm / KM_PER_LY / 1000)} nghìn năm ánh sáng`);
    row('Số sao ước tính', `~${fnum(M / 0.7)} ngôi sao`);
    row('Số nhánh', c.galaxyShape === 'elliptical' ? 'Elip (không nhánh)' : c.arms);
    return rows.join('');
  }
  const R = c.radiusKm !== undefined ? c.radiusKm : computePhysicalRadiusFromMass(c.kind, M, c.isRedGiant, c.giantFactor || 1);
  if (cfgEl('rauto') && cfgEl('rauto').checked) cfgEl('radius').value = fnum(R);
  if (cfgEl('radius')) cfgEl('radius').disabled = cfgEl('rauto').checked;
  row('Bán kính', `${fnum(R)} km · ${fnum(R / 6371)} R⊕ · ${fnum(R / KM_PER_RSUN)} R☉`);
  row('Mật độ trung bình', `${fnum(calcDensityGcm3(M, R))} g/cm³`);
  const g = Gc * Mkg / Math.pow(R * 1000, 2);
  row('Gia tốc bề mặt', `${fnum(g)} m/s² (${fnum(g / 9.80665)} g)`);
  const ve = Math.sqrt(2 * Gc * Mkg / (R * 1000)) / 1000;
  row('Vận tốc thoát', ve >= 299792 ? '≥ c (ánh sáng)' : `${fnum(ve)} km/s`);
  const rs = calcSchwarzschildKm(M);
  if (R / rs < 5000) row('Bán kính Schwarzschild', `${fnum(rs)} km (R/Rs = ${fnum(R / rs)})`);
  if (c.kind === 'blackhole' || c.kind === 'quasar') {
    row('Quỹ đạo photon', `${fnum(rs * 1.5)} km`); row('ISCO (quỹ đạo ổn định gần nhất)', `${fnum(rs * 3)} km`);
    row('Nhiệt độ Hawking', `${(6.17e-8 / M).toExponential(2)} K`);
  }
  if (c.kind === 'star') {
    row('Độ sáng', `${fnum(c.luminosity !== undefined ? c.luminosity : Math.pow(M, 3.5))} L☉`);
    row('Nhiệt độ bề mặt', `${fnum(c.baseTempK || 5778 * Math.sqrt(M))} K`);
    row('Thọ dãy chính', `${fnum(Math.max(3e6, 1e10 * Math.pow(Math.max(0.15, M), -2.5)))} năm`);
    row('Kết cục', M < 8 ? 'Sao lùn trắng + tinh vân hành tinh' : (M < 20 ? 'Siêu tân tinh → sao neutron' : 'Siêu tân tinh → hố đen'));
    if (M < 0.08) rows.push('<div class="warn">⚠ Dưới 0,08 M☉: không đủ để đốt Hydro (sao lùn nâu).</div>');
  }
  if (c.kind === 'planet') {
    const me = M * EARTH_PER_SUN;
    row('Phân loại', me < 0.1 ? 'Hành tinh nhỏ' : me < 2 ? 'Đất đá (kiểu Trái Đất)' : me < 10 ? 'Siêu Trái Đất' : me < 50 ? 'Băng khổng lồ' : 'Khí khổng lồ');
    if (me > 4100) rows.push('<div class="warn">⚠ Trên 13 M♃: đây là sao lùn nâu, không phải hành tinh.</div>');
  }
  if (c.kind === 'whitedwarf' && M > 1.44) rows.push('<div class="warn">⚠ Vượt giới hạn Chandrasekhar (1,44 M☉).</div>');
  return rows.join('');
}
function refreshCfgStats() {
  const c = collectCfg(), box = document.getElementById('cfg-stats');
  box.innerHTML = c ? cfgStatsHTML(c) : '<div class="warn">Khối lượng phải là số dương.</div>';
  const cv = document.getElementById('cf-customv'); if (cv) cv.style.display = cfgEl('place').value === 'custom' ? 'block' : 'none';
}
document.getElementById('cfg-body').addEventListener('input', refreshCfgStats);
document.getElementById('cfg-body').addEventListener('change', (e) => {
  if (e.target.id === 'cf-munit') {
    const m = parseFloat(String(cfgEl('mass').value).replace(',', '.')), prev = e.target.dataset.prev;
    if (m > 0) cfgEl('mass').value = fnum(m * MASS_UNITS[prev][1] / MASS_UNITS[e.target.value][1]);
    e.target.dataset.prev = e.target.value;
  }
  refreshCfgStats();
});
document.getElementById('cfg-ok').addEventListener('click', () => {
  const c = collectCfg();
  if (!c) { showToast('⚠ Khối lượng không hợp lệ'); return; }
  c.__preset = cfgKey; pendingCfg = c; activePreset = cfgKey;
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === cfgKey));
  closeCfg(); setInteractionMode('place');
  showToast(`Đã cấu hình "${c.name}" — click lên không gian để đặt!`);
});
document.getElementById('cfg-cancel').addEventListener('click', closeCfg);
document.getElementById('cfg-reset').addEventListener('click', () => openCfg(cfgKey));
document.getElementById('cfg-overlay').addEventListener('pointerdown', (e) => { if (e.target.id === 'cfg-overlay') closeCfg(); });
window.addEventListener('keydown', (e) => {
  if (!document.getElementById('cfg-overlay').classList.contains('open')) return;
  if (e.key === 'Escape') closeCfg();
  else if (e.key === 'Enter' && e.target.tagName !== 'SELECT') document.getElementById('cfg-ok').click();
});
function activeConfig() { return (pendingCfg && pendingCfg.__preset === activePreset) ? Object.assign({}, pendingCfg) : getPresetConfig(activePreset); }
function updateChip() {
  const on = pendingCfg && pendingCfg.__preset === activePreset && (interactionMode === 'place' || interactionMode === 'launch');
  document.getElementById('place-chip').classList.toggle('show', !!on);
  if (on) document.getElementById('place-chip-text').textContent = `Đang đặt: ${pendingCfg.name} (${fnum(pendingCfg.solarMass)} M☉)`;
}
document.getElementById('chip-edit').addEventListener('click', () => openCfg(activePreset));
document.getElementById('chip-cancel').addEventListener('click', () => { pendingCfg = null; setInteractionMode('select'); });

document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => openCfg(btn.dataset.preset));
});

document.getElementById('scenario-select').addEventListener('change', (e) => { loadScenario(e.target.value); showToast('Đã chuyển cảnh vũ trụ'); });
document.getElementById('btn-pause').addEventListener('click', (e) => { isPaused = !isPaused; e.target.textContent = isPaused ? '▶ Tiếp' : '⏸ Dừng'; e.target.classList.toggle('active', isPaused); });

document.querySelectorAll('.time-controls .btn[data-speed]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.time-controls .btn[data-speed]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); timeSpeed = parseFloat(btn.dataset.speed);
    if (isPaused) { isPaused = false; document.getElementById('btn-pause').textContent = '⏸ Dừng'; }
  });
});

document.getElementById('btn-reset').addEventListener('click', () => { loadScenario(currentScenario); showToast('Đã đặt lại kịch bản'); });
document.getElementById('grav-slider').addEventListener('input', (e) => { gravityMult = parseFloat(e.target.value); document.getElementById('grav-val').textContent = gravityMult.toFixed(2) + 'x'; });
document.getElementById('chk-orbits').addEventListener('change', (e) => { staticLines.forEach(l => l.visible = e.target.checked); });
document.getElementById('btn-close-insp').addEventListener('click', () => { document.getElementById('right-panel').classList.add('hidden'); selectedBody = null; });

document.getElementById('btn-zoom-to').addEventListener('click', () => { if (selectedBody) flyCameraToBody(selectedBody); });
document.getElementById('btn-pin').addEventListener('click', (e) => {
  if (!selectedBody) return;
  selectedBody.isPinned = !selectedBody.isPinned;
  if (selectedBody.isPinned) selectedBody.vel.set(0, 0, 0);
  e.target.classList.toggle('active', selectedBody.isPinned);
  showToast(selectedBody.isPinned ? `📌 Đã ghim đứng yên ${selectedBody.name}` : `Đã thả tự do ${selectedBody.name}`);
});
document.getElementById('btn-follow').addEventListener('click', (e) => {
  if (!selectedBody) return;
  followTarget = (followTarget === selectedBody) ? null : selectedBody;
  e.target.classList.toggle('active', followTarget === selectedBody);
  showToast(followTarget ? `🎯 Khóa camera theo ${followTarget.name}` : 'Đã mở khóa camera');
});
document.getElementById('btn-reorbit').addEventListener('click', () => {
  if (!selectedBody || bodies.length < 2) return;
  let attractor = null;
  for (const b of bodies) if (b !== selectedBody && (b.kind === 'galaxy') === (selectedBody.kind === 'galaxy') && (!attractor || b.solarMass > attractor.solarMass)) attractor = b;
  if (attractor) {
    selectedBody.isPinned = false; document.getElementById('btn-pin').classList.remove('active');
    selectedBody.vel.copy(computeCircularOrbitVelocity(selectedBody.pos, attractor)); nbResetBaseline();
    showToast(`🔄 Đã đưa vào quỹ đạo quanh ${attractor.name}`);
  }
});
document.getElementById('btn-delete').addEventListener('click', () => {
  if (!selectedBody) return;
  const n = selectedBody.name; removeBody(selectedBody); showToast(`🗑️ Đã xóa ${n}`);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  syncHudOffset();
});

