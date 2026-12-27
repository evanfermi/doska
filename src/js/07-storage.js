/* ================= storage ================= */
const LS_KEY='yearboard-v1';
const IDB_NAME='doska',IDB_STORE='kv',IDB_STATE='state';
let idb=null,lastSavedAt=0,persisted=false;
function idbOpen(){return new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;res(v);}};
  try{const r=indexedDB.open(IDB_NAME,1);r.onupgradeneeded=()=>{try{r.result.createObjectStore(IDB_STORE);}catch{}};
    r.onsuccess=()=>fin(r.result);r.onerror=()=>fin(null);r.onblocked=()=>fin(null);setTimeout(()=>fin(null),4000);}catch{fin(null);}});}
function idbGet(k){return new Promise(res=>{if(!idb)return res(undefined);
  try{const q=idb.transaction(IDB_STORE).objectStore(IDB_STORE).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined);}catch{res(undefined);}});}
function idbPut(k,v){return new Promise(res=>{if(!idb)return res(false);
  try{const tx=idb.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).put(v,k);tx.oncomplete=()=>res(true);tx.onerror=()=>res(false);tx.onabort=()=>res(false);}catch{res(false);}});}
function snapshot(){return {v:1,notes:S.notes,groups:S.groups,days:S.days,templates:S.templates,cfg:{...S.cfg},savedAt:Date.now()};}
const KEY_RE=/^\d{4}-\d\d-\d\d$/;
function cleanData(j){
  const out={notes:{},groups:{},days:{},templates:{},cfg:null};
  if(!j||typeof j!=='object')return out;
  for(const k in (j.notes||{})){const t=j.notes[k];const txt=typeof t==='string'?t:(t&&typeof t.text==='string'?t.text:'');if(KEY_RE.test(k)&&txt.trim())out.notes[k]=txt.slice(0,100000);}
  for(const id in (j.groups||{})){const g=cleanGroup(j.groups[id]);if(g)out.groups[String(id).slice(0,60)]=g;}
  for(const k in (j.days||{})){if(!KEY_RE.test(k))continue;const v=j.days[k];const bl=cleanBlocks(Array.isArray(v)?v:v&&v.blocks);if(bl.length)out.days[k]=bl;}
  for(const id in (j.templates||{})){const t=cleanTemplate(j.templates[id]);if(t)out.templates[String(id).slice(0,60)]=t;}
  if(j.cfg&&typeof j.cfg==='object')out.cfg=sanitizeCfg(j.cfg);
  return out;
}
function applyData(d){S.notes=d.notes;S.groups=d.groups;S.days=d.days;S.templates=d.templates;if(d.cfg)Object.assign(S.cfg,d.cfg);}
function hasData(){return Object.keys(S.notes).length+Object.keys(S.groups).length+Object.keys(S.days).length+Object.keys(S.templates).length>0;}
async function loadState(){
  idb=await idbOpen();
  let j=await idbGet(IDB_STATE);
  if(!j||typeof j!=='object'){
    try{j=JSON.parse(lsGet(LS_KEY)||'null');}catch{j=null;}
    if(j&&!j.cfg){try{const c=JSON.parse(lsGet('yearboard-cfg')||'null');if(c)j.cfg=c;}catch{}}
  }
  if(j&&typeof j==='object'){applyData(cleanData(j));lastSavedAt=Number(j.savedAt)||0;}
  else loadCfg();
}
let cacheT=null,saveSeq=0;
const noteTimers=new Map();
function setSync(st){const el=$('sync');el.className='sync '+st;el.title=st==='ok'?tr('Всё сохранено на этом устройстве'):st==='saving'?tr('Сохраняю…'):st==='err'?tr('Ошибка сохранения'):tr('Сохранение');}
async function writeNow(){
  clearTimeout(cacheT);cacheT=null;
  const snap=snapshot(),seq=++saveSeq;
  let okLs=false;try{localStorage.setItem(LS_KEY,JSON.stringify(snap));okLs=true;}catch{}
  const okDb=await idbPut(IDB_STATE,snap);
  if(seq!==saveSeq)return;
  lastSavedAt=snap.savedAt;
  if(okDb||okLs){if(!noteTimers.size)setSync('ok');}
  else{setSync('err');toast(tr('Не удалось сохранить. Освободи место на устройстве и сохрани резервную копию.'));}
}
function saveCache(){setSync('saving');clearTimeout(cacheT);cacheT=setTimeout(writeNow,250);}
function persist(){saveCache();}
function isLocalDirty(){return false;}
function setNote(key,text,immediate){
  if(text.trim()) S.notes[key]=text; else delete S.notes[key];
  decorateCell(key);
  clearTimeout(noteTimers.get(key));
  const go=()=>{noteTimers.delete(key);saveCache();};
  if(immediate) go(); else {noteTimers.set(key,setTimeout(go,600));setSync('saving');}
}
function flushNotes(){for(const [k,t] of [...noteTimers]){clearTimeout(t);noteTimers.delete(k);}saveCache();}
function flushAll(){for(const [k,t] of [...noteTimers]){clearTimeout(t);noteTimers.delete(k);}writeNow();}
function saveGroup(){saveCache();}
function cleanBlocks(arr){
  if(!Array.isArray(arr))return [];
  return arr.filter(b=>b&&typeof b==='object').map(b=>{
    const start=clamp(Math.round(+b.start||0),0,DAY-MINDUR);
    const dur=clamp(Math.round(+b.dur||60),MINDUR,DAY-start);
    const out={id:typeof b.id==='string'&&b.id?b.id.slice(0,40):uid(),title:typeof b.title==='string'?b.title.slice(0,200):'',start,dur,
      color:typeof b.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(b.color)?b.color:DEF_COLOR,done:!!b.done};
    const cal=cleanCal(b.cal);if(b.rem===true)out.rem=true;if(cal)out.cal=cal;
    return out;
  });
}
function cleanTemplate(v){
  if(!v||typeof v!=='object')return null;
  return {name:typeof v.name==='string'&&v.name.trim()?v.name.slice(0,80):tr('Шаблон'),
    blocks:cleanBlocks(v.blocks).map(b=>({title:b.title,start:b.start,dur:b.dur,color:b.color})),createdAt:Number(v.createdAt)||0};
}
function cleanGroup(v){
  if(!v||typeof v!=='object') return null;
  return {name:typeof v.name==='string'?v.name:tr('Группа'),color:COLORS[v.color]?v.color:'yellow',
    days:Array.isArray(v.days)?v.days.filter(k=>typeof k==='string'&&/^\d{4}-\d\d-\d\d$/.test(k)):[],
    comments:Array.isArray(v.comments)?v.comments.filter(c=>c&&typeof c.text==='string').map(c=>({id:String(c.id||uid()),text:c.text,at:Number(c.at)||0})):[],
    createdAt:Number(v.createdAt)||0};
}

async function initStorage(){
  setSync('ok');
  if(!lsGet('doska-first-use'))lsSet('doska-first-use',String(Date.now()));
  try{if(navigator.storage&&navigator.storage.persisted){persisted=await navigator.storage.persisted();
    if(!persisted&&hasData()&&navigator.storage.persist)persisted=await navigator.storage.persist();}}catch{}
  if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){try{await navigator.serviceWorker.register('sw.js');}catch{}}
  maybeNag();
}

