"""Main link = real map; photo spot card with the real photo, photo album, picture-in-picture view, Old Dhaka crowds.
usage: python3 tests/qa_album.py PORT OUTDIR [mobile]"""
import asyncio, sys, os
from playwright.async_api import async_playwright
PORT, OUT = sys.argv[1], sys.argv[2]; MOBILE = len(sys.argv) > 3
os.makedirs(OUT, exist_ok=True)
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        ctx = await (b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2) if MOBILE else b.new_context(viewport={'width': 1200, 'height': 675}))
        await ctx.add_init_script(script="try{localStorage.removeItem('borsha_spots'); const s=JSON.parse(localStorage.getItem('borsha_settings')||'{}'); Object.assign(s,{muted:true,voice:false,hints:false,gfx:'real'}); localStorage.setItem('borsha_settings',JSON.stringify(s));}catch(e){}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text[:300]) if m.type == 'error' else None)
        await pg.goto(f'http://localhost:{PORT}/index.html')
        await pg.wait_for_function('window.__ready===true', timeout=400000)
        await pg.wait_for_function("document.getElementById('home').classList.contains('on')", timeout=200000)
        print('default real map:', await pg.evaluate("__dbg.RMAP.on"), '| switch:', await pg.evaluate("document.getElementById('rmSwitch')?.textContent"), flush=True)
        await pg.screenshot(path=f'{OUT}/home.jpg', type='jpeg', quality=85, timeout=180000)
        await pg.evaluate("__dbg.SAVE.profile.tut=true; document.getElementById('contBtn').click(); 0")
        await asyncio.sleep(8); await pg.evaluate("__dbg.RMAP.MS.nextT=1e9; 0")
        # Old Dhaka: Shankhari Bazar
        await pg.evaluate("(()=>{ const s=__dbg.SPOTS.SP.list.find(q=>q.id==='shankhari'); const p=__dbg.player; p.inVeh=null; p.x=s.x+2; p.z=s.z+2; })()")
        for _ in range(40):
            await asyncio.sleep(3)
            if await pg.evaluate("!!__dbg.SPOTS.SP.list.find(q=>q.id==='shankhari').g&&['block','grid'].includes(document.getElementById('spotCard')?.style.display)"): break
        await asyncio.sleep(4)
        st = await pg.evaluate("""JSON.stringify({crowd:__dbg.SPOTS.CR.built, on:__dbg.SPOTS.CR.on, ppl:__dbg.SPOTS.CR.ppl.filter(p=>p.r).length, img:(()=>{ const i=document.getElementById('spI'); return i?[i.naturalWidth,i.src.split('/').pop()]:null; })(), cap:document.getElementById('spIC')?.textContent})""")
        print('old dhaka', st, flush=True)
        await pg.screenshot(path=f'{OUT}/card.jpg', type='jpeg', quality=85, timeout=180000)
        await pg.evaluate("document.getElementById('spV').click(); 0"); await asyncio.sleep(9)
        await pg.evaluate("(()=>{ const v=__dbg.SPOTS.SP.view; if(v) v.t=0; })()")
        await pg.screenshot(path=f'{OUT}/view_pip.jpg', type='jpeg', quality=85, timeout=180000)
        print('pip shown:', await pg.evaluate("!!__dbg.SPOTS.SP.pipEl&&__dbg.SPOTS.SP.pipEl.style.display==='block'"), flush=True)
        await pg.evaluate("__dbg.SPOTS.endView(); 0")
        # album from the big map
        await pg.evaluate("document.getElementById('mapBtn').click(); 0"); await asyncio.sleep(3)
        await pg.evaluate("[...document.querySelectorAll('#mapScreen button')].find(b=>b.textContent.includes('অ্যালবাম')).click(); 0"); await asyncio.sleep(4)
        await pg.screenshot(path=f'{OUT}/album.jpg', type='jpeg', quality=85, timeout=180000)
        print('album cards:', await pg.evaluate("document.querySelectorAll('#spAlbum [data-i]').length"), flush=True)
        await pg.evaluate("document.querySelectorAll('#spAlbum [data-i]')[0].click(); 0"); await asyncio.sleep(3)
        await pg.screenshot(path=f'{OUT}/album_item.jpg', type='jpeg', quality=85, timeout=180000)
        await pg.evaluate("document.getElementById('spAG').click(); 0"); await asyncio.sleep(3)
        print('gps dest:', await pg.evaluate("JSON.stringify(__dbg.RMAP.GPS.dest)"), '| map open:', await pg.evaluate("document.getElementById('mapScreen').style.display"), flush=True)
        print('\n'.join(errs[:15]) or 'NO ERRORS')
        await b.close()
asyncio.run(main())
