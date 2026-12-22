/* ================= feedback by mail ================= */
// Settings -> Help opens a ready letter in the mail app: no server, and the user sees all of the text before sending.
// Added on its own: app version, phone model, graphics mode. Never add notes, blocks or groups here.
const APP_VERSION='@@version@@'; // dev/build.mjs puts VERSION from sw.js here
const FEEDBACK_MAIL='evanfermi.media@gmail.com';
let DEVICE=deviceFromUA(navigator.userAgent||'');
// Chrome on Android writes "Android 10; K" for every phone and tells the real model only when asked
try{navigator.userAgentData.getHighEntropyValues(['model','platformVersion']).then(v=>{if(v.model)DEVICE=`${v.model}, Android ${parseInt(v.platformVersion)||''}`.trim();}).catch(()=>{});}catch{}
function deviceFromUA(u){
  const ipad=/iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1);
  if(ipad||/iPhone|iPod/.test(u)){
    // since iOS 26 the system version here is stuck at 18.x; Safari's own version is right, but an installed app has none
    const s=/Version\/([\d.]+)/.exec(u),o=/OS (\d+)_(\d+)/.exec(u);
    return (ipad?'iPad':'iPhone')+(s?`, iOS ${s[1]}`:o?`, iOS ${o[1]}.${o[2]}${+o[1]===18&&+o[2]>=6?'+':''}`:'');}
  const a=/Android ([\d.]+)(?:; ([^;)]+))?/.exec(u);
  if(a){const m=(a[2]||'').replace(/ Build.*/,'');return m==='K'?'Android':(/^(Mobile|Tablet)?$/.test(m)?'':m+', ')+'Android '+a[1];}
  return /Windows/.test(u)?'Windows':/CrOS/.test(u)?'ChromeOS':/Macintosh/.test(u)?'Mac':/Linux/.test(u)?'Linux':'?';
}
function feedbackHref(){
  const body=[tr('Что случилось или чего не хватает?'),'','','','---',`${tr('Версия')}: ${APP_VERSION}`,`${tr('Устройство')}: ${DEVICE}`,
    `${tr('Графика')}: ${tr(GFX_LITE?'Лёгкая':'Полная')}${GFX_PREF==='auto'?` (${tr('Авто')})`:''}`].join('\r\n');
  return `mailto:${FEEDBACK_MAIL}?subject=${encodeURIComponent(tr('Отзыв о Доске'))}&body=${encodeURIComponent(body)}`;
}
function copyMail(){
  const no=()=>toast(tr('Не получилось скопировать. Адрес: {0}',FEEDBACK_MAIL));
  try{navigator.clipboard.writeText(FEEDBACK_MAIL).then(()=>toast(tr('Адрес скопирован')),no);}catch{no();}
}
