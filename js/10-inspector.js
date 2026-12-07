// ==================== NHIỆT ĐỘ & BẢNG THÔNG SỐ ====================
function computeBodyTemperatureK(body) {
  if (body.kind !== 'planet' && body.kind !== 'moon') return body.baseTempK;
  let flux = 0;
  for (const other of bodies) {
    if (other !== body && (other.kind === 'star' || other.kind === 'whitedwarf')) {
      const auDist = Math.max(0.05, body.pos.distanceTo(other.pos) / AU_UNITS);
      flux += (other.luminosity || 0.02) / (auDist * auDist);
    }
  }
  const alb = Math.min(0.95, Math.max(0.02, body.albedo !== undefined ? body.albedo : 0.30));
  const tEq = flux > 0 ? 278.5 * Math.pow((1 - alb) * flux, 0.25) : 0;
  const ghEff = flux > 0 ? (body.greenhouseK || 0) * Math.min(1.6, Math.pow(flux, 0.25)) : 0;
  const baseT = Math.pow(Math.pow(2.725, 4) + Math.pow(tEq, 4) + Math.pow(body.internalHeatK || 0, 4), 0.25);
  return Math.max(2.725, baseT + ghEff + (body.impactHeatK || 0) - (body.cryoCoolK || 0));
}

function syncInspectorInputs(body) {
  const massInput = document.getElementById('real-mass-input');
  const massUnit = document.getElementById('real-mass-unit');
  if (body.solarMass >= 1e9) { massUnit.value = 'billion_sun'; massInput.value = +(body.solarMass / 1e9).toFixed(3); }
  else if (body.solarMass >= 1e6) { massUnit.value = 'million_sun'; massInput.value = +(body.solarMass / 1e6).toFixed(3); }
  else if (body.solarMass >= 0.05) { massUnit.value = 'sun'; massInput.value = +body.solarMass.toFixed(3); }
  else { massUnit.value = 'earth'; massInput.value = +(body.solarMass * EARTH_PER_SUN).toFixed(4); }
  document.getElementById('real-mass-slider').value = 0;

  const radInput = document.getElementById('real-rad-input');
  const radUnit = document.getElementById('real-rad-unit');
  if (body.radiusKm >= KM_PER_LY * 0.1) { radUnit.value = 'ly'; radInput.value = +(body.radiusKm / KM_PER_LY).toFixed(2); }
  else if (body.radiusKm >= KM_PER_AU * 0.2) { radUnit.value = 'au'; radInput.value = +(body.radiusKm / KM_PER_AU).toFixed(2); }
  else if (body.kind === 'star' && body.radiusKm >= KM_PER_RSUN * 0.2) { radUnit.value = 'rsun'; radInput.value = +(body.radiusKm / KM_PER_RSUN).toFixed(2); }
  else { radUnit.value = 'km'; radInput.value = +body.radiusKm.toFixed(2); }

  const isBH = (body.kind === 'blackhole' || body.kind === 'quasar');
  const isStar = (body.kind === 'star');
  const canBePulled = (body.kind === 'planet' || body.kind === 'moon' || body.kind === 'star' || body.kind === 'whitedwarf');

  document.getElementById('bh-real-presets').style.display = isBH ? 'block' : 'none';
  document.getElementById('btn-red-giant').style.display = (isStar && !body.isRedGiant) ? 'block' : 'none';

  const endStarBtn = document.getElementById('btn-end-star');
  if (isStar) {
    endStarBtn.style.display = 'block';
    if (body.solarMass < 8.0) {
      endStarBtn.className = 'btn btn-primary';
      endStarBtn.textContent = '⚪ Kết Thúc Vòng Đời (Tinh Vân → Sao Lùn Trắng)';
    } else if (body.solarMass < 20.0) {
      endStarBtn.className = 'btn btn-danger';
      endStarBtn.textContent = '☢️ Kết Thúc Vòng Đời (Siêu Tân Tinh → Sao Neutron)';
    } else {
      endStarBtn.className = 'btn btn-danger';
      endStarBtn.textContent = '☢️ Kết Thúc Vòng Đời (Siêu Tân Tinh → Hố Đen)';
    }
  } else {
    endStarBtn.style.display = 'none';
  }

  document.getElementById('btn-shatter').style.display = (body.kind === 'planet' || body.kind === 'moon') ? 'block' : 'none';
  document.getElementById('btn-tidal-rip').style.display = canBePulled ? 'block' : 'none';
  document.getElementById('insp-rad-label').textContent = isBH ? 'Bán Kính Schwarzschild' : 'Bán Kính Thực';
  document.getElementById('rad-input-label').textContent = isBH ? 'Bán Kính Chân Trời Rₛ:' : 'Bán Kính Thực:';
  document.getElementById('btn-pin').classList.toggle('active', body.isPinned);
  document.getElementById('btn-follow').classList.toggle('active', followTarget === body);
  if (typeof HOOKS !== 'undefined' && HOOKS.runInspectorSync) HOOKS.runInspectorSync(body);
}

