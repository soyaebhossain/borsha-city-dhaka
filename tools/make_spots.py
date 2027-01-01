"""Builds game/map/spots.json: the reference photos' scenes ("ছবির জায়গা"), each placed at the real place it shows.
The list below is the hand-edited source (place, photos, weather/time, scene kits); this script only adds exact
geometry from OpenStreetMap: Hatirjheel bridge centre-lines and lake-shore camera points.
usage: python3 tools/make_spots.py dhaka.pkl.gz game/map/spots.json
Spot fields: id, name, area (real neighbourhood), bp (blueprint district), x, z (local metres, north = -z),
photos (reference photo numbers), look [rain, cloud, water, hour], cam {t: street|elev|aerial|fixed, ...}, kits [[kind, params]]."""
import sys, json, pickle, gzip, math
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, nearest_points

D = pickle.load(gzip.open(sys.argv[1], 'rb'))
OUT = sys.argv[2]

def lakes_in(bb):
    B = box(*bb); ps = []
    for w in D['water']:
        for o, inn in w['g']:
            try: P = Polygon(o, inn).buffer(0)
            except Exception: continue
            if P.area > 2000 and P.intersects(B): ps.append(P)
    return unary_union(ps)

HJ = lakes_in((-200, 2800, 2700, 5400))
GL = lakes_in((740, -40, 1500, 2170))

def bridge(names_at, r=40):
    """centre-line + width of the bridge carriageways whose middle is within r of the given point"""
    x0, z0 = names_at; ways = []
    for rd in D['roads']:
        if not rd['bridge'] or rd['k'] in ('footway', 'pedestrian', 'path', 'steps', 'cycleway'): continue
        L = LineString(rd['g'])
        if L.length < 25: continue
        c = L.interpolate(.5, normalized=True)
        if math.hypot(c.x - x0, c.y - z0) < r and L.intersection(HJ).length > 15: ways.append(L)
    if not ways: raise SystemExit(f'no bridge at {names_at}')
    main = max(ways, key=lambda L: L.length); n = 14; pts = []; gap = 0
    for i in range(n + 1):
        p = main.interpolate(i / n, normalized=True); q = p
        others = [L for L in ways if L is not main]
        if others:
            o = min(others, key=lambda L: L.distance(p)); q = nearest_points(p, o)[1]
            if p.distance(q) > 25: q = p
        gap = max(gap, p.distance(q)); pts.append([round((p.x + q.x) / 2, 1), round((p.y + q.y) / 2, 1)])
    return pts, round(gap + 8, 1)

