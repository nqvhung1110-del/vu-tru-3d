# Vũ Trụ 3D Sandbox — HANDOFF (bản v19)
Dành cho AI tiếp quản. Đọc hết file này (khoảng 3 phút) rồi mới làm. Đừng mở lại cả codebase.

## 0. Quy tắc làm việc (tiết kiệm token)
- Người dùng nói tiếng Việt, thân mật, thẳng. Trả lời NGẮN, tiếng Việt, bỏ vòng vo.
- Mỗi lượt làm 1 việc. `grep -n` trước, chỉ `sed -n` đúng đoạn cần. Không in cả file. Không mở `css/` trừ khi sửa giao diện.
- Test 1 lần cho mỗi thay đổi (xem mục 3). Kiểm tra số học bằng chạy thật, không đoán.
- Không làm việc người dùng chưa yêu cầu. Việc hiện tại do người dùng chọn (mục 5).
- Giao file: zip `HANDOFF.md index.html css js tests` thành `universe-vNN-ban-giao.zip` rồi gửi cho người dùng. Tăng số v mỗi lần giao.
- Mục `## Mục lục hàm` ở cuối file là bảng tra "tên hàm → file:dòng". Số dòng có thể lệch vài dòng, `grep -n "function tên"` để chắc.

## 1. Dự án là gì
Sandbox vũ trụ 3D chạy thuần trình duyệt (three.js r128, không build, không server). Mở `index.html` là chạy.
Vật lý thật ở mức xấp xỉ có ghi chú: N-body (Velocity Verlet thích ứng), Roche thật + tiêu chí Hills, hố đen Kerr (dò tia GPU), va chạm đá theo năng lượng (Leinhardt & Stewart), siêu tân tinh, sáp nhập thiên hà, xưởng tạo hành tinh.
CDN bị chặn trong sandbox: `npm i three@0.128.0` rồi chặn/đổi hướng request (xem `tests/browser-planetlab.py`, biến `THREE_ROOT`).

