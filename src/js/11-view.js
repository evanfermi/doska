/* ================= view ================= */
let viewSaveT;
function apply(){
  board.style.transform=`translate(${V.x}px,${V.y}px) scale(${V.s})`;
  board.classList.toggle('z-far',V.s<0.42);
  board.classList.toggle('z-near',V.s>=0.8);
  board.style.setProperty('--ls',clamp(0.75/V.s,1,3.6).toFixed(3));
  if(CHIPS.length&&!chipRAF&&Math.abs(clamp(0.75/V.s,1,3.6)-chipLs)>=0.02)chipRAF=requestAnimationFrame(()=>{chipRAF=0;layoutChips(false);});
  board.style.setProperty('--pw',clamp(1.6/V.s,2,16).toFixed(1)+'px');
  let g=32*V.s;while(g<14)g*=2;
  vp.style.backgroundSize=`${g}px ${g}px`;
  vp.style.backgroundPosition=`${V.x%g}px ${V.y%g}px`;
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

