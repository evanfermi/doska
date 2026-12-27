/* ================= export ================= */
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC_T[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function makeZip(files){
  const enc=new TextEncoder(),parts=[],central=[];let off=0;
  const d=new Date();const dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF,dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
  for(const f of files){
    const nm=enc.encode(f.name),data=enc.encode(f.text),crc=crc32(data);
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,0,true);lh.setUint16(10,dt,true);lh.setUint16(12,dd,true);
    lh.setUint32(14,crc,true);lh.setUint32(18,data.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,nm.length,true);lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,dt,true);ch.setUint16(14,dd,true);
    ch.setUint32(16,crc,true);ch.setUint32(20,data.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    central.push(new Uint8Array(ch.buffer),nm);
    off+=30+nm.length+data.length;
  }
  const cs=central.reduce((a,b)=>a+b.length,0);
  const end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,cs,true);end.setUint32(16,off,true);
  return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:'application/zip'});
}
const EXP_ROOT=tr('Доска года');
const safeName=s=>(String(s||'').replace(/[\\/:*?"<>|#^\[\]]/g,' ').replace(/\s+/g,' ').trim().slice(0,80))||tr('Группа');
const yq=s=>JSON.stringify(String(s));
function dayTitle(k){const d=parseKey(k);return `${WDFULL[dow(d)]}, ${fDMY(d)}`;}
function groupNames(){const used={},out={};
  for(const [id,g] of Object.entries(S.groups).sort((a,b)=>a[1].createdAt-b[1].createdAt)){let base=safeName(g.name),n=base,i=2;while(used[n.toLowerCase()])n=`${base} ${i++}`;used[n.toLowerCase()]=1;out[id]=n;}
  return out;}
const noteKeys=()=>Object.keys(S.notes).filter(k=>S.notes[k]&&S.notes[k].trim()).sort();
const blockKeys=()=>Object.keys(S.days).filter(k=>S.days[k]&&S.days[k].length).sort();
const allDayKeys=()=>[...new Set([...noteKeys(),...blockKeys()])].sort();
function schedMd(k){return (S.days[k]||[]).slice().sort((a,b)=>a.start-b.start||a.dur-b.dur).map(b=>`- ${fmtRangeMd(b.start,b.start+b.dur)} ${(b.title||tr('Без названия')).replace(/\n/g,' ')}${b.done?' ✓':''}`).join('\n');}
function dayBodyMd(k){const note=(S.notes[k]||'').trim(),bl=S.days[k]||[];let out='';if(note)out+=note+'\n';if(bl.length)out+=(note?'\n':'')+tr('## Расписание')+'\n\n'+schedMd(k)+'\n';return out;}
const firstLine=t=>{const l=(t||'').trim().split('\n')[0];return l.length>80?l.slice(0,79)+'…':l;};
function commentMd(c){const lines=c.text.trim().split('\n');return `- **${fmtTime(c.at)}** — ${lines[0]}`+lines.slice(1).map(l=>'\n  '+l).join('');}
function buildObsidianFiles(){
  const names=groupNames(),dgm=dayGroupsMap(),files=[];
  for(const k of allDayKeys()){
    const gids=(dgm[k]||[]).filter(id=>S.groups[id]);
    const fm=['---',`date: ${k}`];
    if((S.days[k]||[]).length)fm.push(`blocks: ${S.days[k].length}`);
    if(gids.length){fm.push('groups:');gids.forEach(id=>fm.push(`  - ${yq(names[id])}`));}
    fm.push('tags:','  - '+tr('доска-года'),'---');
    let body=`# ${dayTitle(k)}\n\n${dayBodyMd(k)}`;
    if(gids.length)body+=`\n${tr('Группы:')} ${gids.map(id=>`[[${names[id]}]]`).join(', ')}\n`;
    files.push({name:`${EXP_ROOT}/${tr('Дни')}/${k}.md`,text:fm.join('\n')+'\n'+body});
  }
  for(const [id,g] of Object.entries(S.groups)){
    const days=[...g.days].sort();
    const fm=['---','type: '+tr('группа'),`color: ${g.color}`,`days: ${days.length}`];
    if(days.length)fm.push(`from: ${days[0]}`,`to: ${days[days.length-1]}`);
    fm.push('tags:','  - '+tr('доска-года/группа'),'---');
    let body=`# ${names[id]}\n\n${groupSpan(days)}\n\n## ${tr('Комментарии')}\n\n`;
    const cs=[...g.comments].sort((a,b)=>a.at-b.at);
    body+=cs.length?cs.map(commentMd).join('\n')+'\n':'_'+tr('Комментариев нет.')+'_\n';
    body+=`\n## ${tr('Дни')}\n\n`+(days.length?days.map(k=>`- [[${k}]]`+(S.notes[k]&&S.notes[k].trim()?` — ${firstLine(S.notes[k])}`:(S.days[k]||[]).length?` — ${S.days[k].length} ${plural(S.days[k].length,'блок','блока','блоков')}`:'')).join('\n')+'\n':'_'+tr('Дней нет.')+'_\n');
    files.push({name:`${EXP_ROOT}/${tr('Группы')}/${names[id]}.md`,text:fm.join('\n')+'\n'+body});
  }
  const gl=Object.entries(S.groups).sort((a,b)=>((a[1].days.slice().sort()[0]||'9')<(b[1].days.slice().sort()[0]||'9')?-1:1));
  let idx=`# ${EXP_ROOT}\n\n${tr('Экспорт от {0}. Заметок: {1}, дней с блоками: {2}, групп: {3}.',dayTitle(todayKey()),noteKeys().length,blockKeys().length,gl.length)}\n\n## ${tr('Группы')}\n\n`;
  idx+=gl.length?gl.map(([id,g])=>`- [[${names[id]}]] — ${groupSpan(g.days)}`).join('\n')+'\n':'_'+tr('Групп нет.')+'_\n';
  files.push({name:`${EXP_ROOT}/${EXP_ROOT}.md`,text:idx});
  return files;
}
function buildSingleMd(){
  const names=groupNames(),dgm=dayGroupsMap();
  let out=`# ${EXP_ROOT} — ${tr('заметки')}\n\n${tr('Экспорт от {0}',dayTitle(todayKey()))}\n`;
  let cy='',cm='';
  for(const k of allDayKeys()){
    const y=k.slice(0,4),m=+k.slice(5,7)-1,d=parseKey(k);
    if(y!==cy){cy=y;cm='';out+=`\n## ${y}\n`;}
    if(m!==cm){cm=m;out+=`\n### ${MONTHS[m]}\n`;}
    const gids=(dgm[k]||[]).filter(id=>S.groups[id]);
    out+=`\n#### ${fDM(d.getDate(),m)}, ${wdName(d,true)}${gids.length?` · ${gids.map(id=>names[id]).join(', ')}`:''}\n\n${dayBodyMd(k).replace(new RegExp('^'+tr('## Расписание'),'m'),'**'+tr('Расписание')+'**')}`;
  }
  const gl=Object.entries(S.groups);
  if(gl.length){out+=`\n## ${tr('Группы')}\n`;
    for(const [id,g] of gl){const cs=[...g.comments].sort((a,b)=>a.at-b.at);
      out+=`\n### ${names[id]}\n\n${groupSpan(g.days)}\n`+(cs.length?'\n'+cs.map(commentMd).join('\n')+'\n':'');}}
  return out;
}
function openExport(){
  flushNotes();
  const nN=noteKeys().length,nB=blockKeys().length,nG=Object.keys(S.groups).length,empty=!nN&&!nG&&!nB;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Экспорт')}</div><div class="sh-title">${tr('Заметки в Obsidian')}</div>
    <div class="sh-meta">${nN} ${plural(nN,'заметка','заметки','заметок')} · ${tr('{0} с блоками',`${nB} ${plural(nB,'день','дня','дней')}`)} · ${nG} ${plural(nG,'группа','группы','групп')}</div></div>
    <button class="sq" data-a="openSettings" aria-label="${tr('Назад')}">${ICON_L}</button>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  ${empty?'<div class="sec empty">'+tr('Пока нечего выгружать: напиши заметку, добавь блоки или создай группу.')+'</div>':''}
  <div class="sec olist">
    <button class="opt" data-a="expZip"${empty?' disabled':''}><b>${tr('Папка для Obsidian (.zip)')}</b><span>${tr('Отдельный файл на каждый день с заметкой или блоками (2026-10-13.md, как ежедневные заметки) с разделом «Расписание», файл на каждую группу с комментариями и ссылками на её дни.')}</span></button>
    <button class="opt" data-a="expMd"${empty?' disabled':''}><b>${tr('Один файл (.md)')}</b><span>${tr('Все дни по годам и месяцам: заметка и расписание, в конце группы с комментариями.')}</span></button>
    <button class="opt" data-a="expCopy"${empty?' disabled':''}><b>${tr('Скопировать текстом')}</b><span>${tr('Тот же Markdown, что в одном файле, в буфер обмена.')}</span></button>
  </div>
  <div class="sec sh-meta" id="expStatus" aria-live="polite"></div>
  <div class="sec sh-meta">${tr('Распакуй архив внутрь папки своего хранилища (vault). В Obsidian появится папка «{0}» с подпапками «{1}» и «{2}».',EXP_ROOT,tr('Дни'),tr('Группы'))}</div>`;
  openSheet('export',null,html);
}
async function saveExport(filename,data){
  const st=$('expStatus');const say=t=>{if(st)st.textContent=t;};
  try{downloadBlob(filename,data instanceof Blob?data:new Blob([data],{type:'text/markdown;charset=utf-8'}));say(tr('Файл сохранён в «Загрузки».'));}
  catch{say(tr('Не удалось сохранить файл. Нажми «Скопировать текстом» и вставь в Obsidian.'));}
}
function copyExport(){
  const text=buildSingleMd();const st=$('expStatus');
  const fallback=()=>{if(!st)return;st.innerHTML='<textarea id="copyBox" readonly></textarea><div style="margin-top:6px">'+tr('Выдели текст и скопируй вручную.')+'</div>';const b=$('copyBox');b.value=text;b.focus();b.select();};
  try{navigator.clipboard.writeText(text).then(()=>{if(st)st.textContent=tr('Скопировано. Вставь в новую заметку Obsidian.');},fallback);}catch{fallback();}
}
let newColor='yellow';
function openNewGroup(){
  const used=new Set(Object.values(S.groups).map(g=>g.color));newColor=COLOR_IDS.find(c=>!used.has(c))||COLOR_IDS[Object.keys(S.groups).length%COLOR_IDS.length];
  const ks=[...S.sel].sort();
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Новая группа')}</div><div class="sh-meta" style="margin-top:4px">${esc(groupSpan(ks))}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><h3>${tr('Название')}</h3><input type="text" id="ngName" class="nameInput" maxlength="60" placeholder="${tr('Например, Сессия')}"></div>
  <div class="sec"><h3>${tr('Цвет')}</h3><div class="swatches" id="ngColors">${COLOR_IDS.map(c=>`<button class="sw${c===newColor?' on':''}" style="--gf:${COLORS[c].f}" data-nc="${c}" aria-label="${c}"></button>`).join('')}</div></div>
  <div class="sec row" style="justify-content:flex-end"><button class="btn" data-a="close">${tr('Отмена')}</button><button class="btn pri" data-a="createGroup">${tr('Создать')}</button></div>`;
  openSheet('new',null,html);
  setTimeout(()=>{try{$('ngName').focus();}catch{}},60);
}
function openAddTo(){
  const gs=Object.entries(S.groups).sort((a,b)=>b[1].createdAt-a[1].createdAt);
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Добавить {0} в группу',daysWord(S.sel.size))}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><div class="glist">${gs.map(([id,g])=>`<button class="gitem" data-addto="${id}"><span class="sw" style="${gStyle(id)}"></span><span class="gt"><div class="gn">${esc(g.name)}</div><div class="gm">${esc(groupSpan(g.days))}</div></span></button>`).join('')}</div></div>`;
  openSheet('addto',null,html);
}
// redraws the open sheet after an undo; a template name being typed, focus and scroll are kept
function refreshSheet(){
  if(!sheetKind)return;
  if(sheetKind==='group'){if(!S.groups[sheetArg]){closeSheet();return;}renderComments();}
  else if(sheetKind==='groups')openGroups();
  else if(sheetKind==='daymenu')openDayMenu();
  else if(sheetKind==='rems')openRems();
  else if(sheetKind==='tpls'){
    const sh=$('sheet'),top=sh.scrollTop,old=$('tplName'),focus=old&&document.activeElement===old;
    openTplPicker(sheetArg);
    const n=$('tplName');if(old&&n){n.value=old.value;if(focus){n.focus();n.setSelectionRange(old.selectionStart,old.selectionEnd);}}
    sh.scrollTop=top;
  }
}

$('sheet').addEventListener('click',e=>{
  const t=e.target;
  const a=t.closest('[data-a]');
  const gchip=t.closest('[data-g]');
  if(a){
    const act=a.dataset.a;
    if(act==='close'){leaveSheet();return;}
    if(act==='openGuide'){openGuide(sheetKind==='settings'?'settings':null);return;}
    if(act==='openGuideDay'){openGuide(null);return;}
    if(act==='replayTips'){replayTips();return;}
    if(act==='openVideo'){openVideo();return;}
    if(handleVideoAction(act))return;
    if(act==='copyMail'){copyMail();return;}
    if(act==='openInstall'){openInstall(OS_GUESS);return;}
    if(act==='installDone'){lsSet('doska-inst-off','1');$('inst').hidden=true;closeSheet();return;}
    if(act==='installNow'){const ev=INSTALL_EVT;INSTALL_EVT=null;if(ev){ev.prompt();(ev.userChoice||Promise.resolve()).then(r=>{if(r&&r.outcome==='accepted'){lsSet('doska-inst-off','1');closeSheet();}else openInstall('android');});}return;}
    if(act==='openExport'){openExport();return;}
    if(act==='backupSave'){backupSave();return;}
    if(act==='backupLoad'){backupLoad();return;}
    if(act==='importConfirm'){importConfirm();return;}
    if(act==='openSettings'){openSettings();return;}
    if(act==='expZip'){saveExport(`${LANG==='en'?'doska':'doska-goda'}-${todayKey()}.zip`,makeZip(buildObsidianFiles()));return;}
    if(act==='expMd'){saveExport(`${EXP_ROOT} ${todayKey()}.md`,buildSingleMd());return;}
    if(act==='expCopy'){copyExport();return;}
    if(act==='startDec'){setRange(S.cfg.start-1,S.cfg.count,S.cfg.start-1);return;}
    if(act==='startInc'){setRange(S.cfg.start+1,S.cfg.count,S.cfg.start+S.cfg.count);return;}
    if(act==='cntDec'){setRange(S.cfg.start,S.cfg.count-1);return;}
    if(act==='cntInc'){setRange(S.cfg.start,S.cfg.count+1,S.cfg.start+S.cfg.count);return;}
    if(handleDayAction(act,a))return;
    if(handleRemAction(act))return;
    if(act==='createGroup'){
      const name=($('ngName').value||'').trim()||tr('Группа');const id=uid();
      S.groups[id]={name,color:newColor,days:[...S.sel].sort(),comments:[],createdAt:Date.now()};
      saveGroup(id);S.sel.clear();S.mode='normal';decorate();renderBar();openGroup(id);return;
    }
    if(act==='grpPaste'){const g=S.groups[sheetArg];if(!g||!CLIP)return;openPaste({keys:[...g.days].sort(),label:tr('в дни «{0}»',g.name)});return;}
    if(act==='grpTpl'){const g=S.groups[sheetArg];if(!g)return;openTplPicker({keys:[...g.days].sort(),label:tr('в дни «{0}»',g.name)});return;}
    if(act==='show'){const id=sheetArg,g=S.groups[id];closeSheet();hideDayInstant();if(!g||!g.days.length)return;
      const ks=[...g.days].sort();
      if(!ks.some(k=>onBoard(+k.slice(0,4))))ensureYear(+ks[0].slice(0,4));
      requestAnimationFrame(()=>fitKeys(ks.filter(k=>onBoard(+k.slice(0,4))),true));return;}
    if(act==='editDays'){const id=sheetArg,g=S.groups[id];closeSheet();hideDayInstant();if(!g)return;
      S.editGroup=id;S.mode='normal';S.sel=new Set(g.days);decorateSel();renderBar();
      requestAnimationFrame(()=>fitKeys(g.days.filter(k=>onBoard(+k.slice(0,4))),true));return;}
    if(act==='addComment'){const g=S.groups[sheetArg],ci=$('cInput');const v=ci.value.trim();if(!g||!v)return;
      g.comments.push({id:uid(),text:v,at:Date.now()});saveGroup(sheetArg);ci.value='';$('cAdd').disabled=true;renderComments();
      return;}
    if(act==='delGroup'){
      if(!a.classList.contains('armed')){a.classList.add('armed');a.textContent=tr('Точно удалить? Нажми ещё раз');setTimeout(()=>{if(a.isConnected){a.classList.remove('armed');a.textContent=tr('Удалить группу');}},3500);return;}
      const id=sheetArg,g=S.groups[id];delete S.groups[id];saveGroup(id);closeSheet();decorate();
      toast(tr('Группа удалена'),()=>{S.groups[id]=g;saveGroup(id);decorate();refreshSheet();});return;}
  }
  const del=t.closest('[data-del]');
  if(del){
    if(!del.classList.contains('armed')){del.classList.add('armed');del.textContent=tr('Точно?');setTimeout(()=>{if(del.isConnected){del.classList.remove('armed');del.textContent=tr('Удалить');}},3000);return;}
    const id=sheetArg,g=S.groups[id];if(!g)return;const gone=g.comments.filter(c=>c.id===del.dataset.del);g.comments=g.comments.filter(c=>c.id!==del.dataset.del);saveGroup(id);renderComments();
    toast(tr('Комментарий удалён'),()=>{g.comments.push(...gone);saveGroup(id);refreshSheet();});return;
  }
  if(handleDaySheetClick(t))return;
  const osb=t.closest('[data-os]');
  if(osb&&sheetKind==='install'){openInstall(osb.dataset.os);return;}
  const gx=t.closest('button[data-gq]');
  if(gx&&sheetKind==='settings'){if(gx.dataset.gq!==GFX_PREF)setGfx(gx.dataset.gq);return;}
  const th=t.closest('[data-th]');
  if(th){if(th.dataset.th!==THEME)setTheme(th.dataset.th);return;}
  const lg=t.closest('[data-lang]');
  if(lg){const nv=LANGS.includes(lg.dataset.lang)?lg.dataset.lang:undefined;if(nv===LOC.lang)return;setLoc({lang:nv});if((nv||autoLang())===LANG){openSettings();return;}reloadSafe();return;}
  const wk=t.closest('[data-wk]');
  if(wk){setLoc({week:wk.dataset.wk});WEEK_SUN=wk.dataset.wk==='sun';regionChanged();return;}
  const tf=t.closest('[data-tf]');
  if(tf){setLoc({time:tf.dataset.tf});H12=tf.dataset.tf==='12';regionChanged();return;}
  const df=t.closest('[data-df]');
  if(df){setLoc({date:df.dataset.df});MD=df.dataset.df==='md';regionChanged();return;}
  const ps=t.closest('[data-ps]');
  if(ps){S.cfg.pastStyle=ps.dataset.ps;saveCfg();applyPast();openSettings();return;}
  const lay=t.closest('[data-lay]');
  if(lay){if(S.cfg.layout!==lay.dataset.lay){S.cfg.layout=lay.dataset.lay;saveCfg();buildBoard();fitAll(true);}openSettings();return;}
  const sw=t.closest('[data-c]');
  if(sw&&sheetKind==='group'){const g=S.groups[sheetArg];g.color=sw.dataset.c;saveGroup(sheetArg);decorate();
    $('sheet').querySelectorAll('[data-c]').forEach(b=>b.classList.toggle('on',b===sw));return;}
  const nc=t.closest('[data-nc]');
  if(nc){newColor=nc.dataset.nc;$('sheet').querySelectorAll('[data-nc]').forEach(b=>b.classList.toggle('on',b===nc));return;}
  const add=t.closest('[data-addto]');
  if(add){const id=add.dataset.addto,g=S.groups[id];if(!g)return;const set=new Set(g.days);const before=set.size;for(const k of S.sel)set.add(k);
    g.days=[...set].sort();saveGroup(id);const added=set.size-before;S.sel.clear();S.mode='normal';decorate();renderBar();closeSheet();
    toast(added?tr('Добавлено {0} в «{1}»',daysWord(added),g.name):tr('Эти дни уже были в группе'));return;}
  if(gchip){openGroup(gchip.dataset.g);return;}
});
$('sheet').addEventListener('change',e=>{if(e.target.id==='gearOn'){setGear(e.target.checked);return;}if(e.target.id==='vidHide'&&VID){VID.hide=e.target.checked;lsSet(VID_KEY,VID.hide?'1':'');videoPreview();return;}if(e.target.id==='autoStripe'){S.cfg.autoStripe=e.target.checked;saveCfg();if(DV.open)renderBlocks();return;}if(e.target.id==='pastOn'){S.cfg.pastOn=e.target.checked;saveCfg();applyPast();const sg=$('pastSeg');if(sg)sg.hidden=!S.cfg.pastOn;}});
// 229: this Enter only ends a word of an input method. Not isComposing: Android may set it for "Done" as well
$('sheet').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.keyCode===229)return;if(e.target.id==='ngName'){e.preventDefault();$('sheet').querySelector('[data-a="createGroup"]').click();}else if(e.target.id==='bName'){e.preventDefault();const s=$('sheet').querySelector('[data-a="blkSave"]');if(s)s.click();else leaveSheet();}else if(e.target.id==='tplName'){e.preventDefault();const b=$('sheet').querySelector('[data-a="tplSave"]');b&&b.click();}});

function vvFix(){
  const vv=window.visualViewport;const w=$('sheetWrap');if(!vv){return;}
  const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);
  w.style.bottom=kb+'px';$('toast').style.marginBottom=kb+'px';$('sheet').style.maxHeight=Math.round(vv.height*0.88)+'px';
}
if(window.visualViewport){visualViewport.addEventListener('resize',vvFix);visualViewport.addEventListener('scroll',vvFix);}

// toast(msg) is a plain message; toast(msg,undo) adds an "Undo" button and stays longer.
// undo() must put back only what was deleted, since the user may have changed other things meanwhile.
const UNDO_MS=5000;
let toastT;function toast(msg,undo,ms){
  const t=$('toast');t.textContent=msg;t.classList.toggle('act',!!undo);t.hidden=false;clearTimeout(toastT);
  if(undo){const b=el('button','undo');b.type='button';b.textContent=tr('Отменить');
    b.onclick=()=>{clearTimeout(toastT);t.hidden=true;buzz(12);undo();};t.appendChild(b);}
  toastT=setTimeout(()=>t.hidden=true,undo?UNDO_MS:ms||2600);
}


