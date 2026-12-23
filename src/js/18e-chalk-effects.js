/* ================= chalk effects in the day view ================= */
// A block made by a tap is hidden by its sheet, so it is drawn when the sheet closes (freshBlock).
// renderBlocks(fx) compares the blocks before and after: a new one is drawn with chalk, a deleted one is wiped off into dust.
// Chalk theme and full graphics only. The data is saved before an effect starts, and nothing waits for it to end.
// The pictures are canvases inside #tlc: they take no taps, scroll with the day and vanish with the grid (drawGrid),
// so another day or a pinch ends them. They run once, never endlessly.
const FX_FILL=320,FX_DUST=860,FX_WIPE=240,FX_MAX_DUST=700;
const fxTiles=new Map();let fxHoles=null;
const fxRnd=(a,b)=>a+Math.random()*(b-a);
// one square of chalk in this color: solid, with small holes where the board shows through
function chalkTile(color,k){
  const id=color+k;let t=fxTiles.get(id);if(t)return t;
  const n=Math.round(160*k),square=()=>{const q=document.createElement('canvas');q.width=q.height=n;return q;};
  if(!fxHoles||fxHoles.width!==n){fxHoles=square();const h=fxHoles.getContext('2d');for(let i=0;i<4000;i++){const s=fxRnd(.4,1.25)*k;h.globalAlpha=fxRnd(.3,.95);h.fillRect(Math.random()*n,Math.random()*n,s,s);}}
  t=square();const c=t.getContext('2d');c.fillStyle=color;c.fillRect(0,0,n,n);c.globalCompositeOperation='destination-out';c.drawImage(fxHoles,0,0);
  if(fxTiles.size>11)fxTiles.delete(fxTiles.keys().next().value);
  fxTiles.set(id,t);return t;
}
function fxRects(){
  const out=new Map();
  for(const n of tlc.querySelectorAll('.blk')){const s=n.style;out.set(n.dataset.id,{x:parseFloat(s.left),y:parseFloat(s.top),w:parseFloat(s.width),h:parseFloat(s.height),color:s.backgroundColor,node:n});}
  return out;
}
// a canvas over the visible part of these blocks; its drawing units are the pixels of #tlc
function fxCanvas(list,z,side,below){
  const top=DV.offset,bot=top+tlH();
  const x0=Math.max(0,Math.min(...list.map(r=>r.x))-side),x1=Math.min(tl.clientWidth,Math.max(...list.map(r=>r.x+r.w))+side);
  const y0=Math.max(top-20,Math.min(...list.map(r=>r.y))-side),y1=Math.min(bot+20,Math.max(...list.map(r=>r.y+r.h))+below);
  if(!(x1>x0&&y1>y0))return null;
  const k=Math.min(devicePixelRatio||1,2),cv=document.createElement('canvas');cv.className='fx';cv.setAttribute('aria-hidden','true');
  cv.width=Math.ceil((x1-x0)*k);cv.height=Math.ceil((y1-y0)*k);
  cv.style.cssText=`left:${x0.toFixed(1)}px;top:${y0.toFixed(1)}px;width:${(cv.width/k).toFixed(2)}px;height:${(cv.height/k).toFixed(2)}px;z-index:${z}`;
  const c=cv.getContext('2d');if(!c)return null;
  c.setTransform(k,0,0,k,-x0*k,-y0*k);c.lineCap=c.lineJoin='round';tlc.appendChild(cv);
  const pats=new Map();
  return {cv,c,wipe:()=>c.clearRect(x0,y0,x1-x0+1,y1-y0+1),
    pat:color=>{let p=pats.get(color);if(!p){p=c.createPattern(chalkTile(color,k),'repeat');try{p.setTransform(new DOMMatrix().scale(1/k));}catch{}pats.set(color,p);}return p;}};
}
function fxRun(f,ms,step){
  let t0=0;
  const end=()=>{f.cv.remove();f.cv.width=f.cv.height=0;}; // iPhone frees a canvas sooner when it is empty
  const go=t=>{if(!f.cv.isConnected)return end();t0=t0||t;if(t-t0>=ms)return end();
    try{step(t-t0);}catch{return end();} // a phone out of memory: no effect, but everything else works
    requestAnimationFrame(go);};
  try{step(0);}catch{return end();} // the first picture at once, or the block would blink
  requestAnimationFrame(go);
}
const fxBox=(c,r)=>{c.beginPath();if(c.roundRect)c.roundRect(r.x,r.y,r.w,r.h,Math.min(5,r.h/2));else c.rect(r.x,r.y,r.w,r.h);};
// zigzag that covers the block: slanted strokes, along its longer side
function fxZigzag(r){
  const wide=r.w>=r.h,len=wide?r.w:r.h,across=wide?r.h:r.w,lw=clamp(across/4,5,16),lean=Math.min(across*.55,60),out=[];
  let up=true;
  for(let s=-lean/2;s<len+lean/2+lw;s+=lw*.62,up=!up){
    const a=s+(up?lean/2:-lean/2)+fxRnd(-.15,.15)*lw,b=(up?0:across)+fxRnd(-.1,.3)*lw*(up?1:-1);
    out.push(wide?[r.x+a,r.y+b]:[r.x+b,r.y+a]);
  }
  return {pts:out,lw};
}
// blocks appear one after another, quickly enough for a whole template to be ready in about a second
function fxDraw(list){
  const f=fxCanvas(list,1,4,4);if(!f)return;
  const gap=list.length>1?Math.min(60,600/(list.length-1)):0,c=f.c;
  list.sort((a,b)=>a.y-b.y||a.x-b.x);
  const jobs=list.map((r,i)=>{const {pts,lw}=fxZigzag(r),at=i*gap;r.node.style.setProperty('--fx',Math.round(at)+'ms');r.node.classList.add('drawn');
    let n=0;for(let j=1;j<pts.length;j++)n+=Math.hypot(pts[j][0]-pts[j-1][0],pts[j][1]-pts[j-1][1]);
    return {r,pts,lw,at,len:n,i:0,p:pts[0],done:0,framed:false};});
  fxRun(f,FX_FILL+gap*(list.length-1)+260,t=>{
    for(const j of jobs){
      if(j.off)continue;
      if(!j.r.node.isConnected||j.r.node.classList.contains('lift')){j.off=true;c.clearRect(j.r.x-3,j.r.y-3,j.r.w+6,j.r.h+6);continue;} // deleted or dragged meanwhile
      const u=clamp((t-j.at)/FX_FILL,0,1);if(!u||j.i>=j.pts.length-1)continue;
      c.save();c.strokeStyle=f.pat(j.r.color);
      if(!j.framed){j.framed=true;c.lineWidth=1.6;c.globalAlpha=.8;fxBox(c,j.r);c.stroke();}
      fxBox(c,j.r);c.clip();c.globalAlpha=.85;c.lineWidth=j.lw;c.beginPath();c.moveTo(...j.p);
      let left=u*(2-u)*j.len-j.done;
      while(left>0&&j.i<j.pts.length-1){
        const q=j.pts[j.i+1],d=Math.hypot(q[0]-j.p[0],q[1]-j.p[1]);
        if(d<=left){c.lineTo(...q);j.p=q;j.i++;left-=d;j.done+=d;}
        else{const m=left/d;j.p=[j.p[0]+(q[0]-j.p[0])*m,j.p[1]+(q[1]-j.p[1])*m];c.lineTo(...j.p);j.done+=left;left=0;}
      }
      c.stroke();c.restore();
    }
  });
}
// a chip of chalk: a small broken shape with three to five uneven corners
function fxShard(){
  const n=3+Math.floor(Math.random()*3),flat=fxRnd(.45,1),out=[];
  for(let i=0;i<n;i++){const a=(i+fxRnd(-.3,.3))/n*6.283,r=fxRnd(.55,1.15);out.push([Math.cos(a)*r,Math.sin(a)*r*flat]);}
  return out;
}
function fxDust(list){
  const f=fxCanvas(list,4,26,110);if(!f)return;
  const c=f.c,want=list.map(r=>clamp(r.w*r.h/45,60,480)),k=Math.min(1,FX_MAX_DUST/want.reduce((a,b)=>a+b,0)),chalk=getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
  const jobs=list.map((r,i)=>{
    const edge=[];for(let j=0,n=clamp(Math.round(r.h/30),1,12);j<=n;j++)edge.push(fxRnd(-8,8)); // the edge of the wiping hand is not straight
    const bits=[];for(let j=Math.round(want[i]*k);j--;){const x=Math.random(),shard=Math.random()<.42;
      bits.push({x:r.x+x*r.w,y:r.y+Math.random()*r.h,at:x*FX_WIPE+fxRnd(-10,30),life:fxRnd(300,580),vx:fxRnd(-16,60),vy:fxRnd(-46,14),light:Math.random()<.25,
        s:shard?fxRnd(1.7,4.2):fxRnd(.8,1.9),p:shard?fxShard():null,q:fxRnd(0,6.3),turn:fxRnd(-11,11)});}
    return {r,edge,bits};});
  fxRun(f,FX_DUST,t=>{
    f.wipe();
    for(const {r,edge,bits} of jobs){
      const x=r.x-10+(r.w+20)*clamp(t/FX_WIPE,0,1),right=r.x+r.w+20;
      c.save();fxBox(c,r);c.clip();c.fillStyle=f.pat(r.color);
      const smear=.26*(1-clamp(t/(FX_DUST*.8),0,1));if(smear>0){c.globalAlpha=smear;c.fillRect(r.x,r.y,r.w,r.h);}
      if(t<FX_WIPE){c.globalAlpha=.9;c.beginPath();c.moveTo(right,r.y);edge.forEach((e,j)=>c.lineTo(x+e,r.y+r.h*j/(edge.length-1)));c.lineTo(right,r.y+r.h);c.fill();}
      c.restore();
      for(const b of bits){const a=(t-b.at)/1000,u=(t-b.at)/b.life;if(a<0||u>=1)continue;
        c.globalAlpha=.95*(1-u*u);c.fillStyle=b.light?chalk:r.color;const s=b.s*(1-u*.35),x=b.x+b.vx*a,y=b.y+b.vy*a+230*a*a;
        if(!b.p){c.fillRect(x,y,s,s);continue;}
        const q=b.q+b.turn*a,co=Math.cos(q)*s,si=Math.sin(q)*s;c.beginPath();for(const [px,py] of b.p)c.lineTo(x+px*co-py*si,y+px*si+py*co);c.fill();}
      c.globalAlpha=1;
    }
  });
}
// was: blocks before the change (fxRects); again: a block to draw anew although it was there
function fxChange(was,again){
  if(THEME!=='chalk')return;
  const now=fxRects(),gone=[...was].filter(([id])=>!now.has(id)).map(x=>x[1]),fresh=[...now].filter(([id])=>!was.has(id)||id===again).map(x=>x[1]);
  if(gone.length)buzz([12,34,8,26,5]);else if(fresh.length)buzz([8,42,6,42,6]);
  if(GFX_LITE||reduceMotion||!(gone.length+fresh.length))return;
  const top=DV.offset,bot=top+tlH(),seen=r=>r.w>0&&r.y<bot&&r.y+r.h>top;
  const g=gone.filter(seen),n=fresh.filter(seen);
  if(g.length)fxDust(g);if(n.length)fxDraw(n);
}
