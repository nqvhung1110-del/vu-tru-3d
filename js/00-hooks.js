// ==================== SỔ ĐĂNG KÝ HOOK (v20: quản lý toàn bộ vòng đời & sự kiện) ====================
// Module đăng ký có tên + độ ưu tiên (thường dùng số thứ tự module), HOOKS.report() in thứ tự thật.
//   HOOKS.step(tên, fn(dt), prio)                      chạy SAU mỗi bước mô phỏng (prio nhỏ -> lớn)
//   HOOKS.load(tên, { before(name), after(name) }, p)  kiểu củ hành: before lớn->nhỏ, after nhỏ->lớn
//   HOOKS.bodyAdd(tên, { before(cfg), after(b,cfg) }, p)
//   HOOKS.bodyRemove(tên, { before(b), after(b) }, p)
//   HOOKS.bodyUpdate(tên, fn(b,m,r,auto,next), p)      middleware (prio nhỏ bọc ngoài -> gọi next)
//   HOOKS.impact(tên, fn(big,small,next), p)           middleware cho resolveImpact
//   HOOKS.starEnd(tên, fn(star,next), p)               middleware cho endStarLifecycle
//   HOOKS.inspectorSync(tên, fn(body), p)              chạy sau syncInspectorInputs
//   HOOKS.vetoCollide(tên, fn(a,b))                    trả true = hai vật KHÔNG va chạm
//   HOOKS.vetoTidal(tên, fn(vật,chủ))                  trả true = không bị thủy triều xé
//   HOOKS.on/emit(event, a, b)                         sự kiện ('before-change', 'impact-done', 'supernova-boom', ...)
const HOOKS = (function () {
  const L = {
    step: [], load: [], collide: [], tidal: [],
    bodyAdd: [], bodyRemove: [], bodyUpdate: [], impact: [], starEnd: [], inspectorSync: []
  };
  const warned = new Set(), ev = {};
  function put(kind, name, fn, prio) {
    const a = L[kind], i = a.findIndex(h => h.name === name), h = { name, fn, prio: prio === undefined ? 50 : prio };
    if (i >= 0) a.splice(i, 1);
    a.push(h); a.sort((x, y) => x.prio - y.prio);
    return h;
  }
  function safe(h, args) {
    try { return h.fn.apply(null, args); }
    catch (e) { if (!warned.has(h.name)) { warned.add(h.name); console.error('[HOOKS] "' + h.name + '" lỗi:', e); } }
  }
  function runChain(list, args, core) {
    let idx = list.length - 1;
    function next() {
      const a = arguments.length ? Array.from(arguments) : args;
      if (idx < 0) return core.apply(null, a);
      const h = list[idx--];
      try { return h.fn.apply(null, a.concat([next])); }
      catch (e) {
        if (!warned.has(h.name)) { warned.add(h.name); console.error('[HOOKS] "' + h.name + '" lỗi:', e); }
        return next.apply(null, a);
      }
    }
    return next.apply(null, args);
  }
  const api = {
    step(name, fn, prio) { put('step', name, fn, prio); },
    load(name, o, prio) { put('load', name, o, prio); },
    bodyAdd(name, o, prio) { put('bodyAdd', name, o, prio); },
    bodyRemove(name, o, prio) { put('bodyRemove', name, o, prio); },
    bodyUpdate(name, fn, prio) { put('bodyUpdate', name, fn, prio); },
    impact(name, fn, prio) { put('impact', name, fn, prio); },
    starEnd(name, fn, prio) { put('starEnd', name, fn, prio); },
    inspectorSync(name, fn, prio) { put('inspectorSync', name, fn, prio); },
    vetoCollide(name, fn) { put('collide', name, fn, 50); },
    vetoTidal(name, fn) { put('tidal', name, fn, 50); },
    on(event, fn) { (ev[event] || (ev[event] = [])).push(fn); },
    emit(event, a, b) {
      const A = ev[event]; if (!A) return;
      for (let i = 0; i < A.length; i++) {
        try { A[i](a, b); }
        catch (e) { if (!warned.has(event)) { warned.add(event); console.error('[HOOKS] sự kiện "' + event + '" lỗi:', e); } }
      }
    },
    remove(name) { for (const k in L) { const i = L[k].findIndex(h => h.name === name); if (i >= 0) L[k].splice(i, 1); } },
    runStep(dt, core) { core(dt); for (const h of L.step) safe(h, [dt]); },
    runLoad(name, core) {
      const a = L.load;
      for (let i = a.length - 1; i >= 0; i--) if (a[i].fn.before) safe({ name: a[i].name + '.before', fn: a[i].fn.before }, [name]);
      core(name);
      for (let i = 0; i < a.length; i++) if (a[i].fn.after) safe({ name: a[i].name + '.after', fn: a[i].fn.after }, [name]);
    },
    runBodyAdd(cfg, core) {
      const a = L.bodyAdd;
      for (let i = a.length - 1; i >= 0; i--) if (a[i].fn.before) safe({ name: a[i].name + '.before', fn: a[i].fn.before }, [cfg]);
      const b = core(cfg);
      for (let i = 0; i < a.length; i++) if (a[i].fn.after) safe({ name: a[i].name + '.after', fn: a[i].fn.after }, [b, cfg]);
      return b;
    },
    runBodyRemove(body, core) {
      const a = L.bodyRemove;
      for (let i = a.length - 1; i >= 0; i--) if (a[i].fn.before) safe({ name: a[i].name + '.before', fn: a[i].fn.before }, [body]);
      core(body);
      for (let i = 0; i < a.length; i++) if (a[i].fn.after) safe({ name: a[i].name + '.after', fn: a[i].fn.after }, [body]);
    },
    runBodyUpdate(body, m, customR, auto, core) { return runChain(L.bodyUpdate, [body, m, customR, auto], core); },
    runImpact(big, small, core) { return runChain(L.impact, [big, small], core); },
    runStarEnd(star, core) { return runChain(L.starEnd, [star], core); },
    runInspectorSync(body) { for (const h of L.inspectorSync) safe(h, [body]); },
    // đường nóng O(n²): không cấp phát, không try/catch
    collideBlocked(a, b) { const A = L.collide; for (let i = 0; i < A.length; i++) if (A[i].fn(a, b)) return true; return false; },
    tidalBlocked(v, p) { const A = L.tidal; for (let i = 0; i < A.length; i++) if (A[i].fn(v, p)) return true; return false; },
    report() {
      const out = {};
      for (const k in L) out[k] = L[k].map(h => (k === 'collide' || k === 'tidal') ? h.name : (h.prio + ':' + h.name));
      return out;
    }
  };
  return api;
})();
