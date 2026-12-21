/* ================= graphics quality ================= */
// Setting: 'auto' (default) | 'full' | 'lite'. The head script sets html[data-gfx] before the first paint.
// Lite: no shadows, no chalk smudges or dot grid, fewer details when the whole board is far away.
// Auto: lite on low-memory phones, or once the first board gestures show slow frames (< ~22 fps).
const GFX_KEY='doska-gfx',GFX_AUTO_KEY='doska-gfx-auto';
let GFX_PREF=(()=>{const v=lsGet(GFX_KEY);return v==='full'||v==='lite'?v:'auto';})();
let GFX_LITE=false;
function gfxAutoLite(){if(lsGet(GFX_AUTO_KEY)==='lite')return true;try{return !!(navigator.deviceMemory&&navigator.deviceMemory<=2);}catch{return false;}}
function gfxMode(){return GFX_PREF==='auto'?(gfxAutoLite()?'lite':'full'):GFX_PREF;}
function applyGfx(){const m=gfxMode();GFX_LITE=m==='lite';document.documentElement.dataset.gfx=m;
  if(GFX_LITE){vp.style.backgroundSize='';vp.style.backgroundPosition='';}}
function setGfx(v){
  GFX_PREF=v==='full'||v==='lite'?v:'auto';lsSet(GFX_KEY,GFX_PREF);
  if(GFX_PREF==='auto'){lsSet(GFX_AUTO_KEY,'');gfxProbe.s.length=0;gfxProbe.done=false;}
  applyGfx();apply();openSettings();
  requestAnimationFrame(()=>{if(CHIPS.length)refreshChips();});
}
// Frame-time probe during board gestures (auto mode only). apply() marks a frame as "moved";
// the time between moved frames is how long the phone needs to draw one step of panning/zooming.
const gfxProbe={s:[],done:false,on:false,dirty:false,last:0,slow:false};
function gfxMark(){gfxProbe.dirty=true;}
window.__gfxProbe=gfxProbe; // read by dev/test/gfx_check.py
function gfxWatch(active){
  if(gfxProbe.on||gfxProbe.done||GFX_PREF!=='auto'||GFX_LITE)return;
  gfxProbe.on=true;gfxProbe.last=0;gfxProbe.dirty=false;
  const f=t=>{
    if(!active()){gfxProbe.on=false;if(gfxProbe.slow)gfxGoLite();return;}
    if(gfxProbe.dirty&&gfxProbe.last){const d=t-gfxProbe.last;if(d<500)gfxProbe.s.push(d);}
    gfxProbe.dirty=false;gfxProbe.last=t;
    if(gfxProbe.s.length>=60&&!gfxProbe.done){gfxProbe.done=true;const a=[...gfxProbe.s].sort((x,y)=>x-y);gfxProbe.slow=a[a.length>>1]>45;}
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
function gfxGoLite(){
  gfxProbe.slow=false;if(GFX_PREF!=='auto')return;
  lsSet(GFX_AUTO_KEY,'lite');applyGfx();apply();
  toast(tr('Включена лёгкая графика, чтобы доска двигалась плавнее. Изменить можно в настройках'));
}
