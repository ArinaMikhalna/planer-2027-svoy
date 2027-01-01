/* Shared event editing. Dates are civil dates, including early-morning events. */
(() => {
  'use strict';
  const P=PL, E=P.el, B=P.button;
  const kinds=()=>P.view?.kinds?.() || {work:'Работа',me:'Для себя',people:'Близкие'};
  function transform(source,day,patch,scope,id) {
    const old=P.clone(source), result=[], shift=patch?.date ? P.daysBetween(day,patch.date) : 0;
    if(!old.repeat) {
      if(!patch)return [];
      return [{...old,...patch,doneDates:old.doneDates.map(d=>d===old.date?patch.date||d:d)}];
    }
    if(scope==='one') {
      old.skipDates=[...new Set([...old.skipDates,day])];
      if(patch) {
        old.doneDates=old.doneDates.filter(d=>d!==day);
        result.push({...P.clone(source),...patch,id,date:patch.date||day,repeat:null,skipDates:[],doneDates:source.doneDates.includes(day)?[patch.date||day]:[]});
      }
      return [old,...result];
    }
    if(scope==='future') {
      old.repeat.until=P.addDays(day,-1);
      old.doneDates=old.doneDates.filter(d=>d<day);old.skipDates=old.skipDates.filter(d=>d<day);
      result.push(old);
    }
    if(!patch)return result;
    const next={...P.clone(source),...patch,id:scope==='all'?source.id:id,date:P.addDays(scope==='all'?source.date:day,shift)};
    next.doneDates=source.doneDates.filter(d=>scope==='all'||d>=day).map(d=>P.addDays(d,shift));
    next.skipDates=source.skipDates.filter(d=>scope==='all'||d>=day).map(d=>P.addDays(d,shift));
    // Moving a series shifts its weekday pattern unless the editor explicitly changed it.
    if(next.repeat && (!Object.hasOwn(patch,'repeat') || JSON.stringify(patch.repeat)===JSON.stringify(source.repeat))) {
      next.repeat=P.clone(source.repeat);
      next.repeat.days=next.repeat.days.map(d=>((d-1+shift)%7+7)%7+1);
      if(next.repeat.until)next.repeat.until=P.addDays(next.repeat.until,shift);
    }
    // Completed dates outside a changed schedule remain visible as completed single events.
    const orphan=next.doneDates.filter(d=>next.repeat ? d<next.date || (next.repeat.until&&d>next.repeat.until) || !next.repeat.days.includes(P.weekday(d)) : d!==next.date);
    next.doneDates=next.doneDates.filter(d=>!orphan.includes(d));
    result.push(next);
    orphan.forEach((date,i)=>result.push({...P.clone(source),id:`${id}-done-${i}`,date,repeat:null,doneDates:[date],skipDates:[]}));
    return result;
  }
  function apply(id,day,patch,scope='one') {
    const source=P.state.events.find(e=>e.id===id);if(!source)return;
    const before=P.clone(source), index=P.state.events.indexOf(source), fresh=P.uid();
    const after=transform(source,day,patch,scope,fresh), ids=new Set(after.map(e=>e.id));
    P.set(s=>s.events.splice(s.events.findIndex(e=>e.id===id),1,...P.clone(after)),'events');
    P.toast(patch?'Дело изменено':'Дело убрано',()=>P.set(s=>{
      const restored=P.clone(before), marks=new Set(restored.doneDates), shift=patch?.date?P.daysBetween(day,patch.date):0;
      for(const baseline of after){
        const live=s.events.find(e=>e.id===baseline.id);if(!live)continue;
        const originalDate=d=>before.repeat&&baseline.id===before.id&&scope!=='all'?d:P.addDays(d,-shift);
        for(const d of baseline.doneDates)if(!live.doneDates.includes(d))marks.delete(originalDate(d));
        for(const d of live.doneDates)if(!baseline.doneDates.includes(d))marks.add(originalDate(d));
      }
      restored.doneDates=[...marks].sort();
      s.events=s.events.filter(e=>!ids.has(e.id));s.events.splice(Math.min(index,s.events.length),0,restored);
    },'events'));
    return patch ? {id:source.repeat&&scope!=='all'?fresh:id,occurrence:patch.date||day,start:Object.hasOwn(patch,'start')?patch.start:source.start} : null;
  }
  function focusBack(origin) {
    if(origin?.isConnected){origin.focus({preventScroll:true});return;}
    const id=origin?.dataset.eventId;
    const replacement=id && [...document.querySelectorAll('[data-event-id]')].find(n=>n.dataset.eventId===id);
    (replacement||document.querySelector('.wk-add,.year-add-button,.nav button'))?.focus({preventScroll:true});
  }
  function scopeDialog(id,day,patch,origin=document.activeElement,onApplied) {
    const source=P.state.events.find(e=>e.id===id);if(!source)return;
    if(!source.repeat){const result=apply(id,day,patch);focusBack(origin);onApplied?.(result);return;}
    const dialog=document.getElementById('editor'), form=E('div','dialog-form event-scope');
    const heading=E('h2','',patch?'Как изменить повтор':'Как убрать повтор');heading.id='dialog-title';form.append(heading);
    [['one','Только этот раз'],['future','Этот и следующие'],['all','Весь повтор']].forEach(([scope,label])=>form.append(B(label,()=>{const result=apply(id,day,patch,scope);dialog.close();setTimeout(()=>onApplied?.(result),0);},'soft')));
    form.append(B('Отмена',()=>dialog.close(),'soft'));
    dialog.replaceChildren(form);dialog.addEventListener('close',()=>focusBack(origin),{once:true});if(!dialog.open)dialog.showModal();form.querySelector('button').focus();
  }
  P.eventEditor={transform,apply,kinds};
  P.changeEvent=(id,day,patch,onApplied)=>scopeDialog(id,day,patch,document.activeElement,onApplied);
  P.editEvent=(eventId,day=P.today(),defaults={})=>{
    const source=P.state.events.find(e=>e.id===eventId);if(eventId&&!source)return;
    const event=source||{title:'',date:day,start:null,dur:60,kind:'work',repeat:null,...defaults};
    const origin=document.activeElement, dialog=document.getElementById('editor'), form=E('form','dialog-form event-form');form.noValidate=true;
    const heading=E('h2','',source?'Изменить дело':'Новое дело');heading.id='dialog-title';form.append(heading);
    const fields={};
    function field(key,label,type,value){const wrap=E('label','field-label',label),node=E('input','field');node.name=key;node.type=type;node.value=value??'';wrap.append(node);fields[key]=node;form.append(wrap);return node;}
    field('title','Название','text',event.title);
    field('date','День','date',day);field('start','Время','time',event.start);
    const untimed=E('input');untimed.type='checkbox';untimed.checked=!event.start;
    const noTime=E('label','year-link');noTime.append(untimed,document.createTextNode('Без времени'));form.append(noTime);
    const sync=()=>fields.start.disabled=untimed.checked;untimed.addEventListener('change',sync);sync();
    field('dur','Длительность, минут','number',event.dur);
    let kind=event.kind, repeatDays=[...(event.repeat?.days||[])];
    const typeRow=E('div','event-choices');form.append(E('span','field-label','Вид дела'),typeRow);
    for(const key of ['work','me','people']){const b=B(kinds()[key],()=>{kind=key;typeRow.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));},`chip event-kind-${key}`);b.setAttribute('aria-pressed',String(key===kind));typeRow.append(b);}
    const repeatRow=E('div','event-choices'), quick=E('div','event-choices');form.append(E('span','field-label','Повтор'),repeatRow,quick);
    const refresh=()=>repeatRow.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(repeatDays.includes(i+1))));
    ['пн','вт','ср','чт','пт','сб','вс'].forEach((label,i)=>repeatRow.append(B(label,()=>{repeatDays=repeatDays.includes(i+1)?repeatDays.filter(d=>d!==i+1):[...repeatDays,i+1];refresh();},'chip')));
    [['Каждый день',[1,2,3,4,5,6,7]],['По будням',[1,2,3,4,5]],['Не повторять',[]]].forEach(([label,days])=>quick.append(B(label,()=>{repeatDays=[...days];refresh();},'soft')));refresh();
    field('until','До какого числа','date',event.repeat?.until);
    const error=E('p','year-goal-error');error.id='event-error';error.setAttribute('role','alert');error.hidden=true;form.append(error);
    const actions=E('div','dialog-actions');
    if(source)actions.append(B('Убрать дело',()=>{if(source.repeat)scopeDialog(eventId,day,null,origin);else{dialog.close();scopeDialog(eventId,day,null,origin);}},'soft'));
    actions.append(B('Отмена',()=>dialog.close(),'soft'));const submit=E('button','primary',source?'Сохранить':'Добавить');submit.type='submit';actions.append(submit);form.append(actions);
    form.addEventListener('submit',e=>{
      e.preventDefault();const title=fields.title.value.trim(),date=fields.date.value,start=untimed.checked?null:fields.start.value,dur=Number(fields.dur.value),until=fields.until.value;
      let key=!title?'title':!P.validDate(date)?'date':start!==null&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)?'start':!Number.isFinite(dur)||dur<1||dur>1440?'dur':repeatDays.length&&until&&(!P.validDate(until)||until<date)?'until':null;
      Object.values(fields).forEach(n=>{n.removeAttribute('aria-invalid');n.removeAttribute('aria-describedby');});
      if(key){error.hidden=false;error.textContent={title:'Напиши название дела',date:'Выбери день',start:'Укажи время или выбери «Без времени»',dur:'Впиши от 1 до 1440 минут',until:'Конец повтора должен быть не раньше выбранного дня'}[key];fields[key].setAttribute('aria-invalid','true');fields[key].setAttribute('aria-describedby',error.id);fields[key].focus();return;}
      const patch={title,date,start,dur,kind,repeat:repeatDays.length?{days:repeatDays.sort((a,b)=>a-b),until:until||null}:null};
      if(!source?.repeat)dialog.close();
      if(source)scopeDialog(eventId,day,patch,origin);
      else {const id=P.uid();P.set(s=>s.events.push({id,...patch,doneDates:[],skipDates:[]}),'events');P.toast('Дело добавлено',()=>P.set(s=>s.events=s.events.filter(x=>x.id!==id),'events'));}
    });
    dialog.replaceChildren(form);dialog.addEventListener('close',()=>{if(!dialog.open)focusBack(origin);},{once:true});dialog.showModal();fields.title.focus();
  };
})();
