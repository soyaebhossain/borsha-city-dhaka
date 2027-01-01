"""Close-up lineup of the new people (and the texture atlas). usage: python3 tests/shot_people.py PORT OUTDIR [gfx]"""
import asyncio, sys, os, base64
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]; MODE = sys.argv[3] if len(sys.argv) > 3 else 'real'
os.makedirs(OUT, exist_ok=True)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 640})
        await ctx.add_init_script(script="try{const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,gfx:'" + MODE + "'}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0"); await asyncio.sleep(8)
        await pg.evaluate("__dbg.RMAP.MS.nextT=1e9; __dbg.weather(0,.3,0,10.5*3600); 0")
        await pg.evaluate("""(()=>{ const p=__dbg.player, h=p.h, fx=Math.sin(h), fz=Math.cos(h); const x=p.x+fx*5, z=p.z+fz*5;
           window.__L=__dbg.PEOPLE.lineup(x,z,h+Math.PI,['lungi','puller','vendor','worker','panjabi','salwar','sari','burqa','student','office']); window.THREE=__dbg.THREE; window.__camHook=c=>{ c.position.set(p.x+fx*0.2,1.35,p.z+fz*0.2); c.lookAt(x,1.0,z); }; })()""")
        await pg.add_style_tag(content='body > *:not(#game){visibility:hidden!important}')
        await asyncio.sleep(10); await pg.screenshot(path=f'{OUT}/lineup.jpg', type='jpeg', quality=90, timeout=180000)
        await pg.evaluate("""(()=>{ const p=__dbg.player, h=p.h, fx=Math.sin(h), fz=Math.cos(h); const x=p.x+fx*5, z=p.z+fz*5, lx=Math.cos(h), lz=-Math.sin(h); window.W={off:-1.1};
           window.__camHook=c=>{ c.position.set(x-fx*1.05+lx*W.off,1.6,z-fz*1.05+lz*W.off); c.lookAt(x+lx*W.off,1.5,z+lz*W.off); }; })()""")
        await asyncio.sleep(8); await pg.screenshot(path=f'{OUT}/closeup.jpg', type='jpeg', quality=90, timeout=180000)
        await pg.evaluate("W.off=1.5"); await asyncio.sleep(6); await pg.screenshot(path=f'{OUT}/closeup2.jpg', type='jpeg', quality=90, timeout=180000)
        # walking, seen from the side: each person at a different moment of the stride
        await pg.evaluate("""(()=>{ const p=__dbg.player, h=p.h, fx=Math.sin(h), fz=Math.cos(h); const x=p.x+fx*5, z=p.z+fz*5, lx=Math.cos(h), lz=-Math.sin(h);
           __L.forEach((im,i)=>{ const A=im.geometry.attributes.iAnim; A.setXYZW(0,i*.55,.68,0,0); A.needsUpdate=true; const m=new THREE.Matrix4(); im.getMatrixAt(0,m); const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,h+Math.PI/2,0)); const pos=new THREE.Vector3().setFromMatrixPosition(m); m.compose(pos,q,new THREE.Vector3(1,1,1)); im.setMatrixAt(0,m); im.instanceMatrix.needsUpdate=true; });
           window.__camHook=c=>{ c.position.set(x-fx*3.6,1.2,z-fz*3.6); c.lookAt(x,.95,z); }; })()""")
        await asyncio.sleep(8); await pg.screenshot(path=f'{OUT}/walk.jpg', type='jpeg', quality=90, timeout=180000)
        # sitting (as on a rickshaw seat or in a CNG): lungi, sari and tunics follow the thighs
        await pg.evaluate("__L.forEach(im=>{ const A=im.geometry.attributes.iAnim; A.setXYZW(0,0,0,0,1); A.needsUpdate=true; })")
        await asyncio.sleep(8); await pg.screenshot(path=f'{OUT}/sit.jpg', type='jpeg', quality=90, timeout=180000)
        d = await pg.evaluate("(()=>{ const t=__dbg.PEOPLE.atlas(); return t.image.toDataURL('image/png'); })()")
        open(f'{OUT}/atlas.png','wb').write(base64.b64decode(d.split(',')[1]))
        print('\n'.join(errs[:12]) or 'NO ERRORS'); await b.close()
asyncio.run(main())
