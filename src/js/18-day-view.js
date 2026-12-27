/* ================= day view ================= */
const DV={open:false,anim:false,key:null,savedV:null,hourPx:76,offset:0,noteOpen:lsGet('yearboard-noteopen')==='1'};
{const h=+lsGet('yearboard-hour');if(h>=HOUR_MIN&&h<=HOUR_MAX)DV.hourPx=h;}
const dv=$('dayView'),tl=$('tl'),tlc=$('tlc');
const reduceMotion=(()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return false}})();
const ppm=()=>DV.hourPx/60;
const tlH=()=>tl.clientHeight;
const maxOff=()=>Math.max(0,DAY*ppm()-tlH()+48);
function hhmm(m){m=((Math.round(m)%DAY)+DAY)%DAY;return pad(Math.floor(m/60))+':'+pad(m%60);}
function hhmmE(m){return Math.round(m)>=DAY?'24:00':hhmm(m);}
function parseHM(v){const p=String(v||'').split(':');const h=+p[0],m=+p[1];if(p.length<2||isNaN(h)||isNaN(m))return null;return h*60+m;}
const snapStep=()=>ppm()>=3?1:5;
const snapM=m=>{const st=snapStep();return Math.round(m/st)*st;};
function ink(hex){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return (0.299*r+0.587*g+0.114*b)>150?'#14161A':'#FFFFFF';}
const nowMin=()=>{const n=new Date();return n.getHours()*60+n.getMinutes()+n.getSeconds()/60;};
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p);}catch{}};
const dayBlocks=k=>S.days[k]||[];
const findB=id=>dayBlocks(DV.key).find(b=>b.id===id)||null;
function lastColor(){const c=lsGet('yearboard-color');return c&&/^#[0-9a-fA-F]{6}$/.test(c)?c:DEF_COLOR;}
function persistDay(k){
  const l=S.days[k];
  if(!l||!l.length){delete S.days[k];persist('days',k,null);}
  else persist('days',k,{blocks:l.map(b=>({id:b.id,title:b.title,start:b.start,dur:b.dur,color:b.color,done:!!b.done}))});
  decorateCell(k);updateHint();calSoon();if(CUT||DV.pick)barsChanged();
}
function layoutCols(list){
  const sorted=list.slice().sort((a,b)=>a.start-b.start||b.dur-a.dur);
  const pos={},clusters=[];let cl=[],endMax=-1;
  for(const b of sorted){if(cl.length&&b.start>=endMax){clusters.push(cl);cl=[];endMax=-1;}cl.push(b);endMax=Math.max(endMax,b.start+b.dur);}
  if(cl.length)clusters.push(cl);
  for(const c of clusters){const cols=[];
    for(const b of c){let placed=false;for(let i=0;i<cols.length;i++){if(cols[i]<=b.start){cols[i]=b.start+b.dur;pos[b.id]={col:i};placed=true;break;}}
      if(!placed){cols.push(b.start+b.dur);pos[b.id]={col:cols.length-1};}}
    for(const b of c)pos[b.id].total=cols.length;}
  return pos;
}
function gridSteps(){const per=ppm(),steps=[1,5,10,15,30,60];let minor=60,label=60;
  for(const x of steps){if(x*per>=9){minor=x;break;}}for(const x of steps){if(x*per>=26){label=x;break;}}
  if(label<minor)label=minor;return {minor,label};}
function drawGrid(){
  const per=ppm(),st=gridSteps();tlc.style.height=(DAY*per)+'px';
  let out='<div class="gutl"></div>';
  for(let m=0;m<=DAY;m+=st.minor){const y=(m*per).toFixed(1),h=m%60===0;
    out+=`<div class="${h?'hl':'ml'}" style="top:${y}px"></div>`;
    if(m<DAY&&m%st.label===0)out+=`<div class="hlab${h?'':' mi'}" style="top:${y}px">${fmtLab(m,h)}</div>`;}
  out+='<div id="nowl" hidden></div>';tlc.innerHTML=out;
}
function blockFrac(b){
  if(b.done)return 1;if(!S.cfg.autoStripe)return 0;
  const tk=todayKey();if(DV.key<tk)return 1;if(DV.key>tk)return 0;
  return clamp((nowMin()-b.start)/b.dur,0,1);
}
// fx: the user has just added or deleted blocks, show it (18e-chalk-effects.js); an id: also draw that block anew
function renderBlocks(fx){
  const was=fx?fxRects():null;
  tlc.querySelectorAll('.blk,.ghost').forEach(x=>x.remove());
  const list=dayBlocks(DV.key),pos=layoutCols(list),per=ppm(),width=tl.clientWidth-GUT-8;
  for(const b of list){
    const p=pos[b.id]||{col:0,total:1},w=width/p.total,hPx=Math.max(14,b.dur*per-2);
    const node=document.createElement('div');
    node.className='blk'+(hPx<36?' tiny':'')+(b.done?' done':'')+(DV.pick&&DV.pick.has(b.id)?' picked':'')+(CUT&&CUT.k===DV.key&&CUT.ids.has(b.id)?' moving':'');node.dataset.id=b.id;
    node.style.cssText=`top:${(b.start*per).toFixed(1)}px;height:${hPx.toFixed(1)}px;left:${(GUT+p.col*w+(p.col?2:0)).toFixed(1)}px;width:${(w-(p.total>1?3:0)).toFixed(1)}px;background:${b.color};color:${ink(b.color)}`;
    const f=blockFrac(b);
    node.style.setProperty('--hc',ink(b.color)==='#FFFFFF'?'rgba(255,255,255,.4)':'rgba(20,22,30,.22)');
    node.innerHTML=(f>0?`<div class="hatch" style="height:${(f*100).toFixed(2)}%"></div>`:'')+'<div class="t"></div><div class="r"></div><div class="grip"><i></i></div>';
    const t=node.querySelector('.t');t.innerHTML=bellHTML(DV.key,b);t.append((b.done?'✓ ':'')+(b.title||tr('Без названия')));
    node.querySelector('.r').textContent=fmtRange(b.start,b.start+b.dur);
    tlc.appendChild(node);
  }
  $('tlHint').hidden=list.length>0;$('tlHint').textContent=GEAR?tr('Зажми свободное место и веди палец к действию'):tr('Нажми на свободное место, и появится блок на час');
  updateNow();
  if(was)try{fxChange(was,fx);}catch{}
}
function updateNow(){const n=$('nowl');if(!n)return;if(DV.key!==todayKey()){n.hidden=true;return;}n.hidden=false;n.style.top=(nowMin()*ppm()).toFixed(1)+'px';}
function applyOff(){tlc.style.transform=`translate3d(0,${(-DV.offset).toFixed(1)}px,0)`;}
function setOff(v){DV.offset=clamp(v,0,maxOff());applyOff();}
function centerNow(){
  const k=DV.key,list=dayBlocks(k);let m;
  if(k===todayKey())m=nowMin();else if(list.length)m=Math.min(...list.map(b=>b.start))+20;else m=8*60;
  setOff(m*ppm()-tlH()*0.3);
}
function fitDate(d){const dd=$('dvDate');const fit=()=>{dd.style.fontSize='';for(let fs=17;fs>=14&&dd.scrollWidth>dd.clientWidth;fs--)dd.style.fontSize=fs+'px';};
  dd.textContent=fDMY(d);if(!dd.clientWidth)return;fit();
  if(dd.scrollWidth>dd.clientWidth){dd.textContent=`${fDMs(d.getDate(),d.getMonth())}${LANG==='en'&&MD?',':''} ${d.getFullYear()}`;fit();}}
function renderDayHeader(){
  if(!DV.key)return;
  const d=parseKey(DV.key),isT=DV.key===todayKey();
  fitDate(d);
  $('dvMeta').innerHTML=(isT?'<b>'+tr('сегодня')+'</b> · ':'')+`${wdName(d,true)} · ${tr('нед. {0}',weekNo(d))}`;
  const gids=(DG[DV.key]||[]).filter(id=>S.groups[id]);
  $('dvChips').innerHTML=gids.map(id=>`<button class="gchip" type="button" style="${gStyle(id)}" data-g="${id}">${esc(S.groups[id].name)}</button>`).join('');
}
function fitNote(){const ta=$('dnText');ta.style.height='auto';ta.style.height=Math.min(Math.max(ta.scrollHeight,90),Math.round(innerHeight*0.34))+'px';}
function renderNote(){
  const t=S.notes[DV.key]||'',pv=$('dnPrev'),ta=$('dnText');
  $('dnote').classList.toggle('open',DV.noteOpen);
  pv.classList.toggle('ph',!t.trim());
  pv.textContent=t.trim()?firstLine(t):tr('Нет заметки. Нажми, чтобы написать');
  ta.hidden=!DV.noteOpen;
  if(document.activeElement!==ta&&!isLocalDirty('notes',DV.key))ta.value=t;
  if(DV.noteOpen)fitNote();
}
function renderDay(resetScroll){
  renderDayHeader();renderNote();updateDvBars();drawGrid();renderBlocks();
  if(resetScroll)centerNow();else setOff(DV.offset);
}
function refreshDay(fx){
  if(!DV.open)return;
  renderDayHeader();renderNote();
  if(!tG&&!isLocalDirty('days',DV.key)){renderBlocks(fx);updateDvBars();}
}
function cellScreenRect(k){syncDom();const c=cells.get(k);if(!c)return null;const r=c.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};}
function clipFor(r,rad){return `inset(${r.y.toFixed(1)}px ${(innerWidth-r.x-r.w).toFixed(1)}px ${(innerHeight-r.y-r.h).toFixed(1)}px ${r.x.toFixed(1)}px round ${rad.toFixed(1)}px)`;}
function zoomRaw(cx,cy,ns){const bx=(cx-V.x)/V.s,by=(cy-V.y)/V.s;V.s=ns;V.x=cx-bx*ns;V.y=cy-by*ns;}
function openDayView(k){
  if(DV.open||DV.anim)return;
  flushNotes();
  const r=cellScreenRect(k);
  let sv={x:V.x,y:V.y,s:V.s};
  if(sv.s>MAX_S){const cx=r?r.x+r.w/2:innerWidth/2,cy=r?r.y+r.h/2:innerHeight/2,bx=(cx-V.x)/V.s,by=(cy-V.y)/V.s;sv={s:MAX_S,x:cx-bx*MAX_S,y:cy-by*MAX_S};}
  DV.savedV=sv;DV.key=k;DV.open=true;DV.pick=null;
  dv.style.visibility='';dv.hidden=false;renderDay(true);maybeDayTour();
  if(reduceMotion||!r){dv.style.clipPath='';requestDraw();return;}
  DV.anim=true;
  dv.classList.remove('anim');dv.style.clipPath=clipFor(r,9*V.s);
  dv.getBoundingClientRect();
  dv.classList.add('anim');dv.style.clipPath='inset(0px 0px 0px 0px round 0px)';
  zoomRaw(r.x+r.w/2,r.y+r.h/2,V.s*2.2);fly(320);requestDraw();
  setTimeout(()=>{dv.classList.remove('anim');dv.style.clipPath='';DV.anim=false;requestDraw();fingersStay();},370); // the last draw hides the light around today
}
function closeDayView(){
  if(!DV.open||DV.anim)return;
  pinchDrop();flushNotes();if(sheetKind)leaveSheet();
  const ae=document.activeElement;if(ae&&ae.blur)ae.blur();
  const k=DV.key,y=+k.slice(0,4);
  if(!onBoard(y))ensureYear(y);else Object.assign(V,DV.savedV);
  apply();
  let r=cellScreenRect(k);
  if(r){const A=area();
    if(r.x<A.x||r.y<A.y||r.x+r.w>A.x+A.w||r.y+r.h>A.y+A.h){V.x+=(A.x+A.w/2)-(r.x+r.w/2);V.y+=(A.y+A.h/2)-(r.y+r.h/2);apply();r=cellScreenRect(k);}}
  const finish=()=>{dv.hidden=true;dv.classList.remove('anim');dv.style.clipPath='';DV.open=false;DV.anim=false;fingersStay();};
  if(reduceMotion||!r){finish();return;}
  DV.anim=true;
  const T={x:V.x,y:V.y,s:V.s},rad=9*T.s;
  zoomRaw(r.x+r.w/2,r.y+r.h/2,T.s*2.2);
  Object.assign(C,V);Object.assign(V,T);apply(320);
  dv.classList.remove('anim');dv.style.clipPath='inset(0px 0px 0px 0px round 0px)';dv.getBoundingClientRect();
  dv.classList.add('anim');dv.style.clipPath=clipFor(r,rad);
  setTimeout(finish,370);
}
function hideDayInstant(){
  if(!DV.open)return;
  pinchDrop();flushNotes();dv.hidden=true;dv.classList.remove('anim');dv.style.clipPath='';
  DV.open=false;DV.anim=false;
  if(DV.savedV)Object.assign(V,DV.savedV);apply();
}
function stepDayView(delta){
  flushNotes();DV.pick=null;const d=parseKey(DV.key);d.setDate(d.getDate()+delta);
  DV.key=keyOfDate(d);renderDay(true);buzz(8);
}

