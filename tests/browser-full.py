# python3 tests/browser-full.py   (THREE_ROOT=/đường/dẫn/node_modules/three/)
# Test trình duyệt toàn diện: mọi cảnh, shader (v17/v18), HZ, va chạm xiên, kéo thả, chế độ điện ảnh, undo, tự lưu.
import asyncio, json, re, os
from playwright.async_api import async_playwright
ROOT = os.environ.get("THREE_ROOT", "/home/claude/vendor/node_modules/three/")
HERE = os.path.dirname(os.path.abspath(__file__)); SHOTS = os.environ.get("SHOTS", "/tmp/shots"); os.makedirs(SHOTS, exist_ok=True)
async def route(r):
    u = r.request.url; m = re.search(r'three@0\.128\.0/(.*)$', u)
    if m: return await r.fulfill(path=ROOT + m.group(1), content_type="application/javascript")
    if 'three.js/r128/three.min.js' in u: return await r.fulfill(path=ROOT + "build/three.min.js", content_type="application/javascript")
    if u.startswith("file:"): return await r.continue_()
    return await r.abort()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 760}); pg = await ctx.new_page()
        errs = []; seen = set()
        def add(t):
            k = t[:120]
            if k not in seen: seen.add(k); errs.append(t[:600])
        pg.on("pageerror", lambda e: add("PAGEERR " + str(e)))
        pg.on("console", lambda m: add(m.type.upper() + " " + m.text) if m.type in ("error", "warning") and "ERR_" not in m.text and "GPU stall" not in m.text and "swiftshader" not in m.text.lower() else None)
        await pg.route("**/*", route)
        await pg.goto("file://" + os.path.join(HERE, "..", "index.html")); await pg.wait_for_timeout(4000)
        res = {}
        # --- mọi cảnh
        for name in ["solar", "monsters", "blackhole", "ton618", "galaxies", "observable", "merger"]:
            n0 = len(errs)
            try:
                await pg.evaluate(f"loadScenario('{name}')"); await pg.wait_for_timeout(2500)
                res["scene_" + name] = {"bodies": await pg.evaluate("bodies.length"), "newErrors": len(errs) - n0}
                await pg.screenshot(path=f"{SHOTS}/scene_{name}.png")
            except Exception as e: res["scene_" + name] = "EXC " + str(e)[:200]
        # --- Hệ Mặt Trời lại: HZ + sao
        await pg.evaluate("loadScenario('solar')"); await pg.wait_for_timeout(1500)
        await pg.evaluate("HZ.open(true)"); await pg.wait_for_timeout(1500)
        res["hz"] = await pg.evaluate("({rings:HZ.rings.size, rows:(document.getElementById('hz-body').innerText.match(/Hành tinh/g)||[]).length, txt:document.getElementById('hz-body').innerText.slice(0,160)})")
        await pg.screenshot(path=f"{SHOTS}/hz.png"); await pg.evaluate("HZ.open(false)")
        # --- Xưởng: hành tinh khí có bão + vành đai + đá có biển/mây
        res["lab"] = await pg.evaluate("""async()=>{
          const wait=ms=>new Promise(r=>setTimeout(r,ms)); const out={}; isPaused=true;
          const mk=async(o,k)=>{ Object.assign(PLAB.P,o); PLAB.open(); const n0=bodies.length; PLAB.add(); await wait(1800); const b=selectedBody; out[k]={ok:bodies.length===n0+1&&!!b, name:b&&b.name, R:b&&Math.round(b.radiusKm)}; return b; };
          const g=await mk({mass:50,iron:20,water:0.1,gas:20,hours:10,ocean:0,dist:5.2,seed:3,rings:true},'gasRings');
          if(g){ flyCameraToBody(g); }
          const e=await mk({mass:1,iron:33,water:0.02,gas:0,hours:24,ocean:70,dist:1.0,seed:11,rings:false},'earthlike');
          await wait(1500); return out; }""")
        await pg.screenshot(path=f"{SHOTS}/lab.png")
        # --- va chạm xiên (v15)
        res["impact"] = await pg.evaluate("""async()=>{
          const wait=ms=>new Promise(r=>setTimeout(r,ms)); loadScenario('solar'); await wait(800); isPaused=false;
          const P=bodies.filter(b=>b.kind==='planet'); const A=P.find(b=>b.name.includes('Trái')), B=P.find(b=>b.name.includes('Sao Hỏa')); const out={};
          const m0=bodies.reduce((s,x)=>s+x.solarMass,0), names0=bodies.length;
          B.pos.copy(A.pos).add(new THREE.Vector3(A.radius+B.radius-0.01,0,0)); B.group.position.copy(B.pos);
          B.vel.copy(A.vel).add(new THREE.Vector3(-0.5,0,0.4)); out.maxHits=0;
          for(let i=0;i<240;i++){ stepPhysics(1/60); if(IMPACT.hits.length&&!out.sinT){ out.sinT=+IMPACT.hits[0].geo.sinT.toFixed(3); out.oblique=!!IMPACT.hits[0].ob; } out.maxHits=Math.max(out.maxHits,IMPACT.hits.length); } await wait(800);
          out.debrisMoons=bodies.length-names0+2; out.earthGone=!bodies.includes(A); out.massDrift=+(Math.abs(bodies.reduce((s,x)=>s+x.solarMass,0)-m0)/m0).toExponential(2); return out; }""")
        # --- kéo thả (v16): giữ mặt phẳng ngang
        res["drag"] = await pg.evaluate("""async()=>{
          loadScenario('solar'); await new Promise(r=>setTimeout(r,800));
          const t=bodies.find(b=>b.kind==='planet'); const y0=t.pos.y; startDraggingBody(t);
          const x0=t.pos.x; window.dispatchEvent(new PointerEvent('pointermove',{clientX:400,clientY:380,bubbles:true}));
          const y1=t.pos.y, moved=Math.abs(t.pos.x-x0)+Math.abs(t.pos.z)>0.01;
          window.dispatchEvent(new PointerEvent('pointermove',{clientX:420,clientY:300,bubbles:true,shiftKey:true}));
          const out={y0,y1,moved,yShift:t.pos.y}; window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); return out; }""")
        # --- điện ảnh H
        res["cine"] = await pg.evaluate("""async()=>{ const a=CLEAN.on; window.dispatchEvent(new KeyboardEvent('keydown',{key:'h',bubbles:true})); await new Promise(r=>setTimeout(r,1500));
          const b={on:CLEAN.on, cls:document.body.classList.contains('clean'), panelHidden:getComputedStyle(document.getElementById('left-panel')).display==='none'};
          window.dispatchEvent(new KeyboardEvent('keydown',{key:'h',bubbles:true})); await new Promise(r=>setTimeout(r,300)); return {a,b,c:CLEAN.on, panelBack:getComputedStyle(document.getElementById('left-panel')).display!=='none'}; }""")
        # --- các tính năng mới (undo / tự lưu / tự dừng) nếu có
        res["extra"] = await pg.evaluate("({undo:typeof UNDO!=='undefined', hook:typeof HOOKS!=='undefined', autosave:typeof AUTOSAVE!=='undefined'})")
        print(json.dumps(res, ensure_ascii=False, indent=1))
        print("ERRORS", json.dumps(errs, ensure_ascii=False, indent=1))
        await b.close()
asyncio.run(main())
