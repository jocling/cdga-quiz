
/* ===== 章节（按章号排；★＝题量：10 题 ★★★，6～8 题 ★★，2～4 题 ★） ===== */
const CH=[[1,"数据管理",4],[2,"数据处理伦理",2],[3,"数据治理",10],[4,"数据架构",6],[5,"数据建模和设计",10],[6,"数据存储和运营",2],[7,"数据安全",8],[8,"数据集成和互操作",2],[9,"文档和内容管理",2],[10,"参考数据和主数据",4],[11,"数据仓库和商务智能",10],[12,"元数据管理",10],[13,"数据质量管理",10],[14,"大数据和数据科学",8],[15,"数据管理成熟度评估",6],[16,"数据管理组织和角色期望",4],[17,"数据管理和组织变革管理",2]];
const stars=n=>n>=10?"★★★":n>=6?"★★":"★";
const EXAM_DAY=new Date("2027-03-07T00:00:00+08:00");
let Q=[],QM=new Map(),bankErr=false;
async function loadBank(){try{const r=await fetch('data/bank.json',{cache:'no-cache'});if(!r.ok)throw r.status;Q=await r.json();QM=new Map(Q.map(q=>[q.id,q]))}catch(e){bankErr=true;console.error('题库加载失败',e)}}
const REASONS=["不懂","书上不是这么说","粗心"];
const RSHORT={"不懂":"不懂","书上不是这么说":"书上","粗心":"粗心"};

/* ===== 数据 =====
   A        做题记录（追加，永不删除）→ 正式版 records/attempts.json
   ROUNDS   每一"轮"的状态，按 key 存，各轮互不影响 → 正式版 records/progress.json 的 rounds
            key：冷做-章号 ｜ 章节-章号 ｜ 错题-章号 ｜ 错题-全部 ｜ 混合 ｜ 模考
            轮：{key,mode,ch,title,ids,i,ans:{qid:{c,r}},done,start,end,finishedAt,prev:{ok,n}}
   EXAMS    模考历史 [{date,score,n}] → 正式版 progress.json 的 exams                       */
function load(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}}
function put(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
let A=[],ROUNDS={},EXAMS=[],dirty=false,lastSync=null,syncFail=false;
// 令牌只存在这台设备的浏览器里，绝不写进代码（仓库是公开的）。和英语工作台同一个网址，所以那边填过的令牌这里也能读到
const token=()=>load0('cdga_token')||load0('gh_token');
function load0(k){try{return localStorage.getItem(k)||''}catch(e){return ''}}
const api=f=>`https://api.github.com/repos/${GH_REPO}/contents/${f}`;
const unb64=t=>new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g,'')),c=>c.charCodeAt(0)));
const b64=t=>{const u=new TextEncoder().encode(t);let o='';for(let i=0;i<u.length;i+=8192)o+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(o)};
// 合并两份记录：做题记录按"题号+时间"取并集；每一轮取更新时间晚的那份。两台设备各做各的也不会互相盖掉
const aKey=a=>a.qid+'|'+a.ts;
function mergeA(x,y){const m=new Map();for(const a of [...x,...y]){const k=aKey(a),o=m.get(k);if(!o||(a.reason&&(!o.reason||(a.u||0)>(o.u||0))))m.set(k,a)}return [...m.values()].sort((p,q)=>p.ts<q.ts?-1:p.ts>q.ts?1:0)}
function mergeR(x,y){const o={...x};for(const k in y){if(!o[k]||(y[k].u||y[k].start)>(o[k].u||o[k].start))o[k]=y[k]}return o}
function mergeE(x,y){const m=new Map();for(const e of [...x,...y])m.set(e.at||e.date+'|'+e.score,e);return [...m.values()].sort((p,q)=>(p.at||0)-(q.at||0))}
function takeRemote(ra,rp){
  if(Array.isArray(ra))A=mergeA(A,ra);
  if(rp&&rp.rounds)ROUNDS=mergeR(ROUNDS,rp.rounds);
  if(rp&&Array.isArray(rp.exams))EXAMS=mergeE(EXAMS,rp.exams)}
// 题库里删掉的题，从没做完的轮里拿掉，免得打不开
function cleanRounds(){for(const k in ROUNDS){const R=ROUNDS[k],n=R.ids.length;const at=R.ids[R.i];R.ids=R.ids.filter(id=>QM.has(id));
  if(!R.ids.length){delete ROUNDS[k];continue}
  if(R.ids.length!==n){const p=R.ids.indexOf(at);R.i=p>=0?p:Math.min(R.i,R.ids.length-1)}}}
