/* ----- day sheets ----- */
function dayLabel(k){const d=parseKey(k);return fDM(d.getDate(),d.getMonth());}
function openBlock(id,isNew){
  const b=findB(id);if(!b)return;
  const main=THEME==='classic'?PALETTES[3]:PALETTES[0],cur=b.color.toUpperCase(); // the theme's own palette is always in sight, the rest is one tap away
  const sw=p=>p.colors.map(c=>`<button class="bsw${c.toUpperCase()===cur?' on':''}" type="button" style="background:${c}" data-bc="${c}" aria-label="${p.name} ${c}"></button>`).join('');
  const html=`
  <div class="bk-top${GEAR?' pull':''}"><div class="sh-head"><div class="t"><div class="eyebrow">${isNew?tr('Новый блок'):tr('Блок')} · ${dayLabel(DV.key)}</div></div>
    ${GEAR?'':`<button class="sq danger" data-a="blkDel" aria-label="${tr('Удалить блок')}">${ICON_BIN}</button>`}<button class="sq" data-a="close" aria-label="${GEAR?tr('Сохранить и закрыть'):tr('Закрыть')}">${ICON_X}</button></div>
  <div class="bk-name"><input type="text" id="bName" class="nameInput" maxlength="120" placeholder="${tr('Название блока')}" autocomplete="off" enterkeyhint="done" aria-label="${tr('Название блока')}">${GEAR?'':`<button class="btn pri" data-a="blkSave">${tr('Сохранить')}</button>`}</div>${GEAR?`<p class="sec-note">${tr('Закрой карточку или потяни её вниз, всё сохранится')}</p>`:''}</div>
  <div class="sec timerow"><div class="timebox"><label for="bStart">${tr('Начало')}</label><input id="bStart" type="time" step="60"></div><div class="timebox"><label for="bEnd">${tr('Конец')}</label><input id="bEnd" type="time" step="60"></div></div>
  <div class="sec"><div class="swatches main">${sw(main)}<button class="bsw more" type="button" data-more="1" aria-expanded="false" aria-controls="moreColors" aria-label="${tr('Ещё цвета')}"></button></div>
    <div id="moreColors" hidden>${PALETTES.filter(p=>p!==main).map(p=>`<div class="pal"><p>${p.name}</p><div class="swatches">${sw(p)}</div></div>`).join('')}${customRowHTML(b.color)}</div></div>
  <div class="sec"><label class="toggle" for="bDone"><span>${tr('Выполнено')}</span><input type="checkbox" id="bDone"${b.done?' checked':''}></label>
    <label class="toggle" for="bRem" style="margin-top:8px"><span>${tr('Напомнить')}</span><input type="checkbox" id="bRem" aria-describedby="remNote"${b.rem?' checked':''}></label><p class="sec-note" id="remNote" role="status"></p></div>
  <div class="sec row">${GEAR?'':`<button class="btn" data-a="blkCopy">${tr('Копировать')}</button>`}<button class="btn" data-a="blkMove">${tr('В другой день')}</button><button class="btn" data-a="blkPick">${tr('Выбрать несколько')}</button></div>`;
  openSheet('block',id,html);
  $('bName').value=b.title;$('bStart').value=hhmm(b.start);$('bEnd').value=hhmm(b.start+b.dur);initPicker(b.color);syncMore();remNote();
  if(isNew)setTimeout(()=>{try{$('bName').focus();}catch{}},300);
}
// a color from the hidden palettes shows inside the button that opens them; screen readers hear which color is chosen
function syncMore(){
  const m=$('sheet').querySelector('.bsw.more'),on=$('sheet').querySelector('#moreColors .bsw.on');if(!m)return;
  m.classList.toggle('has',!!on);m.style.setProperty('--cur',on?on.dataset.bc:'transparent');m.setAttribute('aria-label',tr('Ещё цвета')+(on?': '+on.getAttribute('aria-label'):''));
  $('sheet').querySelectorAll('[data-bc]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('on'))));
}
function toggleMore(m){
  const box=$('moreColors'),open=box.hidden;box.hidden=!open;m.setAttribute('aria-expanded',String(open));
  if(open)requestAnimationFrame(()=>{try{box.scrollIntoView({block:'nearest',behavior:reduceMotion?'auto':'smooth'});}catch{}});
}
function openDayMenu(){
  const n=dayBlocks(DV.key).length;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('День')}</div><div class="sh-title">${dayLabel(DV.key)}</div><div class="sh-meta">${n?`${n} ${plural(n,'блок','блока','блоков')}`:tr('Блоков нет')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><label class="toggle" for="autoStripe"><span>${tr('Отмечать прошедшее полосками')}</span><input type="checkbox" id="autoStripe"${S.cfg.autoStripe?' checked':''}></label>
    <div class="sh-meta" style="margin-top:6px">${tr('Часть блока, через которую прошла линия текущего времени, заштриховывается. Прошедшие дни — целиком.')}</div></div>
  <div class="sec olist"><button class="opt" data-a="dayPick"${n?'':' disabled'}><b>${tr('Выбрать несколько блоков')}</b><span>${tr('Чтобы скопировать, перенести, сдвинуть или удалить их вместе')}</span></button>
    <button class="opt" data-a="dayCopyAll"${n?'':' disabled'}><b>${tr('Копировать все блоки дня')}</b><span>${n?blocksWord(n):tr('Блоков нет')}</span></button></div>
  <div class="sec olist"><button class="opt" data-a="openRems"><b>${tr('Напоминания')}</b><span>${remStatus()}</span></button></div>
  <div class="sec olist"><button class="opt" data-a="openTpls"${n?'':' disabled'}><b>${tr('Сохранить день как шаблон')}</b><span>${tr('Откроется список шаблонов с полем для названия')}</span></button></div>
  <div class="sec olist"><button class="opt" data-a="openGuideDay"><b>${tr('Как пользоваться')}</b><span>${tr('Жесты в дне: создать, перенести, растянуть, скопировать')}</span></button></div>
  <div class="sec"><button class="btn danger" data-a="clearDay"${n?'':' disabled'}>${tr('Очистить этот день')}</button></div>`;
  openSheet('daymenu',null,html);
}
function tplHours(t){const m=t.blocks.reduce((a,b)=>a+b.dur,0);return (Math.round(m/6)/10).toLocaleString(LANG==='en'?'en-US':'ru-RU');}
function openTplPicker(arg){
  const keys=arg.keys||[],single=keys.length===1&&DV.open&&keys[0]===DV.key;
  const ts=Object.entries(S.templates).sort((a,b)=>b[1].createdAt-a[1].createdAt);
  const cur=single?dayBlocks(keys[0]):[];
  const defName=single?`${WDFULL[dow(parseKey(keys[0]))]}`:'';
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Шаблоны дня')}</div><div class="sh-title">${single?tr('Вставить в {0}',dayLabel(keys[0])):trc('tpl','Вставить {0}',esc(arg.label||''))}</div>${single?'':`<div class="sh-meta">${daysWord(keys.length)}</div>`}</div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec">${ts.length?`<div class="glist">${ts.map(([id,t])=>`<div class="tplrow"><div class="gt"><div class="gn">${esc(t.name)}</div><div class="gm">${t.blocks.length} ${plural(t.blocks.length,'блок','блока','блоков')} · ${tr('{0} ч',tplHours(t))}</div><div class="tbar">${t.blocks.map(b=>`<b style="left:${(b.start/14.4).toFixed(2)}%;width:${Math.max(b.dur/14.4,.8).toFixed(2)}%;background:${b.color}"></b>`).join('')}</div></div><button class="btn" data-tuse="${id}"${keys.length?'':' disabled'}>${trc('tpl','Вставить')}</button><button class="x" data-tdel="${id}">${tr('Удалить')}</button></div>`).join('')}</div>`
    :`<div class="empty">${tr('Шаблонов пока нет. Открой день, разложи его по блокам и сохрани как шаблон.')}</div>`}
  <div id="tplChoice"></div></div>
  ${single?(cur.length?`<div class="sec"><h3>${tr('Сохранить этот день как шаблон')}</h3><div class="row"><input type="text" id="tplName" maxlength="80" placeholder="${tr('Название шаблона')}" style="flex:1;min-width:0" value="${esc(defName)}"><button class="btn pri" data-a="tplSave">${tr('Сохранить')}</button></div><div class="sh-meta" style="margin-top:6px">${cur.length} ${plural(cur.length,'блок','блока','блоков')}</div></div>`
    :`<div class="sec sh-meta">${tr('В этом дне нет блоков, сохранять в шаблон нечего.')}</div>`):''}`;
  openSheet('tpls',arg,html);
}
function applyTemplate(tid,mode){
  const arg=sheetArg,t=S.templates[tid];if(!t||!arg)return;
  const gone=mode==='replace'?arg.keys.flatMap(dayBlocks):[];let n=0;
  for(const k of arg.keys){
    const ex=dayBlocks(k);
    if(mode==='skip'&&ex.length)continue;
    const base=mode==='replace'?[]:ex.slice();
    for(const b of t.blocks)base.push({id:uid(),title:b.title,start:b.start,dur:b.dur,color:b.color,done:false});
    S.days[k]=base;persistDay(k);n++;
  }
  buzz(12);if(DV.open)renderBlocks(true);
  if(arg.fromSel){S.sel.clear();S.mode='normal';decorateSel();renderBar();}
  closeSheet();
  calToast(arg.keys.length===1?tr('Шаблон «{0}» вставлен',t.name):n?tr('Шаблон «{0}» вставлен в {1}',t.name,daysWord(n)):tr('Все дни были заняты, ничего не вставлено'),gone);
}
// undo for deleted blocks: adds them back to their day, whichever day is open by then
function restoreBlocks(k,list){
  const have=new Set(dayBlocks(k).map(b=>b.id));
  S.days[k]=[...dayBlocks(k),...list.filter(b=>!have.has(b.id))];persistDay(k);refreshDay(true);refreshSheet();
}
// what the two times in the sheet mean: an end of 00:00 is midnight
function blockTimes(st,en){if(en===0&&st>0)en=DAY;if(en<=st)en=st+MINDUR;const start=clamp(st,0,DAY-MINDUR);return {start,dur:clamp(en-start,MINDUR,DAY-start)};}
// times that were not touched stay as they are: a whole day reads 00:00–00:00
function cardTimes(b){
  const a=$('bStart').value,z=$('bEnd').value,st=parseHM(a),en=parseHM(z);
  return a===hhmm(b.start)&&z===hhmm(b.start+b.dur)?{start:b.start,dur:b.dur}:st===null||en===null?null:blockTimes(st,en);
}
// lenient: times that make no sense are left out
function readCard(b,lenient){
  const x=cardTimes(b)||(lenient?{start:b.start,dur:b.dur}:null),on=$('sheet').querySelector('.bsw.on');
  return x&&{title:$('bName').value.trim(),...x,color:on?on.dataset.bc:b.color,done:$('bDone').checked,rem:$('bRem').checked};
}
// what is typed in the sheet of a block goes into the block; null: the times make no sense; told: something important is in the toast
function saveBlock(v){
  const b=findB(sheetArg);v=v||readCard(b);
  if(!v){toast(tr('Проверь время начала и конца'));return null;}
  const {title,start,dur,color,done}=v;Object.assign(b,{title,start,dur,color,done});
  if($('sheet').querySelector('.bsw.on')){lsSet('yearboard-color',color);pushRecent(color);}
  const told=setRem(b,v.rem);
  persistDay(DV.key);renderBlocks();return {told};
}
function handleDayAction(act,a){
  if(act==='blkSave'||act==='blkCopy'||act==='blkMove'||act==='blkPick'){ // all of them take what has just been typed
    const id=sheetArg,b=findB(id);if(!b){closeSheet();return true;}
    const ok=saveBlock();if(!ok)return true;
    closeSheet();
    if(act==='blkCopy')copyBlocks([b],ok.told);else if(act==='blkMove')startMove([b]);else if(act==='blkPick')startPick(id);
    return true;
  }
  if(act==='blkDel'){
    if(Date.now()-sheetOpenAt<350)return true; // the second tap of a double tap on a block
    const k=DV.key,gone=dayBlocks(k).filter(b=>b.id===sheetArg);S.days[k]=dayBlocks(k).filter(b=>b.id!==sheetArg);persistDay(k);renderBlocks(true);closeSheet();toast(calNote(tr('Блок удалён'),gone),()=>restoreBlocks(k,gone));return true;
  }
  if(act==='clearDay'){
    const n=dayBlocks(DV.key).length;if(!n)return true;
    if(!a.classList.contains('armed')){a.classList.add('armed');a.textContent=tr('Удалить {0}? Нажми ещё раз',`${n} ${plural(n,'блок','блока','блоков')}`);setTimeout(()=>{if(a.isConnected){a.classList.remove('armed');a.textContent=tr('Очистить этот день');}},3500);return true;}
    const k=DV.key,gone=dayBlocks(k);S.days[k]=[];persistDay(k);renderBlocks(true);closeSheet();toast(calNote(tr('День очищен. Шаблоны остались'),gone),()=>restoreBlocks(k,gone));return true;
  }
  if(act==='openTpls'){openTplPicker({keys:[DV.key]});return true;}
  if(act==='dayPick'){startPick(null);return true;}
  if(act==='dayCopyAll'){const list=dayBlocks(DV.key);closeSheet();copyBlocks(list);return true;}
  if(act==='tplSave'){
    const list=dayBlocks(DV.key);if(!list.length)return true;
    const name=($('tplName').value||'').trim()||dayLabel(DV.key);const id=uid();
    S.templates[id]={name,blocks:list.map(b=>({title:b.title,start:b.start,dur:b.dur,color:b.color})),createdAt:Date.now()};
    persist('templates',id,{...S.templates[id]});openTplPicker(sheetArg);toast(tr('Шаблон сохранён'));return true;
  }
  return false;
}
function handleDaySheetClick(t){
  if(t.closest('[data-cp]')){togglePicker();return true;}
  const more=t.closest('[data-more]');if(more){toggleMore(more);return true;}
  const bsw=t.closest('[data-bc]');
  if(bsw){$('sheet').querySelectorAll('.bsw').forEach(x=>x.classList.toggle('on',x===bsw));syncMore();return true;}
  const tu=t.closest('[data-tuse]');
  if(tu){
    const tid=tu.dataset.tuse,arg=sheetArg,busy=arg.keys.filter(k=>dayBlocks(k).length);
    if(!busy.length){applyTemplate(tid,'add');return true;}
    const one=arg.keys.length===1;
    $('tplChoice').innerHTML=`<div class="choice"><b>${one?tr('В этом дне уже есть блоки.'):tr('Уже есть блоки в {0} из {1}.',`${busy.length} ${plural(busy.length,'дне','днях','днях')}`,arg.keys.length)}</b> ${tr('Что сделать с ними?')}
      <div class="row"><button class="btn" data-tapply="add" data-tid="${tid}">${tr('Добавить к ним')}</button>${one?'':`<button class="btn" data-tapply="skip" data-tid="${tid}">${tr('Пропустить эти дни')}</button>`}<button class="btn danger" data-tapply="replace" data-tid="${tid}">${tr('Заменить')}</button></div></div>`;
    {const sh=$('sheet');sh.scrollTop=sh.scrollHeight;}
    return true;
  }
  const pa=t.closest('[data-papply]');
  if(pa){pasteApply(sheetArg,pa.dataset.papply);return true;}
  const ta=t.closest('[data-tapply]');
  if(ta){applyTemplate(ta.dataset.tid,ta.dataset.tapply);return true;}
  const td=t.closest('[data-tdel]');
  if(td){
    if(!td.classList.contains('armed')){td.classList.add('armed');td.textContent=tr('Точно?');setTimeout(()=>{if(td.isConnected){td.classList.remove('armed');td.textContent=tr('Удалить');}},3000);return true;}
    const id=td.dataset.tdel,t0=S.templates[id];delete S.templates[id];persist('templates',id,null);openTplPicker(sheetArg);
    toast(tr('Шаблон удалён'),()=>{S.templates[id]=t0;persist('templates',id,t0);refreshSheet();});return true;
  }
  return false;
}

