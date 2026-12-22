/* ================= board painter ================= */
// The board is drawn on one <canvas id="paint">, whole, on every frame that changes. There are no layers or
// tiles for the browser to load, so no part of the board can appear late while zooming.
// The DOM board (#board) stays on top, fully transparent: it takes taps, holds text for screen readers, and is
// the source of fonts, colors and text positions: readTheme() measures sample elements, so a theme is still only CSS.
// Data to draw: MODEL (filled by buildYear), PC (one record per day, filled by decorateCell), CHIPS (layoutChips).
const cv=$('paint'),mctx=document.createElement('canvas').getContext('2d'); // mctx only measures text
let ctx=cv.getContext('2d'); // where the painter draws now: the screen, or a video frame (16c-year-video.js)
const MODEL={years:[],months:[],bars:[]};
const PC=new Map();
const C={x:0,y:0,s:0.2};          // the camera as shown; V is where it should be (they differ only during a flight)
let TH=null,drawRAF=0,flight=null,cvW=0,cvH=0,cvK=0;
const reduceMove=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ----- camera flights ----- */
// CSS-style cubic-bezier, so board flights match the CSS transitions that run beside them (opening a day)
function bezier(x1,y1,x2,y2){const f=(a,b,t)=>3*a*t*(1-t)*(1-t)+3*b*t*t*(1-t)+t*t*t;
  return x=>{if(x<=0)return 0;if(x>=1)return 1;let lo=0,hi=1,t=x;for(let i=0;i<22;i++){const v=f(x1,x2,t);if(v<x)lo=t;else hi=t;t=(lo+hi)/2;}return f(y1,y2,t);};}
const EASE_OUT=bezier(.2,.7,.2,1),EASE_FLY=bezier(.4,.05,.15,1);
function fly(dur,wheel){
  if(reduceMove()){flight=null;Object.assign(C,V);return;}
  const oct=Math.abs(Math.log2(V.s/C.s));
  flight={x0:C.x,y0:C.y,s0:C.s,t0:0,dur:dur||clamp(260+90*oct,320,500),ease:dur?EASE_OUT:EASE_FLY,wheel:!!wheel};
}
// a finger lands during a flight: the board stops right where it is seen
function stopFlight(){if(!flight)return;flight=null;V.x=C.x;V.y=C.y;V.s=C.s;apply();}
function stepFlight(t){
  const f=flight;if(!f.t0)f.t0=t;const p=clamp((t-f.t0)/f.dur,0,1);
  if(p>=1){flight=null;Object.assign(C,V);return;}
  camMix(C,{x:f.x0,y:f.y0,s:f.s0},V,f.ease(p));
}
// a camera on the way from a to b (e: 0..1): zooms by equal ratios, around one fixed point of the screen
function camMix(out,a,b,e){
  const r=b.s/a.s,s=a.s*Math.pow(r,e),q=Math.abs(r-1)<0.002?e:(s-a.s)/(b.s-a.s);
  out.s=s;out.x=a.x+(b.x-a.x)*q;out.y=a.y+(b.y-a.y)*q;return out;
}
function requestDraw(){if(!drawRAF)drawRAF=requestAnimationFrame(t=>{drawRAF=0;if(flight)stepFlight(t);drawBoard();if(flight)requestDraw();});}

