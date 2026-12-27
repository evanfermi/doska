/* ================= reminders through the phone's calendar =================
   Without a server a closed app cannot remind. Blocks marked by the user go to the phone's own calendar as one .ics file, and the phone reminds.
   b.rem: the user wants a reminder.
   b.cal={s,n,t}: what was handed over last. s: fingerprint of day, time and name ('' once the reminder is switched off), n: SEQUENCE, t: start of that event.
   The app never learns what the calendar did with the file, so everything can be sent again: the same UID with a higher SEQUENCE moves the event.
   Google Calendar takes the time of the reminder from its own settings and ignores the one in the file. */
const calSig=(k,b)=>crc32(new TextEncoder().encode([k,b.start,b.dur,b.title].join('|'))).toString(36);
const calTime=(k,m)=>{const d=parseKey(k);return new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,m).getTime();}; // by the clock on the wall, also when it is changed that day
const calSent=(k,b)=>!!b.cal&&b.cal.s===calSig(k,b)&&b.cal.t===calTime(k,b.start); // the time differs in another time zone
const calAhead=b=>!!(b.cal&&b.cal.s&&b.cal.t>Date.now()); // its event is in the calendar and still to come
const remWord=n=>`${n} ${plural(n,'напоминание','напоминания','напоминаний')}`;
function cleanCal(c){return c&&typeof c==='object'&&typeof c.s==='string'?{s:c.s.slice(0,12),n:clamp(Math.round(+c.n||0),0,1e9),t:+c.t||0}:null;}
// is there something to remind of; also a block completed early or moved into the past while its event is still ahead: the phone will ring
const remDue=(k,b)=>!!b.rem&&(calAhead(b)||(!b.done&&calTime(k,b.start)>Date.now()));
function remList(){
  const out=[];
  for(const k in S.days)for(const b of S.days[k])if(remDue(k,b))out.push({k,b,at:calTime(k,b.start),sent:calSent(k,b)});
  return out.sort((x,y)=>x.at-y.at);
}
const remWait=()=>remList().filter(x=>!x.sent);

/* ----- the file ----- */
const icsUtc=t=>new Date(t).toISOString().replace(/[-:]|\.\d+/g,'');
const icsEsc=s=>String(s).replace(/[\s\u0000-\u001f\u007f]+/g,' ').trim().replace(/[\\;,]/g,'\\$&');
function icsFold(s){ // lines of at most 75 bytes, never cut inside a character
  const enc=new TextEncoder(),out=[];let cur='',n=0;
  for(const ch of s){const l=enc.encode(ch).length;if(n+l>74){out.push(cur);cur=' ';n=1;}cur+=ch;n+=l;}
  out.push(cur);return out.join('\r\n');
}
function icsText(list){
  const now=icsUtc(Date.now()),out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Doska//Doska//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(const {k,b,at} of list){const name=icsEsc(b.title)||tr('Без названия');
    out.push('BEGIN:VEVENT',`UID:doska-${b.id.replace(/[^\w-]/g,'_')}@evanfermi.github.io`,`DTSTAMP:${now}`,`LAST-MODIFIED:${now}`,`SEQUENCE:${b.cal.n}`,`DTSTART:${icsUtc(at)}`,`DTEND:${icsUtc(Math.max(calTime(k,b.start+b.dur),at+MINDUR*6e4))}`,
      `SUMMARY:${name}`,'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${name}`,'TRIGGER:-PT10M','END:VALARM','END:VEVENT');}
  return out.concat('END:VCALENDAR').map(icsFold).join('\r\n')+'\r\n';
}
// SEQUENCE must grow even after an old backup was restored, or the calendar ignores the change: minutes since 2026, at least one more than last time
const calNext=b=>Math.max(b.cal?b.cal.n+1:0,Math.floor((Date.now()-Date.UTC(2026,0))/6e4));
// Android opens the calendar by itself when the page goes to the file; elsewhere that could leave the app, so the file is saved
function sendRem(list,asFile){
  if(!list.length){updateCalBar();refreshSheet();return;} // its time has come meanwhile
  for(const {k,b,at} of list)b.cal={s:calSig(k,b),n:calNext(b),t:at};
  const f=new File([icsText(list)],`doska-${todayKey()}.ics`,{type:'text/calendar'}),open=!asFile&&OS_GUESS==='android';
  writeNow();lsSet(CAL_OFF,'');
  if(open){const url=URL.createObjectURL(f),a=document.createElement('a');a.href=url;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6e4);}
  else downloadBlob(f.name,f);
  buzz(12);if(DV.open&&!tG)renderBlocks();updateCalBar();refreshSheet();
  toast(open?tr('Теперь подтверди в календаре'):tr('Файл сохранён. Открой его, и события появятся в календаре'),null,4500);
}
// the app cannot take an event out of the calendar: say so when a block with an event ahead is gone
function calNote(msg,gone){const n=gone.filter(calAhead).length;
  return n?`${msg}. ${n===1?tr('Событие осталось в календаре, удали его там'):tr('События остались в календаре, удали их там')}`:msg;}
