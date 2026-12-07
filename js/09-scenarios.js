// ==================== 6 KỊCH BẢN VŨ TRỤ ====================
// Các module khác đăng ký việc dọn/khởi tạo theo cảnh qua HOOKS.load (js/00-hooks.js), không bọc hàm này nữa.
function loadScenario(name) { HOOKS.runLoad(name, loadScenarioCore); }
function loadScenarioCore(name) {
  clearUniverse();
  currentScenario = name;
  elapsedSimSeconds = 0;
  if (name === 'merger') { startMerger(); return; }

  if (name === 'solar') {
    camera.position.set(0, 125, 225);
    controls.target.set(0, 0, 0);
    sunLight.intensity = 2.15;

    const sun = addBody({
      name: 'Mặt Trời (Sun)', typeLabel: 'Sao dãy chính (G2V)', kind: 'star',
      solarMass: 1.0, radiusKm: 696340, luminosity: 1.0, baseTempK: 5778,
      ageYears: 4.6e9, distStr: 'Trung tâm Hệ Mặt Trời',
      color: '#fbbf24', isPinned: true,
      desc: 'Ngôi sao 1.0 M☉ (< 8 M☉). Khi hết nhiên liệu, Mặt Trời sẽ phình thành Sao Khổng Lồ Đỏ, thổi bay lớp vỏ tạo Tinh Vân Hành Tinh và lõi sụp đổ thành Sao Lùn Trắng!',
      x: 0, y: 0, z: 0
    });
    selectBody(sun);

    const planets = [
      { name: 'Sao Thủy', type: 'Hành tinh đất đá', r: 28, mEarth: 0.055, radKm: 2439, dist: '0.39 AU', gh: 0, alb: 0.088, tilt: 0.03, col: '#9ca3af', sec: '#4b5563', desc: 'Hành tinh gần Mặt Trời nhất.' },
      { name: 'Sao Kim', type: 'Hành tinh đất đá', r: 44, mEarth: 0.815, radKm: 6051, dist: '0.72 AU', gh: 505, alb: 0.76, tilt: 177.4, col: '#eab308', sec: '#a16207', desc: 'Hành tinh nóng nhất Hệ Mặt Trời do hiệu ứng nhà kính cực mạnh (~737 K).' },
      { name: 'Trái Đất', type: 'Hành tinh đất đá', r: 64, mEarth: 1.0, radKm: 6371, dist: '1.00 AU', gh: 33, alb: 0.306, tilt: 23.44, tex: 'earth', col: '#38bdf8', sec: '#16a34a', desc: 'Quay đúng 1 vòng / 365,25 ngày ở tốc độ 1x thực tế. Trục nghiêng 23,4°.', moons: [
        { name: 'Mặt Trăng (Moon)', d: 6.2, mEarth: 0.0123, radKm: 1737, periodDays: 27.32, alb: 0.11, incl: 5.14, col: '#cbd5e1', sec: '#64748b', desc: 'Vệ tinh tự nhiên của Trái Đất (nghiêng 5,14°).' }
      ]},
      { name: 'Sao Hỏa', type: 'Hành tinh đất đá', r: 88, mEarth: 0.107, radKm: 3389, dist: '1.52 AU', gh: 5, alb: 0.25, tilt: 25.19, col: '#dc2626', sec: '#7f1d1d', desc: 'Hành tinh Đỏ với chỏm băng cực và hẻm núi sâu.' },
      { name: 'Sao Mộc', type: 'Khí khổng lồ', r: 134, mEarth: 317.8, radKm: 69911, dist: '5.20 AU', gh: 15, alb: 0.503, intH: 45, tilt: 3.13, tex: 'gas', col: '#f59e0b', sec: '#92400e', desc: 'Hành tinh lớn nhất Hệ Mặt Trời với Vết Đỏ Lớn.', moons: [
        { name: 'Vệ tinh Io', d: 14.5, mEarth: 0.015, radKm: 1821, periodDays: 1.77, alb: 0.63, incl: 0.05, col: '#fde047', sec: '#ca8a04', desc: 'Vệ tinh núi lửa.' },
        { name: 'Vệ tinh Europa', d: 19.0, mEarth: 0.008, radKm: 1560, periodDays: 3.55, alb: 0.67, incl: 0.47, col: '#e0f2fe', sec: '#7dd3fc', desc: 'Đại dương băng ngầm.' },
        { name: 'Vệ tinh Ganymede', d: 24.5, mEarth: 0.025, radKm: 2634, periodDays: 7.15, alb: 0.43, incl: 0.2, col: '#94a3b8', sec: '#475569', desc: 'Mặt trăng lớn nhất Hệ Mặt Trời.' }
      ]},
      { name: 'Sao Thổ', type: 'Khí khổng lồ', r: 186, mEarth: 95.2, radKm: 58232, dist: '9.58 AU', gh: 12, alb: 0.342, intH: 30, tilt: 26.73, tex: 'gas', hasRings: true, col: '#eab308', sec: '#854d0e', desc: 'Sở hữu hệ vành đai băng nghiêng 26,7° và vệ tinh Titan.', moons: [
        { name: 'Vệ tinh Titan', d: 21.0, mEarth: 0.0225, radKm: 2574, periodDays: 15.95, alb: 0.22, incl: 0.35, col: '#f59e0b', sec: '#b45309', desc: 'Mặt trăng có khí quyển dày đặc.' }
      ]},
      { name: 'Sao Thiên Vương', type: 'Băng khổng lồ', r: 232, mEarth: 14.5, radKm: 25362, dist: '19.2 AU', gh: 8, alb: 0.30, intH: 10, tilt: 97.77, tex: 'gas', col: '#7dd3fc', sec: '#0284c7', desc: 'Trục tự quay nghiêng 97,8 độ.' },
      { name: 'Sao Hải Vương', type: 'Băng khổng lồ', r: 274, mEarth: 17.1, radKm: 24622, dist: '30.1 AU', gh: 10, alb: 0.29, intH: 22, tilt: 28.32, tex: 'gas', col: '#2563eb', sec: '#1e3a8a', desc: 'Hành tinh xa Mặt Trời nhất với gió siêu thanh.' }
    ];

    planets.forEach((p, idx) => {
      addOrbitRing(p.r);
      const angle = idx * 0.85;
      const pos = new THREE.Vector3(Math.cos(angle) * p.r, 0, Math.sin(angle) * p.r);
      const vel = computeCircularOrbitVelocity(pos, sun);
      const planetBody = addBody({
        name: p.name, typeLabel: p.type, kind: 'planet',
        solarMass: p.mEarth / EARTH_PER_SUN, radiusKm: p.radKm,
        distStr: p.dist, greenhouseK: p.gh, albedo: p.alb, internalHeatK: p.intH || 0, axialTiltDeg: p.tilt || 0,
        texStyle: p.tex || 'rocky', hasRings: p.hasRings || false, color: p.col, secColor: p.sec, desc: p.desc,
        x: pos.x, y: 0, z: pos.z, vx: vel.x, vy: 0, vz: vel.z
      });

      if (p.moons) {
        p.moons.forEach((m, mIdx) => {
          const mAng = mIdx * 2.1;
          const mPos = new THREE.Vector3(pos.x + Math.cos(mAng) * m.d, 0, pos.z + Math.sin(mAng) * m.d);
          const mVel = computeCircularOrbitVelocity(mPos, planetBody);
          addBody({
            name: m.name, typeLabel: 'Vệ tinh tự nhiên (Mặt Trăng)', kind: 'moon',
            solarMass: m.mEarth / EARTH_PER_SUN, radiusKm: m.radKm,
            distStr: `Quỹ đạo ${m.periodDays} ngày quanh ${p.name}`,
            color: m.col, secColor: m.sec, desc: m.desc,
            albedo: m.alb, orbitIncl: (m.incl || 0) * Math.PI / 180,
            parentBody: planetBody, orbitRadius: m.d, orbitAngle: mAng,
            x: mPos.x, y: 0, z: mPos.z, vx: mVel.x, vy: 0, vz: mVel.z
          });
        });
      }
    });

  } else if (name === 'monsters') {
    camera.position.set(0, 145, 255);
    controls.target.set(0, 0, 0);

    const quasar = addBody({
      name: 'Quasar 3C 273 (Chuẩn Tinh)', typeLabel: 'Quái vật hố đen phun tia plasma', kind: 'quasar',
      solarMass: 886000000, distStr: '2.44 tỷ năm ánh sáng', color: '#38bdf8', isPinned: true,
      desc: 'Hố đen siêu khối lượng với đĩa bồi tụ hiệu ứng Doppler và hai luồng tia plasma xuyên không gian.',
      x: 0, y: 0, z: 0
    });
    selectBody(quasar);

    addBody({
      name: 'Sao Từ Magnetar SGR 1806-20', typeLabel: 'Quái vật từ trường vũ trụ', kind: 'magnetar',
      solarMass: 2.1, radiusKm: 10.5, baseTempK: 1200000, distStr: '50,000 năm ánh sáng', color: '#e879f9', isPinned: true,
      desc: 'Sao neutron siêu đặc bẻ cong không-thời gian thành giếng sâu.',
      x: -95, y: 0, z: 45
    });

    const rgPos = new THREE.Vector3(115, 0, -45);
    const rgVel = computeCircularOrbitVelocity(rgPos, quasar);
    addBody({
      name: 'Stephenson 2-18 (Siêu Khổng Lồ Đỏ)', typeLabel: 'Sao Siêu Khổng Lồ Đỏ', kind: 'star',
      solarMass: 28, radiusKm: 2150 * KM_PER_RSUN, luminosity: 440000, baseTempK: 3200,
      isRedGiant: true, giantExpansion: 45, distStr: '18,900 năm ánh sáng', color: '#ea580c', isPinned: false,
      desc: 'Ngôi sao siêu khổng lồ đỏ đang quay quanh Quasar. Vì quá loãng nên bán kính Roche thật của nó quanh Quasar lớn hơn cả khung cảnh: nó bị xé toạc ngay, mảnh vỡ rơi xoáy vào đĩa bồi tụ. Bấm ↺ Đặt lại để xem lại.',
      x: rgPos.x, y: 0, z: rgPos.z, vx: rgVel.x, vy: 0, vz: rgVel.z
    });

    addBody({
      name: 'Lỗ Giun Einstein-Rosen (Wormhole)', typeLabel: 'Cổng phản hấp dẫn (-G)', kind: 'wormhole',
      solarMass: 50000, distStr: 'Dị thường không-thời gian', color: '#a855f7', isPinned: true, isRepulsor: true,
      desc: 'Cầu nối không-thời gian mang năng lượng âm làm vồng ngược lưới không-thời gian và đẩy văng thiên thể.',
      x: 15, y: 0, z: 125
    });

    for (let i = 0; i < 3; i++) {
      const ang = i * 2.0 + 0.4, r = 74 + i * 16;
      const pos = new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r);
      const vel = computeCircularOrbitVelocity(pos, quasar);
      addBody({
        name: `Hành Tinh Quỹ Đạo #${i + 1}`, typeLabel: 'Hành tinh đá', kind: 'planet',
        solarMass: 1 / EARTH_PER_SUN, radiusKm: 6371, color: '#38bdf8', desc: 'Hành tinh quay quanh Quasar.',
        x: pos.x, y: 0, z: pos.z, vx: vel.x, vy: 0, vz: vel.z
      });
    }

  } else if (name === 'blackhole') {
    camera.position.set(0, 230, 520);
    controls.target.set(0, 0, 0);
    const sgrA = addBody({
      name: 'Sagittarius A* (Tâm Ngân Hà)', typeLabel: 'Hố đen siêu khối lượng', kind: 'blackhole',
      solarMass: 4300000, distStr: '26,673 năm ánh sáng', color: '#f97316', isPinned: true,
      desc: 'Hố đen siêu khối lượng 4,3 triệu Mặt Trời ở trung tâm Dải Ngân Hà.', x: 0, y: 0, z: 0
    });
    selectBody(sgrA);

    [
      { name: 'Sao S62', r: 260, mSun: 6.1, col: '#fef08a', dist: '16 AU', desc: 'Ngôi sao tiến sát Sagittarius A* nhất.' },
      { name: 'Sao S2 (S0-2)', r: 330, mSun: 14, col: '#bae6fd', dist: '120 AU', desc: 'Đạt vận tốc 7.650 km/s khi lướt qua cận điểm hố đen.' },
      { name: 'Sao Từ SGR J1745-2900', r: 150, mSun: 1.5, kind: 'magnetar', col: '#e879f9', dist: '0.3 năm ánh sáng', desc: 'Sao từ Magnetar quay quanh hố đen tâm Ngân Hà.' }
    ].forEach((s, i) => {
      addOrbitRing(s.r);
      const ang = i * 2.1;
      const pos = new THREE.Vector3(Math.cos(ang) * s.r, 0, Math.sin(ang) * s.r);
      const vel = computeCircularOrbitVelocity(pos, sgrA);
      addBody({
        name: s.name, typeLabel: s.kind === 'magnetar' ? 'Sao Từ Magnetar' : 'Sao cụm trung tâm',
        kind: s.kind || 'star', solarMass: s.mSun, distStr: s.dist, color: s.col, desc: s.desc,
        x: pos.x, y: 0, z: pos.z, vx: vel.x, vy: 0, vz: vel.z
      });
    });

  } else if (name === 'ton618') {
    camera.position.set(0, 95, 220);
    controls.target.set(0, 0, 0);
    const ton = addBody({
      name: 'TON 618 (Siêu Hố Đen Quasar)', typeLabel: 'Hố đen cực đại (Ultramassive)', kind: 'blackhole',
      solarMass: 66000000000, distStr: '10.37 tỷ năm ánh sáng', color: '#fb923c', isPinned: true,
      desc: 'Nặng 66 tỷ lần Mặt Trời. Chọn 📍 Đặt → 🔴 Khổng Lồ Đỏ 2-18 ngay cạnh TON 618: bán kính Roche thật của sao nằm ngoài chân trời nên nó bị xé; thử thêm Sao 1 M☉ để thấy tiêu chí Hills (bị nuốt nguyên khối).',
      x: 0, y: 0, z: 0
    });
    selectBody(ton);

  } else if (name === 'galaxies') {
    camera.position.set(0, 175, 290);
    controls.target.set(0, 0, 0);
    const mw = addBody({
      name: 'Dải Ngân Hà (Milky Way)', typeLabel: 'Thiên hà xoắn ốc (SBbc)', kind: 'galaxy',
      solarMass: 1.5e12, radiusKm: 52850 * KM_PER_LY, baseTempK: 15, distStr: '0 năm ánh sáng', redshift: 'z = 0.0000',
      color: '#fef08a', armColor: '#38bdf8', arms: 4, tiltX: 0.25, desc: 'Thiên hà quê hương chứa ~300 tỷ ngôi sao.',
      x: -85, y: 8, z: -30, vx: 0.0002, vy: 0, vz: 0.0001
    });
    addBody({
      name: 'Thiên Hà Tiên Nữ (M31)', typeLabel: 'Thiên hà xoắn ốc lớn', kind: 'galaxy',
      solarMass: 1.5e12, radiusKm: 110000 * KM_PER_LY, baseTempK: 14, distStr: '2.537 triệu năm ánh sáng', redshift: 'z = -0.0010',
      color: '#fde047', armColor: '#c084fc', arms: 4, tiltX: -0.45, desc: 'Thiên hà lớn nhất Nhóm Địa Phương với ~1 nghìn tỷ ngôi sao.',
      x: 85, y: -8, z: 30, vx: -0.0002, vy: 0, vz: -0.0001
    });
    selectBody(mw);

  } else if (name === 'observable') {
    camera.position.set(0, 290, 480);
    controls.target.set(0, 0, 0);
    const galaxiesData = [
      { name: 'Nhóm Địa Phương (Milky Way & M31)', type: 'Cụm thiên hà nhà', mSun: 3e12, radLy: 5e6, dist: '0 ly', z: 'z = 0.000', col: '#fef08a', arm: '#38bdf8', x: 0, y: 0, zPos: 0, desc: 'Gồm Dải Ngân Hà, Tiên Nữ (M31), Tam Giác (M33).' },
      { name: 'Thiên Hà M87 (Siêu Đám Xử Nữ)', type: 'Thiên hà elip siêu khổng lồ', mSun: 6.5e12, radLy: 66000, shape: 'elliptical', dist: '53.5 triệu ly', z: 'z = 0.0043', col: '#fdba74', arm: '#f97316', x: 110, y: 20, zPos: -65, desc: 'Sở hữu hố đen siêu khối lượng M87*.' },
      { name: 'Thiên Hà Mũ Rộng Vành (M104)', type: 'Thiên hà xoắn ốc nhìn nghiêng', mSun: 8e11, radLy: 25000, tiltX: 1.38, dist: '29.3 triệu ly', z: 'z = 0.0034', col: '#fde047', arm: '#eab308', x: -135, y: -25, zPos: 85, desc: 'Lõi phình cực sáng và vành bụi tối bao quanh.' },
      { name: 'Thiên Hà Xoáy Nước (M51)', type: 'Thiên hà xoắn ốc kinh điển', mSun: 1.6e11, radLy: 38000, dist: '31 triệu ly', z: 'z = 0.0015', col: '#bae6fd', arm: '#38bdf8', x: -195, y: 55, zPos: -155, desc: 'Cánh tay xoắn ốc kinh điển tương tác với NGC 5195.' },
      { name: 'IC 1101 (Thiên Hà Lớn Nhất)', type: 'Thiên hà elip khổng lồ (cD)', mSun: 1e14, radLy: 2e6, shape: 'elliptical', dist: '1.045 tỷ ly', z: 'z = 0.0779', col: '#fed7aa', arm: '#fb7185', x: 195, y: -45, zPos: 145, desc: 'Rộng gấp gần 40 lần Dải Ngân Hà.' },
      { name: 'JADES-GS-z14-0 (Cổ Đại Nhất)', type: 'Thiên hà thời Bình Minh Vũ Trụ', mSun: 4e8, radLy: 800, dist: '33.8 tỷ ly', z: 'z = 14.32', col: '#f43f5e', arm: '#fb7185', x: 35, y: 110, zPos: 210, desc: 'Hình thành ~290 triệu năm sau Big Bang.' },
      { name: 'Điểm Hút Lớn (Laniakea)', type: 'Siêu đám thiên hà', mSun: 1e16, radLy: 2.6e8, dist: '200 triệu ly', z: 'z = 0.016', col: '#c084fc', arm: '#818cf8', x: -75, y: -95, zPos: -230, desc: 'Tâm hấp dẫn kéo hàng trăm nghìn thiên hà.' }
    ];
    galaxiesData.forEach(g => {
      addBody({
        name: g.name, typeLabel: g.type, kind: 'galaxy', solarMass: g.mSun, radiusKm: g.radLy * KM_PER_LY,
        galaxyShape: g.shape, tiltX: g.tiltX, baseTempK: 2.725, distStr: g.dist, redshift: g.z, color: g.col, armColor: g.arm, desc: g.desc,
        x: g.x, y: g.y, z: g.zPos, isPinned: true
      });
    });

  } else if (name === 'kilonova') {
    camera.position.set(0, 75, 130);
    controls.target.set(0, 0, 0);
    sunLight.intensity = 1.6;
    const chkGR = document.getElementById('chk-gr1pn'); if (chkGR) chkGR.checked = true;
    const sep = 26, m1 = 1.48, m2 = 1.35, Mt = m1 + m2;
    const vOrb = Math.sqrt(G_PHYSICAL * gravityMult * Mt / sep) * 0.86; // hơi dưới tốc độ tròn để xoáy nhanh vào nhau
    const ns1 = addBody({
      name: 'Pulsar A (1.48 M☉)', typeLabel: 'Sao Neutron nhị phân', kind: 'neutron',
      solarMass: m1, baseTempK: 950000, color: '#38bdf8',
      desc: 'Hai sao Neutron đang xoáy vào nhau do mất năng lượng sóng hấp dẫn (2.5PN). Khi va chạm sẽ bùng nổ KILONOVA, bắn tia Gamma (sGRB) và sụp đổ thành Hố Đen Kerr!',
      x: -sep * (m2 / Mt), y: 0, z: 0, vx: 0, vy: 0, vz: vOrb * (m2 / Mt)
    });
    addBody({
      name: 'Magnetar B (1.35 M☉)', typeLabel: 'Sao Từ nhị phân', kind: 'magnetar',
      solarMass: m2, baseTempK: 1300000, color: '#e879f9',
      desc: 'Sao Từ đồng hành trong hệ nhị phân sắp hợp nhất thành Kilonova.',
      x: sep * (m1 / Mt), y: 0, z: 0, vx: 0, vy: 0, vz: -vOrb * (m1 / Mt)
    });
    selectBody(ns1);
    showToast('💥 Hệ nhị phân Sao Neutron đang xoáy vào nhau — chuẩn bị chứng kiến Kilonova!');

  } else if (name === 'tde') {
    camera.position.set(0, 95, 195);
    controls.target.set(0, 0, 0);
    sunLight.intensity = 1.8;
    const bh = addBody({
      name: 'Hố Đen Ngủ Yên (10 Triệu M☉)', typeLabel: 'Hố đen siêu khối lượng (chưa có đĩa)', kind: 'blackhole',
      solarMass: 1e7, spin: 0.72, noDisk: true, isPinned: true, color: '#f97316',
      desc: 'Hố đen ban đầu không có đĩa bồi tụ. Khi xé toạc ngôi sao Khổng Lồ Đỏ đi vào giới hạn Roche, vật chất sao sẽ tạo thành ĐĨA BỒI TỤ rực sáng & Tia Phản Lực tương đối tính (TDE)!',
      x: 0, y: 0, z: 0
    });
    const starPos = new THREE.Vector3(105, 4, 24);
    const vCirc = computeCircularOrbitVelocity(starPos, bh);
    // Quỹ đạo lệch tâm lao sát vùng Roche của hố đen
    const victim = addBody({
      name: 'Sao Khổng Lồ Đỏ (3.5 M☉)', typeLabel: 'Sao bị hút TDE', kind: 'star',
      solarMass: 3.5, isRedGiant: true, giantExpansion: 32, baseTempK: 3300, color: '#ea580c',
      desc: 'Đang lao vào bán kính Roche của Hố Đen ngủ yên — lớp vỏ khí sẽ bị kéo dãn và xé toạc tạo đĩa bồi tụ.',
      x: starPos.x, y: starPos.y, z: starPos.z, vx: vCirc.x * 0.42, vy: 0, vz: vCirc.z * 0.42
    });
    selectBody(victim);
    showToast('🌀 Quan sát Sao Khổng Lồ Đỏ lao vào bán kính Roche của Hố Đen ngủ yên tạo Đĩa Bồi Tụ (TDE)!');
  }
}

