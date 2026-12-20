# 일본 현 지도(js/jpmap.js) 만들기 — 국토수치정보(행정구역, 국토교통성) 바탕 현 경계 TopoJSON → SVG 경로
# 경계 공유(topology) 단순화라 옆 현과 선이 딱 맞음(예전 Natural Earth 현마다 따로 단순화 → 가시 · 겹선 · 홈)
# 쓰는 법:
#   curl -LO https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/topojson/s0010/prefectures.json
#   npx mapshaper -i prefectures.json -filter-islands min-area=2km2 remove-empty -simplify interval=800 keep-shapes -o format=geojson precision=0.0001 pref.json
#   python3 tools/jpmap-gen.py pref.json > map.json   (→ js/jpmap.js 의 JPMAP 값)
import math, json, sys
G = json.load(open(sys.argv[1], encoding="utf-8"))
K = 40; C = math.cos(math.radians(37)); LON0 = 128.3; LAT0 = 45.7
def proj(lon, lat): return ((lon - LON0) * K * C, (LAT0 - lat) * K)
def area(p): return abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2
OKI = (470, -215)  # 오키나와 본섬을 오른쪽 아래 빈 바다로
out = {}; bb = [1e9, 1e9, -1e9, -1e9]; okb = [1e9, 1e9, -1e9, -1e9]
for ft in G["features"]:
    name = ft["properties"]["N03_001"]
    key = name.rstrip("県"); key = key[:-1] if key.endswith(("府", "都")) else key
    g = ft["geometry"]; polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    rings = []
    for poly in polys:
        ll = poly[0]  # 바깥 고리만(현 경계엔 구멍 없음)
        clat = sum(p[1] for p in ll) / len(ll); clon = sum(p[0] for p in ll) / len(ll)
        if key == "東京" and clat < 34.5: continue       # 이즈 · 오가사와라 제도
        if key == "鹿児島" and clat < 30.2: continue     # 아마미
        if key == "沖縄" and (clon < 127.5 or clon > 129): continue
        if key == "北海道" and clon > 145.6: continue    # 지도 칸 밖 동쪽 섬
        oki = key == "沖縄"
        pts = [proj(lon, lat) for lon, lat in ll]
        if oki: pts = [(x + OKI[0], y + OKI[1]) for x, y in pts]
        if pts[0] == pts[-1]: pts = pts[:-1]
        if len(pts) < 4 or area(pts) < (1.5 if oki else 5): continue
        rings.append(pts)
        for x, y in pts:
            bb[0] = min(bb[0], x); bb[1] = min(bb[1], y); bb[2] = max(bb[2], x); bb[3] = max(bb[3], y)
            if oki: okb[0] = min(okb[0], x); okb[1] = min(okb[1], y); okb[2] = max(okb[2], x); okb[3] = max(okb[3], y)
    out[key] = rings
pad = 6; ox, oy = bb[0] - pad, bb[1] - pad; W = bb[2] - bb[0] + 2 * pad; H = bb[3] - bb[1] + 2 * pad
def cen(p):
    A = cx = cy = 0
    for i in range(len(p)):
        x0, y0 = p[i - 1]; x1, y1 = p[i]; c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    return (cx / (3 * A), cy / (3 * A)) if A else p[0]
def r1(v): return round(v, 1)
def num(v):
    t = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if t in ("", "-0") else t.replace("0.", ".", 1) if t.startswith(("0.", "-0.")) else t
res = {}; bx = {}; lc = {}
for k, rings in out.items():
    allp = [q for ring in rings for q in ring]
    bx[k] = [r1(min(x for x, y in allp) - ox), r1(min(y for x, y in allp) - oy), r1(max(x for x, y in allp) - ox), r1(max(y for x, y in allp) - oy)]
    c = cen(max(rings, key=area)); lc[k] = [r1(c[0] - ox), r1(c[1] - oy)]
    s = ""
    for ring in rings:
        pts = []
        for x, y in ring:
            q = (r1(x - ox), r1(y - oy))
            if not pts or pts[-1] != q: pts.append(q)
        # 상대 좌표(l)로 줄여 씀
        s += f"M{pts[0][0]:g} {pts[0][1]:g}l" + " ".join(f"{num(b[0] - a[0])} {num(b[1] - a[1])}" for a, b in zip(pts, pts[1:])) + "z"
    res[k] = s
box = [434, 486, 66, 92]  # 오키나와 칸(예전 그대로)
print(json.dumps({"w": round(W), "h": round(H), "box": box, "b": bx, "c": lc, "p": res}, ensure_ascii=False, separators=(",", ":")))
