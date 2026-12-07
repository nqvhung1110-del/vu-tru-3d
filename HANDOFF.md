# Vũ Trụ 3D Sandbox — HANDOFF (bản v24)
Dành cho AI tiếp quản. Đọc hết file này (~3 phút) rồi mới làm. Đừng mở lại cả codebase.

## 0. Quy tắc làm việc
- Người dùng nói tiếng Việt, thân mật, thẳng. Trả lời NGẮN, tiếng Việt, bỏ vòng vo.
- Giữ kiến trúc zero-build (mở thẳng `index.html` là chạy).
- Giao file: zip `HANDOFF.md index.html css js tests` thành `universe-vNN-ban-giao.zip`. Tăng số v mỗi lần giao.

## 1. Dự án là gì
Sandbox vũ trụ 3D chạy thuần trình duyệt (three.js r128, không build, không server).
Vật lý: N-body (Velocity Verlet thích ứng + Barnes–Hut khi n≥1500), Roche thật + tiêu chí Hills, hố đen quay Kerr (dò tia GPU), sóng hấp dẫn (Peters + QNM ringdown), va chạm hành tinh đá theo năng lượng & góc (Leinhardt & Stewart), siêu tân tinh nhiều giai đoạn, sáp nhập thiên hà, Ngân Hà tỉ lệ thật (NFW), xưởng tạo hành tinh, vùng sống được Kopparapu 2013, âm thanh thủ tục Web Audio API.

## 2. Thay đổi lớn ở bản v24 (Đại Tu Đồ Họa & Hoạt Ảnh Phá Hủy + Vệ Tinh 3D)
1. **Thay đám vệ tinh ô vuông bằng Vệ Tinh 3D Mini (`js/40-living-civ.js`):**
   - Loại bỏ `PointsMaterial` không texture gây ra 42 ô vuông xanh phẳng lì quanh Trái Đất.
   - Thay bằng `InstancedMesh` 22 vệ tinh 3D mini (thân kim loại mạ vàng-bạc + 2 cánh pin mặt trời xanh đậm + điểm phản sáng tròn mượt `softStarSpriteTex`), mỗi vệ tinh tự bay trên quỹ đạo 3D nghiêng theo vận tốc góc Kepler thực và hướng mũi đúng tiếp tuyến quỹ đạo. Thêm công tắc `Vệ Tinh Văn Minh (3D)` (`#chk-civ-sats`) ở bảng trái.
2. **Đại tu hoạt cảnh va chạm & xóa hoàn toàn hiệu ứng "chấm hoa giấy + cầu dung nham nhựa" (`js/24-impact-fx.js`):**
   - Rút gọn pha lún nén giả (`PRESS: 1.1s → 0.34s`, giảm méo cao su `0.55 → 0.18`).
   - Thay 6.000 chấm tròn màu be bệt bằng 3 lớp chân thực: **tia lửa & giọt magma siêu mảnh** (`1.5–5 px`, Gaussian, phát sáng vật đen) bay theo **parabol hấp dẫn thật** (mảnh chậm uốn cong rơi ngược về bề mặt tạo màn phun *ejecta curtain* 45°), **bụi mịn nghiêng đúng mặt phẳng va chạm** (không còn phẳng ngang XZ), và **mây hơi đá silicat** rìa loang nhiễu.
   - Thay quả cầu dung nham trùm kín hành tinh bằng **miệng hố va chạm cục bộ có ánh sáng Mặt Trời ngày-đêm thật**, nổi gồ ghề vỏ bazan nguội và tia nứt kiến tạo, giữ nguyên bề mặt nguyên vẹn ở nửa bán cầu không bị đâm.
3. **Sửa lỗi texture đá trôi trên bề mặt & vật lý đạn đạo cho mảnh đá 3D (`js/26-rocks.js`):**
   - **Sửa lỗi chí mạng:** Chuyển mẫu nhiễu đá & khe dung nham từ tọa độ thế giới `vW` sang tọa độ cục bộ `vObj` để vân đá dính chặt trên từng mảnh khi lăn xoay.
   - Nâng lên 5 dáng phiến đá chẻ sắc cạnh (thay cho 3 khối cầu bóp méo lặp lại), phân bố kích thước lũy thừa và chạy theo quỹ đạo đạn đạo chịu trọng trường / elip nghiêng đúng mặt phẳng va chạm thay vì hàm phanh không khí giả `(1 - exp(-t))`.
