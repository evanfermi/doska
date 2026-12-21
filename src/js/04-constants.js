/* ================= constants ================= */
const MONTHS=LANG==='en'?['January','February','March','April','May','June','July','August','September','October','November','December']:['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MGEN=LANG==='en'?MONTHS:['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MSHORT=LANG==='en'?['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']:['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
const WD=LANG==='en'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const WDFULL=LANG==='en'?['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']:['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const COLORS={
  yellow:{f:'#FFF0A0',i:'#6E5B00'}, orange:{f:'#FFD7AE',i:'#7A3E00'}, pink:{f:'#FFC9DD',i:'#8A1F4D'},
  violet:{f:'#DDD0FF',i:'#4B2A9A'}, blue:{f:'#C9DFFF',i:'#1D4C96'}, teal:{f:'#BFEDE2',i:'#0F5E4E'},
  green:{f:'#D3F0B8',i:'#2F6410'}, red:{f:'#FFC0BA',i:'#8E2219'}
};
const COLOR_IDS=Object.keys(COLORS);
const CELL=64,GAP=4,WKW=28,CARD_PAD=20,CW=CARD_PAD*2+WKW+GAP+7*CELL+6*GAP; // 544
const CH=CARD_PAD*2+64+8+24+6+6*CELL+5*GAP; // 546
const GRID_Y=CARD_PAD+64+8+24+6; // top of the day grid inside a month card
const MX=96,TOP=300,G=56;
const BW=MX*2+3*CW+2*G, BH=TOP+4*CH+3*G+MX;
const MIN_S=0.03,MAX_S=3;
const YW=BW,YH=BH,ADD=240,MAX_YEARS=6;
const DAY=1440,MINDUR=5,HOUR_MIN=38,HOUR_MAX=420,GUT=58;
const THEME0=document.documentElement.dataset.theme==='classic'?'classic':'chalk';
const PALETTES=[
  {name:tr('Мел'),colors:['#F2D266','#EFA6B4','#F5B98A','#A8DCC0','#A7CCEB','#C9B8EE','#E6E3D8']},
  {name:tr('Графит'),colors:['#F2F3F5','#CFD2D6','#9CA1A8','#6B7079','#464B53','#25282E']},
  {name:tr('Песок'),colors:['#F6E8D3','#EBD4AC','#DBB77F','#C39355','#9C7340','#6B4E2C']},
  {name:tr('Спектр'),colors:['#FF5C5C','#FF9E3D','#FFD23F','#4FD06B','#3DA5F5','#6C63FF','#C46BFF']}
];
const DEF_COLOR=THEME0==='chalk'?'#A7CCEB':'#3DA5F5';

