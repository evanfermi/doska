/* ================= custom block color ================= */
const RECENT_KEY='doska-recent-colors';
const PRESET_COLORS=new Set(PALETTES.flatMap(p=>p.colors.map(c=>c.toUpperCase())));
function recentColors(){try{const a=JSON.parse(lsGet(RECENT_KEY)||'[]');return Array.isArray(a)?a.filter(c=>/^#[0-9A-F]{6}$/i.test(c)).map(c=>c.toUpperCase()).slice(0,7):[];}catch{return [];}}
function pushRecent(c){c=String(c).toUpperCase();if(PRESET_COLORS.has(c)||!/^#[0-9A-F]{6}$/.test(c))return;lsSet(RECENT_KEY,JSON.stringify([c,...recentColors().filter(x=>x!==c)].slice(0,7)));}
function hsv2hex(h,s,v){const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1));};return '#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase();}
function hex2hsv(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360;}return {h,s:mx?d/mx:0,v:mx};}
function customRowHTML(cur){
  cur=String(cur||'').toUpperCase();const isPreset=PRESET_COLORS.has(cur);let rec=recentColors();
  if(!isPreset&&/^#[0-9A-F]{6}$/.test(cur)&&!rec.includes(cur))rec=[cur,...rec].slice(0,7);
  return `<div class="pal"><p>${tr('Свой цвет')}</p><div class="swatches" id="cpRow"><button class="bsw cpb" type="button" data-cp="1" aria-expanded="false" aria-label="${tr('Выбрать свой цвет')}"></button>${rec.map(c=>`<button class="bsw${!isPreset&&c===cur?' on':''}" type="button" style="background:${c}" data-bc="${c}" aria-label="${c}"></button>`).join('')}</div>
  <div class="cp" id="cp" hidden><div class="cp-sv" id="cpSv"><div class="cp-k" id="cpSvK"></div></div><div class="cp-h" id="cpH"><div class="cp-k" id="cpHK"></div></div>
  <div class="cp-row"><span class="cp-prev" id="cpPrev"></span><input type="text" id="cpHex" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="HEX"></div></div></div>`;
}
let CP=null;
function cpRender(apply){
  if(!CP||!$('cp'))return;const hex=hsv2hex(CP.h,CP.s,CP.v);
  $('cpSv').style.setProperty('--cph',`hsl(${CP.h.toFixed(1)},100%,50%)`);
  const k=$('cpSvK');k.style.left=(CP.s*100)+'%';k.style.top=((1-CP.v)*100)+'%';k.style.background=hex;
  const hk=$('cpHK');hk.style.left=(CP.h/360*100)+'%';hk.style.background=`hsl(${CP.h.toFixed(1)},100%,50%)`;
  $('cpPrev').style.background=hex;if(document.activeElement!==$('cpHex'))$('cpHex').value=hex;
  if(apply)selectCustom(hex);
}
function selectCustom(hex){
  const row=$('cpRow');let sw=row.querySelector('.bsw.live');
  if(!sw){sw=document.createElement('button');sw.type='button';sw.className='bsw live';row.querySelector('.cpb').after(sw);}
  sw.style.background=hex;sw.dataset.bc=hex;sw.setAttribute('aria-label',hex);
  $('sheet').querySelectorAll('.bsw').forEach(x=>x.classList.toggle('on',x===sw));syncMore();
}
function togglePicker(){
  const p=$('cp');if(!p)return;const open=p.hidden;p.hidden=!open;
  $('sheet').querySelector('.cpb').setAttribute('aria-expanded',String(open));
  if(!open)return;
  const on=$('sheet').querySelector('.bsw.on');CP=hex2hsv((on&&on.dataset.bc)||CP_START);cpRender(false);
  requestAnimationFrame(()=>{try{p.scrollIntoView({block:'nearest',behavior:reduceMotion?'auto':'smooth'});}catch{}});
}
let CP_START='#A7CCEB';
function cpDrag(el,fn){
  el.addEventListener('pointerdown',e=>{
    e.preventDefault();try{el.setPointerCapture(e.pointerId);}catch{}
    const mv=ev=>{const r=el.getBoundingClientRect();fn(clamp((ev.clientX-r.left)/r.width,0,1),clamp((ev.clientY-r.top)/r.height,0,1));cpRender(true);};
    const up=()=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);};
    mv(e);el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  });
}
function initPicker(cur){
  CP_START=/^#[0-9a-fA-F]{6}$/.test(cur||'')?cur:'#A7CCEB';CP=null;if(!$('cp'))return;
  cpDrag($('cpSv'),(x,y)=>{CP.s=x;CP.v=1-y;});
  cpDrag($('cpH'),x=>{CP.h=Math.min(359.9,x*360);});
  $('cpHex').addEventListener('input',e=>{let v=e.target.value.trim();if(v&&v[0]!=='#')v='#'+v;if(/^#[0-9a-fA-F]{6}$/.test(v)){CP=hex2hsv(v.toUpperCase());cpRender(true);}});
  $('cpHex').addEventListener('blur',()=>cpRender(false));
}
