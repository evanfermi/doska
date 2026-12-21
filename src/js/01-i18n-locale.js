/* ================= i18n + regional formats ================= */
const LOC_KEY='doska-locale',LANGS=['ru','en'];
const LOC=(()=>{let o=null;try{o=JSON.parse(localStorage.getItem(LOC_KEY)||'null');}catch{}
  if(!o||typeof o!=='object'){
    let old=false;try{old=!!(localStorage.getItem('yearboard-cfg')||localStorage.getItem('yearboard-v1'));}catch{}
    o=old?{lang:'ru',week:'mon',time:'24'}:{}; // existing installs keep the old look until changed in settings
    try{localStorage.setItem(LOC_KEY,JSON.stringify(o));}catch{}
  }
  return o;})();
const NAVL=(()=>{try{return (navigator.languages&&navigator.languages[0])||navigator.language||'en';}catch{return 'en';}})();
const autoLang=()=>/^ru(-|_|$)/i.test(NAVL)?'ru':'en';
const LANG=LANGS.includes(LOC.lang)?LOC.lang:autoLang();
const REGION=(()=>{try{return (new Intl.Locale(NAVL).maximize().region||'').toUpperCase();}catch{const m=/[-_]([a-z]{2})(?:$|[-_])/i.exec(NAVL);return m?m[1].toUpperCase():'';}})();
const SUN_REGIONS=['US','CA','MX','BR','JP','IL','PH','KR','TW','HK','MO','IN','ZA','SA','AR','CO','PE','VE','GT','HN','NI','PA','DO','PR','SV','PY','BO','EC','KE','TH','KH','LA','PK','BD','NP','ET','JM','TT','BS','BZ','ZW','GU','AS','VI','UM','MH','FM','PW','WS'];
let WEEK_SUN=LOC.week==='sun'?true:LOC.week==='mon'?false:(()=>{try{const l=new Intl.Locale(NAVL);const w=typeof l.getWeekInfo==='function'?l.getWeekInfo():l.weekInfo;if(w&&w.firstDay)return w.firstDay===7;}catch{}return SUN_REGIONS.includes(REGION);})();
let H12=LOC.time==='12'?true:LOC.time==='24'?false:(()=>{try{const o=new Intl.DateTimeFormat(NAVL,{hour:'numeric'}).resolvedOptions();return o.hourCycle?(o.hourCycle==='h11'||o.hourCycle==='h12'):!!o.hour12;}catch{return false;}})();
let MD=LOC.date==='md'?true:LOC.date==='dm'?false:['US','PH','CA','FM','MH','PW','GU','AS','VI','UM','PR'].includes(REGION);
function setLoc(p){Object.assign(LOC,p);for(const k of Object.keys(LOC))if(LOC[k]==null)delete LOC[k];try{localStorage.setItem(LOC_KEY,JSON.stringify(LOC));}catch{}}
const APP=LANG==='en'?'Doska':'Доска';
