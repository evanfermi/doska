/* ================= install prompt ================= */
const IS_STANDALONE=(()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}catch{return false;}})();
const OS_GUESS=(()=>{const u=navigator.userAgent||'';if(/iPhone|iPad|iPod/i.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1))return 'ios';if(/Android/i.test(u))return 'android';return null;})();
let INSTALL_EVT=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INSTALL_EVT=e;if(sheetKind==='install')openInstall(sheetArg);});
addEventListener('appinstalled',()=>{lsSet('doska-inst-off','1');$('inst').hidden=true;INSTALL_EVT=null;if(sheetKind==='install')closeSheet();});
const INSTALL={
  ru:{card:'<b>Установи Доску на телефон.</b> С иконки она открывается как приложение и работает без интернета.',later:'Позже',how:'Как установить',
    title:'Установка на телефон',which:'Какой у тебя телефон?',now:'Установить',done:'Уже установил',
    note:'Открывай Доску с иконки, а не из вкладки браузера: так она работает без интернета, и данные хранятся надёжнее.',
    ios:['Открой эту страницу <b>в Safari</b>. Если она открылась внутри Telegram, Instagram или другого приложения, нажми «Открыть в браузере».',
      'Нажми <b>«Поделиться»</b> — квадрат со стрелкой вверх. Он внизу экрана, или нажми «…», если панели не видно.',
      'Пролистай список вниз и выбери <b>«На экран „Домой“»</b>. Если есть переключатель «Открывать как веб-приложение», оставь его включённым.',
      'Нажми <b>«Добавить»</b> — на экране появится иконка Доски.'],
    android:['Открой эту страницу <b>в Chrome</b>. Если она открылась внутри другого приложения, нажми «Открыть в браузере».',
      'Нажми меню <b>⋮</b> в правом верхнем углу.',
      'Выбери <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>.',
      'Подтверди — иконка Доски появится на главном экране.']},
  en:{card:'<b>Install Doska on your phone.</b> From its icon it opens like an app and works offline.',later:'Later',how:'How to install',
    title:'Install on your phone',which:'Which phone do you have?',now:'Install',done:'Already installed',
    note:'Open Doska from its icon, not from a browser tab: that way it works offline and your data is kept more reliably.',
    ios:['Open this page <b>in Safari</b>. If it opened inside Telegram, Instagram or another app, tap “Open in browser”.',
      'Tap <b>Share</b> — the square with an arrow pointing up. It’s at the bottom of the screen, or behind “…” if you don’t see the bar.',
      'Scroll down and choose <b>“Add to Home Screen”</b>. If there’s an “Open as Web App” switch, leave it on.',
      'Tap <b>“Add”</b> — the Doska icon appears on your home screen.'],
    android:['Open this page <b>in Chrome</b>. If it opened inside another app, tap “Open in browser”.',
      'Tap the <b>⋮</b> menu in the top right corner.',
      'Choose <b>“Install app”</b> or <b>“Add to Home screen”</b>.',
      'Confirm — the Doska icon appears on your home screen.']}
};
const IT=()=>INSTALL[LANG]||INSTALL.ru;
function openInstall(os){
  os=os==='android'||os==='ios'?os:(OS_GUESS||'ios');const t=IT();
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${APP}</div><div class="sh-title">${t.title}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><h3>${t.which}</h3><div class="seg"><button data-os="ios" class="${os==='ios'?'on':''}">iPhone</button><button data-os="android" class="${os==='android'?'on':''}">Android</button></div></div>
  ${os==='android'&&INSTALL_EVT?`<div class="sec"><button class="btn pri" data-a="installNow" style="width:100%">${t.now}</button></div>`:''}
  <div class="sec"><ol class="isteps">${t[os].map(x=>`<li>${x}</li>`).join('')}</ol><p class="inote">${t.note}</p></div>
  <div class="sec"><button class="btn" data-a="installDone" style="width:100%">${t.done}</button></div>`;
  const keep=sheetKind==='install';openSheet('install',os,html);if(keep)$('sheet').scrollTop=0;
}
function maybeInstallCard(){
  if(IS_STANDALONE||!OS_GUESS||TOUR||lsGet('doska-inst-off'))return;
  if(Date.now()<(+lsGet('doska-inst-snooze')||0))return;
  const t=IT();$('instText').innerHTML=t.card;$('instLater').textContent=t.later;$('instHow').textContent=t.how;
  $('nag').hidden=true;$('inst').hidden=false;
}
$('instLater').onclick=()=>{lsSet('doska-inst-snooze',String(Date.now()+3*DAYMS));$('inst').hidden=true;};
$('instHow').onclick=()=>{$('inst').hidden=true;openInstall(OS_GUESS);};