async function loadRecords(){
  A=load('cdga2_attempts',[]);ROUNDS=load('cdga2_rounds',{});EXAMS=load('cdga2_exams',[]);dirty=load('cdga2_dirty',false);lastSync=load('cdga2_lastsync',null);
  if(Q.length)cleanRounds();
  render();
  const get=async f=>{try{const r=await fetch(f,{cache:'no-store'});return r.ok?await r.json():null}catch(e){return null}};
  const [ra,rp]=await Promise.all([get('records/attempts.json'),get('records/progress.json')]);
  takeRemote(ra,rp);if(Q.length)cleanRounds();saveAll();
}
const touch=R=>{R.u=Date.now()};
function saveAll(){put("cdga2_attempts",A);put("cdga2_rounds",ROUNDS);put("cdga2_exams",EXAMS);put("cdga2_dirty",dirty);put("cdga2_lastsync",lastSync)}
const qById=id=>QM.get(id), chOf=n=>CH.find(c=>c[0]===n);
const kpSort=(a,b)=>a.kp.localeCompare(b.kp)||a.id.localeCompare(b.id);
function shuffle(a){return a.map(x=>[Math.random(),x]).sort((p,q)=>p[0]-q[0]).map(x=>x[1])}

/* ===== 统计口径（写死，正式版照这个算） =====
   掌握：一道题"最近一次作答"是对的（冷做以外的所有模式都算）
   掌握率：本章已做题里，掌握的比例
   冷做正确率：本章冷做那一轮第一次做的结果（基线，重做冷做不改它）
   错题本：答错过，且之后没有连续答对两次（所有模式都算，含冷做、模考） */
let HI=null,HA=null,HN=-1;
function hist(qid){if(HA!==A||HN!==A.length){HI=new Map();for(const a of A){const l=HI.get(a.qid);l?l.push(a):HI.set(a.qid,[a])}HA=A;HN=A.length}return HI.get(qid)||[]}
function latest(qid){const r=hist(qid).filter(a=>a.mode!=="冷做");return r[r.length-1]}
function inWrongBook(qid){const r=hist(qid);const i=r.map(a=>a.correct).lastIndexOf(false);if(i<0)return false;const af=r.slice(i+1);return!(af.length>=2&&af.slice(-2).every(a=>a.correct))}
function needMore(qid){const r=hist(qid);let k=0;for(let i=r.length-1;i>=0&&r[i].correct;i--)k++;return Math.max(1,2-k)}
function lastReason(qid){const r=hist(qid).filter(a=>!a.correct);return r.length?(r[r.length-1].reason||"未标"):""}
function chStat(ch){const qs=Q.filter(q=>q.ch===ch),dn=qs.filter(q=>latest(q.id)),ok=dn.filter(q=>latest(q.id).correct);
  const cold=A.filter(a=>a.ch===ch&&a.mode==="冷做"&&a.first);
  return{total:qs.length,done:dn.length,mastery:dn.length?Math.round(ok.length/dn.length*100):null,
    cold:cold.length?Math.round(cold.filter(a=>a.correct).length/cold.length*100):null,wrong:qs.filter(q=>inWrongBook(q.id)).length}}

/* ===== 轮 ===== */
function roundScore(R){const ids=R.ids.filter(id=>R.ans[id]&&R.ans[id].c);return{ok:R.ids.filter(id=>R.ans[id]&&R.ans[id].c===qById(id).answer).length,n:R.ids.length}}
function newRound(key,mode,ch,title,ids,prev){
  ROUNDS[key]={key,mode,ch,title,ids,i:0,ans:{},done:false,start:Date.now(),end:mode==="模考"?Date.now()+100*60*1000:null,finishedAt:null,prev:prev||null,u:Date.now()};
  dirty=true;saveAll();openQuiz(key)}
function roundStatus(key){const R=ROUNDS[key];if(!R)return{t:"未开始"};
  if(!R.done)return{t:`进行中 ${Object.keys(R.ans).filter(k=>R.ans[k].c).length}/${R.ids.length}`,go:true};
  const s=roundScore(R);return{t:`已完成 · 对 ${s.ok}/${s.n}`,done:true}}

/* 出题规则（写死）
   冷做：本章已核题随机 10 道（2～4 题章 5 道），抽定后这一组固定；"重做"用同一组题，结果页显示上次和这次对比；冷做正确率只算第一次
   章节练习：本章全部已核题，按知识点编号排（和讲解稿顺序一致）；"重做"从头再做一遍全部
   本章错题 / 错题本全部：开始时把当前错题本里的题按知识点排好固定下来；做完后"重做"会按当时最新的错题本重新取
   混合：按题量表比例从各章抽 20 或 50 道；每章内优先 没做过的 → 错题本里的 → 最近一次做错的 → 其余随机
   模考：按题量表每章抽题量那么多道（共 100），优先没在以前模考出现过的；某章已核题不够就全取，结果页注明 */
