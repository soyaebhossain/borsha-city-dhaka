"""Photo spots: build each scene at its real place, open the photo-angle view and screenshot it.
usage: python3 tests/qa_spots.py PORT OUTDIR [gfx] [mobile] [ids,comma,separated]"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]; MODE = sys.argv[3] if len(sys.argv) > 3 else 'real'; MOBILE = len(sys.argv) > 4 and sys.argv[4] == 'mobile'
IDS = sys.argv[5].split(',') if len(sys.argv) > 5 else ['hj_madhubag', 'shapla', 'gulistan', 'shankhari', 'sciencelab', 'shahbag']
os.makedirs(OUT, exist_ok=True)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await (b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2) if MOBILE else b.new_context(viewport={'width': 1200, 'height': 675}))
        await ctx.add_init_script(script="try{localStorage.removeItem('borsha_spots'); const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,quality:'2k',gfx:'" + MODE + "'}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type in ('error', 'warning') and 'spot' in m.text.lower() or m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?map=real')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(8)
        await pg.evaluate("__dbg.RMAP.MS.nextT=1e9; 0")
        print('spots', await pg.evaluate("__dbg.SPOTS.SP.list.length"), flush=True)
        for sid in IDS:
            info = await pg.evaluate(f"""(()=>{{ const s=__dbg.SPOTS.SP.list.find(q=>q.id==='{sid}'); const p=__dbg.player; p.inVeh=null; p.x=s.x+3; p.z=s.z+3; return s.name; }})()""")
            for _ in range(40):
                await asyncio.sleep(3)
                if await pg.evaluate(f"!!__dbg.SPOTS.SP.list.find(q=>q.id==='{sid}').g"): break
            st = await pg.evaluate(f"""(()=>{{ const s=__dbg.SPOTS.SP.list.find(q=>q.id==='{sid}'); let tri=0; if(s.g) s.g.traverse(o=>{{ if(o.geometry&&o.geometry.attributes.position) tri+=o.geometry.attributes.position.count/3; }});
               return JSON.stringify({{built:!!s.g,veh:s.veh.length,streaks:s.streaks.length,zones:s.zones.length,tri:Math.round(tri),anchor:s.anchor?[Math.round(s.anchor.x),Math.round(s.anchor.z),s.anchor.r.k]:null,card:document.getElementById('spotCard')?.style.display, seen:__dbg.SPOTS.count()}}); }})()""")
            print(sid, info, st, flush=True)
            await pg.evaluate(f"__dbg.SPOTS.view(__dbg.SPOTS.SP.list.find(q=>q.id==='{sid}')); 0")
            await pg.add_style_tag(content='body > *:not(#game){visibility:hidden!important}')
            await asyncio.sleep(16 if not MOBILE else 18)
            await pg.evaluate("(()=>{ const v=__dbg.SPOTS.SP.view; if(v) v.t=0; })()")
            await pg.screenshot(path=f'{OUT}/{sid}.jpg', type='jpeg', quality=88, timeout=180000)
            wl = await pg.evaluate("JSON.stringify({w:+__dbg.water.level.toFixed(2),r:+__dbg.rainLevel.toFixed(2),night:+__dbg.SPOTS.SP.night.toFixed(2)})")
            print('  shot', wl, flush=True)
            await pg.evaluate("__dbg.SPOTS.endView(); document.querySelectorAll('style').forEach(s=>{ if(s.textContent.includes('visibility:hidden!important')) s.remove(); }); 0")
        print('\n'.join(errs[:15]) or 'NO ERRORS')
        await b.close()
asyncio.run(main())
