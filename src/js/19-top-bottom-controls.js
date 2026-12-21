/* ================= top/bottom controls ================= */
$('prevYear').onclick=()=>shiftRange(-1);
$('nextYear').onclick=()=>shiftRange(1);
$('settingsBtn').onclick=openSettings;
$('groupsBtn').onclick=openGroups;
$('zoomIn').onclick=()=>{board.classList.add('anim');zoomAt(innerWidth/2,innerHeight/2,V.s*1.6);setTimeout(()=>board.classList.remove('anim'),360);};
$('zoomOut').onclick=()=>{board.classList.add('anim');zoomAt(innerWidth/2,innerHeight/2,V.s/1.6);setTimeout(()=>board.classList.remove('anim'),360);};
$('fitBtn').onclick=()=>fitAll(true);
$('todayBtn').onclick=()=>{const now=new Date();ensureYear(now.getFullYear());requestAnimationFrame(()=>fitMonth(now.getFullYear(),now.getMonth(),true));};
let rT;window.addEventListener('resize',()=>{clearTimeout(rT);rT=setTimeout(()=>{if(!DV.open)apply();else{drawGrid();renderBlocks();setOff(DV.offset);}},100);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushAll();else{maybeNag();if(todayKey()!==builtToday){const v={...V};buildBoard();Object.assign(V,v);if(!DV.open)apply();}if(DV.open){renderDayHeader();renderBlocks();}}});
window.addEventListener('pagehide',flushAll);