function startCold(ch){const n=chOf(ch)[2]>=6?10:5;newRound("冷做-"+ch,"冷做",ch,`第 ${ch} 章 · 冷做`,shuffle(Q.filter(q=>q.ch===ch)).slice(0,n).map(q=>q.id))}
function startChapter(ch,prev){newRound("章节-"+ch,"章节",ch,`第 ${ch} 章 · 章节练习`,Q.filter(q=>q.ch===ch).sort(kpSort).map(q=>q.id),prev)}
// 全部：整个题库 1000 道，按章号、知识点排，做到哪存到哪；随时退出，下次接着做
function startAll(prev){newRound('全部','全部',0,`全部 ${Q.length} 题`,Q.slice().sort((a,b)=>a.ch-b.ch||kpSort(a,b)).map(q=>q.id),prev)}
// 时事：带 news 字段的题，考点来自教材，背景是当年的新规和热点
function startNews(prev){newRound('时事','时事',0,'时事场景题',Q.filter(q=>q.news).sort((a,b)=>a.ch-b.ch||kpSort(a,b)).map(q=>q.id),prev)}
function startWrong(ch){const ids=Q.filter(q=>(!ch||q.ch===ch)&&inWrongBook(q.id)).sort((a,b)=>a.ch-b.ch||kpSort(a,b)).map(q=>q.id);
  if(!ids.length){toast("错题本是空的");return}
  newRound(ch?"错题-"+ch:"错题-全部","错题",ch||0,ch?`第 ${ch} 章 · 错题`:"错题本 · 全部",ids)}
function redo(key){const R=ROUNDS[key],prev=roundScore(R);
  if(R.mode==="错题"){startWrong(R.ch);return}
  if(R.mode==="章节"){startChapter(R.ch,prev);return}
  if(R.mode==="混合"){startMixed(R.ids.length);return}
  if(R.mode==="全部"){startAll(prev);return}
  if(R.mode==="时事"){startNews(prev);return}
  newRound(key,R.mode,R.ch,R.title,R.ids,prev)}
function byWeight(n){const raw=CH.map(c=>({ch:c[0],x:c[2]*n/100}));raw.forEach(r=>r.k=Math.floor(r.x));
  let left=n-raw.reduce((s,r)=>s+r.k,0);raw.slice().sort((a,b)=>(b.x-b.k)-(a.x-a.k)).slice(0,left).forEach(r=>r.k++);return raw}
function startMixed(n){const ids=[];
  for(const {ch,k} of byWeight(n)){const qs=shuffle(Q.filter(q=>q.ch===ch));
    const rank=q=>!latest(q.id)&&!hist(q.id).length?0:inWrongBook(q.id)?1:(latest(q.id)&&!latest(q.id).correct)?2:3;
    ids.push(...qs.sort((a,b)=>rank(a)-rank(b)).slice(0,k).map(q=>q.id))}
  newRound("混合","混合",0,`混合练习 · ${n} 题`,shuffle(ids))}
function startExam(){const used=new Set(A.filter(a=>a.mode==="模考").map(a=>a.qid)),ids=[],short=[];
  for(const [ch,,k] of CH){const qs=shuffle(Q.filter(q=>q.ch===ch)).sort((a,b)=>used.has(a.id)-used.has(b.id));
    if(qs.length<k)short.push(`第 ${ch} 章 ${qs.length}/${k}`);ids.push(...qs.slice(0,k).map(q=>q.id))}
  newRound("模考","模考",0,"模考",ids);ROUNDS["模考"].short=short;saveAll()}

/* ===== 页面 ===== */
let page="home",cur=null,view=null,openCh=null,tick=null,statCh=null,wbFilter="全部",msg="";
const app=document.getElementById("app"),nb=document.getElementById("nextbar");
function toast(t){msg=t;render();setTimeout(()=>{msg="";render()},1800)}
function syncBtn(){return `<button class="pill sync ${dirty?"dirty":""}" onclick="doSync()">${syncing?"同步中":syncFail?"同步失败":dirty?"同步":"已同步"}</button>`}
// 同步：先读云端 → 和本机合并 → 再写回去
let syncing=false,askToken=false,syncMsg='';
async function doSync(){
  if(syncing)return;
  if(!token()){askToken=true;syncMsg='';render();window.scrollTo(0,0);return}
  syncing=true;syncFail=false;render();
  const H={Authorization:'Bearer '+token(),Accept:'application/vnd.github+json'};
  const read=async f=>{const r=await fetch(api(f)+'?t='+Date.now(),{headers:H,cache:'no-store'});if(r.status===404)return{sha:null,data:null};if(!r.ok)throw r.status;
    const j=await r.json();if(j.content)return{sha:j.sha,data:JSON.parse(unb64(j.content))};
    const b=await fetch(`https://api.github.com/repos/${GH_REPO}/git/blobs/${j.sha}`,{headers:H});if(!b.ok)throw b.status;return{sha:j.sha,data:JSON.parse(unb64((await b.json()).content))}}; // 超过 1MB 的文件内容要另取
  const write=async(f,sha,d)=>{const r=await fetch(api(f),{method:'PUT',headers:H,body:JSON.stringify({message:'同步做题记录',content:b64(JSON.stringify(d,null,1)+'\n'),...(sha?{sha}:{})})});if(!r.ok)throw r.status};
  try{
    const a=await read('records/attempts.json'),p=await read('records/progress.json');
    takeRemote(a.data,p.data);cleanRounds();
    const n=A.length,stamp=JSON.stringify(ROUNDS);
    await write('records/attempts.json',a.sha,A);await write('records/progress.json',p.sha,{rounds:ROUNDS,exams:EXAMS});
    dirty=A.length!==n||JSON.stringify(ROUNDS)!==stamp;lastSync=new Date().toISOString();askToken=false;syncMsg='';
  }catch(e){syncFail=true;dirty=true;
    if(e===401||e===403||e===404){askToken=true;syncMsg='现在的令牌不能写 cdga-quiz 这个仓库，换一个有权限的'}
    else syncMsg=e===409?'云端刚被另一台设备更新，再点一次同步':'网络不通，记录还在这台设备上，稍后再点同步'}
  syncing=false;saveAll();render()}
