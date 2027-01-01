"""Screenshots of the real-Dhaka (OpenStreetMap) mode. usage: python3 tests/shot_realmap.py PORT OUT [gfx] [mobile]"""
import asyncio, sys
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]; MODE = sys.argv[3] if len(sys.argv) > 3 else 'ultra'; MOBILE = len(sys.argv) > 4
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
CAMS = [
  ('chase', None, None),
  ('aerial', "c=>{const p=__dbg.player; c.position.set(p.x-220,160,p.z+260); c.lookAt(p.x+80,0,p.z-120);}", None),
  ('street', "c=>{const p=__dbg.player; c.position.set(p.x,1.7,p.z); c.lookAt(p.x+Math.sin(p.h)*60,4,p.z+Math.cos(p.h)*60);}", None),
  ('rain', "c=>{const p=__dbg.player; c.position.set(p.x,3.5,p.z); c.lookAt(p.x+Math.sin(p.h)*60,2,p.z+Math.cos(p.h)*60);}", (0.9, 0.95, 0.05, 15.5)),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await (b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if MOBILE else b.new_context(viewport={'width': 1280, 'height': 720}))
        await ctx.add_init_script(script="try{const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,quality:'2k',gfx:'" + MODE + "'}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?map=real')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await asyncio.sleep(3); await pg.screenshot(path=f'{OUT}_home.jpg', type='jpeg', quality=88, timeout=180000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(12)
        print('player', await pg.evaluate("JSON.stringify({x:__dbg.player.x|0,z:__dbg.player.z|0,st:__dbg.state.started,zone:document.getElementById('zone')?.textContent})"))
        await pg.screenshot(path=f'{OUT}_hud.jpg', type='jpeg', quality=88, timeout=180000)
        await pg.add_style_tag(content='body > *:not(#game){visibility:hidden!important}')
        for name, cam, w in CAMS:
            if w: await pg.evaluate(f"__dbg.weather({w[0]},{w[1]},{w[2]},{w[3]*3600}); 0")
            await pg.evaluate(f"window.__camHook={cam or 'null'}; 0"); await asyncio.sleep(9)
            await pg.screenshot(path=f'{OUT}_{name}.jpg', type='jpeg', quality=88, timeout=180000); print('shot', name, flush=True)
        print('\n'.join(errs[:12]) or 'NO ERRORS')
        await b.close()
asyncio.run(main())
