(function () {
  'use strict';
  const P = window.PL, E = P.el;
  const expandedPlans=new Set();
  let bannerObserver;
  let updates = {}, recognition = null, cardCache = new Map();
  const hint = (card, text) => { card.querySelector('.card-hint').textContent = text; };
  const progress = () => { const bar = E('div', 'progress'), fill = E('div', 'progress-fill'); bar.append(fill); return { bar, set: v => { fill.style.transform = `scaleX(${P.clamp(v, 0, 1)})`; } }; };
  const check = (label, action) => { const b = P.button('', action, 'check-button', label); b.setAttribute('aria-pressed', 'false'); b.append(P.icon('check')); return b; };
  const checked = (button, value, row) => { button.setAttribute('aria-pressed', String(!!value)); row?.classList.toggle('done', !!value); };
  const sparkle = button => P.decor?.spark(button);
  function ring(size, label) {
    const wrap = E('div', 'ring'); wrap.style.setProperty('--ring-size', `${size}px`);
    // Only static, trusted SVG markup is used here. User content always uses textContent.
    wrap.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="42"/><circle class="ring-fill" cx="50" cy="50" r="42"/></svg>';
    const center = E('div', 'ring-center'), number = E('strong', 'ring-number'), caption = E('span', 'mono', label); center.append(number, caption); wrap.append(center);
    return { wrap, set(value, fraction, suffix = '') { P.count(number, value, suffix); wrap.querySelector('.ring-fill').style.strokeDashoffset = 264 * (1 - P.clamp(fraction, 0, 1)); } };
  }
  function listSync(root, items, make, update) {
    for (const node of [...root.childNodes]) if (node.nodeType === 3) node.remove();
    const existing = new Map([...root.children].map(node => [node.dataset.id, node]));
    for (const [index, item] of items.entries()) {
      let row = existing.get(item.id); if (!row) { row = make(item); row.dataset.id = item.id; }
      update(row, item); if (root.children[index] !== row) root.insertBefore(row, root.children[index] || null); existing.delete(item.id);
    }
    existing.forEach(node => node.remove());
  }
  function hero() {
    const card = P.card('hero', 'Твой день', 'sun');
    const nav = E('div', 'day-navigation');
    const change = offset => { P.day = P.addDays(P.day, offset); P.screens.today.update('day'); document.title = `${P.dayScore(P.day)}% · ${P.view.brand()}`; };
    nav.append(P.iconButton('left', 'Предыдущий день', () => change(-1)), P.button('Сегодня', () => { P.day = P.today(); P.screens.today.update('day'); document.title = `${P.dayScore(P.day)}% · ${P.view.brand()}`; }, 'today-return'), P.iconButton('right', 'Следующий день', () => change(1)));
    card.querySelector('.card-head').append(nav);
    const center = E('div', 'hero-center'), date = E('div', 'hero-date'), month = E('span', 'hero-month'), day = E('strong', 'hero-day'); date.append(month, day);
    const score = ring(105, 'прошло'); center.append(date, score.wrap);
    const greeting = E('div', 'greeting'), weekday = E('span', 'hero-weekday mono'); greeting.append(E('span'), weekday);
    const year = E('div', 'year-progress'), yearText = E('div', 'year-caption mono'), bar = progress(); year.append(yearText, bar.bar);
    card.append(center, greeting, year);
    const update = () => {
      const d = P.date(P.day), h = P.now().getHours(); month.textContent = d.toLocaleDateString('ru-RU', { month: 'short' }).slice(0, 3).toUpperCase(); day.textContent = d.getDate();
      greeting.firstChild.textContent = `${h < 6 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер'}${P.state.profile.name ? ', ' + P.state.profile.name : ''}`;
      weekday.textContent = d.toLocaleDateString('ru-RU', { weekday: 'long' }); score.set(Math.floor(P.dayProgress(P.day) * 100), P.dayProgress(P.day), '%');
      if (P.day < '2027-01-01') { const left = P.daysBetween(P.day, '2027-01-01'); yearText.textContent = `До 2027 года ${left} ${P.plural(left, ['день','дня','дней'])}`; bar.set(P.daysBetween('2026-01-01', P.day) / 365); }
      else { const y = d.getFullYear(), ordinal = P.daysBetween(`${y}-01-01`, P.day) + 1, total = P.daysBetween(`${y}-01-01`, `${y + 1}-01-01`), percent = Math.ceil(ordinal / total * 100); yearText.textContent = `Прошло ${percent}% года · ${ordinal}-й день`; bar.set(ordinal / total); }
    };
    updates.hero = update; update(); return card;
  }
  function brain() {
    const card = P.card('brain', 'Выгрузи из головы', 'star', 'одна мысль – одна строка');
    const textarea = E('textarea', 'brain-input'); textarea.id = 'brain-input'; textarea.rows = 3; textarea.setAttribute('aria-label', 'Мысли, одна на строку'); textarea.placeholder = 'Созвон завтра в 14\nЗал пн ср пт 7:00\nКупить новый блокнот';
    // The draft survives a reload, another screen and a phone that dropped the page.
    textarea.value = P.device.get('draft') || ''; if (textarea.value) textarea.dataset.draft = 'true';
    textarea.addEventListener('input', () => { if (textarea.value) P.device.set('draft', textarea.value); else P.device.drop('draft'); });
    // Text set by code is a draft too: fire the same event typing does.
    const write = text => { textarea.value = text; textarea.dispatchEvent(new Event('input', { bubbles: true })); };
    const bottom = E('div', 'brain-bottom'), chips = E('div', 'example-chips');
    ['созвон завтра в 14', 'прогулка в 18:30'].forEach(text => chips.append(P.button(text, () => { write(textarea.value + (textarea.value.trim() ? '\n' : '') + text); textarea.focus(); }, 'chip')));
    const sort = P.button('Разложить →', () => {
      const lines = textarea.value.split('\n').map(s => s.trim()).filter(Boolean); if (!lines.length) { textarea.focus(); P.toast('Напиши хотя бы одну мысль'); return; }
      const date = P.day, ids = { events: [], top: [], later: [] };
      P.set(s => {
        const d = P.ensureDay(s, date);
        for (const line of lines) {
          const parsed = P.parse(line, P.now(), P.day), id = P.uid(); if (!parsed.title) continue;
          if (parsed.type === 'event') { s.events.push({ id, title: parsed.title, date: parsed.date, start: parsed.start, dur: parsed.dur, repeat: parsed.repeat, doneDates: [], skipDates: [], kind: 'work' }); ids.events.push(id); }
          else if (d.top.length < 3) { d.top.push({ id, text: parsed.title, done: false }); ids.top.push(id); }
          else { s.later.push({ id, text: parsed.title, done: false }); ids.later.push(id); }
        }
      }, ['events', 'top', 'later']);
      write('');
      P.decor?.scatter(sort, ['plan', 'top', 'later'].filter((_, i) => [ids.events, ids.top, ids.later][i].length));
      P.toast('Разложено: ' + [[ids.events.length,'в план'],[ids.top.length,'в топ'],[ids.later.length,'на потом']].filter(([n]) => n).map(([n,where]) => `${n} ${where}`).join(', '), () => {
        P.set(s => { s.events = s.events.filter(x => !ids.events.includes(x.id)); P.ensureDay(s, date).top = P.ensureDay(s, date).top.filter(x => !ids.top.includes(x.id)); s.later = s.later.filter(x => !ids.later.includes(x.id)); }, ['events', 'top', 'later']);
        const currentInput = document.getElementById('brain-input') || cardCache.get('brain')?.querySelector('textarea');
        if (currentInput) { currentInput.value = lines.join('\n') + (currentInput.value ? '\n' + currentInput.value : ''); currentInput.dispatchEvent(new Event('input', { bubbles: true })); }
      });
    }, 'primary sort-button'); sort.id = 'sort-thoughts';
    if (P.view.voiceAllowed() && P.voice.supported && P.voice.state !== '0') {
      const mic = P.iconButton('mic', 'Продиктовать мысль', async () => {
        if (recognition) { recognition.stop(); return; }
        if (!await P.voice.allow() || recognition || !textarea.isConnected) return;
        recognition = new P.voice.Speech(); recognition.lang = 'ru-RU'; recognition.interimResults = false; recognition.continuous = false; mic.classList.add('glow');
        recognition.onresult = e => { const t = e.results[0][0].transcript; write(textarea.value + (textarea.value ? '\n' : '') + t); };
        recognition.onerror = e => { if (e.error !== 'aborted') P.toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Браузер не дал микрофон · можно написать мысль' : 'Не удалось услышать · можно написать мысль'); };
        recognition.onend = () => { mic.classList.remove('glow'); recognition = null; };
        try { recognition.start(); } catch (_) { mic.classList.remove('glow'); recognition = null; P.toast('Микрофон недоступен · напиши мысль'); }
      }); bottom.append(mic);
    }
    bottom.append(E('p','brain-help','Со временем – в план, остальное – в топ-3 и на потом'), sort); card.append(textarea, bottom); return card;
  }
  function editTask(item,kind){
    const day=P.day, saved=P.clone(item),list=s=>kind==='top'?P.ensureDay(s,day).top:s.later;
    P.dialog({title:kind==='top'?'Главное на день':'Отложенное дело',fields:[{key:'text',label:'Дело',value:item.text,required:true},{key:'date',label:'Перенести на день · можно оставить пустым',type:'date'}],onSave:v=>{
      if(v.date){if(kind==='top'&&P.getDay(v.date).top.length>=3){P.toast('На этом дне уже три главных дела · запись осталась');return;}P.set(s=>{const source=list(s),index=source.findIndex(t=>t.id===item.id);if(index<0)return;source.splice(index,1);if(kind==='top')P.ensureDay(s,v.date).top.push({...saved,text:v.text});else s.events.push({id:saved.id,title:v.text,date:v.date,start:null,dur:30,repeat:null,doneDates:saved.done?[v.date]:[],skipDates:[],kind:'work'});},'all');P.toast('Дело перенесено',()=>P.set(s=>{if(kind==='top'){P.ensureDay(s,v.date).top=P.ensureDay(s,v.date).top.filter(t=>t.id!==saved.id);if(list(s).length<3)list(s).push(saved);else s.later.push(saved);}else{s.events=s.events.filter(e=>e.id!==saved.id);list(s).push(saved);}},'all'));}
      else P.set(s=>{const found=list(s).find(t=>t.id===item.id);if(found)found.text=v.text;},kind);
    }});
    document.querySelector('#editor .dialog-actions').prepend(P.button('Убрать',()=>{document.getElementById('editor').close();P.set(s=>{const a=list(s),i=a.findIndex(t=>t.id===item.id);if(i>=0)a.splice(i,1);},kind);P.toast('Дело убрано',()=>P.set(s=>{if(!list(s).some(t=>t.id===saved.id)){if(kind==='top'&&list(s).length>=3)s.later.push(saved);else list(s).push(saved);}},'all'));},'soft'));
  }
  function top() {
    const card = P.card('top', 'Топ-3', 'target'), list = E('div', 'top-list');
    const rows = Array.from({ length: 3 }, (_, i) => {
      const row = E('div', 'top-row'), button = check('Отметить приоритет', () => {
        const item = P.getDay().top[i]; if (!item) return;
        P.set(s => { const t = P.ensureDay(s).top[i]; t.done = !t.done; }, 'top'); sparkle(button);
      });
      const text = P.button('', () => { const item = P.getDay().top[i]; if(item) editTask(item,'top'); }, 'item-text');
      const form = E('form', 'top-form'), input = E('input'); input.placeholder = ['Что важнее всего?', 'Ещё одно важное дело', 'Третье – если хочется'][i]; input.setAttribute('aria-label', `Приоритет ${i + 1}`); form.append(input);
      form.addEventListener('submit', e => { e.preventDefault(); const value = input.value.trim(); if (!value) return; P.set(s => { if (P.ensureDay(s).top.length < 3) P.ensureDay(s).top.push({ id: P.uid(), text: value, done: false }); }, 'top'); input.value = ''; });
      row.append(button, text, form); list.append(row); return { row, button, text, form, input };
    });
    card.append(list); updates.top = () => {
      const items = P.getDay().top; hint(card, `${items.filter(t => t.done).length} / 3`);
      rows.forEach((row, i) => { const item = items[i]; row.text.hidden = !item; row.form.hidden = !!item; row.button.disabled = !item; row.button.setAttribute('aria-label', item ? `Отметить: ${item.text}` : `Приоритет ${i + 1} пока пуст`); row.text.textContent = item?.text || ''; checked(row.button, item?.done, row.row); });
    }; updates.top(); return card;
  }
  function removeEvent(item) {
    const event = P.state.events.find(e => e.id === item.id); if (!event) return;
    const date = P.eventDate(event,P.day), saved = P.clone(event), pos = P.state.events.indexOf(event);
    P.set(s => { if (event.repeat) { event.skipDates ||= []; if (!event.skipDates.includes(date)) event.skipDates.push(date); } else s.events = s.events.filter(e => e.id !== event.id); }, 'events');
    P.toast(event.repeat ? 'Повтор на этот день убран' : 'Дело убрано', () => P.set(s => { if (saved.repeat) { const e = s.events.find(e => e.id === saved.id); if (e) e.skipDates = e.skipDates.filter(d => d !== date); } else if (!s.events.some(e => e.id === saved.id)) s.events.splice(pos,0,saved); }, 'events'));
  }
  function editEvent(event) {
    const date = P.day,kind=E('select');kind.setAttribute('aria-label','Вид дела');for(const [id,title]of Object.entries(P.view.kinds())){const option=E('option','',title);option.value=id;kind.append(option);}kind.value=event.kind;
    P.dialog({ body:kind,title: event.repeat ? 'Повторяющееся дело' : 'Правка дела', fields: [
      { key: 'title', label: 'Название', value: event.title, required: true },
      { key: 'date', label: event.repeat ? 'Начало серии' : 'Дата', value: event.date, type: 'date', required: true },
      { key: 'start', label: 'Время · можно оставить пустым', value: event.start, type: 'time' },
      { key: 'dur', label: 'Сколько минут', value: String(event.dur), type: 'number', min: 1, max: 1440, required: true }
    ], onSave: value => P.set(s => { const found = s.events.find(e => e.id === event.id); if (found && !found.repeat && found.doneDates.includes(found.date)) found.doneDates=found.doneDates.map(d=>d===found.date?value.date:d); if (found) Object.assign(found, { kind:kind.value,title: value.title, date: value.date || date, start: value.start || null, dur: P.clamp(Number(value.dur) || 60, 1, 1440) }); }, 'events') });
    const actions = document.querySelector('#editor .dialog-actions');
    actions.prepend(P.button('Удалить', () => { document.getElementById('editor').close(); removeEvent(event); }, 'soft event-editor-delete'));
  }
  function plan() {
    const card = P.card('plan', 'План дня', 'calendar'), scroll = E('div', 'plan-scroll'); scroll.tabIndex = 0; scroll.setAttribute('aria-label', 'События дня');
    const more=P.button('',()=>{expandedPlans.add(P.day);updates.events();},'soft plan-more');scroll.append(more);
    const sections = ['Утро', 'День', 'Вечер', 'Ночь', 'Без времени'].map(title => { const section = E('section', 'plan-section'), label = E('h3', 'part-label', title), list = E('div', 'event-list'); section.append(label, list); scroll.append(section); return { section, list }; });
    const upcoming = E('section', 'plan-upcoming'), upcomingList = E('div', 'upcoming-list');
    upcoming.append(E('h3', 'part-label', 'Дальше'), upcomingList);
    const empty = E('div', 'plan-empty', 'Напиши дело как говоришь'); scroll.append(empty, upcoming);
    const nowLine = E('div', 'now-line'); nowLine.append(E('span'), E('b', '', 'сейчас'), E('span'));
    const form = E('form', 'quick-event'), input = E('input'); input.placeholder = 'Созвон завтра в 14'; input.setAttribute('aria-label', 'Добавить событие как говоришь');
    ['Позвонить маме завтра в 14','Спорт пн ср пт в 7:00','Купить подарки'].forEach(text => empty.append(P.button(text, () => { input.value = text; input.focus(); }, 'plan-example')));
    const add = P.iconButton('plus', 'Добавить в план'); add.type = 'submit'; form.append(input, add);
    const help = E('div', 'quick-label mono', 'НАПИШИ КАК ГОВОРИШЬ');
    form.addEventListener('submit', e => {
      e.preventDefault(); const raw = input.value.trim(); if (!raw) return;
      const p = P.parse(raw, P.now(), P.day), id = P.uid(); if (!p.title) { P.toast('Добавь название дела'); return; }
      P.set(s => { s.events.push({ id, title: p.title, date: p.date || P.day, start: p.start, dur: p.dur, repeat: p.repeat, doneDates: [], skipDates: [], kind: 'work' }); }, 'events'); input.value = '';
      P.toast(p.date && p.date !== P.day ? `В плане на ${P.date(p.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : 'Добавлено в план', () => P.set(s => { s.events = s.events.filter(e => e.id !== id); }, 'events'));
    });
    const jump=P.button('К привычкам',()=>document.querySelector('[data-card=habits]')?.scrollIntoView({block:'start'}),'soft plan-jump');jump.hidden=true;
    card.append(jump,scroll, help, form);
    const syncJump=()=>{if(!card.isConnected)return;const hide=!(innerWidth<=700&&card.getBoundingClientRect().height>innerHeight-150&&selected().includes('habits'));if(jump.hidden!==hide)jump.hidden=hide;};
    let jumpFrame=0;const jumpObserver=new ResizeObserver(()=>{if(!jumpFrame)jumpFrame=requestAnimationFrame(()=>{jumpFrame=0;syncJump();});});jumpObserver.observe(card);card.addEventListener('custom-dispose',()=>{jumpObserver.disconnect();cancelAnimationFrame(jumpFrame);},{once:true});
    const bucket = event => !event.start ? 4 : P.isNight(event) ? 3 : Number(event.start.slice(0, 2)) < 12 ? 0 : Number(event.start.slice(0, 2)) < 18 ? 1 : 2;
    updates.events = () => {
      const events = P.planEventsFor(P.day); hint(card, `${events.filter(e => e.doneDates?.includes(P.eventDate(e,P.day))).length} из ${events.length}`); empty.hidden = !!events.length; nowLine.remove();
      sections.forEach(({ section, list }, index) => {
        const visible=expandedPlans.has(P.day)?events:events.slice(0,8);more.hidden=events.length<=8||expandedPlans.has(P.day);more.textContent=`Показать ещё ${events.length-8}`;scroll.append(more);
        const items = visible.filter(e => bucket(e) === index); section.hidden = !items.length;
        listSync(list, items, item => {
          const row = E('div', 'event-row'), time = E('span', 'event-time'), body = E('div', 'event-body'), title = P.button('', () => { const e = P.state.events.find(e => e.id === item.id); if (e) P.editEvent ? P.editEvent(e.id,P.day) : editEvent(e); }, 'item-text event-title'), meta = E('span', 'event-meta'); body.append(title, meta);
          const button = check('Отметить дело', () => { const date = P.eventDate(item,P.day); P.set(s => { const e = s.events.find(e => e.id === item.id); if (!e) return; e.doneDates ||= []; e.doneDates = e.doneDates.includes(date) ? e.doneDates.filter(d => d !== date) : [...e.doneDates, date]; }, 'events'); sparkle(button); });
          const remove = P.iconButton('trash', 'Убрать из плана', () => removeEvent(item), 'event-delete'); row.append(time, body, remove, button); return row;
        }, (row, item) => { row.querySelector('.event-time').textContent = item.start || '···'; row.querySelector('.event-title').textContent = item.title; row.querySelector('.event-meta').textContent = `${item.dur} мин${item.repeat ? ' · ' + P.repeatLabel(item.repeat) : ''}`; const b = row.querySelector('.check-button'); b.setAttribute('aria-label', `Отметить: ${item.title}`); checked(b, item.doneDates?.includes(P.eventDate(item,P.day)), row); row.dataset.start = item.start || ''; row.classList.toggle('repeating', !!item.repeat); });
      });
      const nextEvents = events.length < 4 ? P.upcomingEvents(P.day) : [];
      upcoming.hidden = !nextEvents.length;
      listSync(upcomingList, nextEvents, item => P.button('', () => {
        P.day = item.day; P.screens.today.update('day');
        document.title = `${P.dayScore(P.day)}% · ${P.view.brand()}`;
      }, 'upcoming-event'), (row, item) => {
        const date = P.date(item.day);
        row.textContent = `${date.toLocaleDateString('ru-RU', {weekday:'short'})} ${date.getDate()} · ${item.event.start ? item.event.start + ' · ' : ''}${item.event.title}`;
      });
      if (P.day === P.today() && events.length) {
        const time = P.now().toTimeString().slice(0, 5), nowHour = P.now().getHours(), index = nowHour < P.dayStart() ? 3 : nowHour < 12 ? 0 : nowHour < 18 ? 1 : 2;
        const { section, list } = sections[index]; section.hidden = false;
        const next = [...list.children].find(r => P.dayMinutes(r.dataset.start) > P.dayMinutes(time)); list.insertBefore(nowLine, next || null); nowLine.querySelector('b').textContent = `${time} · сейчас`;
      }
    };
    updates.events(); return card;
  }
  function water() {
    const card = P.card('water', 'Вода', 'drop'), body = E('div', 'water-body');
    const glass = P.button('', () => change(1), 'glass', 'Добавить стакан воды'); glass.innerHTML = '<span class="glass-shine"></span><span class="water-level"><span class="wave"></span></span>';
    const content = E('div', 'water-content'), amount = E('div', 'amount'), number = E('strong', 'big-number'), goal = E('span', 'goal-label', '/ '+P.view.norm('water')); amount.append(number, goal);
    const drops = E('div', 'water-dots'); for (let i = 0; i < Math.min(20,P.view.norm('water')); i++) drops.append(E('i'));
    const controls = E('div', 'controls'), minus = P.iconButton('minus', 'Убрать стакан воды', () => change(-1)), plus = P.iconButton('plus', 'Добавить стакан воды', () => change(1), 'glow'); plus.id = 'water-plus'; controls.append(minus, plus);
    content.append(amount, drops, controls); body.append(glass, content); card.append(body);
    function change(amount) { P.set(s => { const d = P.ensureDay(s); d.water = P.clamp(d.water + amount, 0, P.limits.count); }, 'water'); }
    updates.water = () => { const value = P.getDay().water; P.count(number, value); glass.classList.toggle('empty', value === 0); glass.querySelector('.water-level').style.transform = `translateY(${100 - Math.min(value, P.view.norm('water')) / P.view.norm('water') * 91}%)`; [...drops.children].forEach((dot, i) => dot.classList.toggle('on', i < value)); minus.disabled = value <= 0; plus.disabled = value >= P.limits.count; hint(card, 'стаканы'); }; updates.water(); return card;
  }
  function sleep() {
    const card = P.card('sleep', 'Сон', 'moon'), body = E('div', 'sleep-value'), amount = E('div', 'amount'), num = E('strong', 'big-number'), unit = E('span', 'goal-label', 'ч'); amount.append(num, unit);
    const controls = E('div', 'controls'); controls.append(P.iconButton('minus', 'Уменьшить сон на полчаса', () => change(-.5)), P.iconButton('plus', 'Добавить полчаса сна', () => change(.5), 'glow')); body.append(amount, controls);
    const chart = E('div', 'sleep-chart'); const bars = Array.from({ length: 7 }, () => { const col = E('div', 'sleep-col'), space = E('div', 'sleep-bar-space'), bar = E('div', 'sleep-bar'), label = E('span'); space.append(bar); col.append(space, label); chart.append(col); return { col, bar, label }; });
    card.append(body, chart);
    function change(delta) { P.set(s => { const d = P.ensureDay(s); d.sleep = P.clamp((d.sleep ?? 0) + delta, 0, 24); }, 'sleep'); }
    updates.sleep = () => { const values = Array.from({ length: 7 }, (_, i) => ({ date: P.addDays(P.day, i - 6), value: P.getDay(P.addDays(P.day, i - 6)).sleep })); const known = values.filter(v => v.value !== null); hint(card, known.length ? `среднее ${(known.reduce((sum, v) => sum + v.value, 0) / known.length).toFixed(1).replace('.', ',')} ч` : 'твой ритм'); const missing = P.getDay().sleep === null;
      card.classList.toggle('sleep-empty', missing); unit.hidden = missing;
      if (num._frame) cancelAnimationFrame(num._frame);
      num.textContent = (P.getDay().sleep ?? 0).toFixed(1).replace('.', ',');
      if (missing) hint(card, `цель ${P.view.norm('sleep')} ч`); bars.forEach((b, i) => { b.bar.style.transform = `scaleY(${(values[i].value || 0) / Math.max(10, ...values.map(v => v.value || 0))})`; b.col.classList.toggle('current', i === 6); b.col.classList.toggle('unrecorded', values[i].value === null); b.label.textContent = ['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'][P.weekday(values[i].date)-1]; b.col.title = `${values[i].date}: ${values[i].value ?? 'не отмечено'} ч`; }); };
    updates.sleep(); return card;
  }
  function move() {
    const card = P.card('move', 'Движение', 'move', `цель ${P.view.norm('move')} мин`), body = E('div', 'move-body'), circle = ring(93, 'минут'), buttons = E('div', 'move-buttons');
    const add = amount => { const date = P.day; P.set(s => { P.ensureDay(s, date).move += amount; }, 'move'); P.toast(`Добавлено ${amount} минут`, () => P.set(s => { const d = P.ensureDay(s, date); d.move = Math.max(0, d.move - amount); }, 'move')); };
    const ten = P.button('+10', () => add(10), 'primary'); ten.id = 'move-plus-ten'; buttons.append(ten, P.button('+5', () => add(5), 'soft'), E('span', 'mono', ''));
    body.append(circle.wrap, buttons); card.append(body); updates.move = () => { const minutes = P.getDay().move; circle.set(minutes, minutes / P.view.norm('move')); buttons.querySelector('.mono').textContent = minutes >= P.view.norm('move') ? 'цель закрыта' : `ещё ${P.view.norm('move') - minutes} ${P.plural(P.view.norm('move')-minutes,['минута','минуты','минут'])}`; }; updates.move(); return card;
  }
  function habits() {
    const card = P.card('habits', 'Привычки', 'habit'), list = E('div', 'habit-list'), suggestions = E('div','habit-suggestions'), form = E('form','habit-add'), input = E('input');
    let adding = false;
    const toggle = P.iconButton('plus','Своя привычка',()=>{adding=!adding;updates.habits();if(adding)input.focus();});
    card.querySelector('.card-head').append(toggle);
    const add = title => { if (!title.trim()) return; adding=false; P.set(s => { if (!s.habits.some(h => h.title === title.trim())) s.habits.push({id:P.uid(),title:title.trim()}); },'habits'); };
    P.view.habitPresets().forEach(title => suggestions.append(P.button(title,()=>add(title),'chip')));
    input.placeholder = '+ своя привычка'; input.setAttribute('aria-label','Своя привычка'); const submit = P.iconButton('plus','Добавить привычку'); submit.type='submit'; form.append(input,submit);
    form.addEventListener('submit',e=>{e.preventDefault();add(input.value);input.value='';});card.append(list,suggestions,form);
    updates.habits = () => {
      hint(card, `${P.state.habits.filter(h => P.getDay().habits[h.id]).length} / ${P.state.habits.length}`);
      listSync(list, P.state.habits, item => {
        const row = E('div', 'habit-row'), b = check(`Отметить: ${item.title}`, () => { P.set(s => { const d = P.ensureDay(s); d.habits[item.id] = !d.habits[item.id]; }, 'habits'); sparkle(b); }), title = E('span', 'item-text'), dots = E('div', 'week-dots'), streak = E('span', 'habit-streak mono');
        for (let i = 0; i < 7; i++) dots.append(E('i')); row.append(b, title, dots, streak); row.addEventListener('click',e=>{if(!e.target.closest('button'))b.click();}); return row;
      }, (row, item) => { row.querySelector('.item-text').textContent = item.title; checked(row.querySelector('button'), P.getDay().habits[item.id], row); P.week(P.day).forEach((date, i) => { const dot = row.querySelector('.week-dots').children[i]; dot.classList.toggle('on', !!P.getDay(date).habits[item.id]); dot.classList.toggle('today-dot', date === P.day); dot.title = `${date}${P.getDay(date).habits[item.id] ? ' · сделано' : ''}`; }); row.querySelector('.habit-streak').textContent = `${P.habitStreak(item.id)} д`; });
      const count = P.state.habits.length;
      suggestions.hidden = count >= 3;
      [...suggestions.children].forEach(b=>b.hidden=P.state.habits.some(h=>h.title===b.textContent));
      form.hidden = count >= 3 && !adding; toggle.hidden = count < 3; toggle.setAttribute('aria-expanded',String(!form.hidden));
    }; updates.habits(); return card;
  }
  function book() {
    const card = P.card('book', 'Книга', 'book'), title = P.button('', () => P.dialog({ title: 'Твоя книга', fields: [{ key: 'title', label: 'Название', value: P.state.book.title, required: true }, { key: 'target', label: 'Всего страниц', value: String(P.state.book.target), type: 'number', min: 1, max: 100000, required: true }], onSave: value => P.set(s => { s.book.title = value.title; s.book.target = Math.max(1, Number(value.target)); }, 'book') }), 'book-title');
    const amount = E('div', 'book-amount'), number = E('strong', 'big-number'), total = E('span', 'book-total'); amount.append(number, total);
    const bar = progress(), controls = E('div', 'controls'); const minus = P.iconButton('minus', 'Убрать страницу, прочитанную сегодня', () => change(-1)); controls.append(minus, P.button('+1', () => change(1), 'icon-button glow', 'Прочитать одну страницу'), P.button('+5', () => change(5), 'icon-button', 'Прочитать пять страниц')); const today = E('span', 'book-today mono'); controls.append(today);
    card.append(title, amount, bar.bar, controls);
    function change(delta) { P.set(s => { const d = P.ensureDay(s), actual = delta < 0 ? -Math.min(d.pages, s.book.total, 1) : delta; s.book.total = Math.max(0, s.book.total + actual); d.pages = Math.max(0, d.pages + actual); s.goals.filter(g=>g.link==='book').forEach(g=>g.now=s.book.total); }, ['book','goal']); }
    updates.book = () => { const b = P.state.book; title.textContent = b.title || 'Выбери книгу'; P.count(number, b.total); total.textContent = `/ ${b.target} ${b.unit}`; today.textContent = `+${P.getDay().pages} сегодня`; bar.set(b.total / b.target); minus.disabled = !P.getDay().pages; }; updates.book(); return card;
  }
  function feeling() {
    const card = P.card('feeling', 'Как ты', 'face');
    const groups = [['mood', 'Настроение', ['Дно','Так себе','Норм','Хорошо','Огонь']], ['energy','Заряд',['Ноль','Мало','Средне','Много','Полный']]].map(([key,title,labels]) => {
      const section = E('div', 'feeling-section'), label = E('div', 'feeling-label', title), choices = E('div', 'feeling-choices');
      labels.forEach((name, i) => {
        const b = P.button('', () => P.set(s => { P.ensureDay(s)[key] = i + 1; }, 'feeling'), 'feeling-choice', `${title}: ${name}`), bars = E('span', 'level-bars');
        for (let j = 0; j < 5; j++) { const bar = E('i'); bar.style.height = `${5 + j * 3}px`; if (j <= i) bar.className = 'lit'; bars.append(bar); }
        b.append(bars, E('span', '', name)); choices.append(b);
      }); section.append(label, choices); card.append(section); return { key, choices };
    });
    updates.feeling = () => groups.forEach(g => [...g.choices.children].forEach((b, i) => b.setAttribute('aria-pressed', String(P.getDay()[g.key] === i + 1)))); updates.feeling(); return card;
  }
  function streaks() {
    const card = P.card('streaks', 'Дней подряд', 'flame'), list = E('div', 'streak-list');
    const form = E('form', 'streak-add'), input = E('input');
    input.placeholder = '+ своя серия'; input.setAttribute('aria-label', 'Своя серия'); input.required = true;
    const add = P.iconButton('plus', 'Добавить свою серию'); add.type = 'submit'; form.append(input, add);
    form.addEventListener('submit', event => {
      event.preventDefault(); const title = input.value.trim(); if (!title) return;
      P.set(s => s.streaks.push({id:P.uid(), title, start:P.day, best:0}), 'streaks'); input.value = '';
    }); card.append(list, form);
    updates.streaks = () => {
      listSync(list, P.state.streaks, item => {
        const row = E('div', 'streak-row'), number = E('strong', 'big-number'), body = E('div', 'streak-body'), title = E('span', 'streak-title'), detail = E('span', 'mono'), bar = progress(); body.append(title, detail, bar.bar); row._bar = bar;
        const reset = P.iconButton('habit', 'Сбросить серию', () => {
          const entry = P.state.streaks.find(s => s.id === item.id); if (!entry) return;
          P.dialog({ title: `Начать серию «${entry.title}» заново?`, accept: 'Начать заново', onSave: () => { const previous = { start: entry.start, best: entry.best }; P.set(s => { const e = s.streaks.find(x => x.id === item.id); e.best = Math.max(e.best, Math.max(0, P.daysBetween(e.start, P.day) + 1)); e.start = P.day; }, 'streaks'); P.toast('Новый старт · сегодня первый день', () => P.set(s => { const e = s.streaks.find(x => x.id === item.id); if (e) Object.assign(e, previous); }, 'streaks')); } });
        }); row.append(number, body, reset); return row;
      }, (row, item) => { const days = Math.max(0, P.daysBetween(item.start, P.day) + 1), next = [3,7,14,30,60,90,180,365].find(n => n > days) || (Math.floor(days / 365) + 1) * 365; P.count(row.querySelector('strong'), days); row.querySelector('.streak-title').textContent = item.title; row.querySelector('.mono').textContent = `${P.plural(days, ['день','дня','дней'])} · дальше ${next}`; row._bar.set(days / next); });
      form.hidden = P.state.streaks.length > 1;
      if (!P.state.streaks.length) list.textContent = 'У каждого большого пути есть первый день';
    }; updates.streaks(); return card;
  }
  function win() {
    const card = P.card('win', 'Победа дня', 'pen'), input = E('input', 'win-input'), who = E('input', 'win-who'), recent = E('div', 'recent-wins');
    input.placeholder = 'Какая сегодня победа'; input.setAttribute('aria-label', 'Какая сегодня победа'); who.placeholder = 'С кем отметишь'; who.setAttribute('aria-label', 'С кем отметишь');
    input.addEventListener('input', () => P.set(s => { P.ensureDay(s).win = input.value; }, 'win-input')); who.addEventListener('input', () => P.set(s => { P.ensureDay(s).winWho = who.value; }, 'win-input')); card.append(input, who, recent);
    updates.win = () => {
      if (document.activeElement !== input) input.value = P.getDay().win; if (document.activeElement !== who) who.value = P.getDay().winWho;
      recent.replaceChildren(); const prev = Object.entries(P.state.days).filter(([date, d]) => date < P.day && d.win).sort((a,b) => b[0].localeCompare(a[0])).slice(0,2);
      for (const [date, d] of prev) { const row = E('div', 'recent-win'); row.append(E('span', 'mono', P.date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}).replace('.', '')), E('span', '', d.win)); recent.append(row); }
      if (!prev.length) recent.append(E('span', 'muted', 'Пока пусто, запиши первую'));
    }; updates.win(); return card;
  }
  function word() {
    const card = P.card('word', 'Слово года', 'sun', '2027'), word = E('div', 'year-word'), note = P.button('', () => P.dialog({title:'Что это слово значит для тебя',fields:[{key:'note',label:'Твой смысл',value:P.state.profile.wordNote || ''}],onSave:v=>P.set(s=>s.profile.wordNote=v.note,'word')}), 'word-note'), month = E('div', 'month-next'), label = E('span', 'mono'), row = E('div', 'month-item'), button = check('Отметить ближайший пункт месяца', () => {
      const next = nearestMonth(); if (!next?.item) return; P.set(s => { const item = s.months[next.key].items.find(i => i.id === next.item.id); item.done = !item.done; }, 'word'); sparkle(button);
    }), title = P.button('',()=>P.navigate('year'),'item-text'); row.append(button, title); month.append(label, row); card.append(word, note, month);
    function nearestMonth() { const key = Object.keys(P.state.months).filter(key => key >= P.day.slice(0,7)).sort()[0]; if (!key) return null; const items = P.state.months[key].items || []; return {key,item:items.find(i=>!i.done) || items.at(-1)}; }
    updates.word = () => { word.textContent = (P.state.profile.word || 'ТВОЙ ГОД').toUpperCase(); note.textContent = P.state.profile.wordNote || 'Что это слово значит для тебя →'; const next = nearestMonth(); label.textContent = next ? P.date(next.key + '-01').toLocaleDateString('ru-RU',{month:'long'}).toUpperCase() : 'ОДИН МАЛЕНЬКИЙ ШАГ'; const monthKey = P.day < '2027-01-01' ? '2027-01' : P.day > '2027-12-31' ? '2027-12' : P.day.slice(0,7); title.textContent = next?.item?.text || 'План на '+P.date(monthKey+'-01').toLocaleDateString('ru-RU',{month:'long'})+' →'; button.hidden = !next?.item; checked(button, next?.item?.done, row); }; updates.word(); return card;
  }
  function later() {
    const card = P.card('later', 'Потом', 'later'), list = E('div', 'later-list'); list.tabIndex = 0; list.setAttribute('aria-label','Отложенные дела'); card.append(list);
    updates.later = () => {
      hint(card, `${P.state.later.filter(i=>!i.done).length} ждут`);
      listSync(list, P.state.later, item => {
        const row = E('div', 'later-row'), b = check(`Отметить: ${item.text}`, () => { P.set(s => { const t = s.later.find(t => t.id === item.id); if(t) t.done = !t.done; }, 'later'); sparkle(b); }), text = P.button('',()=>editTask(item,'later'),'item-text'), plan = P.iconButton('calendar', 'В план на сегодня', () => {
          const current = P.state.later.find(i=>i.id===item.id); if(!current) return;
          const date = P.day, saved = P.clone(current), index = P.state.later.indexOf(current), id=P.uid();
          P.set(s => { s.later=s.later.filter(i=>i.id!==item.id); s.events.push({id,title:saved.text,date,start:null,dur:30,repeat:null,doneDates:[],skipDates:[],kind:'work'}); }, ['later','events']);
          P.toast('Теперь в плане дня',()=>P.set(s=>{s.events=s.events.filter(e=>e.id!==id); if(!s.later.some(i=>i.id===saved.id))s.later.splice(index,0,saved);},['later','events']));
        },'later-plan'); row.append(b,text,plan); return row;
      },(row,item)=>{row.querySelector('.item-text').textContent=item.text;checked(row.querySelector('button'),item.done,row);});
      if(!P.state.later.length) list.textContent='Не всё нужно делать сегодня\nЗдесь мысли могут подождать';
    };updates.later();return card;
  }

  let goalIndex = 0;
  function goal() {
    const card=P.card('goal','Главная цель','target'), title=P.button('',()=>P.navigate('year'),'today-goal-title'), amount=E('div','today-goal-amount'), now=E('strong','big-number'), target=E('span'), unit=E('div','mono'), bar=progress(), controls=E('div','controls'), pager=E('span','mono'), empty=E('div','goal-empty');
    amount.append(now,target,unit); empty.append(E('p','','Поставь цель на год'),P.button('Открыть 2027',()=>P.navigate('year'),'soft'));
    const current=()=>P.state.goals[goalIndex];
    const change=direction=>{const g=current();if(!g)return;P.set(s=>{const item=s.goals.find(x=>x.id===g.id);item.now=Math.max(0,Number((item.now+direction*P.goalStep(item)).toPrecision(12)));if(item.link==='book')s.book.total=item.now;},['goal','book']);};
    const minus=P.iconButton('minus','Уменьшить цель на шаг',()=>change(-1)),plus=P.button('',()=>change(1),'soft glow');
    const previous=P.iconButton('left','Предыдущая цель',()=>{goalIndex=(goalIndex-1+P.state.goals.length)%P.state.goals.length;updates.goal();}),next=P.iconButton('right','Следующая цель',()=>{goalIndex=(goalIndex+1)%P.state.goals.length;updates.goal();});
    const pagination=E('div','goal-pagination');pagination.append(previous,pager,next);controls.append(minus,plus,pagination);card.append(title,amount,bar.bar,controls,empty);
    updates.goal=()=>{goalIndex=Math.min(goalIndex,Math.max(0,P.state.goals.length-1));const g=current();[title,amount,unit,bar.bar,controls].forEach(n=>n.hidden=!g);empty.hidden=!!g;if(!g)return;title.textContent=g.title;now.textContent=g.now.toLocaleString('ru-RU');target.textContent='/ '+g.target.toLocaleString('ru-RU');unit.textContent=g.unit;bar.set((g.now-g.start)/(g.target-g.start||1));plus.textContent='+'+P.goalStep(g).toLocaleString('ru-RU');minus.disabled=g.now<=0;pager.textContent=`${goalIndex+1} из ${P.state.goals.length}`;[previous,pager,next].forEach(n=>n.hidden=P.state.goals.length<2);card.querySelector(':scope>.art')?.remove();P.decor?.refresh();};updates.goal();return card;
  }
  const catalog = P.cardCatalog = [
    ['hero','Твой день','Дата и сколько дня прошло','star'],['brain','Выгрузи из головы','Разложить мысли по местам','chat'],['top','Топ-3','Три главных дела дня','target'],['plan','План дня','Дела и встречи по времени','book'],
    ['habits','Привычки','Маленькие ежедневные шаги','star'],['goal','Главная цель','Продвижение к цели года','target'],['water','Вода','Сколько стаканов за день','drop'],['sleep','Сон','Сколько часов удалось поспать','moon'],['move','Движение','Минуты активности','dumbbell'],['book','Книга','Прочитанные страницы','book'],['feeling','Как ты','Настроение и заряд','heart'],['later','Потом','Дела, которые могут подождать','box'],['streaks','Дней подряд','Твои непрерывные серии','medal'],['win','Победа дня','Что сегодня получилось','cup'],['word','Слово года','Твой ориентир на год','rocket']
  ];
  const oldCards=['hero','brain','top','plan','water','sleep','move','habits','book','feeling','later','streaks','win','word'];
  function cardsPanel() {
    return P.cardsPanel();
  }
  const factories={hero,brain,top,plan,water,sleep,move,habits,book,feeling,later,streaks,win,word,goal};
  const selected=()=>{const set=new Set([...P.view.cards(),'hero','plan']);const order=P.view.order().filter(id=>set.has(id));if(P.state.later.length&&!set.has('later')){set.add('later');const ids=catalog.map(c=>c[0]),before=ids.slice(0,ids.indexOf('later'));/* «Потом» появляется сама: место – по каталогу, а не отдельной строкой внизу */let at=order.length;while(at>0&&!before.includes(order[at-1]))at--;order.splice(at||order.length,0,'later');}return [...new Set([...order,...set])].filter(id=>set.has(id)&&(factories[id]||P.view.customCards().some(c=>c.id===id)));};
  function arrange(grid) {
    if(!P.state.profile.cards&&!P.state.profile.view?.cardOrder)return;
    const ids=selected(),normal=[...catalog.map(c=>c[0]),...P.view.customCards().map(c=>c.id)].filter(id=>ids.includes(id));
    if(ids.join(',')!==normal.join(',')||ids.some(id=>!factories[id])){arrangeOrdered(grid);return;}
    const cards=[...grid.querySelectorAll('.card')],topRow=E('div','today-top'),lower=E('div','today-lower'),side=E('div','today-side');
    cards.filter(c=>['hero','brain','top'].includes(c.dataset.card)).forEach(c=>topRow.append(c));
    cards.filter(c=>!['hero','brain','top','plan'].includes(c.dataset.card)).forEach(c=>side.append(c));
    lower.append(cards.find(c=>c.dataset.card==='plan'));if(side.children.length)lower.append(side);grid.append(topRow,lower);
    grid.classList.add('today-custom');grid.classList.toggle('today-dense',cards.length>11);grid.classList.toggle('today-medium',cards.length>=10&&cards.length<=11);
    // Balanced rows: every available slot grows, even with an odd number of cards.
    let bottom;
    if(cards.length>11){bottom=E('div','today-bottom');const items=[...side.children];items.slice(6).forEach(c=>bottom.append(c));grid.append(bottom);}
    if(cards.length<=8 && side.querySelector('.card-word')) {
      grid.classList.add('today-short');
      const wordCard=side.querySelector('.card-word');wordCard.remove();
      if(side.children.length){const row=E('div','today-side-row');row.append(...side.children);side.append(row);}
      const wordRow=E('div','today-side-row today-word-row');wordRow.append(wordCard);side.append(wordRow);return;
    }
    const count=side.children.length,columns=cards.length>11?3:count>=6?3:count>1?2:1,rows=Math.ceil(count/columns);
    if(rows>=3&&cards.length<=11)grid.classList.add('today-medium');
    for(let i=0;i<rows;i++){const row=E('div','today-side-row'),remaining=count-i*columns,n=i===rows-1?remaining:columns;for(let j=0;j<n;j++)row.append(side.firstElementChild);side.append(row);}
  }
  // Keep the packing decision independent of viewport height: rows may grow,
  // but must never sacrifice another card's content to fit the screen.
  P.todaySideRows=(items,total,wide)=>{
    const rows=[];let batch=[];
    if(total<=8){
      const regular=items.filter(item=>!wide(item));
      for(let i=0;i<regular.length;i+=3)rows.push(regular.slice(i,i+3));
      items.filter(wide).forEach(item=>rows.push([item]));return rows;
    }
    const columns=total>=9&&total<=11?3:items.length>=6?3:2;
    const flush=()=>{if(batch.length){rows.push(batch);batch=[];}};
    for(const item of items){
      if((total<=8||total>11)&&wide(item)){flush();rows.push([item]);}
      else{batch.push(item);if(batch.length===columns)flush();}
    }
    flush();return rows;
  };
  // The header / left plan frame also handles a deliberate order. Only sets
  // containing custom cards opt into the new sizing; built-in coordinates stay intact.
  function arrangeOrdered(grid){
    const cards=[...grid.children],topRow=E('div','today-top'),lower=E('div','today-lower'),side=E('div','today-side');
    const own=cards.some(c=>!factories[c.dataset.card]);
    const wide=c=>c.dataset.card==='word'||P.view.customCards().some(x=>x.id===c.dataset.card&&x.vid==='spisok');
    const main=cards.find(c=>c.dataset.card==='plan'),others=cards.filter(c=>c!==main),header=others.filter(c=>!wide(c)).slice(0,3);
    header.forEach((c,i)=>{c.style.setProperty('--slot',header.length===3?[4,5,3][i]:12/header.length);topRow.append(c);});
    const remaining=others.filter(c=>!header.includes(c));
    const isWide=own&&cards.length<=8?c=>c.dataset.card==='word':wide;
    // Reordered built-in sets keep their previous wide rows as well.
    let rows=P.todaySideRows(remaining,own?cards.length:12,isWide);
    // Four rows do not fit one screen: pack by three instead of squeezing cards.
    if(!own&&rows.length>3)rows=P.todaySideRows(remaining,10,()=>false);
    for(const items of rows){
      const row=E('div','today-side-row');
      if(items.length===1&&isWide(items[0])&&(!own||cards.length<=8||cards.length>11))row.classList.add('today-wide-row');
      row.append(...items);side.append(row);
    }
    lower.append(main);if(side.children.length)lower.append(side);grid.append(topRow,lower);
    grid.classList.add('today-custom','today-reordered');
    grid.classList.toggle('today-own',own);
    grid.classList.toggle('today-own-medium',own&&cards.length>=9&&cards.length<=11);
    grid.classList.toggle('today-short',cards.length<=8);
    grid.classList.toggle('today-medium',cards.length>=10&&cards.length<=11);
    grid.classList.toggle('today-many',cards.length>11);
  }
  function drawCards(grid) {
    const nodes=selected().map((id,i)=>{let card=cardCache.get(id);if(!card){if(factories[id])card=factories[id]();else{const custom=P.custom.render(P.view.customCards().find(c=>c.id===id));card=custom.card;updates[id]=custom.update;}cardCache.set(id,card);}card.style.setProperty('--order',i);return card;});
    grid.replaceChildren(...nodes);grid.className='today-grid';arrange(grid);requestAnimationFrame(()=>{if(grid.isConnected)grid.style.setProperty('--grid-top',`${grid.getBoundingClientRect().top+window.scrollY-document.querySelector('.app-header').offsetHeight+94}px`);});
  }
  P.screens.today = {
    title: 'Сегодня', icon: 'sun',
    render(root) {
      const banners=E('div','today-banners');P.view.banner(banners);P.god?.banner(banners);root.append(banners);
      updates={}; cardCache=new Map();const grid=E('div','today-grid');drawCards(grid);root.append(grid);bannerObserver?.disconnect();let bannerFrame=0;bannerObserver=new ResizeObserver(()=>{if(!bannerFrame)bannerFrame=requestAnimationFrame(()=>{bannerFrame=0;if(!grid.isConnected)return;const shown=!!banners.children.length;if(grid.classList.contains('today-with-banners')!==shown)grid.classList.toggle('today-with-banners',shown);const value=`${grid.getBoundingClientRect().top+window.scrollY-document.querySelector('.app-header').offsetHeight+94}px`;if(grid.style.getPropertyValue('--grid-top')!==value)grid.style.setProperty('--grid-top',value);});});bannerObserver.observe(banners);
      let toggle=document.getElementById('cards-toggle');if(!toggle){toggle=P.button('',cardsPanel,'soft cards-toggle');toggle.id='cards-toggle';toggle.setAttribute('aria-label','Карточки');toggle.append(P.icon('grid'),E('span','','Карточки'));document.getElementById('theme-toggle').before(toggle);}toggle.hidden=false;

    },
    update(what) {
      if(!document.querySelector('.today-grid'))return;
      if(what==='view'){P.view.applyColor();cardCache.forEach(card=>card.dispatchEvent(new Event('custom-dispose')));cardCache.clear();updates={};drawCards(document.querySelector('.today-grid'));P.decor?.refresh();return;}
      if(what==='custom'){for(const c of P.view.customCards())updates[c.id]?.();updates.hero?.();return;}
      if(what==='cards'||(selected().length!==document.querySelectorAll('.today-grid .card').length)){drawCards(document.querySelector('.today-grid'));Object.values(updates).forEach(fn=>fn());P.decor?.refresh();return;}
      if(what==='theme'||what==='decor'||what==='win-input'||what==='setup')return;
      if(what==='all'||what==='day'){Object.values(updates).forEach(fn=>fn());return;}
      if(what==='clock'){updates.hero?.();updates.events?.();return;}
      for(const key of (Array.isArray(what)?what:[what])) updates[key]?.();
      updates.hero?.();
    },
    destroy(){ cardCache.forEach(card=>card.dispatchEvent(new Event('custom-dispose')));bannerObserver?.disconnect(); if(recognition){recognition.abort();recognition=null;} }
  };
})();
