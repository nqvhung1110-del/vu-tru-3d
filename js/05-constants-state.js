// ==================== HẰNG SỐ VẬT LÝ ====================
const EARTH_PER_SUN = 332946;
const KM_PER_AU = 149597870.7;
const KM_PER_RSUN = 696340;
const KM_PER_LY = 9.4607e12;
const AU_UNITS = 64;
const SECONDS_PER_YEAR = 31557600;
const G_PHYSICAL = Math.pow((2 * Math.PI * AU_UNITS) / SECONDS_PER_YEAR, 2) * AU_UNITS;

function calcSchwarzschildKm(solarMass) { return 2.95325 * solarMass; }

function computePhysicalRadiusFromMass(kind, solarMass, isRedGiant = false, giantFactor = 1) {
  if (kind === 'blackhole' || kind === 'quasar') return calcSchwarzschildKm(solarMass);
  if (kind === 'neutron' || kind === 'magnetar') return Math.max(8.5, 11.5 * Math.pow(1.4 / Math.max(0.5, solarMass), 0.33));
  if (kind === 'whitedwarf') return Math.max(2500, 6200 * Math.pow(0.6 / Math.max(0.1, solarMass), 0.33));
  if (kind === 'wormhole') return 50000;
  if (kind === 'star') {
    const baseR = solarMass >= 1 ? KM_PER_RSUN * Math.pow(solarMass, 0.57) : KM_PER_RSUN * Math.pow(solarMass, 0.8);
    return baseR * (isRedGiant ? giantFactor : 1);
  }
  if (kind === 'moon') return 1737 * Math.pow(Math.max(1e-5, (solarMass * EARTH_PER_SUN) / 0.0123), 0.27);
  const mEarth = solarMass * EARTH_PER_SUN;
  if (mEarth < 15) return 6371 * Math.pow(Math.max(1e-4, mEarth), 0.27);
  const rAt15 = 6371 * Math.pow(15, 0.27);
  return Math.min(95000, rAt15 * 2.2 * Math.pow(mEarth / 15, 0.14));
}

function calcVisualRadiusFromReal(kind, solarMass, radiusKm) {
  if (typeof realScale !== 'undefined' && realScale && ['planet','moon','star','whitedwarf','neutron','magnetar'].includes(kind)) return Math.max(radiusKm / UNIT_KM, 1e-5);
  if (kind === 'blackhole' || kind === 'quasar') return Math.min(36, Math.max(4.8, 3.0 + Math.log10(Math.max(1, solarMass)) * 2.5));
  if (kind === 'wormhole') return 7.2;
  if (kind === 'neutron' || kind === 'magnetar') return 3.8;
  if (kind === 'whitedwarf') return 4.2;
  if (kind === 'galaxy') return Math.min(34, Math.max(11, 7 + Math.log10(Math.max(1000, radiusKm / KM_PER_LY)) * 3.2));
  if (kind === 'star') return Math.min(42, Math.max(6.2, 9.8 * Math.pow(radiusKm / KM_PER_RSUN, 0.34)));
  if (kind === 'moon') return Math.min(1.8, Math.max(0.65, 0.9 * Math.pow(radiusKm / 1737, 0.45)));
  return Math.min(12.5, Math.max(1.5, 2.7 * Math.pow(radiusKm / 6371, 0.45)));
}

function calcDensityGcm3(solarMass, radiusKm) {
  const massGrams = solarMass * 1.98847e33;
  const radCm = radiusKm * 1e5;
  return massGrams / Math.max(1, (4 / 3) * Math.PI * Math.pow(radCm, 3));
}

function formatPhysicalNumber(val) {
  if (!isFinite(val)) return '---';
  if (val >= 1e12) return (val / 1e12).toFixed(2) + ' nghìn tỷ';
  if (val >= 1e9) return (val / 1e9).toFixed(2) + ' tỷ';
  if (val >= 1e6) return (val / 1e6).toFixed(2) + ' triệu';
  if (val >= 1000) return Math.round(val).toLocaleString('vi-VN');
  if (val >= 1) return val.toFixed(2);
  return val.toPrecision(3);
}

function formatMassDisplay(solarMass) {
  return solarMass < 0.01 ? `${formatPhysicalNumber(solarMass * EARTH_PER_SUN)} M⊕` : `${formatPhysicalNumber(solarMass)} M☉`;
}
function formatRadiusDisplay(radiusKm) {
  if (radiusKm >= KM_PER_LY * 0.1) return `${formatPhysicalNumber(radiusKm / KM_PER_LY)} năm ánh sáng`;
  if (radiusKm >= KM_PER_AU * 0.2) return `${formatPhysicalNumber(radiusKm / KM_PER_AU)} AU`;
  return `${formatPhysicalNumber(radiusKm)} km`;
}

let bodies = [], debrisList = [], staticLines = [], shockwaves = [], animatedShaders = [];
let selectedBody = null, followTarget = null, cameraFlyGoal = null;
let interactionMode = 'select', activePreset = 'rocky', isPaused = false;
const SPIN_HOURS = { "Sao Thủy": 1408, "Sao Kim": -5832, "Trái Đất": 24, "Sao Hỏa": 24.6, "Sao Mộc": 9.9, "Sao Thổ": 10.7, "Sao Thiên Vương": -17.2, "Sao Hải Vương": 16.1 };
let timeSpeed = 86400, gravityMult = 1.0, elapsedSimSeconds = 0, currentScenario = 'solar';

