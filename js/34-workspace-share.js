// ==================== WORKSPACE (4 CHẾ ĐỘ), CHIA SẺ LINK (#scene=...) & TÙY CHỌN HẬU KỲ ====================
// Dùng class body.ws-* riêng biệt (không bao giờ đụng body.cine của js/25 hay body.clean của js/31).
(function () {
  const $ = (id) => document.getElementById(id);

  // ---------- 1. CSS bổ sung cho Workspace bar & nút Chia sẻ ----------
  const css = document.createElement('style');
  css.textContent = `
    #ws-bar{display:inline-flex;align-items:center;gap:3px;padding:2px;border-radius:9px;background:rgba(15,23,42,0.85);border:1px solid rgba(148,163,184,0.22)}
    #ws-bar .ws-btn{background:transparent;border:none;color:#94a3b8;padding:3px 7px;border-radius:6px;font-size:11px;cursor:pointer;font-weight:500;transition:all .15s}
    #ws-bar .ws-btn:hover{color:#e2e8f0;background:rgba(51,65,85,0.6)}
    #ws-bar .ws-btn.active{color:#fff;background:rgba(14,165,233,0.34);box-shadow:inset 0 0 0 1px rgba(56,189,248,0.55)}
    body.ws-planet #nb-panel, body.ws-planet #library{opacity:.72}
  `;
  document.head.appendChild(css);

  // ---------- 2. Chia sẻ vũ trụ qua URL hash (#scene=...) ----------
  function toBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64Url(str) {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function compressStr(str) {
    const raw = new TextEncoder().encode(str);
    if (typeof CompressionStream === 'function') {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter(); w.write(raw); w.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return 'z.' + toBase64Url(new Uint8Array(buf));
    }
    return 'u.' + toBase64Url(raw);
  }
  async function decompressStr(tok) {
    const mode = tok.slice(0, 2), bytes = fromBase64Url(tok.slice(2));
    if (mode === 'z.' && typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter(); w.write(bytes); w.close();
      return await new Response(ds.readable).text();
    }
    return new TextDecoder().decode(bytes);
  }
  async function shareUniverseURL() {
    try {
      const json = JSON.stringify(serializeUniverse(true));
      const enc = await compressStr(json);
      if (enc.length > 28000) { showToast('Hệ quá lớn để nén vào URL — hãy dùng nút 💾 Lưu file JSON'); return; }
      const url = location.href.split('#')[0] + '#scene=' + enc;
      try { history.replaceState(null, '', '#scene=' + enc); } catch (e) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        showToast('🔗 Đã sao chép link chia sẻ hệ vũ trụ vào clipboard!');
      } else {
        showToast('🔗 Đã tạo link chia sẻ trên thanh địa chỉ (#scene=...)');
      }
    } catch (e) { showToast('⚠ Không tạo được link chia sẻ'); }
  }
  async function tryRestoreFromHash() {
    const h = location.hash || '';
    if (!h.startsWith('#scene=')) return;
    try {
      const json = await decompressStr(h.slice(7));
      restoreUniverse(JSON.parse(json));
      showToast('🔗 Đã tải hệ vũ trụ từ link chia sẻ');
    } catch (e) { showToast('⚠ Link chia sẻ không hợp lệ hoặc bị hỏng'); }
  }

  const shareBtn = $('btn-share');
  if (shareBtn) shareBtn.addEventListener('click', shareUniverseURL);

  // ---------- 3. Chuyển Workspace (Sandbox / Planet Lab / Relativity / Cinema) ----------
  const WS_MODES = [
    { id: 'sandbox', label: '🌌 Sandbox', title: 'Chế độ tự do đầy đủ' },
    { id: 'planet', label: '🛠️ Planet Lab', title: 'Xưởng tạo hành tinh & Vùng sống được' },
    { id: 'relativity', label: '🕳️ Relativity', title: 'Hố đen Kerr, Sóng hấp dẫn & Đồ thị' },
    { id: 'cinema', label: '🎬 Cinema', title: 'Khung nhìn điện ảnh toàn màn hình' }
  ];
  let activeWs = 'sandbox';
  const wsBar = document.createElement('div'); wsBar.id = 'ws-bar'; wsBar.setAttribute('role', 'tablist'); wsBar.setAttribute('aria-label', 'Không gian làm việc');
  WS_MODES.forEach(m => {
    const b = document.createElement('button');
    b.className = 'ws-btn' + (m.id === activeWs ? ' active' : '');
    b.dataset.ws = m.id; b.textContent = m.label; b.title = m.title;
    b.addEventListener('click', () => setWorkspace(m.id));
    wsBar.appendChild(b);
  });
  const brand = document.querySelector('#top-hud .brand-title');
  if (brand) brand.insertAdjacentElement('afterend', wsBar);

  function setWorkspace(id) {
    activeWs = id;
    document.body.classList.remove('ws-sandbox', 'ws-planet', 'ws-relativity', 'ws-cinema');
    document.body.classList.add('ws-' + id);
    wsBar.querySelectorAll('.ws-btn').forEach(b => b.classList.toggle('active', b.dataset.ws === id));

    if (id === 'cinema') {
      if (window.CLEAN && !CLEAN.on) CLEAN.toggle();
      return;
    }
    if (window.CLEAN && CLEAN.on) CLEAN.toggle();
    if (id === 'planet') {
      if (window.PLAB) PLAB.open();
      if (window.HZ) HZ.open(true);
    } else if (id === 'relativity') {
      const pl = $('plab'); if (pl) pl.classList.remove('show');
      if (window.HZ) HZ.open(false);
      if (currentScenario !== 'blackhole' && currentScenario !== 'gwmerger' && currentScenario !== 'ton618') {
        $('scenario-select').value = 'gwmerger';
        loadScenario('gwmerger');
      }
      if (window.SCI) SCI.setOpen(true);
    } else {
      const pl = $('plab'); if (pl) pl.classList.remove('show');
      if (window.HZ) HZ.open(false);
    }
  }

  // ---------- 4. Tùy chọn Hậu kỳ Điện ảnh (Quang sai / Nhiễu phim) trong bảng trái ----------
  const tList = document.querySelector('#left-panel .toggle-list');
  if (tList && gradePass) {
    const lbl = document.createElement('label');
    lbl.className = 'toggle-item';
    lbl.innerHTML = '<span>Hậu kỳ Quang Sai & Nhiễu Phim</span><input type="checkbox" id="chk-filmfx">';
    tList.appendChild(lbl);
    const chk = lbl.querySelector('input');
    chk.addEventListener('change', () => {
      const on = chk.checked;
      gradePass.uniforms.uChroma.value = on ? 0.0032 : 0.0008;
      gradePass.uniforms.uGrain.value = on ? 0.015 : 0.003;
      gradePass.uniforms.uVignette.value = on ? 0.36 : 0.16;
      gradePass.uniforms.uSharp.value = on ? 0.06 : 0.18;
    });
  }

  // Cập nhật bảng phím tắt với phím M
  const kbTbl = document.querySelector('#kb-help table');
  if (kbTbl) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><kbd>M</kbd></td><td>Bật / tắt âm thanh tổng hợp</td>';
    kbTbl.appendChild(tr);
  }

  window.addEventListener('load', () => { setTimeout(tryRestoreFromHash, 150); });
  window.WORKSPACE = { set: setWorkspace, get current() { return activeWs; }, shareURL: shareUniverseURL };
})();
