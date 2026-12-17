# 일본 현 지도(js/jpmap.js) 만들기: Natural Earth 1:10m admin-1(퍼블릭 도메인) shapefile → 단순화한 SVG 경로
# 쓰는 법: pip install pyshp → ne_10m_admin_1_states_provinces 받아 /tmp/ne 에 풀기 → python3 tools/jpmap-gen.py > map.json
import shapefile, math, json, sys
r=shapefile.Reader("/tmp/ne/ne_10m_admin_1_states_provinces")
f=[x[0] for x in r.fields[1:]]
K=40; C=math.cos(math.radians(37)); LON0=128.3; LAT0=45.7
def proj(lon,lat): return ((lon-LON0)*K*C, (LAT0-lat)*K)
def dp(pts,eps):
    if len(pts)<3: return pts
    a,b=pts[0],pts[-1]; dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy) or 1e-9
    i,dm=0,0
    for j in range(1,len(pts)-1):
        p=pts[j]; d=abs(dy*(p[0]-a[0])-dx*(p[1]-a[1]))/L if (dx or dy) else math.hypot(p[0]-a[0],p[1]-a[1])
        if d>dm: i,dm=j,d
    if dm>eps: return dp(pts[:i+1],eps)[:-1]+dp(pts[i:],eps)
    return [a,b]
def area(p): return abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p))))/2
out={}; bb=[1e9,1e9,-1e9,-1e9]
for sr in r.iterShapeRecords():
    d=dict(zip(f,sr.record))
    if d['adm0_a3']!='JPN': continue
    key=d['name_ja'].rstrip('県'); key=key[:-1] if key.endswith(('府','都')) else key
    if key=='北海道': pass
    sh=sr.shape; parts=list(sh.parts)+[len(sh.points)]
    rings=[]
    for i in range(len(parts)-1):
        ll=sh.points[parts[i]:parts[i+1]]
        clat=sum(p[1] for p in ll)/len(ll); clon=sum(p[0] for p in ll)/len(ll)
        if key=='東京' and clat<34.5: continue
        if key=='鹿児島' and clat<30.2: continue
        if key=='沖縄' and (clon<127.5 or clon>129): continue
        oki = key=='沖縄'
        pts=[proj(lon,lat) for lon,lat in ll]
        if oki: pts=[(x+470, y-215) for x,y in pts]  # 오른쪽 아래 빈 바다로
        s=dp(pts,0.55)
        if len(s)<4 or area(s)<(1.5 if oki else 5): continue
        rings.append(s)
        for x,y in s: bb[0]=min(bb[0],x);bb[1]=min(bb[1],y);bb[2]=max(bb[2],x);bb[3]=max(bb[3],y)
    out[key]=rings
print(bb, file=sys.stderr)
pad=6; ox,oy=bb[0]-pad,bb[1]-pad; W=bb[2]-bb[0]+2*pad; H=bb[3]-bb[1]+2*pad
res={}; bx={}; lc={}
def cen(p):
    A=cx=cy=0
    for i in range(len(p)):
        x0,y0=p[i-1]; x1,y1=p[i]; c=x0*y1-x1*y0; A+=c; cx+=(x0+x1)*c; cy+=(y0+y1)*c
    return (cx/(3*A), cy/(3*A)) if A else p[0]
for k,rings in out.items():
    s=""
    allp=[q for ring in rings for q in ring]
    bx[k]=[round(min(x for x,y in allp)-ox,1),round(min(y for x,y in allp)-oy,1),round(max(x for x,y in allp)-ox,1),round(max(y for x,y in allp)-oy,1)]
    big=max(rings,key=area); c=cen(big); lc[k]=[round(c[0]-ox,1),round(c[1]-oy,1)]
    for ring in rings:
        pts=[(round(x-ox,1),round(y-oy,1)) for x,y in ring]
        s+="M"+"L".join(f"{x:g} {y:g}" for x,y in pts)+"Z"
    res[k]=s
print(json.dumps({"w":round(W),"h":round(H),"p":res,"b":bx,"c":lc},ensure_ascii=False,separators=(',',':')))
