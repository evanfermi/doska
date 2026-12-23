/* ================= one pinch for the board, the day and its hours ================= */
// Two fingers move along one line, and everything on the screen follows from the place q on it (a logarithm of their distance):
//   q<0 board scale | 0..PQ_DAY the day unfolds from its cell | from PQ_HOUR on, the hour scale.
// So a day can be opened, folded back and another one opened without lifting the fingers. BR is the pinch going on (or settling after it).
const PQ_A=MAX_S*1.06,PQ_DAY=Math.log(1.5),PQ_HOUR=PQ_DAY+.05,PQ_OFF=-Math.log(1.06),PQ_FAST=1.6;
let BR=null;
function pinchStart(){ // also when a finger lands while the day settles, and when one of three fingers lifts
  const [a,b]=[...P.values()],m=mid(a,b),day=DV.open;
  const g=BR||{day,full:day,ticked:day,board:!day,aim:false,h0:DV.hourPx,hRef:day?HOUR_MIN:DV.hourPx,q:day?PQ_HOUR+Math.log(DV.hourPx/HOUR_MIN):Math.log(V.s/PQ_A)};
  cancelAnimationFrame(g.raf);
  Object.assign(g,{raf:0,d0:Math.max(dist(a,b),1),q0:g.q,m,v:0,t:0,min:null});
  if(g.board&&!g.full){g.bx=(m.x-V.x)/V.s;g.by=(m.y-V.y)/V.s;}
  BR=g;
}
function pinchMove(){
  const g=BR,[a,b]=[...P.values()],q=g.q0+Math.log(Math.max(dist(a,b),1)/g.d0);
  if(gst)gfxWatch(()=>!!gst&&(gst.type==='pan'||gst.type==='pinch'));
  g.v=g.v*.6+(q-g.q)*.4;g.t=Date.now();g.q=q;g.m=mid(a,b);pinchShow();
}
function pinchShow(){
  const g=BR,q=g.q,m=g.m,on=reduceMotion?PQ_DAY*.65:0,off=reduceMotion?PQ_DAY*.35:PQ_OFF;
  if(g.day&&q<off)pinchFold();
  if(g.day&&q<0)g.aim=true;
  if(!g.day||(!reduceMotion&&q<PQ_DAY)){
    if(!g.board||(g.day&&!PC.has(DV.key)))pinchBoard();
    // Once a day was folded back the board stays where it is while the fingers move, so they can go to another day; it also zooms faster then,
    // because the fingers have little room left. Otherwise the point between the fingers stays between them.
    const free=g.aim&&q<0,s=clamp(PQ_A*Math.exp(free?q*PQ_FAST:q),MIN_S,g.day?PQ_A*1.5:MAX_S*1.22);
    if(free){g.bx=(m.x-V.x)/V.s;g.by=(m.y-V.y)/V.s;}
    V.s=s;V.x=m.x-g.bx*s;V.y=m.y-g.by*s;apply();
    if(!g.day&&q>on&&!selecting()){const k=dayNear(m.x,m.y);if(k)pinchUnfold(k);}
  }
  if(!g.day)return;
  const p=reduceMotion?1:clamp(q/PQ_DAY,0,1);
  if(p<1){g.full=false;g.min=null;DV.anim=true;if(p<.5)g.ticked=false;foldShow(p);return;}
  if(!g.full){g.full=true;DV.anim=false;foldBare();requestDraw();if(!g.ticked){g.ticked=true;buzz(8);}}
  if(g.min===null){g.top=tl.getBoundingClientRect().top;g.min=yToMin(m.y);}
  const h=clamp(g.hRef*Math.exp(Math.max(0,q-PQ_HOUR)),HOUR_MIN,HOUR_MAX);
  if(Math.abs(h-DV.hourPx)>.4){DV.hourPx=h;drawGrid();renderBlocks();showZoom();}
  setOff(g.min*ppm()-(m.y-g.top));
}
// the day at the start of the pinch was open: put its cell between the fingers
function pinchBoard(){
  const g=BR,y=+DV.key.slice(0,4);flushNotes();if(!onBoard(y)){ensureYear(y);DV.savedV={...V};}
  const c=PC.get(DV.key);g.bx=c.x+CELL/2;g.by=c.y+CELL/2;g.board=true;V.x=g.m.x-g.bx*V.s;V.y=g.m.y-g.by*V.s;
}
// the day between the fingers, or the nearest one if there is a gap
function dayNear(x,y){
  const bx=(x-V.x)/V.s-CELL/2,by=(y-V.y)/V.s-CELL/2;let best=null,near=CELL*1.25;
  for(const [k,c] of PC){const d=Math.hypot(c.x-bx,c.y-by);if(d<near){near=d;best=k;}}
  return best;
}
function pinchUnfold(k){
  flushNotes();
  const c=PC.get(k),x=c.x+CELL/2,y=c.y+CELL/2;
  DV.savedV={s:MAX_S,x:V.x+x*(V.s-MAX_S),y:V.y+y*(V.s-MAX_S)}; // the “Board” button leads here
  DV.key=k;DV.open=DV.anim=true;DV.pick=null;BR.day=true;BR.full=false;
  dv.style.visibility='';dv.hidden=false;renderDay(true);updateDvBars();
}
function pinchFold(){
  const g=BR;if(!g.board)pinchBoard();
  DV.open=DV.anim=g.day=g.full=g.ticked=false;g.aim=true;DV.hourPx=g.hRef=g.h0; // the hours were squeezed only on the way out
  foldBare();dv.style.visibility='hidden'; // not "hidden" yet: the fingers may have started on it, see pinchTidy()
}
// the open day drawn in a frame between its cell (p=0) and the whole screen (p=1); only transform, clip and opacity change
function foldShow(p){
  const c=PC.get(DV.key),st=dv.style,s=V.s,w=CELL*s,W=innerWidth,H=innerHeight,fw=w+(W-w)*p,fh=w+(H-w)*p,k=Math.max(fw/W,fh/H);
  st.willChange='transform,opacity';
  st.transform=`translate(${((V.x+c.x*s)*(1-p)).toFixed(1)}px,${((V.y+c.y*s)*(1-p)).toFixed(1)}px) scale(${k.toFixed(4)})`;
  st.clipPath=`inset(0px ${(W-fw/k).toFixed(1)}px ${(H-fh/k).toFixed(1)}px 0px round ${(9*s*(1-p)/k).toFixed(1)}px)`;
  st.opacity=clamp(p/.2,0,1).toFixed(3);vp.style.opacity=(1-.65*p).toFixed(3); // the board steps back, so the edges of the day are clear
}
function foldBare(){const st=dv.style;st.transform=st.clipPath=st.opacity=st.willChange=vp.style.opacity='';}
// fewer than two fingers are left: a half-open day goes on the way it was moving, or to the nearer end if the fingers stood still
function pinchEnd(){
  const g=BR,q=g.q;
  if(!g.day||g.full){pinchDone();return;}
  const v=Date.now()-g.t<120?g.v:0,to=q/PQ_DAY>(v>.002?.2:v<-.002?.8:.5)?PQ_DAY:PQ_OFF-.001;let t0=0;
  const step=t=>{
    if(!t0)t0=t;const e=clamp((t-t0)/240,0,1);g.q=e<1?q+(to-q)*EASE_OUT(e):to;pinchShow();
    if(e<1)g.raf=requestAnimationFrame(step);else{g.raf=0;pinchDone();}
  };
  g.raf=requestAnimationFrame(step);
}
function pinchDone(){
  const g=BR;BR=null;gst=null;tG=null;
  if(DV.open){
    if(g.board&&DV.savedV){Object.assign(V,DV.savedV);apply();}
    if(DV.hourPx!==g.h0)lsSet('yearboard-hour',String(Math.round(DV.hourPx)));
    maybeDayTour();
  }else if(V.s>MAX_S)zoomAt(g.m.x,g.m.y,MAX_S,320);
  fingersStay();
}
// fingers that are still down go on with what is on the screen now: one scrolls the day or moves the board, two pinch
function fingersStay(){
  const f=[...P.values()][0],type=P.size>1?'pinch':'pan';
  if(!f){pinchTidy();return;}
  if(DV.open)tG={type,x0:f.x,y0:f.y,t0:0,off0:DV.offset,moved:true,locked:true,vy:0,ly:f.y,lt:Date.now()};
  else gst={type,sx:f.x,sy:f.y,ox:V.x,oy:V.y};
  if(P.size>1)pinchStart();
}
function pinchTidy(){if(!DV.open&&dv.style.visibility){dv.hidden=true;dv.style.visibility='';}}
// the day is closed or left in another way: as if there had been no gesture
function pinchDrop(){
  if(BR){cancelAnimationFrame(BR.raf);DV.hourPx=BR.h0;BR=null;foldBare();}
  P.clear();clearTimeout(lpTimer);cancelBlockG();if(range)endRange();gst=null;
}
addEventListener('resize',()=>{if(BR){BR.min=null;pinchShow();}}); // the phone was turned
