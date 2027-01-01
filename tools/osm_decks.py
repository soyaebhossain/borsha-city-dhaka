"""Elevated roads (flyovers, expressways) for the real-Dhaka map -> decks.json the game drives on.
usage: python3 tools/osm_decks.py dhaka.pkl.gz game/map/decks.json
A road is elevated when OSM tags it bridge + layer >= 1 and it is not over water (river bridges stay at ground level).
Consecutive elevated ways are chained; each chain ramps down to 0 m where it meets a ground road and stays up where it
joins another elevated chain."""
import sys, gzip, pickle, json, math
from collections import defaultdict
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
D = pickle.load(gzip.open(sys.argv[1], 'rb'))
key = lambda p: (round(p[0], 1), round(p[1], 1))
# water polygons for the "is this a river bridge?" test
polys = []
for w in D['water']:
    for o, inn in w['g']:
        try:
            p = Polygon(o, inn)
            if p.is_valid and p.area > 50: polys.append(p)
        except Exception: pass
tree = STRtree(polys)
def over_water(g):
    ls = LineString(g); pts = [ls.interpolate(f, normalized=True) for f in (.25, .5, .75)]
    hit = 0
    for pt in pts:
        for i in tree.query(pt):
            if polys[i].contains(pt): hit += 1; break
    return hit >= 2
RW = {'motorway': 11, 'trunk': 10, 'primary': 9, 'secondary': 8, 'tertiary': 7.5}
elev, ground_nodes = [], set()
for r in D['roads']:
    base = r['k'].replace('_link', '')
    if r['bridge'] and r['layer'] >= 1 and base in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service') and not over_water(r['g']):
        w = RW.get(base, 7) * (.75 if r['k'].endswith('_link') else 1)
        if r['lanes'] and 1 <= r['lanes'] <= 8: w = max(w * .7, r['lanes'] * 3.4 + 1.2)
        elev.append(dict(g=r['g'], id=r['id'], layer=r['layer'], w=w, name=r['bn'] or r['name'], k=base, oneway=r['oneway']))
    else:
        for p in r['g']: ground_nodes.add(key(p))
print('elevated ways', len(elev))
# chain elevated ways through nodes where exactly two of them meet
ends = defaultdict(list)
for i, e in enumerate(elev):
    ends[key(e['g'][0])].append((i, 0)); ends[key(e['g'][-1])].append((i, 1))
used = [False] * len(elev); chains = []
def walk(i, at_end):
    """extend a chain from way i leaving through its end `at_end` (0 start, 1 end)"""
    seq = []
    while True:
        e = elev[i]; node = key(e['g'][-1] if at_end else e['g'][0]); nxt = [x for x in ends[node] if x[0] != i]
        if len(ends[node]) != 2 or not nxt or used[nxt[0][0]] or elev[nxt[0][0]]['layer'] != e['layer']: return seq, node
        j, je = nxt[0]; used[j] = True; seq.append((j, je)); i, at_end = j, 1 - je
for i in range(len(elev)):
    if used[i]: continue
    used[i] = True
    fw, n1 = walk(i, 1); bw, n0 = walk(i, 0)
    # assemble points: backward part reversed, then i, then forward
    pts = []
    def add(g):
        for p in g:
            if not pts or key(pts[-1]) != key(p): pts.append(tuple(p))
    for j, je in reversed(bw): add(elev[j]['g'] if je == 1 else elev[j]['g'][::-1])
    add(elev[i]['g'])
    for j, je in fw: add(elev[j]['g'] if je == 0 else elev[j]['g'][::-1])
    ids = [elev[i]['id']] + [elev[j]['id'] for j, _ in fw + bw]
    e = elev[i]
    chains.append(dict(pts=pts, ids=ids, layer=e['layer'], w=e['w'], name=e['name'], k=e['k'], oneway=e['oneway'], n0=n0, n1=n1))
# heights: ramps to 0 m where a chain meets the ground; where chains meet in the air they share the higher deck height
Hc = lambda c: 7.0 if c['layer'] <= 1 else 13.0
nodeH = defaultdict(float)
for c in chains:
    for n in (c['n0'], c['n1']): nodeH[n] = max(nodeH[n], Hc(c))
def grounded(node): return node in ground_nodes or len(ends[node]) <= 1
out = []
sm = lambda t: (lambda u: u * u * (3 - 2 * u))(min(1.0, max(0.0, t)))
for c in chains:
    ls = LineString(c['pts']); L = ls.length
    if L < 25: continue
    H = Hc(c); g0, g1 = grounded(c['n0']), grounded(c['n1'])
    e0 = 0.0 if g0 else nodeH[c['n0']]; e1 = 0.0 if g1 else nodeH[c['n1']]
    R = 85 if max(H, e0, e1) < 10 else 125
    R = min(R, L / 2)
    S, s = [], 0.0
    while s <= L + .01:
        p = ls.interpolate(min(s, L)); y = H + (e0 - H) * (1 - sm(s / R)) + (e1 - H) * (1 - sm((L - s) / R))
        S.append([round(p.x, 2), round(p.y, 2), round(max(0.0, y), 2)]); s += 6
    out.append(dict(n=c['name'] or '', k=c['k'], W=round(c['w'], 1), H=H, one=bool(c['oneway']), g=[int(g0), int(g1)], ids=c['ids'], p=S))
json.dump({'v': 1, 'decks': out}, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print('decks', len(out), 'km', round(sum((len(d['p']) - 1) * 6 for d in out) / 1000, 1))
for d in sorted(out, key=lambda d: -len(d['p']))[:12]: print(' ', d['n'], d['k'], len(d['p']) * 6, 'm H', d['H'], 'ends', d['g'])
