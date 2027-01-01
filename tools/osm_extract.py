"""Stage 1 of the real-Dhaka pipeline: read an OpenStreetMap .osm.pbf and keep Greater Dhaka features.
usage: python3 tools/osm_extract.py bangladesh.osm.pbf out.pkl.gz"""
import osmium, sys, gzip, pickle, time
W, S, E, N = 90.20, 23.55, 90.78, 24.12          # Savar .. Narsingdi, Munshiganj .. Gazipur
LAT0, LON0 = 23.80, 90.40                         # local origin (near Tejgaon)
import math
KX = 111320.0 * math.cos(math.radians(LAT0)); KZ = 110574.0
def xy(lon, lat): return (round((lon - LON0) * KX, 2), round(-(lat - LAT0) * KZ, 2))   # metres; north = -z
ROADS = {'motorway','motorway_link','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link',
         'unclassified','residential','living_street','service','road','pedestrian','track'}
RAILS = {'rail','subway','light_rail','monorail','narrow_gauge'}
WATER_LINES = {'river','canal','stream','drain','ditch'}
LAND = {'park':'park','garden':'park','recreation_ground':'park','grass':'grass','meadow':'grass','village_green':'grass','forest':'forest','wood':'forest',
        'farmland':'farm','orchard':'farm','wetland':'wet','cemetery':'grass','golf_course':'grass','pitch':'grass','stadium':'grass','scrub':'forest','sand':'sand','beach':'sand'}
def inside(lons, lats): return max(lons) >= W and min(lons) <= E and max(lats) >= S and min(lats) <= N
def num(v):
    try: return float(str(v).replace('m','').replace(',','.').split(';')[0].strip())
    except Exception: return None
class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.b=[]; s.r=[]; s.rl=[]; s.wl=[]; s.wa=[]; s.la=[]; s.n=0; s.t=time.time()
    def way(s, w):
        t = w.tags; hw = t.get('highway'); rw = t.get('railway'); ww = t.get('waterway')
        if not (hw in ROADS or rw in RAILS or ww in WATER_LINES): return
        try: pts = [(n.lon, n.lat) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if len(pts) < 2 or not inside([p[0] for p in pts], [p[1] for p in pts]): return
        g = [xy(*p) for p in pts]
        common = dict(name=t.get('name'), bn=t.get('name:bn'), layer=int(num(t.get('layer')) or 0), bridge=t.get('bridge') not in (None, 'no'), tunnel=t.get('tunnel') not in (None, 'no'))
        if hw in ROADS: s.r.append(dict(g=g, k=hw, lanes=num(t.get('lanes')), oneway=t.get('oneway') in ('yes','1','true') or hw in ('motorway',), id=w.id, **common))
        elif rw in RAILS: s.rl.append(dict(g=g, k=rw, **common))
        else: s.wl.append(dict(g=g, k=ww, w=num(t.get('width')), **common))
    def area(s, a):
        t = a.tags; b = t.get('building') or t.get('building:part')
        nat = t.get('natural'); lu = t.get('landuse'); le = t.get('leisure')
        water = nat == 'water' or t.get('waterway') == 'riverbank' or lu in ('reservoir','basin') or t.get('water') is not None
        land = LAND.get(le) or LAND.get(lu) or LAND.get(nat)
        if not (b and b != 'no') and not water and not land and t.get('aeroway') not in ('runway','taxiway','apron'): return
        rings = []
        try:
            for outer in a.outer_rings():
                o = [(n.lon, n.lat) for n in outer]
                if len(o) < 4: continue
                inn = [[(n.lon, n.lat) for n in r] for r in a.inner_rings(outer)]
                rings.append((o, inn))
        except osmium.InvalidLocationError: return
        if not rings: return
        lo = [p[0] for o,_ in rings for p in o]; la = [p[1] for o,_ in rings for p in o]
        if not inside(lo, la): return
        geo = [([xy(*p) for p in o], [[xy(*p) for p in r] for r in inn]) for o, inn in rings]
        if b and b != 'no':
            lv = num(t.get('building:levels')); h = num(t.get('height')); mh = num(t.get('min_height'))
            s.b.append(dict(g=geo, k=b, lv=lv, h=h, mh=mh, name=t.get('name'), roof=t.get('roof:shape'), part='building:part' in t))
        elif water: s.wa.append(dict(g=geo, name=t.get('name'), bn=t.get('name:bn')))
        else: s.la.append(dict(g=geo, k=land or t.get('aeroway'), name=t.get('name')))
        s.n += 1
        if s.n % 200000 == 0: print('areas', s.n, 'buildings', len(s.b), round(time.time()-s.t), 's', flush=True)
h = H(); h.apply_file(sys.argv[1], locations=True, idx='sparse_mem_array')
out = dict(origin=(LAT0, LON0), bbox=(W, S, E, N), buildings=h.b, roads=h.r, rails=h.rl, waterlines=h.wl, water=h.wa, land=h.la)
with gzip.open(sys.argv[2], 'wb') as f: pickle.dump(out, f, protocol=4)
print('DONE buildings', len(h.b), 'roads', len(h.r), 'rails', len(h.rl), 'waterlines', len(h.wl), 'water', len(h.wa), 'land', len(h.la), round(time.time()-h.t), 's')
