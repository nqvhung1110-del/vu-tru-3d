// ==================== TỐI ƯU CẢM ỨNG & GIAO DIỆN MOBILE / TABLET ====================
(function () {
  const $ = (id) => document.getElementById(id);
  const left = $('left-panel'), right = $('right-panel');

  // Nút nổi bật tắt bảng Trái / Phải trên màn hình hẹp (<= 900px) và nút nâng/hạ độ cao thay phím Shift khi kéo thả
  const dock = document.createElement('div');
  dock.id = 'mobile-dock';
  dock.innerHTML = `
    <button class="btn" id="mob-left" aria-label="Mở bảng điều khiển">☰ Công cụ</button>
    <button class="btn" id="mob-elev" style="display:none" aria-label="Chuyển kéo độ cao trục Y">↕ Độ cao: Tắt</button>
    <button class="btn" id="mob-right" aria-label="Mở thông tin thiên thể">ℹ️ Thông tin</button>
  `;
  document.body.appendChild(dock);

  const bLeft = $('mob-left'), bRight = $('mob-right'), bElev = $('mob-elev');
  window.MOBILE_ELEV_MODE = false;

  function isNarrow() { return window.innerWidth <= 900; }

  function closeDrawers() {
    document.body.classList.remove('mob-left-open', 'mob-right-open');
    bLeft.classList.remove('active'); bRight.classList.remove('active');
  }

  bLeft.addEventListener('click', () => {
    const on = !document.body.classList.contains('mob-left-open');
    closeDrawers();
    if (on) { document.body.classList.add('mob-left-open'); bLeft.classList.add('active'); }
  });
  bRight.addEventListener('click', () => {
    if (!selectedBody && bodies.length) selectBody(bodies[0]);
    const on = !document.body.classList.contains('mob-right-open');
    closeDrawers();
    if (on && right) { right.classList.remove('hidden'); document.body.classList.add('mob-right-open'); bRight.classList.add('active'); }
  });
  bElev.addEventListener('click', () => {
    window.MOBILE_ELEV_MODE = !window.MOBILE_ELEV_MODE;
    bElev.classList.toggle('active', window.MOBILE_ELEV_MODE);
    bElev.textContent = window.MOBILE_ELEV_MODE ? '↕ Độ cao: BẬT' : '↕ Độ cao: Tắt';
    showToast(window.MOBILE_ELEV_MODE ? '↕ Đang kéo theo độ cao (trục Y)' : '↔ Đang kéo trên mặt phẳng quỹ đạo');
  });

  // Hiện nút Đổi độ cao khi ở chế độ Kéo Thả (hữu ích cho cả tablet và người dùng chuột 1 tay)
  function syncElevBtn() {
    const show = interactionMode === 'drag';
    bElev.style.display = show ? 'inline-flex' : 'none';
    if (!show && window.MOBILE_ELEV_MODE) {
      window.MOBILE_ELEV_MODE = false;
      bElev.classList.remove('active');
      bElev.textContent = '↕ Độ cao: Tắt';
    }
  }
  ['select', 'drag', 'place', 'launch'].forEach(m => {
    const el = $('mode-' + m);
    if (el) el.addEventListener('click', () => setTimeout(syncElevBtn, 0));
  });

  // Đóng ngăn kéo khi bấm vào canvas trên màn nhỏ
  if (renderer && renderer.domElement) {
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('pointerdown', () => { if (isNarrow()) closeDrawers(); });
  }
  const btnCloseInsp = $('btn-close-insp');
  if (btnCloseInsp) btnCloseInsp.addEventListener('click', () => { if (isNarrow()) closeDrawers(); });

  // Thêm phím L vào bảng phím tắt
  const kbTbl = document.querySelector('#kb-help table');
  if (kbTbl) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><kbd>L</kbd></td><td>Xếp hàng so sánh kích thước (Size Lineup)</td>';
    kbTbl.appendChild(tr);
  }
})();
