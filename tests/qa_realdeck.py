"""Drive onto a real (OpenStreetMap) flyover: the car must climb the ramp and stay on the deck."""
import asyncio, sys
from playwright.async_api import async_playwright
PORT = sys.argv[1]
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await b.new_context(viewport={'width': 960, 'height': 540})
        await ctx.add_init_script(script="localStorage.setItem('borsha_settings',JSON.stringify({muted:true,voice:false,hints:false,quality:'1080',gfx:'real'}))")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        await pg.goto(f'http://localhost:{PORT}/index.html?map=real')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0"); await asyncio.sleep(4)
        info = await pg.evaluate("""(()=>{ const D=__dbg.DECKS.filter(d=>d.id.startsWith('rm')&&d.S[0].y<.5&&d.L>300&&d.H<10);
          const px=__dbg.player.x, pz=__dbg.player.z; D.sort((a,b)=>Math.hypot(a.S[0].x-px,a.S[0].z-pz)-Math.hypot(b.S[0].x-px,b.S[0].z-pz)); const d=D[0], q=d.S[0];
          const v=__dbg.vehicles.find(v=>v.type==='cng'&&!v.rmT)||__dbg.vehicles[0];
          __dbg.player.inVeh=v; v.ai=false; v.x=q.x-q.tx*6; v.z=q.z-q.tz*6; v.h=Math.atan2(q.tx,q.tz); v.spd=8; __dbg.player.x=v.x; __dbg.player.z=v.z;
          window.__T={d:d.name,L:d.L|0,H:d.H,x:q.x|0,z:q.z|0}; return JSON.stringify(window.__T); })()""")
        print('deck', info)
        await pg.keyboard.down('KeyW'); await asyncio.sleep(14)
        st = await pg.evaluate("(()=>{ const v=__dbg.player.inVeh; return JSON.stringify({deck:v.deck?v.deck.name:null,y:+(v.y||0).toFixed(2),s:v.deckS|0,spd:v.spd|0}); })()")
        print('after', st)
        await pg.screenshot(path='/tmp/shots/deck_ride.jpg', type='jpeg', quality=85, timeout=180000)
        await pg.keyboard.up('KeyW')
        print('\n'.join(errs[:8]) or 'NO ERRORS'); await b.close()
asyncio.run(main())