/* ----- theme: measured from sample elements ----- */
function readTheme(){
  const box=el('div','paint-probe'),flags=['','sun','past','past sun','grp','grp sun','past grp','past grp sun','today'];
  box.innerHTML=`<div class="yhead" style="left:0;top:0"><div class="ynum">2026</div><div class="ymeta">0</div></div>
    <div class="month" style="left:0;top:0;width:${CW}px;height:${CH}px"><div class="mtitle"><span class="mn">М</span><span class="mc">0</span></div><div class="wdrow"><span>№</span><span>П</span><span class="sun">В</span></div>
    <div class="mgrid"><button class="wk" style="grid-area:1/1">1</button><button class="day" style="grid-area:1/2"><span class="dn">1</span><span class="np">n</span></button><button class="day we" style="grid-area:1/3"></button><div class="chipbox"><button class="chip">Г</button></div></div></div>
    <div class="month cur"><div class="mtitle"><span class="mn">М</span></div></div>${flags.map(f=>`<button class="day ${f}"><span class="dn">1</span></button>`).join('')}
    <button class="addyear"><span class="plus">+</span><span>1</span></button>`;
  document.body.appendChild(box);
  const q=s=>box.querySelector(s),cs=(e,p)=>getComputedStyle(e,p),px=v=>parseFloat(v)||0;
  const root=cs(document.documentElement),va=(n,d)=>root.getPropertyValue(n).trim()||d;
  const txt=e=>{ // font, color and first baseline (from the element's own top): an empty inline-block sits exactly on the baseline
    const c=cs(e),mk=el('i');mk.style.cssText='display:inline-block;width:0;height:0';e.insertBefore(mk,e.firstChild);
    const base=mk.getBoundingClientRect().bottom-e.getBoundingClientRect().top;mk.remove();
    return {font:`${c.fontWeight} ${c.fontSize} ${c.fontFamily}`,size:px(c.fontSize),color:c.color,ls:c.letterSpacing==='normal'?'0px':c.letterSpacing,up:c.textTransform==='uppercase',
      x:e.offsetLeft+px(c.paddingLeft),top:e.offsetTop,h:e.offsetHeight,pl:px(c.paddingLeft),pr:px(c.paddingRight),base};};
  const chip=q('.chip');chip.style.setProperty('--gf','rgb(1, 2, 3)');chip.style.setProperty('--gi','rgb(4, 5, 6)');
  const role=v=>v==='rgb(1, 2, 3)'?'f':v==='rgb(4, 5, 6)'?'i':v;
  const cc=cs(chip),mo=q('.month'),mc=cs(mo),ad=q('.addyear'),ac=cs(ad),td=q('.day.today .dn'),tc=cs(td);
  const t={
    accent:va('--accent'),accentSoft:va('--accent-soft'),muted:va('--muted'),ink:va('--ink'),
    ground:hexRgb(va('--ground','#fff')),mix:MIXOK?px(va('--gmix','100%'))/100:1,mixed:new Map(),
    pastFill:va('--past-fill'),pastLine:va('--past-line'),selTint:va('--sel-tint'),selW:+va('--sel-w',4),todayW:+va('--today-w',7),
    stripBg:va('--strip-bg'),
    ynum:txt(q('.ynum')),ymeta:txt(q('.ymeta')),yx:q('.yhead').offsetLeft,yh:q('.yhead').offsetHeight,
    card:mc.backgroundColor,cardR:px(mc.borderTopLeftRadius),frame:va('--card-line',''),cardShadow:mc.boxShadow!=='none'&&!/inset/.test(mc.boxShadow),
    mn:txt(q('.mn')),mnCur:cs(q('.cur .mn')).color,mc:txt(q('.mc')),wd:txt(q('.wdrow span:nth-child(2)')),wdSun:cs(q('.wdrow .sun')).color,wk:txt(q('.wk')),
    cell:cs(q('.day')).backgroundColor,cellWe:cs(q('.day.we')).backgroundColor,cellR:px(cs(q('.day')).borderTopLeftRadius),
    dn:txt(q('.dn')),np:txt(q('.np')),npLH:px(cs(q('.np')).lineHeight),
    dnc:{},dnShadow:{},
    today:{...txt(td),bg:tc.backgroundColor,r:px(tc.borderTopLeftRadius),x0:td.offsetLeft,ring:cs(td,'::before').content!=='none'},
    chip:{...txt(chip),bg:role(cc.backgroundColor),fg:role(cc.color),r:px(cc.borderTopLeftRadius),rb:px(cc.borderBottomLeftRadius),bt:px(cc.borderTopWidth),bb:px(cc.borderBottomWidth)},
    add:{...txt(ad.lastElementChild),plus:txt(q('.plus')),bg:ac.backgroundColor,line:ac.borderTopColor,w:px(ac.borderTopWidth),r:px(ac.borderTopLeftRadius),gap:px(ac.columnGap)}
  };
  flags.forEach((f,i)=>{const d=cs(box.querySelectorAll(':scope>.day')[i].firstChild);t.dnc[f]=d.color;t.dnShadow[f]=d.textShadow!=='none'?(/rgba?\([^)]*\)/.exec(d.textShadow)||[''])[0]:'';});
  box.remove();TH=t;
  awaitFonts(themeFonts());
}
// Safari may stay silent when a font arrives after an early fonts.ready (no loadingdone), and the board would keep a fallback font.
// So ask for every font by name, once, and redraw when it is here.
const FONT_TEXT='Яя Aa 1',fontsAsked=new Set();let fontsT=0;
const themeFonts=()=>[...Object.values(TH),TH.add.plus].filter(x=>x&&x.font).map(x=>x.font);
function loadFonts(list){ // gives the number of fonts that were not here yet, when all of them have come or failed
  if(!document.fonts||!document.fonts.load)return Promise.resolve(0);
  const late=[...new Set(list)].filter(f=>{try{return !document.fonts.check(f,FONT_TEXT);}catch{return false;}});
  // fonts mostly come together: one redraw for all of them, but a stuck one does not hold back the rest
  const here=()=>{clearTimeout(fontsT);fontsT=setTimeout(fontsChanged,30);};
  return Promise.all(late.map(f=>document.fonts.load(f,FONT_TEXT).then(here,()=>{}))).then(()=>late.length);
}
function awaitFonts(list){const ask=list.filter(f=>!fontsAsked.has(f));ask.forEach(f=>fontsAsked.add(f));if(ask.length)loadFonts(ask);}
function themeChanged(){TH=null;requestDraw();}
function hexRgb(h){const m=/^#([0-9a-f]{6})$/i.exec(h);if(!m)return [255,255,255];const n=parseInt(m[1],16);return [n>>16,n>>8&255,n&255];}
// group color as laid on the board (chalk mixes it with the board color)
function gfill(f){let v=TH.mixed.get(f);if(!v){const a=hexRgb(f),m=TH.mix;v='rgb('+a.map((c,i)=>Math.round(c*m+TH.ground[i]*(1-m))).join(',')+')';TH.mixed.set(f,v);}return v;}

/* ----- drawing ----- */
const RING=new Path2D('M33 7c13 1 22 10 21 23s-12 24-26 23S5 42 6 28 18 6 35 9'); // hand-drawn circle around today (chalk)
const ramp=(v,a,b)=>clamp((v-a)/(b-a),0,1);
const clear=c=>!c||c==='transparent'||c==='rgba(0, 0, 0, 0)';
let fillNow='',fontNow='';
function fill(c){if(c!==fillNow)ctx.fillStyle=fillNow=c;}
function type(t){if(t.font!==fontNow){ctx.font=fontNow=t.font;if('letterSpacing' in ctx)ctx.letterSpacing=t.ls;}}
function rr(x,y,w,h,r,flat){if(flat||!r){ctx.fillRect(x,y,w,h);return;}ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fill();}
function ringIn(x,y,w,h,r,lw,color){ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.beginPath();const i=lw/2,k=Math.max(r-i,0);if(ctx.roundRect)ctx.roundRect(x+i,y+i,w-lw,h-lw,k);else ctx.rect(x+i,y+i,w-lw,h-lw);ctx.stroke();}
const widths=new Map();
function textW(t,s){const k=t.font+'|'+s;let v=widths.get(k);if(v==null){mctx.font=t.font;if('letterSpacing' in mctx)mctx.letterSpacing=t.ls;v=mctx.measureText(s).width;if(widths.size>4000)widths.clear();widths.set(k,v);}return v;}
function cut(t,s,max){ // shorten with an ellipsis, like text-overflow
  if(textW(t,s)<=max+0.5)return s;const e=textW(t,'…');let lo=0,hi=s.length;while(lo<hi){const m=(lo+hi+1)>>1;if(textW(t,s.slice(0,m))+e<=max)lo=m;else hi=m-1;}
  return s.slice(0,lo)+'…';}
function noteLines(pc,w){ // note preview: as many whole lines as fit under the number, long words broken
  const max=clamp(Math.floor((CELL-TH.np.top)/TH.npLH)||1,1,3);
  if(pc.nl&&pc.nlw===w&&pc.nlm===max&&pc.nlf===TH.np.font)return pc.nl;
  const t=TH.np,out=[];let cur='',rest=pc.note.replace(/\s+/g,' ').trim().split(' '),more=false;
  while(rest.length){let wd=rest.shift();const tr=cur?cur+' '+wd:wd;
    if(textW(t,tr)<=w){cur=tr;continue;}
    if(cur){out.push(cur);cur='';rest.unshift(wd);}
    else{let n=wd.length;while(n>1&&textW(t,wd.slice(0,n))>w)n--;out.push(wd.slice(0,n));if(n<wd.length)rest.unshift(wd.slice(n));}
    if(out.length===max){more=rest.length>0;break;}}
  if(cur&&out.length<max)out.push(cur);
  if(more){let l=out[max-1];while(l&&textW(t,l+'…')>w)l=l.slice(0,-1);out[max-1]=l+'…';}
  pc.nl=out;pc.nlw=w;pc.nlm=max;pc.nlf=t.font;return out;
}
function sizeCanvas(){
  const w=vp.clientWidth,h=vp.clientHeight,k=Math.min(devicePixelRatio||1,GFX_LITE?1.5:3);
  if(w===cvW&&h===cvH&&k===cvK)return;cvW=w;cvH=h;cvK=k;cv.width=Math.round(w*k);cv.height=Math.round(h*k);
}
// the breathing light around today (CSS #todayGlow) follows the drawn cell; off screen it is hidden, which also stops it
const glow=$('todayGlow');let glowKey='';
function placeGlow(){
  const c=PC.get(builtToday),s=C.s,w=CELL*s,b=8+20*Math.min(s,1.2),x=c?C.x+c.x*s:0,y=c?C.y+c.y*s:0,m=b*2.5;
  const off=!c||x+w<-m||y+w<-m||x>cvW+m||y>cvH+m;
  if(glow.hidden!==off)glow.hidden=off;if(off)return;
  const key=s+'|'+TH.cellR,st=glow.style;
  if(key!==glowKey){glowKey=key;st.width=st.height=w+'px';st.borderRadius=TH.cellR*s+'px';st.setProperty('--b',b.toFixed(1)+'px');}
  st.transform=`translate(${x}px,${y}px)`;
}
function drawBoard(){
  if(!MODEL.months.length)return;
  if(DV.open&&!DV.anim){glow.hidden=true;return;} // the day view covers the board
  if(!TH)readTheme();
  sizeCanvas();
  placeGlow();
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
  paintBoard({x:C.x,y:C.y,s:C.s,w:cvW,h:cvH,k:cvK,dpr:devicePixelRatio||1,lite:GFX_LITE,sel:selecting(),picked:S.sel});
}
// Draws the board on ctx. o: camera x,y,s; size w,h in CSS px, k = canvas pixels per CSS px, dpr = real pixels per CSS px (text fading);
// sel = selection mode, picked = selected days. For the video also: year = draw only this year ("2026"), day(c) = record to draw
// instead of c, chip(c) = opacity of a group label, noText = no note text.
function paintBoard(o){
  const s=o.s,k=o.k,lite=o.lite,sel=o.sel,T=TH;
  ctx.setTransform(k*s,0,0,k*s,k*o.x,k*o.y);
  fillNow=fontNow='';ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.globalAlpha=1;ctx.lineCap='butt';ctx.setLineDash([]);
  if('textRendering' in ctx)ctx.textRendering='geometricPrecision';
  const L=-o.x/s,Tp=-o.y/s,R=L+o.w/s,B=Tp+o.h/s,on=(x,y,w,h)=>x<R&&x+w>L&&y<B&&y+h>Tp;
  const seen=(size,a=3.2,b=4.4)=>ramp(size*s*o.dpr,a,b); // text too small to read (in real screen pixels) fades out

  // "+ year" bars
  for(const b of MODEL.bars){if(o.year||!on(b.x,b.y,b.w,b.h))continue;const a=T.add;
    if(!clear(a.bg)){fill(a.bg);rr(b.x,b.y,b.w,b.h,a.r);}
    ctx.setLineDash([a.w*3,a.w*2]);ringIn(b.x,b.y,b.w,b.h,a.r,a.w,a.line);ctx.setLineDash([]);
    const pw=textW(a.plus,'+'),tw=textW(a,b.t),tot=pw+a.gap+tw;fill(a.color);ctx.save();ctx.translate(b.x+b.w/2,b.y+b.h/2);if(b.v)ctx.rotate(-Math.PI/2);
    type(a.plus);ctx.fillText('+',-tot/2,a.plus.size*0.32);type(a);ctx.fillText(b.t,-tot/2+pw+a.gap,a.size*0.35);ctx.restore();fillNow=fontNow='';}
  // year headings
  for(const y of MODEL.years){if(o.year&&y.t!==o.year)continue;const n=T.ynum,m=T.ymeta,x=y.x+T.yx,mx=x+n.x+textW(n,y.t)+36;
    if(!on(x,y.y,mx-x+textW(m,y.meta)+16,T.yh))continue;
    if(sel){fill(T.accentSoft);rr(x,y.y,mx-x+textW(m,y.meta)+16,T.yh,24);}
    type(n);fill(n.color);ctx.fillText(y.t,x+n.x,y.y+n.top+n.base);
    if(seen(m.size)){type(m);fill(m.color);ctx.fillText(y.meta,mx,y.y+m.top+m.base);}}
  // month cards
  const ms=MODEL.months.filter(m=>(!o.year||m.yr===o.year)&&on(m.x-8,m.y-8,CW+16,CH+16));
  if(!clear(T.card)){
    if(T.cardShadow&&!lite){fill('rgba(24,26,48,.017)');for(const g of [14,7,1])for(const m of ms)rr(m.x-g,m.y+7-g,CW+g*2,CH+g*2,T.cardR+Math.max(g,0));} // a few flat layers: canvas blur is slow on phones
    fill(T.card);for(const m of ms)rr(m.x,m.y,CW,CH,T.cardR);}
  if(T.frame&&!lite)for(const m of ms)ringIn(m.x,m.y,CW,CH,T.cardR,2,T.frame);
  const aMc=seen(T.mc.size),aWd=lite&&s<0.16?0:seen(T.wd.size),aWk=lite&&s<0.16?0:seen(T.wk.size);
  for(const m of ms){
    if(sel){fill(T.accentSoft);rr(m.x+20,m.y+20,CW-40,64,10);}
    const n=T.mn;type(n);fill(m.cur?T.mnCur:n.color);ctx.fillText(m.t,m.x+n.x,m.y+n.top+n.base);
    if(aMc){ctx.globalAlpha=aMc;type(T.mc);fill(T.mc.color);ctx.fillText(m.mc,m.x+n.x+textW(n,m.t)+14,m.y+T.mc.top+T.mc.base);}
    if(aWd){ctx.globalAlpha=aWd;const w=T.wd,by=m.y+w.top+w.base;type(w);
      m.wd.forEach((d,i)=>{const t=w.up?d.t.toUpperCase():d.t;fill(d.sun?T.wdSun:w.color);ctx.fillText(t,i?m.x+20+WKW+GAP+(i-1)*(CELL+GAP)+w.pl:m.x+20+(WKW-textW(w,t))/2,by);});}
    if(sel&&s>0.06){ctx.globalAlpha=1;fill(T.accentSoft);for(const w of m.wk)rr(m.x+20,w.y,WKW,CELL,8);}
    if(aWk){ctx.globalAlpha=aWk;type(T.wk);fill(sel?T.accent:T.wk.color);for(const w of m.wk)ctx.fillText(w.t,m.x+20+(WKW-textW(T.wk,w.t))/2,w.y+T.wk.base);}
    ctx.globalAlpha=1;}
  // days
  const cs=[];for(const m of ms)for(const c of m.days)if(on(c.x-4,c.y-4,CELL+8,CELL+8))cs.push(o.day?o.day(c):c);
  const flat=T.cellR*s<1.3,r=T.cellR,far=1-ramp(s,0.34,0.5);
  for(const we of [false,true]){const c0=we?T.cellWe:T.cell;fill(c0);for(const c of cs)if(!c.g&&c.we===we)rr(c.x,c.y,CELL,CELL,r,flat);}
  for(const c of cs)if(c.g){const n=c.g.length;
    if(n===1){fill(gfill(c.g[0]));rr(c.x,c.y,CELL,CELL,r,flat);continue;}
    const w=CELL/n;for(let i=0;i<n;i++){fill(gfill(c.g[i]));rr(c.x+i*w,c.y,w,CELL,[i?0:r,i===n-1?r:0,i===n-1?r:0,i?0:r],flat);}}
  const aNp=o.noText?0:ramp(s,0.72,0.86);
  if(aNp){ctx.globalAlpha=aNp;type(T.np);fill(T.np.color);for(const c of cs)if(c.note){
    const ls=noteLines(c,CELL-14-(c.bars?10:0)),y=c.y+T.np.top;type(T.np);for(let i=0;i<ls.length;i++)ctx.fillText(ls[i],c.x+T.np.x,y+T.np.base+i*T.npLH);}ctx.globalAlpha=1;}
  if(S.cfg.pastOn&&S.cfg.pastStyle==='fill'){fill(T.pastFill);for(const c of cs)if(c.past)rr(c.x,c.y,CELL,CELL,r,flat);}
  if(S.cfg.pastOn&&S.cfg.pastStyle==='cross'){const pw=clamp(1.6/s,2,16),e=pw*1.414,q=r*0.29,E=CELL;fill(T.pastLine);
    for(const c of cs)if(c.past){const x=c.x,y=c.y;ctx.beginPath();
      if(e<q*2){const a=q+e/2,b=q-e/2;ctx.moveTo(x+a,y+b);ctx.lineTo(x+E-b,y+E-a);ctx.lineTo(x+E-a,y+E-b);ctx.lineTo(x+b,y+a);} // thin: plain ends inside the rounded corner
      else{ctx.moveTo(x+e,y);ctx.lineTo(x+E,y+E-e);ctx.lineTo(x+E-q,y+E-q);ctx.lineTo(x+E-e,y+E);ctx.lineTo(x,y+e);ctx.lineTo(x+q,y+q);}
      ctx.fill();}}
  const aDn=lite&&s<0.16?0:seen(T.dn.size,5,7);
  if(aDn){const d=T.dn,shade=!lite&&s>0.25;ctx.globalAlpha=aDn;type(d);
    for(const c of cs){if(c.today)continue;const f=c.flags+(c.g?(c.flags?' grp':'grp'):''),v=c.g?c.flagsG:c.flags,col=T.dnc[v]||T.dnc[f]||d.color,sh=shade&&c.g&&T.dnShadow[v];
      if(sh){fill(sh);ctx.fillText(c.t,c.x+d.x,c.y+d.top+d.base+1.4);}
      fill(col);ctx.fillText(c.t,c.x+d.x,c.y+d.top+d.base);}
    ctx.globalAlpha=1;}
  // note dot and strip of blocks: grow as the board moves away, so they stay visible
  const dSize=9+11*far-2*ramp(s,0.76,0.84),dR=7-far,dTop=8-2*far,stW=7+7*far,stTop=6-far;
  const dotA=1-0.45*ramp(s,0.76,0.84);
  if(!(lite&&s<0.1))for(const c of cs)if(c.bars){const x=c.x+CELL-5-stW,y=c.y+stTop,h=CELL-stTop*2;fill(T.stripBg);rr(x,y,stW,h,3+far,s<0.35);
    for(const b of c.bars){fill(b.c);if(b.ok)ctx.globalAlpha=0.45;ctx.fillRect(x,y+b.y*h,stW,Math.max(b.h*h,1));if(b.ok)ctx.globalAlpha=1;}}
  ctx.globalAlpha=dotA;fill(T.ink);
  for(const c of cs)if(c.note){const x=c.x+CELL-(c.bars?17+7*far:dR)-dSize/2;ctx.beginPath();ctx.arc(x,c.y+dTop+dSize/2,dSize/2,0,6.2832);ctx.fill();}
  ctx.globalAlpha=1;
  // today and selection
  for(const c of cs){
    if(c.today){const t=T.today;
      if(far>0)ringIn(c.x,c.y,CELL,CELL,r,Math.max(T.todayW*far,0.1),T.accent);
      if(!clear(t.bg)){fill(t.bg);rr(c.x+t.x0,c.y+t.top,textW(t,c.t)+t.pl+t.pr,t.h,Math.min(t.r,t.h/2));}
      type(t);if(c.g&&T.dnShadow.grp&&!lite&&s>0.25){fill(T.dnShadow.grp);ctx.fillText(c.t,c.x+t.x,c.y+t.top+t.base+1.4);}
      fill(t.color);ctx.fillText(c.t,c.x+t.x,c.y+t.top+t.base);
      if(t.ring){ctx.save();ctx.translate(c.x+t.x0-11,c.y+t.top-10);ctx.scale(44/60,44/60);ctx.strokeStyle=T.accent;ctx.lineWidth=3.4;ctx.lineCap='round';ctx.stroke(RING);ctx.restore();fillNow=fontNow='';}}
    if(o.picked&&o.picked.has(c.k)){fill(T.selTint);rr(c.x,c.y,CELL,CELL,r,flat);ringIn(c.x,c.y,CELL,CELL,r,T.selW+(9-T.selW)*far,T.accent);}}
  // group labels
  if(CHIPS.length){const h=T.chip;layoutChips(clamp(0.75/s,1,3.6));
    for(const c of CHIPS){if(!c.pw||(o.year&&c.m.yr!==o.year))continue;const a=o.chip?o.chip(c):1;if(!a)continue;const m=c.m,x=m.x+20+c.px,y1=m.y+GRID_Y+c.r*(CELL+GAP)-3,ls=chipLs,H=c.h*ls;
      if(!on(x,y1-H,c.pw,H))continue;
      const f=c.f,ink=c.i,pick=v=>v==='f'?f:v==='i'?ink:v,w=c.pw/ls;
      ctx.save();ctx.globalAlpha=a;ctx.translate(x,y1);ctx.scale(ls,ls);
      if(h.bt&&!lite&&s>0.2){ctx.fillStyle='rgba(24,26,48,.07)';rr(-0.6,-c.h+0.6,w+1.2,c.h+1.2,h.r+0.6);}
      ctx.fillStyle=pick(h.bg);rr(0,-c.h,w,c.h,[h.r,h.r,h.rb,h.rb]);
      if(h.bt)ringIn(0,-c.h,w,c.h,h.r,h.bt,pick(h.fg));else if(h.bb){ctx.fillStyle=f;ctx.fillRect(0,-h.bb,w,h.bb);}
      type(h);ctx.fillStyle=pick(h.fg);ctx.fillText(cut(h,c.t,w-h.pl-h.pr-h.bt*2),h.pl+h.bt,-c.h+h.base);
      ctx.restore();fillNow=fontNow='';}}
}
window.__cam=C; // read by dev/test
cv.addEventListener('contextrestored',themeChanged);
document.addEventListener('visibilitychange',()=>{document.documentElement.classList.toggle('asleep',document.hidden);if(!document.hidden)requestDraw();});
addEventListener('resize',requestDraw);addEventListener('pageshow',requestDraw);