## 2. Kiến trúc và bẫy đã gặp
- `index.html` nạp `js/00…32` theo thứ tự bằng `<script>` thường (không phải module). Mọi hàm/biến là toàn cục. THỨ TỰ SCRIPT QUAN TRỌNG.
- HOOK (v19, js/00-hooks.js, nạp ĐẦU TIÊN): KHÔNG còn bọc tay `stepPhysics`/`loadScenario`/`collisionCounts`/`isTidalPrimary`. Module mới đăng ký: `HOOKS.step(tên, fn(dt), prio)` (chạy sau mỗi bước), `HOOKS.load(tên, {before, after}, prio)` (kiểu củ hành: before chạy prio LỚN→NHỎ, after NHỎ→LỚN; prio = số module), `HOOKS.vetoCollide(tên, (a,b)=>bool)`, `HOOKS.vetoTidal(tên, (v,p)=>bool)`, `HOOKS.on/emit('before-change', lý do, loại)`. `HOOKS.report()` in thứ tự thật. Hàm nóng (veto) không được cấp phát. Còn bọc tay: `addBody`, `removeBody`, `updateBodyPhysicalParams`, `resolveImpact` (1–2 lớp, hàm khai báo bằng `function` thì mới gán đè được).
- BẪY class CSS: module 25 gọi `classList.toggle('cine', !!shot)` MỖI KHUNG, nên chế độ điện ảnh phím H dùng class riêng `clean` (js/31). Đừng dùng chung tên class giữa các module.
- N-body nhanh (v19, js/13a): `nbTimestepFast`, `nbFindCollisionFast` (từ 64 vật; kết quả GIỐNG HỆT vét cạn, kiểm bằng `tests/verify-nbody-fast.js`), `nbAccelTree` Barnes–Hut chỉ khi n >= 1500 và không có vật đẩy (xấp xỉ, θ=0,5; dưới ~2000 vật nó CHẬM hơn tổng cặp). Vòng Roche chỉ lặp trên `isTidalCandidate`.
- Hoàn tác/tự lưu (v19, js/32): bản chụp `serializeUniverse(true)` (không dồn bụi thật). Hàm lõi phát `HOOKS.emit('before-change', lý do, 'user'|'auto'|'force')` ngay TRƯỚC khi đổi trạng thái; 'user' chỉ tính khi có thao tác người dùng (cờ đặt bởi sự kiện chuột/phím), một thao tác một bản chụp; 'auto' (va chạm, xé, sao chết) gộp trong 2 s. Chỉ khôi phục trạng thái thiên thể, không khôi phục hiệu ứng tạm. Không hỗ trợ sáp nhập thiên hà, sóng hấp dẫn, Ngân Hà. Tự lưu ở `localStorage['vutru.autosave.v1']` mỗi 15 s, khi ẩn tab và khi đóng trang, CHỈ sau khi người dùng đã đổi gì đó (cảnh mặc định không ghi đè bản cũ); mở lại có banner khôi phục.
- Đơn vị cảnh: 1 AU = `AU_UNITS` = 64 đơn vị; 1 đơn vị ≈ 2,34 triệu km (`UNIT_KM`). Khối lượng lưu theo M☉ (`solarMass`), hành tinh đổi qua `EARTH_PER_SUN`. Bán kính vật lý `radiusKm`, bán kính hiển thị `radius` (có thể bị co giãn "dễ nhìn", module 18).
- Mỗi thiên thể là object `body` trong mảng toàn cục `bodies`; `body.cfg` là bản sao cấu hình để lưu/tải. MUỐN LƯU THÊM DỮ LIỆU: nhét vào `cfg` (ví dụ `cfg.lab`), `serializeUniverse` đã spread `b.cfg`; khi tải, `addBody(cfg)` chạy lại, nên bọc `addBody` để áp lại phần hiển thị.
- N-body (js/13): `stepPhysics → integrateNBody`. Verlet bước thích ứng theo lũy thừa 2, làm mềm Plummer `SOFT2`, trần `MAX_SUBSTEPS`; quá tải thì chạy chậm lại (`nb.achieved < 1`) thay vì mất chính xác. Vệ tinh có `parentBody` đi "trên ray" (`_rails`), không tham gia N-body. Bảng sai số năng lượng |ΔE/E| nằm ở panel trái; có công tắc Euler cũ để so sánh. Sau mỗi bước, `stepPhysics` ĐẶT LẠI scale của mesh hành tinh, nên hiệu ứng scale riêng (như độ dẹt của module 28) phải áp SAU `stepPhysics` (bọc nó).
- Roche (js/08): `rocheKm`, `rocheUnits`, `isTidalPrimary`, tiêu chí Hills (Roche nằm trong chân trời ⇒ nuốt nguyên khối, không xé). Mảnh vỡ thủy triều là hạt rơi theo hấp dẫn thật (`updateDebris`), khối lượng cộng dần vào vật chủ; mảnh hết hạn vẫn cộng khối lượng (bảo toàn). Không còn lực hút giả hay vùng bắt cố định.
- Mảnh vỡ/hiệu ứng dùng 1 draw call (`Points`, js/03 + js/08), không tạo mesh mỗi mảnh. Bầu trời nướng 1 lần vào cube map. Độ phân giải tự hạ/nâng theo FPS (`adaptQuality`, js/14).
- Shader hố đen: `uSteps` thích ứng theo chất lượng; Kerr khóa tối thiểu 200 bước. Cảnh báo `f_background ... uninitialized` trong console là vô hại (hàm `background()` trong shader), có thể dọn sau.
- Ghi chú vật lý của từng công thức nằm ngay trong comment đầu module. Đọc comment đó trước khi sửa công thức.

## 3. Chạy và kiểm tra
- `node tests/verify.js` : bóng đen Kerr (sai số cạnh <3% so giải tích), Roche, và công thức xưởng hành tinh. Phải in `ĐẠT` cho cả ba khối (Kerr/Roche, xưởng, HZ + va chạm góc).
- `python3 tests/browser-planetlab.py` : mở trang bằng Chromium (playwright, swiftshader), tạo/sửa/lưu/tải/xóa hành tinh tự tạo, in JSON kết quả, `ERRORS []` là sạch. Cần `THREE_ROOT=/đường/dẫn/node_modules/three/` nếu khác mặc định.
- `bash tests/run-all.sh` chạy tất cả. Test mới v19: `tests/browser-full.py` (mọi cảnh + shader + va chạm xiên + kéo thả + điện ảnh), `tests/browser-undo.py` (hoàn tác, tự lưu, phím tắt, trợ năng), `tests/verify-nbody-fast.js`, `tests/snapshot.py <thư_mục> <ra.json>` (vị trí vật sau 900 bước, tất định: dùng để chứng minh refactor không đổi vật lý; v19 khớp bản v18 ở 5 cảnh).
- Mỗi lệnh trong sandbox bị giới hạn ~300 s: chạy test trình duyệt từng cái một. KHÔNG dùng `cut -c` với tiếng Việt (cắt giữa ký tự).
- Test trình duyệt không đo được FPS GPU thật (render phần mềm). Mọi số liệu FPS trong sandbox chỉ có tính tương đối.
- Có thể gọi hàm trực tiếp qua `page.evaluate` (ví dụ `loadScenario('blackhole')`, `stepPhysics(1/60)`, `PLAB.add()`).