function saveToken(){const v=document.getElementById('tk').value.trim();if(!v)return;try{localStorage.setItem('cdga_token',v)}catch(e){}askToken=false;doSync()}
function tokenCard(){return (askToken?`<div class="card"><b>第一次同步要填 GitHub 令牌</b><div class="kp">${syncMsg||'只存在这台设备的浏览器里。没填也能刷题，记录先存在本机'}</div>
  <input id="tk" type="password" autocomplete="off" placeholder="粘贴令牌" class="tk"><div class="btns"><button class="pri" onclick="saveToken()">保存并同步</button><button onclick="askToken=false;render()">先不填</button></div></div>`
  :syncMsg?`<div class="toast" onclick="syncMsg='';render()">${syncMsg}</div>`:'')}
function topbar(back,title,extra=""){return `<div class="top">${back?`<button class="back" onclick="${back}">‹ ${back.includes("home")?"首页":"返回"}</button>`:""}<h1>${title}</h1>${extra}${syncBtn()}</div>${tokenCard()}`}
function go(p,arg){page=p;if(arg!==undefined)cur=arg;clearInterval(tick);render();window.scrollTo(0,0)}
function openQuiz(key){const R=ROUNDS[key];if(R.done){go("result",key);return}go("quiz",key)}

/* ----- 首页 ----- */
function home(){
  const going=Object.values(ROUNDS).filter(R=>!R.done).sort((a,b)=>b.start-a.start);
  let h=topbar("",`<em>CDGA</em> 刷题`);
  if(msg)h+=`<div class="toast">${msg}</div>`;
  if(bankErr)h+=`<div class="toast">题库没有加载出来，刷新页面再试</div>`;
  if(going.length){h+=`<h2>进行中 · 点一下接着做</h2>`;
    for(const R of going){const s=roundStatus(R.key);h+=`<button class="resume" onclick="openQuiz('${R.key}')"><b>${R.title}</b><small>${s.t}${R.mode==="模考"?" · 倒计时还在走":""}</small></button>`}}
  const al=ROUNDS["全部"],dn=Q.filter(q=>hist(q.id).length).length;
  h+=`<div class="card"><b>全部 ${Q.length} 题</b><div class="kp">按章从头刷到尾，随时退出，下次从停下的那道接着做 · 已做过 ${dn} 道</div><div class="bar"><i style="width:${Q.length?dn/Q.length*100:0}%"></i></div><div class="btns">
    ${!al?`<button class="pri" onclick="startAll()">开始刷</button>`:al.done?`<button class="pri" onclick="go('result','全部')">查看</button><button onclick="redo('全部')">再刷一遍</button>`:`<button class="pri" onclick="openQuiz('全部')">继续 ${roundStatus("全部").t.replace("进行中 ","")}</button>`}</div></div>`;
  h+=`<h2>按章 · ★ 是考试里的题量（★★★ 考 10 题）· 右边是 掌握率 和 已做/题库</h2><div class="card" style="padding:4px 12px">`;
  for(const [c,nm,n] of CH){const s=chStat(c);
    h+=`<div class="row" onclick="toggle(${c})"><span class="num">${c}</span>
      <span class="t"><span class="nm">${nm}<span class="star">${stars(n)}</span></span><div class="bar"><i style="width:${s.total?s.done/s.total*100:0}%"></i></div></span>
      <span class="q"><b>${s.mastery===null?"—":s.mastery+"%"}</b>${s.done}/${s.total}</span></div>`;
    if(openCh===c)h+=`<div class="kp" style="padding:0 0 4px 42px">考试考 ${n} 题 · 题库 ${s.total} 道</div>`;
    if(openCh===c)h+=`<div class="tiles">${tile("冷做-"+c,"冷做",`startCold(${c})`)}${tile("章节-"+c,"章节练习",`startChapter(${c})`)}
      <div class="tile"><b>本章错题</b><span>${s.wrong} 道</span>${ROUNDS["错题-"+c]&&!ROUNDS["错题-"+c].done?`<button onclick="openQuiz('错题-${c}')">继续</button>`:`<button ${s.wrong?"":"disabled"} onclick="startWrong(${c})">开始</button>`}</div></div>`}
  h+=`</div>`;
  const wb=Q.filter(q=>inWrongBook(q.id)).length, M=ROUNDS["混合"], E=ROUNDS["模考"], le=EXAMS[EXAMS.length-1];
  h+=`<div class="grid">
    <button onclick="go('wrongbook')">错题本<small>${wb} 道</small></button>
    <button onclick="go('stats')">统计<small>掌握率、知识点、模考</small></button></div>
    <div class="card"><b>混合练习</b><div class="kp">按题量从各章抽，优先没做过的和做错的</div><div class="btns">
      ${M&&!M.done?`<button class="pri" onclick="openQuiz('混合')">继续 ${roundStatus("混合").t.replace("进行中 ","")}</button>`:""}
      <button onclick="startMixed(20)">${M&&!M.done?"重新抽 ":"抽 "}20 题</button><button onclick="startMixed(50)">${M&&!M.done?"重新抽 ":"抽 "}50 题</button></div></div>
    <div class="card"><b>时事场景题 · ${Q.filter(q=>q.news).length} 道</b><div class="kp">用今年的新规和 AI 热点出题，考的仍是教材里的知识点</div><div class="btns">${(R=>!R?`<button class="pri" onclick="startNews()">开始</button>`:R.done?`<button class="pri" onclick="go('result','时事')">查看</button><button onclick="redo('时事')">重做</button>`:`<button class="pri" onclick="openQuiz('时事')">继续 ${roundStatus("时事").t.replace("进行中 ","")}</button>`)(ROUNDS["时事"])}</div></div>
    <div class="card"><b>模考</b><div class="kp">和真考一样：100 题 · 100 分钟 · 每章按考试题量从题库抽${le?` · 上次 ${le.score} 分（${le.date}）`:""}</div><div class="btns">
      ${E&&!E.done?`<button class="pri" onclick="openQuiz('模考')">继续 · 剩 ${Math.max(0,Math.round((E.end-Date.now())/60000))} 分钟</button>`:`<button class="pri" onclick="startExam()">开始模考</button>`}</div></div>`;
  app.innerHTML=h;nb.innerHTML="";nb.style.display="none"}