function calToast(msg,gone){const m=calNote(msg,gone);toast(m,null,m===msg?0:4500);}

/* ----- the bell on a block, the note in its sheet, the bar under the day ----- */
const BELL='<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.8 2H4.2z"/><path d="M10 21.2h4"/>';
function bellHTML(k,b){
  const on=!!b.rem&&calSent(k,b);if(!on&&!remDue(k,b))return '';
  return `<svg class="bell${on?' on':''}" viewBox="0 0 24 24" role="img" aria-label="${on?tr('Напоминание отправлено в календарь'):tr('Напоминание ещё не отправлено')}">${BELL}</svg>`;
}
function remNote(){
  const n=$('remNote'),b=findB(sheetArg);if(!n||!b)return;
  const t=$('bRem').checked?remSays(b):'';if(n.textContent!==t)n.textContent=t; // read out by screen readers, so only when it changes
}
function remSays(b){
  const st=parseHM($('bStart').value),en=parseHM($('bEnd').value);if(st===null||en===null)return '';
  const k=DV.key,x=blockTimes(st,en),same=calSent(k,{cal:b.cal,...x,title:$('bName').value.trim()});
  return b.rem&&calAhead(b)?(same?tr('Отправлено в календарь. За сколько минут напомнить, меняется в настройках календаря'):tr('В календаре осталось прежнее. Сохрани блок и нажми внизу «Добавить в календарь», событие обновится'))
    :$('bDone').checked?tr('Блок уже выполнен, напоминания не будет')
    :calTime(k,x.start)<=Date.now()?tr('Это время уже прошло, напоминания не будет')
    :tr('Напомнит календарь телефона. Сохрани блок и нажми внизу «Добавить в календарь»: туда уйдут название и время');
}
$('sheet').addEventListener('input',()=>{if(sheetKind==='block')remNote();});
$('sheet').addEventListener('change',e=>{
  if(e.target.id==='bRem'&&e.target.checked)requestAnimationFrame(()=>{const n=$('remNote');if(n)try{n.scrollIntoView({block:'nearest',behavior:reduceMotion?'auto':'smooth'});}catch{}});
});
// after the sheet is saved: b.rem and what the calendar has; true: it has said that the event stays there
function setRem(b,on){
  const left=!on&&b.rem&&calAhead(b);
  if(on){b.rem=true;lsSet(CAL_OFF,JSON.stringify([...calOff()].filter(x=>!x.startsWith(b.id))));} // the sheet has promised the bar
  else{delete b.rem;if(b.cal)b.cal.s='';}
  if(left)toast(`${tr('Напоминание выключено')}. ${tr('Событие осталось в календаре, удали его там')}`,null,4500);
  return left;
}
const CAL_OFF='doska-cal-off',calTok=x=>x.b.id+calSig(x.k,x.b);
function calOff(){try{const a=JSON.parse(lsGet(CAL_OFF)||'[]');return new Set(Array.isArray(a)?a:[]);}catch{return new Set();}}
// only on a day that has something to send, and not again after the cross until something new is there
function updateCalBar(){
  const bar=$('dvCal'),wait=remWait(),off=calOff(),show=!DV.pick&&wait.some(x=>x.k===DV.key&&!off.has(calTok(x)));
  if(show)$('dvCalBtn').textContent=tr('Добавить в календарь: {0}',wait.length);
  if(bar.hidden===show){bar.hidden=!show;if(DV.open)requestAnimationFrame(()=>setOff(DV.offset));}
}
let calSoonOn=false; // saving many days at once updates the bar once
function calSoon(){if(calSoonOn)return;calSoonOn=true;queueMicrotask(()=>{calSoonOn=false;calCheck();});}
// the bar changes the height of the day: not while a finger is on it, but right after
let calLate=false;
function calCheck(){calLate=!!(tG||BR);if(!calLate)updateCalBar();}
function calAfter(){if(!calLate||tG||BR)return;calLate=false;if(DV.open)renderBlocks();updateCalBar();}
$('dvCalBtn').onclick=()=>sendRem(remWait());
$('dvCalX').onclick=()=>{lsSet(CAL_OFF,JSON.stringify(remWait().map(calTok)));updateCalBar();toast(tr('Отправить можно позже: «⋯» → «Напоминания»'),null,3500);};

