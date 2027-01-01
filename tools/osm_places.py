"""Place names (suburbs, neighbourhoods, towns) inside Greater Dhaka -> JSON list [name_bn, name_en, kind, x, z].
usage: python3 tools/osm_places.py bangladesh.osm.pbf places.json"""
import osmium, sys, json, math
W, S, E, N = 90.20, 23.55, 90.78, 24.12; LAT0, LON0 = 23.80, 90.40
KX = 111320.0 * math.cos(math.radians(LAT0)); KZ = 110574.0
RANK = {'city': 0, 'town': 1, 'suburb': 2, 'quarter': 3, 'neighbourhood': 4, 'village': 5}
out = []
class H(osmium.SimpleHandler):
    def node(s, n):
        p = n.tags.get('place')
        if p not in RANK: return
        lo, la = n.location.lon, n.location.lat
        if not (W <= lo <= E and S <= la <= N): return
        en = n.tags.get('name:en') or n.tags.get('name'); bn = n.tags.get('name:bn') or n.tags.get('name')
        if not en and not bn: return
        out.append([bn, en, RANK[p], round((lo - LON0) * KX, 1), round(-(la - LAT0) * KZ, 1)])
H().apply_file(sys.argv[1])
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
print('places', len(out))