function tile(key,name,startFn){const s=roundStatus(key);
  return `<div class="tile"><b>${name}</b><span>${s.t}</span>${s.go?`<button onclick="openQuiz('${key}')">继续</button>`:s.done?`<button onclick="go('result','${key}')">查看</button><button onclick="redo('${key}')">重做</button>`:`<button onclick="${startFn}">开始</button>`}</div>`}
function toggle(c){openCh=openCh===c?null:c;render()}

/* ----- 做题 -----
   练习（冷做/章节/错题/混合）：选了立刻判；答错必须选错因才能下一题；没有"上一题"
   模考：选了不判；有上一题/下一题和答题卡；最后一题按钮是"交卷"；交卷前有没答的题会提示 */
function quiz(){
  const R=ROUNDS[cur],exam=R.mode==="模考",id=R.ids[R.i],q=qById(id),a=R.ans[id]||{},shown=!exam&&a.c;
  let h=topbar("go('home')",R.title,`${exam?`<span class="timer" id="timer"></span>`:""}<span class="pill">${R.i+1}/${R.ids.length}</span>`);
  h+=qCard(q,shown?a:null,exam?a.c:null,!shown);
  if(shown&&a.c!==q.answer&&a.r)h+=`<div class="ask">错因（点别的可以改）</div><div class="reason">${REASONS.map(r=>`<button class="${a.r===r?"on":""}" onclick="setReason('${r}')">${r}</button>`).join("")}</div>`;
  if(exam){h+=`<h2>答题卡 · 已答 ${R.ids.filter(x=>R.ans[x]&&R.ans[x].c).length}/${R.ids.length}</h2><div class="sheet">${R.ids.map((x,i)=>`<button class="${R.ans[x]&&R.ans[x].c?"on":""} ${i===R.i?"cur":""}" onclick="jump(${i})">${i+1}</button>`).join("")}</div>`}
  app.innerHTML=h;
  const last=R.i===R.ids.length-1;
  if(exam){nb.innerHTML=`<div class="two"><button class="ghost" ${R.i?"":"disabled"} onclick="jump(${R.i-1})">上一题</button><button onclick="${last?"submitExam()":`jump(${R.i+1})`}">${last?"交卷":"下一题"}</button></div>`;
    const f=()=>{const ms=R.end-Date.now();if(ms<=0){finishExam();return}const el=document.getElementById("timer");if(el)el.textContent=`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,"0")}`};f();clearInterval(tick);tick=setInterval(f,1000)}
  else if(a.c&&a.c!==q.answer&&!a.r)nb.innerHTML=`<div class="ask">为什么错？选一个继续</div><div class="reason">${REASONS.map(r=>`<button onclick="setReason('${r}')">${r}</button>`).join("")}</div>`;
  else nb.innerHTML=`<button ${!a.c||(a.c!==q.answer&&!a.r)?"disabled":""} onclick="nextQ()">${last?"完成":"下一题"}</button>`;
  nb.style.display="block"}