## 4. Hiện trạng module (đã xong)
- 07 / 23: tiến hóa sao, siêu tân tinh nhiều giai đoạn (sao ≥ 8 M☉), tàn dư dạng sợi.
- 12 / 24 / 25 / 26 / 27: va chạm hành tinh đá (móp, magma, phun vật chất, đĩa mảnh vỡ), góc quay điện ảnh, đá 3D instanced, vỡ mảng lớn khi Q/Q* ≥ 1.
- 13: N-body Verlet thích ứng + bảng sai số năng lượng.
- 08: Roche thật, Hills, mảnh vỡ thủy triều rơi theo hấp dẫn.
- 20: Kerr + sóng hấp dẫn. 18: dữ liệu JPL, tỉ lệ thật/dễ nhìn. 19: đồ thị khoa học, xuất CSV. 22: cảnh Ngân Hà.
- 28 (v14, MỚI): XƯỞNG TẠO HÀNH TINH, mục 1 đã HOÀN TẤT.
  - Nút "🛠️ Xưởng tạo hành tinh" ở bảng trái. Thanh: khối lượng (0,05–50 M⊕), lõi sắt (% phần rắn), nước, khí H/He (0–20%), tự quay, độ phủ đại dương, ô "Cách sao (AU)".
  - Công thức: `planetLabPhysics` (bán kính Zeng 2016 + lớp khí Lopez & Fortney 2014, độ dẹt Radau–Darwin C=0,33, g, v thoát, giới hạn vỡ do quay) và `planetLabClimate` (nhiệt độ = 2,725 + 255·F^0,25 + nhà kính, nhà kính nền 33 K + tăng theo khí; trạng thái nước băng/lỏng/hơi/khô). Hai hàm này nằm giữa `// <physics>` và `// </physics>` để test bằng node.
  - Nhiệt độ quyết định trạng thái nước, trạng thái quyết định bề mặt (texture sinh từ seed bằng nhiễu 3D trên mặt cầu, không có đường nối). Tốc độ quay bị chặn ở 105% giới hạn vỡ. Không giữ khí quyển nếu v thoát < 5 km/s.
  - Lưu/tải qua `cfg.lab`; bề mặt sinh lại từ seed. Sửa khối lượng ở bảng thông tin giữ thành phần (bọc `updateBodyPhysicalParams`). Độ dẹt qua `body.flat`, áp sau `stepPhysics`.
  - Export `window.PLAB` (P, physics, climate, evaluate, add, apply, open, makeTexture).
  - Giới hạn đã biết: công thức bán kính chỉ kiểm chứng 0,5–10 M⊕ (ngoài đó panel cảnh báo vàng); nhà kính là xấp xỉ, chưa theo CO2/H2O thật; chưa có mây, vành đai, mặt trăng tự tạo; tạo hành tinh mất ~0,6 s (sinh texture 1024×512 bằng CPU).

- 29 (v15): VÙNG SỐNG ĐƯỢC. `hzBounds`/`hzClassify` giữa `// <hz>` (Kopparapu 2013), nút "🌿 Vùng sống được": vành HZ + bảng so sánh hành tinh. window.HZ.
- 12/13/24 (v15): VA CHẠM CÓ GÓC: `impactGeometry`, Q*' theo α, hit-and-run (sinθ > R1/(R1+R2) và V ≥ 1,2 V_thoát), bụi đĩa có khối lượng (`dustLedger`, `processDust`, bồi tụ τ = 20 s; lưu file thì dồn ngay vào vật chủ). Va chạm đá-đá phát hiện ở 1,0×tổng bán kính hiển thị (khác: 0,85).
- v15 ĐÃ test trình duyệt ở v19 (`browser-full.py`): bảng HZ, va chạm xiên (sinθ=0,62 vào nhánh xiên, 6 mảnh vỡ, khối lượng lệch ~1e-6) chạy đúng.

- 11 (v16): kéo thả bám mặt phẳng ngang qua vật nặng nhất (`dragPoint`), giữ Shift để đổi độ cao. Đã test ở v19 (giữ y=0, Shift đổi độ cao).

