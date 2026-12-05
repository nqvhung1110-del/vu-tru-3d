// ==================== KHUNG NHÌN GỌN + CHẾ ĐỘ ĐIỆN ẢNH (phím H) ====================
(function () {
  const css = document.createElement('style');
  css.textContent = `.body-label{font-size:10px;padding:1px 7px;background:rgba(6,11,24,.45);border-color:rgba(148,163,184,.18);color:#cbd5e1;backdrop-filter:none}
    .body-label.moon-label{font-size:9px;padding:0 5px;opacity:.7}
    body.clean > div:not(#canvas-container){display:none!important}
    #btn-cine{position:fixed;right:360px;bottom:14px;z-index:60;opacity:.8} body.clean #btn-cine{right:14px;opacity:.18} body.clean #btn-cine:hover{opacity:.9}`;
  document.head.appendChild(css);
  const IDS = ['chk-trails', 'chk-orbits', 'chk-spacetime'];
  let saved = null;
  const set = (id, v) => { const el = document.getElementById(id); if (el.checked !== v) { el.checked = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
  const btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'btn-cine'; btn.textContent = '🎬 Điện ảnh (H)';
  document.body.appendChild(btn);
  function toggle() {
    if (!saved) { saved = IDS.map(id => document.getElementById(id).checked); IDS.forEach(id => set(id, false)); if (window.HZ) HZ.open(false); }
    else { IDS.forEach((id, i) => set(id, saved[i])); saved = null; }
    document.body.classList.toggle('clean', !!saved); btn.textContent = saved ? '✕ Thoát (H)' : '🎬 Điện ảnh (H)';
  }
  btn.addEventListener('click', () => { btn.blur(); toggle(); });
  window.addEventListener('keydown', (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H' || (e.key === 'Escape' && saved))) toggle();
  });
  HOOKS.load('clean-view', { after() { if (saved) staticLines.forEach(l => l.visible = false); } }, 31);                              // đổi cảnh: vật mới vẫn giữ trạng thái ẩn
  window.CLEAN = { toggle, get on() { return !!saved; } };
})();
