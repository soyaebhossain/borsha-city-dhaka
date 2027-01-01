"""Before/after realism screenshots.
usage: python3 tests/shot_real.py PORT OUTPREFIX [gfx-mode] [mobile]"""
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]
MODE = sys.argv[3] if len(sys.argv) > 3 else ''
MOBILE = len(sys.argv) > 4 and sys.argv[4] == 'mobile'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
# (name, rain, cloud, water, clock-hours, camera)
SHOTS = [
    ('noon', 0.0, 0.25, 0.0, 11.0, 'road'),
    ('noon_sky', 0.0, 0.35, 0.0, 11.0, 'high'),
    ('golden', 0.0, 0.3, 0.0, 18.2, 'street'),
    ('rain', 1.0, 1.0, 0.0, 15.0, 'street'),
    ('flood', 0.8, 0.9, 0.32, 15.5, 'road'),
    ('dusk', 0.3, 0.6, 0.05, 19.0, 'street'),
]
DIR = """(()=>{ if(window.__bd) return window.__bd; const p=__dbg.player; let best=[0,0];
  for(let k=0;k<4;k++){ const a=k*Math.PI/2; let d=0; for(;d<120;d+=2){ if(__dbg.blocked(p.x+Math.sin(a)*d,p.z+Math.cos(a)*d,.3)) break; } if(d>best[1]) best=[a,d]; }
  return window.__bd={a:best[0],x:p.x,z:p.z}; })()"""
CAM = {
  'road': "c=>{const b="+DIR+"; const fx=Math.sin(b.a),fz=Math.cos(b.a); c.position.set(b.x-fx*2+fz*1.5,6.5,b.z-fz*2-fx*1.5); c.lookAt(b.x+fx*40,1.5,b.z+fz*40);}",
  'high': "c=>{const p=__dbg.player; c.position.set(p.x-60,42,p.z-60); c.lookAt(p.x+40,8,p.z+40);}",
  'street': "c=>{const b="+DIR+"; const fx=Math.sin(b.a),fz=Math.cos(b.a); c.position.set(b.x+fz*1.0,1.6,b.z-fx*1.0); c.lookAt(b.x+fx*40+fz*1.0,3.5,b.z+fz*40-fx*1.0);}",
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        if MOBILE:
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        else:
            ctx = await b.new_context(viewport={'width': 1280, 'height': 720})
        await ctx.add_init_script(script="try{const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,quality:'2k'" + (f",gfx:'{MODE}'" if MODE else '') + "}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type in ('error', 'warning') and 'fonts' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?map=classic')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(6)
        ev = pg.evaluate
        await pg.add_style_tag(content='body > *:not(#game){visibility:hidden!important}')
        for name, r, c, w, hr, cam in SHOTS:
            await ev(f"__dbg.weather({r},{c},{w},{hr*3600}); window.__camHook={CAM[cam] or 'null'}; 0")
            await asyncio.sleep(5)
            await ev(f"__dbg.weather({r},{c},{w},{hr*3600}); 0")
            await asyncio.sleep(2.5)
            await pg.screenshot(path=f'{OUT}_{name}.jpg', type='jpeg', quality=90, timeout=180000)
            print('shot', name, flush=True)
        try: print('fps', await ev("__dbg.PERF.fps"))
        except Exception as e: print('fps?', e)
        print('\n'.join(errs[:12]) or 'NO ERRORS')
        await b.close()
asyncio.run(main())
