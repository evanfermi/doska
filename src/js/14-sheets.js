/* ================= sheets ================= */
let sheetKind=null,sheetArg=null;
let sheetOpenAt=0;
function openSheet(kind,arg,html){
  if(VID)videoClosed();
  if(GEAR&&sheetKind==='block')keepCard(); // another sheet comes over the card
  sheetKind=kind;sheetArg=arg;sheetOpenAt=Date.now();
  $('sheet').innerHTML='<div class="grab"></div>'+html;
  $('scrim').hidden=false;$('sheetWrap').hidden=false;vvFix();
  $('sheet').scrollTop=0;
}
function closeSheet(){
  if(VID)videoClosed();
  pullDrop();sheetKind=null;sheetArg=null;$('scrim').hidden=true;$('sheetWrap').hidden=true;$('sheet').innerHTML='';
  if(freshBlock){const id=freshBlock;freshBlock=null;if(DV.open)renderBlocks(id);} // now it can be seen: draw it
}
$('scrim').onclick=()=>{if(Date.now()-sheetOpenAt<450)return;leaveSheet();};
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(sheetKind)leaveSheet();else if(DV.open&&DV.pick)endPick();else if(DV.open)closeDayView();});
const ICON_X='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_BIN='<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.5h4V7M7 7l.9 12.5h8.2L17 7M10.4 11v5M13.6 11v5"/></svg>';
const ICON_L='<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>';
const ICON_R='<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
function gStyle(id){const c=colorOf(S.groups[id].color);return `--gf:${c.f};--gi:${c.i}`;}

