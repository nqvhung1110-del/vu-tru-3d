# python3 tests/browser-undo.py  (THREE_ROOT=.../node_modules/three/)  — Hoàn tác/Làm lại, tự lưu, tự dừng khi ẩn tab, phím tắt, trợ năng
import asyncio, json, re, os
from playwright.async_api import async_playwright
ROOT = os.environ.get("THREE_ROOT", "/home/claude/vendor/node_modules/three/")
HERE = os.path.dirname(os.path.abspath(__file__))
async def route(r):
    u = r.request.url; m = re.search(r'three@0\.128\.0/(.*)$', u)
    if m: return await r.fulfill(path=ROOT + m.group(1), content_type="application/javascript")
    if 'three.js/r128/three.min.js' in u: return await r.fulfill(path=ROOT + "build/three.min.js", content_type="application/javascript")
    if u.startswith("file:"): return await r.continue_()
    return await r.abort()
STATE = "()=>({n:bodies.length, m:+bodies.reduce((s,b)=>s+b.solarMass,0).toPrecision(12), names:bodies.map(b=>b.name), mars:(()=>{const b=bodies.find(x=>x.name==='Sao Hỏa');return b?[b.pos.x,b.pos.y,b.pos.z,b.solarMass]:null})()})"
ok = True; log = {}
def check(name, cond, extra=None):
    global ok; log[name] = ("ĐẠT" if cond else "KHÔNG ĐẠT") + ("" if extra is None else " " + json.dumps(extra, ensure_ascii=False))
    if not cond: ok = False
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 760}); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.text[:300]) if m.type == "error" and "ERR_" not in m.text else None)
        await pg.route("**/*", route)
        url = "file://" + os.path.join(HERE, "..", "index.html")
        await pg.goto(url); await pg.wait_for_timeout(3500)
        await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(3000)
        await pg.evaluate("isPaused=true")

        # --- 0. mới mở: chưa có gì để hoàn tác, tự lưu không ghi đè
        check("mới mở: undo trống", await pg.evaluate("UNDO.size===0 && document.getElementById('btn-undo').disabled"))
        check("mới mở: tự lưu không ghi (chưa đụng gì)", await pg.evaluate("AUTOSAVE.write()===false && !localStorage.getItem(AUTOSAVE.key)"))
        s0 = await pg.evaluate(STATE)

        # --- 1. xóa bằng nút thật → hoàn tác bằng nút thật → làm lại
        await pg.evaluate("selectBody(bodies.find(x=>x.name==='Sao Hỏa'))"); await pg.wait_for_timeout(200)
        await pg.click("#btn-delete"); await pg.wait_for_timeout(300)
        s1 = await pg.evaluate(STATE)
        check("xóa Sao Hỏa", s1["n"] == s0["n"] - 1 and "Sao Hỏa" not in s1["names"], {"trước": s0["n"], "sau": s1["n"]})
        check("có đúng 1 bản chụp sau xóa", await pg.evaluate("UNDO.size===1"), await pg.evaluate("UNDO.labels"))
        await pg.click("#btn-undo"); await pg.wait_for_timeout(300)
        s2 = await pg.evaluate(STATE)
        check("hoàn tác: Sao Hỏa trở lại", s2["n"] == s0["n"] and "Sao Hỏa" in s2["names"])
        check("hoàn tác: khối lượng tổng bảo toàn", abs(s2["m"] - s0["m"]) / s0["m"] < 1e-9, {"trước": s0["m"], "sau": s2["m"]})
        d = max(abs(a - c) for a, c in zip(s0["mars"][:3], s2["mars"][:3])); check("hoàn tác: vị trí Sao Hỏa giữ nguyên", d < 1e-6, {"lệch": d})
        check("redo có 1 mục", await pg.evaluate("UNDO.redoSize===1"))
        await pg.click("#btn-redo"); await pg.wait_for_timeout(300)
        check("làm lại: Sao Hỏa lại bị xóa", "Sao Hỏa" not in (await pg.evaluate(STATE))["names"])
        await pg.click("#btn-undo"); await pg.wait_for_timeout(300)

        # --- 2. Ctrl+Z bằng bàn phím
        await pg.evaluate("selectBody(bodies.find(x=>x.name==='Sao Mộc'))"); await pg.click("#btn-delete"); await pg.wait_for_timeout(300)
        check("xóa Sao Mộc", "Sao Mộc" not in (await pg.evaluate(STATE))["names"])
        await pg.mouse.click(640, 400); await pg.keyboard.press("Control+z"); await pg.wait_for_timeout(300)
        check("Ctrl+Z khôi phục Sao Mộc", "Sao Mộc" in (await pg.evaluate(STATE))["names"])
        await pg.keyboard.press("Control+Shift+z"); await pg.wait_for_timeout(300)
        check("Ctrl+Shift+Z làm lại", "Sao Mộc" not in (await pg.evaluate(STATE))["names"])
        await pg.keyboard.press("Control+z"); await pg.wait_for_timeout(300)

        # --- 3. va chạm tự động (không có thao tác người dùng) → đúng 1 bản chụp, hoàn tác trả lại cả hai hành tinh
        await pg.evaluate("UNDO.clear(); isPaused=false; timeSpeed=86400*5")
        pre = await pg.evaluate(STATE)
        await pg.evaluate("""()=>{ const P=bodies.filter(b=>b.kind==='planet'); const A=P.find(b=>b.name==='Trái Đất'), B=P.find(b=>b.name==='Sao Hỏa');
          B.pos.copy(A.pos).add(new THREE.Vector3(A.radius+B.radius-0.01,0,0)); B.group.position.copy(B.pos); B.vel.copy(A.vel).add(new THREE.Vector3(-0.5,0,0.4));
          for(let i=0;i<200;i++) stepPhysics(1/60); isPaused=true; }""")
        post = await pg.evaluate(STATE)
        check("va chạm làm mất Trái Đất & Sao Hỏa", "Trái Đất" not in post["names"] and "Sao Hỏa" not in post["names"], {"số vật": [pre["n"], post["n"]]})
        check("va chạm tạo đúng 1 bản chụp (gộp dây chuyền)", await pg.evaluate("UNDO.size===1"), await pg.evaluate("UNDO.labels"))
        await pg.evaluate("UNDO.undo()"); await pg.wait_for_timeout(300)
        back = await pg.evaluate(STATE)
        check("hoàn tác va chạm: hai hành tinh trở lại", "Trái Đất" in back["names"] and "Sao Hỏa" in back["names"] and back["n"] == pre["n"])

        # --- 4. kéo thả (cử chỉ người dùng) và đổi cảnh bằng thanh chọn thật
        await pg.evaluate("UNDO.clear()")
        await pg.evaluate("()=>{ window.dispatchEvent(new PointerEvent('pointerdown')); startDraggingBody(bodies.find(x=>x.name==='Sao Kim')); }")
        check("bắt đầu kéo tạo bản chụp", await pg.evaluate("UNDO.size===1"), await pg.evaluate("UNDO.labels"))
        await pg.evaluate("()=>{ window.dispatchEvent(new PointerEvent('pointerup')); const b=draggedBody; if(b){ b.isBeingDragged=false; } draggedBody=null; controls.enabled=true; }")
        await pg.evaluate("UNDO.clear()")
        await pg.select_option("#scenario-select", "monsters"); await pg.wait_for_timeout(800)
        check("đổi cảnh tạo bản chụp", await pg.evaluate("UNDO.size===1"), await pg.evaluate("UNDO.labels"))
        await pg.click("#btn-undo"); await pg.wait_for_timeout(500)
        check("hoàn tác đổi cảnh: về Hệ Mặt Trời", "Trái Đất" in (await pg.evaluate(STATE))["names"])

        # --- 5. tự lưu + khôi phục sau khi tải lại trang
        await pg.evaluate("selectBody(bodies.find(x=>x.name==='Sao Thủy'))"); await pg.click("#btn-delete"); await pg.wait_for_timeout(300)
        wrote = await pg.evaluate("AUTOSAVE.write()"); check("tự lưu ghi được sau khi có thay đổi", wrote)
        sv = await pg.evaluate(STATE)
        await pg.reload(); await pg.wait_for_timeout(3500)
        check("mở lại: có banner khôi phục", await pg.evaluate("document.getElementById('as-banner').classList.contains('show')"))
        check("mở lại: chưa tự ghi đè bản cũ", await pg.evaluate("AUTOSAVE.write()===false"))
        await pg.click("#as-yes"); await pg.wait_for_timeout(500)
        rs = await pg.evaluate(STATE)
        check("khôi phục: Sao Thủy vẫn vắng, số vật khớp", "Sao Thủy" not in rs["names"] and rs["n"] == sv["n"], {"n": [sv["n"], rs["n"]]})
        check("khôi phục: khối lượng khớp", abs(rs["m"] - sv["m"]) / sv["m"] < 1e-9)
        await pg.evaluate("AUTOSAVE.clear()")

        # --- 6. tự dừng khi ẩn tab
        await pg.evaluate("isPaused=false; document.getElementById('btn-pause').textContent='⏸ Dừng'")
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))")
        h1 = await pg.evaluate("isPaused")
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))")
        h2 = await pg.evaluate("isPaused"); check("ẩn tab: dừng; quay lại: chạy tiếp", h1 and not h2, {"ẩn": h1, "hiện": h2})
        await pg.evaluate("isPaused=true; document.getElementById('btn-pause').classList.add('active')")
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))")
        await pg.evaluate("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))")
        check("đang dừng thủ công thì quay lại vẫn dừng", await pg.evaluate("isPaused"))

        # --- 7. phím tắt + trợ năng
        await pg.mouse.click(640, 420); await pg.keyboard.press("Shift+?"); await pg.wait_for_timeout(150)
        check("phím ? mở bảng phím tắt", await pg.evaluate("document.getElementById('kb-help').classList.contains('show')"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
        check("Esc đóng bảng phím tắt", await pg.evaluate("!document.getElementById('kb-help').classList.contains('show')"))
        p0 = await pg.evaluate("isPaused"); await pg.keyboard.press("Space"); await pg.wait_for_timeout(100)
        check("Space đảo trạng thái dừng", (await pg.evaluate("isPaused")) != p0)
        check("aria: nút đóng, toast, bảng", await pg.evaluate("""['btn-close-insp','impact-close','sci-close'].every(i=>document.getElementById(i).getAttribute('aria-label')) &&
          document.getElementById('toast').getAttribute('aria-live')==='polite' && document.getElementById('right-panel').getAttribute('role')==='complementary' &&
          document.getElementById('btn-undo').getAttribute('aria-label')==='Hoàn tác' && document.getElementById('btn-pause').hasAttribute('aria-pressed')"""))

        rep = await pg.evaluate("HOOKS.report()"); log["thứ tự hook"] = rep
        for k, v in log.items(): print(("  " if k != "thứ tự hook" else "") + k + ": " + (v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)))
        print("LỖI TRANG:", errs[:6]); print("TỔNG:", "ĐẠT" if ok and not errs else "KHÔNG ĐẠT")
        await b.close()
asyncio.run(main())
