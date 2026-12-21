/* ================= settings ================= */
function sanitizeCfg(c){const o={};if(!c||typeof c!=='object')return o;
  if(typeof c.pastOn==='boolean')o.pastOn=c.pastOn;
  if(c.pastStyle==='fill'||c.pastStyle==='cross')o.pastStyle=c.pastStyle;
  if(Number.isInteger(c.start)&&c.start>1900&&c.start<2200)o.start=c.start;
  if(Number.isInteger(c.count))o.count=clamp(c.count,1,MAX_YEARS);
  if(c.layout==='col'||c.layout==='row')o.layout=c.layout;
  if(typeof c.autoStripe==='boolean')o.autoStripe=c.autoStripe;return o;}
function loadCfg(){try{Object.assign(S.cfg,sanitizeCfg(JSON.parse(lsGet('yearboard-cfg')||'null')));}catch{}}
function saveCfg(){lsSet('yearboard-cfg',JSON.stringify(S.cfg));persist('settings','main',{...S.cfg});}
function applyPast(){board.classList.toggle('past-fill',S.cfg.pastOn&&S.cfg.pastStyle==='fill');board.classList.toggle('past-cross',S.cfg.pastOn&&S.cfg.pastStyle==='cross');
  if(S.cfg.pastOn&&S.cfg.pastStyle==='cross'){pastPW=pastStripeW();board.style.setProperty('--pw',pastPW+'px');}}
function setRange(start,count,focus){
  S.cfg.start=start;S.cfg.count=clamp(count,1,MAX_YEARS);saveCfg();buildBoard();
  if(focus!=null&&onBoard(focus))fitYearBlock(focus,true);else fitAll(true);
  if(sheetKind==='settings')openSettings();
}
function ensureYear(y){if(onBoard(y))return;S.cfg.start=y<S.cfg.start?y:y-S.cfg.count+1;saveCfg();buildBoard();fitAll(false);}
function shiftRange(d){S.cfg.start+=d;saveCfg();buildBoard();fitAll(true);}

