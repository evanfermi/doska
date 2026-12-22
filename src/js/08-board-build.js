/* ================= board build ================= */
function el(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
const yearsOn=()=>Array.from({length:S.cfg.count},(_,i)=>S.cfg.start+i);
const onBoard=y=>y>=S.cfg.start&&y<S.cfg.start+S.cfg.count;
const cfgSig=()=>`${S.cfg.start}-${S.cfg.count}-${S.cfg.layout}`;
function blockOrigin(i){return S.cfg.layout==='row'?{x:ADD+i*YW,y:0}:{x:0,y:ADD+i*YH};}
let builtToday='';
function buildBoard(){
  board.innerHTML='';cells.clear();PC.clear();MODEL.years.length=MODEL.months.length=MODEL.bars.length=0;for(const k in chipLayers)delete chipLayers[k];
  const n=S.cfg.count,row=S.cfg.layout==='row';
  board.style.width=(row?ADD*2+n*YW:YW)+'px';board.style.height=(row?YH:ADD*2+n*YH)+'px';
  builtToday=todayKey();
  yearsOn().forEach((y,i)=>buildYear(y,blockOrigin(i)));
  if(n<MAX_YEARS){addBar('before',S.cfg.start-1);addBar('after',S.cfg.start+n);}
  $('yearLabel').textContent=n===1?String(S.cfg.start):`${S.cfg.start}–${S.cfg.start+n-1}`;
  $('fitBtn').textContent=n===1?tr('Год'):tr('Все годы');
  $('prevYear').setAttribute('aria-label',n===1?tr('Предыдущий год'):tr('Сдвинуть на год назад'));
  $('nextYear').setAttribute('aria-label',n===1?tr('Следующий год'):tr('Сдвинуть на год вперёд'));
  applyPast();decorate();
}
function addBar(dir,y){
  const row=S.cfg.layout==='row',n=S.cfg.count;
  const b=el('button','addyear'+(row?' v':''),`<span class="plus">+</span><span>${y}</span>`);
  b.type='button';b.tabIndex=-1;b.dataset.add=dir;b.setAttribute('aria-label',tr('Добавить {0} год',y));
  if(row)b.style.cssText=`left:${dir==='before'?40:ADD+n*YW}px;top:${TOP}px;width:160px;height:${YH-TOP-MX}px`;
  else b.style.cssText=`left:${MX}px;top:${dir==='before'?40:ADD+n*YH}px;width:${YW-2*MX}px;height:160px`;
  board.appendChild(b);
  const p=v=>parseFloat(b.style[v]);MODEL.bars.push({x:p('left'),y:p('top'),w:p('width'),h:p('height'),v:row,t:String(y)});
}
function buildYear(y,o){
  const nDays=((new Date(y,11,31)-new Date(y,0,1))/864e5|0)+1;
  const nWeeks=isoWeek(new Date(y,11,28));
  const head=el('div','yhead',`<div class="ynum">${y}</div><div class="ymeta">${tr('{0} дней',nDays)} · ${nWeeks} ${plural(nWeeks,'неделя','недели','недель')}</div>`);
  head.dataset.y=y;head.style.left=(o.x+MX)+'px';head.style.top=(o.y+70)+'px';
  board.appendChild(head);
  MODEL.years.push({x:o.x+MX,y:o.y+70,t:String(y),meta:head.lastChild.textContent});
  const now=new Date(),tk=builtToday;
  for(let m=0;m<12;m++){
    const col=m%3,row=Math.floor(m/3);
    const card=el('div','month');card.dataset.m=m;card.dataset.y=y;
    if(y===now.getFullYear()&&m===now.getMonth())card.classList.add('cur');
    card.style.cssText=`left:${o.x+MX+col*(CW+G)}px;top:${o.y+TOP+row*(CH+G)}px;width:${CW}px;height:${CH}px`;
    const dim=new Date(y,m+1,0).getDate();
    const title=el('div','mtitle',`<span class="mn">${MONTHS[m]}</span><span class="mc">${dim} ${plural(dim,'день','дня','дней')}</span>`);
    title.dataset.m=m;title.dataset.y=y;card.appendChild(title);
    card.appendChild(el('div','wdrow','<span>'+tr('№')+'</span>'+wdOrder().map(i=>`<span${i===6?' class="sun"':''}>${WD[i]}</span>`).join('')));
    const M={yr:String(y),x:o.x+MX+col*(CW+G),y:o.y+TOP+row*(CH+G),t:MONTHS[m],mc:title.lastChild.textContent,cur:card.classList.contains('cur'),wd:[{t:tr('№')},...wdOrder().map(i=>({t:WD[i],sun:i===6}))],wk:[],days:[]};MODEL.months.push(M);
    const grid=el('div','mgrid');
    const off=colOf(new Date(y,m,1));
    const rowsSeen=new Set();
    for(let d=1;d<=dim;d++){
      const idx=off+d-1,r=Math.floor(idx/7),c=idx%7;
      const k=keyOf(y,m,d);
      if(!rowsSeen.has(r)){rowsSeen.add(r);
        const dt=new Date(y,m,d);const mon=new Date(y,m,d-c);
        const wk=el('button','wk',String(weekNo(dt)));wk.type='button';wk.tabIndex=-1;wk.dataset.week=keyOfDate(mon);
        wk.style.gridArea=`${r+1} / 1`;wk.setAttribute('aria-label',tr('Неделя {0}',weekNo(dt)));grid.appendChild(wk);
        M.wk.push({y:M.y+GRID_Y+r*(CELL+GAP),t:wk.textContent});
      }
      const cell=el('button','day');cell.type='button';cell.tabIndex=-1;cell.dataset.k=k;
      cell.style.gridArea=`${r+1} / ${c+2}`;
      {const w=dow(new Date(y,m,d));if(w>=5)cell.classList.add('we');if(w===6)cell.classList.add('sun');}
      if(k<tk)cell.classList.add('past');if(k===tk)cell.classList.add('today');
      cell.innerHTML=`<span class="dn">${d}</span>`;
      grid.appendChild(cell);cells.set(k,cell);
      const cl=cell.classList,fl=[cl.contains('past')?'past':'',cl.contains('sun')?'sun':''].filter(Boolean),pc={k,t:String(d),x:M.x+CARD_PAD+WKW+GAP+c*(CELL+GAP),y:M.y+GRID_Y+r*(CELL+GAP),
        we:cl.contains('we'),past:k<tk,today:k===tk,flags:fl.join(' '),flagsG:[k<tk?'past':'','grp',cl.contains('sun')?'sun':''].filter(Boolean).join(' '),g:null,note:'',bars:null};
      M.days.push(pc);PC.set(k,pc);
    }
    card.appendChild(grid);board.appendChild(card);chipLayers[y+'-'+m]={grid,off,M};
  }
}

