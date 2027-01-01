"""Real-map game flow: mission starts, GPS route, big map, finishing a mission, rain mission manholes, pedestrians."""
import asyncio, sys
from playwright.async_api import async_playwright
PORT = sys.argv[1]; MOBILE = len(sys.argv) > 2
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await (b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2) if MOBILE else b.new_context(viewport={'width': 1280, 'height': 720}))
        await ctx.add_init_script(script="localStorage.setItem('borsha_settings',JSON.stringify({muted:true,voice:false,hints:false,quality:'1080',gfx:'real'})); localStorage.removeItem('borsha_rm');")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:200]) if m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?map=real')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(5)
        ev = pg.evaluate
        await ev("__dbg.RMAP.MS.nextT=0; 0"); await asyncio.sleep(14)
        print('gps', await ev("JSON.stringify({ok:__dbg.RMAP.GPS.ok,route:__dbg.RMAP.GPS.route?__dbg.RMAP.GPS.route.length:0})"))
        print('obj', await ev("document.getElementById('obj')?.innerText||document.querySelector('.obj,#objective')?.innerText||''"))
        print('peds', await ev("__dbg.peds? __dbg.peds.filter(p=>p.state!=='hidden').length : 'n/a'"))
        await pg.screenshot(path='/tmp/shots/rg_1_mission.jpg', type='jpeg', quality=85, timeout=180000)
        await ev("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM',key:'m',bubbles:true})); 0"); await asyncio.sleep(6)
        await pg.screenshot(path='/tmp/shots/rg_2_bigmap.jpg', type='jpeg', quality=85, timeout=180000)
        await ev("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM',key:'m',bubbles:true})); 0"); await asyncio.sleep(2)
        # teleport next to mission 1 target: it should complete
        await ev("(()=>{ const v=__dbg.player.inVeh; const o=v||__dbg.player; o.x=-626+8; o.z=5336+8; if(!v){__dbg.player.x=o.x;__dbg.player.z=o.z;} })(); 0"); await asyncio.sleep(6)
        print('after teleport rm save', await ev("localStorage.getItem('borsha_rm')"), 'money', await ev("__dbg.state.money"))
        await pg.screenshot(path='/tmp/shots/rg_3_done.jpg', type='jpeg', quality=85, timeout=180000)
        # jump to the rain mission and check open manholes appear around the player
        await ev("__dbg.RMAP.MS.i=4; __dbg.RMAP.MS.cur=null; __dbg.RMAP.MS.nextT=0; 0"); await asyncio.sleep(8)
        await ev("__dbg.weather(1,1,.28); 0"); await asyncio.sleep(25)
        print('rain mission', await ev("JSON.stringify({m:__dbg.RMAP.MS.cur&&__dbg.RMAP.MS.cur.t,holes:__dbg.RMAP.HM.list.length,mh:__dbg.manholes.length})"))
        await pg.screenshot(path='/tmp/shots/rg_4_rain.jpg', type='jpeg', quality=85, timeout=180000)
        print('\n'.join(errs[:10]) or 'NO ERRORS'); await b.close()
asyncio.run(main())
