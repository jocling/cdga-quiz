#!/usr/bin/env python3
"""把 fix_1226.py（重写）和 new_1226.py（新增）写进 data/questions.json。可重复运行：总是从改题前的备份开始。"""
import json,re,random,glob,sys
from pathlib import Path
H=Path(__file__).resolve().parent;R=H.parents[1];C=R.parent
sys.path.insert(0,str(H));sys.dont_write_bytecode=True
from new_1226 import ITEMS
from fix_1226 import FIX,TERMS,KP
Q=json.load(open(H/'questions-改题前-1226.json',encoding='utf-8'));by={q['id']:q for q in Q}
FW=str.maketrans({"(":"（",")":"）",",":"，",":":"：",";":"；","?":"？","!":"！"})
DROP=re.compile(r"[\s\"'“”‘’「」*#>`|]")
n1=lambda s:DROP.sub("",s.translate(FW))
src={}
def load(ch):
    if ch in src:return src[ch]
    raw=open(glob.glob(str(C/'01 原文'/f'第{ch:02d}章*.md'))[0],encoding='utf-8').read()
    pages=[(m.start(),int(m[1]),int(m[2])) for m in re.finditer(r'【PDF页\s*(\d+)[｜|]书页\s*(\d+)】',raw)]
    blank=re.sub(r'【PDF页[^】]*】',lambda m:'\0'*len(m[0]),raw)
    norm=[];pos=[]
    for i,c in enumerate(blank):
        if c=='\0':continue
        k=n1(c)
        if k:norm.append(k);pos.append(i)
    src[ch]=(blank,''.join(norm),pos,pages);return src[ch]
def quote(ch,a,b):
    blank,s,pos,pages=load(ch);a,b=n1(a),n1(b)
    best=None;i=-1
    while True:
        i=s.find(a,i+1)
        if i<0:break
        j=s.find(b,i)
        if j>=0 and (best is None or j-i<best[1]-best[0]):best=(i,j+len(b))
    if not best or best[1]-best[0]>520:return None
    i,j=best;t=blank[pos[i]:pos[j-1]+1].replace('\0','');t=re.sub(r'\s*\n\s*#*\s*','',t)
    p=[x for x in pages if x[0]<=pos[i]][-1]
    return t,{"book":p[2],"pdf":p[1]}
err=[]
def fill(q,kp,hat,typ,stem,opts,an,note,src_=None):
    r=quote(q['ch'],*an)
    if not r:err.append((q['id'],an));return
    rnd=random.Random(q['id']);o=list(opts);rnd.shuffle(o)
    q.update(kp=kp,hat=hat,type=typ,stem=stem,options={k:x[0] for k,x in zip('ABCD',o)},answer='ABCD'[o.index(opts[0])],
      why={k:x[1] for k,x in zip('ABCD',o)},quote=r[0],page=r[1],status='已核',checked='Claude 2026-12-26',note=note)
    if src_:q['src']=src_
# 挂知识点（来自各章交付清单的对照表）
for f in sorted(glob.glob(str(C/'06 进度与诊断'/'第*交付清单.md'))):
    for l in open(f,encoding='utf-8'):
        m=re.match(r'\|\s*(\d\d-\d\d)\s*\|(.*)\|',l)
        if m:
            for i in re.findall(r'Q\d{3}',m[2]):
                if by[i]['ch']==int(m[1][:2]):by[i]['kp']=m[1]
for i,p in TERMS.items():
    q=by[i]
    for a,b in p:
        q['stem']=re.sub(a,b,q['stem'])
        for d in ('options','why'):q[d]={k:re.sub(a,b,v) for k,v in q[d].items()}
    q['note']=(q['note']+'；' if q['note'] else '')+'12-26 统一用词：'+'，'.join(re.sub(r'\(\?<!不\)','',a)+'→'+b for a,b in p)
for i,kp,hat,typ,stem,o,an in FIX:fill(by[i],kp,hat,typ,stem,o,an,'12-26 按修订版原文重写')
n=1001
for ch,kp,hat,typ,stem,o,an in ITEMS:
    q={"id":f"Q{n}","ch":ch};fill(q,kp,hat,typ,stem,o,an,'','原文生成');n+=1
    if 'answer' in q:
        Q.append({k:q[k] for k in ("id","ch","kp","hat","type","src","stem","options","answer","why","quote","page","status","checked","note")})
# 补书页
for q in Q:
    q['kp']=KP.get(q['id'],q['kp'])
    if q['page'].get('pdf') and not q['page'].get('book'):
        m=[x[2] for x in load(q['ch'])[3] if x[1]==q['page']['pdf']]
        if m:q['page']['book']=m[0]
if err:print('找不到原文：');[print(' ',e) for e in err];sys.exit(1)
json.dump(Q,open(R/'data'/'questions.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
live=[q for q in Q if q['status']=='已核'];print('已核',len(live),'重写',len(FIX),'新增',len(ITEMS))
