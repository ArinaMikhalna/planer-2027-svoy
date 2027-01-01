(() => {
  'use strict';
  const names = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const short = ['ЯНВ','ФЕВ','МАР','АПР','МАЙ','ИЮН','ИЮЛ','АВГ','СЕН','ОКТ','НОЯ','ДЕК'];
  let root, hero, goals, months, dots, addGoal;
  const E = PL.el, B = PL.button;
  function sparks(origin){if(!origin||PL.reducedMotion())return;const r=origin.getBoundingClientRect();for(let i=0;i<10;i++){const dot=E('i','spark'),a=i*Math.PI/5;dot.style.left=`${r.x+r.width/2}px`;dot.style.top=`${r.y+r.height/2}px`;document.body.append(dot);const animation=dot.animate([{transform:'scale(1)',opacity:1},{transform:`translate(${Math.cos(a)*44}px,${Math.sin(a)*44}px) scale(.1)`,opacity:0}],{duration:600,easing:'ease-out'});animation.onfinish=()=>dot.remove();}}
  const num = n => new Intl.NumberFormat('ru-RU', Math.abs(n)>0&&Math.abs(n)<1e-20?{notation:'scientific',maximumSignificantDigits:6}:{maximumFractionDigits:20}).format(n);
  const values = g => g.link === 'book' ? {now:PL.state.book.total,target:PL.state.book.target,start:0,unit:PL.state.book.unit} : g;
  const ratio = g => { const v = values(g); return PL.clamp((v.now-v.start)/(v.target-v.start || 1),0,1); };
  const monthKeys = () => [...(PL.today() < '2027-01-01' ? ['2026-12'] : []), ...names.map((_,i)=>`2027-${String(i+1).padStart(2,'0')}`)];
  function goalEditor(g) {
    const origin=document.activeElement;
    const existing = !!g?.id, v = values(g || {}), dialog = document.getElementById('editor');
    const form = E('form', 'dialog-form year-goal-form'); form.noValidate = true;
    const heading = E('h2', '', existing ? 'Изменить цель' : 'Новая цель'); heading.id = 'dialog-title'; form.append(heading);
    const fields = {};
    const field = (key, title, value, type = 'text') => {
      const label = E('label', 'field-label', title), input = E('input', 'field');
      input.name = key; input.type = type; input.value = value; fields[key] = input;
      if (key === 'now' || key === 'target') input.inputMode = 'decimal';
      label.append(input); return label;
    };
    form.append(field('title', 'Чего хочешь достичь', g?.title || ''), field('target', 'Сколько нужно', v.target ?? ''), field('unit', 'В чём меряем', v.unit || ''));
    const extra = E('div', 'year-goal-extra'); extra.id = 'year-goal-extra'; extra.hidden = true;
    extra.append(field('now', 'Сколько уже есть', v.now ?? 0), field('due', 'Срок', g?.due || '2027-12-31', 'date'), field('note', 'Заметка', g?.note || ''));
    const linked = E('input'); linked.type = 'checkbox'; linked.checked = g?.link === 'book';
    const linkLabel = E('label', 'year-link'); linkLabel.append(linked, document.createTextNode('Брать числа из книги')); extra.append(linkLabel);
    const syncLink = () => { for (const key of ['now', 'target', 'unit']) { fields[key].disabled = linked.checked; if (linked.checked) fields[key].value = PL.state.book[key === 'now' ? 'total' : key]; } };
    linked.addEventListener('change', syncLink); syncLink();
    const more = B('Ещё', () => { extra.hidden = !extra.hidden; more.textContent = extra.hidden ? 'Ещё' : 'Свернуть'; more.setAttribute('aria-expanded', String(!extra.hidden)); }, 'soft year-more');
    more.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-controls', extra.id);
    const error = E('p', 'year-goal-error'); error.id = 'year-goal-error'; error.setAttribute('role', 'alert'); error.hidden = true;
    const actions = E('div', 'dialog-actions'), submit = E('button', 'primary', 'Сохранить'); submit.type = 'submit';
    if(existing) actions.append(B('Убрать цель',()=>{
      const index=PL.state.goals.findIndex(x=>x.id===g.id), saved=PL.clone(PL.state.goals[index]);
      PL.set(s=>s.goals=s.goals.filter(x=>x.id!==g.id),'year-goals');dialog.close();
      PL.toast('Цель убрана',()=>PL.set(s=>{if(!s.goals.some(x=>x.id===saved.id))s.goals.splice(Math.min(index,s.goals.length),0,saved);},'year-goals'));
    },'soft'));
    actions.append(B('Отмена', () => dialog.close(), 'soft'), submit); form.append(more, extra, error, actions);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value.trim()]));
      const now = Number(data.now.replace(',', '.')), target = Number(data.target.replace(',', '.'));
      let invalid = !data.title ? 'title' : !data.target || !Number.isFinite(target) || target <= 0 || target > Number.MAX_SAFE_INTEGER ? 'target' : !Number.isFinite(now) || now < 0 || now > Number.MAX_SAFE_INTEGER ? 'now' : !PL.validDate(data.due) ? 'due' : null;
      Object.values(fields).forEach(input => { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); });
      if (invalid) {
        error.textContent = invalid === 'title' ? 'Напиши, чего хочешь достичь' : invalid === 'target' ? 'Впиши число больше нуля' : invalid === 'now' ? 'Впиши ноль или число больше нуля' : 'Выбери дату'; error.hidden = false;
        if (extra.contains(fields[invalid]) && extra.hidden) more.click();
        fields[invalid].setAttribute('aria-invalid', 'true'); fields[invalid].setAttribute('aria-describedby', error.id); fields[invalid].focus(); return;
      }
      PL.set(state => {
        const item = { id: existing ? g.id : PL.uid(), title: data.title, unit: data.unit, start: g?.start || 0, now, target, due: data.due, note: data.note };
        if (linked.checked) Object.assign(item, { link: 'book', now: state.book.total, target: state.book.target, unit: state.book.unit });
        if (existing) { const i = state.goals.findIndex(x => x.id === g.id); if (i >= 0) state.goals[i] = item; } else state.goals.push(item);
      }, 'year-goals');
      dialog.close();
    });
    dialog.replaceChildren(form); dialog.addEventListener('close',()=>{
      const target=origin?.isConnected?origin:[...document.querySelectorAll('[data-goal]')].find(n=>n.dataset.goal===g?.id)?.querySelector('.icon-button')||addGoal;
      if(target&&!target.hidden)target.focus({preventScroll:true});else goals.querySelector('button')?.focus();
    },{once:true});dialog.showModal(); fields.title.focus();
  }
  function wordEditor() {
    PL.dialog({ title: 'Слово года', fields: [{ key: 'word', label: 'Твоё слово', value: PL.state.profile.word }, { key: 'wordNote', label: 'Что оно для тебя значит', value: PL.state.profile.wordNote }], onSave: value => PL.set(state => Object.assign(state.profile, value), 'word') });
  }
  function stepGoal(g) {
    const v = values(g), before = v.now, step = PL.goalStep(v);
    const places = value => { const [mantissa, exponent = '0'] = String(value).split('e'); return Math.max(0, (mantissa.split('.')[1]?.length || 0) - Number(exponent)); };
    const add = (value, delta) => Number((value + delta).toFixed(Math.min(100, Math.max(places(value), places(delta)))));
    const next = add(before, step);
    if (!Number.isFinite(next) || next > Number.MAX_SAFE_INTEGER || next <= before || !Number.isFinite(step) || step <= 0) { PL.toast('Это число уже слишком большое для такого шага'); return; }
    const write = value => PL.set(state => { if (g.link === 'book') state.book.total = value; else { const item = state.goals.find(x => x.id === g.id); if (item) item.now = value; } }, g.link === 'book' ? 'book' : `year-goal:${g.id}`);
    write(next); PL.toast(`+ ${num(step)} ${v.unit}`, () => { const item = PL.state.goals.find(x => x.id === g.id); if (!item || item.link !== g.link) return; write(Math.max(0, add(values(item).now, -step))); });
    const card = [...goals.children].find(c => c.dataset.goal === g.id); card?.querySelector('.year-goal-step')?.focus({ preventScroll: true });
    if (before < v.target && next >= v.target) sparks(card);
  }
  function drawHero(){
    hero.replaceChildren(); const left=E('div','year-hero-left');
    const title=E('h1','year-title','20');title.append(E('span','','27'));left.append(E('span','mono','ТВОЙ ГОД'),title);
    const word=E('div','year-hero-word'), chosen=PL.state.profile.word || '';
    const wordButton=B(chosen.toLocaleUpperCase('ru-RU') || 'Выбери своё слово',wordEditor,chosen?'year-word-button':'soft year-word-empty','Изменить слово года');
    if(chosen.length>=12)wordButton.classList.add('year-word-long');
    word.append(E('span','mono','СЛОВО ГОДА'),wordButton);
    word.append(PL.state.profile.wordNote?.trim() ? E('p','',PL.state.profile.wordNote) : B('Что это слово значит для тебя',wordEditor,'year-word-prompt'));
    const elapsed=PL.daysBetween('2027-01-01',PL.today());
    const timing=elapsed<0?`${-elapsed} ${PL.plural(-elapsed,['день','дня','дней'])} до старта`:elapsed>=365?'Год завершён':`${elapsed+1} из 365 дней`;
    left.append(E('span','year-countdown',timing));
    const progress=PL.state.goals.length?Math.round(100*PL.state.goals.reduce((sum,g)=>sum+ratio(g),0)/PL.state.goals.length):0;
    const ring=E('div','year-ring');ring.style.setProperty('--progress',progress);ring.setAttribute('role','img');ring.setAttribute('aria-label',`Общий прогресс целей ${progress}%`);
    const inside=E('div','year-ring-inside');inside.append(E('strong','',`${progress}%`),E('span','mono','К ЦЕЛЯМ'));ring.append(inside);
    const side=E('div','year-hero-side');side.append(ring,E('span','mono',`${PL.state.goals.filter(g=>ratio(g)>=1).length} из ${PL.state.goals.length} целей достигнуто`));
    hero.append(left,word,side);
  }
  function goalIcon(title){
    const kind=/руб|доход|деньг|выруч|заработ|капитал|прибыл|финанс/iu.test(title)?'money':/подпис|люд|клиент|команд|ученик|человек/iu.test(title)?'people':/книг|чит|страниц/iu.test(title)?'book':/охват|просмотр|аудитор/iu.test(title)?'eye':/экран|аватар|сайт|прилож|продукт|курс/iu.test(title)?'screen':/пост|публика|эфир|выступ|видео|рилс|reels|канал|блог/iu.test(title)?'mic':'target';
    const paths={money:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9h1m10 6h1"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',screen:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/>'};
    if(!paths[kind])return PL.icon(kind);
    const icon=E('span','icon');icon.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind]}</svg>`;return icon;
  }
  function drawGoals(only){
    if(!only)goals.replaceChildren();
    const mount=c=>{if(only){const old=[...goals.children].find(n=>n.dataset.goal===only);if(old)old.replaceWith(c);else goals.append(c);}else goals.append(c);};
    const items=PL.state.goals;
    const columns=3;
    const showAddCard=items.length > 0 && items.length % columns !== 0;
    if(addGoal){addGoal.hidden=!items.length;addGoal.classList.toggle('year-add-incomplete',showAddCard);}
    if (!items.length) {
      const card = E('section', 'card year-goal year-empty-goal year-first-goal');
      card.append(E('h2', '', 'Чего ты хочешь от 2027'), E('p', 'muted', 'Начни с одной цели, остальные добавишь потом'));
      const presets = E('div', 'year-presets');
      (PL.view?.goalPresets?.() || PL.goalPresets).forEach(preset => presets.append(B(preset.title, () => goalEditor(preset), 'soft')));
      presets.append(B('Своя цель', () => goalEditor(), 'soft')); card.append(presets); mount(card); return;
    }
    for(let i=0;i<=items.length;i++){
      const g=items[i];if(only&&g?.id!==only)continue;
      if(!g){if(!showAddCard)continue;const c=E('section','card year-goal year-empty-goal');c.append(B('Добавить цель',()=>goalEditor(), 'year-add-goal'));mount(c);continue;}
      const v=values(g), c=PL.card(`goal-${g.id}`,g.title,'target');c.classList.add('year-goal');c.dataset.goal=g.id;c.querySelector('.badge').replaceChildren(goalIcon(g.title));
      c.querySelector('.card-hint').replaceWith(PL.iconButton('pen','Изменить цель',()=>goalEditor(g)));
      const numbers=E('div','year-goal-values'), current=B(num(v.now),()=>editNumber(current,g,'now'),'year-current',`Сейчас: ${num(v.now)}. Изменить`), target=B(num(v.target),()=>editNumber(target,g,'target'),'year-target','Изменить целевое число');
      numbers.append(current,E('span','year-slash','/'),target,E('span','year-unit',v.unit));
      const step=B(`+ ${num(PL.goalStep(v))}`,()=>stepGoal(g),'soft year-goal-step',`Добавить ${num(PL.goalStep(v))} ${v.unit}`);
      const track=E('div','year-segments');track.setAttribute('aria-label',`${Math.round(ratio(g)*100)}% цели`);
      for(let j=0;j<24;j++)track.append(E('i',j<Math.round(ratio(g)*24)?'on':''));
      if(PL.today()>='2027-01-01'){
        const expected=PL.clamp(PL.daysBetween('2027-01-01',PL.today())/Math.max(1,PL.daysBetween('2027-01-01',g.due)),0,1);
        const mark=E('span','year-expected');mark.style.left=`${expected*100}%`;mark.title=`Сегодня по плану: ${num((v.start||0)+(v.target-(v.start||0))*expected)} ${v.unit}`;mark.setAttribute('aria-label',mark.title);track.append(mark);
      }
      const meta=E('div','year-goal-meta');meta.append(E('span','mono',`ДО ${PL.date(g.due).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}`),E('span','mono',`${Math.round(ratio(g)*100)}%`));
      const order=E('div','year-goal-order');
      const move=delta=>{PL.set(s=>{const at=s.goals.findIndex(x=>x.id===g.id),to=at+delta;if(at<0||to<0||to>=s.goals.length)return;const [item]=s.goals.splice(at,1);s.goals.splice(to,0,item);},'year-goals');[...goals.children].find(n=>n.dataset.goal===g.id)?.querySelector('.year-goal-order button:not(:disabled)')?.focus();};
      const up=B('Выше',()=>move(-1),'soft goal-up'),down=B('Ниже',()=>move(1),'soft goal-down');up.disabled=i===0;down.disabled=i===items.length-1;
      order.append(E('span','mono',i===0?'Главная на «Сегодня»':`Цель ${i+1}`),up,down);
      numbers.append(step);c.append(numbers,track,meta,order);if(g.note?.trim())c.append(E('p','year-goal-note',g.note));mount(c);
    }
  }
  function editNumber(button,g,key){
    const input=E('input','year-number-input');input.type='number';input.min=key==='target'?'0.00000001':'0';input.step='any';input.value=values(g)[key];input.setAttribute('aria-label',key==='now'?'Текущее значение':'Целевое значение');button.replaceWith(input);input.focus();input.select();let ended=false;
    const finish=cancel=>{if(ended)return;ended=true;const n=Number(input.value), before=ratio(g);if(!cancel&&input.value!==''&&Number.isFinite(n)&&n<=Number.MAX_SAFE_INTEGER&&(key==='target'?(g.link==='book'?n>=1:n>0):n>=0)){
      PL.set(s=>{if(g.link==='book')s.book[key==='now'?'total':'target']=n;else s.goals.find(x=>x.id===g.id)[key]=n;},g.link==='book'?'book':`year-goal:${g.id}`);
      if(before<1&&ratio(g)>=1){const card=[...goals.children].find(c=>c.dataset.goal===g.id);sparks(card?.querySelector('.year-current'));PL.toast('Цель достигнута!');}
    }else {if(!cancel)PL.toast(key==='target'?'Впиши число больше нуля':'Впиши ноль или число больше нуля');drawGoals(g.id);}const fresh=[...goals.children].find(c=>c.dataset.goal===g.id)?.querySelector(key==='now'?'.year-current':'.year-target');fresh?.focus({preventScroll:true});PL.decor?.refresh();};
    input.addEventListener('blur',()=>finish(false));input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finish(false);}if(e.key==='Escape')finish(true);});
  }
  function taskEditor(key,item){PL.dialog({title:item?'Изменить дело':'Дело месяца',fields:[{key:'text',label:'Что сделать',value:item?.text,required:true}],onSave:v=>PL.set(s=>{s.months[key]||={title:'',items:[]};if(item)s.months[key].items.find(x=>x.id===item.id).text=v.text;else s.months[key].items.push({id:PL.uid(),text:v.text,done:false});},`year-month:${key}`)});}
  function moveItem(key,item){
    const dialog=document.getElementById('editor'), form=E('form','dialog-form');form.method='dialog';form.append(E('h2','','Перенести дело'));
    const label=E('label','field-label','В какой месяц'), select=E('select','year-select');select.setAttribute('aria-label','Месяц назначения');
    for(const k of monthKeys().filter(k=>k!==key)){const o=E('option','',`${names[Number(k.slice(5))-1]} ${k.slice(0,4)}`);o.value=k;select.append(o);}label.append(select);form.append(label);
    const actions=E('div','dialog-actions');actions.append(B('Отмена',()=>dialog.close(),'soft'),B('Перенести',()=>{const dest=select.value;PL.set(s=>{s.months[key].items=s.months[key].items.filter(x=>x.id!==item.id);s.months[dest]||={title:'',items:[]};s.months[dest].items.push(item);},'year-months');dialog.close();},'primary'));form.append(actions);dialog.replaceChildren(form);dialog.showModal();
  }
  function monthCard(key){
    const data=PL.state.months[key]||{title:'',items:[]}, month=Number(key.slice(5))-1, current=key===PL.today().slice(0,7);
    const c=E('section',`card year-month${current?' is-current':''}`);c.dataset.month=key;
    const h=E('div','year-month-head');h.append(E('strong','year-month-number',String(month+1).padStart(2,'0')),E('h3','',names[month]),E('span','mono',current?'СЕЙЧАС':key.slice(0,4)));c.append(h);
    c.append(B(data.title||'Тема месяца',()=>PL.dialog({title:'Тема месяца',fields:[{key:'title',label:names[month],value:data.title}],onSave:v=>PL.set(s=>{s.months[key]||={title:'',items:[]};s.months[key].title=v.title;},`year-month:${key}`)}),'year-month-theme'));
    const list=E('div','year-month-list');
    data.items.forEach(item=>{const row=E('div',`year-month-item${item.done?' done':''}`), check=B('',()=>{PL.set(s=>{s.months[key].items.find(x=>x.id===item.id).done=!item.done;},`year-month:${key}`);const fresh=months.querySelector(`[data-month="${key}"] [data-item="${CSS.escape(item.id)}"] .check-button`);fresh?.focus({preventScroll:true});if(item.done)sparks(fresh);},'check-button',`Отметить: ${item.text}`);row.dataset.item=item.id;check.setAttribute('aria-pressed',String(item.done));check.append(PL.icon('check'));
      const text=B(item.text,()=>{if(matchMedia('(hover:none)').matches&&!row.classList.contains('actions-open')){row.classList.add('actions-open');return;}taskEditor(key,item);},'item-text');row.append(check,text,PL.iconButton('right','Перенести дело',()=>moveItem(key,item)),PL.iconButton('trash','Удалить дело',()=>{const index=data.items.indexOf(item);PL.set(s=>{s.months[key].items=s.months[key].items.filter(x=>x.id!==item.id);},`year-month:${key}`);PL.toast('Дело удалено',()=>PL.set(s=>{if(!s.months[key].items.some(x=>x.id===item.id))s.months[key].items.splice(index,0,item);},`year-month:${key}`));}));list.append(row);});
    c.append(list,B('+ Добавить дело',()=>taskEditor(key),'year-month-add'));
    const done=data.items.filter(x=>x.done).length, footer=E('div','year-month-footer'), track=E('div','progress'), fill=E('div','progress-fill');fill.style.transform=`scaleX(${data.items.length?done/data.items.length:0})`;track.append(fill);footer.append(track,E('span','mono',`${done} / ${data.items.length}`));c.append(footer);return c;
  }
  function drawMonths(){const scroll=months.scrollLeft;months.replaceChildren(...monthKeys().map(monthCard));months.scrollLeft=scroll;}
  const hasActivity=date=>PL.dayScore(date)>0||PL.getDay(date).pages>0||!!PL.getDay(date).win?.trim();
  function drawDots(){
    dots.replaceChildren();const head=E('header','card-head'), badge=E('span','badge');badge.append(PL.icon('calendar'));head.append(badge,E('h2','','Год в днях'),E('span','card-hint',`${Array.from({length:365},(_,i)=>PL.addDays('2027-01-01',i)).filter(hasActivity).length} из 365`));dots.append(head,E('p','year-day-tip',PL.today()<'2027-01-01'?'С 1 января дни начнут загораться':'День загорится, когда что-то отметишь'));
    const scroller=E('div','year-days-scroll'), body=E('div','year-days-body'), labels=E('div','year-day-labels'), grid=E('div','year-day-grid');
    for(let i=0;i<12;i++){const label=E('span','mono',short[i]);label.style.gridColumn=String(Math.floor(PL.daysBetween('2027-01-01',`2027-${String(i+1).padStart(2,'0')}-01`)/7)+1);labels.append(label);}
    for(let i=0;i<365;i++){
      const date=PL.addDays('2027-01-01',i), score=PL.dayScore(date), win=PL.getDay(date).win;
      const description=`${PL.date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})} · ${score}%${win?` · ${win}`:''}`;
      const dot=B('',()=>{PL.day=date;PL.navigate('today');window.scrollTo(0,0);},`year-day${date===PL.today()?' is-today':''}`,description);dot.dataset.date=date;dot.tabIndex=date===(PL.today().startsWith('2027')?PL.today():'2027-01-01')?0:-1;dot.style.setProperty('--heat',String(i/364));dot.classList.toggle('is-lit',hasActivity(date));dot.addEventListener('keydown',e=>{const delta={ArrowRight:7,ArrowLeft:-7,ArrowDown:1,ArrowUp:-1,Home:-i,End:364-i}[e.key];if(delta===undefined)return;e.preventDefault();const next=grid.children[PL.clamp(i+delta,0,364)];dot.tabIndex=-1;next.tabIndex=0;next.focus();});dot.style.setProperty('--score',String(score/100));dot.title=description;dot.addEventListener('focus',()=>{grid.querySelectorAll('button').forEach(b=>b.tabIndex=b===dot?0:-1);});grid.append(dot);
    }
    body.append(labels,grid);scroller.append(body);dots.append(scroller);
  }
  PL.screens.year={title:'2027',icon:'target',render(host){root=host;const layout=E('div','year-layout');hero=E('section','card year-hero');goals=E('div','year-goals');months=E('div','year-months');dots=E('section','card year-days');
    const heading=E('div','year-section-head');addGoal=B('+ Цель',()=>goalEditor(),'soft year-add-button');heading.append(E('h2','','Цели'),addGoal);
    const monthHead=E('div','year-section-head');monthHead.append(E('h2','','По месяцам'));const controls=E('div','year-month-controls');controls.append(PL.iconButton('left','Предыдущие месяцы',()=>months.scrollBy({left:-340,behavior:PL.reducedMotion()?'instant':'smooth'})),PL.iconButton('right','Следующие месяцы',()=>months.scrollBy({left:340,behavior:PL.reducedMotion()?'instant':'smooth'})));monthHead.append(controls);
    layout.append(hero,heading,goals,monthHead,months,dots);root.append(layout);drawHero();drawGoals();drawMonths();drawDots();const current=months.querySelector('.is-current');if(current)months.scrollLeft=current.offsetLeft-months.offsetLeft;
  },update(what){if(what==='clock')return;if(typeof what==='string'&&what.startsWith('year-goal:')){drawHero();drawGoals(what.slice(10));}if(['year-goals','book','word','all'].includes(what)){drawHero();drawGoals();}if(what==='year-months'||what==='all')drawMonths();if(typeof what==='string'&&what.startsWith('year-month:')){const key=what.split(':')[1];months.querySelector(`[data-month="${key}"]`)?.replaceWith(monthCard(key));}if(what==='all')drawDots();PL.decor?.refresh();},destroy(){root=null;}};
})();
