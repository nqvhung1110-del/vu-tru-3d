# python3 tests/browser-planetlab.py  (cần playwright + three@0.128.0 trong ../t3/node_modules nếu CDN bị chặn)
import asyncio, json, re, os, sys
from playwright.async_api import async_playwright
ROOT = os.environ.get("THREE_ROOT", "/home/claude/t3/node_modules/three/")
HERE = os.path.dirname(os.path.abspath(__file__))
async def route(r):
    u = r.request.url; m = re.search(r'three@0\.128\.0/(.*)$', u)
    if m: return await r.fulfill(path=ROOT + m.group(1), content_type="application/javascript")
    if 'three.js/r128/three.min.js' in u: return await r.fulfill(path=ROOT + "build/three.min.js", content_type="application/javascript")
    if u.startswith("file:"): return await r.continue_()
    return await r.abort()
JS = """
async ()=>{
  const out={}, wait=ms=>new Promise(r=>setTimeout(r,ms));
  isPaused=true; PLAB.open();
  // 1. Trái Đất chuẩn
  Object.assign(PLAB.P,{mass:1,iron:33,water:0.02,gas:0,hours:24,ocean:70,dist:1,seed:7});
  const e=PLAB.evaluate(PLAB.P,1); out.earth={R:+e.ph.R.toFixed(3),g:+e.ph.g.toFixed(2),f:+e.ph.f.toFixed(5),breakH:+e.ph.breakH.toFixed(2),T:Math.round(e.cl.T),state:e.cl.state};
  // 2. tạo qua UI
  const n0=bodies.length; const t0=performance.now(); PLAB.add(); await wait(50); out.addMs=Math.round(performance.now()-t0);
  const b=selectedBody; out.created={ok:bodies.length===n0+1,name:b&&b.name,flat:b&&+b.flat.toFixed(5),radiusKm:b&&Math.round(b.radiusKm),spin:SPIN_HOURS[b.name],state:b.lab.cl.state,hasLab:!!b.cfg.lab};
  // 3. áp độ dẹt lên mesh sau 1 khung
  stepPhysics(1/60); out.meshScaleY=+b.group.userData.planetMesh.scale.y.toFixed(5);
  // 4. khí H/He: sub-Neptune
  PLAB.P.mass=5; PLAB.P.gas=5; PLAB.P.hours=20; PLAB.P.dist=0.7; PLAB.open();
  const s=PLAB.evaluate(PLAB.P,1/0.49); out.subNeptune={R:+s.ph.R.toFixed(2),rEnv:+s.ph.rEnv.toFixed(2),T:Math.round(s.cl.T)};
  document.getElementById('plab-apply').disabled=false; PLAB.apply(); await wait(50);
  out.applied={mass:+(b.solarMass*EARTH_PER_SUN).toFixed(2),radiusKm:Math.round(b.radiusKm),flat:+b.flat.toFixed(4),dist:+(b.pos.distanceTo(mainStarPos())/AU_UNITS).toFixed(2),gh:Math.round(b.greenhouseK)};
  // 5. sửa khối lượng từ bảng thông tin (giữ thành phần)
  updateBodyPhysicalParams(b, 8/EARTH_PER_SUN); out.massEdit={R:+(b.radiusKm/6371).toFixed(2), labMass:+b.cfg.lab.mass.toFixed(2), gas:b.cfg.lab.gas};
  // 6. lưu / tải
  const data=JSON.parse(JSON.stringify(serializeUniverse())); const names=bodies.map(x=>x.name).filter(x=>x.includes('Tự Tạo'));
  restoreUniverse(data); await wait(100);
  const r=bodies.find(x=>x.name.includes('Tự Tạo'));
  out.restore={found:!!r, hasLab:!!(r&&r.cfg.lab), gas:r&&r.cfg.lab.gas, flat:r&&+r.flat.toFixed(4), spin:r&&SPIN_HOURS[r.name], mapIsCanvas:!!(r&&r.group.userData.planetMesh.material.uniforms.uMap.value.image&&r.group.userData.planetMesh.material.uniforms.uMap.value.image.tagName==='CANVAS')};
  // 7. xóa
  removeBody(r); out.removed=!bodies.some(x=>x.name.includes('Tự Tạo'));
  // 8. quay quá nhanh bị chặn
  PLAB.P.hours=1; PLAB.P.mass=1; PLAB.P.gas=0; PLAB.open(); out.clampHours=+PLAB.P.hours.toFixed(2);
  return out;
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width":1280,"height":760})
        errs=[]; pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)[:300]))
        pg.on("console", lambda m: errs.append(m.text[:200]) if m.type=="error" and "ERR_" not in m.text else None)
        await pg.route("**/*", route)
        await pg.goto("file://"+os.path.join(HERE,"..","index.html")); await pg.wait_for_timeout(4000)
        await pg.evaluate("window.mainStarPos=()=>{let s=null;for(const b of bodies)if(b.kind==='star'&&(!s||b.solarMass>s.solarMass))s=b;return s.pos}")
        out = await pg.evaluate(JS)
        print(json.dumps(out, ensure_ascii=False, indent=1))
        await pg.evaluate("PLAB.open()"); await pg.wait_for_timeout(500)
        await pg.screenshot(path=os.path.join(HERE,"..","..","plab1.png"))
        print("ERRORS", errs[:8])
        await b.close()
asyncio.run(main())
