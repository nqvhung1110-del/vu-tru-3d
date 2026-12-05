# python3 tests/snapshot.py <thư_mục_app> <file_ra.json>  -> vị trí/khối lượng sau N bước cố định, để so hai phiên bản (tính tất định)
import asyncio, json, re, os, sys
from playwright.async_api import async_playwright
APP = os.path.abspath(sys.argv[1]); OUT = sys.argv[2]
ROOT = os.environ.get("THREE_ROOT", "/home/claude/vendor/node_modules/three/")
async def route(r):
    u = r.request.url; m = re.search(r'three@0\.128\.0/(.*)$', u)
    if m: return await r.fulfill(path=ROOT + m.group(1), content_type="application/javascript")
    if 'three.js/r128/three.min.js' in u: return await r.fulfill(path=ROOT + "build/three.min.js", content_type="application/javascript")
    if u.startswith("file:"): return await r.continue_()
    return await r.abort()
JS = """async(name)=>{
  let s=1234567; Math.random=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
  let tk=0; performance.now=()=>(tk+=0.0001);              // đồng hồ giả: ngân sách 9 ms không bao giờ cắt
  jplDateMs=Date.UTC(2026,11,5); isPaused=true; loadScenario(name); isPaused=false; timeSpeed=86400*5;   // đồng bộ: vòng animate không chen vào được
  for(let i=0;i<900;i++) stepPhysics(1/60);
  isPaused=true;
  return {n:bodies.length, m:+bodies.reduce((a,b)=>a+b.solarMass,0).toPrecision(10),
    pos:bodies.slice(0,40).map(b=>[b.name,+b.pos.x.toPrecision(6),+b.pos.y.toPrecision(6),+b.pos.z.toPrecision(6)])}; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        out = {}
        for name in ["solar","monsters","blackhole","observable","gwmerger"]:
            pg = await (await b.new_context(viewport={"width":800,"height":500})).new_page()
            errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await pg.route("**/*", route); await pg.goto("file://"+APP+"/index.html"); await pg.wait_for_timeout(3000)
            out[name] = await pg.evaluate(JS, name); out[name]["errs"]=errs; await pg.close()
        json.dump(out, open(OUT,"w"), ensure_ascii=False)
        print({k:(v["n"],v["m"],len(v["errs"])) for k,v in out.items()})
        await b.close()
asyncio.run(main())
