// ==================== HOÀN TÁC / LÀM LẠI · TỰ LƯU · TỰ DỪNG KHI RỜI TAB · TRỢ NĂNG ====================
// Hoàn tác dựa trên bản chụp (serializeUniverse(true) — không đổi mô phỏng). Các hàm lõi phát HOOKS.emit('before-change', lý do, loại):
//   'user'  chỉ tính khi đang có thao tác của người dùng (nhấp, kéo, gõ…): một thao tác = một bản chụp, chụp TRƯỚC thay đổi đầu tiên
//   'auto'  va chạm / xé / sao chết do mô phỏng tự sinh: gộp trong 2 giây (chuỗi va chạm dây chuyền hoàn tác một lần)
//   'force' luôn chụp (tải file)
// Chỉ hoàn tác TRẠNG THÁI THIÊN THỂ (vị trí, vận tốc, khối lượng, thành phần). Hiệu ứng tạm (sóng xung kích, mảnh vỡ hạt) không khôi phục.
// Không hỗ trợ chế độ sáp nhập thiên hà, sóng hấp dẫn, Ngân Hà thật (giống nút Lưu).
(function () {
  const $ = (id) => document.getElementById(id);
  const MAX = 40, MAX_BYTES = 40e6, AUTO_MS = 2000, DEDUPE_MS = 800, MAX_BODIES = 800, KEY = 'vutru.autosave.v1', SAVE_EVERY_MS = 15000, KEEP_DAYS = 30;
  let undo = [], redo = [], busy = false, userActive = false, userEv = 0, lastPushEv = -1, lastLabel = '', lastT = -1e9, lastAutoT = -1e9, changes = 0;

  const unsupported = () => !!((window.GWSIM && GWSIM.state) || (typeof merger !== 'undefined' && merger) || (window.MW && MW.state));
  const snapshot = () => JSON.stringify(serializeUniverse(true));
  const bytes = () => undo.reduce((s, e) => s + e.json.length, 0) + redo.reduce((s, e) => s + e.json.length, 0);

  // ---- đánh dấu "đang có thao tác người dùng" trong suốt lượt xử lý đồng bộ của sự kiện ----
  for (const t of ['pointerdown', 'pointerup', 'click', 'dblclick', 'change', 'input', 'keydown', 'contextmenu'])
    window.addEventListener(t, () => { userActive = true; userEv++; setTimeout(() => { userActive = false; }, 0); }, true);

  function push(label, kind) {
    if (busy || unsupported() || !bodies.length || bodies.length > MAX_BODIES) return;
    if (kind === 'user' && !userActive) return;
    const now = performance.now();
    if (kind === 'auto') { if (now - lastAutoT < AUTO_MS) return; lastAutoT = now; }
    else {
      if (kind === 'user' && userEv === lastPushEv) return;                    // cùng một thao tác: chỉ chụp lần đầu
      if (label === lastLabel && now - lastT < DEDUPE_MS) return;              // kéo thanh trượt liên tục: gộp
    }
    undo.push({ label, json: snapshot(), t: Date.now() });
    while (undo.length > MAX || (undo.length > 1 && bytes() > MAX_BYTES)) undo.shift();
    redo.length = 0; lastPushEv = userEv; lastLabel = label; lastT = now; changes++;
    refreshUI();
  }
  HOOKS.on('before-change', push);
  HOOKS.load('undo', { before() { push('đổi cảnh', 'user'); } }, 100);          // prio lớn nhất => before chạy đầu tiên, trước mọi lần dọn cảnh

  function restore(json) { busy = true; try { restoreUniverse(JSON.parse(json)); } finally { busy = false; } }
  function doUndo() {
    if (unsupported()) { showToast('Chế độ này chưa hỗ trợ hoàn tác'); return; }
    const e = undo.pop(); if (!e) { showToast('Không còn gì để hoàn tác'); return; }
    redo.push({ label: e.label, json: snapshot(), t: Date.now() });
    restore(e.json); changes++; refreshUI(); showToast('↶ Đã hoàn tác: ' + e.label);
  }
  function doRedo() {
    if (unsupported()) return;
    const e = redo.pop(); if (!e) { showToast('Không còn gì để làm lại'); return; }
    undo.push({ label: e.label, json: snapshot(), t: Date.now() });
    restore(e.json); changes++; refreshUI(); showToast('↷ Đã làm lại: ' + e.label);
  }

  // ---- giao diện ----
  const css = document.createElement('style');
  css.textContent = `#btn-undo:disabled,#btn-redo:disabled{opacity:.35;cursor:default}
    #as-banner{position:fixed;left:50%;transform:translateX(-50%);top:var(--hud-offset,90px);z-index:70;display:none;gap:8px;align-items:center;flex-wrap:wrap;max-width:min(560px,94vw);padding:8px 12px;border-radius:12px;background:rgba(8,13,26,.97);border:1px solid #38bdf8;color:#e2e8f0;font-size:12.5px}
    #as-banner.show{display:flex} #as-banner .btn{padding:3px 10px}
    #kb-help{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;background:rgba(2,6,15,.6)}
    #kb-help.show{display:flex} #kb-help .box{background:#0b1220;border:1px solid #334155;border-radius:14px;padding:16px 20px;color:#cbd5e1;font-size:13px;max-width:min(420px,92vw)}
    #kb-help h3{margin:0 0 8px;color:#7dd3fc;font-size:14px} #kb-help td{padding:3px 10px 3px 0} #kb-help kbd{background:#1e293b;border:1px solid #475569;border-radius:5px;padding:1px 6px;font-size:12px}`;
  document.head.appendChild(css);
  const anchor = $('btn-reset'), mk = (id, txt, label) => { const b = document.createElement('button'); b.className = 'btn'; b.id = id; b.textContent = txt; b.setAttribute('aria-label', label); return b; };
  const bU = mk('btn-undo', '↶', 'Hoàn tác'), bR = mk('btn-redo', '↷', 'Làm lại'), bH = mk('btn-help', '⌨', 'Phím tắt');
  anchor.insertAdjacentElement('afterend', bH); anchor.insertAdjacentElement('afterend', bR); anchor.insertAdjacentElement('afterend', bU);
  bU.addEventListener('click', doUndo); bR.addEventListener('click', doRedo);
  function refreshUI() {
    bU.disabled = !undo.length; bR.disabled = !redo.length;
    bU.title = undo.length ? 'Hoàn tác: ' + undo[undo.length - 1].label + ' (Ctrl+Z)' : 'Hoàn tác (Ctrl+Z) — chưa có gì';
    bR.title = redo.length ? 'Làm lại: ' + redo[redo.length - 1].label + ' (Ctrl+Shift+Z)' : 'Làm lại (Ctrl+Shift+Z) — chưa có gì';
  }
  refreshUI();

  // ---- bảng phím tắt ----
  const help = document.createElement('div'); help.id = 'kb-help'; help.setAttribute('role', 'dialog'); help.setAttribute('aria-modal', 'true'); help.setAttribute('aria-label', 'Phím tắt');
  help.innerHTML = `<div class="box"><h3>⌨ Phím tắt</h3><table>
    <tr><td><kbd>Space</kbd></td><td>Dừng / tiếp tục mô phỏng</td></tr>
    <tr><td><kbd>Ctrl</kbd>+<kbd>Z</kbd></td><td>Hoàn tác</td></tr>
    <tr><td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></td><td>Làm lại</td></tr>
    <tr><td><kbd>H</kbd></td><td>Chế độ điện ảnh (ẩn giao diện)</td></tr>
    <tr><td><kbd>Esc</kbd></td><td>Thoát điện ảnh / đóng hộp thoại</td></tr>
    <tr><td><kbd>Enter</kbd></td><td>Xác nhận hộp cấu hình thiên thể</td></tr>
    <tr><td><kbd>Shift</kbd> (khi kéo)</td><td>Nâng / hạ độ cao vật đang kéo</td></tr>
    <tr><td><kbd>?</kbd></td><td>Mở / đóng bảng này</td></tr></table>
    <div style="margin-top:8px;font-size:11.5px;color:#94a3b8">Hoàn tác chỉ khôi phục trạng thái thiên thể, không khôi phục hiệu ứng tạm. Bản tự lưu nằm trong trình duyệt này.</div></div>`;
  document.body.appendChild(help);
  const toggleHelp = (on) => help.classList.toggle('show', on === undefined ? !help.classList.contains('show') : on);
  bH.addEventListener('click', () => toggleHelp()); help.addEventListener('pointerdown', (e) => { if (e.target === help) toggleHelp(false); });

  const typing = (e) => { const t = e.target; return t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|number|date|search|email|url|password)$/.test(t.type || 'text')) || t.isContentEditable); };
  window.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key;
    if (mod && !e.altKey && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
    else if (mod && !e.altKey && (k === 'y' || k === 'Y')) { e.preventDefault(); doRedo(); }
    else if (!mod && !e.altKey && k === '?') { toggleHelp(); }
    else if (k === 'Escape' && help.classList.contains('show')) toggleHelp(false);
    else if (!mod && !e.altKey && k === ' ' && (e.target === document.body || (e.target && e.target.tagName === 'CANVAS'))) { e.preventDefault(); $('btn-pause').click(); }
  });

  // ---- tự lưu ----
  let savedElapsed = -1, savedChanges = -1, saveBroken = false;
  function writeAutosave() {
    if (saveBroken || unsupported() || !bodies.length || !changes) return false;            // chưa đụng gì thì không ghi đè bản cũ
    if (elapsedSimSeconds === savedElapsed && changes === savedChanges) return false;
    try {
      const s = JSON.stringify({ v: 1, t: Date.now(), n: bodies.length, data: serializeUniverse(true) });
      if (s.length > 4e6) { saveBroken = true; return false; }
      localStorage.setItem(KEY, s); savedElapsed = elapsedSimSeconds; savedChanges = changes; return true;
    } catch (e) { saveBroken = true; return false; }
  }
  function readAutosave() {
    try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.v === 1 && o.data && Date.now() - o.t < KEEP_DAYS * 864e5) return o; } catch (e) { }
    return null;
  }
  setInterval(writeAutosave, SAVE_EVERY_MS);
  window.addEventListener('pagehide', writeAutosave);

  const banner = document.createElement('div'); banner.id = 'as-banner'; banner.setAttribute('role', 'alert'); document.body.appendChild(banner);
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : m < 1440 ? Math.round(m / 60) + ' giờ trước' : Math.round(m / 1440) + ' ngày trước'; };
  const saved0 = readAutosave();
  if (saved0) {
    banner.innerHTML = `↩ Có bản tự lưu (${saved0.n} thiên thể, ${ago(saved0.t)}). <button class="btn" id="as-yes">Khôi phục</button> <button class="btn" id="as-no">Bỏ qua</button> <button class="btn" id="as-del">Xóa</button>`;
    banner.classList.add('show');
    $('as-yes').addEventListener('click', () => { restore(JSON.stringify(saved0.data)); changes++; undo = []; redo = []; refreshUI(); banner.classList.remove('show'); showToast('↩ Đã khôi phục bản tự lưu'); });
    $('as-no').addEventListener('click', () => banner.classList.remove('show'));
    $('as-del').addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch (e) { } banner.classList.remove('show'); showToast('Đã xóa bản tự lưu'); });
  }

  // ---- tự dừng khi rời tab (trình duyệt đã ngừng vẽ ở tab ẩn; dừng hẳn để quay lại không bị cuốn đi) ----
  let pausedByHide = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { writeAutosave(); if (!isPaused) { $('btn-pause').click(); pausedByHide = true; } }
    else { if (pausedByHide && isPaused) $('btn-pause').click(); pausedByHide = false; if (typeof clock !== 'undefined') clock.getDelta(); }
  });

  // ---- trợ năng ----
  const aria = (id, o) => { const el = $(id); if (el) for (const k in o) el.setAttribute(k, o[k]); };
  aria('btn-close-insp', { 'aria-label': 'Đóng bảng thông tin' }); aria('impact-close', { 'aria-label': 'Đóng báo cáo va chạm' });
  aria('sci-close', { 'aria-label': 'Đóng đồ thị' }); aria('chip-cancel', { 'aria-label': 'Hủy đặt thiên thể' });
  aria('toast', { role: 'status', 'aria-live': 'polite' });
  aria('left-panel', { role: 'complementary', 'aria-label': 'Điều khiển' }); aria('right-panel', { role: 'complementary', 'aria-label': 'Thông tin thiên thể' });
  aria('cfg-modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Cấu hình thiên thể' }); aria('impact-report', { role: 'dialog', 'aria-label': 'Báo cáo va chạm' });
  aria('canvas-container', { role: 'img', 'aria-label': 'Mô phỏng vũ trụ 3D' });
  aria('scenario-select', { 'aria-label': 'Chọn kịch bản vũ trụ' }); aria('jpl-date', { 'aria-label': 'Ngày theo lịch JPL' }); aria('sel-integrator', { 'aria-label': 'Bộ tích phân' });
  const bp = $('btn-pause'); if (bp) { const sync = () => bp.setAttribute('aria-pressed', bp.classList.contains('active') ? 'true' : 'false'); sync(); new MutationObserver(sync).observe(bp, { attributes: true, attributeFilter: ['class'] }); }

  window.UNDO = { push, undo: doUndo, redo: doRedo, clear() { undo = []; redo = []; refreshUI(); }, get size() { return undo.length; }, get redoSize() { return redo.length; }, get labels() { return undo.map(e => e.label); } };
  window.AUTOSAVE = { write: writeAutosave, read: readAutosave, clear() { try { localStorage.removeItem(KEY); } catch (e) { } }, key: KEY, get changes() { return changes; } };
})();
