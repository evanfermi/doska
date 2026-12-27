/* ----- day view controls ----- */
$('dvBack').onclick=closeDayView;
$('dvPrev').onclick=()=>stepDayView(-1);
$('dvNext').onclick=()=>stepDayView(1);
$('dvMore').onclick=openDayMenu;
$('dvTpl').onclick=()=>openTplPicker({keys:[DV.key]});
$('dvToday').onclick=()=>{flushNotes();DV.pick=null;DV.key=todayKey();renderDay(true);updateDvBars();};
$('dvChips').addEventListener('click',e=>{const c=e.target.closest('[data-g]');if(c)openGroup(c.dataset.g);});
$('dnToggle').onclick=()=>{
  DV.noteOpen=!DV.noteOpen;lsSet('yearboard-noteopen',DV.noteOpen?'1':'0');
  if(!DV.noteOpen){flushNotes();const ta=$('dnText');if(document.activeElement===ta)ta.blur();}
  renderNote();
  if(DV.noteOpen&&!(S.notes[DV.key]||'').trim())setTimeout(()=>{try{$('dnText').focus();}catch{}},30);
  requestAnimationFrame(()=>setOff(DV.offset));
};
$('dnText').addEventListener('input',e=>{setNote(DV.key,e.target.value,false);fitNote();
  const t=e.target.value.trim(),pv=$('dnPrev');pv.classList.toggle('ph',!t);pv.textContent=t?firstLine(t):tr('Нет заметки. Нажми, чтобы написать');
  requestAnimationFrame(()=>setOff(DV.offset));});
setInterval(()=>{if(!DV.open)return;updateNow();calCheck();if(DV.key===todayKey()&&!tG&&(S.cfg.autoStripe||dayBlocks(DV.key).some(b=>b.rem)))renderBlocks();},30000);