/* ----- the list ----- */
function remStatus(){const all=remList(),w=all.filter(x=>!x.sent).length;
  return w?tr('Ждут отправки в календарь: {0}',w):all.length?tr('Всё отправлено: {0}',remWord(all.length)):tr('Включаются в карточке блока, напоминает календарь телефона');}
function openRems(){
  const all=remList(),w=all.filter(x=>!x.sent).length,Y=String(new Date().getFullYear()),MAX=100;
  const row=x=>`<div class="tplrow"><div class="gt"><div class="gn">${esc(x.b.title||tr('Без названия'))}</div><div class="gm">${shortDate(x.k)}${x.k.slice(0,4)===Y?'':' '+x.k.slice(0,4)} · ${fmtRange(x.b.start,x.b.start+x.b.dur)}</div></div><span class="remst${x.sent?'':' w'}">${x.sent?tr('отправлено'):x.b.cal&&x.b.cal.s?tr('изменилось'):tr('ждёт отправки')}</span></div>`;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Напоминания')}</div><div class="sh-title">${all.length?tr('Впереди {0}',remWord(all.length)):tr('Пока нет')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  ${all.length?`<div class="sec row">${w?`<button class="btn pri" data-a="remSend">${tr('Добавить в календарь: {0}',w)}</button>`:''}${all.length>w?`<button class="btn" data-a="remAgain">${tr('Отправить все ещё раз')}</button>`:''}</div>
  <div class="sec glist">${all.slice(0,MAX).map(row).join('')}${all.length>MAX?`<div class="sh-meta">${tr('И ещё {0}',all.length-MAX)}</div>`:''}</div>
  <p class="sec-note">${tr('За сколько минут напомнить, решает календарь. Это меняется в его настройках, в уведомлениях по умолчанию.')}</p>
  <p class="sec-note">${tr('Перенёс или переименовал блок? Отправь ещё раз, и событие сдвинется. Удалять события нужно в самом календаре.')}</p>
  ${OS_GUESS==='android'?`<div class="sec"><button class="opt" data-a="remFile"><b>${tr('Сохранить файлом')}</b><span>${tr('Если календарь не открылся сам. Файл появится в «Загрузках», открой его')}</span></button></div>`:''}`
  :`<div class="sec empty">${tr('Открой блок и включи «Напомнить». Напоминать будет календарь телефона, даже когда приложение закрыто.')}</div>`}`;
  openSheet('rems',null,html);
}
function handleRemAction(act){
  if(act==='openRems'){openRems();return true;}
  if(act==='remSend'){sendRem(remWait());return true;}
  if(act==='remAgain'){sendRem(remList());return true;}
  if(act==='remFile'){sendRem(remList(),true);return true;}
  return false;
}
