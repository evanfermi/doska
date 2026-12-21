/* ================= view ================= */
let viewReady=false; // set at the end of boot: the first apply() is not a movement
let viewSaveT,chipIdleT,pastPW='',dotsG='',rasterS=0,movingT=0,rrBusy=false;
const dots=$('dots');
// While the board moves it is its own GPU layer (#board.moving): panning then only shifts an already-drawn
// picture instead of redrawing every day on every frame. At rest the layer is dropped, so the board is drawn
// sharp at the exact zoom, as before. The layer keeps the sharpness it was drawn at, so during a long zoom
// it is redrawn whenever the zoom has changed 1.6x (bounded blur and memory).
function boardMoving(){
  if(!board.classList.contains('moving')){board.classList.add('moving');rasterS=V.s;}
  else{const r=V.s/rasterS;if((r>1.6||r<0.625)&&!rrBusy){rrBusy=true;board.classList.remove('moving');
    requestAnimationFrame(()=>requestAnimationFrame(()=>{rrBusy=false;board.classList.add('moving');rasterS=V.s;}));}}
  clearTimeout(movingT);movingT=setTimeout(()=>{if(!rrBusy)board.classList.remove('moving');},board.classList.contains('anim')?450:260);
}
// past-day cross stripe width: a few fixed steps, so zooming restyles the board only when a step changes
function pastStripeW(){const w=clamp(1.6/V.s,2,16);return [2,3,4,6,8,11,16].find(x=>x>=w*0.95)||16;}
function apply(){
  board.style.transform=`translate(${V.x}px,${V.y}px) scale(${V.s})`;
  board.classList.toggle('z-far',V.s<0.42);
  board.classList.toggle('z-near',V.s>=0.8);
  board.classList.toggle('z-vfar',V.s<0.16);
  gfxMark();
  // Zoom-driven sizes are set where they are used, not on #board: a CSS variable on #board
  // makes the browser restyle every day cell on every zoom frame (was ~100 ms a frame on slow phones).
  if(CHIPS.length&&!chipRAF&&Math.abs(chipScale()-chipLs)>=0.02)chipRAF=requestAnimationFrame(()=>{chipRAF=0;layoutChips(false);});
  clearTimeout(chipIdleT);chipIdleT=setTimeout(()=>{if(CHIPS.length)layoutChips(true);},160);
  if(board.classList.contains('past-cross')){const pw=pastStripeW();if(pw!==pastPW){pastPW=pw;board.style.setProperty('--pw',pw+'px');}}
  if(!GFX_LITE&&document.documentElement.dataset.theme!=='chalk'){let g=32*V.s;while(g<14)g*=2;
    const gs=g.toFixed(2);if(gs!==dotsG){dotsG=gs;dots.style.backgroundSize=`${gs}px ${gs}px`;}
    const m=v=>((v+200)%g+g)%g-g;dots.style.transform=`translate(${m(V.x).toFixed(2)}px,${m(V.y).toFixed(2)}px)`;}
  if(viewReady)boardMoving();
  clearTimeout(viewSaveT);viewSaveT=setTimeout(()=>lsSet('yearboard-view',JSON.stringify({sig:cfgSig(),...V})),400);
}
function zoomAt(cx,cy,ns){ns=clamp(ns,MIN_S,MAX_S);const bx=(cx-V.x)/V.s,by=(cy-V.y)/V.s;V.s=ns;V.x=cx-bx*ns;V.y=cy-by*ns;apply();}
function area(){const top=64+(parseFloat(getComputedStyle(document.documentElement).paddingTop)||0);const bottom=72;return {x:12,y:top,w:innerWidth-24,h:innerHeight-top-bottom};}
function fitRect(bx,by,bw,bh,anim,maxS){
  const A=area();const s=clamp(Math.min(A.w/bw,A.h/bh)*0.94,MIN_S,maxS||MAX_S);
  V.s=s;V.x=A.x+(A.w-bw*s)/2-bx*s;V.y=A.y+(A.h-bh*s)/2-by*s;
  if(anim){board.classList.add('anim');setTimeout(()=>board.classList.remove('anim'),360);}
  apply();
}
function yearRect(i){const o=blockOrigin(i);return {x:o.x+MX-40,y:o.y+60,w:YW-2*MX+80,h:YH-60-MX+40};}
function fitYearBlock(y,anim){const i=y-S.cfg.start;if(i<0||i>=S.cfg.count)return;const r=yearRect(i);fitRect(r.x,r.y,r.w,r.h,anim);}
function fitAll(anim){const a=yearRect(0),b=yearRect(S.cfg.count-1);fitRect(a.x,a.y,b.x+b.w-a.x,b.y+b.h-a.y,anim);}
function boardRectOf(elm){const b=board.getBoundingClientRect(),r=elm.getBoundingClientRect();return {x:(r.left-b.left)/V.s,y:(r.top-b.top)/V.s,w:r.width/V.s,h:r.height/V.s};}
function fitMonth(y,m,anim){const c=board.querySelector(`.month[data-y="${y}"][data-m="${m}"]`);if(!c)return;const r=boardRectOf(c);fitRect(r.x,r.y,r.w,r.h,anim,1.6);}
function fitKeys(keys,anim){
  const rs=keys.map(k=>cells.get(k)).filter(Boolean).map(boardRectOf);if(!rs.length)return false;
  const x0=Math.min(...rs.map(r=>r.x)),y0=Math.min(...rs.map(r=>r.y)),x1=Math.max(...rs.map(r=>r.x+r.w)),y1=Math.max(...rs.map(r=>r.y+r.h));
  const padB=120;fitRect(x0-padB,y0-padB,x1-x0+padB*2,y1-y0+padB*2,anim,1.3);return true;
}

