/* ================= debug overlay ================= */
// For testing on real phones: open the site once with ?debug and a small label shows
// zoom (%), frames per second and the graphics mode; ?debug=0 hides it again.
// fps only means something while the board is moving (at rest it shows the screen's refresh rate).
(()=>{const q=new URLSearchParams(location.search);if(q.has('debug'))lsSet('doska-debug',q.get('debug')==='0'?'':'1');})();
if(lsGet('doska-debug')){
  const d=el('div','dbg');document.body.appendChild(d);
  let n=0,t0=performance.now(),worst=0,prev=0;
  const f=t=>{n++;if(prev)worst=Math.max(worst,t-prev);prev=t;
    if(t-t0>=500){d.textContent=`${Math.round(V.s*100)}% · ${Math.round(n*1000/(t-t0))} fps · worst ${Math.round(worst)} ms · ${GFX_LITE?'lite':'full'}`;n=0;t0=t;worst=0;}
    requestAnimationFrame(f);};
  requestAnimationFrame(f);
}
