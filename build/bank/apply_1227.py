#!/usr/bin/env python3
"""12-27 校对第 12、14～17 章：重写、时事题、错项解析。总是从 questions-改题前-1227.json 开始，可重复运行。"""
import json,re,random,glob,sys
from pathlib import Path
H=Path(__file__).resolve().parent;R=H.parents[1];C=R.parent
sys.path.insert(0,str(H));sys.dont_write_bytecode=True
import importlib.util
s=(H/'apply_1226.py').read_text(encoding='utf-8')
ns={'__name__':'x'};exec(s[s.index("FW=str"):s.index("err=[]")],{**globals(),**ns},ns);g=dict(globals());g.update(ns)
for k in ('n1','load','quote'):
    f=ns[k];f.__globals__.update(ns)
quote=ns['quote'];load=ns['load']
from fix_1227 import FIX,TERMS,DIM
Q=json.load(open(H/'questions-改题前-1227.json',encoding='utf-8'));by={q['id']:q for q in Q};err=[]
T='Claude 2026-12-27'
for f in sorted(glob.glob(str(C/'06 进度与诊断'/'第*交付清单.md'))):
    for l in open(f,encoding='utf-8'):
        m=re.match(r'\|\s*(\d\d-\d\d)\s*\|(.*)\|',l)
        if m:
            for i in re.findall(r'Q\d{3,4}',m[2]):
                if i in by and by[i]['ch']==int(m[1][:2]) and not by[i]['kp']:by[i]['kp']=m[1]
by['Q873']['kp']='14-05'
for i,p in TERMS.items():
    q=by[i]
    for a,b in p:
        f=lambda v:v.replace(a,b);q['stem']=f(q['stem'])
        for d in('options','why'):q[d]={k:f(v) for k,v in q[d].items()}
for q in Q:                       # 题面不再出现“修订版考点”这类字样；维度名按教材叫“时效性”
    q['stem']=re.sub(r'^【修订版[^】]*】\s*|^（(?:真题|模拟)）\s*','',q['stem'])
    if q['id'] in DIM:
        f=lambda v:v.replace('时效性/新近程度，currentness','Currency').replace('Currency（Currency）','时效性（Currency）').replace('Currency（时效性/新近程度）','时效性（Currency）').replace('Currency（新近程度）','时效性（Currency）').replace('（新近程度）','').replace('新近程度','时效性')
        q['stem']=re.sub(r'^修订版(在数据质量维度中)?新增(质量维度)? ?','数据质量维度中有',f(q['stem']))
        for d in('options','why'):q[d]={k:f(v) for k,v in q[d].items()}
for i in('Q782','Q783','Q686','Q699'):
    for a,b in TERMS[i]:by[i]['stem']=by[i]['stem'].replace(a,b)
for l in open(H/'why_1227.txt',encoding='utf-8'):
    i,r=l.strip().split(' ',1);q=by[i]
    for x in r.split(' ~ '):q['why'][x.strip()[0]]=x.strip()[2:]
    a=q['answer'];w=re.sub(r'^[对错]。','',q['why'][a]);w='。'.join(y for y in re.split('。|；(?=修订版|注意)',w) if y and not re.search('修订版|官方变更',y))
    q['why'][a]=(w+'。') if w else '和书上的说法一致，见下面的原文。';q['checked']=T
for i,kp,hat,typ,stem,o,an,news in FIX:
    q=by[i];q['ch']=int(kp[:2]);r=quote(q['ch'],*an)
    if not r:err.append((i,an));continue
    rnd=random.Random(i+'b');o0=o[0];o=list(o);rnd.shuffle(o)
    q.update(kp=kp,hat=hat,type=typ,stem=stem,options={k:x[0] for k,x in zip('ABCD',o)},answer='ABCD'[o.index(o0)],why={k:x[1] for k,x in zip('ABCD',o)},quote=r[0],page=r[1],status='已核',checked=T,note='12-27 按修订版原文重写')
    q.pop('news',None)
    if news:q['news']=news;q['src']='原文生成'
if err:print('找不到原文：');[print(' ',e) for e in err];sys.exit(1)
json.dump(Q,open(R/'data'/'questions.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('已核',sum(q['status']=='已核' for q in Q),'重写',len(FIX),'其中时事',sum(bool(x[-1]) for x in FIX))
