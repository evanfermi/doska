/* ================= gestures instead of buttons, like a gear lever (experiment) =================
   Off by default, switched on in the settings of this device. A finger held on an empty place makes a block and holds a “lever”:
   four slots around it, name | length | save | discard. The way of the finger counts, not its place, so the gesture is the same everywhere.
   Name and length open as soon as the lever is in; back towards the middle, the lever is free again. Save and discard happen when the finger lifts.
   Lifted without a name, the block opens its card, so nothing is ever lost. On a block that is there: held and led aside, right copies, left deletes.
   The card then has no buttons for these, and closing it saves (keepCard). */
const GEAR_KEY='doska-gear',GEAR_HOLD=300,GEAR_IN=38,GEAR_OUT=26,GEAR_BACK=34,SIDE_IN=64,ROW=40;
let GEAR=lsGet(GEAR_KEY)==='1';
const gearBox=$('gear');
const SLOTS={name:[-1,-1,'Название'],len:[1,-1,'Длина'],save:[-1,1,'Сохранить'],drop:[1,1,'Убрать']};
function setGear(on){GEAR=on;lsSet(GEAR_KEY,on?'1':'');if(DV.open)renderBlocks();}
const gearHide=()=>{gearBox.hidden=true;gearBox.innerHTML='';};

