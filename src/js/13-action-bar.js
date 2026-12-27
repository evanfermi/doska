/* ================= action bar ================= */
function renderBar(){
  const bar=$('actionbar');const n=S.sel.size;
  $('selectBtn').classList.toggle('on',S.mode==='select');
  requestDraw();
  if(S.editGroup&&S.groups[S.editGroup]){
    const g=S.groups[S.editGroup];bar.hidden=false;
    bar.innerHTML=`<div class="bar"><div class="msg">${tr('Дни группы «{0}»: <b>{1}</b>',esc(g.name),n)}<br><span style="opacity:.7">${tr('Нажимай на дни, недели, месяцы')}</span></div><button class="bb" data-a="cancelEdit">${tr('Отмена')}</button><button class="bb pri" data-a="saveEdit">${tr('Готово')}</button></div>`;
    return;
  }
  if(n>0){
    bar.hidden=false;const hasG=Object.keys(S.groups).length>0;
    bar.innerHTML=`<div class="bar"><div class="msg">${tr('Выбрано <b>{0}</b>',daysWord(n))}</div><button class="bb" data-a="clear" aria-label="${tr('Снять выделение')}">✕</button><button class="bb" data-a="selTpl">${tr('Шаблон')}</button>${CLIP?'<button class="bb" data-a="selPaste">'+tr('Вставить блоки')+'</button>':''}${hasG?'<button class="bb" data-a="addTo">'+tr('В группу')+'</button>':''}<button class="bb pri" data-a="newGroup">${tr('Новая группа')}</button></div>`;
    return;
  }
  if(S.mode==='select'){
    bar.hidden=false;
    bar.innerHTML=`<div class="bar"><div class="msg">${tr('Нажимай на дни, номера недель или названия месяцев')}</div><button class="bb pri" data-a="exitSelect">${tr('Готово')}</button></div>`;
    return;
  }
  const cut=cutList().length;
  if(cut){
    bar.hidden=false;
    bar.innerHTML=`<div class="bar"><div class="msg">${cutHint(cut)}</div><button class="bb" data-a="cutCancel">${tr('Отмена')}</button></div>`;
    return;
  }
  bar.hidden=true;bar.innerHTML='';
}
$('actionbar').addEventListener('click',e=>{
  const a=e.target.closest('[data-a]');if(!a)return;
  switch(a.dataset.a){
    case 'clear':S.sel.clear();decorateSel();renderBar();break;
    case 'exitSelect':S.mode='normal';S.sel.clear();decorateSel();renderBar();break;
    case 'newGroup':openNewGroup();break;
    case 'addTo':openAddTo();break;
    case 'selTpl':openTplPicker({keys:[...S.sel].sort(),label:tr('в {0}',daysWord(S.sel.size)),fromSel:true});break;
    case 'selPaste':openPaste({keys:[...S.sel].sort(),label:tr('в {0}',daysWord(S.sel.size)),fromSel:true});break;
    case 'cutCancel':endMove();break;
    case 'cancelEdit':S.editGroup=null;S.mode='normal';S.sel.clear();decorateSel();renderBar();break;
    case 'saveEdit':{const id=S.editGroup,g=S.groups[id];if(g){g.days=[...S.sel].sort();saveGroup(id);}
      S.editGroup=null;S.mode='normal';S.sel.clear();decorate();renderBar();toast(tr('Дни группы обновлены'));break;}
  }
});
$('selectBtn').onclick=()=>{
  if(S.editGroup)return;
  if(S.mode==='select'){S.mode='normal';S.sel.clear();decorateSel();}else S.mode='select';
  renderBar();
};