def shore_cam(pts, dist, y, look_y, water_fg=True, lake=HJ, aerial_back=0):
    """camera across the water from a bridge: perpendicular to it, on the side that is land at `dist`"""
    (ax, az), (bx, bz) = pts[0], pts[-1]; cx, cz = pts[len(pts) // 2]
    L = math.hypot(bx - ax, bz - az); tx, tz = (bx - ax) / L, (bz - az) / L; px, pz = -tz, tx
    best = None
    for sgn in (1, -1):
        X, Z = cx + px * sgn * dist + tx * aerial_back, cz + pz * sgn * dist + tz * aerial_back
        land = not lake.contains(Point(X, Z)); mid = lake.contains(Point(cx + px * sgn * dist * .5, cz + pz * sgn * dist * .5))
        score = (land or not water_fg) + mid
        if best is None or score > best[0]: best = (score, X, Z)
    return dict(t='fixed', p=[round(best[1]), round(y, 1), round(best[2])], l=[round(cx), round(look_y, 1), round(cz)])

def lake_cam(target, lake, dist, y, look_y):
    """camera out on the lake, looking back at the shore point nearest to target"""
    s = nearest_points(lake.boundary, Point(*target))[0]; c = lake.centroid
    dx, dz = c.x - s.x, c.y - s.y; l = math.hypot(dx, dz)
    X, Z = s.x + dx / l * dist, s.y + dz / l * dist
    return dict(t='fixed', p=[round(X), y, round(Z)], l=[round(s.x), look_y, round(s.y)]), [round(s.x), round(s.y)]

madhu, madhu_w = bridge((932, 4325)); mid, mid_w = bridge((1321, 3555)); ram, ram_w = bridge((2287, 3468)); fdc, fdc_w = bridge((292, 5111))
gl_cam, gl_shore = lake_cam((1395, 583), GL, 230, 7, 18)
lamps_hj = ['lamps', dict(r=260, col='#f4efe2', step=26)]

S = [
 dict(id='hj_madhubag', name='হাতিরঝিল · মধুবাগ সেতু', area='হাতিরঝিল', bp='হাতিরঝিল', x=madhu[7][0], z=madhu[7][1], photos=[17, 50, 54],
      desc='রাতে নীল-বেগুনি আলো জ্বলা তিন খিলানের সেতু, লেকের পানিতে আলোর ছায়া', look=[0, .25, 0, 20.6],
      cam=shore_cam(madhu, 170, 5, 6), kits=[['arches', dict(b=[dict(p=madhu, w=madhu_w, col='#3f6bff', col2='#c04dff', n=3)])], ['lakeLights', dict(r=300, cols=['#ffffff', '#ffd27a', '#7fb2ff'])], lamps_hj]),
 dict(id='hj_center', name='হাতিরঝিল · লেকের মাঝের সেতু', area='হাতিরঝিল', bp='হাতিরঝিল', x=mid[7][0], z=mid[7][1], photos=[32, 45],
      desc='ওপর থেকে দেখা লেক, সাদা খিলানের সেতু আর চারপাশে শহর', look=[0, .3, 0, 10.5],
      cam=shore_cam(mid, 320, 170, 0, water_fg=False, aerial_back=-120), kits=[['arches', dict(b=[dict(p=mid, w=mid_w, col='#ffd98a', n=3)])], ['lakeLights', dict(r=260, cols=['#ffffff', '#ffe2a0'])], lamps_hj]),
 dict(id='hj_rampura', name='হাতিরঝিল · রামপুরা সেতু', area='হাতিরঝিল', bp='হাতিরঝিল', x=ram[7][0], z=ram[7][1], photos=[21, 37, 60],
      desc='রাতের হাতিরঝিল — বাঁকা রাস্তা, লেকের ধারে সারি সারি বাতি, দূরে আলো জ্বলা সেতু', look=[0, .2, 0, 20.8],
      cam=shore_cam(ram, 230, 60, 0, water_fg=False), kits=[['arches', dict(b=[dict(p=ram, w=ram_w, col='#fff1c9', n=2), dict(p=fdc, w=fdc_w, col='#ff5fd2', n=2)])], ['lakeLights', dict(r=320, cols=['#ffffff', '#fff1c9', '#9cf7c6'])], lamps_hj]),
 dict(id='gulshan_lake', name='গুলশান লেক · রাতের আলো', area='গুলশান', bp='হাতিরঝিল', x=gl_shore[0], z=gl_shore[1], photos=[26],
      desc='লেকের ধারে উঁচু হোটেল, পানিতে সবুজ-লাল-নীল আলোর লম্বা ছায়া', look=[0, .3, 0, 20.4],
      cam=gl_cam, kits=[['lakeLights', dict(r=320, cols=['#35ff7a', '#ff4d6d', '#4da3ff', '#ffd23c', '#ffffff'])], ['lamps', dict(r=200)]]),
 dict(id='shantinagar', name='শান্তিনগর · জলাবদ্ধ রাস্তা', area='শান্তিনগর', bp='মগবাজার', x=1416, z=6627, photos=[15, 34],
      desc='বৃষ্টির পর হাঁটুপানি; রিকশা ঠেলে পার হচ্ছে মানুষ, দুই পাশে বাংলা সাইনবোর্ডের দোকান', look=[.6, .95, .6, 11],
      cam=dict(t='street', y=1.6), kits=[['flood', dict(r=230, d=.62)], ['shops', dict(r=120)], ['wires', dict(r=130)], ['jam', dict(types=['rickshaw', 'rickshaw', 'cng', 'rickshaw', 'bike'], n=10, L=60)]]),
 dict(id='moghbazar', name='মগবাজার মোড় · বৃষ্টির জ্যাম', area='মগবাজার', bp='মগবাজার', x=370, z=5650, photos=[64, 72],
      desc='ঝুম বৃষ্টিতে রাস্তায় স্রোত, বাস-গাড়ি-রিকশার লম্বা জ্যাম', look=[.9, 1, .45, 10],
      cam=dict(t='street', y=2.2), kits=[['flood', dict(r=180, d=.45)], ['jam', dict(types=['bus', 'car', 'bus', 'cng', 'car', 'rickshaw', 'microbus', 'bike'], n=24, L=90)], ['shops', dict(r=90)], ['wires', dict(r=100)]]),
 dict(id='khilgaon', name='খিলগাঁও তালতলা · হাসপাতালের সামনে', area='খিলগাঁও', bp='মগবাজার', x=2110, z=5640, photos=[22],
      desc='বৃষ্টিতে নকশা আঁকা রিকশার সারি, ছাতা মাথায় পথচারী', look=[.85, 1, .1, 11],
      cam=dict(t='street', y=1.5), kits=[['rickrow', dict(n=9)], ['shops', dict(r=90)], ['wires', dict(r=90)], ['flood', dict(r=120, d=.12)]]),
 dict(id='farmgate', name='ফার্মগেট · মেট্রোর নিচে বাসের ভিড়', area='ফার্মগেট', bp='গুলিস্তান', x=-1000, z=4690, photos=[1, 33],
      desc='ফুটওভারব্রিজ থেকে দেখা — বাস, সিএনজি আর মানুষের ভিড়, মাথার ওপর মেট্রো', look=[.35, .85, .03, 10],
      cam=dict(t='fixed', p=[-1011, 6.5, 4614], l=[-1000, 1, 4760]), kits=[['jam', dict(types=['bus', 'bus', 'cng', 'cng', 'bus', 'car', 'bike', 'minibus'], n=24, L=110)], ['shops', dict(r=110)], ['lamps', dict(r=160)]]),
 dict(id='kawranbazar', name='কারওয়ান বাজার · পানিতে সিএনজি', area='কারওয়ান বাজার', bp='মগবাজার', x=-710, z=5495, photos=[42, 23, 78],
      desc='কাঁচের অফিস বিল্ডিংয়ের সামনে ঘোলা পানিতে আটকে থাকা সিএনজি আর বাস', look=[.6, .95, .55, 12],
      cam=dict(t='street', y=1.3), kits=[['flood', dict(r=190, d=.55)], ['jam', dict(types=['cng', 'bus', 'car', 'rickshaw', 'cng'], n=12, L=70)], ['shops', dict(r=80)]]),
 dict(id='kazipara', name='কাজীপাড়া · মেট্রোর নিচে পানি', area='মিরপুর', bp='মগবাজার', x=-2790, z=240, photos=[38, 89],
      desc='মেট্রো স্টেশনের নিচে জলাবদ্ধ রোকেয়া সরণি, লাল দোতলা বাস আর রিকশা', look=[.5, .9, .5, 11],
      cam=dict(t='fixed', p=[-2772, 1.7, 300], l=[-2846, 8, 90]), kits=[['flood', dict(r=220, d=.5)], ['jam', dict(types=['dbus', 'bus', 'rickshaw', 'cng', 'rickshaw'], n=12, L=80)], ['shops', dict(r=100)]]),
 dict(id='shahbag', name='শাহবাগ · ফুলের মার্কেট', area='শাহবাগ', bp='মতিঝিল', x=-415, z=6944, photos=[52, 18, 30],
      desc='গাঁদা ফুলের মালা, লাল গোলাপের বালতি, পাশে রিকশাওয়ালাদের আড্ডা', look=[.0, .5, 0, 10],
      cam=dict(t='street', y=1.6), kits=[['flowers', dict(n=10)], ['rickrow', dict(n=6)], ['wires', dict(r=80)], ['lamps', dict(r=140)]]),
 dict(id='shapla', name='মতিঝিল · শাপলা চত্বর', area='মতিঝিল', bp='মতিঝিল', x=2203, z=8121, photos=[49, 53, 57, 82],
      desc='অফিসপাড়ার উঁচু টাওয়ারের মাঝে সাদা শাপলা ফুলের ভাস্কর্য, লাল দোতলা বাস', look=[0, .35, 0, 11],
      cam=dict(t='orbit', d=75, y=30, ly=7), kits=[['shapla', {}], ['jam', dict(types=['dbus', 'bus', 'car', 'dbus', 'cng', 'car'], n=14, L=90)], ['lamps', dict(r=200)]]),
 dict(id='gulistan', name='গুলিস্তান · বাস, রিকশা আর হকার', area='গুলিস্তান', bp='গুলিস্তান', x=1463, z=8505, photos=[14, 86, 88],
      desc='নীল ত্রিপলের হকার, রঙিন ছাতা, লাল দোতলা বাস আর রিকশার ঠাসা ভিড়', look=[.6, .95, .05, 11],
      cam=dict(t='street', y=3.2), kits=[['hawkers', dict(n=16)], ['jam', dict(types=['dbus', 'rickshaw', 'bus', 'rickshaw', 'cng', 'rickshaw', 'dbus'], n=24, L=90)], ['rickrow', dict(n=10)], ['wires', dict(r=100)]]),
 dict(id='shankhari', name='শাঁখারী বাজার · পুরান ঢাকার গলি', area='পুরান ঢাকা', bp='পুরান ঢাকা', x=825, z=9939, photos=[16, 20],
      desc='কারুকাজ করা পুরনো বাড়ি, গলির ওপর রঙিন কাগজের পতাকা আর জট পাকানো তার', look=[0, .4, 0, 11],
      cam=dict(t='street', y=1.6), maxK=10, kits=[['shops', dict(r=110, k=[3, 10])], ['wires', dict(r=120, k=[3, 10], dense=1)], ['festoon', dict(r=110, k=[3, 10])]]),
 dict(id='tantibazar', name='তাঁতীবাজার মোড় · রাতের ঝুম বৃষ্টি', area='পুরান ঢাকা', bp='পুরান ঢাকা', x=858, z=9464, photos=[65, 70, 74],
      desc='রাতে হলুদ সোডিয়াম বাতির নিচে হাঁটুপানি, ছাতা হাতে বাড়ি ফেরা', look=[1, 1, .35, 21.2],
      cam=dict(t='street', y=1.5), maxK=10, kits=[['flood', dict(r=160, d=.35)], ['shops', dict(r=100, k=[3, 10])], ['wires', dict(r=110, k=[3, 10], dense=1)], ['lamps', dict(r=130, col='#ffa53a', step=22)]]),
 dict(id='chawkbazar', name='চকবাজার · সরু গলি', area='পুরান ঢাকা', bp='পুরান ঢাকা', x=-464, z=9363, photos=[24, 59, 39],
      desc='শাটার নামানো দোকান, মাথার ওপর তারের জাল, বিকেলের ধুলোমাখা আলো', look=[0, .45, 0, 16.8],
      cam=dict(t='street', y=1.6), maxK=10, kits=[['shops', dict(r=100, k=[3, 10], closed=.45)], ['wires', dict(r=110, k=[3, 10], dense=1)], ['rickrow', dict(n=4)]]),
 dict(id='bangshal', name='বংশাল · গলিতে পানি', area='পুরান ঢাকা', bp='পুরান ঢাকা', x=675, z=9110, photos=[85, 19],
      desc='গলিতে জমে থাকা পানি ছিটিয়ে মোটরসাইকেল, ছাতা হাতে পথচারী', look=[.8, 1, .4, 11],
      cam=dict(t='street', y=1.2), maxK=10, kits=[['flood', dict(r=150, d=.4)], ['shops', dict(r=100, k=[3, 10])], ['wires', dict(r=100, k=[3, 10], dense=1)]]),
 dict(id='newmarket', name='নিউ মার্কেট · ভিড়ের রাস্তা', area='নিউ মার্কেট', bp='ধানমন্ডি', x=-1582, z=7273, photos=[48, 29],
      desc='দোকানের সারি, ফুটপাতে হকার, রিকশার ভিড় ঠেলে হাঁটা', look=[0, .5, 0, 12],
      cam=dict(t='street', y=1.6), kits=[['shops', dict(r=120)], ['hawkers', dict(n=8)], ['rickrow', dict(n=8)], ['wires', dict(r=110)]]),
 dict(id='sciencelab', name='সায়েন্স ল্যাব · মিরপুর রোডে পানি', area='ধানমন্ডি', bp='ধানমন্ডি', x=-1664, z=6808, photos=[25, 28, 61, 66, 69],
      desc='সড়ক বিভাজকের দুই পাশে থইথই পানি, অর্ধেক ডোবা গাড়ি আর বাস', look=[.8, 1, .6, 11],
      cam=dict(t='elev', y=7), kits=[['flood', dict(r=240, d=.6)], ['jam', dict(types=['car', 'bus', 'rickshaw', 'car', 'cng', 'bike'], n=16, L=100)], ['avenue', dict(r=150)], ['lamps', dict(r=180)]]),
 dict(id='dhanmondi', name='ধানমন্ডি · গাছে ঢাকা রাস্তা', area='ধানমন্ডি', bp='ধানমন্ডি', x=-2472, z=5710, photos=[58, 56],
      desc='বড় গাছের ছায়া, লতায় ঢাকা পুরনো বাড়ি, স্কুলের ছাত্রী আর রিকশা', look=[0, .6, 0, 10],
      cam=dict(t='street', y=1.6), kits=[['avenue', dict(r=170, dense=1)], ['wires', dict(r=100)], ['rickrow', dict(n=3)]]),
 dict(id='gulshan_ave', name='গুলশান এভিনিউ · চওড়া রাস্তা', area='গুলশান', bp='ধানমন্ডি', x=1717, z=1480, maxK=4, photos=[51, 90],
      desc='সাদা-কালো ডোরাকাটা ফুটপাতের কিনারা, সবুজ বিভাজক, সারি সারি গাছ', look=[0, .6, 0, 10.5],
      cam=dict(t='street', y=1.7), kits=[['avenue', dict(r=200, kerb=1)], ['lamps', dict(r=200, col='#f4efe2')]]),
]
# photos with a visible watermark of another site stay out of the game (only the owner's or licensed photos are shown)
WATERMARKED = {1, 21, 85}
for s in S: s['pics'] = [n for n in s['photos'] if n not in WATERMARKED]
json.dump(dict(v=1, note='ছবির জায়গা — each reference photo scene at its real place. Edit x/z/photos/look/kits freely.', spots=S),
          open(OUT, 'w'), ensure_ascii=False, indent=1)
print(len(S), 'spots; bridges', len(madhu), madhu_w, mid_w, ram_w, fdc_w, 'lake shore', gl_shore)