4. **Đại tu vỡ vỏ hành tinh Voronoi (`js/27-shatter.js`):**
   - Bỏ hàm khựng giả giữa không gian, chuyển sang trôi quán tính tự nhiên cho 30 phiến vỏ kiến tạo, và thay lõi cầu cam trơn ở giữa bằng lõi magma gồ ghề biến dạng đỉnh + khói hơi đá tan mềm.

## 2.00. Thay đổi từ bản v23
1. **Bộ Đồ Chơi Phá Hủy "God-Mode" (`js/39-god-tools.js`):**
   - **🔥 Tia Laser Nhiệt & ❄️ Tia Đóng Băng (`mode-laser`):** Chùm tia plasma thể tích + điểm cháy + tia lửa bắn ra thật. Chiếu nhiệt làm tan băng, bốc hơi đại dương/khí quyển, nung chảy vỏ hành tinh (`uImpactHeat`), và khi vượt **3.200 K** kích nổ thật sự thành **30 mảnh Voronoi có texture bề mặt** (`SHATTER.explodeBody`). Chiếu vào Sao gây bất ổn định lõi → Khổng Lồ Đỏ → Siêu Tân Tinh. Tia Đóng Băng phủ băng toàn cầu (`uCryo`, `cryoCoolK`).
   - **☄️ Cọ Rải Thiên Thạch / Oanh Tạc Mục Tiêu (`mode-brush`):** Quét chuột để rải vành đai tiểu hành tinh/sao chổi vào quỹ đạo hoặc bắn loạt thiên thạch tốc độ cao (12–95 km/s) thẳng vào mục tiêu đang chọn, kèm nút **☄️ Gọi Mưa Thiên Thạch (12 viên)**.
   - **⏱️ Bullet-Time (0.06×, phím `B`):** Quay chậm mượt cả vật lý, hạt, sóng xung kích và mảnh vỡ qua `window.SIM_SLOWMO`.
   - **⏪ Tua Lại 10 Giây (Rewind):** Bộ đệm vòng 20 bản chụp (0,5s/khung) cho phép kéo thanh trượt hoặc nhảy lùi `-3s` xem lại vụ nổ từ nhiều góc camera.
   - Nâng cấp nút **💥 Nổ Vỡ Hành Tinh** trong Inspector dùng luôn `SHATTER.explodeBody` nổ thành 30 phiến vỏ có texture.
2. **Hành Tinh Sống, Văn Minh Tiến Hóa & Tuyệt Chủng Hàng Loạt (`js/40-living-civ.js`):**
   - Theo dõi 5 cấp độ (Vô sinh → Vi sinh → Sinh quyển → Công nghiệp → Văn minh không gian có vòng vệ tinh quỹ đạo), hiển thị card sinh quyển trong Inspector, tự điều chỉnh đèn thành phố ban đêm (`uCivLevel`) và phản ứng theo thảm họa thật (Laser, Đóng băng, Thiên thạch, Siêu tân tinh, Kilonova, Roche, Khí hậu).
3. **Cầm Lái Phi Thuyền 3D (`js/41-spaceship.js`, nút `🚀 Lái Tàu`):**
   - Phi thuyền 3D có lực hấp dẫn N-body thật, đường dự báo quỹ đạo 180 bước Verlet trực tiếp phía trước tàu, điều khiển `W/S/A/D/Q/E`, `Shift` đốt động cơ, `Ctrl` phanh, SAS tự động (`Prograde`, `Retrograde`, `Ngắm mục tiêu`), và **Pháo Đạn Động Năng (`F`)** bắn đạn 48 km/s phá vỡ hành tinh/tiểu hành tinh.
