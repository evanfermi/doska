/* ================= theme ================= */
let THEME=THEME0;
function setTheme(t){
  THEME=t==='classic'?'classic':'chalk';lsSet('doska-theme',THEME);document.documentElement.dataset.theme=THEME;
  const m=document.querySelector('meta[name="theme-color"]');if(m)m.content=THEME==='chalk'?'#2A3C35':'#F2F2EE';
  dotsG='';themeChanged();apply();openSettings();
  requestAnimationFrame(()=>{refreshChips();(document.fonts&&document.fonts.ready||Promise.resolve()).then(refreshChips);});
}