- 30 (v17): HÌNH ẢNH hành tinh tự tạo: shader địa hình nổi từ `cv.dataMap` (R độ cao, G nước), miệng hố, biển phản chiếu, lớp mây thủ tục + bóng mây, tán xạ viền; hành tinh khí chỉ có dải mây. Đã chạy trong app thật ở v19: không có lỗi biên dịch shader.
- v18: hành tinh khí có bão xoáy; ô 'Vành đai' trong xưởng (`cfg.lab.rings`, bóng hai chiều); sao: hạt Worley, vết đen, rìa tối, tai lửa (`createStarFlareMaterial`, js/04+06); js/31: nhãn nhỏ, lưới/vòng mờ hơn, chế độ điện ảnh phím H (window.CLEAN). Đã test ở v19 (sửa lỗi class `cine` bị module 25 gỡ mỗi khung; nút dời khỏi bảng thông tin).

## 5. Việc tiếp theo (người dùng chọn thứ tự; hỏi nếu chưa rõ)
XONG đến v19: xưởng hành tinh, HZ, va chạm xiên, test trình duyệt cho v15–v18, hệ thống hook, N-body nhanh, hoàn tác/tự lưu/phím tắt/trợ năng.
1. Đồ thị đường cong quay Ngân Hà (có/không vật chất tối): dễ, trình diễn đẹp.
2. Dọn kỹ thuật: biên dịch shader trước (tránh giật lần đầu), hạt mảnh vỡ/shockwave dừng theo nút Dừng, cảnh báo shader `f_background`, bọc tay còn lại (`addBody`, `removeBody`, `updateBodyPhysicalParams`, `resolveImpact`) chuyển sang hook.
3. Lực O(n²) chính xác là giới hạn còn lại ở hàng trăm vật (n=400: ~2 ms/lần gọi, 16 bước con ở '1 năm/s' chỉ đạt ~22% tốc độ). Muốn nhanh hơn: tích phân bậc cao / bước riêng theo từng vật, hoặc hạ ngưỡng cây bằng SIMD/WASM.
4. Phụ thuộc CDN: chép `three.min.js` + controls vào `vendor/` để chạy offline (hiện mất mạng là trang trắng).
5. Việc lớn: hố đen quay (Kerr) tham gia N-body; sóng hấp dẫn khi hai hố đen sáp nhập; hoàn tác cho sáp nhập thiên hà/GW; test tự động cho lưu/tải sâu hơn.
6. Kéo dãn thủy triều và thời gian tích ứng suất vẫn là hiệu ứng dựng sẵn (không tính từ vật lý).
7. Thanh trên cùng giờ xuống 2 hàng ở màn 1280 px (thêm 3 nút ↶ ↷ ⌨); có thể gom bớt nút.

## 6. Khi gặp lỗi
- Trang trắng/đen: mở console, thường là `THREE is not defined` (CDN bị chặn) hoặc script sai thứ tự.
- Sửa xong mà hành tinh bị "ép" về hình cầu: hiệu ứng scale bị `stepPhysics` ghi đè (mục 2).
- Chế độ/hiệu ứng tự tắt sau 1 khung: có module khác đang `classList.toggle` cùng tên class mỗi khung (xem mục 2, bẫy class).
- Sai số năng lượng tăng vọt: có vật đẩy (`isRepulsor`) thì hệ không bảo toàn, panel hiện "n/a"; hoặc bước bị chặn bởi `MAX_SUBSTEPS` (xem `nb.achieved`).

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
- 24-impact-fx.js: bọc resolveImpact; HOOKS.step/load/vetoCollide/vetoTidal ('impact'); window.IMPACT
- 25-cinematic.js: đọc IMPACT.hits, ô chk-cine, window.CINE
- 26-rocks.js: InstancedMesh đá 3D theo IMPACT.fx (420 viên, 3 draw call), window.ROCKS. (Mục 4 phim đã xong ở js/27.)
- 27-shatter.js: khi Q/Q* >= 1, cầu vỡ 30 phiến vỏ lởm chởm, lõi nóng, khói bụi (hình ảnh), window.SHATTER. Mảng không có khối lượng, màu lấy từ màu chính chứ chưa dùng ảnh bề mặt.
- 28-planet-lab.js: planetLabPhysics (đầu file, toàn cục), planetLabClimate; bên trong IIFE: makeTexture, applyVisual, evaluate, refresh, drawPreview; bọc addBody, updateBodyPhysicalParams, removeBody; HOOKS.step('planet-lab'); window.PLAB. Chi tiết ở mục 4.
- 00-hooks.js: HOOKS (step, load, vetoCollide, vetoTidal, on, emit, remove, report)
- 13a-nbody-fast.js: nbSortX nbTimestepFast nbFindCollisionFast nbtInsert nbAccelTree (NB_FAST_MIN=64, NB_TREE_MIN=1500, NB_THETA=0.5)
- 32-undo-autosave.js: IIFE; window.UNDO (push, undo, redo, clear, size, labels), window.AUTOSAVE (write, read, clear, key)