// 旧题库的错项解析大多是套模板生成的（“依据中列出的是……没有……”），没有信息量，不显示
const TPL=/依据中列出的是/;
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function qCard(q,a,picked,active){ // a：已判的作答 {c,r}；picked：模考已选；active：可点
  let h=`<div class="card"><div class="meta">第 ${q.ch} 章 ${chOf(q.ch)[1]} · ${q.id}${q.news?` <span class="tag">时事场景</span>`:""}</div><div class="stem">${esc(q.stem)}</div>`;
  for(const k of "ABCD"){let c="";if(a){if(k===q.answer)c="ok";else if(k===a.c)c="no"}else if(picked===k)c="pick";
    h+=`<button class="opt ${c}" ${active?`onclick="pick('${k}')"`:"disabled"}><b>${k}</b><span>${esc(q.options[k])}</span></button>`;if(a&&q.why[k]&&!TPL.test(q.why[k]))h+=`<div class="why">${esc(q.why[k].replace(/^[对错]。/,""))}</div>`}
  if(a)h+=`<div class="quote"><div class="lb">原文 · ${q.page.book?`书页 ${q.page.book}｜`:""}PDF 页 ${q.page.pdf}</div>${esc(q.quote)}</div>${q.news?`<div class="kp">时事背景：${esc(q.news)}。考点仍以教材为准</div>`:""}<div class="kp">${q.kp?`知识点 ${q.kp} · `:""}帽子：${q.hat}${q.kp?` · 讲解稿第 ${q.ch} 章搜 ${q.kp}`:""}</div>`;
  return h+`</div>`}
function log(R,q,c,r,extra){A.push({qid:q.id,ch:q.ch,kp:q.kp,ts:new Date().toISOString(),mode:R.mode,chosen:c,correct:c===q.answer,reason:r,sec:null,round:R.key+"@"+R.start,...(extra||{})});dirty=true}
function pick(k){const R=ROUNDS[cur],q=qById(R.ids[R.i]);
  if(R.mode==="模考"){R.ans[q.id]={c:k};touch(R);dirty=true;saveAll();render();return}
  if(R.ans[q.id]&&R.ans[q.id].c)return;R.ans[q.id]={c:k};touch(R);
  if(k===q.answer)log(R,q,k,null,firstCold(R)); // 答对立即记；答错选完错因再记
  saveAll();render()}
function firstCold(R){return R.mode==="冷做"&&!R.prev?{first:true}:null}
// 答错：选了错因就立刻记一条（不用等"下一题"），中途退出也不丢；改选错因只改这一条
function setReason(r){const R=ROUNDS[cur],q=qById(R.ids[R.i]),a=R.ans[q.id];a.r=r;touch(R);
  if(!a.logged){log(R,q,a.c,r,firstCold(R));a.logged=true}else{const rec=[...A].reverse().find(x=>x.qid===q.id&&x.round===R.key+"@"+R.start);if(rec){rec.reason=r;rec.u=Date.now()}dirty=true}
  saveAll();render()}
function nextQ(){const R=ROUNDS[cur];touch(R);
  if(R.i===R.ids.length-1){R.done=true;R.finishedAt=Date.now();dirty=true;saveAll();go("result",cur);return}
  R.i++;dirty=true;saveAll();render();window.scrollTo(0,0)}
function jump(i){ROUNDS[cur].i=i;touch(ROUNDS[cur]);saveAll();render();window.scrollTo(0,0)}
function submitExam(){const R=ROUNDS[cur],left=R.ids.filter(x=>!(R.ans[x]&&R.ans[x].c)).length;
  if(left&&!confirm(`还有 ${left} 题没答，确定交卷？`))return;finishExam()}
function finishExam(){clearInterval(tick);const R=ROUNDS["模考"];if(!R||R.done)return;touch(R);
  for(const id of R.ids){const q=qById(id),c=(R.ans[id]||{}).c||null;log(R,q,c,null)} // 模考交卷时一次写入；没答的算错
  const s=roundScore(R);R.done=true;R.finishedAt=Date.now();
  EXAMS.push({date:new Date().toLocaleDateString("zh-CN"),score:Math.round(s.ok/s.n*100),n:s.n,at:Date.now()});dirty=true;saveAll();go("result","模考")}

