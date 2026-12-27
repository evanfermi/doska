/* ================= block clipboard ================= */
let CLIP=null;
try{const c=JSON.parse(lsGet('doska-clip')||'null');if(Array.isArray(c)&&c.length)CLIP=cleanBlocks(c).map(b=>({title:b.title,start:b.start,dur:b.dur,color:b.color}));}catch{CLIP=null;}
function blocksWord(n){return `${n} ${plural(n,'блок','блока','блоков')}`;}
function setClip(list){
  CLIP=list&&list.length?list.map(b=>({title:b.title,start:b.start,dur:b.dur,color:b.color})).sort((a,b)=>a.start-b.start):null;
  try{if(CLIP)localStorage.setItem('doska-clip',JSON.stringify(CLIP));else localStorage.removeItem('doska-clip');}catch{}
  updateDvBars();renderBar();
}
function copyBlocks(list,quiet){if(!list.length)return;if(CUT)endMove();setClip(list);if(!quiet)toast(tr('Скопировано: {0}. Открой другой день и нажми «Вставить»',blocksWord(list.length)));}
function insertBlocks(keys,mode){
  let n=0;
  for(const k of keys){
    const ex=dayBlocks(k);if(mode==='skip'&&ex.length)continue;
    const base=mode==='replace'?[]:ex.slice();
    for(const b of CLIP)base.push({id:uid(),title:b.title,start:b.start,dur:b.dur,color:b.color,done:false});
    S.days[k]=base;persistDay(k);n++;
  }
  return n;
}
function openPaste(arg){
  if(!CLIP)return;
  const keys=arg.keys,busy=keys.filter(k=>dayBlocks(k).length);
  if(!busy.length){pasteApply(arg,'add');return;}
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Вставка блоков')}</div><div class="sh-title">${blocksWord(CLIP.length)} ${esc(arg.label||'')}</div><div class="sh-meta">${daysWord(keys.length)}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><div class="choice"><b>${tr('Уже есть блоки в {0} из {1}.',`${busy.length} ${plural(busy.length,'дне','днях','днях')}`,keys.length)}</b> ${tr('Что сделать с ними?')}
    <div class="row"><button class="btn" data-papply="add">${tr('Добавить к ним')}</button><button class="btn" data-papply="skip">${tr('Пропустить эти дни')}</button><button class="btn danger" data-papply="replace">${tr('Заменить')}</button></div></div></div>`;
  openSheet('paste',arg,html);
}
function pasteApply(arg,mode){
  const gone=mode==='replace'?arg.keys.flatMap(dayBlocks):[],n=insertBlocks(arg.keys,mode);
  buzz(12);if(DV.open)renderBlocks(true);decorate();
  if(arg.fromSel){S.sel.clear();S.mode='normal';decorateSel();renderBar();}
  if(sheetKind)closeSheet();
  calToast(n?tr('Вставлено: {0} в {1}',blocksWord(CLIP.length),daysWord(n)):tr('Все дни были заняты, ничего не вставлено'),gone);
}
$('dvPasteBtn').onclick=()=>{if(!CLIP||!DV.open)return;const k=DV.key;insertBlocks([k],'add');buzz(12);renderBlocks(true);decorateCell(k);toast(tr('Вставлено: {0}',blocksWord(CLIP.length)));};
$('dvPasteX').onclick=()=>{setClip(null);toast(tr('Буфер очищен'));};

