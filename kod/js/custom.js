(function(){
'use strict';const P=window.PL,E=P.el,B=P.button;
const pictures='book box chat coins cup drop dumbbell eye heart king medal mic moon news robot rocket star target'.split(' ');
const matches=(c,value)=>value===undefined||(c.vid==='schetchik'?typeof value==='number':c.vid==='tekst'?typeof value==='string':value!==null&&typeof value==='object'&&!Array.isArray(value));
P.custom={
 // Prefix separates numeric labels from legacy indexes and keeps object-member names harmless.
 listValue(c,value){
  if(!matches(c,value)||!value)return {};
  const marks=new Map();for(const [key,done] of Object.entries(value)){const label=/^\d+$/.test(key)?(c.punkty[Number(key)]!==undefined?'item:'+c.punkty[Number(key)]:'legacy:'+key):key;marks.set(label,marks.get(label)===true||done);}
  return Object.fromEntries(marks);
 },
 migrateLists(state,cards){for(const c of cards)if(c.vid==='spisok')for(const day of Object.values(state.days))if(day.custom?.[c.id]&&matches(c,day.custom[c.id]))day.custom[c.id]=P.custom.listValue(c,day.custom[c.id]);},
 write(c,next,date=P.day){
  const old=P.getDay(date).custom?.[c.id];
  if(!matches(c,old)){P.toast('За этот день есть запись другого вида · она сохранена');return false;}
  if(c.vid==='spisok'&&Object.keys(next).length>50){P.toast('В записи уже 50 пунктов · прежние отметки сохранены');return false;}
  P.set(s=>{const day=P.ensureDay(s,date);day.custom||={};day.custom[c.id]=next;},'custom');
  if(c.vid!=='tekst')P.toast('Сохранено',()=>P.set(s=>{const day=P.ensureDay(s,date);if(old===undefined)delete day.custom[c.id];else day.custom[c.id]=old;},'custom'));
  return true;
 },
 hide(id){const cards=P.clone(P.view.customCards());P.view.set(v=>{v.customCards=cards;v.hiddenCustom=[...new Set([...(v.hiddenCustom||[]),id])];});P.toast('Карточка убрана · записи остались',()=>P.custom.bringBack(id));},
 bringBack(id){P.set(s=>{s.profile.view||={};s.profile.view.hiddenCustom=(s.profile.view.hiddenCustom||[]).filter(x=>x!==id);s.profile.cards=[...new Set([...(s.profile.cards||P.view.cards()),id])];},'cards');},
 askDelete(id){
  P.dialog({title:'Удалить с записями',text:'Карточка «'+P.view.cardTitle(id)+'» и её записи за все дни будут удалены. Перед удалением сохраним точку возврата.',accept:'Удалить с записями',onSave:()=>{
   if(!P.restore.make('custom')){P.toast('Не хватает места для точки возврата · ничего не удалено');return false;}
   const cards=P.view.customCards().filter(c=>c.id!==id);
   P.set(s=>{const v=s.profile.view||={};v.customCards=cards;v.hiddenCustom=(v.hiddenCustom||[]).filter(x=>x!==id);if(v.cardOrder)v.cardOrder=v.cardOrder.filter(x=>x!==id);if(v.titles)delete v.titles[id];s.profile.cards=(s.profile.cards||P.view.cards()).filter(x=>x!==id);for(const day of Object.values(s.days))if(day.custom)delete day.custom[id];},'cards');
   P.toast('Карточка и записи удалены',()=>P.safety.undoReplace());
  }});
 },
 score(date){let total=0,done=0;for(const c of P.view.customCards().filter(c=>P.view.cards().includes(c.id))){const value=P.getDay(date).custom?.[c.id];if(c.vid==='schetchik'){total++;done+=Math.min((typeof value==='number'?value:0)/c.norma,1);}if(c.vid==='spisok'&&c.punkty.length){total++;done+=c.punkty.filter(text=>P.custom.listValue(c,value)['item:'+text]===true).length/c.punkty.length;}}return{total,done};},
 render(c){
  const card=P.card(c.id,P.view.cardTitle(c.id),'star');card.classList.add('custom-card','custom-'+c.vid);
  const art=E('span','card-option-art');art.style.backgroundImage=`var(--art-${c.kartinka})`;art.setAttribute('aria-hidden','true');card.querySelector('.badge')?.replaceWith(art);
  const body=E('div','custom-body');card.append(body);
  const value=()=>P.getDay().custom?.[c.id];
  const write=next=>{const saved=P.custom.write(c,next);if(!saved)update();return saved;};
  const number=n=>n.toLocaleString('ru-RU');let update;
  if(c.vid==='schetchik'){
   const amount=E('div','custom-amount'),out=E('strong','big-number'),norm=E('span','mono',`из ${number(c.norma)}${c.edinica?' '+c.edinica:''}`);
   const progress=E('div','progress'),fill=E('div','progress-fill'),controls=E('div','controls');progress.append(fill);
   const count=()=>typeof value()==='number'?value():0;
   const minus=P.iconButton('minus','Уменьшить: '+c.nazvanie,()=>write(Math.max(0,count()-c.shag)));
   const plus=B('+'+number(c.shag),()=>write(Math.min(P.limits.count,count()+c.shag)),'soft glow');
   plus.setAttribute('aria-label','Добавить '+number(c.shag)+': '+c.nazvanie);
   amount.append(out,norm);controls.append(minus,plus);body.append(amount,progress,controls);
   update=()=>{const n=count();out.textContent=number(n);out.classList.toggle('custom-long-number',n>=1000000);fill.style.transform=`scaleX(${P.clamp(n/c.norma,0,1)})`;minus.disabled=n===0;plus.disabled=n>=P.limits.count;};
  }else if(c.vid==='spisok'){
   const list=E('div','custom-list');list.setAttribute('role','group');list.setAttribute('aria-label',c.nazvanie);body.append(list);
   const rows=c.punkty.map((text,i)=>{
    const row=E('div','custom-item'),label=E('span','item-text',text);
    const toggle=()=>{const current=P.custom.listValue(c,value()),key='item:'+text,done=current[key]!==true;if(write({...current,[key]:done})&&done)P.decor?.spark(button);};
    const button=B('',toggle,'check-button','Отметить: '+text);button.append(P.icon('check'));
    row.append(button,label);row.addEventListener('click',e=>{if(!e.target.closest('button'))button.click();});list.append(row);return {row,button};
   });
   // Six complete rows, including wrapped labels. Additional items scroll inside.
   const fit=()=>{if(!list.isConnected)return;const height=rows.slice(0,6).reduce((sum,{row})=>sum+row.getBoundingClientRect().height,0);const value=`${Math.ceil(height)}px`;if(list.style.getPropertyValue('--list-height')!==value)list.style.setProperty('--list-height',value);};
   let fitFrame=0;const observer=new ResizeObserver(()=>{if(!fitFrame)fitFrame=requestAnimationFrame(()=>{fitFrame=0;fit();});});rows.slice(0,6).forEach(({row})=>observer.observe(row));
   card.addEventListener('custom-dispose',()=>{observer.disconnect();cancelAnimationFrame(fitFrame);},{once:true});
   update=()=>{rows.forEach(({row,button},i)=>{const done=P.custom.listValue(c,value())['item:'+c.punkty[i]]===true;button.setAttribute('aria-pressed',String(done));row.classList.toggle('done',done);});requestAnimationFrame(fit);};
  }else{
   const input=E('textarea','win-input'),label=E('label','custom-question',c.vopros||c.nazvanie),previous=E('p','custom-previous muted');
   input.id='answer-'+c.id;label.htmlFor=input.id;input.maxLength=P.limits.text;input.rows=2;input.addEventListener('input',()=>write(input.value));body.append(label,input,previous);
   update=()=>{if(!matches(c,value())||document.activeElement!==input)input.value=typeof value()==='string'?value():'';const date=Object.keys(P.state.days).sort().reverse().find(d=>d<P.day&&typeof P.state.days[d].custom?.[c.id]==='string'&&P.state.days[d].custom[c.id]);previous.textContent=date?`Прошлый ответ · ${date}: ${P.state.days[date].custom[c.id]}`:'Прошлого ответа пока нет';};
  }
  update();return{card,update};
 },
 create(){if(P.view.customCards().length>=8){P.toast('Можно добавить до 8 своих карточек');return;}const body=E('div'),select=E('select');select.setAttribute('aria-label','Вид карточки');[['schetchik','Счётчик · шаги'],['spisok','Список · вода, зарядка'],['tekst','Текст · за что спасибо']].forEach(([v,t])=>{const o=E('option','',t);o.value=v;select.append(o);});const art=E('select');art.setAttribute('aria-label','Предмет');pictures.forEach(p=>{const o=E('option','',['Книга','Коробка','Облако мысли','Монеты','Кубок','Капля','Гантель','Глаз','Сердце','Корона','Медаль','Микрофон','Луна','Газета','Робот','Ракета','Звезда','Мишень'][pictures.indexOf(p)]);o.value=p;art.append(o);});const named=(text,field)=>{const box=E('label','field-label',text);box.append(field);return box;};body.append(named('Что это будет',select),named('Картинка',art));
 P.dialog({title:'Своя карточка',body,fields:[{key:'name',label:'Название',required:true},{key:'norm',label:'Норма счётчика',type:'number',min:1,max:1000000,value:10000},{key:'step',label:'Шаг счётчика',type:'number',min:1,max:1000000,value:1000},{key:'items',label:'Пункты списка через запятую'},{key:'question',label:'Вопрос для текста'}],onSave:v=>{const c={id:'custom-'+P.uid().slice(0,20),vid:select.value,nazvanie:v.name.slice(0,40),kartinka:art.value};if(c.vid==='schetchik')Object.assign(c,{norma:Number(v.norm)||100,shag:Number(v.step)||1,edinica:''});if(c.vid==='spisok')c.punkty=v.items.split(',').map(t=>t.trim().slice(0,200)).filter(Boolean).slice(0,50);if(c.vid==='tekst')c.vopros=v.question.slice(0,200);const cards=P.view.customCards(),order=P.view.order();P.set(s=>{s.profile.view||={};s.profile.view.customCards=[...cards,c];s.profile.cards=[...P.view.cards(),c.id];s.profile.view.cardOrder=[...new Set([...order,c.id])];},'cards');}});
  const fields=document.querySelector('#editor .dialog-form');
  const syncFields=()=>{for(const [key,kind] of [['norm','schetchik'],['step','schetchik'],['items','spisok'],['question','tekst']]){const field=fields.querySelector(`[name="${key}"]`);field.closest('label').hidden=select.value!==kind;field.disabled=select.value!==kind;}};
  select.addEventListener('change',syncFields);syncFields();
 },
 panel(){
  const dialog=document.getElementById('editor'),body=E('div','cards-panel'),header=E('div','cards-panel-head'),list=E('div','cards-panel-list'),foot=E('div','cards-panel-foot');
  header.append(E('h2','','Твои карточки'),P.iconButton('close','Закрыть карточки',()=>dialog.close()));
  body.append(header,list,foot);foot.append(B('+ Своя карточка',()=>{dialog.close();P.custom.create();},'soft'));
  let dragging;
  const all=[...new Set([...P.view.order(),...(P.cardCatalog||[]).map(c=>c[0]),...P.view.customCards().map(c=>c.id)])].filter(id=>P.cardIds.includes(id)||P.view.customCards().some(c=>c.id===id));
  const move=(id,to)=>{
   const order=all.filter(x=>x!==id);order.splice(Math.max(0,to),0,id);const scroll=list.scrollTop;
   P.view.set(v=>v.cardOrder=order);dialog.close();P.custom.panel();
   const next=dialog.querySelector('.cards-panel-list');next.scrollTop=scroll;next.querySelector(`[data-option="${id}"] .card-drag`)?.focus({preventScroll:true});
  };
  all.filter(id=>!P.state.profile.view?.hiddenCustom?.includes(id)).forEach((id)=>{
   const i=all.indexOf(id);
   const custom=P.view.customCards().find(c=>c.id===id),meta=P.cardCatalog?.find(c=>c[0]===id),fixed=['hero','plan'].includes(id),locked=fixed||id==='later'&&!!P.state.later.length;
   const row=E('div','custom-option');row.dataset.option=id;
   const handle=P.iconButton('grip','Перетащить: '+P.view.cardTitle(id),null,'card-drag');handle.draggable=true;
   handle.addEventListener('dragstart',e=>{dragging=id;e.dataTransfer.setData('text/plain',id);});handle.addEventListener('dragend',()=>dragging=null);
   row.addEventListener('dragover',e=>{if(dragging)e.preventDefault();});row.addEventListener('drop',e=>{e.preventDefault();if(all.includes(dragging))move(dragging,i);dragging=null;});
   const art=E('span','card-option-art');art.style.backgroundImage=`var(--art-${custom?.kartinka||meta?.[3]||'star'})`;art.setAttribute('aria-hidden','true');
   const text=E('div','card-option-text'),name=E('strong','',P.view.cardTitle(id));
   text.append(name,E('span','',fixed?'Всегда на месте':locked?'Видна, пока есть отложенное':meta?.[2]||{schetchik:'Счётчик на каждый день',spisok:'Список на каждый день',tekst:custom?.vopros||'Твои мысли за день'}[custom?.vid]));
   const actions=E('div','card-order-actions');
   const rename=P.iconButton('pen','Переименовать: '+P.view.cardTitle(id),()=>{
    if(text.querySelector('input')){text.querySelector('input').focus();return;}
    const input=E('input','card-rename');input.value=P.view.cardTitle(id);input.maxLength=40;input.setAttribute('aria-label','Название карточки');name.replaceWith(input);input.focus();input.select();
    const save=()=>{const title=input.value.trim();if(title)P.view.set(v=>{v.titles||={};v.titles[id]=title;});name.textContent=P.view.cardTitle(id);input.replaceWith(name);};
    input.addEventListener('blur',save,{once:true});input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();input.value=name.textContent;input.blur();}});
   });
   const up=P.iconButton('up','Выше: '+P.view.cardTitle(id),()=>move(id,i-1)),down=P.iconButton('down','Ниже: '+P.view.cardTitle(id),()=>move(id,i+1));up.disabled=i===0;down.disabled=i===all.length-1;
   actions.append(up,down,rename);row.append(handle,art,text,actions);
   if(!fixed){const toggle=B('',()=>{const on=toggle.getAttribute('aria-checked')!=='true';P.set(s=>s.profile.cards=on?[...new Set([...P.view.cards(),id])]:P.view.cards().filter(x=>x!==id),'cards');toggle.setAttribute('aria-checked',String(on));},'switch');toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',P.view.cardTitle(id));toggle.setAttribute('aria-checked',String(P.view.cards().includes(id)||locked));toggle.disabled=locked;toggle.append(E('span'));row.append(toggle);}
   if(custom){const remove=P.iconButton('trash','Убрать: '+P.view.cardTitle(id),()=>{P.custom.hide(id);dialog.close();P.custom.panel();});actions.append(remove);}
   list.append(row);
  });
  const removed=P.view.customCards().filter(c=>P.state.profile.view?.hiddenCustom?.includes(c.id));
  if(removed.length){
   const section=E('section','removed-cards');section.append(E('h3','','Убранные'));
   for(const c of removed){const row=E('div','removed-card'),text=E('div','card-option-text');text.append(E('strong','',P.view.cardTitle(c.id)),E('span','muted','Описание и записи сохранены'));
    const actions=E('div','removed-actions');actions.append(B('Вернуть',()=>{P.custom.bringBack(c.id);dialog.close();P.custom.panel();},'soft'),B('Удалить с записями',()=>{dialog.close();P.custom.askDelete(c.id);},'soft'));row.append(text,actions);section.append(row);
   }list.append(section);
  }
  dialog.classList.add('cards-dialog');dialog.addEventListener('close',()=>{if(!dialog.open)dialog.classList.remove('cards-dialog');},{once:true});
  dialog.replaceChildren(body);body.querySelector('h2').id='dialog-title';dialog.showModal();
 }
};P.cardsPanel=()=>P.custom.panel();
})();
