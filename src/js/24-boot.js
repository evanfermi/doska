/* ================= boot ================= */
(async()=>{
i18nStatic();
applyGfx();
await loadState();
let restored=false;
try{const v=JSON.parse(lsGet('yearboard-view')||'null');if(v&&v.sig===cfgSig()&&isFinite(v.s)&&v.s>=MIN_S&&v.s<=MAX_S){V.x=v.x;V.y=v.y;V.s=v.s;restored=true;}}catch{}
buildBoard();
if(restored)apply();else fitAll(false);
viewReady=true;
renderBar();
initStorage();
maybeBoardTour();
setTimeout(maybeInstallCard,1400);
})();
