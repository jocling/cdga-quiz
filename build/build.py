#!/usr/bin/env python3
"""生成 index.html 和 data/bank.json（网页实际读的精简题库：只含已核题）。改了 build/ 或 data/questions.json 后运行。"""
import json,re
from pathlib import Path
b=Path(__file__).resolve().parent;r=b.parent
t=(b/'index.template.html').read_text(encoding='utf-8')
t=t.replace('/*__CONFIG__*/',(b/'config.js').read_text(encoding='utf-8')).replace('/*__APP__*/',(b/'app.js').read_text(encoding='utf-8'))
(r/'index.html').write_text(t,encoding='utf-8')
q=[{k:x[k] for k in ('id','ch','kp','hat','stem','options','answer','why','quote','page')}|({'news':x['news']} if x.get('news') else {}) for x in json.loads((r/'data/questions.json').read_text(encoding='utf-8')) if x['status']=='已核']
for x in q: x['why']={k:v for k,v in x['why'].items() if '依据中列出的是' not in v}  # 旧题套模板的解析没有信息量，不放进网页
def tidy(t,old):  # 只整理显示：去掉标题井号；旧题的依据是按字数截的，去掉头尾不成句的半截
    t=re.sub(r'#+\s*',' ',t).strip()
    if old:
        i=t.find('。')
        if 0<=i<60 and len(t)-i>60:t=t[i+1:].strip()
        j=t.rfind('。')
        if j>len(t)-60 and j>60:t=t[:j+1]
    return t
new={x['id'] for x in json.loads((r/'data/questions.json').read_text(encoding='utf-8')) if x['src']=='原文生成' or x['note'].startswith(('12-26 按','12-27 按'))}
for x in q: x['quote']=tidy(x['quote'],x['id'] not in new)
(r/'data/bank.json').write_text(json.dumps(q,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('index.html 已生成；题库',len(q),'题')