/* ----- a new block ----- */
function gearStart(p){
  const f=[...P.values()][0];if(tG!==p||p.moved||P.size!==1||DV.pick||BR||sheetKind)return;
  const b=newBlock(f.y);applyOff();
  tG={type:'gear',b,x:f.x,y:f.y,names:gearNames(),color:b.color};gearHub(tG);buzz(16);
}
// the lever is free, its middle is where the finger is now
function gearHub(g){
  stopEdge();g.mode='hub';g.slot=null;g.cx=g.x;g.cy=g.y;gearBlock(g);
  gearBox.innerHTML=`<div class="gr-say"></div><svg viewBox="-60 -50 120 100"><path d="M-54 -44V44M54 -44V44M-54 0H54"/></svg>${Object.entries(SLOTS).map(([s,[x,y,t]])=>`<b data-s="${s}" style="left:${x*86}px;top:${y*62}px">${tr(t)}</b>`).join('')}<i></i>`;
  gearBox.hidden=false;gearSay(g);
  const half=Math.max(...[...gearBox.querySelectorAll('b')].map(n=>n.offsetWidth/2+94),gearBox.querySelector('.gr-say').offsetWidth/2+8);
  gearAt(clamp(g.cx,half,innerWidth-half),clamp(g.cy,142,innerHeight-96));gearKnob(0,0);
}
const gearAt=(x,y)=>{gearBox.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;};
const gearKnob=(x,y)=>{gearBox.querySelector('i').style.transform=`translate(${clamp(x,-54,54).toFixed(1)}px,${clamp(y,-44,44).toFixed(1)}px)`;};
function gearSay(g){const n=gearBox.querySelector('.gr-say');if(n)n.textContent=fmtRange(g.b.start,g.b.start+g.b.dur)+' · '+(g.b.title||tr('Без названия'));}
function gearBlock(g){renderBlocks();const n=[...tlc.querySelectorAll('.blk')].find(x=>x.dataset.id===g.b.id);if(n)n.classList.add('lift');}
function gearSlot(dx,dy,was){
  const d=Math.hypot(dx,dy),a=Math.atan2(Math.abs(dy),Math.abs(dx))*180/Math.PI;
  const s=Object.keys(SLOTS).find(q=>SLOTS[q][0]===(dx<0?-1:1)&&SLOTS[q][1]===(dy<0?-1:1));
  return d<GEAR_OUT?null:s===was?was:d<GEAR_IN||a<12||a>78?null:s;
}
function gearMove(e){
  const g=tG;g.x=e.clientX;g.y=e.clientY;
  if(g.mode==='name'){g.ex=Math.min(g.ex,g.x);if(g.x>g.ex+GEAR_BACK)gearHub(g);else gearPick(g);return;}
  if(g.mode==='len'){g.ex=Math.max(g.ex,g.x);if(g.x<g.ex-GEAR_BACK)gearHub(g);else{g.lastY=g.y;gearLen();}return;}
  const dx=g.x-g.cx,dy=g.y-g.cy,s=gearSlot(dx,dy,g.slot);
  if(s)gearKnob(SLOTS[s][0]*54,SLOTS[s][1]*44);else gearKnob(dx,dy);
  if(s===g.slot)return;
  g.slot=s;buzz(s?12:4);gearBox.querySelectorAll('b').forEach(n=>n.classList.toggle('on',n.dataset.s===s));
  g.ex=g.x;g.ey=g.y;
  if(s==='name'&&g.names.length)gearList(g);
  if(s==='len'){
    g.mode='len';g.d0=g.b.dur;g.m0=yToMin(g.y);g.lastY=g.y;g.moved=true;
    gearBox.innerHTML=`<div class="gr-say"></div><b class="on" style="left:0;top:-62px">↕ ${tr('Длина')}</b>`;gearLen();edgeLoop();
  }
}
function gearLen(){
  const g=tG,b=g.b,d=clamp(snapM(g.d0+yToMin(g.y)-g.m0),MINDUR,DAY-b.start);
  if(d!==b.dur){b.dur=d;gearBlock(g);}
  gearSay(g);const half=gearBox.querySelector('.gr-say').offsetWidth/2+8;gearAt(clamp(g.x,half,innerWidth-half),clamp(g.y,142,innerHeight-20));
}
// the names used most often, the best one right under the finger
function gearNames(){
  const d=new Date();d.setDate(d.getDate()-90);const from=keyOfDate(d),m=new Map();
  for(const k in S.days)for(const b of S.days[k]){
    const t=b.title.trim();if(!t)continue;
    const q=m.get(t)||{t,n:0,k:'',color:b.color};q.n+=k>=from?1:.01;if(k>=q.k){q.k=k;q.color=b.color;}m.set(t,q);
  }
  return [...m.values()].sort((a,b)=>b.n-a.n||(a.k<b.k?1:-1)).slice(0,5);
}
function gearList(g){
  const n=g.names.length+1,w=Math.min(210,innerWidth-16),x=clamp(g.x-w+26,8,innerWidth-w-8);
  g.mode='name';g.top=clamp(g.y-ROW*(Math.floor((n-1)/2)+.5),8,innerHeight-n*ROW-8);g.row=-1;
  const near=[...Array(n-1).keys()].sort((a,b)=>Math.abs(g.top+(a+.5)*ROW-g.y)-Math.abs(g.top+(b+.5)*ROW-g.y));
  g.rows=Array(n).fill(null);near.forEach((r,i)=>g.rows[r]=g.names[i]); // the last row, null: a name of one's own
  gearBox.innerHTML=`<div class="gr-list" style="width:${w}px">${g.rows.map(q=>q?`<p style="--c:${q.color}"><u></u><span>${esc(q.t)}</span></p>`:`<p class="own"><span>${tr('Своё название')}</span></p>`).join('')}</div>`;
  gearAt(x,g.top);gearPick(g);
}
function gearPick(g){
  const r=clamp(Math.floor((g.y-g.top)/ROW),0,g.rows.length-1);if(r===g.row)return;
  g.row=r;const q=g.rows[r];g.b.title=q?q.t:'';g.b.color=q?q.color:g.color;buzz(6);
  gearBox.querySelectorAll('p').forEach((n,i)=>n.classList.toggle('on',i===r));gearBlock(g);
}
function gearEnd(g,up){
  gearHide();const k=DV.key,b=g.b,s=g.mode==='hub'?g.slot:null;
  if(s==='drop'||(!up&&!b.title)){S.days[k]=dayBlocks(k).filter(x=>x.id!==b.id);persistDay(k);renderBlocks(true);if(up)buzz(12);return;}
  persistDay(k);
  if(b.title||s==='save'||!up){renderBlocks(b.id);buzz(12);return;}
  renderBlocks();freshBlock=b.id;openBlock(b.id,true); // no name yet: type it
}

