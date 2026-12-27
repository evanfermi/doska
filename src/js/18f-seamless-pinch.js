/* ================= one pinch for the board, the day and its hours ================= */
// Two fingers move along one line, and everything on the screen follows from the place q on it (a logarithm of their distance):
//   q<0 board scale | 0..PQ_DAY the day unfolds from its cell | from PQ_HOUR on, the hour scale.
// So a day can be opened, folded back and another one opened without lifting the fingers. BR is the pinch going on (or settling after it).
// The board is held at one point: the place b (bx,by) on the board is shown at the place a (ax,ay) of the screen. Usually a moves with the
// fingers. Once an open day was folded back (aim), a rests where it was and the board moves under it: a frame there shows the day that will open.
const PQ_A=MAX_S*1.06,PQ_DAY=Math.log(1.5),PQ_HOUR=PQ_DAY+.05,PQ_OFF=-Math.log(1.06),PQ_FAST=1.6;
let BR=null;
const aimBox=$('aimCell');
const aiming=g=>g.aim&&(g.q<0||(reduceMotion&&!g.day));
function pinchStart(){ // also when a finger lands while the day settles, and when one of three fingers lifts
  const [a,b]=[...P.values()],m=mid(a,b),d=Math.max(dist(a,b),1),day=DV.open;
  const g=BR||{day,full:day,ticked:day,board:!day,aim:false,seenDay:day,turned:0,h0:DV.hourPx,hRef:day?HOUR_MIN:DV.hourPx,q:day?PQ_HOUR+Math.log(DV.hourPx/HOUR_MIN):Math.log(V.s/PQ_A)};
  cancelAnimationFrame(g.raf);cancelAnimationFrame(g.tick);
  Object.assign(g,{raf:0,tick:0,d0:d,q0:g.q,m,v:0,t:0,min:null,move:false,slip:0,past:[{t:performance.now(),m,d,q:g.q,day:g.day}],seen:{m,d,t:performance.now(),x:0,y:0,z:0,ids:new Set(),late:false}});
  if(!aiming(g)){g.ax=m.x;g.ay=m.y;if(g.board&&!g.full){g.bx=(m.x-V.x)/V.s;g.by=(m.y-V.y)/V.s;}}
  BR=g;
}
function pinchMove(id){
  if([...P.keys()].indexOf(id)>1)return; // a third finger
  if(BR.turned){ // the phone was turned: the fingers are in other places now, but they have not moved
    const t=performance.now();if(BR.turned<0)BR.turned=t+150;
    if(t<BR.turned){pinchStart();return;}BR.turned=0;
  }
  const g=BR,[a,b]=[...P.values()],m=mid(a,b),dx=m.x-g.m.x,dy=m.y-g.m.y,q=g.move?g.q+(g.hold-g.q)*.2:g.q0+Math.log(Math.max(dist(a,b),1)/g.d0)+(g.slip*=.85);
  if(gst)gfxWatch(()=>!!gst&&(gst.type==='pan'||gst.type==='pinch'));
  g.seen.ids.add(id);if(!g.tick)g.tick=requestAnimationFrame(pinchSense);
  if(aiming(g)){g.bx-=dx/V.s;g.by-=dy/V.s;}else{g.ax+=dx;g.ay+=dy;}
  g.v=g.move?0:g.v*.6+(q-g.q)*.4;g.t=Date.now();g.q=q;g.m=m;pinchShow();
}
// Do the fingers move together or apart? They never keep their distance while they move together, so then the scale is held (g.move).
// Once a frame, when both have moved (or one of them rests): how far the middle (x,y) and the distance (z) went lately; older movement counts less.
function pinchSense(t){
  const g=BR;if(!g)return;g.tick=0;if(g.raf||P.size<2)return;
  const o=g.seen;if(o.ids.size<2&&!o.late){o.late=true;g.tick=requestAnimationFrame(pinchSense);return;}
  const [a,b]=[...P.values()],m=mid(a,b),d=Math.max(dist(a,b),1),dx=m.x-o.m.x,dy=m.y-o.m.y,dz=d-o.d;
  const k=Math.exp(-(Math.hypot(dx,dy)+Math.abs(dz))/clamp(d*.35,28,110)-Math.max(0,t-o.t)/600);
  o.ids.clear();Object.assign(o,{m,d,t,late:false,x:o.x*k+dx,y:o.y*k+dy,z:o.z*k+dz});
  const go=Math.hypot(o.x,o.y),turn=Math.abs(o.z),now={t,m,d,q:g.q,day:g.day},free=from=>{g.move=false;g.q0=g.q;g.d0=Math.max(from,1);g.slip=-Math.log(d/g.d0);g.past=[now];o.x=o.y=o.z=0;}; // slip: what the pinch has to catch up since its start, a little with every step
  g.past.push(now);while(g.past.length>1&&t-g.past[1].t>700)g.past.shift(); // the last 0.7 s and where the fingers rested before
  if(!g.move){if(go>12&&turn<go*.8){g.move=true;g.slip=0;g.hold=pinchHold(m);g.since=t;g.past=[now];}return;}
  const o0=g.past[0],much=clamp(d*.13,14,45),slow=Math.abs(d-o0.d); // slow: a slow pinch never adds up in z, but it does in 0.7 s
  if(turn>much&&turn>go){free(d-o.z);return;}
  if(slow>much&&slow>dist(o0.m,m)*1.5){free(d);return;}
  let i=g.past.length-1;while(i&&t-g.past[i].t<250)i--; // the fingers came to rest: whatever they do next is new, however slow it is
  if(t-g.since>250&&Math.abs(g.hold-g.q)<.004&&g.past.slice(i).every(p=>dist(p.m,m)<6))free(d);
}
// The scale to hold is the one from before the fingers set off: the distance has often changed a little by the time a movement is recognized.
// A larger change was a real pinch, it stays; so does a day that has just been folded back or opened.
function pinchHold(m){
  const g=BR,far=p=>dist(p.m,m),max=Math.max(...g.past.map(far));let from=g.past[0];
  for(const p of g.past)if(far(p)>=max-4)from=p;
  for(const p of g.past)if(p.t>from.t&&Math.abs(p.d-from.d)>Math.max(14,dist(p.m,from.m)*2.5))from=p; // the end of a pinch the fingers went on from
  return Math.abs(from.q-g.q)>.25||(from.q>=0&&g.q<0)||(from.day&&!g.day)||(!from.day&&g.day&&g.seenDay)?g.q:from.q;
}
function pinchShow(){
  const g=BR,q=g.q,m=g.m,on=reduceMotion?PQ_DAY*.65:0,off=reduceMotion?PQ_DAY*.35:PQ_OFF;
  if(g.day&&g.seenDay&&q<0)g.aim=true;
  if(g.day&&(q<off||(q<0&&(g.move||(g.aim&&g.board&&dayNear(g.bx,g.by)!==DV.key)))))pinchFold();
  if(!g.day||(!reduceMotion&&q<PQ_DAY)){
    if(!g.board||(g.day&&!PC.has(DV.key)))pinchBoard();
    const s=clamp(PQ_A*Math.exp(g.aim&&q<0?q*PQ_FAST:q),MIN_S,g.day?PQ_A*1.5:MAX_S*1.22); // faster after a day was folded: the fingers have little room left
    V.s=s;V.x=g.ax-g.bx*s;V.y=g.ay-g.by*s;apply();
    const k=selecting()?null:dayNear(g.bx,g.by,g.aim?3:1.25);
    if(!g.day&&q>on&&k)pinchUnfold(k);
    aimShow(aiming(g)&&!g.raf?k:null);
  }
  if(!g.day)return;
  const p=reduceMotion?1:clamp(q/PQ_DAY,0,1);if(p>.3)g.seenDay=true; // less is an accident while the board is moved, not a look at the day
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
  const c=PC.get(DV.key);g.bx=c.x+CELL/2;g.by=c.y+CELL/2;g.ax=g.m.x;g.ay=g.m.y;g.board=true;V.x=g.ax-g.bx*V.s;V.y=g.ay-g.by*V.s;
}
// the day at this place of the board, or the nearest one if there is a gap
function dayNear(bx,by,cells=1.25){
  let best=null,near=CELL*cells;
  for(const [k,c] of PC){const d=Math.hypot(c.x+CELL/2-bx,c.y+CELL/2-by);if(d<near){near=d;best=k;}}
  return best;
}
// the frame around the day that opens when the fingers move apart
function aimShow(k){
  if(aimBox.hidden!==!k)aimBox.hidden=!k;if(!k){aimBox.dataset.k='';return;}
  const c=PC.get(k),s=V.s,w=CELL*s,o=clamp(w*.05,2,5),st=aimBox.style; // o: the frame lies a little outside the cell
  st.width=st.height=(w+o*2).toFixed(1)+'px';st.borderRadius=((TH?TH.cellR:9)*s+o).toFixed(1)+'px';st.transform=`translate(${(V.x+c.x*s-o).toFixed(1)}px,${(V.y+c.y*s-o).toFixed(1)}px)`;
  if(aimBox.dataset.k!==k){if(aimBox.dataset.k&&s>.5)buzz(6);aimBox.dataset.k=k;}
}
function pinchUnfold(k){
  flushNotes();
  const c=PC.get(k),x=c.x+CELL/2,y=c.y+CELL/2;
  DV.savedV={s:MAX_S,x:V.x+x*(V.s-MAX_S),y:V.y+y*(V.s-MAX_S)}; // the “Board” button leads here
  DV.key=k;DV.open=DV.anim=true;DV.pick=null;BR.day=true;BR.full=false;
  dv.style.visibility='';dv.hidden=false;renderDay(true);updateDvBars();
}
function pinchFold(){
  const g=BR;if(!g.board||!PC.has(DV.key))pinchBoard();
  DV.open=DV.anim=g.day=g.full=g.ticked=false;g.aim=g.aim||g.seenDay;g.seenDay=false;g.min=null;DV.hourPx=g.hRef=g.h0; // the hours were squeezed only on the way out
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
  }else if(V.s>MAX_S)zoomAt(g.ax,g.ay,MAX_S,320);
  cancelAnimationFrame(g.tick);aimShow(null);fingersStay();calAfter();
}
// fingers that are still down go on with what is on the screen now: one scrolls the day or moves the board, two pinch
function fingersStay(){
  const f=[...P.values()][0],type=P.size>1?'pinch':'pan';
  if(!f){pinchTidy();return;}
  if(DV.open)tG={type,x0:f.x,y0:f.y,t0:0,off0:DV.offset,moved:true,locked:true,vy:0,ly:f.y,lt:Date.now()};
  else gst={type,sx:f.x,sy:f.y,ox:V.x,oy:V.y};
  if(P.size>1)pinchStart();
}
function pinchTidy(){if(!DV.open&&dv.style.visibility){dv.hidden=true;dv.style.visibility='';}calAfter();}
// the day is closed or left in another way: as if there had been no gesture
function pinchDrop(){
  if(BR){cancelAnimationFrame(BR.raf);cancelAnimationFrame(BR.tick);DV.hourPx=BR.h0;BR=null;foldBare();aimShow(null);}
  P.clear();clearTimeout(lpTimer);cancelBlockG();if(range)endRange();gst=null;
}
addEventListener('resize',()=>{ // the phone was turned
  const g=BR;if(!g)return;g.min=null;g.turned=-1;
  if(aiming(g)){g.ax=clamp(g.ax,40,innerWidth-40);g.ay=clamp(g.ay,90,innerHeight-90);} // the frame stays on the screen
  pinchShow();
});
