/* ================= "My year" video ================= */
// A vertical clip made on the device: the year fills up day by day, the camera flies to today, the day opens and its blocks grow.
// videoStory() prepares everything once; its draw(ctx,k,t) paints second t, the same for the preview and for the file.
// Privacy: note text is never drawn. With "hide names" on, block titles and group names are not drawn either.
// Everything important stays between 130 and 1560 px of the 1920: above and below, TikTok and Instagram put their own buttons and texts.
const VID_W=390,VID_H=390*16/9,VID_FPS=30,VID_OUT=1080/390,VID_KEY='doska-video-hide'; // drawn as on a 390 px wide phone, saved as 1080×1920
function videoStory(hide){
  if(!TH)readTheme();
  const root=getComputedStyle(document.documentElement),va=n=>root.getPropertyValue(n).trim(),ui=va('--f-ui'),disp=va('--f-display'),chalk=THEME==='chalk';
  const F=(w,size,fam)=>({font:`${w} ${size}px ${fam}`,size,ls:'0px'}),dispW=chalk?400:700;
  const gs=getComputedStyle($('todayGlow')),glowC=gs.getPropertyValue('--glow').trim(),glowIn=+gs.getPropertyValue('--glow-in')||0;
  const rgba=(hex,a)=>`rgba(${hexRgb(hex).join(',')},${a})`,ground=va('--ground'),col={line:va('--line'),muted:va('--muted'),ink:va('--ink'),accent:va('--accent'),now:va('--now'),paper:getComputedStyle(tl).backgroundColor};
  const tk=builtToday,yNow=+tk.slice(0,4),yr=onBoard(yNow)?yNow:S.cfg.start,year=String(yr);
  // the day that opens: today, or the closest day of this year that has blocks
  const far=k=>Math.abs(parseKey(k)-parseKey(tk)),busy=Object.keys(S.days).filter(k=>PC.has(k)&&k.slice(0,4)===year&&dayBlocks(k).length).sort((a,b)=>far(a)-far(b));
  const key=busy[0]||(PC.has(tk)?tk:year+'-01-01'),opens=busy.length>0,cell=PC.get(key),M=chipLayers[yr+'-'+(+key.slice(5,7)-1)].M;
  // seconds
  const FILL0=.4,FILL=4.2,FLY=5,NEAR=7.2,OPEN=7.9,GROW=8.3,SIGN=opens?11:8.6,len=SIGN+1.5;
  // every day twice: empty, and with its colors. Past days are not dimmed here, the whole year should shine
  const keys=[...PC.keys()].filter(k=>k.slice(0,4)===year).sort(),days=new Map();
  keys.forEach((k,i)=>{const c=PC.get(k),un=s=>s.replace(/^past ?/,''),full={...c,past:false,flags:un(c.flags),flagsG:un(c.flagsG),note:c.note?'•':''};
    days.set(k,{c,full,empty:{...full,g:null,note:'',bars:null},at:FILL0+FILL*i/(keys.length-1),rich:!!(c.g||c.note||c.bars)});});
  const fitTo=(x,y,w,h,ax,ay,aw,ah)=>{const s=Math.min(aw/w,ah/h);return {s,x:ax+(aw-w*s)/2-x*s,y:ay+(ah-h*s)/2-y*s};};
  const o=blockOrigin(yr-S.cfg.start),camY=fitTo(o.x+MX,o.y+70,3*CW+2*G,TOP-70+4*CH+3*G,20,50,350,462),camM=fitTo(M.x,M.y,CW,CH,14,116,362,376);
  const z=2.2,px=camM.x+(cell.x+CELL/2)*camM.s,py=camM.y+(cell.y+CELL/2)*camM.s,camD={s:camM.s*z,x:px-(px-camM.x)*z,y:py-(py-camM.y)*z};
  const cam={x:0,y:0,s:1},prog=(t,a,d)=>clamp((t-a)/d,0,1);
  // the opened day
  const list=dayBlocks(key).slice().sort((a,b)=>a.start-b.start),pos=layoutCols(list),d=parseKey(key),isT=key===tk,nowAt=nowMin();
  let h0=0,h1=24;if(opens){h0=Math.floor(Math.min(...list.map(b=>b.start))/60);h1=Math.ceil(Math.max(...list.map(b=>b.start+b.dur))/60);while(h1-h0<6){if(h0>0)h0--;if(h1-h0<6&&h1<24)h1++;}}
  const Y0=150,Y1=500,per=(Y1-Y0)/((h1-h0)*60),X0=60,XW=VID_W-X0-16,step=per*60<15?3:per*60<22?2:1,gap=Math.min(.26,1.5/Math.max(list.length,1));
  let bg=null,bgK=0;
  function ground2(k){ // the board's background with its soft chalk smudges, prepared once per size
    if(bg&&bgK===k)return;bg=document.createElement('canvas');bgK=k;const w=bg.width=Math.round(VID_W*k),h=bg.height=Math.round(VID_H*k),g=bg.getContext('2d');g.fillStyle=ground;g.fillRect(0,0,w,h);
    if(chalk)for(const [x,y,rx,ry,a] of [[.18,.28,.6,.45,.04],[.82,.72,.5,.4,.03]]){g.save();g.translate(x*w,y*h);g.scale(rx*w,ry*h);const r=g.createRadialGradient(0,0,0,0,0,.7);r.addColorStop(0,`rgba(233,231,222,${a})`);r.addColorStop(1,'rgba(233,231,222,0)');g.fillStyle=r;g.fillRect(-1,-1,2,2);g.restore();}
  }
  // same light as #todayGlow in CSS, made of flat rings around the cell
  function halo(x,y,w,r,b,a){const n=16,at=i=>a*.5*(1-i/n)*(1-i/n);
    for(let i=1;i<=n;i++){const e=b*i/n;ctx.fillStyle=`rgba(${glowC},${(at(i-1)-at(i)).toFixed(4)})`;ctx.beginPath();if(ctx.roundRect){ctx.roundRect(x-e,y-e,w+e*2,w+e*2,r+e);ctx.roundRect(x,y,w,w,r);}else{ctx.rect(x-e,y-e,w+e*2,w+e*2);ctx.rect(x,y,w,w);}ctx.fill('evenodd');}}
  function drawGlow(t){
    const c=days.get(tk);if(!c||t<c.at)return;const s=cam.s,x=cam.x+c.c.x*s,y=cam.y+c.c.y*s,w=CELL*s,r=TH.cellR*s,b=8+20*Math.min(s,1.2),br=(.08+.92*(.5+.5*Math.cos((t-NEAR)*Math.PI/1.6)))*prog(t,c.at,.5);
    halo(x,y,w,r,b,.38);halo(x,y,w,r,b*.7,.45*br);halo(x,y,w,r,b*2.2,.42*br);if(glowIn){ctx.fillStyle=`rgba(${glowC},${glowIn*br})`;rr(x,y,w,w,r);}
    fillNow='';
  }
  function drawDay(t,k){
    const p=EASE_OUT(prog(t,OPEN,.55)),q=1-p,x=px-CELL*camM.s/2,y=py-CELL*camM.s/2,w=CELL*camM.s,bx=x*q,by=y*q,bw=w*q+VID_W*p,bh=w*q+VID_H*p;
    ctx.save();ctx.beginPath();if(ctx.roundRect)ctx.roundRect(bx,by,bw,bh,TH.cellR*camM.s*q);else ctx.rect(bx,by,bw,bh);ctx.clip();
    fillNow=fontNow='';fill(ground);ctx.fillRect(0,0,VID_W,VID_H);fill(col.paper);ctx.fillRect(0,Y0-14,VID_W,VID_H);
    const title=fDMY(d);let f=F(dispW,chalk?36:24,disp);const tw=textW(f,title);if(tw>350)f=F(dispW,f.size*350/tw,disp);
    type(f);fill(col.ink);ctx.fillText(title,(VID_W-textW(f,title))/2,90);
    const sf=F(500,15,ui),a=isT?tr('сегодня'):'',b=(isT?' · ':'')+wdName(d,isT),sx=(VID_W-textW(sf,a)-textW(sf,b))/2;type(sf);if(a){fill(col.accent);ctx.fillText(a,sx,116);}fill(col.muted);ctx.fillText(b,sx+textW(sf,a),116);
    const lf=F(400,chalk?13:11,chalk?disp:ui);
    for(let h=h0;h<=h1;h+=step){const yy=Y0+(h-h0)*60*per;fill(col.line);ctx.fillRect(X0-4,yy-.5,VID_W,1);if(h<24){type(lf);fill(col.muted);ctx.fillText(fmtLab(h*60,true),14,yy+4);}}
    list.forEach((b,i)=>{
      const g=EASE_OUT(prog(t,GROW+i*gap,.45));if(!g)return;const c=pos[b.id]||{col:0,total:1},cw=XW/c.total,bx=X0+c.col*cw+(c.col?2:0),bw=cw-(c.total>1?3:0),by=Y0+(b.start-h0*60)*per+1,full=Math.max(b.dur*per-2,3),bh=full*g,ink2=ink(b.color);
      fill(b.color);rr(bx,by,bw,bh,Math.min(chalk?5:9,bh/2));
      const time=fmtRange(b.start,b.start+b.dur),name=(b.done?'✓ ':'')+(b.title||tr('Без названия')),size=full>=17?13:full>=11?9.5:0;if(!size)return;
      ctx.save();ctx.globalAlpha=prog(g,.6,.4);const tf=F(600,size,ui),base=full>=34?by+18:by+full/2+size*.36;type(tf);fill(ink2);ctx.fillText(cut(tf,hide?time:name,bw-16),bx+8,base);
      if(!hide&&full>=36){const rf=F(500,11,ui);ctx.globalAlpha*=.72;type(rf);ctx.fillText(cut(rf,time,bw-16),bx+8,base+15);}
      ctx.restore();fillNow=fontNow='';});
    const na=prog(t,GROW+list.length*gap+.2,.5);
    if(isT&&na&&nowAt>=h0*60&&nowAt<=h1*60){const yy=Y0+(nowAt-h0*60)*per;ctx.save();ctx.globalAlpha=na;fill(col.now);ctx.fillRect(X0-5,yy-1,VID_W,2);ctx.beginPath();ctx.arc(X0-1,yy,4,0,6.2832);ctx.fill();
      const g=ctx.createLinearGradient(0,yy-18,0,yy+18);g.addColorStop(0,rgba(col.now,0));g.addColorStop(.5,rgba(col.now,.28));g.addColorStop(1,rgba(col.now,0));ctx.fillStyle=g;ctx.fillRect(X0-5,yy-18,VID_W,36);ctx.restore();fillNow='';}
    ctx.restore();fillNow=fontNow='';
  }
  function drawSign(t){
    const g=ctx.createLinearGradient(0,498,0,540);g.addColorStop(0,rgba(ground,0));g.addColorStop(1,rgba(ground,1));ctx.fillStyle=g;ctx.fillRect(0,498,VID_W,VID_H-498);
    const p=EASE_FLY(prog(t,SIGN,.7));if(p){ctx.fillStyle=rgba(ground,p);ctx.fillRect(0,0,VID_W,VID_H);}
    fillNow=fontNow='';const size=(chalk?34:26)*(1+.9*p),f=F(dispW,1,disp),y=562-206*p;f.font=`${dispW} ${size.toFixed(2)}px ${disp}`;
    ctx.font=f.font;fill(col.accent);ctx.textAlign='center';ctx.fillText(APP,VID_W/2,y);
    if(p>.4){ctx.globalAlpha=(p-.4)/.6;ctx.font=`${chalk?400:500} 24px ${disp}`;fill(col.ink);ctx.fillText(year,VID_W/2,y+40);ctx.globalAlpha=1;}
    ctx.textAlign='left';fillNow=fontNow='';
  }
  return {len,year,
    fonts(){ // waits for every font of the clip, but not forever, and measures the board again if one came late
      if(!TH)readTheme();const own=[`${dispW} 30px ${disp}`,`500 24px ${disp}`,`400 13px ${ui}`,`500 13px ${ui}`,`600 13px ${ui}`];
      return Promise.race([loadFonts([...themeFonts(),...own]),new Promise(r=>setTimeout(r,6000,-1))]).then(late=>{if(late)fontsChanged();});
    },
    draw(c2d,k,t){
      if(!TH)readTheme();const keep=ctx;ctx=c2d;ctx.save();
      try{
        ground2(k);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(bg,0,0);
        camMix(cam,camY,camM,EASE_FLY(prog(t,FLY,NEAR-FLY)));if(opens&&t>OPEN)camMix(cam,camM,camD,EASE_OUT(prog(t,OPEN,.55)));
        if(!opens||t<OPEN+.6){
          paintBoard({...cam,w:VID_W,h:VID_H,k,dpr:VID_OUT,lite:false,sel:false,year,noText:true,day:c=>{const q=days.get(c.k);return t>=q.at?q.full:q.empty;},chip:c=>{const q=!hide&&days.get(c.k);return q?prog(t,q.at,.35):0;}});
          // a wave of light runs through the year and switches the days on
          if(t<FILL0+FILL+.6){fill(col.accent);const r=TH.cellR;for(const q of days.values()){const a=(t-q.at)/.5;if(a>=0&&a<1){ctx.globalAlpha=(q.rich?.8:.3)*(1-a)*(1-a);rr(q.c.x,q.c.y,CELL,CELL,r);}}ctx.globalAlpha=1;}
          ctx.setTransform(k,0,0,k,0,0);drawGlow(t);
        }
        ctx.setTransform(k,0,0,k,0,0);if(opens&&t>OPEN)drawDay(t,k);drawSign(t);
      }finally{ctx.restore();ctx=keep;fillNow=fontNow='';}
    }};
}