/* ----- a block that is there ----- */
function sideShow(g){
  gearBox.innerHTML=`<b data-s="del" class="bad" style="left:-72px;top:-60px">← ${tr('Удалить')}</b><b data-s="copy" style="left:72px;top:-60px">${tr('Копировать')} →</b>`;
  gearBox.hidden=false;const half=Math.max(...[...gearBox.querySelectorAll('b')].map(n=>n.offsetWidth))/2+80;
  gearAt(clamp(g.hx,half,innerWidth-half),Math.max(g.hy,84));
}
function sideMove(g,x){
  const dx=x-g.hx,far=Math.abs(dx)>=(g.act?SIDE_IN-12:SIDE_IN),act=far?(dx<0?'del':'copy'):null;
  for(const t of g.team)t.el.style.transform=`translateX(${clamp(dx,-120,120).toFixed(1)}px) scale(1.03)`;
  if(act===g.act)return;
  g.act=act;buzz(act?12:4);gearBox.querySelectorAll('b').forEach(n=>n.classList.toggle('on',n.dataset.s===act));
}
function sideEnd(g,up){
  const list=g.team.map(t=>t.b),act=up&&g.act;
  if(act==='del'){removeBlocks(list);return;}
  if(act&&DV.pick)endPick();else renderBlocks();
  if(act){copyBlocks(list);buzz(12);}
}

/* ----- the card without buttons ----- */
// closing the card saves what was changed in it; “Undo” puts back only that
function keepCard(quiet){
  const b=findB(sheetArg),v=b&&readCard(b,true);if(!v)return;
  const keys=Object.keys(v).filter(f=>f==='color'?v.color.toUpperCase()!==b.color.toUpperCase():f==='rem'||f==='done'?!!v[f]!==!!b[f]:v[f]!==b[f]);
  if(!keys.length)return;
  const k=DV.key,id=b.id,isNew=freshBlock===id,old={...b},cal=b.cal&&{...b.cal},{told}=saveBlock(v);
  if(isNew||told||quiet)return;
  toast(tr('Сохранено'),()=>{
    const x=dayBlocks(k).find(q=>q.id===id);if(!x)return;
    for(const f of keys)if(f==='rem'){if(old.rem)x.rem=true;else delete x.rem;if(cal)x.cal=cal;}else if(x[f]===v[f])x[f]=old[f];
    x.dur=Math.min(x.dur,DAY-x.start);persistDay(k);closeCard(new Set([id]));refreshDay();refreshSheet();});
}
function leaveSheet(){if(GEAR&&sheetKind==='block')keepCard();closeSheet();}
// the app goes to the background and may not come back: there is no button that could have saved the card
document.addEventListener('visibilitychange',()=>{if(document.hidden&&GEAR&&sheetKind==='block'){keepCard(true);writeNow();}});
// the card can be pulled down by its top, which saves it too
let pull=null;
function pullDrop(){pull=null;$('sheet').style.transform='';}
$('sheet').addEventListener('pointerdown',e=>{
  if(!GEAR||sheetKind!=='block'||!e.isPrimary||e.target.closest('input,button')||!e.target.closest('.grab,.bk-top'))return;
  pull={id:e.pointerId,y:e.clientY,d:0};try{$('sheet').setPointerCapture(e.pointerId);}catch{}
});
$('sheet').addEventListener('pointermove',e=>{
  if(!pull||e.pointerId!==pull.id)return;
  pull.d=Math.max(0,e.clientY-pull.y);$('sheet').style.transform=pull.d?`translateY(${pull.d.toFixed(1)}px)`:'';
});
for(const type of ['pointerup','pointercancel'])$('sheet').addEventListener(type,e=>{
  if(!pull||e.pointerId!==pull.id)return;
  const far=type==='pointerup'&&pull.d>70;pullDrop();if(far&&sheetKind==='block'){buzz(8);leaveSheet();}
});