function selectBody(body) {
  selectedBody = body;
  bodies.forEach(b => b.labelEl.classList.toggle('selected', b === body));
  document.getElementById('right-panel').classList.remove('hidden');
  document.getElementById('insp-name').textContent = body.name;
  document.getElementById('insp-type').textContent = body.typeLabel;
  document.getElementById('insp-desc').textContent = body.desc;
  syncInspectorInputs(body);
  updateInspectorLive();
}

function updateInspectorLive() {
  if (!selectedBody) return;
  const tempK = computeBodyTemperatureK(selectedBody);
  const tempC = tempK - 273.15;
  document.getElementById('insp-temp').textContent = tempK < 0.01
    ? `${tempK.toExponential(2)} K (-273.15°C)`
    : `${Math.round(tempK).toLocaleString('vi-VN')} K (${Math.round(tempC).toLocaleString('vi-VN')}°C)`;

  document.getElementById('insp-mass').textContent = formatMassDisplay(selectedBody.solarMass);
  document.getElementById('insp-radius').textContent = formatRadiusDisplay(selectedBody.radiusKm);
  document.getElementById('insp-vel').textContent = `${((selectedBody.vel.length() / AU_UNITS) * KM_PER_AU).toFixed(2)} km/s`;

  if (selectedBody.redshift) {
    document.getElementById('insp-extra-label').textContent = 'Độ Dịch Chuyển Đỏ';
    document.getElementById('insp-extra').textContent = selectedBody.redshift;
  } else {
    document.getElementById('insp-extra-label').textContent = 'Mật Độ Vật Chất';
    const dens = calcDensityGcm3(selectedBody.solarMass, selectedBody.radiusKm);
    document.getElementById('insp-extra').textContent = dens > 1e6 ? `${dens.toExponential(2)} g/cm³` : `${dens.toFixed(2)} g/cm³`;
  }

  let heaviest = null;
  for (const b of bodies) if (b !== selectedBody && (!heaviest || b.solarMass > heaviest.solarMass)) heaviest = b;
  document.getElementById('insp-dist').textContent = (heaviest && currentScenario === 'solar')
    ? `${(selectedBody.pos.distanceTo(heaviest.pos) / AU_UNITS).toFixed(2)} AU`
    : selectedBody.distStr;

  const evoBox = document.getElementById('evo-progress-box');
  if (selectedBody.tidalStress > 0.02) {
    evoBox.style.display = 'block';
    document.getElementById('evo-stage-label').textContent = `🌀 Trong bán kính Roche (${(selectedBody.tidalRoche || 0).toFixed(1)} đv)`;
    document.getElementById('evo-age-label').textContent = `${Math.round(selectedBody.tidalStress * 100)}%`;
    document.getElementById('evo-bar-fill').style.width = `${Math.round(selectedBody.tidalStress * 100)}%`;
  } else if (selectedBody.kind === 'star') {
    evoBox.style.display = 'block';
    const pct = Math.min(100, (selectedBody.ageYears / selectedBody.mainSeqLifeYears) * 100);
    document.getElementById('evo-stage-label').textContent = selectedBody.isRedGiant ? 'Giai đoạn: KHỔNG LỒ ĐỎ' : 'Giai đoạn: Dãy chính';
    document.getElementById('evo-age-label').textContent = `${formatPhysicalNumber(selectedBody.ageYears)} / ${formatPhysicalNumber(selectedBody.mainSeqLifeYears)} năm`;
    document.getElementById('evo-bar-fill').style.width = `${pct}%`;
  } else {
    evoBox.style.display = 'none';
  }
}