4. **Chế Độ Nhiệm Vụ & Thử Thách Vật Lý (`js/42-missions.js`, nút `🏆 Nhiệm vụ`):**
   - 4 màn chơi chấm điểm 1–3⭐ lưu vào `localStorage`: *Phòng Thủ Trái Đất (NASA DART)*, *Kẻ Hủy Diệt Hành Tinh (Demolition)*, *Hỗ Trợ Hấp Dẫn (Gravity Assist)*, và *Kỹ Sư Hệ Sao Đôi (Three-Body Survival)*.

## 2.0. Thay đổi từ bản v22
1. **Mảnh vỡ hành tinh lấy đúng texture bề mặt (`js/27-shatter.js`):**
   - Sao chép texture bề mặt thực (`uMap` của Trái Đất ảnh thật, Mặt Trăng, hành tinh tự tạo, ảnh người dùng dán) và ánh xạ cầu (equirectangular) lên mặt vỏ ngoài của 30 phiến Voronoi; nếu hành tinh dùng shader thủ tục Trái Đất thì tự tổng hợp lục địa/đại dương/băng cực trên vỏ mảnh, đồng thời giải phóng texture sạch khi kết thúc.
2. **Đường dự báo quỹ đạo cho cả Kéo Thả (`js/11-input-presets.js`):**
   - Hợp nhất `updateTrajectoryPreview` dùng chung cho cả **Bắn Quỹ Đạo** và **Kéo Thả** (`updateDragPrediction`), tự nhận biết đang bật "Tự vào quỹ đạo" hay thả rơi tự do để vẽ trước đường đi 180 bước Verlet kèm cảnh báo va chạm & Roche.
3. **Chế độ Xếp Hàng So Sánh Kích Thước (`js/37-size-lineup.js`, nút `📏` / phím `L`):**
   - Tạm dừng mô phỏng và xếp hàng ngang mọi thiên thể theo **Tỉ lệ THẬT 1:1 (km)** hoặc **Nén dễ nhìn**, bấm chip thiên thể để bay tới cận cảnh từng vật, thoát (`Esc`) trả nguyên trạng vị trí/vận tốc/camera 100%.
4. **Khí hậu nâng cao cho Xưởng Hành Tinh (`js/28-planet-lab.js`):**
   - Thêm thanh **Áp suất khí quyển (0–100 atm)**, vòng lặp **Phản hồi Băng–Albedo** tái hiện hiện tượng đóng băng dây chuyền **Snowball Earth**, và tùy chọn **Khóa thủy triều (Hành tinh Mắt Băng / Eyeball Planet)** vẽ đại dương hướng sao bao quanh bởi băng cầu và tự giữ mặt ấm hướng về sao mẹ.
5. **Tích phân Yoshida bậc 4 (`js/13-nbody.js`, `js/14-render-loop-ui.js`, `tests/bench-nbody.js`):**
   - Thêm bộ tích phân đối xứng bậc 4 `nbYoshida4` ($O(h^4)$) vào `#sel-integrator` với bước thích ứng lớn gấp ~2.4 lần Verlet mà sai số năng lượng thấp hơn nhiều bậc; bổ sung kiểm chứng độ chính xác trong `tests/bench-nbody.js`.
6. **Lưu / Chia sẻ Link / Hoàn tác & Tự lưu cho `merger`, `gwmerger`, `milkyway` (`js/16`, `js/17`, `js/20`, `js/22`, `js/32`, `js/34`):**
   - Lưu và khôi phục trọn vẹn tham số & mốc thời gian của cả 3 chế độ đặc biệt qua JSON, URL `#scene=...`, Undo/Redo và Autosave.
7. **Tối ưu cảm ứng & Mobile (`js/38-mobile-touch.js`, `css/style.css`) + Offline `vendor/` (`index-offline.html`, `scripts/download-vendor.sh`, `scripts/download-vendor.ps1`):**
   - Ngăn kéo trượt 2 bên cho màn hình `<= 900px`, nút cảm ứng `↕ Độ cao` thay phím `Shift` khi kéo thả, vùng chạm lớn hơn trên thiết bị cảm ứng (`pointer: coarse`), và bộ script tải sẵn 8 file Three.js r128 để mở `index-offline.html` chạy 100% không cần mạng.

