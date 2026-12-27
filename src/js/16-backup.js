/* ================= backup ================= */
const DAYMS=864e5;
function downloadBlob(name,blob){
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),6e4); // Safari asks first, and the file is read only after the answer
}
function agoText(ts){if(!ts)return tr('ещё не сохранялась');const d=Math.floor((Date.now()-ts)/DAYMS);
  return d<=0?tr('сегодня'):d===1?tr('вчера'):tr('{0} назад',`${d} ${plural(d,'день','дня','дней')}`);}
function countsText(d){const n=Object.keys(d.notes).length,b=Object.keys(d.days).length,g=Object.keys(d.groups).length,t=Object.keys(d.templates).length;
  return `${n} ${plural(n,'заметка','заметки','заметок')} · ${tr('{0} с блоками',`${b} ${plural(b,'день','дня','дней')}`)} · ${g} ${plural(g,'группа','группы','групп')} · ${t} ${plural(t,'шаблон','шаблона','шаблонов')}`;}
function backupSave(){
  for(const [k,t] of [...noteTimers]){clearTimeout(t);noteTimers.delete(k);}
  const s=snapshot();
  const file={app:'doska',format:1,exportedAt:new Date().toISOString(),data:{notes:s.notes,groups:s.groups,days:s.days,templates:s.templates,cfg:s.cfg}};
  downloadBlob(`doska-backup-${todayKey()}.json`,new Blob([JSON.stringify(file)],{type:'application/json'}));
  lsSet('doska-last-backup',String(Date.now()));$('nag').hidden=true;writeNow();
  toast(tr('Копия сохранена в «Загрузки»'));
  if(sheetKind==='settings')openSettings();
}
let pendingImport=null;
function backupLoad(){
  const inp=document.createElement('input');inp.type='file';inp.accept='.json,.txt,.md,application/json,text/plain,text/markdown';
  inp.onchange=()=>{const f=inp.files&&inp.files[0];if(!f)return;
    if(f.size>20*1024*1024){toast(tr('Файл слишком большой для копии доски'));return;}
    const r=new FileReader();
    r.onload=()=>{let j=null;try{j=JSON.parse(String(r.result));}catch{}
      const raw=j&&j.app==='doska'&&j.data?j.data:j;
      if(!raw||typeof raw!=='object'||!('notes' in raw||'days' in raw||'groups' in raw||'templates' in raw)){toast(tr('Это не файл копии доски'));return;}
      pendingImport=cleanData(raw);openImportConfirm(j&&j.exportedAt);};
    r.onerror=()=>toast(tr('Не удалось прочитать файл'));
    r.readAsText(f);};
  inp.click();
}
function openImportConfirm(when){
  const d=pendingImport;const dt=when&&!isNaN(Date.parse(when))?new Date(when):null;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Восстановление')}</div><div class="sh-title">${tr('Заменить данные?')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><h3>${dt?tr('В копии от {0}',fDMY(dt)):tr('В копии')}</h3><div class="sh-meta">${countsText(d)}</div></div>
  <div class="sec"><h3>${tr('Сейчас на устройстве')}</h3><div class="sh-meta">${countsText(S)}</div></div>
  <div class="sec sh-meta">${tr('Текущие данные будут заменены копией. Если сомневаешься, сначала сохрани копию того, что есть сейчас.')}</div>
  <div class="sec row" style="justify-content:flex-end"><button class="btn" data-a="close">${tr('Отмена')}</button><button class="btn pri" data-a="importConfirm">${tr('Заменить')}</button></div>`;
  openSheet('import',null,html);
}
async function importConfirm(){
  if(!pendingImport)return;
  await idbPut('state-before-import',snapshot());
  applyData(pendingImport);pendingImport=null;endMove();
  await writeNow();
  closeSheet();
  if(DV.open)closeDayView();
  buildBoard();fitAll(false);
  toast(tr('Данные восстановлены'));
}
function maybeNag(){
  const now=Date.now(),last=+lsGet('doska-last-backup')||0,first=+lsGet('doska-first-use')||now,snooze=+lsGet('doska-nag-snooze')||0;
  $('nag').hidden=!$('inst').hidden||!(hasData()&&now-Math.max(last,first)>7*DAYMS&&now>snooze);
}
$('nagSave').onclick=backupSave;
$('nagLater').onclick=()=>{lsSet('doska-nag-snooze',String(Date.now()+3*DAYMS));$('nag').hidden=true;};

