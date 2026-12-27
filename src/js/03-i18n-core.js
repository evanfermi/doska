const DICT=LANG==='en'?EN:null;
const I18N_MISS=new Set();window.__i18nMiss=I18N_MISS;
function trRaw(k){if(!DICT)return k;const v=DICT[k];if(v!=null)return v;if(/[а-яё]/i.test(k)&&!I18N_MISS.has(k)){I18N_MISS.add(k);console.warn('[i18n] missing:',k);}return k;}
const trFill=(r,a)=>a.length?r.replace(/\{(\d)\}/g,(_,i)=>a[i]):r;
function tr(s,...a){return trFill(trRaw(s),a);}
function trc(ctx,s,...a){const ck=ctx+'::'+s;return trFill(DICT&&DICT[ck]!=null?DICT[ck]:trRaw(s),a);}
const PL_EN={'день':['day','days'],'дне':['day','days'],'неделя':['week','weeks'],'группа':['group','groups'],'комментарий':['comment','comments'],'блок':['block','blocks'],'заметка':['note','notes'],'шаблон':['template','templates'],'напоминание':['reminder','reminders']};
/* dates: "30 ноября" / "November 30" or "30 November" */
const fDM=(d,m)=>LANG==='en'?(MD?`${MONTHS[m]} ${d}`:`${d} ${MONTHS[m]}`):`${d} ${MGEN[m]}`;
const fDMs=(d,m)=>LANG==='en'&&MD?`${MSHORT[m]} ${d}`:`${d} ${MSHORT[m]}`;
const fDMY=dt=>`${fDM(dt.getDate(),dt.getMonth())}${LANG==='en'&&MD?',':''} ${dt.getFullYear()}`;
const wdName=(dt,lower)=>{const w=WDFULL[dow(dt)];return lower&&LANG!=='en'?w.toLowerCase():w;};
/* week start: column of a date in the month grid, header order, week number of a row */
const colOf=dt=>WEEK_SUN?dt.getDay():dow(dt);
const wdOrder=()=>WEEK_SUN?[6,0,1,2,3,4,5]:[0,1,2,3,4,5,6];
const weekNo=dt=>isoWeek(WEEK_SUN&&dt.getDay()===0?new Date(dt.getFullYear(),dt.getMonth(),dt.getDate()+1):dt);
/* time display: 24h "14:30" or 12h "2:30 PM"; <input type=time> values always use hhmm() */
function hm12(m){m=((Math.round(m)%DAY)+DAY)%DAY;const h=Math.floor(m/60);return {h:(h%12)||12,mi:pad(m%60),ap:h<12?'AM':'PM'};}
function fmtHM(m){if(!H12)return hhmm(m);const t=hm12(m);return `${t.h}:${t.mi} ${t.ap}`;}
function fmtRange(a,b){if(!H12)return hhmm(a)+' – '+hhmmE(b);const x=hm12(a),y=hm12(b);a=Math.round(a);b=Math.round(b);
  return x.ap===y.ap&&b<DAY&&b-a<720?`${x.h}:${x.mi} – ${y.h}:${y.mi} ${y.ap}`:`${x.h}:${x.mi} ${x.ap} – ${y.h}:${y.mi} ${y.ap}`;}
function fmtRangeMd(a,b){return H12?fmtRange(a,b):hhmm(a)+'–'+hhmmE(b);}
function fmtLab(m,hour){if(!H12)return hhmm(m);const t=hm12(m);return hour?`${t.h} ${t.ap}`:`${t.h}:${t.mi}`;}
/* static markup: translate text nodes, labels and [data-i18n-html] blocks once at boot */
function i18nStatic(){
  document.documentElement.lang=LANG;
  if(!DICT)return;
  document.title=APP;
  const q=s=>document.querySelector(s);
  if(q('link[rel="manifest"]'))q('link[rel="manifest"]').href='manifest.en.webmanifest';
  if(q('meta[name="apple-mobile-web-app-title"]'))q('meta[name="apple-mobile-web-app-title"]').content=APP;
  if(q('meta[name="description"]'))q('meta[name="description"]').content='The whole year on one board: notes, groups of days and time blocks. Your data stays on your device.';
  document.body.querySelectorAll('[data-i18n-html]').forEach(e=>{e.innerHTML=trRaw(e.innerHTML.trim());});
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),ns=[];while(w.nextNode())ns.push(w.currentNode);
  for(const n of ns){const p=n.parentElement;if(!p||p.closest('script,style,[data-i18n-html]'))continue;const s=n.nodeValue,k=s.trim();if(k)n.nodeValue=s.replace(k,trRaw(k));}
  document.body.querySelectorAll('[aria-label],[title],[placeholder]').forEach(e=>{for(const a of ['aria-label','title','placeholder']){const v=e.getAttribute(a);if(v)e.setAttribute(a,trRaw(v));}});
}