## 2a. Thay đổi từ bản v21
1. **Đầy đủ Quy Luật Vật Lý Thiên Văn Cực Đoan (`js/35-astrophysics-events.js`, `js/13-nbody.js`, `js/08-tidal-world.js`):**
   - **2 Sao Neutron / Magnetar hợp nhất → KILONOVA:** Bùng nổ đám mây r-process đổi màu xanh-tím → vàng-đỏ (tổng hợp Vàng/Bạch Kim), bắn 2 tia chớp Gamma ngắn (**sGRB**), sóng hấp dẫn, và sụp đổ thành **Hố Đen Kerr** ($a^* pprox 0.78$) nếu $M_f > 2.5\,M_\odot$ (TOV) hoặc Siêu Magnetar nếu thấp hơn.
   - **Hố Đen hút Ngôi Sao tạo Đĩa Bồi Tụ (Tidal Disruption Event - TDE):** Hố đen ngủ yên (`noDisk: true`) khi xé sao sẽ tự hình thành Đĩa Bồi Tụ rực sáng mới (`accretionFuel`), phóng 2 **Tia Phản Lực Tương Đối Tính** tạm thời dọc trục quay đĩa.
   - **2 Hố Đen hợp nhất trong N-body thật:** Công thức tương đối số Barausse–Rezzolla / BKL tính khối lượng bức xạ sóng hấp dẫn $\Delta M_{GW} c^2$, spin Kerr cuối cùng $a^*_f$, giật lùi sóng hấp dẫn (GW recoil kick).
   - **2 Sao Lùn Trắng hợp nhất → Siêu Tân Tinh Loại Ia** (vượt 1.44 M☉ nổ tan hoàn toàn không lõi) & **Roche-lobe Accretion** (sao lùn trắng / sao neutron hút dần vỏ sao lân cận cho đến khi chạm Chandrasekhar / TOV).
   - **2 Ngôi Sao thường hợp nhất → Sao Xanh Lạc Loài (Blue Straggler) + Tân Tinh Đỏ Sáng (Luminous Red Nova)** thay vì chết ngay như bản cũ (chỉ kích hoạt Pair-Instability nếu $M \ge 120\,M_\odot$).
   - Thêm 2 kịch bản demo trực tiếp: `kilonova` và `tde`.
2. **Hiệu Chỉnh Tương Đối Rộng 1PN & 2.5PN (`js/13-nbody.js`, `#chk-gr1pn`):**
   - Bổ sung số hạng hậu Newton 1PN (tái hiện tiến động cận điểm Sao Thủy & sao quanh hố đen) và mất năng lượng bức xạ sóng hấp dẫn 2.5PN cho cặp thiên thể đặc (BH/NS) ở gần nhau để tự xoáy vào nhau và hợp nhất.
3. **Đổ Bóng Nhật Thực & Nguyệt Thực Thời Gian Thực (`js/02`, `js/04`, `js/06`, `js/14`, `js/17`, `js/30`):**
   - `findOccluders` tìm 2 thiên thể che sáng gần nhất mỗi khung (zero-GC), `eclipseShadowGLSL` tính bóng tối toàn phần (umbra), nửa tối (penumbra) và sắc đỏ đồng Trăng Máu cho mọi shader hành tinh/mặt trăng.
4. **Đường Dự Báo Quỹ Đạo Khi Bắn (`js/11-input-presets.js`):**
   - Chạy nháp 180 bước Verlet ngay khi kéo chuột chế độ Bắn Quỹ Đạo, vẽ quỹ đạo đứt nét đổi màu theo trạng thái (Elip xanh ngọc / Hyperbol tím / Va chạm cam + vòng đánh dấu / Vùng Roche vàng) kèm HUD tốc độ km/s.
5. **Góc Nhìn Đứng Trên Bề Mặt (`js/36-surface-view.js`):**
   - Nút `🔭 Đứng Trên Bề Mặt` trong Inspector: đặt camera sát mặt đất xoay theo hành tinh/mặt trăng để ngắm bầu trời 360°, nhật thực, vành đai Sao Thổ hay đĩa hố đen; kéo chuột quay đầu, cuộn đổi FOV, `Esc` để rời.