function openGroup(id){
  const g=S.groups[id];if(!g){closeSheet();return;}
  const html=`
  <div class="sh-head">
    <div class="t"><div class="eyebrow">${tr('Группа')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button>
  </div>
  <input type="text" id="gName" class="nameInput" maxlength="60" aria-label="${tr('Название группы')}">
  <div class="sh-meta" style="margin-top:8px">${esc(groupSpan(g.days))}</div>
  <div class="sec"><h3>${tr('Цвет')}</h3><div class="swatches">${COLOR_IDS.map(c=>`<button class="sw${c===g.color?' on':''}" style="--gf:${COLORS[c].f}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div></div>
  <div class="sec row"><button class="btn" data-a="show">${tr('Показать на доске')}</button><button class="btn" data-a="editDays">${tr('Изменить дни')}</button><button class="btn" data-a="grpTpl">${tr('Вставить шаблон')}</button>${CLIP?`<button class="btn" data-a="grpPaste">${tr('Вставить {0}',blocksWord(CLIP.length))}</button>`:''}</div>
  <div class="sec"><h3>${tr('Комментарии')}</h3><div class="comments" id="cList"></div>
    <div style="margin-top:10px"><textarea id="cInput" rows="3" placeholder="${tr('Новый комментарий…')}"></textarea></div>
    <div class="row" style="margin-top:8px;justify-content:flex-end"><button class="btn pri" data-a="addComment" id="cAdd" disabled>${tr('Добавить')}</button></div></div>
  <div class="sec row" style="justify-content:space-between"><button class="btn danger" data-a="delGroup" id="delG">${tr('Удалить группу')}</button></div>`;
  openSheet('group',id,html);
  const n=$('gName');n.value=g.name;
  n.addEventListener('change',()=>{const v=n.value.trim()||tr('Группа');g.name=v;saveGroup(id);decorate();});
  const ci=$('cInput');ci.addEventListener('input',()=>{$('cAdd').disabled=!ci.value.trim();});
  renderComments();
}
function renderComments(){
  const g=S.groups[sheetArg];const L=$('cList');if(!g||!L)return;
  if(!g.comments.length){L.innerHTML='<div class="empty">'+tr('Пока нет комментариев. Напиши, что это за период и что в нём важно.')+'</div>';return;}
  L.innerHTML=[...g.comments].sort((a,b)=>a.at-b.at).map(c=>`<div class="cm"><div class="ct">${esc(c.text)}<div class="cw">${fmtTime(c.at)}</div></div><button class="x" data-del="${esc(c.id)}">${tr('Удалить')}</button></div>`).join('');
}
function openGroups(){
  const gs=Object.entries(S.groups).sort((a,b)=>{const fa=[...a[1].days].sort()[0]||'9',fb=[...b[1].days].sort()[0]||'9';return fa<fb?-1:fa>fb?1:0;});
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${tr('Все группы')}</div><div class="sh-title">${gs.length?`${gs.length} ${plural(gs.length,'группа','группы','групп')}`:tr('Групп пока нет')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec">${gs.length?`<div class="glist">${gs.map(([id,g])=>`<button class="gitem" data-g="${id}"><span class="sw" style="${gStyle(id)}"></span><span class="gt"><div class="gn">${esc(g.name)}</div><div class="gm">${esc(groupSpan(g.days))}${g.comments.length?` · ${g.comments.length} ${plural(g.comments.length,'комментарий','комментария','комментариев')}`:''}</div></span></button>`).join('')}</div>`
    :'<div class="empty">'+tr('Зажми день на доске и проведи пальцем, или нажми «Выделить» и отметь дни, недели или месяцы. Потом нажми «Новая группа».')+'</div>'}</div>`;
  openSheet('groups',null,html);
}
const ICON_PLUS='<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_MINUS='<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>';
async function reloadSafe(){for(const [k,t] of [...noteTimers]){clearTimeout(t);noteTimers.delete(k);}try{await writeNow();}catch{}location.reload();}
function regionChanged(){const v={...V};buildBoard();Object.assign(V,v);if(DV.open)renderDay(false);else apply();openSettings();}
function openSettings(){
  const c=S.cfg,last=c.start+c.count-1,keep=sheetKind==='settings'?$('sheet').scrollTop:0;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${APP}</div><div class="sh-title">${tr('Настройки')}</div></div>
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <div class="sec"><h3>${tr('Помощь')}</h3><div class="olist"><button class="opt" data-a="openGuide"><b>${tr('Как пользоваться')}</b><span>${tr('Коротко о жестах и функциях: доска, день, блоки, группы, резервная копия')}</span></button><button class="opt" data-a="openInstall"><b>${tr('Установить на телефон')}</b><span>${tr('Инструкция для iPhone и Android')}</span></button><button class="opt" data-a="replayTips"><b>${tr('Показать подсказки снова')}</b><span>${tr('Те, что появляются при первом запуске')}</span></button><a class="opt" id="feedback" href="${esc(feedbackHref())}"><b>${tr('Сообщить об ошибке / предложить идею')}</b><span>${tr('Откроется готовое письмо. В нём будут версия, модель телефона и режим графики, а заметки и расписание не добавляются никогда')}</span></a></div>
    <div class="mailrow"><p class="sec-note">${tr('Если почта не открылась:')}<br><b>${FEEDBACK_MAIL}</b></p><button class="btn" data-a="copyMail">${tr('Скопировать')}</button></div></div>
  <div class="sec"><h3>${tr('Поделиться')}</h3><button class="opt" data-a="openVideo"><b>${tr('Видео «Мой год»')}</b><span>${tr('Короткий вертикальный ролик для Instagram и TikTok: твой год, сегодняшний день и его блоки')}</span></button></div>
  <div class="sec"><h3>${LANG==='en'?'Language · Язык':'Язык · Language'}</h3><div class="seg" id="langSeg"><button data-lang="auto" class="${LANGS.includes(LOC.lang)?'':'on'}">${tr('Авто')}</button><button data-lang="ru" class="${LOC.lang==='ru'?'on':''}">Русский</button><button data-lang="en" class="${LOC.lang==='en'?'on':''}">English</button></div></div>
  <div class="sec"><h3>${tr('Оформление')}</h3><div class="seg"><button data-th="chalk" class="${THEME==='chalk'?'on':''}">${tr('Мел')}</button><button data-th="classic" class="${THEME==='classic'?'on':''}">${tr('Классика')}</button></div></div>
  <div class="sec"><h3>${tr('Графика')}</h3><div class="seg"><button data-gq="auto" class="${GFX_PREF==='auto'?'on':''}">${tr('Авто')}</button><button data-gq="full" class="${GFX_PREF==='full'?'on':''}">${tr('Полная')}</button><button data-gq="lite" class="${GFX_PREF==='lite'?'on':''}">${tr('Лёгкая')}</button></div>
    <p class="sec-note">${GFX_PREF==='auto'?tr(GFX_LITE?'Сейчас лёгкая: этот телефон рисует доску медленно':'Сейчас полная. На медленном телефоне включится лёгкая'):tr('Лёгкая убирает тени и фон и упрощает дальний вид доски')}</p></div>
  <div class="sec"><h3>${tr('Неделя начинается с')}</h3><div class="seg"><button data-wk="mon" class="${WEEK_SUN?'':'on'}">${WDFULL[0]}</button><button data-wk="sun" class="${WEEK_SUN?'on':''}">${WDFULL[6]}</button></div></div>
  <div class="sec"><h3>${tr('Формат времени')}</h3><div class="seg"><button data-tf="24" class="${H12?'':'on'}">13:30</button><button data-tf="12" class="${H12?'on':''}">1:30 PM</button></div></div>
  ${LANG==='en'?`<div class="sec"><h3>Date format</h3><div class="seg"><button data-df="md" class="${MD?'on':''}">November 30</button><button data-df="dm" class="${MD?'':'on'}">30 November</button></div></div>`:''}
  <div class="sec"><h3>${tr('Прошедшие дни')}</h3>
    <label class="toggle" for="pastOn"><span>${tr('Закрашивать прошедшие дни')}</span><input type="checkbox" id="pastOn"${c.pastOn?' checked':''}></label>
    <div class="seg" id="pastSeg" style="margin-top:8px"${c.pastOn?'':' hidden'}><button data-ps="fill" class="${c.pastStyle==='fill'?'on':''}">${tr('Затемнить')}</button><button data-ps="cross" class="${c.pastStyle==='cross'?'on':''}">${tr('Зачеркнуть')}</button></div></div>
  <div class="sec"><h3>${tr('Годы на доске')}</h3>
    <div class="stepper"><span>${tr('Первый год')}<span class="sv">${c.start}</span></span><span class="sb"><button class="sq" data-a="startDec" aria-label="${tr('Год раньше')}">${ICON_L}</button><button class="sq" data-a="startInc" aria-label="${tr('Год позже')}">${ICON_R}</button></span></div>
    <div class="stepper" style="margin-top:8px"><span>${tr('Сколько лет')}<span class="sv">${c.count}</span></span><span class="sb"><button class="sq" data-a="cntDec" aria-label="${tr('Убрать последний год')}"${c.count<=1?' disabled':''}>${ICON_MINUS}</button><button class="sq" data-a="cntInc" aria-label="${tr('Добавить год')}"${c.count>=MAX_YEARS?' disabled':''}>${ICON_PLUS}</button></span></div>
    <div class="sh-meta" style="margin-top:8px">${tr('На доске: {0}. Можно до {1} лет. Заметки и группы убранных лет сохраняются.',c.count===1?c.start:`${c.start}–${last}`,MAX_YEARS)}</div></div>
  <div class="sec"><h3>${tr('Как расположить годы')}</h3><div class="seg"><button data-lay="col" class="${c.layout==='col'?'on':''}">${tr('Столбиком')}</button><button data-lay="row" class="${c.layout==='row'?'on':''}">${tr('В ряд')}</button></div></div>
  <div class="sec"><h3>${tr('Блоки')}</h3><label class="toggle" for="autoStripe"><span>${tr('Отмечать прошедшее полосками')}</span><input type="checkbox" id="autoStripe"${c.autoStripe?' checked':''}></label></div>
  <div class="sec"><h3>${tr('Эксперименты')}</h3><label class="toggle" for="gearOn"><span>${tr('Управление жестами')}</span><input type="checkbox" id="gearOn" aria-describedby="gearNote"${GEAR?' checked':''}></label>
    <p class="sec-note" id="gearNote">${tr('В дне зажми свободное место или блок и веди палец к действию, не отрывая его. Кнопки «Сохранить», «Удалить» и «Копировать» в карточке блока исчезнут, их заменят жесты.')}</p></div>
  <div class="sec"><h3>${tr('Данные')}</h3>
    <div class="sh-meta" style="margin-bottom:10px">${tr('Всё хранится только на этом устройстве, в браузере. Сохраняй копию, чтобы не потерять данные и чтобы перенести их на другое устройство.')}</div>
    <div class="olist"><button class="opt" data-a="backupSave"><b>${tr('Сохранить резервную копию')}</b><span>${tr('Последняя копия: {0}',agoText(+lsGet('doska-last-backup')||0))}</span></button>
    <button class="opt" data-a="backupLoad"><b>${tr('Восстановить из копии')}</b><span>${tr('Файл .json, сохранённый раньше. Текущие данные будут заменены.')}</span></button></div></div>
  <div class="sec"><h3>${tr('Экспорт')}</h3><button class="opt" data-a="openExport"><b>${tr('Экспорт заметок')}</b><span>${tr('Для Obsidian: заметки, расписание блоков и группы с комментариями')}</span></button></div>`;
  openSheet('settings',null,html);$('sheet').scrollTop=keep;
}
