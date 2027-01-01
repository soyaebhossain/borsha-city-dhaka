"""Stage 2 of the real-Dhaka pipeline: cut the extracted OSM features into 1 km game tiles.
usage: python3 tools/osm_tiles.py dhaka.pkl.gz places.json OUTDIR
Each tile is gzip'd JSON with flat integer arrays, coordinates in decimetres from the tile's corner."""
import sys, gzip, pickle, json, os, math, hashlib
from collections import defaultdict
import numpy as np, mapbox_earcut as earcut
from shapely.geometry import Polygon, LineString, box
from shapely.validation import make_valid
TILE = 1000.0
src, places_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
D = pickle.load(gzip.open(src, 'rb'))
os.makedirs(os.path.join(out, 't'), exist_ok=True)
tiles = defaultdict(lambda: {'b': [], 'r': [], 'rl': [], 'wl': [], 'wa': [], 'la': defaultdict(list), 'nm': {}})
def tkey(x, z): return (int(math.floor(x / TILE)), int(math.floor(z / TILE)))
def h01(*a): return int(hashlib.md5(repr(a).encode()).hexdigest()[:8], 16) / 0xffffffff
def name_id(t, s):
    if not s: return -1
    if s not in t['nm']: t['nm'][s] = len(t['nm'])
    return t['nm'][s]

# ---------------- buildings: centroid decides the tile, footprint simplified, height from tags or a Dhaka-like guess
KIND = {'house': 1, 'detached': 1, 'hut': 1, 'shed': 1, 'residential': 2, 'apartments': 2, 'commercial': 3, 'office': 3, 'retail': 3, 'hotel': 3,
        'industrial': 4, 'warehouse': 4, 'factory': 4, 'school': 5, 'university': 5, 'college': 5, 'hospital': 5, 'public': 5, 'government': 5,
        'mosque': 6, 'temple': 6, 'church': 6, 'religious': 6, 'garage': 7, 'roof': 7, 'construction': 8}
def guess_h(k, area, cx, cz):
    r = h01(round(cx, 1), round(cz, 1))
    if k == 1: fl = 1 + (r > .55)
    elif k == 4: return 6 + r * 6
    elif k == 7: return 3.2
    elif k == 6: fl = 2 + (r > .6)
    elif k == 3: fl = 4 + int(r * 8)
    elif k == 5: fl = 3 + int(r * 3)
    else:
        if area < 35: fl = 1
        elif area < 90: fl = 2 + int(r * 3)
        elif area < 350: fl = 4 + int(r * 4)
        elif area < 1200: fl = 5 + int(r * 6)
        else: fl = 3 + int(r * 6)
    return fl * 3.2
nb = 0
for b in D['buildings']:
    if b['part']: continue
    outer = b['g'][0][0]
    try:
        p = Polygon(outer)
        if not p.is_valid: p = make_valid(p).buffer(0)
        if p.geom_type == 'MultiPolygon': p = max(p.geoms, key=lambda q: q.area)
        if p.area < 6: continue
        p = p.simplify(.3, preserve_topology=True)
        if p.geom_type != 'Polygon' or p.area < 6: continue
    except Exception: continue
    c = p.centroid; k = KIND.get(b['k'], 0)
    h = b['h'] if b['h'] and 2 < b['h'] < 400 else (b['lv'] * 3.2 + .6 if b['lv'] and 0 < b['lv'] < 120 else guess_h(k, p.area, c.x, c.y))
    mh = b['mh'] if b['mh'] and b['mh'] < h else 0
    tx, tz = tkey(c.x, c.y); t = tiles[(tx, tz)]
    pts = list(p.exterior.coords)[:-1]
    if Polygon(pts).exterior.is_ccw: pts = pts[::-1]          # consistent winding (clockwise in x/z)
    t['b'].append((pts, h, mh, k, name_id(t, b['name']) if b['name'] and p.area > 400 else -1))
    nb += 1
print('buildings kept', nb, flush=True)

# ---------------- lines (roads, rails, waterways): clipped to tiles, pieces keep the OSM id for connectivity
RK = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'unclassified': 5, 'residential': 6, 'living_street': 7, 'service': 8,
      'road': 6, 'pedestrian': 9, 'track': 10}
RW = [15, 13, 11, 9, 7.5, 6, 5.5, 4.5, 3.6, 4, 3]           # carriageway width (m) by class
def clip_line(g, put):
    ls = LineString(g); x0, z0, x1, z1 = ls.bounds
    for tx in range(int(math.floor(x0 / TILE)), int(math.floor(x1 / TILE)) + 1):
        for tz in range(int(math.floor(z0 / TILE)), int(math.floor(z1 / TILE)) + 1):
            part = ls.intersection(box(tx * TILE, tz * TILE, (tx + 1) * TILE, (tz + 1) * TILE))
            if part.is_empty: continue
            for q in (part.geoms if hasattr(part, 'geoms') else [part]):
                if q.geom_type == 'LineString' and q.length > .5: put(tiles[(tx, tz)], list(q.coords))
nr = 0
for r in D['roads']:
    base = r['k'].replace('_link', ''); k = RK.get(base, 6); link = r['k'].endswith('_link')
    w = RW[k] * (.75 if link else 1)
    if r['lanes'] and 1 <= r['lanes'] <= 10: w = max(w * .7, r['lanes'] * 3.3)
    fl = (1 if r['oneway'] else 0) | (2 if r['bridge'] else 0) | (4 if r['tunnel'] else 0) | (8 if link else 0)
    def put(t, c, r=r, k=k, w=w, fl=fl): t['r'].append((c, k, w, fl, r['layer'], name_id(t, r['bn'] or r['name']), r['id']))
    clip_line(r['g'], put); nr += 1