/* ----- the sheet ----- */
let VID=null; // {hide, run, story, url, file}; run changes to stop whatever is going on
function openVideo(){
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Видео')}</div><div class="sh-title">${tr('Мой год')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div id="vidStage"></div>
  <div class="sec" id="vidOpt"><label class="toggle" for="vidHide"><span>${tr('Скрыть названия блоков и групп')}</span><input type="checkbox" id="vidHide"${lsGet(VID_KEY)==='1'?' checked':''}></label></div>
  <div class="sec row" id="vidAct"></div>
  <p class="sec-note">${tr('Видео создаётся на устройстве и никуда не отправляется. Текст заметок в него не попадает никогда.')}</p>`;
  openSheet('video',null,html);VID={hide:lsGet(VID_KEY)==='1',run:0};videoPreview();
}
function videoClosed(){const v=VID;VID=null;if(v){v.run++;if(v.url)URL.revokeObjectURL(v.url);}}
function videoCanvas(){const k=Math.min(devicePixelRatio||1,2)*210/VID_W,c=document.createElement('canvas');c.width=Math.round(VID_W*k);c.height=Math.round(VID_H*k);c.setAttribute('role','img');c.setAttribute('aria-label',tr('Предпросмотр видео'));$('vidStage').replaceChildren(c);return c;}
function videoButtons(html){$('vidAct').innerHTML=html;}
function videoPreview(){
  const v=VID,run=++v.run;if(v.url){URL.revokeObjectURL(v.url);v.url='';}v.file=null;v.story=videoStory(v.hide);$('vidOpt').hidden=false;
  const c=videoCanvas(),g=c.getContext('2d',{alpha:false}),k=c.width/VID_W,st=v.story;let t0=0;
  videoButtons(`<button class="btn pri wide" data-a="vidMake">${tr('Создать видео')}</button>`);
  const f=t=>{if(VID!==v||v.run!==run)return;t0=t0||t;st.draw(g,k,((t-t0)/1000)%(st.len+.4));requestAnimationFrame(f);};
  st.fonts().then(()=>requestAnimationFrame(f));
}
async function videoMake(){
  const v=VID,run=++v.run,stop=()=>VID!==v||v.run!==run,st=v.story,small=$('vidStage').firstChild,sg=small.getContext('2d'),count=Math.round(st.len*VID_FPS);
  $('vidOpt').hidden=true;videoButtons(`<div class="vidbar"><i id="vidBar"></i><span id="vidPct" role="status">${tr('Создаю видео…')}</span></div><button class="btn" data-a="vidStop">${tr('Отмена')}</button>`);
  const fresh=read=>{const c=document.createElement('canvas');c.width=1080;c.height=1920;const g=c.getContext('2d',{alpha:false,willReadFrequently:read});
    return {canvas:c,fps:VID_FPS,count,stop,draw:i=>{st.draw(g,c.width/VID_W,i/VID_FPS);if(i%5===0&&!stop())sg.drawImage(c,0,0,small.width,small.height);},
      progress:p=>{if(!stop()){$('vidBar').style.width=(p*100).toFixed(1)+'%';$('vidPct').textContent=tr('Создаю видео… {0}%',Math.round(p*100));}}};};
  let blob=null,lock=null;
  try{lock=await navigator.wakeLock.request('screen');}catch{} // the screen must not go dark meanwhile
  try{
    await st.fonts();const config=await h264Config(1080,1920,VID_FPS);
    if(config&&!stop())try{blob=await encodeMp4({...fresh(true),config,tv:true});}catch(e){console.warn('video:',e);}
    if(!blob&&!stop())blob=await recordCanvas(fresh(false));
  }catch(e){console.warn('video:',e);}
  try{lock&&await lock.release();}catch{}
  if(stop())return;
  if(!blob){toast(tr('Не получилось создать видео. Не сворачивай приложение и попробуй ещё раз'));videoPreview();return;}
  const ext=/webm/.test(blob.type)?'webm':'mp4';v.file=new File([blob],`${LANG==='en'?'my-year':'moy-god'}-${st.year}.${ext}`,{type:blob.type.split(';')[0]});v.url=URL.createObjectURL(blob);
  const e=document.createElement('video');Object.assign(e,{src:v.url,controls:true,loop:true,muted:true,playsInline:true,autoplay:true});e.setAttribute('playsinline','');$('vidStage').replaceChildren(e);e.play().catch(()=>{});
  const can=(()=>{try{return navigator.canShare&&navigator.canShare({files:[v.file]});}catch{return false;}})();
  videoButtons(`${can?`<button class="btn pri" data-a="vidShare">${tr('Поделиться')}</button>`:''}<button class="btn${can?'':' pri'}" data-a="vidSave">${tr('Сохранить')}</button><button class="btn" data-a="vidAgain">${tr('Заново')}</button>`);
}
function handleVideoAction(act){
  if(!VID)return false;
  if(act==='vidMake'){videoMake();return true;}
  if(act==='vidStop'||act==='vidAgain'){videoPreview();return true;}
  if(act==='vidSave'){downloadBlob(VID.file.name,VID.file);toast(tr('Файл сохранён в «Загрузки».'));return true;}
  if(act==='vidShare'){navigator.share({files:[VID.file]}).catch(e=>{if(e.name!=='AbortError')toast(tr('Не получилось поделиться. Сохрани файл и отправь его сам'));});return true;}
  return false;
}
