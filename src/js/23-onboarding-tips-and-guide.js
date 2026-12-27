/* ================= onboarding tips + guide ================= */
const OB_ART=(()=>{
  const F=(cls,x,y)=>`<circle class="ff ${cls}" cx="${x}" cy="${y}" r="8"/>`;
  const R=(cls,x,y)=>`<circle class="rp ${cls}" cx="${x}" cy="${y}" r="10"/>`;
  const row=(cls)=>Array.from({length:7},(_,i)=>`<rect class="cl ${cls?cls(i):''}" x="${22+i*23}" y="39" width="18" height="18" rx="4"/>`).join('');
  const lines=`${[16,40,64,88].map(y=>`<rect class="lb" x="12" y="${y-2}" width="16" height="4" rx="2"/><line class="ln" x1="38" y1="${y}" x2="192" y2="${y}"/>`).join('')}`;
  let grid='';for(let r=0;r<4;r++)for(let c=0;c<7;c++)grid+=`<rect class="cl" x="${66+c*10}" y="${30+r*10}" width="8" height="8" rx="2"/>`;
  const card=(x,blocks)=>`<rect class="cd" x="${x}" y="12" width="80" height="72" rx="10"/><rect class="lb" x="${x+10}" y="22" width="28" height="5" rx="2"/>`+blocks.map(([y,h,c])=>`<rect x="${x+10}" y="${y}" width="60" height="${h}" rx="4" fill="${c}"/>`).join('');
  const svg=s=>`<svg class="ob" viewBox="0 0 200 96" aria-hidden="true">${s}</svg>`;
  return {
    zoom:svg(`<g class="zg"><rect class="cd" x="60" y="18" width="80" height="58" rx="8"/><rect class="lb" x="66" y="22" width="24" height="4" rx="2"/>${grid}</g>${F('zf1',90,58)}${F('zf2',112,38)}`),
    tap:svg(`${row(i=>i===3?'tc':'')}<g class="to"><rect class="cd" x="10" y="8" width="180" height="80" rx="10" stroke="#E3E3DC"/><rect class="lb" x="22" y="18" width="40" height="5" rx="2"/><rect x="60" y="32" width="110" height="16" rx="4" fill="#3DA5F5"/><rect x="60" y="54" width="110" height="24" rx="4" fill="#CFD2D6"/></g>${R('trp',100,48)}${F('tf',100,48)}`),
    select:svg(`${row(i=>i>=1&&i<=4?'s'+i:'')}${R('srp',54,48)}${F('sf',54,48)}`),
    safe:svg(`<rect class="cd" x="56" y="10" width="44" height="76" rx="9" stroke="#E3E3DC"/><rect class="lb" x="71" y="15" width="14" height="3" rx="1.5"/>${Array.from({length:20},(_,i)=>`<rect class="cl" x="${63+(i%4)*8}" y="${24+Math.floor(i/4)*8}" width="6" height="6" rx="1.5"/>`).join('')}<g class="bd"><path class="cd" d="M118 30h18l8 8v26a3 3 0 0 1-3 3h-23a3 3 0 0 1-3-3V33a3 3 0 0 1 3-3z" stroke="#C9CAD1"/><path d="M136 30v8h8" fill="none" stroke="#C9CAD1"/><rect class="lb" x="121" y="44" width="16" height="3" rx="1.5"/><rect class="lb" x="121" y="50" width="12" height="3" rx="1.5"/><path class="bk" d="M123 58l4 4 8-9" fill="none" stroke="#2F9E44" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></g>`),
    block:svg(`${lines}<g class="nb"><rect class="ac" x="52" y="40" width="120" height="24" rx="5"/><rect x="59" y="46" width="44" height="4" rx="2" fill="#fff" opacity=".85"/></g>${R('nrp',112,52)}${F('nf',112,52)}`),
    move:svg(`<g class="mfade">${lines}<g class="mg"><rect class="ac mb" x="52" y="14" width="110" height="22" rx="5"/><rect x="59" y="20" width="40" height="4" rx="2" fill="#fff" opacity=".85"/><g class="mgr"><rect x="146" y="29" width="9" height="1.6" rx=".8" fill="#fff"/><rect x="146" y="32.4" width="9" height="1.6" rx=".8" fill="#fff"/></g></g>${F('mf',107,25)}</g>`),
    swipe:svg(`<g class="wfade"><g class="wt">${card(-30,[[34,14,'#CFD2D6'],[54,20,'#FFD23F']])}${card(60,[[34,20,'#3DA5F5'],[60,14,'#CFD2D6']])}${card(150,[[34,12,'#4FD06B'],[52,24,'#6C63FF']])}</g>${F('wf',150,60)}</g>`),
    copy:svg(`<rect class="cd" x="18" y="12" width="74" height="72" rx="10"/><rect class="cd" x="108" y="12" width="74" height="72" rx="10" stroke="#C9CAD1" stroke-dasharray="4 3"/><rect class="lb" x="26" y="20" width="26" height="4" rx="2"/><rect class="lb" x="116" y="20" width="26" height="4" rx="2"/><rect x="26" y="30" width="58" height="16" rx="4" fill="#3DA5F5"/><rect x="26" y="52" width="58" height="24" rx="4" fill="#4FD06B"/><g class="cp"><rect x="26" y="30" width="58" height="16" rx="4" fill="#3DA5F5"/><rect x="26" y="52" width="58" height="24" rx="4" fill="#4FD06B"/></g>`)
  };
})();
const firstVisibleBlock=()=>{const t=tl.getBoundingClientRect();return [...tlc.querySelectorAll('.blk')].find(b=>{const r=b.getBoundingClientRect();return r.bottom>t.top+30&&r.top<t.bottom-30;})||null;};
const TOURS={
  board:{
    ru:[
      {art:'zoom',t:'Весь год на одной доске',p:'Двигай доску одним пальцем, приближай и отдаляй двумя. Кнопки внизу делают то же самое: «−», «+», «Год» и «Сегодня».',el:()=>$('zoomIn').parentElement},
      {art:'tap',t:'Нажми на день',p:'Или приблизь его до упора. Внутри дня — блоки времени и заметка. Сегодняшний день выделен.',el:()=>cells.get(todayKey()),go:()=>$('todayBtn').onclick()},
      {art:'select',t:'Собирай дни в группы',p:'Зажми день и проведи пальцем — выделятся несколько дней. Или нажми «Выделить». Из выделения получится группа с цветом и комментариями: сессия, каникулы, проект.',el:()=>$('selectBtn')},
      {art:'safe',t:'Данные только у тебя',p:'Всё хранится на этом устройстве, без аккаунта. Раз в неделю сохраняй резервную копию в настройках. Там же есть «Как пользоваться», если что-то забудешь.',el:()=>$('settingsBtn')}
    ],
    en:[
      {art:'zoom',t:'The whole year on one board',p:'Drag the board with one finger, zoom in and out with two. The buttons at the bottom do the same: “−”, “+”, “Year” and “Today”.',el:()=>$('zoomIn').parentElement},
      {art:'tap',t:'Tap a day',p:'Or zoom all the way into it. Inside a day are time blocks and a note. Today is highlighted.',el:()=>cells.get(todayKey()),go:()=>$('todayBtn').onclick()},
      {art:'select',t:'Gather days into groups',p:'Press and hold a day, then drag to select several days. Or tap “Select”. A selection becomes a group with a color and comments: exams, holidays, a project.',el:()=>$('selectBtn')},
      {art:'safe',t:'Your data stays with you',p:'Everything is stored on this device, no account needed. Save a backup in Settings once a week. That’s also where “How to use” lives if you forget something.',el:()=>$('settingsBtn')}
    ]
  },
  day:{
    ru:[
      {art:'block',t:'Блоки времени',p:'Нажми на свободное место — появится блок на час. Нажми на блок, чтобы поменять название, время и цвет.',el:null},
      {art:'move',t:'Перенеси и растяни',p:'Зажми блок и веди, чтобы перенести. Тяни за полоски в правом нижнем углу, чтобы поменять длину. Двумя пальцами меняется масштаб часов.',el:firstVisibleBlock},
      {art:'swipe',t:'Соседние дни',p:'Свайп влево или вправо — следующий или предыдущий день. К доске вернёт кнопка «Доска» или щипок двумя пальцами. Жёлтая полоса сверху — заметка дня.',el:()=>[document.querySelector('.dv-top'),$('dnote')]},
      {art:'copy',t:'Шаблоны и копирование',p:'Удачный день можно сохранить шаблоном и вставлять в другие дни. Копировать блоки — через «⋯» или карточку блока.',el:()=>$('dvMore')}
    ],
    en:[
      {art:'block',t:'Time blocks',p:'Tap an empty spot to add a one-hour block. Tap a block to change its name, time and color.',el:null},
      {art:'move',t:'Move and stretch',p:'Press and hold a block, then drag to move it. Pull the lines in its bottom-right corner to change its length. Pinch with two fingers to change the hour scale.',el:firstVisibleBlock},
      {art:'swipe',t:'Neighboring days',p:'Swipe left or right for the next or previous day. Tap “Board” or pinch in to go back to the board. The yellow strip at the top is the day’s note.',el:()=>[document.querySelector('.dv-top'),$('dnote')]},
      {art:'copy',t:'Templates and copying',p:'Save a good day as a template and apply it to other days. Copy blocks through “⋯” or a block’s card.',el:()=>$('dvMore')}
    ]
  }
};
const TOUR_KEY={board:'doska-tour-board',day:'doska-tour-day'};
let TOUR=null;
function tourRect(el){
  if(!el)return null;
  const rs=(Array.isArray(el)?el:[el]).filter(Boolean).map(e=>e.getBoundingClientRect()).filter(q=>q.width>1&&q.height>1);if(!rs.length)return null;
  const r={left:Math.min(...rs.map(q=>q.left)),top:Math.min(...rs.map(q=>q.top)),right:Math.max(...rs.map(q=>q.right)),bottom:Math.max(...rs.map(q=>q.bottom))};r.width=r.right-r.left;r.height=r.bottom-r.top;
  if(r.width<2||r.height<2||r.bottom<4||r.top>innerHeight-4||r.right<4||r.left>innerWidth-4)return null;
  const p=6,x=Math.max(4,r.left-p),y=Math.max(4,r.top-p);
  return {x,y,w:Math.min(innerWidth-4,r.right+p)-x,h:Math.min(innerHeight-4,r.bottom+p)-y};
}
function startTour(name){
  if(TOUR)return;
  const steps=TOURS[name][LANG]||TOURS[name].ru;
  TOUR={name,i:0,steps};$('tour').hidden=false;showStep();
}
function showStep(){
  const s=TOUR.steps[TOUR.i];
  if(!s.go){renderTour();return;}
  try{s.go();}catch{}
  const box=$('tour');box.classList.remove('ringed','top');box.innerHTML='<div class="tscrim"></div>';
  setTimeout(()=>{if(TOUR&&TOUR.steps[TOUR.i]===s)renderTour();},reduceMotion?60:520);
}
function renderTour(){
  if(!TOUR)return;
  const {i,steps}=TOUR,s=steps[i],last=i===steps.length-1,box=$('tour');
  const r=tourRect(s.el&&s.el());
  box.classList.toggle('ringed',!!r);box.classList.toggle('top',!!r&&r.y+r.h/2>innerHeight*0.5);
  box.innerHTML=`<div class="tscrim"></div>${r?`<div class="tring" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`:''}
  <div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tTitle">
    <div class="tart">${OB_ART[s.art]||''}</div>
    <div class="tstep">${i+1} / ${steps.length}</div>
    <div class="ttitle" id="tTitle">${esc(s.t)}</div>
    <p class="ttext">${esc(s.p)}</p>
    <div class="tfoot"><div class="tdots">${steps.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div>${last?'':`<button type="button" class="skip" data-t="skip">${tr('Пропустить')}</button>`}<button type="button" class="pri" data-t="next">${last?tr('Понятно'):tr('Дальше')}</button></div>
  </div>`;
}
function endTour(){if(!TOUR)return;const nm=TOUR.name;lsSet(TOUR_KEY[nm],'1');TOUR=null;const b=$('tour');b.hidden=true;b.innerHTML='';if(nm==='board')setTimeout(maybeInstallCard,600);}
function tourNext(){if(!TOUR)return;if(TOUR.i>=TOUR.steps.length-1){endTour();return;}TOUR.i++;showStep();}
$('tour').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;if(b.dataset.t==='skip')endTour();else tourNext();});
document.addEventListener('keydown',e=>{if(!TOUR)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();endTour();}else if(e.key==='ArrowRight'||(e.key==='Enter'&&!e.target.closest('[data-t="skip"]'))){e.preventDefault();e.stopImmediatePropagation();tourNext();}},true);
addEventListener('resize',()=>{if(TOUR)renderTour();});
function maybeBoardTour(){
  if(hasData()){if(!lsGet(TOUR_KEY.board))lsSet(TOUR_KEY.board,'1');if(!lsGet(TOUR_KEY.day))lsSet(TOUR_KEY.day,'1');return;}
  if(!lsGet(TOUR_KEY.board))setTimeout(()=>{if(!DV.open&&!sheetKind)startTour('board');},500);
}
function maybeDayTour(){if(!lsGet(TOUR_KEY.day)&&!TOUR)setTimeout(()=>{if(DV.open&&!sheetKind&&!TOUR)startTour('day');},reduceMotion?60:460);}
function replayTips(){closeSheet();if(DV.open){startTour('day');return;}lsSet(TOUR_KEY.day,'');startTour('board');}
const GI={
  board:'<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 4v5M16 4v5"/>',
  day:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h5"/>',
  block:'<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="10" height="6" rx="2"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  many:'<rect x="4" y="3" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="7" rx="2"/><path d="M9 6.6l1.8 1.6L15 5M9 17.6l1.8 1.6L15 16"/>',
  gear:'<circle cx="12" cy="12" r="2.6"/><path d="M5 5v14M19 5v14M5 12h4.4M14.6 12H19"/>',
  rem:BELL,
  group:'<path d="M4 7h16M4 12h10M4 17h7"/><circle cx="18" cy="16" r="3"/>',
  data:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  phone:'<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  set:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
};
const GUIDE={
  ru:{intro:'Коротко о том, как всё устроено. Нажми на раздел, чтобы раскрыть его.',secs:[
    ['board','Доска года',['<b>Двигай</b> доску одним пальцем, <b>приближай и отдаляй</b> двумя. На компьютере: колёсико мыши, тачпад или Ctrl + колёсико.','«<b>Год</b>» показывает год целиком, «<b>Сегодня</b>» возвращает к текущему дню. Стрелки сверху листают годы.','Нажми на <b>название месяца</b>, чтобы приблизить его, на <b>номер года</b> — чтобы увидеть весь год.','Точка на дне — у него есть заметка, полоска — есть блоки.']],
    ['day','День',['<b>Нажми на день</b> или приблизь его до упора: откроются блоки времени и заметка.','<b>Свайп</b> влево или вправо — соседние дни. Стрелки сверху делают то же самое.','<b>Заметка</b> — жёлтая полоса сверху. Нажми на неё, чтобы написать.','Вернуться к доске: «<b>Доска</b>» слева вверху или щипок двумя пальцами на шкале.','<b>Не отпуская пальцев:</b> сведи их, сдвинь доску, чтобы рамка встала на другой день, и снова разведи — откроется он.']],
    ['block','Блоки времени',['<b>Нажми на свободное место</b> — появится блок на час.','<b>Нажми на блок</b>, чтобы поменять название, начало и конец, цвет или отметить «Выполнено».','<b>Зажми блок и веди</b>, чтобы перенести. <b>Тяни за полоски</b> в правом нижнем углу, чтобы поменять длину.','<b>Двумя пальцами</b> на шкале меняется масштаб часов. Линия поперёк шкалы — текущее время, прошедшее заштриховывается.','Удалил случайно? Несколько секунд внизу видна кнопка «<b>Отменить</b>».']],
    ['many','Несколько блоков сразу',['<b>Зажми блок и отпусти</b>, не двигая: на нём появится галочка. Потом нажимай на другие блоки или на «<b>Все</b>».','<b>Сдвинуть по времени:</b> зажми любой выбранный блок и веди, остальные поедут вместе с ним.','<b>В другой день:</b> «Перенести» → открой нужный день → «<b>Перенести сюда</b>». До этого блоки остаются на месте. Для одного блока: карточка блока → «В другой день».','<b>Скопировать</b> или <b>удалить</b> выбранные можно кнопками внизу.']],
    ['gear','Управление жестами (эксперимент)',['<b>Включается</b> в настройках → «Эксперименты». Пока выключено, всё работает как обычно.','<b>Новый блок:</b> зажми свободное место и, не отрывая палец, веди. Влево-вверх — <b>название</b> из тех, что пишешь чаще всего, вправо-вверх — <b>длина</b>, влево-вниз — <b>сохранить</b>, вправо-вниз — <b>убрать</b>.','Выбрал название или длину — верни палец к середине и веди дальше. Отпустил без названия — откроется карточка, чтобы его написать.','<b>Готовый блок:</b> зажми и веди вправо, чтобы скопировать, влево — удалить. Вверх и вниз он, как и раньше, переносится по времени.','В карточке блока нет кнопки «Сохранить»: закрой её или <b>потяни вниз</b>, и всё сохранится.']],
    ['copy','Копирование и шаблоны',['<b>Один блок:</b> карточка блока → «Копировать». <b>Несколько:</b> «Выбрать несколько». <b>Весь день:</b> «⋯» → «Копировать все блоки дня».','Потом открой другой день и нажми «<b>Вставить</b>» внизу. Или выдели дни на доске и нажми «Вставить блоки» — сразу во все.','<b>Шаблон</b> — сохранённый день: «⋯» → «Сохранить день как шаблон». Вставить его можно кнопкой «Шаблоны» внизу дня или в выделенные дни на доске.','Если в дне уже есть блоки, приложение спросит: добавить к ним, пропустить или заменить.']],
    ['rem','Напоминания',['<b>Выключены</b>, пока не включишь сам: карточка блока → «Напомнить». Напоминает <b>календарь телефона</b>, даже когда приложение закрыто.','Сохрани блок и нажми внизу «<b>Добавить в календарь</b>». Можно отметить несколько блоков в разные дни и отправить все сразу. В календарь уходят только их названия и время.','<b>Колокольчик</b> на блоке: закрашенный — отправлено, пустой — ещё нет или блок изменился. Отправишь ещё раз, и событие сдвинется.','За сколько минут напомнить, выбирается <b>в настройках календаря</b>. Удалять события тоже нужно там.','Весь список: «⋯» → «Напоминания».']],
    ['group','Группы дней',['<b>Зажми день и проведи</b> по доске — выделятся несколько дней. Или нажми «<b>Выделить</b>» и отмечай дни, номера недель и названия месяцев.','«<b>Новая группа</b>» — дай название и цвет: сессия, каникулы, проект. На доске группа видна цветной полосой.','В группе можно писать <b>комментарии</b>, менять её дни, вставлять в них шаблон или блоки.','Все группы открываются кнопкой «<b>Группы</b>» сверху.']],
    ['data','Данные и резервная копия',['Всё хранится <b>только на этом устройстве</b>: без аккаунта, работает без интернета.','Раз в неделю сохраняй <b>резервную копию</b>: Настройки → «Сохранить резервную копию». Файл появится в «Загрузках».','<b>На другое устройство:</b> перешли себе файл копии и на новом устройстве нажми «Восстановить из копии».','Если удалить приложение или очистить данные браузера, без копии всё пропадёт.','<b>Экспорт в Obsidian</b> — в настройках: заметки, расписание и группы в Markdown.']],
    ['phone','Установка на телефон',['<b>Android (Chrome):</b> меню ⋮ → «Установить приложение» или «Добавить на главный экран».','<b>iPhone (Safari):</b> кнопка «Поделиться» → «На экран „Домой“».','После установки доска открывается как приложение и работает <b>без интернета</b>.','<b>Обновления</b> приходят сами: полностью закрой приложение и открой снова, иногда дважды.']],
    ['set','Настройки',['<b>Язык</b>, начало недели (понедельник или воскресенье) и формат времени.','<b>Прошедшие дни:</b> затемнить или зачеркнуть. Сколько лет на доске и как их расположить.','Здесь же резервная копия, экспорт и эта инструкция.']]
  ]},
  en:{intro:'A quick look at how everything works. Tap a section to open it.',secs:[
    ['board','The year board',['<b>Drag</b> the board with one finger, <b>zoom in and out</b> with two. On a computer: mouse wheel, trackpad or Ctrl + wheel.','“<b>Year</b>” shows the whole year, “<b>Today</b>” brings you back to the current day. The arrows at the top switch years.','Tap a <b>month name</b> to zoom into it, or the <b>year number</b> to see the whole year.','A dot on a day means it has a note, a bar means it has blocks.']],
    ['day','A day',['<b>Tap a day</b> or zoom all the way into it to open its time blocks and note.','<b>Swipe</b> left or right for neighboring days. The arrows at the top do the same.','The <b>note</b> is the yellow strip at the top. Tap it to write.','Back to the board: “<b>Board</b>” in the top left, or pinch in on the timeline.','<b>Without lifting your fingers:</b> pinch in, drag the board until the frame is on another day and spread them again to open it.']],
    ['block','Time blocks',['<b>Tap an empty spot</b> to add a one-hour block.','<b>Tap a block</b> to change its name, start and end, color, or mark it “Completed”.','<b>Press and hold a block, then drag</b> to move it. <b>Pull the lines</b> in its bottom-right corner to change its length.','<b>Pinch with two fingers</b> on the timeline to change the hour scale. The line across the timeline is the current time; elapsed time gets striped.','Deleted something by mistake? “<b>Undo</b>” stays at the bottom for a few seconds.']],
    ['many','Several blocks at once',['<b>Press and hold a block, then let go</b> without moving it: it gets a tick. Then tap other blocks or “<b>All</b>”.','<b>To shift them in time:</b> hold any selected block and drag, the others go with it.','<b>To another day:</b> “Move” → open that day → “<b>Move … here</b>”. Until then the blocks stay where they are. For one block: its card → “To another day”.','<b>Copy</b> or <b>delete</b> the selected blocks with the buttons at the bottom.']],
    ['gear','Gesture controls (experiment)',['<b>Switched on</b> in Settings → “Experiments”. While it’s off, everything works as usual.','<b>A new block:</b> hold an empty spot and lead your finger without lifting it. Up and left: a <b>name</b> from the ones you use most; up and right: its <b>length</b>; down and left: <b>save</b>; down and right: <b>discard</b>.','Once you’ve chosen a name or a length, lead back to the middle and go on. Lift without a name and the card opens so you can type it.','<b>A block that’s already there:</b> hold it and lead right to copy, left to delete. Up and down still move it in time.','A block’s card has no “Save”: close it or <b>pull it down</b>, and everything is saved.']],
    ['copy','Copying and templates',['<b>One block:</b> its card → “Copy”. <b>Several:</b> “Select several”. <b>The whole day:</b> “⋯” → “Copy all blocks of the day”.','Then open another day and tap “<b>Paste</b>” at the bottom. Or select days on the board and tap “Paste blocks” to fill them all at once.','A <b>template</b> is a saved day: “⋯” → “Save day as a template”. Apply it with “Templates” at the bottom of a day, or to selected days on the board.','If a day already has blocks, the app asks whether to add to them, skip it or replace them.']],
    ['rem','Reminders',['<b>Off</b> until you turn them on: a block’s card → “Remind me”. <b>Your phone’s calendar</b> reminds you, even when the app is closed.','Save the block and tap “<b>Add to calendar</b>” below. You can mark blocks on different days and send them all at once. Only their names and times go to the calendar.','The <b>bell</b> on a block: filled means sent, empty means not sent yet or changed since. Send it again and the event moves too.','How early you’re reminded is set <b>in the calendar’s settings</b>. Events are deleted there as well.','The whole list: “⋯” → “Reminders”.']],
    ['group','Groups of days',['<b>Press and hold a day, then drag</b> across the board to select several days. Or tap “<b>Select</b>” and mark days, week numbers and month names.','“<b>New group</b>” — give it a name and a color: exams, holidays, a project. The group shows up on the board as a colored bar.','A group can hold <b>comments</b>; you can change its days and apply a template or blocks to them.','All groups open with the “<b>Groups</b>” button at the top.']],
    ['data','Data and backups',['Everything is stored <b>only on this device</b>: no account, works offline.','Save a <b>backup</b> once a week: Settings → “Save a backup”. The file goes to Downloads.','<b>To another device:</b> send yourself the backup file and tap “Restore from backup” on the new device.','If you delete the app or clear the browser data, everything is gone unless you have a backup.','<b>Export to Obsidian</b> is in Settings: notes, schedules and groups as Markdown.']],
    ['phone','Install on your phone',['<b>Android (Chrome):</b> menu ⋮ → “Install app” or “Add to Home screen”.','<b>iPhone (Safari):</b> the Share button → “Add to Home Screen”.','Once installed, the board opens like an app and works <b>offline</b>.','<b>Updates</b> arrive on their own: fully close the app and open it again, sometimes twice.']],
    ['set','Settings',['<b>Language</b>, the first day of the week (Monday or Sunday) and the time format.','<b>Past days:</b> dim or cross out. How many years are on the board and how they’re laid out.','Backups, export and this guide are here too.']]
  ]}
};
const ICON_CHEV='<svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
function openGuide(from){
  const g=GUIDE[LANG]||GUIDE.ru;
  const html=`
  <div class="sh-head"><div class="t"><div class="eyebrow">${APP}</div><div class="sh-title">${tr('Как пользоваться')}</div></div>
    ${from==='settings'?`<button class="sq" data-a="openSettings" aria-label="${tr('Назад')}">${ICON_L}</button>`:''}
    <button class="sq" data-a="close" aria-label="${tr('Закрыть')}">${ICON_X}</button></div>
  <p class="gintro">${g.intro}</p>
  <div class="sec">${g.secs.map(([ic,t,items])=>`<details class="gd"><summary><span class="gi"><svg viewBox="0 0 24 24">${GI[ic]}</svg></span>${t}${ICON_CHEV}</summary><ul>${items.map(li=>`<li>${li}</li>`).join('')}</ul></details>`).join('')}</div>
  <div class="sec"><button class="btn" data-a="replayTips" style="width:100%">${tr('Показать подсказки снова')}</button></div>`;
  openSheet('guide',from||null,html);
}

