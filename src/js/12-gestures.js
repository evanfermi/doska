/* ================= gestures ================= */
// The board and the timeline act when the finger lifts, and may open a sheet or a day right under it.
// The browser then sends its own mouse press and click to whatever is there now: a button nobody aimed at. Drop them.
let tapArea=null,tapEnd=0;
document.addEventListener('pointerdown',e=>{if(e.isPrimary)tapArea=e.target.closest?e.target.closest('#vp,#tl'):null;},true);
document.addEventListener('pointerup',e=>{if(e.isPrimary)tapEnd=Date.now();},true); // only the first finger makes clicks
for(const type of ['mousedown','mouseup','click'])document.addEventListener(type,e=>{
  if(tapArea&&e.isTrusted&&e.detail&&Date.now()-tapEnd<600&&!tapArea.contains(e.target)){e.preventDefault();e.stopPropagation();}},true);
const P=new Map();let gst=null,lpTimer=null,edgeRAF=null,lastPt=null;
function hitTest(x,y){
  syncDom();
  const t=document.elementFromPoint(x,y);if(!t||!board.contains(t))return null;
  const ch=t.closest('.chip');if(ch)return {kind:'group',id:ch.dataset.g};
  const d=t.closest('.day');if(d)return {kind:'day',key:d.dataset.k};
  const w=t.closest('.wk');if(w)return {kind:'week',key:w.dataset.week};
  const mt=t.closest('.mtitle');if(mt)return {kind:'month',m:+mt.dataset.m,y:+mt.dataset.y};
  const yh=t.closest('.yhead');if(yh)return {kind:'year',y:+yh.dataset.y};
  const ad=t.closest('.addyear');if(ad)return {kind:'add',dir:ad.dataset.add};
  return null;
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
vp.addEventListener('pointerdown',e=>{
  if(e.button&&e.button!==0)return;
  try{vp.setPointerCapture(e.pointerId);}catch{}
  P.set(e.pointerId,{x:e.clientX,y:e.clientY});
  stopFlight();
  if(P.size===1){
    const hit=hitTest(e.clientX,e.clientY);
    gst={type:'pending',sx:e.clientX,sy:e.clientY,ox:V.x,oy:V.y,hit};
    clearTimeout(lpTimer);
    if(hit&&hit.kind==='day')lpTimer=setTimeout(()=>startRange(hit.key),420);
  }else if(P.size===2){
    clearTimeout(lpTimer);
    if(gst&&gst.type==='range')endRange();
    const [a,b]=[...P.values()];
    gst={type:'pinch',d0:Math.max(dist(a,b),1),s0:V.s,m0:mid(a,b),x0:V.x,y0:V.y};
  }
});
vp.addEventListener('pointermove',e=>{
  if(!P.has(e.pointerId))return;
  P.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!gst)return;
  if(gst.type==='pending'){
    if(Math.hypot(e.clientX-gst.sx,e.clientY-gst.sy)>8){clearTimeout(lpTimer);gst.type='pan';}
    else return;
  }
  if(gst.type==='pan'||gst.type==='pinch')gfxWatch(()=>!!gst&&(gst.type==='pan'||gst.type==='pinch'));
  if(gst.type==='pan'){V.x=gst.ox+(e.clientX-gst.sx);V.y=gst.oy+(e.clientY-gst.sy);apply();}
  else if(gst.type==='pinch'&&P.size>=2){
    const [a,b]=[...P.values()];const m=mid(a,b);gst.lm=m;
    const raw=gst.s0*dist(a,b)/gst.d0;
    if(raw>MAX_S*1.16&&!selecting()){const h=hitTest(m.x,m.y);if(h&&h.kind==='day'){gst={type:'dead'};openDayView(h.key);return;}}
    const ns=clamp(raw,MIN_S,MAX_S*1.22);
    const bx=(gst.m0.x-gst.x0)/gst.s0,by=(gst.m0.y-gst.y0)/gst.s0;
    V.s=ns;V.x=m.x-bx*ns;V.y=m.y-by*ns;apply();
  }else if(gst.type==='range'){lastPt={x:e.clientX,y:e.clientY};rangeMove();edgeCheck();}
});
function endPointer(e){
  if(!P.has(e.pointerId))return;
  P.delete(e.pointerId);clearTimeout(lpTimer);
  if(!gst)return;
  if(gst.type==='pinch'&&P.size<2&&V.s>MAX_S){const m=gst.lm||{x:innerWidth/2,y:innerHeight/2};zoomAt(m.x,m.y,MAX_S,320);}
  if(gst.type==='pending'&&e.type==='pointerup'&&P.size===0){const h=gst.hit;gst=null;handleTap(h);return;}
  if(gst.type==='range'){endRange();}
  if(gst&&gst.type==='pinch'&&P.size===1){const p=[...P.values()][0];gst={type:'pan',sx:p.x,sy:p.y,ox:V.x,oy:V.y};return;}
  if(P.size===0)gst=null;
}
vp.addEventListener('pointerup',endPointer);
vp.addEventListener('pointercancel',endPointer);
vp.addEventListener('wheel',e=>{
  e.preventDefault();if(flight&&!flight.wheel)stopFlight();
  if(e.ctrlKey||e.metaKey)zoomAt(e.clientX,e.clientY,V.s*Math.exp(-e.deltaY*0.01));
  else if(Math.abs(e.deltaY)>40&&!e.shiftKey&&e.deltaMode===0&&Number.isInteger(e.deltaY))zoomAt(e.clientX,e.clientY,V.s*Math.exp(-e.deltaY*0.0018),160,true); // mouse wheel: glide between notches
  else {V.x-=e.deltaX;V.y-=e.deltaY;apply();}
},{passive:false});
vp.addEventListener('contextmenu',e=>e.preventDefault());

