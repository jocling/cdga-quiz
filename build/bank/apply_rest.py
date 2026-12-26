#!/usr/bin/env python3
"""12-26 其余 12 章：重写 FIX、改字 edit_rest.txt、错项解析 why_rest_*.txt。总是从 questions-改题前-1226b.json 开始，可重复运行。"""
import json,re,random,glob,sys,shutil
from pathlib import Path
H=Path(__file__).resolve().parent;R=H.parents[1];C=R.parent
sys.path.insert(0,str(H));sys.dont_write_bytecode=True
s=(H/'apply_1226.py').read_text(encoding='utf-8');ns=dict(globals());exec(s[s.index("FW=str"):s.index("err=[]")],ns);quote=ns['quote']
from fix_rest import FIX
B=H/'questions-改题前-1226b.json';D=R/'data'/'questions.json'
if not B.exists():shutil.copy(D,B)
Q=json.load(open(B,encoding='utf-8'));by={q['id']:q for q in Q};err=[];T='Claude 2026-12-26';TPL='依据中列出的是'
fixed={x[0] for x in FIX}
def parse(f):
    for l in open(H/f,encoding='utf-8'):
        if l.strip():
            i,r=l.strip().split(' ',1);yield i,{x.strip()[0]:x.strip()[2:] for x in re.split(r' ~ (?=[SABCD]:)',r)}
def clean(w):
    w=re.sub(r'^[对错]。','',w);w=re.sub(r'^(改写自底版|同底版)[^：]*：','',w)
    w='。'.join(y for y in re.split(r'。|；(?=修订版|注意)',w) if y and not re.search('修订版|官方变更|底版',y))
    w=re.sub(r'^象','对象',w)
    if len(w)<4:return ''
    return w+'。' if w and w[-1] not in '。？' else w
old=[q for q in Q if q['status']=='已核' and any(TPL in v for v in q['why'].values())]
for q in old:q['why'][q['answer']]=clean(q['why'][q['answer']]) or '和书上的说法一致，见下面的原文。'
for i,d in parse('edit_rest.txt'):
    for k,v in d.items():
        if k=='S':by[i]['stem']=v
        else:by[i]['options'][k]=v
    by[i]['stem']=by[i]['stem'].replace('修订版','')
seen=set()
for f in sorted(glob.glob(str(H/'why_rest_*.txt'))):
    for i,d in parse(f):
        if i in seen:err.append(i+' 解析写了两次')
        seen.add(i)
        if by[i]['status']!='已核':err.append(i+' 不在用')
        by[i]['why'].update(d);by[i]['checked']=T
for i,d in parse('ok_rest.txt'):by[i]['why'].update(d)
# 三点特征统一用修订版译名
for i in('Q068','Q072','Q098','Q102','Q131','Q138','Q140'):
    q=by[i];g=lambda v:v.replace('嵌入式','可融合').replace('可度量','可衡量')
    q['stem']=g(q['stem'])
    for d in('options','why'):q[d]={k:g(v) for k,v in q[d].items()}
for i,kp,hat,typ,stem,o,an,news in FIX:
    q=by[i];r=quote(q['ch'],*an)
    if not r:err.append(f'{i} 找不到原文 {an}');continue
    rnd=random.Random(i+'b');o0=o[0];o=list(o);rnd.shuffle(o)
    q.update(kp=kp,hat=hat,type=typ,stem=stem,options={k:x[0] for k,x in zip('ABCD',o)},answer='ABCD'[o.index(o0)],why={k:x[1] for k,x in zip('ABCD',o)},quote=r[0],page=r[1],checked=T,note='12-26 按修订版原文重写')
for q in Q:
    if q['status']!='已核':continue
    if any(TPL in v for v in q['why'].values()):err.append(q['id']+' 还有套话 '+''.join(k for k,v in q['why'].items() if TPL in v))
    q['stem']=re.sub(r'^(真题|模拟题)：','',q['stem'])
    q['why'][q['answer']]=re.sub(r'(^|。|；)据底版[^。：，]*改写[：，。]?',lambda m:'。' if m[1]=='；' else m[1],re.sub(r'^改写自底版[^：]*：','',q['why'][q['answer']])) or '和书上的说法一致，见下面的原文。'
    if q['why'][q['answer']].startswith('和书上的说法一致'):print('要补正确项',q['id'],q['stem'][:70],q['options'][q['answer']][:50])
    if re.search('修订版|底版',q['stem']+''.join(q['options'].values())+''.join(q['why'].values())):print('仍提到版本',q['id'],q['stem'][:60],[v[:50] for v in q['why'].values() if re.search('修订版|底版',v)])
if err:print('\n'.join(err));sys.exit(1)
json.dump(Q,open(D,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('已核',sum(q['status']=='已核' for q in Q),'旧题',len(old),'重写',len(FIX),'写解析',len(seen))
