# বর্ষা সিটি: ঢাকা 🌧️🛺

বৃহত্তর ঢাকায় সেট করা GTA-ধাঁচের ওপেন-ওয়ার্ল্ড গেম, যা ব্রাউজারে (মোবাইল + পিসি) আর অ্যান্ড্রয়েড অ্যাপে চলে।
স্পোর্টস কারের বদলে সিএনজি-লেগুনা, পুলিশ চেজের বদলে উত্তরার জ্যাম, আর মূল মিশন: বৃষ্টির দিনে খোলা ম্যানহোলে না পড়ে বেঁচে থাকা।

> A GTA-style open-world browser game set in Greater Dhaka, built with three.js. Runs on mobile and desktop browsers, offline as a single HTML file, and as an Android APK.

## খেলো
### ▶️ ফ্রি খেলো: **https://borsha-city-dhaka.vercel.app**
লিংকে ক্লিক করলেই মোবাইল বা পিসির ব্রাউজারে চালু হয়, ডাউনলোড বা লগইন লাগে না। `main` ব্রাঞ্চে push করলে Vercel নিজে থেকেই সাইট আপডেট করে।

### 🗺️ আসল ঢাকা (বেটা): **https://borsha-city-dhaka.vercel.app/?map=real**
OpenStreetMap-এর আসল রাস্তা, ১৫ লাখের বেশি বিল্ডিং (আসল আকার আর তলা), নদী-লেক-পার্ক আর রেললাইন দিয়ে পুরো বৃহত্তর ঢাকা (সাভার থেকে নরসিংদী, গাজীপুর থেকে মুন্সিগঞ্জ)। ১ কিমি টাইলে ভাগ করা, তাই মোবাইলেও চলে — শুধু আশেপাশের অংশ লোড হয়। হোম স্ক্রিনের বাটন দিয়ে ক্লাসিক আর আসল ম্যাপের মধ্যে বদলানো যায়।

- **উড়ালসড়ক:** OSM-এর ১,০৩২টা ফ্লাইওভার/ওভারপাস/এক্সপ্রেসওয়ে অংশ (প্রায় ১৭৮ কিমি) — র‍্যাম্প দিয়ে গাড়ি নিয়ে ওঠা যায়, পিলারসহ
- **GPS:** বড় ম্যাপে (`M`) যেকোনো জায়গায় ট্যাপ করলে আসল রাস্তা ধরে বেগুনি রুট; রাস্তা ভুল করলে নিজে থেকে নতুন রুট
- **মিশন:** কারওয়ান বাজার, সংসদ ভবন, হাতিরঝিল, শাপলা চত্বর, বৃষ্টিতে পুরান ঢাকা (আহসান মঞ্জিল), গুলশান-১
- **পথচারী** ফুটপাত ধরে হাঁটে; বৃষ্টিতে রাস্তায় **খোলা ম্যানহোল**; আসল এলাকার নাম HUD-এ

- **অনলাইন (বিকল্প):** https://claude.ai/artifact/KU2QG4GQVf5466rt6BeGjC
- **অফলাইন:** `dist/borsha-city-dhaka.html` নামিয়ে ব্রাউজারে খোলো (ইন্টারনেট লাগে না)
- **অ্যান্ড্রয়েড:** `dist/borsha-city-dhaka.apk` (Android 7+, আপডেট করা Android System WebView লাগবে)
- **লোকাল সার্ভার:** `cd game && python3 -m http.server 8765` → http://localhost:8765

## যা যা আছে
- তিন নায়ক: রাফি (সিএনজি চালক), মিতু (ফুড ডেলিভারি), জামাল চাচা (লেগুনা স্ট্যান্ড)
- বৃহত্তর ঢাকার ম্যাপ: কেরানীগঞ্জ থেকে গাজীপুর, নারায়ণগঞ্জ থেকে নরসিংদী; ইনার রিং রোড
- উড়ালসড়ক: ঢাকা এলিভেটেড এক্সপ্রেসওয়ে, ঢাকা–আশুলিয়া এলিভেটেড, ৭টা ফ্লাইওভার, ৫টা ওভারপাস (গাড়ি নিয়ে ওঠা যায়)
- মেট্রো: MRT-6 (উড়াল, চালু), MRT-1 ও MRT-5 (পাতাল + উড়াল অংশ, নির্মাণাধীন), MRT-2/4 পরিকল্পিত (ম্যাপে)
- বস ফাইট "ঢাকনা সিন্ডিকেট", ছিনতাই, মারামারি, অস্ত্র, হেলিকপ্টার/প্লেন, ওয়ান্টেড লেভেল
- বৃষ্টি, বন্যা, খোলা ম্যানহোল, দিন-রাত
- সেভ, XP-লেভেল, কয়েন, অর্জন, দৈনিক চ্যালেঞ্জ, কঠিনতা, কী-রিম্যাপ, বাংলা ভয়েস
- গ্রাফিক্স স্টাইল (সেটিংস → গ্রাফিক্স):
  - **বেসিক** — আগের হালকা লুক, দুর্বল ফোনের জন্য
  - **রিয়েল** (মোবাইলের ডিফল্ট) — চলন্ত মেঘসহ আকাশ, আকাশের আলো থেকে পরিবেশের আলো (IBL), উচ্চতা অনুযায়ী কুয়াশা আর সূর্যের আভা, দেয়াল-জানালার নরমাল/রাফনেস ম্যাপ, পানির ঢেউ, ভেজা রাস্তা আর খানাখন্দে বৃষ্টির ফোঁটা, মাটির কাছে ছায়া (AO), বৃষ্টির ছিটা আর চাকার পানি, ফিল্মি কালার গ্রেড
  - **আল্ট্রা** (পিসির ডিফল্ট) — সাথে পানি আর ভেজা রাস্তায় আসল প্রতিফলন, SSAO, সূর্যের রশ্মি (গড রে), ব্লুম, দ্রুত গাড়িতে মোশন ব্লার, ভিনিয়েট-গ্রেইন, ৪K শ্যাডো; FPS কমে গেলে নিজে থেকেই হালকা হয়