/* range selection (long press + drag) */
let range=null;
function startRange(key){
  if(!gst||gst.type!=='pending'||P.size!==1)return;
  gst.type='range';range={base:new Set(S.sel),a:key,b:key};
  try{navigator.vibrate&&navigator.vibrate(12);}catch{}
  lastPt={x:gst.sx,y:gst.sy};applyRange();
}
function rangeMove(){const h=lastPt&&hitTest(lastPt.x,lastPt.y);if(h&&h.kind==='day'&&h.key!==range.b){range.b=h.key;applyRange();}}
function applyRange(){S.sel=new Set(range.base);for(const k of rangeKeys(range.a,range.b))S.sel.add(k);decorateSel();renderBar();}
function endRange(){cancelAnimationFrame(edgeRAF);edgeRAF=null;range=null;if(gst)gst=null;renderBar();}
function edgeCheck(){
  if(edgeRAF||!lastPt)return;
  const step=()=>{
    if(!gst||gst.type!=='range'||!lastPt){edgeRAF=null;return;}
    const E=56,sp=14;let dx=0,dy=0;
    if(lastPt.x<E)dx=sp;else if(lastPt.x>innerWidth-E)dx=-sp;
    if(lastPt.y<E+40)dy=sp;else if(lastPt.y>innerHeight-E-40)dy=-sp;
    if(!dx&&!dy){edgeRAF=null;return;}
    V.x+=dx;V.y+=dy;apply();rangeMove();edgeRAF=requestAnimationFrame(step);
  };
  edgeRAF=requestAnimationFrame(step);
}

const selecting=()=>S.mode==='select'||!!S.editGroup||S.sel.size>0;
function toggleKeys(keys){const all=keys.every(k=>S.sel.has(k));for(const k of keys){if(all)S.sel.delete(k);else S.sel.add(k);}decorateSel();renderBar();}
function handleTap(h){
  if(!h){if(S.sel.size&&S.mode==='normal'&&!S.editGroup){S.sel.clear();decorateSel();renderBar();}return;}
  if(h.kind==='add'){if(h.dir==='before')setRange(S.cfg.start-1,S.cfg.count+1,S.cfg.start-1);else setRange(S.cfg.start,S.cfg.count+1,S.cfg.start+S.cfg.count);return;}
  if(h.kind==='year'){
    if(selecting()){toggleKeys(rangeKeys(keyOf(h.y,0,1),keyOf(h.y,11,31)));}
    else fitYearBlock(h.y,true);
    return;}
  if(h.kind==='group'){if(!selecting())openGroup(h.id);return;}
  if(h.kind==='day'){if(selecting())toggleKeys([h.key]);else openDayView(h.key);return;}
  if(h.kind==='week'){const mon=parseKey(h.key);const ks=[];for(let i=0;i<7;i++){ks.push(keyOfDate(mon));mon.setDate(mon.getDate()+1);}toggleKeys(ks);return;}
  if(h.kind==='month'){
    if(selecting()){const dim=new Date(h.y,h.m+1,0).getDate();const ks=[];for(let d=1;d<=dim;d++)ks.push(keyOf(h.y,h.m,d));toggleKeys(ks);}
    else fitMonth(h.y,h.m,true);
  }
}

