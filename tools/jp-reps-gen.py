# 2026-12-18 옛날 연도 전국 대회 현 대표: 위키백과(ja) 출장교 목록 원문(action=raw)을 읽어 supabase/data/jp_reps.txt 로 만듦.
# 하루코 第63~72回(2011~2020) · 인터하이 平成26~29年度(2014~2017). 쓰는 법: 원문을 /tmp/jpw/h{回}.txt · ih{年}.txt 로 받은 뒤 python3 tools/jp-reps-gen.py
import re,sys,json
out=[]
for n in range(63,73):
  try: s=open(f'/tmp/jpw/h{n}.txt').read()
  except: continue
  g=None; cnt={'m':0,'w':0}; inlist=False
  for line in s.split('\n'):
    h=re.match(r'(=+)\s*(.*?)\s*=+\s*$',line)
    if h:
      t=h.group(2)
      if '男子' in t: g='m'
      if '女子' in t: g='w'
      inlist = '出場' in t or (inlist and len(h.group(1))>3) or t in('男子','女子') and inlist
      if t in ('男子','女子') and len(h.group(1))==3: inlist=inlist  # 出場校 > 男子
      continue
    mm=re.match(r'\*\s*(?:\[\[)?([^\]|：:\s]+?(?:都|道|府|県))(?:\]\])?代表[^\s：:\[]*[\s：:　]*(.+)',line)
    if mm and g:
      pref=mm.group(1); rest=mm.group(2).strip()
      nm=re.match(r'\[\[(?:([^\]|]*)\|)?([^\]]+)\]\]|([^（(\[]+)',rest)
      wk=(nm.group(1) or (nm.group(2) if nm.group(2) else '')).strip(); name=(nm.group(2) or nm.group(3)).strip()
      if "北海道" in pref: pref="北海道"
      else: pref=re.sub(r'[都府県]$','',pref)
      out.append(dict(year=n+1948,gender=g,pref=pref,name=name,wiki=wk)); cnt[g]+=1
  print(n+1948,cnt,file=sys.stderr)
json.dump(out,open('/tmp/jpw/haruko.json','w'),ensure_ascii=False)

import re,sys,json
out=[]
for y in (2014,2015,2016,2017):
  s=open(f'/tmp/jpw/ih{y}.txt').read()
  g=None; inl=False; pref=None; cnt={'m':0,'w':0}
  for line in s.split('\n'):
    h=re.match(r'(=+)\s*(.*?)\s*=+\s*$',line)
    if h:
      t=h.group(2)
      if t=='男子': g='m'
      elif t=='女子': g='w'
      inl = t=='出場校'
      continue
    if not inl or not line.startswith('|') or line.startswith('|-') or line.startswith('|}'): continue
    cells=[c.strip() for c in line[1:].split('||')]
    if not cells[0].isdigit(): continue
    cells=cells[1:]
    if len(cells)>=3:
      p=re.sub(r'rowspan=\d+\|','',cells[0]); pref=p; cells=cells[1:]
    nm=cells[0]
    m=re.match(r'\[\[(?:([^\]|]*)\|)?([^\]]+)\]\]',nm); name=(m.group(2) if m else nm).strip(); wk=((m.group(1) or m.group(2)) if m else '').strip()
    pf=pref if '北海道' in pref else re.sub(r'[都府県]$','',pref)
    out.append(dict(year=y,gender=g,pref=pf,name=name,wiki=wk)); cnt[g]+=1
  print(y,cnt,file=sys.stderr)
json.dump(out,open('/tmp/jpw/ih.json','w'),ensure_ascii=False)
