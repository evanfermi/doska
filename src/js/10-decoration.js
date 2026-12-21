/* ================= decoration ================= */
function dayGroupsMap(){
  const map={};
  const gs=Object.entries(S.groups).sort((a,b)=>a[1].createdAt-b[1].createdAt);
  for(const [id,g] of gs) for(const k of g.days)(map[k]||(map[k]=[])).push(id);
  return map;
}
let DG={};
const MIXOK=(()=>{try{return CSS.supports('color','color-mix(in srgb, red 50%, blue)');}catch{return false;}})();
if(!MIXOK)document.documentElement.classList.add('nomix');
const gcol=f=>MIXOK?`color-mix(in srgb, ${f} var(--gmix,100%), var(--ground))`:f;
function bgFor(ids){
  if(!ids||!ids.length) return '';
  if(ids.length===1) return gcol(colorOf(S.groups[ids[0]].color).f);
  const n=ids.length;
  return 'linear-gradient(90deg,'+ids.map((id,i)=>`${gcol(colorOf(S.groups[id].color).f)} ${(i/n*100).toFixed(2)}% ${((i+1)/n*100).toFixed(2)}%`).join(',')+')';
}
function decorateCell(k){
  const cell=cells.get(k);if(!cell)return;
  cell.style.background=bgFor(DG[k]);cell.classList.toggle('grp',!!(DG[k]&&DG[k].length));
  const t=S.notes[k]||'';
  cell.classList.toggle('has-note',!!t);
  const np=cell.children[1];const p=t.slice(0,160);if(np.textContent!==p)np.textContent=p;
  cell.classList.toggle('sel',S.sel.has(k));
  const bl=S.days[k],has=!!(bl&&bl.length);
  cell.classList.toggle('has-blocks',has);
  const st=cell.children[3];
  const sig=has?bl.map(b=>b.start+'-'+b.dur+b.color+(b.done?1:0)).join('|'):'';
  if(st._sig!==sig){st._sig=sig;
    st.innerHTML=has?bl.slice().sort((a,b)=>a.start-b.start).map(b=>`<b style="top:${(b.start/14.4).toFixed(2)}%;height:${Math.max(b.dur/14.4,2).toFixed(2)}%;background:${b.color}"${b.done?' class="ok"':''}></b>`).join(''):'';}
}
function decorateSel(){for(const [k,c] of cells)c.classList.toggle('sel',S.sel.has(k));}
function decorate(){
  DG=dayGroupsMap();
  for(const k of cells.keys())decorateCell(k);
  // labels: one per group per month, at the group's first day in that month
  board.querySelectorAll('.chipbox').forEach(a=>a.remove());CHIPS.length=0;for(const k in TITLE_W)delete TITLE_W[k];
  const firsts={}; // key -> [ids]
  const gs=Object.entries(S.groups).sort((a,b)=>a[1].createdAt-b[1].createdAt);
  for(const [id,g] of gs){
    const seen=new Set();
    for(const k of [...g.days].sort()){
      if(!onBoard(+k.slice(0,4)))continue;const mm=k.slice(0,7);
      if(seen.has(mm))continue;seen.add(mm);(firsts[k]||(firsts[k]=[])).push(id);
    }
  }
  for(const k in firsts){
    const d=parseKey(k),m=d.getMonth(),L=chipLayers[d.getFullYear()+'-'+m];if(!L)continue;
    const idx=L.off+d.getDate()-1,r=Math.floor(idx/7),c=idx%7;
    for(const id of firsts[k]){const g=S.groups[id],col=colorOf(g.color);
      const box=el('div','chipbox');box.style.top=(r*(CELL+GAP))+'px';
      const ch=el('button','chip');ch.type='button';ch.tabIndex=-1;ch.dataset.g=id;ch.textContent=g.name||tr('Группа');
      ch.style.setProperty('--gf',col.f);ch.style.setProperty('--gi',col.i);box.appendChild(ch);L.grid.appendChild(box);
      CHIPS.push({box,ch,key:d.getFullYear()+'-'+m,r,x:WKW+GAP+c*(CELL+GAP),order:g.createdAt||0,w:0,h:0});}
  }
  refreshChips();
  updateHint();
  if(typeof DV!=='undefined'&&DV.open)renderDayHeader();
}

/* group labels: placed left to right, shifted or shortened so they never overlap, hidden when there is no room */
const GRID_W=WKW+GAP+7*CELL+6*GAP;
const chipScale=()=>clamp(0.75/V.s,1,3.6);
const TITLE_W={};  // month key -> width of the month name + day count (labels keep clear of it)
function refreshChips(){
  for(const k in TITLE_W)delete TITLE_W[k];
  for(const c of CHIPS){c.box.hidden=false;c.ch.style.maxWidth='none';}
  for(const c of CHIPS){c.w=c.ch.offsetWidth;c.h=c.ch.offsetHeight;
    if(!(c.key in TITLE_W)){const t=chipLayers[c.key]&&chipLayers[c.key].grid.parentNode.querySelector('.mtitle');
      TITLE_W[c.key]=t?[...t.children].reduce((a,e)=>a+e.offsetWidth,0)+24:0;}}
  layoutChips(true);
}
function layoutChips(force){
  const ls=chipScale();if(!force&&Math.abs(ls-chipLs)<0.02)return;chipLs=ls;
  const byM={};for(const c of CHIPS)(byM[c.key]||(byM[c.key]=[])).push(c);
  const pad=4*ls,minW=34*ls;
  for(const key in byM){
    const placed=[{x0:-8,x1:TITLE_W[key]||0,y0:-102,y1:-38}];
    for(const c of byM[key].sort((a,b)=>a.r-b.r||a.x-b.x||a.order-b.order)){
      if(!c.w){c.box.hidden=true;continue;}
      const y1=c.r*(CELL+GAP)-3,y0=y1-c.h*ls;let x=c.x,w=0;
      for(let guard=0;guard<30;guard++){
        w=Math.min(c.w*ls,GRID_W-x);if(w<Math.min(minW,c.w*ls)){w=0;break;}
        const hits=placed.filter(p=>y0<p.y1&&y1>p.y0&&x<p.x1+pad&&x+w>p.x0-pad);
        if(!hits.length)break;
        const left=hits.find(p=>p.x0<=x+pad);
        if(left){x=left.x1+pad;continue;}
        const room=Math.min(...hits.map(p=>p.x0))-pad-x;
        if(room>=Math.min(minW,c.w*ls)){w=room;break;}
        x=Math.max(...hits.map(p=>p.x1))+pad;
      }
      if(!w){c.box.hidden=true;continue;}
      c.box.hidden=false;c.box.style.left=x+'px';c.ch.style.maxWidth=(w/ls).toFixed(1)+'px';c.ch.style.transform='scale('+ls.toFixed(3)+')';
      placed.push({x0:x,x1:x+w,y0,y1});
    }
  }
}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(CHIPS.length)refreshChips();});
// fonts.ready can resolve before the label font starts loading: re-measure labels whenever a font finishes loading
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',()=>{if(CHIPS.length)refreshChips();});
function updateHint(){}