/* ----- 一轮的结果（做完自动进来；首页"查看"也进这里） ----- */
function result(){const R=ROUNDS[cur],s=roundScore(R),exam=R.mode==="模考",sc=Math.round(s.ok/s.n*100);
  let h=topbar("go('home')",R.title+" · 结果");
  h+=`<div class="card"><div class="meta">${exam?"得分":"答对"}</div><div class="score">${exam?sc:s.ok+" / "+s.n}</div>
    ${R.prev?`<div class="kp">上次 ${R.prev.ok}/${R.prev.n} → 这次 ${s.ok}/${s.n}</div>`:""}
    ${exam?`<div>${sc>=70?"≥ 70：可以报 3 月场":"< 70：按计划报 6 月场"}</div>${R.short&&R.short.length?`<div class="kp">已核题不够：${R.short.join("；")}</div>`:""}`:""}</div>`;
  if(exam){h+=`<h2>各章</h2><div class="card"><table><tr><th>章</th><th class="r">对 / 题</th></tr>`;
    for(const [c,nm] of CH){const ids=R.ids.filter(x=>qById(x).ch===c);if(ids.length)h+=`<tr><td>${c} ${nm}</td><td class="r">${ids.filter(x=>(R.ans[x]||{}).c===qById(x).answer).length} / ${ids.length}</td></tr>`}
    h+=`</table></div><div class="kp" style="padding:0 4px">模考的错题没有错因，点开每道题可以补上</div>`}
  h+=`<h2>每道题 · 点开看解析</h2><div class="card" style="padding:4px 12px">`+R.ids.map((x,i)=>{const q=qById(x),a=R.ans[x]||{},ok=a.c===q.answer;
    return `<div class="row" onclick="go('review','${R.key}|${i}')"><span class="mark ${ok?"y":"n"}">${ok?"✓":"✗"}</span><span class="t"><span class="clip">${esc(q.stem)}</span>
      <div class="kp">${q.kp?q.kp+" · ":""}你选 ${a.c||"未答"}${ok?"":" · 答案 "+q.answer}${a.r?` <span class="tag">${RSHORT[a.r]}</span>`:""}</div></span></div>`}).join("")+`</div>`;
  h+=`<div class="btns">${exam?`<button class="pri" onclick="startExam()">再考一次</button>`:`<button class="pri" onclick="redo('${R.key}')">重做</button>`}<button onclick="go('home')">回首页</button></div>`;
  app.innerHTML=h;nb.innerHTML="";nb.style.display="none"}

/* ----- 只读查看一道题（来自结果页） ----- */
function review(){const [key,i]=cur.split("|"),R=ROUNDS[key],idx=+i,q=qById(R.ids[idx]),a=R.ans[q.id]||{c:null};
  let h=topbar(`go('result','${key}')`,`${R.title} · 第 ${idx+1} 题`);
  h+=qCard(q,a,null,false);
  if(R.mode==="模考"&&a.c!==q.answer)h+=`<div class="ask">给这道错题补错因（可选）</div><div class="reason">${REASONS.map(r=>`<button class="${a.r===r?"on":""}" onclick="examReason('${key}','${q.id}','${r}')">${r}</button>`).join("")}</div>`;
  app.innerHTML=h;
  nb.innerHTML=`<div class="two"><button class="ghost" ${idx?"":"disabled"} onclick="go('review','${key}|${idx-1}')">上一题</button><button ${idx<R.ids.length-1?"":"disabled"} onclick="go('review','${key}|${idx+1}')">下一题</button></div>`;nb.style.display="block"}
function examReason(key,qid,r){const R=ROUNDS[key];R.ans[qid]=R.ans[qid]||{c:null};R.ans[qid].r=r;touch(R);
  const rec=[...A].reverse().find(x=>x.qid===qid&&x.round===R.key+"@"+R.start);if(rec){rec.reason=r;rec.u=Date.now()} // 只改这次模考那一条的 reason
  dirty=true;saveAll();render()}

/* ----- 错题本 -----
   进本：任何模式答错；出本：之后连续答对两次（列表上显示"再对 N 次移出"）
   按章分组、按知识点排；可按"最近一次错因"筛选；每章可"重做本章"，底部"全部重做"
   点一道题：看解析和这道题的全部作答历史；不提供手动移出 */
function wrongbook(){const all=Q.filter(q=>inWrongBook(q.id)),list=all.filter(q=>wbFilter==="全部"||lastReason(q.id)===wbFilter||(wbFilter==="书上"&&lastReason(q.id)==="书上不是这么说"));
  let h=topbar("go('home')","错题本");
  h+=`<div class="chips">${["全部","不懂","书上","粗心","未标"].map(f=>`<button class="${wbFilter===f?"on":""}" onclick="wbFilter='${f}';render()">${f}</button>`).join("")}</div>`;
  if(!all.length){h+=`<div class="empty">错题本是空的</div>`}
  for(const [c,nm] of CH){const qs=list.filter(q=>q.ch===c).sort(kpSort);if(!qs.length)continue;
    h+=`<h2 class="hx"><span>第 ${c} 章 ${nm} · ${qs.length} 道</span><button onclick="startWrong(${c})">重做本章</button></h2><div class="card" style="padding:4px 12px">`+
      qs.map(q=>{const lr=lastReason(q.id),m=needMore(q.id);return `<div class="row" onclick="go('qview','${q.id}')"><span class="t"><span class="clip">${esc(q.stem)}</span>
        <div class="kp">${q.kp?q.kp+" · ":""}${lr?`<span class="tag">${RSHORT[lr]||lr}</span>`:""} 再对 ${m} 次移出</div></span></div>`}).join("")+`</div>`}
  app.innerHTML=h;
  if(all.length){nb.innerHTML=`<button onclick="startWrong(0)">全部重做（${all.length} 道）</button>`;nb.style.display="block"}else{nb.innerHTML="";nb.style.display="none"}}