## 2b. Thay đổi nền tảng từ bản v20
1. **Dọn sạch kiến trúc Hook (`js/00-hooks.js`):**
   - Toàn bộ bọc hàm thủ công ở `addBody`, `removeBody`, `updateBodyPhysicalParams`, `resolveImpact`, `endStarLifecycle`, `syncInspectorInputs` đã chuyển sang `HOOKS.bodyAdd`, `HOOKS.bodyRemove`, `HOOKS.bodyUpdate`, `HOOKS.impact`, `HOOKS.starEnd`, `HOOKS.inspectorSync` (tại các module 07, 08, 10, 12, 20, 23, 24, 27, 28).
   - `resolveImpact` trong `js/12-impact-physics.js` có guard `typeof HOOKS !== 'undefined'` để `tests/verify.js` chạy độc lập không lỗi.
   - Dọn cảnh báo biên dịch shader hố đen `f_background ... uninitialized` (`vec3 res = vec3(0.0);` trong `js/01-core-render.js`).
2. **Độ nét, Pipeline màu & Đồ họa chân thực:**
   - Gỡ Double Tone Mapping (`renderer.toneMapping = THREE.NoToneMapping` khi `composer` bật, chỉ chạy 1 lần ACES trong `GradeShader`).
   - Dọn `GradeShader`: mặc định sắc nét (`uChroma=0.0008`, `uGrain=0.003`, `uVignette=0.16`, `uSharp=0.18`), có công tắc "Hậu kỳ Quang Sai & Nhiễu Phim" ở bảng trái.
   - Bỏ `scene.fog`, nâng `BASE_PR` lên 2.0, MSAA lên 4x, hạ ngưỡng/cường độ Bloom (`threshold=0.95`, `strength=0.52`) để mây/vành đai không bị nhòe.
   - Skydome CubeMap nâng `1024 → 2048` + mipmaps (`LinearMipmapLinearFilter`).
   - Sửa lỗi Vết Đỏ Lớn mọc trên mọi hành tinh khí (`js/06-mesh-builders.js`): phân biệt rõ `planetType` (Sao Mộc, Sao Thổ có bóng vành đai 2 chiều, Băng khổng lồ Thiên/Hải Vương, Sao Kim mây chữ Y, Sao Hỏa chỏm băng cực).
   - Sửa lỗi điểm đen ở cực hành tinh (`abs(P.y) < 0.99`), sửa pháp tuyến khi hành tinh dẹt/kéo dãn, truyền màu ánh sáng sao thật (`uSunColor`) và độ nghiêng trục quay thật (`axialTiltDeg`).
   - Sửa lỗi `wrapS` mây Trái Đất và nâng cấp `createPhotoMaterial` (`js/17-textures-save.js`) với micro-bump, bóng mây, tán xạ Rayleigh và đèn thành phố ban đêm.
   - Dynamic `camera.near` theo khoảng cách mục tiêu để khử Z-fighting ở Tỉ Lệ Thật mà vẫn tương thích 100% các `ShaderMaterial` custom.
3. **Chính xác vật lý & Liên kết chéo (Emergent Simulation):**
   - Sửa 3 lỗi `return;` sớm thành `continue;` trong `stepPhysicsCore` (`js/13-nbody.js`).
   - Sửa `computeBodyTemperatureK` (`js/10-inspector.js`) & `planetLabClimate` (`js/28-planet-lab.js`): dùng Bond Albedo theo từng hành tinh, hiệu ứng nhà kính tỷ lệ theo bức xạ (không tự nóng ở không gian sâu `flux=0`), thêm nhiệt nội sinh & nhiệt va chạm (`impactHeatK`).
   - Sửa vận tốc tự quay (`js/14`): bỏ sàn giả `0.35 rad/s` để tốc độ `1x Thực` quay đúng 24 giờ/vòng.
   - Bù động lượng cho Mặt Trời tự do khi đổi lịch JPL (`js/18-realism.js`); thêm khối lượng rút gọn + độ nghiêng quỹ đạo cho vệ tinh (`updateRails`, `js/13`).
   - Liên kết chéo: va chạm mạnh nung nóng bề mặt (`impactHeatK` + hiệu ứng dung nham nguội dần trong shader `uImpactHeat`), làm hao hụt khí quyển/nước, đánh dấu `🔥 Nung nóng (va chạm)` trong bảng Vùng sống được (`js/29`); siêu tân tinh (`js/23`) nung nóng và thổi giảm khí quyển hành tinh lân cận.