## কন্ট্রোল (পিসি)
`W A S D` চালানো/হাঁটা · `Shift` দৌড় · `Space` ব্রেক · `F` গাড়িতে ওঠা/নামা · `J`/ক্লিক ঘুষি-গুলি · `G` ছিনতাই · `Q` অস্ত্র · `H` হর্ন · `M` ম্যাপ · `Tab` নায়ক বদল · `Esc` বিরতি
(সেটিংস → কন্ট্রোল থেকে কী বদলানো যায়। মোবাইলে টাচ জয়স্টিক।)

## ফোল্ডার
| ফোল্ডার | কী আছে |
|---|---|
| `game/` | খেলার ওয়েব ভার্সন (index.html + three.js + ফন্ট) — এটাই অনলাইনে চলে |
| `src/base/` | মূল ইঞ্জিন (v7) |
| `src/upgrade/` | আপগ্রেড: মেনু/সেভ/সেটিংস (`meta.js`), বস ফাইট (`boss.js`), উড়ালসড়ক ও মেট্রো (`infra.js`), রিয়েল গ্রাফিক্স (`real.js`), আসল ঢাকার ম্যাপ (`realmap.js`), UI, আর `patch.py` যা এগুলো জুড়ে `game/index.html` বানায় |
| `game/map/` | আসল ঢাকার ম্যাপ (OpenStreetMap থেকে তৈরি): টাইল `index.json` + `t/*.json.gz`, উড়ালসড়ক `decks.json`, GPS রাস্তার গ্রাফ `gps.json.gz`, বড় ম্যাপ `overview.webp/json` |
| `tools/` | `build_single.py` (অফলাইন এক-ফাইল), `build_apk.sh` (APK), `osm_extract.py` / `osm_places.py` / `osm_tiles.py` / `osm_decks.py` / `osm_overview.py` (ম্যাপ পাইপলাইন) |
| `android/` | WebView অ্যাপ: বাংলা TTS, ব্যাক বাটন, ব্যাকআপ সেভ |
| `dist/` | তৈরি করা ফাইল: অফলাইন HTML ও APK |
| `tests/` | Playwright QA স্ক্রিপ্ট (মেনু, সেভ, মোবাইল, বস, উড়ালসড়ক, আসল ম্যাপ) |

## বিল্ড
```bash
python3 src/upgrade/patch.py        # src → game/index.html
python3 tools/build_single.py       # game/ → dist/borsha-city-dhaka.html
KS_PASS=yourpassword tools/build_apk.sh   # dist html → dist/borsha-city-dhaka.apk
```
APK আপডেট বসাতে হলে প্রতিবার একই keystore দিয়ে সাইন করতে হবে। keystore কখনো রিপোতে রাখবে না।

আসল ঢাকার ম্যাপ নতুন করে বানাতে (ম্যাপ আপডেট হলে):
```bash
pip install osmium shapely mapbox-earcut
# https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf নামাও
python3 tools/osm_extract.py bangladesh-latest.osm.pbf dhaka.pkl.gz
python3 tools/osm_places.py  bangladesh-latest.osm.pbf places.json
python3 tools/osm_tiles.py   dhaka.pkl.gz places.json game/map
python3 tools/osm_decks.py   dhaka.pkl.gz game/map/decks.json
python3 tools/osm_overview.py dhaka.pkl.gz game/map
```
অফলাইন এক-ফাইল ভার্সনে আসল ম্যাপ থাকে না (টাইলগুলো অনলাইন থেকে আসে); তখন ক্লাসিক ম্যাপ চলে।

## ক্রেডিট ও লাইসেন্স
- [three.js](https://threejs.org) — MIT License
- আসল ঢাকার ম্যাপ ডেটা: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors — [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) (`game/map/` একটি Produced Work/Derivative Database; টাইলগুলোও ODbL-এর অধীনে)
- ফন্ট: Hind Siliguri, Baloo Da 2 ([Fontsource](https://fontsource.org)) — SIL Open Font License 1.1
- সব চরিত্র, কোম্পানি ও বাসের নাম কাল্পনিক/প্যারোডি। এটি একটি ফ্যান-মেড প্যারোডি গেম; Rockstar Games বা GTA-এর সাথে কোনো সম্পর্ক নেই এবং তাদের কোনো অ্যাসেট এতে ব্যবহার করা হয়নি।