function qview(){const q=qById(cur),hs=hist(q.id),last=hs[hs.length-1];
  let h=topbar("go('wrongbook')","错题 · "+q.id)+qCard(q,{c:last?last.chosen:null},null,false);
  h+=`<h2>作答历史</h2><div class="card"><table><tr><th>时间</th><th>模式</th><th>选</th><th>结果</th></tr>${hs.map(a=>`<tr><td>${new Date(a.ts).toLocaleDateString("zh-CN")}</td><td>${a.mode}</td><td>${a.chosen||"—"}</td><td>${a.correct?"✓":"✗ "+(a.reason?RSHORT[a.reason]:"")}</td></tr>`).join("")}</table></div>`;
  app.innerHTML=h;nb.innerHTML="";nb.style.display="none"}

/* ----- 统计 -----
   总览：距 3 月 7 日天数、已做/已核题数、总掌握率、错题本数、本周做题数
   每章（按章号）：★、已做/题数、冷做正确率（基线）、掌握率、错题数；点一章展开它的知识点表
   知识点表：做题次数、正确率、三种错因次数，按正确率从低到高
   错因分布：不懂 / 书上 / 粗心 各占多少
   模考历史：日期、得分；最后一行写上次同步时间 */
function stats(){const days=Math.ceil((EXAM_DAY-Date.now())/864e5),dn=Q.filter(q=>latest(q.id)),ok=dn.filter(q=>latest(q.id).correct).length,
  week=A.filter(a=>Date.now()-new Date(a.ts)<7*864e5).length,wr=A.filter(a=>!a.correct&&a.reason);
  let h=topbar("go('home')","统计");
  h+=`<div class="kpis"><div><b>${days}</b><span>天到 3/7 模考</span></div><div><b>${dn.length}/${Q.length}</b><span>已做题</span></div><div><b>${dn.length?Math.round(ok/dn.length*100)+"%":"—"}</b><span>掌握率</span></div><div><b>${week}</b><span>本周做题</span></div></div>`;
  h+=`<h2>每章 · 点一章看知识点</h2><div class="card" style="padding:4px 8px"><table><tr><th>章</th><th class="r">已做</th><th class="r">冷做</th><th class="r">掌握</th><th class="r">错题</th></tr>`;
  for(const [c,nm,n] of CH){const s=chStat(c);
    h+=`<tr onclick="statCh=statCh===${c}?null:${c};render()"><td>${c} ${nm} <span class="star">${stars(n)}</span></td><td class="r">${s.done}/${s.total}</td><td class="r">${s.cold===null?"—":s.cold+"%"}</td><td class="r">${s.mastery===null?"—":s.mastery+"%"}</td><td class="r">${s.wrong||"—"}</td></tr>`;
    if(statCh===c){const by={};for(const a of A.filter(a=>a.ch===c&&a.mode!=="冷做"))(by[a.kp]=by[a.kp]||[]).push(a);
      const rows=Object.entries(by).map(([k,v])=>({k,n:v.length,acc:Math.round(v.filter(a=>a.correct).length/v.length*100),r:REASONS.map(x=>v.filter(a=>a.reason===x).length)})).sort((a,b)=>a.acc-b.acc);
      h+=`<tr><td colspan="5" class="sub">${rows.length?rows.map(o=>`<div class="kprow"><span>${o.k||'未挂知识点'}</span><span>${o.n} 次 · ${o.acc}%</span><span>${o.r.map((x,i)=>x?`<span class="tag">${RSHORT[REASONS[i]]} ${x}</span>`:"").join("")}</span></div>`).join(""):"这一章还没有记录"}</td></tr>`}}
  h+=`</table></div><h2>错因分布（全部错题）</h2><div class="card">${REASONS.map(r=>{const n=wr.filter(a=>a.reason===r).length;return `<div class="kprow"><span>${r}</span><span>${n} 次</span><div class="bar" style="flex:1"><i style="width:${wr.length?n/wr.length*100:0}%"></i></div></div>`}).join("")}</div>`;
  h+=`<h2>模考历史</h2><div class="card">${EXAMS.length?`<table><tr><th>日期</th><th class="r">得分</th></tr>${EXAMS.map(e=>`<tr><td>${e.date}</td><td class="r">${e.score}</td></tr>`).join("")}</table>`:`<div class="empty">还没考过</div>`}</div>
    <div class="kp" style="padding:0 4px">上次同步：${lastSync?new Date(lastSync).toLocaleString("zh-CN"):"还没同步过"}</div>`;
  app.innerHTML=h;nb.innerHTML="";nb.style.display="none"}

function render(){({home,quiz,result,review,wrongbook,qview,stats})[page]()}
loadBank().then(loadRecords).then(render);