4. **Tối ưu hiệu năng & Dọn rò rỉ GPU:**
   - Sửa rò rỉ GPU memory ở `setSurface()` (`js/17`), `applyJplEpoch()` (`js/18`), và `shockwaves` (`js/14`).
   - Đồng bộ `starUniforms.uPR` trong `applyQuality()`; khử cấp phát vector mỗi khung hình trong `animate()`; dừng `updateFX`, `shockwaves`, `pulsarRotor`, `spiralPoints`, `throatRing`, `accretionStream` đúng theo nút Dừng (`isPaused`).
   - Pre-compile shader sau khi nạp trang (`precompileScene`).
   - Xưởng hành tinh (`js/28`): tạo texture nhanh `256×128` đồng bộ (<10 ms) rồi tự nâng cấp `1024×512` trên Web Worker nền.
   - Thêm `tests/bench-nbody.js` đo hiệu năng N-body 100–2000 vật thể.
5. **UX/UI, Âm thanh, Chia sẻ & Đồ thị mới:**
   - Gọn `#top-hud` cho màn hình 1280px, thêm thanh **4 Workspace** (`Sandbox`, `Planet Lab`, `Relativity`, `Cinema`) qua `js/34-workspace-share.js` (dùng class `body.ws-*` riêng biệt).
   - Chia sẻ hệ vũ trụ qua URL `#scene=...` (nén `deflate-raw` + base64url, nút 🔗).
   - Chú thích vật lý tự động (`#cine-caption`) khi góc quay điện ảnh chạy (`js/25-cinematic.js`).
   - Âm thanh thủ tục Web Audio API (`js/33-audio.js`, mặc định tắt, nút 🔇/🔊 hoặc phím `M`): nền không gian, tiếng va chạm theo $Q/Q^*$, siêu tân tinh, và tiếng **chirp sóng hấp dẫn LIGO** đồng bộ `GWSIM.liveSignal()`.
   - Thêm tab **🌀 Đường cong quay Ngân Hà** (có vs không có Vật Chất Tối NFW) trong `js/19-science-charts.js`.

## 3. Chạy và kiểm tra
- `for f in js/*.js; do node --check "$f" || exit 1; done`
- `node tests/verify.js`
- `node tests/verify-nbody-fast.js`
- `node tests/bench-nbody.js`
- `python3 tests/browser-full.py`
- `python3 tests/browser-planetlab.py`
- `python3 tests/browser-undo.py`
- `bash tests/run-all.sh`

