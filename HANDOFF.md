# Vũ Trụ 3D Sandbox - ghi chú bàn giao (bản v13)
Quy tắc: grep trước, chỉ đọc đoạn cần; mỗi lượt 1 việc; test 1 lần; trả lời ngắn.
Đọc file này trước. Không mở css/ hay file không liên quan. Không in cả file ra.
three.js r128 (CDN bị chặn thì npm i three@0.128.0).

## Bản đồ file (js/)
01 shader hố đen/Kerr | 02 lưới, nền trời | 03 hiệu ứng, hạt | 04 vật liệu | 05 hằng số
06 dựng mesh | 07 thêm vật, tiến hóa sao, siêu tân tinh (endStarLifecycle) | 08 Roche, xé, mảnh vỡ, shockwave
09 kịch bản | 10 bảng thông tin | 11 đặt/kéo thả | 12 va chạm hành tinh (resolveImpact)
13 N-body | 14 vòng render | 15 bảng cấu hình | 16 sáp nhập thiên hà | 17 ảnh bề mặt, lưu/tải
18 JPL, tỉ lệ | 19 đồ thị, CSV | 20 Kerr, sóng hấp dẫn | 21 kéo dãn, thiên hà hút | 22 cảnh Ngân Hà | 23 siêu tân tinh nhiều giai đoạn | 24 va chạm hành tinh nhiều giai đoạn | 25 góc quay điện ảnh, lóe sáng | 26 mảnh đá 3D | 27 vỡ mảng lớn

Module 19-27 bọc lại (wrap) hàm toàn cục, thứ tự script quan trọng.

## Chưa làm
1. (XONG v7, js/23) Siêu tân tinh nhiều giai đoạn, tàn dư dạng sợi; tàn dư dừng theo nút Dừng. Còn: hạt mảnh vỡ và shockwave cũ chưa chắc dừng theo.
2. (XONG v9, js/24, đã làm lại hình magma/mảnh vỡ) Va chạm hành tinh đá: móp, phun vật chất, bề mặt đỏ nóng, đĩa mảnh vỡ; hiệu ứng mới dừng theo nút Dừng. Còn: chưa xét góc va; đĩa chỉ là hình ảnh, không có khối lượng.
3. Hiệu ứng nổ theo nút Dừng / tốc độ thời gian.
4. Đồ thị đường cong quay Ngân Hà (có/không vật chất tối).
5. Test tự động: mới có tests/verify.js (node tests/verify.js). 6. (XONG phần số) Cạnh bóng đen Kerr xích đạo lệch giải tích dưới 1% khi 240 bước (kiểm bằng bản sao JS, độ chính xác 64 bit, chưa đo pixel GPU); công thức Roche đúng hệ số. Kerr khóa tối thiểu 200 bước. 7. Kéo dãn và thời gian tích ứng suất vẫn là hiệu ứng dựng sẵn.

## Mục lục hàm (file:dòng) - tra ở đây, rồi chỉ đọc đúng đoạn đó
- 01-core-render.js: syncHudOffset:2 createSoftCircleTexture:246
- 02-spacetime-sky.js: createStarburstTexture:141 nearestLightPos:161 createAtmosphereMaterial:171
- 03-fx-debris.js: fxEmit:38 updateFX:46 spawnImpactFX:67 debEmit:120 debrisClear:127
- 04-materials.js: createEarthMaterial:1 createBackSideGlowMaterial:74 createStarSurfaceMaterial:97 createAccretionShaderMaterial:146 createGravitationalLensShaderMaterial:181 createVolumetricJetMaterial:207
- 05-constants-state.js: calcSchwarzschildKm:10 computePhysicalRadiusFromMass:12 calcVisualRadiusFromReal:28 calcDensityGcm3:40 formatPhysicalNumber:46 formatMassDisplay:56 formatRadiusDisplay:59
- 06-mesh-builders.js: createPlanetSurfaceMaterial:2 createRingMaterial:79 createGlowTexture:110 buildGalaxy:119 buildCelestialMesh:206
- 07-bodies-lifecycle.js: addBody:2 updateBodyPhysicalParams:87 updateStarAppearanceByTemp:133 enterRedGiantPhase:151 endStarLifecycle:176
- 08-tidal-world.js: horizonKm:5 isTidalPrimary:6 rocheKm:14 rocheUnits:19 spawnTidalDebris:21 updateDebris:38 shredPlanet:94 disposeObject:130 removeBody:141 clearUniverse:154 spawnDebrisCloud:165 addOrbitRing:175 spawnShockwave:184 computeCircularOrbitVelocity:205 flyCameraToBody:213 updateSpacetimeWells:221
- 09-scenarios.js: loadScenario:2
- 10-inspector.js: computeBodyTemperatureK:2 syncInspectorInputs:14 selectBody:62 updateInspectorLive:73
- 11-input-presets.js: clearLaunchArrow:6 updateMouseNDC:8 getSmartWorldPoint:15 startDraggingBody:24 victimProbe:32 getPresetConfig:37
- 12-impact-physics.js: impactOutcome:3 resolveImpact:16 showImpactReport:55 moonShouldRelease:71
- 13-nbody.js: nbEnsure:9 nbResetBaseline:16 nbGather:17 nbAccel:34 nbTimestep:49 nbVerlet:65 nbEuler:73 nbEnergy:80 nbSampleEnergy:93 nbFindCollision:103 nbScatter:115 updateRails:119 rockyBody:130 collisionCounts:131 resolveCollision:136 integrateNBody:156 stepPhysics:190
- 14-render-loop-ui.js: applyQuality:7 adaptQuality:15 drawNbPanel:30 formatCosmicTelemetry:52 animate:65 updateBlackHolePass:212 showToast:239 applyRealMassFromUI:245 applyRealRadiusFromUI:272 setInteractionMode:345
- 15-config-panel.js: openCfg:12 closeCfg:58 collectCfg:60 cfgStatsHTML:93 refreshCfgStats:133 activeConfig:163 updateChip:164
- 16-merger.js: erfApprox:6 createMergerState:7 stepMerger:35 startMerger:63 stopMerger:80 drawMerger:85 updateMerger:94
- 17-textures-save.js: loadTex:4 createPhotoMaterial:11 setSurface:41 applyRealTexture:46 serializeUniverse:57 restoreUniverse:64
- 18-realism.js: jplState:21 jplEllipsePoints:42 applyJplEpoch:52 setRealScale:85
- 23-supernova.js: bọc endStarLifecycle (sao >= 8 M☉), window.SN
- 24-impact-fx.js: bọc resolveImpact, collisionCounts, isTidalPrimary; window.IMPACT
- 25-cinematic.js: đọc IMPACT.hits, ô chk-cine, window.CINE
- 26-rocks.js: InstancedMesh đá 3D theo IMPACT.fx (420 viên, 3 draw call), window.ROCKS. (Mục 4 phim đã xong ở js/27.)
- 27-shatter.js: khi Q/Q* >= 1, cầu vỡ 30 phiến vỏ lởm chởm, lõi nóng, khói bụi (hình ảnh), window.SHATTER. Mảng không có khối lượng, màu lấy từ màu chính chứ chưa dùng ảnh bề mặt.