for r in D['rails']:
    k = {'rail': 0, 'subway': 1, 'light_rail': 1, 'monorail': 1, 'narrow_gauge': 0}[r['k']]
    def put(t, c, r=r, k=k): t['rl'].append((c, k, (2 if r['bridge'] else 0) | (4 if r['tunnel'] else 0), r['layer'], name_id(t, r['bn'] or r['name'])))
    clip_line(r['g'], put)
WWID = {'river': 40, 'canal': 10, 'stream': 4, 'drain': 2.5, 'ditch': 1.5}
for r in D['waterlines']:
    w = r['w'] if r['w'] and .5 < r['w'] < 500 else WWID[r['k']]
    def put(t, c, r=r, w=w): t['wl'].append((c, w, name_id(t, r['bn'] or r['name'])))
    clip_line(r['g'], put)
print('roads', nr, flush=True)

# ---------------- areas (water, parks, fields, airport): clipped + triangulated per tile
def clip_poly(geo, put):
    try:
        p = Polygon(geo[0], geo[1])
        if not p.is_valid: p = make_valid(p).buffer(0)
    except Exception: return
    if p.is_empty: return
    p = p.simplify(.6, preserve_topology=True)
    x0, z0, x1, z1 = p.bounds
    for tx in range(int(math.floor(x0 / TILE)), int(math.floor(x1 / TILE)) + 1):
        for tz in range(int(math.floor(z0 / TILE)), int(math.floor(z1 / TILE)) + 1):
            try: part = p.intersection(box(tx * TILE, tz * TILE, (tx + 1) * TILE, (tz + 1) * TILE))
            except Exception: continue
            if part.is_empty: continue
            for q in (part.geoms if hasattr(part, 'geoms') else [part]):
                if q.geom_type != 'Polygon' or q.area < 4: continue
                rings = [np.array(q.exterior.coords)[:-1]] + [np.array(i.coords)[:-1] for i in q.interiors]
                verts = np.concatenate(rings).astype(np.float64)
                ends = np.cumsum([len(x) for x in rings]).astype(np.uint32)
                try: idx = earcut.triangulate_float64(verts, ends)
                except Exception: continue
                if len(idx): put(tiles[(tx, tz)], verts, idx)
for w in D['water']:
    for geo in w['g']: clip_poly(geo, lambda t, v, i: t['wa'].append((v, i)))
LK = {'park': 0, 'grass': 1, 'forest': 2, 'farm': 3, 'wet': 4, 'sand': 5, 'runway': 6, 'taxiway': 6, 'apron': 7}
for l in D['land']:
    k = LK.get(l['k'])
    if k is None: continue
    for geo in l['g']: clip_poly(geo, lambda t, v, i, k=k: t['la'][k].append((v, i)))
print('areas done', flush=True)

# ---------------- write
def q(v, o): return int(round((v - o) * 10))
index = []
for (tx, tz), t in tiles.items():
    ox, oz = tx * TILE, tz * TILE
    J = {}
    if t['b']:
        n, p, h, m, k, nm = [], [], [], [], [], []
        for pts, hh, mh, kk, ni in t['b']:
            n.append(len(pts)); h.append(int(round(hh * 10))); m.append(int(round(mh * 10))); k.append(kk); nm.append(ni)
            for x, z in pts: p += [q(x, ox), q(z, oz)]
        J['b'] = {'n': n, 'p': p, 'h': h, 'm': m, 'k': k, 'nm': nm}
    def lines(L, fields):
        n, p = [], []; cols = {f: [] for f in fields}
        for item in L:
            c = item[0]; n.append(len(c))
            for x, z in c: p += [q(x, ox), q(z, oz)]
            for f, v in zip(fields, item[1:]): cols[f].append(int(round(v * 10)) if f == 'w' else int(v))
        return dict(n=n, p=p, **cols)
    if t['r']: J['r'] = lines(t['r'], ['k', 'w', 'f', 'l', 'nm', 'id'])
    if t['rl']: J['rl'] = lines(t['rl'], ['k', 'f', 'l', 'nm'])
    if t['wl']: J['wl'] = lines(t['wl'], ['w', 'nm'])
    def tris(L):
        v, i = [], []
        for verts, idx in L:
            base = len(v) // 2
            for x, z in verts: v += [q(x, ox), q(z, oz)]
            i += [int(a) + base for a in idx]
        return {'v': v, 'i': i}
    if t['wa']: J['wa'] = tris(t['wa'])
    if t['la']: J['la'] = {str(k): tris(L) for k, L in t['la'].items()}
    if t['nm']: J['names'] = [s for s, _ in sorted(t['nm'].items(), key=lambda kv: kv[1])]
    if not J: continue
    raw = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode()
    with gzip.open(os.path.join(out, 't', f'{tx}_{tz}.json.gz'), 'wb', compresslevel=9) as f: f.write(raw)
    index.append([tx, tz, len(t['b']), len(t['r'])])
places = json.load(open(places_path)) if os.path.exists(places_path) else []
json.dump({'v': 1, 'tile': TILE, 'origin': D['origin'], 'bbox': D['bbox'], 'tiles': sorted(index), 'places': places,
           'credit': '© OpenStreetMap contributors (ODbL)'}, open(os.path.join(out, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('tiles', len(index), 'written')