## 4. Danh sách module (thứ tự nạp trong `index.html`)
- `00-hooks.js`: sổ đăng ký hook toàn cục (`HOOKS`)
- `01-core-render.js`: renderer, composer, Kerr/Schwarzschild `LensShader`, Bloom, `GradeShader`, starfield
- `02-spacetime-sky.js`: lưới không-thời gian, skydome 2048 mipmapped, `nearestLightInfo`, khí quyển
- `03-fx-debris.js`: hạt va chạm & mảnh vỡ thủy triều (1 draw call)
- `04-materials.js`: shader Trái Đất thủ tục, sao Worley + tai lửa, đĩa bồi tụ, jet
- `05-constants-state.js`: hằng số vật lý, đơn vị cảnh, trạng thái toàn cục
- `06-mesh-builders.js`: shader hành tinh phân kiểu, vành đai 2 chiều, thiên hà, dựng mesh & độ nghiêng trục
- `07-bodies-lifecycle.js`: `addBody`, `updateBodyPhysicalParams`, tiến hóa sao & `endStarLifecycle`
- `08-tidal-world.js`: Roche thật, Hills, mảnh vỡ hấp dẫn, `removeBody`, `clearUniverse`
- `09-scenarios.js`: 9 kịch bản vũ trụ + thông số albedo/tilt/nhiệt nội sinh
- `10-inspector.js`: nhiệt độ vật lý & bảng thông tin bên phải
- `11-input-presets.js`: kéo thả, đặt/bắn thiên thể, preset
- `12-impact-physics.js`: va chạm đá có góc Leinhardt & Stewart, bụi đĩa, nhiệt va chạm
- `13-nbody.js` & `13a-nbody-fast.js`: Verlet thích ứng, x-sweep nhanh, Barnes–Hut
- `14-render-loop-ui.js`: vòng lặp render tối ưu, thích ứng chất lượng, dynamic near, precompile
- `15-config-panel.js`: hộp cấu hình thiên thể trước khi đặt
- `16-merger.js`: sáp nhập thiên hà N-body
- `17-textures-save.js`: shader ảnh bề mặt thật nâng cao, lưu/tải JSON
- `18-realism.js`: lịch JPL 1800–2050 (bù động lượng MT), Tỉ lệ thật
- `19-science-charts.js`: đồ thị H–R, khoảng cách, vận tốc, đường cong quay Ngân Hà, xuất CSV
- `20-kerr-gw.js`: hố đen Kerr & sáp nhập sóng hấp dẫn (`GWSIM.liveSignal`)
- `21-infall-galaxy.js`: kéo dãn hố đen, thiên hà hút sao, Mặt Trời tự do, khởi chạy `animate()`
- `22-milkyway.js`: cảnh Ngân Hà tỉ lệ thật (Hernquist + Miyamoto–Nagai + NFW)
- `23-supernova.js`: siêu tân tinh nhiều giai đoạn + thổi bay khí quyển hành tinh gần
- `24-impact-fx.js`: hoạt cảnh va chạm & đùn vật chất
- `25-cinematic.js`: góc quay điện ảnh + thẻ chú thích vật lý tự động
- `26-rocks.js`: đá 3D instanced
- `27-shatter.js`: vỡ vỏ hành tinh kiểu Voronoi
- `28-planet-lab.js`: xưởng tạo hành tinh + sinh texture nền bằng Web Worker
- `29-habitable-zone.js`: vùng sống được Kopparapu 2013 + trạng thái nung nóng va chạm
- `30-planet-visual.js`: shader hành tinh tự tạo (địa hình, biển, mây, vành đai, dung nham va chạm)
- `31-clean-view.js`: khung nhìn gọn & chế độ điện ảnh phím H
- `32-undo-autosave.js`: hoàn tác/làm lại, tự lưu, ẩn tab, phím tắt, trợ năng
- `33-audio.js`: tổng hợp âm thanh Web Audio API (nền, va chạm, siêu tân tinh, chirp LIGO)
- `34-workspace-share.js`: 4 không gian làm việc, chia sẻ URL `#scene=...`, tùy chọn hậu kỳ
- `35-astrophysics-events.js`: Kilonova, TDE (đĩa bồi tụ + tia phản lực), sáp nhập Hố đen Kerr N-body, Type Ia, Blue Straggler
- `36-surface-view.js`: góc nhìn đứng trên bề mặt hành tinh/mặt trăng (Surface / Sky View)
- `37-size-lineup.js`: chế độ xếp hàng so sánh kích thước 1:1 / nén gọn (phím `L`)
- `38-mobile-touch.js`: ngăn kéo responsive cho Mobile/Tablet & nút kéo độ cao cảm ứng
- `39-god-tools.js`: Tia Laser Nhiệt / Đóng Băng, Cọ Rải Thiên Thạch & Mưa Oanh Tạc, Bullet-Time (B), Tua lại 10s
- `40-living-civ.js`: Sinh quyển, Văn minh tiến hóa, vệ tinh quỹ đạo, đèn thành phố động & Tuyệt chủng hàng loạt
- `41-spaceship.js`: Cầm lái Phi Thuyền 3D (KSP-lite), SAS, dự báo quỹ đạo & Pháo đạn động năng (F)
- `42-missions.js`: 4 Nhiệm vụ & Thử thách vật lý chấm điểm 1–3⭐
