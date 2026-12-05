// ==================== SỔ ĐĂNG KÝ HOOK (thay cho việc bọc stepPhysics/loadScenario bằng tay) ====================
// Trước đây mỗi module tự "bọc" hàm toàn cục (const _f = f; f = function(){ _f(); ... }), nên thứ tự chạy phụ thuộc thứ tự <script>
// và rất khó thấy. Giờ module đăng ký có tên + độ ưu tiên (thường dùng số thứ tự module), và HOOKS.report() in ra thứ tự thật.
//   HOOKS.step(tên, fn(dt), prio)            chạy SAU mỗi bước mô phỏng, prio nhỏ chạy trước
//   HOOKS.load(tên, { before(name), after(name) }, prio)
//        theo kiểu "củ hành": before chạy từ prio LỚN về NHỎ (lớp ngoài vào trong), after chạy từ NHỎ lên LỚN
//        (đúng như khi bọc lồng nhau, nên giữ nguyên hành vi cũ)
//   HOOKS.vetoCollide(tên, fn(a,b))          trả true = hai vật này KHÔNG va chạm
//   HOOKS.vetoTidal(tên, fn(vật,chủ))        trả true = vật này không bị thủy triều xé
// Đăng ký lại cùng tên thì thay thế (an toàn khi nạp lại). Hàm lỗi bị bắt, báo 1 lần, không làm sập vòng mô phỏng.
const HOOKS = (function () {
  const L = { step: [], load: [], collide: [], tidal: [] }, warned = new Set(), ev = {};
  function put(kind, name, fn, prio) {
    const a = L[kind], i = a.findIndex(h => h.name === name), h = { name, fn, prio: prio === undefined ? 50 : prio };
    if (i >= 0) a.splice(i, 1);
    a.push(h); a.sort((x, y) => x.prio - y.prio);          // sort ổn định: cùng prio giữ thứ tự đăng ký
    return h;
  }
  function safe(h, args) {
    try { return h.fn.apply(null, args); }
    catch (e) { if (!warned.has(h.name)) { warned.add(h.name); console.error('[HOOKS] "' + h.name + '" lỗi:', e); } }
  }
  const api = {
    step(name, fn, prio) { put('step', name, fn, prio); },
    load(name, o, prio) { put('load', name, o, prio); },
    vetoCollide(name, fn) { put('collide', name, fn, 50); },
    vetoTidal(name, fn) { put('tidal', name, fn, 50); },
    // sự kiện: HOOKS.on('before-change', fn(lý do, loại)) — phát từ các hàm lõi ngay TRƯỚC khi trạng thái thiên thể bị đổi (dùng cho Hoàn tác)
    on(event, fn) { (ev[event] || (ev[event] = [])).push(fn); },
    emit(event, a, b) { const A = ev[event]; if (!A) return; for (let i = 0; i < A.length; i++) { try { A[i](a, b); } catch (e) { if (!warned.has(event)) { warned.add(event); console.error('[HOOKS] sự kiện "' + event + '" lỗi:', e); } } } },
    remove(name) { for (const k in L) { const i = L[k].findIndex(h => h.name === name); if (i >= 0) L[k].splice(i, 1); } },
    runStep(dt, core) { core(dt); for (const h of L.step) safe(h, [dt]); },
    runLoad(name, core) {
      const a = L.load;
      for (let i = a.length - 1; i >= 0; i--) if (a[i].fn.before) safe({ name: a[i].name + '.before', fn: a[i].fn.before }, [name]);
      core(name);
      for (let i = 0; i < a.length; i++) if (a[i].fn.after) safe({ name: a[i].name + '.after', fn: a[i].fn.after }, [name]);
    },
    // đường nóng (gọi O(n²) lần mỗi khung): không cấp phát, không try/catch; vị từ phải là phép kiểm tra thuộc tính đơn giản
    collideBlocked(a, b) { const A = L.collide; for (let i = 0; i < A.length; i++) if (A[i].fn(a, b)) return true; return false; },
    tidalBlocked(v, p) { const A = L.tidal; for (let i = 0; i < A.length; i++) if (A[i].fn(v, p)) return true; return false; },
    report() { return { step: L.step.map(h => h.prio + ':' + h.name), load: L.load.map(h => h.prio + ':' + h.name), collide: L.collide.map(h => h.name), tidal: L.tidal.map(h => h.name) }; }
  };
  return api;
})();
