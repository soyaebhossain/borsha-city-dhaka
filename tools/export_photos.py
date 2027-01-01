"""Copies the reference photos used by the photo spots into the game as small WebP files.
usage: python3 tools/export_photos.py <Picture folder> game/map/spots.json game/photos
Writes <n>.webp (960 px wide, for the card and album) and t<n>.webp (320 px thumbnail) for every photo listed in a
spot's "pics" (make_spots.py leaves out photos that carry another site's watermark)."""
import sys, os, json
from PIL import Image
SRC, SPOTS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
S = json.load(open(SPOTS))['spots']; ids = sorted({n for s in S for n in s.get('pics', [])})
tot = 0
for n in ids:
    im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
    for name, w, q in ((f'{n}.webp', 960, 72), (f't{n}.webp', 320, 62)):
        c = im.copy(); c.thumbnail((w, w * 2)); c.save(os.path.join(OUT, name), 'WEBP', quality=q, method=6); tot += os.path.getsize(os.path.join(OUT, name))
print(len(ids), 'photos', round(tot / 1e6, 2), 'MB')
