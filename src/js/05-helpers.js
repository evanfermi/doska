/* ================= helpers ================= */
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const keyOf=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`;
const keyOfDate=dt=>keyOf(dt.getFullYear(),dt.getMonth(),dt.getDate());
const parseKey=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const dow=dt=>(dt.getDay()+6)%7;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function isoWeek(dt){const d=new Date(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate()));const day=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-day);const ys=new Date(Date.UTC(d.getUTCFullYear(),0,1));return Math.ceil(((d-ys)/864e5+1)/7);}
const plural=(n,a,b,c)=>{if(LANG==='en'&&PL_EN[a])return n===1?PL_EN[a][0]:PL_EN[a][1];const m10=n%10,m100=n%100;if(m10===1&&m100!==11)return a;if(m10>=2&&m10<=4&&(m100<12||m100>14))return b;return c;};
const daysWord=n=>`${n} ${plural(n,'день','дня','дней')}`;
const todayKey=()=>keyOfDate(new Date());
function rangeKeys(a,b){if(a>b)[a,b]=[b,a];const out=[];const d=parseKey(a),end=parseKey(b);let guard=0;while(d<=end&&guard++<4000){out.push(keyOfDate(d));d.setDate(d.getDate()+1);}return out;}
const shortDate=k=>{const d=parseKey(k);return fDMs(d.getDate(),d.getMonth());};
function groupSpan(days){
  if(!days.length) return tr('нет дней');
  const s=[...days].sort();const a=s[0],b=s[s.length-1];
  const contiguous=rangeKeys(a,b).length===s.length;
  const ya=a.slice(0,4),yb=b.slice(0,4);
  const fa=shortDate(a)+(ya!==yb?` ${ya}`:''),fb=shortDate(b)+(ya!==yb?` ${yb}`:'');
  if(s.length===1) return `${daysWord(1)} · ${fa}`;
  return contiguous?`${daysWord(s.length)} · ${fa} – ${fb}`:`${daysWord(s.length)} · ${tr('с {0} по {1}',fa,fb)}`;
}
function fmtTime(ts){const d=new Date(ts);return `${fDMs(d.getDate(),d.getMonth())}${d.getFullYear()!==new Date().getFullYear()?(LANG==='en'&&MD?', ':' ')+d.getFullYear():''}, ${fmtHM(d.getHours()*60+d.getMinutes())}`;}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function colorOf(id){return COLORS[id]||COLORS.yellow;}
function lsGet(k){try{return localStorage.getItem(k)}catch{return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch{}}

