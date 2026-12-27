/* ================= several blocks at once =================
   DV.pick: ids of the blocks picked in the open day. They are copied, moved to another day, shifted along the day (18b) or deleted together.
   CUT={k,ids}: blocks of the day k on their way to another day. They stay where they are until “Move here”, so giving up loses nothing.
   A moved block keeps its id, and with it its reminder: sent again, the event in the calendar moves instead of doubling. */
let CUT=null;
const pickList=()=>DV.pick?dayBlocks(DV.key).filter(b=>DV.pick.has(b.id)):[];
const cutList=()=>CUT?dayBlocks(CUT.k).filter(b=>CUT.ids.has(b.id)):[];
function updateDvBars(){
  const pick=!!DV.pick,cut=pick?0:cutList().length,turned=$('dvPick').hidden===pick;
  $('dvPick').hidden=!pick;$('dvMove').hidden=!cut;$('dvPaste').hidden=pick||!!cut||!CLIP;$('dvBot').hidden=pick||!!cut||!!CLIP;
  if(pick){
    const n=pickList().length;$('dvPickMsg').textContent=n?tr('Выбрано: {0}',blocksWord(n)):tr('Нажимай на блоки');
    for(const id of ['dvPickCopy','dvPickMove','dvPickDel'])$(id).disabled=!n;
    $('dvPickAll').disabled=n===dayBlocks(DV.key).length;
  }
  if(cut){
    const here=CUT.k!==DV.key;$('dvMoveMsg').hidden=here;$('dvMoveBtn').hidden=!here;
    $('dvMoveMsg').textContent=here?'':cutHint(cut);$('dvMoveBtn').textContent=tr('Перенести сюда: {0}',blocksWord(cut));
  }
  if(CLIP)$('dvPasteBtn').textContent=tr('Вставить {0}',blocksWord(CLIP.length));
  updateCalBar();
  if(turned&&DV.open)requestAnimationFrame(()=>setOff(DV.offset)); // this bar is higher than the others
}

/* ----- picking ----- */
function startPick(id){
  DV.pick=new Set(id?[id]:[]);closeSheet();updateDvBars();renderBlocks();
  const b=id&&findB(id);if(b){const low=b.start*ppm()+44-tlH();if(DV.offset<low)setOff(low);} // the bar must not cover the block under the finger
}
function endPick(){cancelBlockG();DV.pick=null;renderBlocks();updateDvBars();}
function markPicked(){tlc.querySelectorAll('.blk').forEach(n=>n.classList.toggle('picked',DV.pick.has(n.dataset.id)));updateDvBars();buzz(6);}
function tapBlock(id){
  if(!DV.pick){openBlock(id);return;}
  if(!DV.pick.delete(id))DV.pick.add(id);markPicked();
}
function removeBlocks(gone){
  const k=DV.key,ids=new Set(gone.map(b=>b.id));if(!gone.length)return;
  DV.pick=null;S.days[k]=dayBlocks(k).filter(b=>!ids.has(b.id));persistDay(k);updateDvBars();renderBlocks(true);buzz(12);
  toast(calNote(tr('Удалено: {0}',blocksWord(gone.length)),gone),()=>restoreBlocks(k,gone));
}
// after picked blocks were dragged along the day; team: [{b,s0}], s0 is where the block began before
function shiftToast(team){
  const k=DV.key,back=new Map(team.map(x=>[x.b.id,{now:x.b.start,was:x.s0}]));
  toast(tr('Сдвинуто: {0}',blocksWord(team.length)),()=>{
    for(const b of dayBlocks(k)){const x=back.get(b.id);if(x&&b.start===x.now)b.start=Math.min(x.was,DAY-b.dur);}
    persistDay(k);closeCard(back);refreshDay();refreshSheet();});
}

/* ----- to another day ----- */
const cutHint=n=>tr('Открой день, куда перенести {0}',blocksWord(n));
function startMove(list){
  if(!list.length)return;
  CUT={k:DV.key,ids:new Set(list.map(b=>b.id))};DV.pick=null;barsChanged();renderBlocks();buzz(8);
}
function endMove(){CUT=null;barsChanged();if(DV.open)renderBlocks();}
// blocks were changed, maybe the ones that are picked or on their way
function barsChanged(){if(!cutList().length)CUT=null;if(DV.pick&&!dayBlocks(DV.key).length)DV.pick=null;updateDvBars();renderBar();}
// undo has changed the block whose card is open: the card shows what is no longer true
function closeCard(ids){if(sheetKind==='block'&&ids.has(sheetArg))closeSheet();}
function relocate(ids,from,to){
  const go=dayBlocks(from).filter(b=>ids.has(b.id));if(!go.length)return;
  S.days[from]=dayBlocks(from).filter(b=>!ids.has(b.id));S.days[to]=[...dayBlocks(to),...go];
  persistDay(from);persistDay(to);
}
function moveHere(){
  const list=cutList(),to=DV.key;if(!list.length||CUT.k===to)return;
  const {k:from,ids}=CUT,y=Math.min(...list.map(b=>b.start))*ppm();
  CUT=null;relocate(ids,from,to);barsChanged();
  if(y<DV.offset||y>DV.offset+tlH()-60)setOff(y-tlH()*.3); // show where they have landed
  renderBlocks(true);buzz(12);
  toast(tr('Перенесено: {0}',blocksWord(list.length)),()=>{relocate(ids,to,from);closeCard(ids);refreshDay(true);refreshSheet();});
}
$('dvPickCancel').onclick=endPick;
$('dvPickAll').onclick=()=>{DV.pick=new Set(dayBlocks(DV.key).map(b=>b.id));markPicked();};
$('dvPickCopy').onclick=()=>{const list=pickList();if(!list.length)return;endPick();copyBlocks(list);};
$('dvPickMove').onclick=()=>startMove(pickList());
$('dvPickDel').onclick=()=>removeBlocks(pickList());
$('dvMoveBtn').onclick=moveHere;
$('dvMoveX').onclick=endMove;
