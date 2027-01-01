"""Street-level shots of the real map in each weather state, for matching the look to the reference photos.
usage: python3 tests/shot_states.py PORT OUTDIR [gfx] [x,z]"""
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]; MODE = sys.argv[3] if len(sys.argv) > 3 else 'real'
POS = sys.argv[4] if len(sys.argv) > 4 else ''
os.makedirs(OUT, exist_ok=True)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
# rain, cloud, water, clock(h)
STATES = [('day', 0, .25, 0, 11), ('rain', .85, .95, .04, 11), ('flood', .55, .9, .55, 11), ('night', .0, .35, 0, 21.5)]
CAMS = [("c=>{const p=__dbg.player; c.position.set(p.x,2.2,p.z); c.lookAt(p.x+Math.sin(p.h)*60,3,p.z+Math.cos(p.h)*60);}"),
        ("c=>{const p=__dbg.player; c.position.set(p.x+Math.sin(p.h)*3,2.6,p.z+Math.cos(p.h)*3); c.lookAt(p.x-Math.sin(p.h)*60,3,p.z-Math.cos(p.h)*60);}")]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await b.new_context(viewport={'width': 960, 'height': 540})
        await ctx.add_init_script(script="try{const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,quality:'2k',gfx:'" + MODE + "'}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?map=real')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(10)
        if POS:
            await pg.evaluate(f"(()=>{{const p=__dbg.player; p.x={POS.split(',')[0]}; p.z={POS.split(',')[1]};}})()"); await asyncio.sleep(12)
        await pg.evaluate("__dbg.RMAP.MS.nextT=1e9; 0")
        await pg.add_style_tag(content='body > *:not(#game){visibility:hidden!important}')
        for name, r, c, w, h in STATES:
            await pg.evaluate(f"__dbg.weather({r},{c},{w},{h*3600}); 0")
            for i, cam in enumerate(CAMS):
                await pg.evaluate(f"window.__camHook={cam}; 0"); await asyncio.sleep(8 if i else 14)
                await pg.screenshot(path=f'{OUT}/{name}_{i}.png', timeout=180000); print('shot', name, i, flush=True)
        print('\n'.join(errs[:12]) or 'NO ERRORS')
        await b.close()
asyncio.run(main())
