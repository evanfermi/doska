/* ----- timeline gestures ----- */
let tG=null,tMom=null,tEdge=null,zoomT;
const stopMom=()=>{if(tMom){cancelAnimationFrame(tMom);tMom=null;}};
const stopEdge=()=>{if(tEdge){cancelAnimationFrame(tEdge);tEdge=null;}};
function yToMin(cy){const r=tl.getBoundingClientRect();return (cy-r.top+DV.offset)/ppm();}
function showZoom(){const z=$('zoomTag');z.textContent=tr('{0} px на час · шаг {1} мин',Math.round(DV.hourPx),snapStep());z.classList.add('show');clearTimeout(zoomT);zoomT=setTimeout(()=>z.classList.remove('show'),900);}
function cancelBlockG(){
  if(!tG)return;const g=tG;tG=null;clearTimeout(g.timer);stopEdge();layDown(g);
  if(g.team||g.type==='resize')renderBlocks();
}
// another finger presses a button while a block is held, the arrow to the next day for example: the block is laid down first
document.addEventListener('pointerdown',e=>{
  if(!tG||tG.type==='pinch'||tl.contains(e.target))return;
  if(tG.type==='pan')clearTimeout(tG.timer);else cancelBlockG();},true);
// Held for HOLD_LIFT a block can be dragged, and in pick mode all the picked ones go with it (g.team).
// Held on without moving, it shows a tick: let go now, and picking starts with this block.
const HOLD_LIFT=220,HOLD_PICK=420;
function liftBlock(){
  const g=tG,nodes=new Map([...tlc.querySelectorAll('.blk')].map(n=>[n.dataset.id,n]));
  if(!g||g.type!=='maybe'||g.moved||!nodes.has(g.b.id))return;
  const f=[...P.values()][0]||{x:g.x0,y:g.y0};g.type='block';g.hx=f.x;g.hy=g.lastY=f.y;
  const list=DV.pick&&DV.pick.has(g.b.id)?pickList():[g.b];
  g.team=list.map(b=>{
    const el=nodes.get(b.id),ghost=document.createElement('div');ghost.className='ghost';
    ghost.style.cssText=`top:${el.style.top};height:${el.style.height};left:${el.style.left};width:${el.style.width}`;
    tlc.appendChild(ghost);el.classList.add('lift');return {b,el,ghost,s0:b.start};});
  g.s0=g.b.start;g.lo=-Math.min(...list.map(b=>b.start));g.hi=DAY-Math.max(...list.map(b=>b.start+b.dur)); // no block leaves the day
  buzz(16);edgeLoop();if(GEAR)sideShow(g);
  if(!DV.pick)g.timer=setTimeout(()=>{if(tG===g&&!g.moved){g.long=true;g.el.classList.add('picked');buzz(8);}},HOLD_PICK-HOLD_LIFT);
}
function layDown(g){
  if(g.type==='gear'){gearEnd(g,false);return;}
  gearHide();
  if(g.el)g.el.classList.remove('lift');if(g.long)g.el.classList.remove('picked');
  for(const x of g.team||[]){x.ghost.remove();x.el.classList.remove('lift');}
  if(!g.moved||(g.type!=='block'&&g.type!=='resize'))return;
  persistDay(DV.key);if(g.team&&g.team.length>1&&g.b.start!==g.s0)shiftToast(g.team);
}
tl.addEventListener('pointerdown',e=>{
  if(e.button&&e.button!==0)return;
  if(DV.anim&&!BR)return;
  const ae=document.activeElement;if(ae&&ae.id==='dnText')ae.blur();
  try{tl.setPointerCapture(e.pointerId);}catch{}
  P.set(e.pointerId,{x:e.clientX,y:e.clientY});stopMom();
  if(BR){if(P.size>1)pinchStart();return;}
  if(P.size===2){
    if(tG&&tG.type!=='pan')cancelBlockG();
    if(tG)applyOff();
    tG={type:'pinch'};pinchStart();return;
  }
  if(P.size!==1)return;
  const grip=e.target.closest('.grip'),be=e.target.closest('.blk');
  if(be&&grip){const b=findB(be.dataset.id);if(!b)return;
    tG={type:'resize',el:be,b,x0:e.clientX,y0:e.clientY,moved:false,lastY:e.clientY};
    be.classList.add('lift');buzz(8);edgeLoop();return;}
  if(be){const b=findB(be.dataset.id);if(!b)return;
    tG={type:'maybe',el:be,b,x0:e.clientX,y0:e.clientY,t0:Date.now(),moved:false,grab:yToMin(e.clientY)-b.start,off0:DV.offset,vy:0,ly:e.clientY,lt:Date.now()};
    tG.timer=setTimeout(liftBlock,HOLD_LIFT);
    return;}
  tG={type:'pan',x0:e.clientX,y0:e.clientY,t0:Date.now(),off0:DV.offset,moved:false,vy:0,ly:e.clientY,lt:Date.now()};
  if(GEAR){const p=tG;p.timer=setTimeout(()=>gearStart(p),GEAR_HOLD);}
});
function tlMove(e){
  if(tG.type==='gear'){gearMove(e);return;}
  const dx=e.clientX-tG.x0,dy=e.clientY-tG.y0;
  if(tG.type==='maybe'&&Math.abs(dx)+Math.abs(dy)>8){tG.moved=true;clearTimeout(tG.timer);tG.type='pan';}
  if(tG.type==='pan'){
    const now=Date.now(),dt=now-tG.lt;if(dt>0){tG.vy=(e.clientY-tG.ly)/dt;tG.ly=e.clientY;tG.lt=now;}
    if(Math.abs(dx)+Math.abs(dy)>8)tG.moved=true;
    if(!tG.locked&&Math.abs(dx)+Math.abs(dy)>14){tG.locked=true;tG.horiz=Math.abs(dx)>Math.abs(dy)*1.6;}
    if(tG.horiz){DV.offset=clamp(tG.off0,0,maxOff());tlc.style.transform=`translate3d(${(dx*0.35).toFixed(1)}px,${(-DV.offset).toFixed(1)}px,0)`;}
    else setOff(tG.off0-dy);
    return;
  }
  if(tG.type==='block'){
    if(!tG.moved){ // a finger that only holds still trembles a little
      const ax=Math.abs(e.clientX-tG.hx),ay=Math.abs(e.clientY-tG.hy);
      if(!tG.side&&Math.hypot(ax,ay)<(GEAR?10:6))return;
      clearTimeout(tG.timer);if(tG.long){tG.long=false;tG.el.classList.remove('picked');}
      if(GEAR&&(tG.side||ax>ay*1.2)){tG.side=true;sideMove(tG,e.clientX);return;} // aside: copy or delete
      tG.moved=true;gearHide();
    }
    tG.lastY=e.clientY;dragUpd();return;}
  if(tG.type==='resize'){tG.lastY=e.clientY;tG.moved=true;resizeUpd();return;}
}
function dragUpd(){
  const d=clamp(snapM(yToMin(tG.lastY)-tG.grab)-tG.s0,tG.lo,tG.hi);
  for(const {b,el,s0} of tG.team){
    b.start=s0+d;el.style.top=(b.start*ppm()).toFixed(1)+'px';
    el.querySelector('.r').textContent=fmtRange(b.start,b.start+b.dur);
  }
}
function resizeUpd(){
  const b=tG.b,d=clamp(snapM(yToMin(tG.lastY)-b.start),MINDUR,DAY-b.start);
  b.dur=d;const hPx=Math.max(14,d*ppm()-2);
  tG.el.style.height=hPx.toFixed(1)+'px';tG.el.classList.toggle('tiny',hPx<36);
  tG.el.querySelector('.r').textContent=fmtRange(b.start,b.start+d);
}
function edgeLoop(){
  stopEdge();
  const step=()=>{
    if(!tG||(tG.type!=='block'&&tG.type!=='resize'&&tG.mode!=='len')){tEdge=null;return;}
    if(tG.moved&&tG.lastY!=null){const r=tl.getBoundingClientRect(),Z=64;let sp=0;
      if(tG.lastY<r.top+Z)sp=-(Z-(tG.lastY-r.top))/Z*9;else if(tG.lastY>r.bottom-Z)sp=(Z-(r.bottom-tG.lastY))/Z*9;
      if(tG.type==='gear'&&Math.abs(tG.lastY-tG.ey)<12)sp=0; // the lever went in close to the edge
      if(sp){const o=DV.offset;setOff(DV.offset+sp);if(DV.offset!==o)(tG.type==='block'?dragUpd:tG.type==='gear'?gearLen:resizeUpd)();}}
    tEdge=requestAnimationFrame(step);
  };
  tEdge=requestAnimationFrame(step);
}
function tlEnd(e){
  if(P.size)return;
  const g=tG;tG=null;clearTimeout(g.timer);stopEdge();
  const up=e.type==='pointerup';
  if(g.type==='gear'){gearEnd(g,up);return;}
  if(g.type==='block'||g.type==='resize'){
    layDown(g);
    if(g.side){sideEnd(g,up);return;}
    if(g.moved)renderBlocks();else if(up){if(g.long)startPick(g.b.id);else tapBlock(g.b.id);}
    return;
  }
  if(g.type==='maybe'){if(up&&!g.moved&&Date.now()-g.t0<500)tapBlock(g.b.id);return;}
  if(g.type==='pan'){
    if(g.horiz){applyOff();const dx=e.clientX-g.x0;if(up&&Math.abs(dx)>70)stepDayView(dx<0?1:-1);return;}
    if(up&&!g.moved&&Date.now()-g.t0<500){if(!DV.pick)createAt(g.y0);return;}
    let v=g.vy*16;
    if(Math.abs(v)>1){const stepM=()=>{DV.offset=clamp(DV.offset-v,0,maxOff());applyOff();v*=0.94;
      if(Math.abs(v)>0.4&&DV.offset>0&&DV.offset<maxOff())tMom=requestAnimationFrame(stepM);else tMom=null;};
      tMom=requestAnimationFrame(stepM);}
  }
}
tl.addEventListener('pointermove',fingerMove);
tl.addEventListener('pointerup',fingerUp);
tl.addEventListener('pointercancel',fingerUp);
tl.addEventListener('contextmenu',e=>e.preventDefault());
tl.addEventListener('wheel',e=>{
  e.preventDefault();stopMom();if(tG&&tG.type==='pan')clearTimeout(tG.timer);
  if(e.ctrlKey||e.metaKey){const mm=yToMin(e.clientY),r=tl.getBoundingClientRect();
    DV.hourPx=clamp(DV.hourPx*Math.exp(-e.deltaY*0.01),HOUR_MIN,HOUR_MAX);drawGrid();renderBlocks();
    setOff(mm*ppm()-(e.clientY-r.top));showZoom();lsSet('yearboard-hour',String(Math.round(DV.hourPx)));}
  else setOff(DV.offset+e.deltaY);
},{passive:false});
let freshBlock=null; // just made by a tap, its sheet is still open
function newBlock(cy){
  const k=DV.key,m=clamp(snapM(yToMin(cy)),0,DAY-30);
  const nb={id:uid(),title:'',start:m,dur:Math.min(60,DAY-m),color:lastColor(),done:false};
  (S.days[k]||(S.days[k]=[])).push(nb);persistDay(k);return nb;
}
function createAt(cy){const nb=newBlock(cy);renderBlocks();buzz(10);freshBlock=nb.id;openBlock(nb.id,true);}

