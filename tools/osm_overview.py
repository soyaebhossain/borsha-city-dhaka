"""Big-map image and GPS road graph for the real-Dhaka map.
usage: python3 tools/osm_overview.py dhaka.pkl.gz game/map
writes overview.webp (30 m per pixel) + overview.json (its extent) and gps.json (road graph for route finding)."""
import sys, gzip, pickle, json, os, math
from collections import defaultdict
from PIL import Image, ImageDraw
D = pickle.load(gzip.open(sys.argv[1], 'rb')); OUT = sys.argv[2]
deck_ids = set()
try:
    for d in json.load(open(os.path.join(OUT, 'decks.json')))['decks']: deck_ids.update(d['ids'])
except Exception: pass
# extent from the data
xs, zs = [], []
for r in D['roads']:
    for x, z in r['g'][::4]: xs.append(x); zs.append(z)
X0, X1, Z0, Z1 = math.floor(min(xs) / 100) * 100, math.ceil(max(xs) / 100) * 100, math.floor(min(zs) / 100) * 100, math.ceil(max(zs) / 100) * 100
MPP = 30.0; W, H = int((X1 - X0) / MPP), int((Z1 - Z0) / MPP)
img = Image.new('RGB', (W, H), (35, 40, 46)); g = ImageDraw.Draw(img)
P = lambda x, z: ((x - X0) / MPP, (z - Z0) / MPP)
LC = {'park': (52, 78, 50), 'grass': (52, 78, 50), 'forest': (44, 70, 44), 'farm': (58, 72, 48), 'wet': (48, 66, 62), 'sand': (92, 86, 66), 'runway': (70, 72, 76), 'taxiway': (70, 72, 76), 'apron': (62, 64, 68)}
for l in D['land']:
    for o, inn in l['g']:
        if len(o) > 2: g.polygon([P(*p) for p in o], fill=LC.get(l['k'], (52, 78, 50)))
for w in D['water']:
    for o, inn in w['g']:
        if len(o) > 2: g.polygon([P(*p) for p in o], fill=(44, 98, 140))
        for i in inn:
            if len(i) > 2: g.polygon([P(*p) for p in i], fill=(35, 40, 46))
for w in D['waterlines']:
    if w['k'] in ('river', 'canal'): g.line([P(*p) for p in w['g']], fill=(44, 98, 140), width=max(1, int((w['w'] or 8) / MPP)))
for b in D['buildings']:
    o = b['g'][0][0]
    if len(o) > 2: g.polygon([P(*p) for p in o], fill=(70, 74, 80))
ORDER = ['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']
ST = {'motorway': ((255, 170, 60), 3), 'trunk': ((255, 196, 100), 3), 'primary': ((255, 236, 170), 2), 'secondary': ((236, 236, 236), 1), 'tertiary': ((200, 200, 200), 2), 'unclassified': ((160, 160, 160), 1), 'residential': ((150, 150, 150), 1)}
for k in ORDER:
    for r in D['roads']:
        if r['k'].replace('_link', '') == k: c, w = ST[k]; g.line([P(*p) for p in r['g']], fill=c, width=w)
for r in D['rails']:
    g.line([P(*p) for p in r['g']], fill=(176, 123, 224) if r['k'] in ('subway', 'light_rail') else (120, 110, 100), width=2)
img.save(os.path.join(OUT, 'overview.webp'), 'WEBP', quality=72, method=6)
json.dump({'x0': X0, 'z0': Z0, 'x1': X0 + W * MPP, 'z1': Z0 + H * MPP, 'w': W, 'h': H, 'mpp': MPP}, open(os.path.join(OUT, 'overview.json'), 'w'))
print('overview', W, 'x', H, os.path.getsize(os.path.join(OUT, 'overview.webp')) // 1024, 'KB')

# ---------------- GPS graph: drivable roads (flyovers excluded: they are entered from their ramps)
KS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road'}
use = [r for r in D['roads'] if r['k'].replace('_link', '') in KS and r['id'] not in deck_ids]
key = lambda p: (round(p[0], 1), round(p[1], 1))
cnt = defaultdict(int)
for r in use:
    for i, p in enumerate(r['g']): cnt[key(p)] += 2 if i in (0, len(r['g']) - 1) else 1
nid = {}; nodes = []
def node(p):
    k = key(p)
    if k not in nid: nid[k] = len(nodes); nodes.append((int(round(p[0])), int(round(p[1]))))
    return nid[k]
edges = []   # a, b, length(m), class, polyline (flattened ints, without the two end nodes)
RANK = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'unclassified': 5, 'residential': 6, 'living_street': 7, 'road': 6}
for r in use:
    g = r['g']; a = node(g[0]); poly = []; L = 0.0; k = RANK[r['k'].replace('_link', '')]
    for i in range(1, len(g)):
        L += math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1])
        if i == len(g) - 1 or cnt[key(g[i])] >= 2:
            b = node(g[i]); edges.append([a, b, int(round(L)), k, poly]); a = b; poly = []; L = 0.0
        else: poly += [int(round(g[i][0])), int(round(g[i][1]))]
flat = {'n': [c for xy in nodes for c in xy], 'e': [[e[0], e[1], e[2], e[3]] + ([e[4]] if e[4] else []) for e in edges]}
raw = json.dumps(flat, separators=(',', ':')).encode()
with gzip.open(os.path.join(OUT, 'gps.json.gz'), 'wb', compresslevel=9) as f: f.write(raw)
print('gps nodes', len(nodes), 'edges', len(edges), 'gz KB', os.path.getsize(os.path.join(OUT, 'gps.json.gz')) // 1024)
