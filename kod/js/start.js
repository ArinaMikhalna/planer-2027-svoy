/* First-run setup shares the planner state and never hides unsaved draft fields. */
(() => {
  'use strict';
  const P = PL, E = P.el, B = P.button;
  let overlay, card, content, footer, step = 0, drawnStep = -1, focusCustom = false;
  let skipGoals = null;
  const titles = ['Твой 2027 в одном месте','Слово года','Чего ты хочешь от 2027','Какое у тебя настроение','Что отмечать каждый день','Где живут твои записи'];
  const arts = ['rocket','star','target','heart','star','box'];
  const subtitles = ['Дела на день, неделя, цели и привычки. Настроим за минуту','Одно слово, к которому хочется возвращаться','Выбери до трёх целей. Цифры потом можно поменять','',''];
  const save = fn => { P.set(fn,'setup'); P.store.save(); };
  function input(label, value, onInput, type = 'text') {
    const wrap = E('label','start-label',label), field = E('input','start-input'); field.type = type; field.value = value; field.placeholder = label === 'Как тебя зовут' ? 'Имя' : label === 'Слово года' ? 'Например, Смелость' : label; field.setAttribute('aria-label',label);
    if (type === 'number') { field.min = '0'; field.step = 'any'; }
    field.addEventListener('input', () => onInput(field.value)); wrap.append(field); return wrap;
  }
  const goalError = g => !g.title.trim() ? 'Напиши название цели' : !String(g.target).trim() || !Number.isFinite(Number(String(g.target).replace(',', '.'))) || Number(String(g.target).replace(',', '.'))<=0 || Number(String(g.target).replace(',', '.'))>Number.MAX_SAFE_INTEGER ? 'Впиши число больше нуля' : '';
  function next(skip=false) {
    if(step===2){
      const signature=JSON.stringify(P.state.profile.setupGoals||[]),confirmed=skip===true&&skipGoals===signature;
      if(confirmed)save(s=>s.profile.setupGoals=(s.profile.setupGoals||[]).filter(g=>!goalError(g)));
      let first;
      if(!confirmed)(P.state.profile.setupGoals||[]).forEach((g,i)=>{
        const row=content.querySelectorAll('.start-goal-row')[i], problem=goalError(g), message=problem&&skip===true?(g.title.trim()?`Цель «${g.title.trim()}» ${problem==='Впиши число больше нуля'?'без числа':'без названия'} не сохранится · впиши число или нажми «Пропустить» ещё раз`:'Цель без названия не сохранится · впиши название или нажми «Пропустить» ещё раз'):problem, error=row.querySelector('.start-goal-error');
        error.textContent=message;error.hidden=!message;
        row.querySelectorAll('input').forEach(n=>{n.removeAttribute('aria-invalid');n.removeAttribute('aria-describedby');});
        if(message){const field=row.querySelectorAll('input')[g.title.trim()?1:0];field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',error.id);first ||= field;}
      });
      if(first){skipGoals=skip===true?signature:null;first.focus();requestAnimationFrame(()=>first.closest('.start-goal-row').querySelector('.start-goal-error').scrollIntoView({block:'nearest'}));return;}
      skipGoals=null;
    }
    if (step < 5) { step++; save(s => s.profile.setupStep = Math.min(step,4)); draw(); return; }
    save(s => {
      s.profile.name = s.profile.name.trim(); s.profile.word = s.profile.word.trim();
      s.goals = (s.profile.setupGoals || []).filter(g => !goalError(g)).map(g => ({id:P.uid(),title:g.title.trim(),unit:g.unit.trim(),start:0,now:0,target:Number(String(g.target).replace(',', '.')),due:'2027-12-31',note:''}));
      s.profile.setup = true; /* The settings file already gave the whole set: do not bring back what the person asked to hide. */ s.profile.cards = s.profile.cards?.length ? [...new Set([...(s.profile.fileSeen?.kartochki ? [] : P.startCards),...s.profile.cards])] : [...P.startCards]; s.profile.firstRun ||= P.today();
      delete s.profile.setupStep; if(!(s.profile.setupGoals||[]).some(goalError))delete s.profile.setupGoals; delete s.profile.lastCopy;
    });
    P.god?.afterSetup?.(); P.start.sync(); P.navigate('today'); if (matchMedia('(hover:hover) and (pointer:fine)').matches) document.getElementById('brain-input')?.focus({preventScroll:true});
  }
  function drawGoals() {
    const choices = E('div','start-chips'), rows = E('div','start-goals');
    const goals = () => P.state.profile.setupGoals || [];
    const add = preset => { if (goals().length >= 3) return; save(s => { s.profile.setupGoals ||= []; s.profile.setupGoals.push({...preset}); }); focusCustom = !preset.title; draw(); };
    (P.view?.goalPresets?.() || P.goalPresets).forEach(g => { const selected=goals().some(x=>x.title===g.title);const b=B((selected?'✓ ':'')+g.title,()=>{const i=goals().findIndex(x=>x.title===g.title);if(i>=0){save(s=>s.profile.setupGoals.splice(i,1));draw();}else add(g);},'chip');b.setAttribute('aria-pressed',String(selected));b.disabled=!selected&&goals().length>=3;choices.append(b); });
    const custom = B('+ Своя цель',() => add({title:'',target:'',unit:''}),'chip'); custom.disabled = goals().length >= 3; choices.append(custom); content.append(choices,rows);
    goals().forEach((g,i) => {
      const row = E('div','start-goal-row');
      const edit = key => value => {skipGoals=null;save(s => s.profile.setupGoals[i][key] = value);};
      row.append(input('Название',g.title,edit('title')),input('Сколько за год',g.target,edit('target')),input('В чём считаем',g.unit,edit('unit')),P.iconButton('close','Убрать цель',() => { save(s => s.profile.setupGoals.splice(i,1)); draw(); })); const error=E('p','start-goal-error');error.id=`start-goal-error-${i}`;error.hidden=true;error.setAttribute('role','alert');row.append(error);row.querySelectorAll('input')[1].inputMode='decimal';rows.append(row);
    });
  }
  function draw() {
    skipGoals=null;
    const changed = drawnStep !== step; drawnStep = step;
    card.replaceChildren(); card.dataset.step = step;
    const art = E('div','start-art'); art.style.backgroundImage = `var(--art-${arts[step]})`; art.setAttribute('aria-hidden','true');
    const body = E('div','start-body'), progress = E('div','start-progress'); progress.setAttribute('aria-label',`${step+1} из 6`);
    for (let i=0;i<6;i++) { const dot=E('i'); dot.classList.toggle('active',i<=step); progress.append(dot); }
    progress.append(E('span','mono',`${step+1} из 6`));
    const heading=E('h1','',titles[step]); heading.tabIndex=-1; heading.id='start-title';
    content=E('div','start-content'); body.append(progress,heading);
    if(subtitles[step]) body.append(E('p','start-subtitle',subtitles[step])); body.append(content);
    if(step===0) {
      content.append(input('Как тебя зовут',P.state.profile.name,v=>save(s=>s.profile.name=v)));
      content.append(B('У меня уже есть копия',()=>P.backup.load(),'start-import'));
      const point=P.restore.info(); if(point)content.append(B(`Вернуть записи от ${P.safety.when(point.date)}`,()=>P.safety.undoReplace(),'start-import'));
    }
    if(step===1) {
      const preview=E('div','start-word',P.state.profile.word||'ТВОЁ СЛОВО');
      content.append(input('Слово года',P.state.profile.word,v=>{save(s=>s.profile.word=v);preview.textContent=v||'ТВОЁ СЛОВО';P.fitWords?.();}),preview);
      const chips=E('div','start-chips'); ['Спокойствие','Смелость','Рост','Свобода','Здоровье','Фокус'].forEach(word=>chips.append(B(word,()=>{save(s=>s.profile.word=word);draw();},'chip')));content.append(chips);
    }
    if(step===2) drawGoals();
    if(step===3) {
      const themes=E('div','start-themes');
      // The own-colour tile appears here only when a colour already exists, e.g. from nastroyki.js.
      const own=P.state.profile.theme==='svoya'||!!window.PLANER_NASTROYKI?.cvet,shown=Object.entries(P.themes).filter(([key])=>key!=='svoya'||own);themes.classList.toggle('start-themes-six',shown.length>5);
      shown.forEach(([key,title])=>{const b=B('',()=>P.changeTheme(key,b),`start-theme start-theme-${key}`);b.dataset.themeChoice=key;b.setAttribute('aria-pressed',String(P.state.profile.theme===key));b.append(E('strong','','27'),E('span','',title));themes.append(b);});
      const decor=E('div','start-decor');decor.append(E('span','','Снег и ёлка'));const toggle=B('',()=>{save(s=>{s.profile.decor=!s.profile.decor;s.profile.decorAfterCutoff=true;});P.applyAppearance();toggle.setAttribute('aria-checked',String(P.state.profile.decor));},'switch'); toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','Снег и ёлка');toggle.setAttribute('aria-checked',String(P.state.profile.decor));toggle.append(E('span'));decor.append(toggle);content.append(themes,decor);
    }
    if(step===4) {
      content.append(E('p','muted','Выбери нужное. Можно оставить короткий набор и добавить карточки позже'));
      const tiles=E('div','start-card-tiles');
      [['water','Вода'],['sleep','Сон'],['move','Движение'],['book','Книга'],['feeling','Настроение'],['win','Победа'],['streaks','Серии']].forEach(([id,label])=>{
        const b=B(label,()=>{save(s=>{const selected=s.profile.cards||[];s.profile.cards=selected.includes(id)?selected.filter(x=>x!==id):[...selected,id];});b.setAttribute('aria-pressed',String((P.state.profile.cards||[]).includes(id)));},'chip');b.setAttribute('aria-pressed',String((P.state.profile.cards||[]).includes(id)));tiles.append(b);
      });content.append(tiles);
    }
    if(step===5) {
      const list=E('div','start-explanation');
      [['user','Записи лежат только в этом браузере, на этом устройстве. Планер никуда их не отправляет'],...(P.voice.supported?[['mic','Диктовку распознаёт браузер и может отправить звук в Google или Apple. Перед первым разом спросим']]:[]),['later','Очистишь данные браузера или сменишь телефон – записи пропадут. В приватном окне – сразу, как его закроешь'],...(P.safety.installPlace?[['sun',`Safari может стереть записи после недели без захода. Добавь планер ${P.safety.installPlace} и веди его оттуда`]]:[]),['check','Раз в неделю сохраняй копию. Это один файл, из него всё вернётся']].forEach(([icon,text])=>{const row=E('div');row.append(P.icon(icon),E('p','',text));list.append(row);});content.append(list);
    }
    footer=E('div','start-footer');
    if(step>0)footer.append(B('Назад',()=>{step--;save(s=>s.profile.setupStep=Math.min(step,4));draw();},'start-back'));
    if(step>=1&&step<=4)footer.append(B('Пропустить',()=>next(true),'start-skip'));
    const go=B(step===0?'Начать':step===5?'Понятно, открыть планер':'Дальше',next,'primary start-next');go.id='start-next';footer.append(go);
    card.append(art,body,footer);
    if(changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) body.animate([{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'translateX(0)'}],{duration:230,easing:'ease-out'});
    const customField=focusCustom?content.querySelector('.start-goal-row:last-child input'):null;focusCustom=false;
    P.decor?.refresh(); requestAnimationFrame(()=>{if(!body.isConnected)return;if(customField)customField.focus();else heading.focus({preventScroll:true});});
  }
  const viewport = () => { if (!overlay) return; overlay.style.setProperty('--start-height',`${window.visualViewport?.height || innerHeight}px`); overlay.style.top=`${window.visualViewport?.offsetTop || 0}px`; };
  P.start = { sync() {
    const active = P.state.profile.setup === false && !['broken','settings'].includes(P.trouble), app=document.querySelector('.app');
    app.inert=active; app.toggleAttribute('inert',active); app.setAttribute('aria-hidden',String(active)); document.body.classList.toggle('setting-up',active);
    if(!active){overlay?.remove();overlay=null;P.safety.sync();return;}
    if(overlay){step=P.state.profile.setupStep||0;draw();return;}
    step=P.state.profile.setupStep||0;
    if(!P.state.profile.firstRun)save(s=>s.profile.firstRun=P.today());
    overlay=E('div','start-overlay');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','start-title');card=E('section','card start-card');overlay.append(card);document.body.append(overlay);P.safety.sync();
    overlay.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();}
      if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();next();}
      if(e.key==='Tab'){const nodes=[...overlay.querySelectorAll('button:not(:disabled),input')],first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement.tagName==='H1')){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
    }); viewport();draw();
  }};
  window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport);window.addEventListener('resize',viewport);
})();
