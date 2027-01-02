/* Shared contract. This module is also directly testable in Node. */
(function (global) {
  'use strict';
  const PL = global.PL = { screens: {}, state: null, screen: 'today' };
  const pad = n => String(n).padStart(2, '0');
  PL.dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  PL.date = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  PL.addDays = (key, n) => { const d = PL.date(key); d.setDate(d.getDate() + n); return PL.dateKey(d); };
  PL.weekday = key => PL.date(key).getDay() || 7;
  PL.daysBetween = (a, b) => { const utc = k => { const d = PL.date(k); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }; return Math.round((utc(b) - utc(a)) / 86400000); };
  PL.week = key => Array.from({ length: 7 }, (_, i) => PL.addDays(key, i + 1 - PL.weekday(key)));
  PL.uid = () => global.crypto?.randomUUID?.() || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  PL.plural = (n, words) => n % 100 >= 11 && n % 100 <= 14 ? words[2] : n % 10 === 1 ? words[0] : n % 10 >= 2 && n % 10 <= 4 ? words[1] : words[2];
  PL.clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  PL.clone = x => JSON.parse(JSON.stringify(x));
  PL.themes = { zhar: 'Жар', noch: 'Ночь', yantar: 'Янтарь', led: 'Лёд', neon: 'Неон', svoya: 'Своя' };
  // Generous on purpose: everything one browser can store must still open as a copy.
  PL.limits = { file: 25 * 1024 * 1024, depth: 20, nodes: 1000000, list: 20000, days: 4000, small: 500, text: 100000, note: 2000000, count: 1000000 };
  PL.defaultDay = () => ({ top: [], water: 0, sleep: null, move: 0, mood: null, energy: null, win: '', winWho: '', habits: {}, pages: 0, charge: '' });
  PL.getDay = (date = PL.day) => ({ ...PL.defaultDay(), ...PL.state.days[date] });
  PL.ensureDay = (s, date = PL.day) => s.days[date] ||= PL.defaultDay();
  PL.eventsFor = date => PL.state.events.filter(e => {
    if ((e.skipDates || []).includes(date)) return false;
    if (!e.repeat) return e.date === date;
    return date >= e.date && (!e.repeat.until || date <= e.repeat.until) && e.repeat.days.includes(PL.weekday(date));
  }).sort((a, b) => (a.start || '99:99').localeCompare(b.start || '99:99'));
  PL.dayStart = () => PL.state?.profile.dayStart ?? PL.view?.dayStart() ?? 5;
  PL.plannerDate = now => PL.addDays(PL.dateKey(now), now.getHours() < PL.dayStart() ? -1 : 0);
  PL.dayMinutes = time => { const [h,m] = time.split(':').map(Number); return (h * 60 + m - PL.dayStart() * 60 + 1440) % 1440; };
  PL.isNight = event => !!event.start && Number(event.start.slice(0,2)) < PL.dayStart();
  // Events retain civil dates for calendar screens, repeats, completion and skip records.
  PL.eventDate = (event, day) => PL.isNight(event) ? PL.addDays(day, 1) : day;
  PL.planEventsFor = day => [...PL.eventsFor(day).filter(e => !PL.isNight(e)), ...PL.eventsFor(PL.addDays(day,1)).filter(PL.isNight)]
    .sort((a,b) => (a.start ? PL.dayMinutes(a.start) : 1440) - (b.start ? PL.dayMinutes(b.start) : 1440));
  PL.repeatLabel = repeat => {
    const days = [...new Set(repeat?.days || [])].sort((a,b) => a-b);
    if (days.length === 7) return 'каждый день';
    if (days.join(',') === '1,2,3,4,5') return 'по будням';
    return days.map(d => ['пн','вт','ср','чт','пт','сб','вс'][d-1]).join(', ');
  };
  PL.upcomingEvents = (day, limit = 4) => {
    const result = [];
    for (const event of PL.state.events) {
      if (new Set(event.repeat?.days).size === 7) continue;
      const shift = PL.isNight(event) ? 1 : 0;
      const first = PL.addDays(day, 1 + shift);
      let date = event.date > first ? event.date : first, found = 0;
      // One candidate per civil day; skipped repeats extend the search, not its result.
      const span = event.repeat ? 7 * (limit + (event.skipDates?.length || 0) + 1) : 1;
      for (let i = 0; i < span && found < limit; i++, date = PL.addDays(date,1)) {
        if (event.repeat?.until && date > event.repeat.until) break;
        const occurs = event.repeat ? event.repeat.days.includes(PL.weekday(date)) : date === event.date;
        if (!occurs || event.skipDates?.includes(date)) continue;
        result.push({ id: `${event.id}:${date}`, event, day: PL.addDays(date,-shift) }); found++;
      }
    }
    return result.sort((a,b) => a.day.localeCompare(b.day) ||
      (a.event.start ? PL.dayMinutes(a.event.start) : 1440) - (b.event.start ? PL.dayMinutes(b.event.start) : 1440)).slice(0,limit);
  };
  PL.dayProgress = (day, now = PL.now()) => {
    const begin = PL.date(day), end = PL.date(PL.addDays(day,1));
    begin.setHours(PL.dayStart(),0,0,0); end.setHours(PL.dayStart(),0,0,0);
    return PL.clamp((now - begin) / (end - begin),0,1);
  };
  PL.dayScore = date => {
    const d = PL.getDay(date), events = PL.planEventsFor(date), habits = PL.state.habits;
    const custom = PL.custom?.score(date) || {total:0,done:0};
    const total = d.top.length + events.length + habits.length + 2 + custom.total;
    const done = d.top.filter(t => t.done).length + events.filter(e => (e.doneDates || []).includes(PL.eventDate(e,date))).length + habits.filter(h => d.habits[h.id]).length + Math.min(d.water / (PL.view?.norm('water') || 8), 1) + Math.min(d.move / (PL.view?.norm('move') || 30), 1) + custom.done;
    return Math.round(100 * done / total);
  };
  PL.habitStreak = (id, date = PL.day) => {
    let n = 0, cursor = date;
    if (!PL.getDay(cursor).habits[id]) cursor = PL.addDays(cursor, -1);
    while (PL.getDay(cursor).habits[id] && n < 10000) { n++; cursor = PL.addDays(cursor, -1); }
    return n;
  };
  PL.startCards = ['hero','brain','top','plan','habits','goal','word'];
  PL.cardIds = ['hero','brain','top','plan','water','sleep','move','habits','book','feeling','later','streaks','win','word','goal'];
  PL.goalPresets = [
    {title:'Спорт',unit:'тренировок',target:150}, {title:'Книги',unit:'книги',target:24},
    {title:'Накопить',unit:'тыс. ₽',target:300}, {title:'Доход в месяц',unit:'тыс. ₽',target:200},
    {title:'Английский',unit:'уроков',target:200}, {title:'Подписчики',unit:'человек',target:10000}
  ];
  PL.goalStep = goal => {
    const span = Math.abs(Number(goal.target) - Number(goal.start || 0));
    const step = span > 0 && Number.isFinite(span) ? 10 ** Math.floor(Math.log10(span / 20)) : 1;
    const integers = [goal.target, goal.start ?? 0, goal.now ?? 0].every(n => Number.isInteger(Number(n)));
    return integers && !/млн|млрд/i.test(goal.unit || '') ? Math.max(1, step) : step;
  };
  // A message meant for the person, unlike technical parse errors.
  const plain = text => Object.assign(new Error(text), { plain: true });
  // Iterative, so a file nested a million levels deep cannot overflow the stack.
  PL.checkShape = (raw, limits = {}) => {
    const { nodes = Infinity, list = Infinity, note = Infinity } = limits, stack = [[raw, 0]]; let count = 0;
    while (stack.length) {
      const [value, depth] = stack.pop();
      if (++count > nodes || typeof value === 'string' && value.length > note) throw plain('В файле слишком много данных · это не похоже на копию планера');
      if (!value || typeof value !== 'object') continue;
      if (depth > PL.limits.depth) throw new TypeError('Invalid planner state: too deep');
      const entries = Object.entries(value);
      if (entries.length > list) throw plain('В файле слишком много данных · это не похоже на копию планера');
      for (const [key, item] of entries) {
        // Ids become object keys: names of built-in object members would read as data.
        if (['__proto__', 'prototype', 'constructor'].includes(key) || key === 'id' && typeof item === 'string' && item in Object.prototype) throw new TypeError('Invalid planner state: forbidden name');
        stack.push([item, depth + 1]);
      }
    }
    return raw;
  };
  // A card or theme that was removed from the code must not make all records unreadable.
  PL.soften = raw => {
    const profile = raw?.profile;
    if (profile && typeof profile === 'object') {
      if (Array.isArray(profile.cards)) profile.cards = [...new Set(profile.cards.filter(id => (PL.view ? typeof id === 'string' && /^[a-z0-9-]{1,40}$/i.test(id) && !(id in Object.prototype) : PL.cardIds.includes(id))))];
      if (typeof profile.theme === 'string' && !Object.hasOwn(PL.themes, profile.theme)) profile.theme = 'zhar';
      PL.view?.softenProfile(profile);
    }
    return raw;
  };
  // The only way text from storage becomes a state. Throws on damage.
  PL.readState = text => PL.normalizeState(PL.soften(PL.checkShape(JSON.parse(text))));
  PL.hasRecords = s => !!(s && (Object.values(s.days).some(d => JSON.stringify({ ...PL.defaultDay(), ...d }) !== JSON.stringify(PL.defaultDay())) ||
    ['later','events','habits','streaks','goals','notes'].some(k => s[k].length) || Object.values(s.months).some(m => m.title || m.items.length) || Object.values(s.wheel).some(w => Object.keys(w).length) ||
    s.book.title || s.book.total || s.profile.setup !== false && (s.profile.name || s.profile.word || s.profile.wordNote)));
  PL.backup = {
    label() {
      const date = PL.state?.profile.lastCopy;
      if (!date) return 'Копии ещё нет';
      const days = Math.max(0, PL.daysBetween(date, PL.today()));
      return days === 0 ? 'Копия сегодня' : `Копия ${days} ${PL.plural(days, ['день','дня','дней'])} назад`;
    },
    validate(raw) {
      const required = ['version','profile','days','later','events','habits','streaks','book','goals','months','notes','spheres','wheel'];
      if (!raw || typeof raw !== 'object' || required.some(k => !Object.hasOwn(raw,k))) throw new Error('Неполная копия планера');
      PL.checkShape(raw, PL.limits);
      if (typeof raw.version === 'number' && raw.version > 1) throw plain('Эта копия из более новой версии планера · открой её там');
      const state = PL.normalizeState(PL.soften(PL.clone(raw))), { days, small, text, count } = PL.limits;
      const over = valid => { if (!valid) throw plain('В файле слишком много данных · это не похоже на копию планера'); };
      const short = (items, ...keys) => over(items.every(item => keys.every(key => (item[key] || '').length <= text)));
      const few = (items, max) => over((Array.isArray(items) ? items : Object.keys(items)).length <= max);
      few(state.days, days); for (const key of ['habits','streaks','goals','spheres','months','wheel']) few(state[key], small);
      short([state.profile], 'name', 'word', 'wordNote'); short([state.book], 'title', 'unit');
      short(state.later, 'text'); short(state.events, 'title'); short(state.notes, 'title', 'tag'); short(state.goals, 'title', 'unit', 'note');
      for (const kind of ['habits','streaks','spheres']) short(state[kind], 'title');
      for (const event of state.events) { few(event.doneDates, days); few(event.skipDates, days); over(!event.repeat || event.repeat.days.length <= 7); }
      for (const day of Object.values(state.days)) { short([day], 'win', 'winWho', 'charge'); short(day.top, 'text'); few(day.habits, small); over(day.water <= count && day.move <= count && day.pages <= count); }
      for (const month of Object.values(state.months)) { short([month], 'title'); short(month.items, 'text'); }
      over(state.notes.every(n => n.updated <= 8.64e15));
      return state;
    },
    async save() {
      try {
        PL.store.save();
        const snapshot = PL.clone(PL.state); snapshot.profile.lastCopy = PL.today(); delete snapshot.profile.copyDirty;
        await PL.deliver(`Планер 2027 – копия ${PL.today()}.json`, JSON.stringify(snapshot,null,2), 'application/json');
        // Sharing is asynchronous: newer edits must still count as unbacked-up.
        PL.store.save();
        const content = value => { const copy = PL.clone(value); for (const key of ['lastCopy','copyAsked','copyDirty']) delete copy.profile[key]; return JSON.stringify(copy); };
        const unchanged = content(PL.state) === content(snapshot);
        PL.set(s => { s.profile.lastCopy = snapshot.profile.lastCopy; if (unchanged) delete s.profile.copyDirty; else if (s.profile.setup === true) s.profile.copyDirty = true; }, 'backup'); PL.store.save(); return true;
      } catch (error) { if (error.name !== 'AbortError') PL.toast('Не удалось сохранить копию · попробуй ещё раз'); return false; }
    },
    async load(file) {
      if (!file) {
        return new Promise(resolve => {
          const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
          input.addEventListener('change', async () => resolve(input.files[0] ? await PL.backup.load(input.files[0]) : false), {once:true});
          input.addEventListener('cancel', () => resolve(false), {once:true}); input.click();
        });
      }
      try {
        if (file.size > PL.limits.file) throw plain('Файл слишком большой · это не похоже на копию планера');
        const next = PL.backup.validate(JSON.parse(await file.text()));
        if (PL.safety && !await PL.safety.confirmImport(next)) return false;
        PL.view?.adopt(next);
        let result = PL.replaceSafely(next, 'kopiya');
        if (result === 'no-room') {
          if (!PL.safety || !await PL.safety.confirmNoRoom('Заменить без возврата')) return false;
          result = PL.replaceSafely(next, 'kopiya', true);
        }
        if (result === 'too-big') PL.toast('Копия не помещается в память браузера · записи остались прежними');
        else if (result === 'memory') PL.toast('Копия открыта, но браузер не смог сохранить её · сохрани файл копии');
        else PL.toast('Копия загружена и сохранена', PL.restore.info() && PL.safety ? () => PL.safety.undoReplace() : undefined, 'Вернуть как было');
        return result === 'ok';
      } catch (error) { PL.toast(error.plain ? error.message : 'Не удалось прочитать копию · выбери файл копии планера'); return false; }
    }
  };
  PL.parse = (text, now = PL.now(), implicitDay = PL.plannerDate(now)) => {
    let title = String(text || '').trim(), date = null, start = null, dur = 60, repeat = null;
    let relativeDate = false;
    const current = PL.plannerDate(now), boundary = '(^|[^а-яё\\d])', end = '(?![а-яё\\d])';
    const rx = source => new RegExp(boundary + '(?:' + source + ')' + end, 'iu');
    const take = (regex, callback) => { const raw = title.match(regex); if (!raw) return; const m = [raw[0].slice(raw[1].length), ...raw.slice(2)]; m.index = raw.index + raw[1].length; if (callback(m) !== false) title = title.slice(0, m.index) + ' ' + title.slice(m.index + m[0].length); };
    take(rx('на\\s+(\\d+(?:[.,]\\d+)?)\\s*(час(?:а|ов)?|минут(?:у|ы)?)'), m => { const v = Number(m[1].replace(',', '.')) * (m[2].toLowerCase().startsWith('час') ? 60 : 1); if (v <= 0 || v > 1440) return false; dur = Math.max(1, Math.round(v)); });
    // Bare numbers are never a time: require a colon, a preposition, or daypart.
    take(rx('(?:в\\s+)?(\\d{1,2}):(\\d{2})(?:\\s*(утра|дня|вечера|ночи))?|в\\s+(\\d{1,2})(?:\\s*(утра|дня|вечера|ночи))?|(\\d{1,2})\\s*(утра|дня|вечера|ночи)'), m => {
      let h = Number(m[1] ?? m[4] ?? m[6]), min = Number(m[2] || 0), period = (m[3] || m[5] || m[7] || '').toLowerCase();
      if (h > 23 || min > 59 || (period && h > 12)) return false;
      if ((period === 'вечера' || period === 'дня') && h < 12) h += 12;
      if ((period === 'ночи' || period === 'утра') && h === 12) h = 0;
      start = `${pad(h)}:${pad(min)}`;
    });
    take(rx('(послезавтра|завтра|сегодня)'), m => { relativeDate = true; date = PL.addDays(current, { сегодня: 0, завтра: 1, послезавтра: 2 }[m[1].toLowerCase()]); });
    const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const calendarDate = (day, month, year) => {
      const valid = y => { const d = new Date(y, month - 1, day, 12); return d.getFullYear() === y && d.getMonth() === month - 1 && d.getDate() === day ? PL.dateKey(d) : null; };
      let y = year ? Number(year) : now.getFullYear(), key = valid(y);
      if (!year && (!key || key < current)) { for (let i = 1; i <= 8 && (!key || key < current); i++) key = valid(y + i); }
      if (!key) return false; date = key;
    };
    if (!date) take(rx('(\\d{1,2})\\s+(' + months.join('|') + ')(?:\\s+(20\\d{2})(?:\\s*года)?)?'), m => calendarDate(Number(m[1]), months.indexOf(m[2].toLowerCase()) + 1, m[3]));
    if (!date) take(rx('(\\d{1,2})\\.(\\d{1,2})(?:\\.(20\\d{2}))?'), m => calendarDate(Number(m[1]), Number(m[2]), m[3]));
    take(rx('каждый\\s+день|ежедневно'), () => { repeat = { days: [1, 2, 3, 4, 5, 6, 7], until: null }; });
    take(rx('по\\s+будням'), () => { repeat = { days: [1, 2, 3, 4, 5], until: null }; });
    const explicitDate=date!==null;
    const names = ['пн|понедельник(?:ам)?', 'вт|вторник(?:ам)?', 'ср|сред(?:а|у|ам)', 'чт|четверг(?:ам)?', 'пт|пятниц(?:а|у|ам)', 'сб|суббот(?:а|у|ам)', 'вс|воскресень(?:е|ям)'];
    const days = []; let recurring = false;
    // Consume a whole weekday list, including its conjunctions, without touching «и» in the title.
    const weekday='(?:'+names.join('|')+')';
    take(rx('(?:(каждый|каждую|по)\\s+|в(?:о)?\\s+)?('+weekday+'(?:(?:\\s*,\\s*|\\s+(?:и\\s+)?)'+weekday+')*)'),m=>{
      recurring=!!m[1];names.forEach((name,i)=>{if(rx(name).test(m[2]))days.push(i+1);});
    });
    if (days.length > 1 || recurring) repeat = { days, until: null };
    const nextDays = repeat?.days || days;
    if (!date && nextDays.length) {
      const nowMinutes = PL.dayMinutes(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
      const minutes = start ? PL.dayMinutes(start) : null;
      for (let i = 0; i <= 7; i++) {
        const candidate = PL.addDays(current, i + (PL.isNight({start}) ? 1 : 0));
        if (nextDays.includes(PL.weekday(candidate)) && !(i === 0 && minutes !== null && minutes < nowMinutes)) { date = candidate; break; }
      }
    }
    if (!date && start) { date = implicitDay; relativeDate = true; }
    if (relativeDate && PL.isNight({start})) date = PL.addDays(date,1);
    title = title.replace(/\s+/gu, ' ').replace(/^[\s,;–-]+|[\s,;–-]+$/gu, '').trim();
    return { type: date || start || repeat ? 'event' : 'task', title, date, start, dur, repeat, explicitDate };
  };
  PL.now = () => new Date();
  PL.today = () => PL.plannerDate(PL.now());
  PL.validDate = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && PL.dateKey(PL.date(key)) === key;
  const empty = { version: 1, profile: { name: '', word: '', wordNote: '', theme: 'zhar', decor: true, dayStart: 5 }, days: {}, later: [], events: [], habits: [], streaks: [], book: { title: '', unit: 'страниц', total: 0, target: 200 }, goals: [], months: {}, notes: [], spheres: [], wheel: {} };
  // Reject malformed records instead of crashing midway through a render or overwriting them.
  PL.normalizeState = value => {
    const object = v => v && typeof v === 'object' && !Array.isArray(v);
    const require = valid => { if (!valid) throw new TypeError('Invalid planner state'); };
    const string = v => typeof v === 'string';
    const number = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
    const array = v => { require(Array.isArray(v)); return v; };
    require(object(value) && value.version === 1);
    const state = { ...PL.clone(empty), ...PL.clone(value) };
    require(object(state.profile) && object(state.book));
    state.profile = { ...empty.profile, ...state.profile };
    state.book = { ...empty.book, ...state.book };
    if (!Object.hasOwn(value.profile || {}, 'dayStart')) state.profile.dayStart = PL.view?.dayStart() ?? 5;
    PL.view?.validateProfile(state.profile);
    for (const key of ['name', 'word', 'wordNote', 'theme']) require(string(state.profile[key]));
    require(typeof state.profile.decor === 'boolean');
    if ('setup' in state.profile) require(typeof state.profile.setup === 'boolean');
    if ('cards' in state.profile) require(Array.isArray(state.profile.cards) && state.profile.cards.every(id => (PL.view ? typeof id === 'string' && /^[a-z0-9-]{1,40}$/i.test(id) && !(id in Object.prototype) : PL.cardIds.includes(id))) && new Set(state.profile.cards).size === state.profile.cards.length);
    for (const key of ['lastCopy','copyAsked','firstRun']) if (key in state.profile) require(PL.validDate(state.profile[key]));
    if ('copyDirty' in state.profile) require(typeof state.profile.copyDirty === 'boolean');
    if ('setupStep' in state.profile) require(Number.isInteger(state.profile.setupStep) && number(state.profile.setupStep,0,4));
    if ('setupGoals' in state.profile) require(Array.isArray(state.profile.setupGoals) && state.profile.setupGoals.length <= 3 && state.profile.setupGoals.every(g => object(g) && string(g.title) && string(g.unit) && (string(g.target) || number(g.target))));
    require(Number.isInteger(state.profile.dayStart) && number(state.profile.dayStart, 0, 23));
    require(string(state.book.title) && string(state.book.unit) && number(state.book.total) && number(state.book.target, 1));
    const records = (items, validate) => {
      const ids = new Set();
      return array(items).map(item => { require(object(item) && string(item.id) && item.id.length > 0 && !ids.has(item.id)); ids.add(item.id); validate(item); return item; });
    };
    const tasks = items => records(items, t => { require(string(t.text)); t.done ??= false; require(typeof t.done === 'boolean'); });
    for (const key of ['days', 'months', 'wheel']) require(object(state[key]));
    for (const [key, value] of Object.entries(state.days)) {
      require(PL.validDate(key) && object(value)); const d = { ...PL.defaultDay(), ...value };
      PL.view?.validateDay(d);
      tasks(d.top); require(d.top.length <= 3 && object(d.habits));
      for (const item of Object.values(d.habits)) require(typeof item === 'boolean');
      for (const key of ['water', 'move', 'pages']) require(number(d[key]));
      require(d.sleep === null || number(d.sleep, 0, 24));
      for (const key of ['mood', 'energy']) require(d[key] === null || Number.isInteger(d[key]) && d[key] >= 1 && d[key] <= 5);
      for (const key of ['win', 'winWho', 'charge']) require(string(d[key]));
      state.days[key] = d;
    }
    tasks(state.later);
    records(state.events, e => {
      require(string(e.title) && PL.validDate(e.date) && (e.start === null || typeof e.start === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.start)) && number(e.dur, 1, 1440));
      e.repeat ??= null;
      if (e.repeat !== null) { require(object(e.repeat)); require(array(e.repeat.days).length > 0 && e.repeat.days.every(d => Number.isInteger(d) && d >= 1 && d <= 7)); require(e.repeat.until === null || PL.validDate(e.repeat.until)); }
      e.doneDates ??= []; e.skipDates ??= [];
      for (const key of ['doneDates', 'skipDates']) require(array(e[key]).every(PL.validDate));
      e.kind ??= 'work'; require(['work', 'me', 'people'].includes(e.kind));
    });
    records(state.habits, h => require(string(h.title)));
    records(state.streaks, s => require(string(s.title) && PL.validDate(s.start) && number(s.best)));
    for (const [key, m] of Object.entries(state.months)) { require(PL.validDate(key + '-01') && object(m) && string(m.title)); tasks(m.items); }
    records(state.goals, g => require(string(g.title) && string(g.unit) && number(g.start) && number(g.now) && number(g.target, Number.MIN_VALUE) && PL.validDate(g.due) && string(g.note) && (g.link === undefined || g.link === 'book')));
    records(state.notes, n => require(string(n.title) && string(n.text) && string(n.tag) && typeof n.pinned === 'boolean' && number(n.updated)));
    records(state.spheres, s => require(string(s.title)));
    for (const [key, values] of Object.entries(state.wheel)) { require(PL.validDate(key + '-01') && object(values)); for (const v of Object.values(values)) require(Number.isInteger(v) && number(v,0,10)); }
    require(Object.hasOwn(PL.themes, state.profile.theme));
    return state;
  };
  // Merge independent edits against the state both tabs originally saw.
  PL.mergeStates = (base, local, remote) => {
    const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    const object = v => v && typeof v === 'object' && !Array.isArray(v);
    const merge = (before, here, there, path = []) => {
      if (same(here,before)) return there;
      if (same(there,before) || same(here,there)) return here;
      // One tab deleted it, the other one changed it: keep the change.
      if (here === undefined) return there;
      if (there === undefined) return here;
      if (Array.isArray(here) && Array.isArray(there) && Array.isArray(before)) {
        if ([...here,...there,...before].every(v => object(v) && typeof v.id === 'string')) {
          const map = a => new Map(a.map(v => [v.id,v])), b = map(before), l = map(here), r = map(there);
          return [...new Set([...r.keys(),...l.keys()])].map(id => merge(b.get(id),l.get(id),r.get(id),[...path,id])).filter(v => v !== undefined);
        }
        if ([...here,...there,...before].every(v => typeof v === 'string')) {
          const deleted = new Set(before.filter(v => !here.includes(v) || !there.includes(v)));
          return [...new Set([...there,...here])].filter(v => !deleted.has(v));
        }
        return here;
      }
      if (object(here) && object(there) && (object(before) || before === undefined)) {
        // Both tabs can create the same previously empty planner day.
        const original = before || (path.length === 2 && path[0] === 'days' ? PL.defaultDay() : {}), out = {};
        for (const key of new Set([...Object.keys(original),...Object.keys(there),...Object.keys(here)])) {
          const value = merge(original[key],here[key],there[key],[...path,key]); if (value !== undefined) out[key] = value;
        }
        return out;
      }
      return here;
    };
    const result = PL.clone(merge(base,local,remote));
    // Two tabs may each add a third priority. Keep every thought visible.
    // Both tabs rewrote one note: the other text stays as a separate note.
    if (Array.isArray(result?.notes)) for (const note of [...result.notes]) {
      const [was, here, there] = [base, local, remote].map(s => s?.notes?.find?.(n => n.id === note.id));
      if (!here || !there || here.text === there.text || here.text === was?.text || there.text === was?.text || !there.text.trim() || here.text.includes(there.text)) continue;
      const id = `${note.id}~${[...there.text].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36)}`;
      if (!result.notes.some(n => n.id === id)) result.notes.push({ ...PL.clone(there), id, pinned: false, title: `${there.title || 'Без названия'} · из другой вкладки` });
    }
    if (result?.days) for (const day of Object.values(result.days)) {
      if (!Array.isArray(day.top) || day.top.length <= 3) continue;
      result.later ||= [];
      for (const task of day.top.splice(3)) if (!result.later.some(item => item.id === task.id)) result.later.push(task);
    }
    return result;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PL;
  if (!global.document) return;

  // Address switches are for checks only: a link must never erase or fake a person's planner.
  const TEST = global.PLANER_TEST === true;
  const params = new URLSearchParams(TEST ? location.search : '');
  const testDate = PL.validDate(params.get('date')) ? params.get('date') : null;
  PL.now = () => {
    const d = testDate ? PL.date(testDate) : new Date();
    if (testDate) { const [h, m] = (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(params.get('time') || '') ? params.get('time') : '12:00').split(':').map(Number); d.setHours(h, m, 0, 0); }
    return d;
  };
  PL.today = () => PL.plannerDate(PL.now());
  PL.day = PL.today();
  PL.reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  PL.el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
  const paths = {
    up: '<path d="m5 14 7-7 7 7"/>', down: '<path d="m5 10 7 7 7-7"/>',
    grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
    star: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    drop: '<path d="M12 3S5 11 5 15a7 7 0 0 0 14 0c0-4-7-12-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/>',
    moon: '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
    move: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    habit: '<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
    book: '<path d="M12 5v16M3 3l9 2 9-2v16l-9 2-9-2Z"/>',
    face: '<circle cx="12" cy="12" r="9"/><path d="M8 14q4 5 8 0M8 9h.1m7.9 0h.1"/>',
    flame: '<path d="M13 2s1 6-3 9c-1-2-2-3-2-3s-8 12 4 14c12-2 6-13 6-13s0 4-3 4c3-7-2-11-2-11Z"/>',
    pen: '<path d="m4 16 12-12 4 4L8 20H4v-4Zm9-9 4 4"/>',
    later: '<path d="M4 4h16v16H4Zm0 10h5l2 3h2l2-3h5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    palette: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    left: '<path d="m14 5-7 7 7 7"/>', right: '<path d="m10 5 7 7-7 7"/>',
    trash: '<path d="M4 6h16M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>'
  };
  PL.icon = name => { const box = PL.el('span', 'icon'); box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.star}</svg>`; return box; };
  PL.button = (text, onClick, cls = '', label) => { const b = PL.el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); if (onClick) b.addEventListener('click', onClick); return b; };
  PL.iconButton = (icon, label, onClick, cls = '') => { const b = PL.button('', onClick, `icon-button ${cls}`, label); b.append(PL.icon(icon)); b.title = label; return b; };
  PL.card = (id, title, icon, hint = '') => {
    if(PL.cardIds.includes(id)) title=PL.view?.cardTitle(id)||title;
    const card = PL.el('section', `card card-${id}`); card.dataset.card = id;
    const header = PL.el('header', 'card-head'); const badge = PL.el('span', 'badge'); badge.append(PL.icon(icon));
    const heading = PL.el('h2', '', title); heading.id = `heading-${id}`; card.setAttribute('aria-labelledby', heading.id);
    header.append(badge, heading, PL.el('span', 'card-hint', hint)); card.append(header); return card;
  };
  PL.count = (node, value, suffix = '') => {
    const old = Number(node.dataset.value || 0); node.dataset.value = value;
    if (node._frame) cancelAnimationFrame(node._frame);
    if (PL.reducedMotion() || old === value) { node.textContent = value + suffix; return; }
    const begin = performance.now();
    const step = t => { const p = Math.min((t - begin) / 500, 1), n = old + (value - old) * (1 - (1 - p) ** 3); node.textContent = (Number.isInteger(value) ? Math.round(n) : Math.round(n * 10) / 10) + suffix; if (p < 1) node._frame = requestAnimationFrame(step); };
    node._frame = requestAnimationFrame(step);
  };
  let saveTimer, storageError = false, preserveStored = false, dirty = false, baseState, goodState, lastRaw = null, pendingRemote, replacing = false, currentInput = null, renderPending = false;
  PL.KEY = global.PLANER_KEY;
  /* What is wrong with storage right now; the screen for it is in safety.js.
     null | 'broken' stored records are unreadable | 'blocked' storage is off | 'full' no room |
     'foreign' another tab wrote something this one cannot read | 'settings' PLANER_KEY is missing */
  PL.trouble = null; PL.brokenRaw = null;
  const setTrouble = kind => { if (PL.trouble === kind) return; PL.trouble = kind; PL.safety?.sync(); };
  // Service records beside the planner itself. Device-only: none of them travels in a copy.
  PL.serviceKeys = { persist: ':persistRequested', broken: ':slomano', before: ':do-zameny', voice: ':golos', draft: ':chernovik', godReceipt: ':iz-fayla' };
  const memory = {};
  PL.device = {
    get(name) { try { const value = localStorage.getItem(PL.KEY + PL.serviceKeys[name]); if (value !== null) return value; } catch (_) { /* Fall back to this page's memory. */ } return memory[name] ?? null; },
    set(name, value) {
      try { localStorage.setItem(PL.KEY + PL.serviceKeys[name], value); delete memory[name]; return true; }
      catch (_) { if (name === 'voice' || name === 'draft') memory[name] = value; return false; }
    },
    drop(name) { delete memory[name]; try { localStorage.removeItem(PL.KEY + PL.serviceKeys[name]); } catch (_) { /* Nothing stored. */ } }
  };
  // A background tab keeps its focused field: it is not being edited until the person returns.
  const editing = () => document.hasFocus?.() !== false && document.activeElement?.matches('input,textarea,[contenteditable=true]') || document.querySelector('dialog[open]') || [...document.querySelectorAll('[data-draft]')].some(n => n.value?.trim());
  PL.applyAppearance = () => {
    document.documentElement.dataset.theme = PL.state.profile.theme;
    PL.view?.applyColor();
    document.body.classList.toggle('with-decor', !!PL.state.profile.decor);
    document.querySelectorAll('[data-theme-choice]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.themeChoice === PL.state.profile.theme)));
    document.getElementById('decor-toggle')?.setAttribute('aria-checked',String(PL.state.profile.decor));
    PL.decor?.refresh();
  };
  PL.replaceState = next => {
    clearTimeout(saveTimer); pendingRemote = null; renderPending = false; preserveStored = false; PL.brokenRaw = null;
    PL.state = next; baseState = PL.clone(next); goodState = PL.clone(next); dirty = true; replacing = true;
    if (PL.trouble === 'broken') setTrouble(null);
    PL.view?.syncNav(); PL.applyAppearance(); PL.start?.sync(); PL.navigate(PL.screen);
  };
  const acceptRemote = () => {
    if (!pendingRemote || dirty || editing()) return;
    PL.state = pendingRemote; baseState = PL.clone(pendingRemote); pendingRemote = null; renderPending = false;
    PL.view?.syncNav(); PL.applyAppearance(); PL.start?.sync(); PL.navigate(PL.screen);
  };
  const rememberPersist = () => {
    if (PL._persistRequested) return;
    PL._persistRequested = true;
    if (PL.device.get('persist') === '1') return;
    PL.device.set('persist', '1');
    // Persistence is optional; the records are already saved.
    try { Promise.resolve(navigator.storage?.persist?.()).catch(() => {}); } catch (_) { /* Not supported. */ }
  };
  // Settings are edited by hand or by an assistant: a slip there must not hide the records.
  const readSeed = () => {
    try { return PL.normalizeState(PL.soften(PL.clone(global.PLANER_SEED || empty))); }
    catch (error) { console.warn('Планер: PLANER_SEED не подходит, взят пустой набор.', error.message); const blank = PL.normalizeState(empty); blank.profile.setup = false; return blank; }
  };
  const failed = kind => { if (!storageError) PL.toast('Браузер не смог сохранить изменения'); storageError = true; setTrouble(kind); return false; };
  PL.store = {
    load() {
      const seed = readSeed(); let raw = null;
      baseState = PL.clone(seed); goodState = PL.clone(seed);
      if (typeof PL.KEY !== 'string' || !PL.KEY) { preserveStored = true; setTrouble('settings'); return seed; }
      try { if (params.get('reset') === '1') localStorage.removeItem(PL.KEY); raw = localStorage.getItem(PL.KEY); }
      catch (_) { storageError = true; setTrouble('blocked'); return seed; }
      lastRaw = raw;
      if (!raw) return seed;
      try { const state = PL.readState(raw); baseState = PL.clone(state); goodState = PL.clone(state); return state; }
      catch (_) { preserveStored = true; PL.brokenRaw = raw; setTrouble('broken'); return seed; }
    },
    save() {
      clearTimeout(saveTimer);
      if (preserveStored) return false;
      let raw, remote = null;
      try { raw = localStorage.getItem(PL.KEY); } catch (_) { return failed('blocked'); }
      // Never write over something unreadable: it may come from a newer version in another tab.
      if (raw && !replacing) { try { remote = PL.readState(raw); } catch (_) { return failed('foreign'); } }
      const combine = () => PL.normalizeState(remote ? PL.mergeStates(baseState, PL.state, remote) : PL.state);
      let before = JSON.stringify(PL.state), rejected = false;
      try { PL.state = combine(); }
      catch (_) {
        // One impossible value must not block saving of everything else forever.
        rejected = true; PL.state = PL.clone(goodState); before = JSON.stringify(PL.state);
        try { PL.state = combine(); } catch (_) { return failed('foreign'); }
      }
      const merged = JSON.stringify(PL.state), changedElsewhere = rejected || !!remote && merged !== before;
      goodState = PL.clone(PL.state);
      // An idle or closing tab may adopt newer data, but never writes stale data.
      if (dirty || replacing) {
        try { localStorage.setItem(PL.KEY, merged); } catch (_) { return failed(raw === null ? 'blocked' : 'full'); }
        lastRaw = merged; rememberPersist();
      } else lastRaw = raw;
      baseState = PL.clone(PL.state); dirty = false; replacing = false; storageError = false; setTrouble(null);
      renderPending ||= changedElsewhere;
      pendingRemote = renderPending ? PL.clone(PL.state) : null;
      if (pendingRemote) setTimeout(acceptRemote,0);
      if (rejected) PL.toast('Последнюю правку записать не вышло · остальное на месте');
      return true;
    },
    // Another tab may have written while this one slept and received no event.
    refresh() {
      if (dirty || replacing || preserveStored) return;
      try { const raw = localStorage.getItem(PL.KEY); if (raw && raw !== lastRaw) { pendingRemote = PL.readState(raw); lastRaw = raw; acceptRemote(); } } catch (_) { /* save() will report it. */ }
    }
  };

  const stamp = () => { const d = PL.now(); return `${PL.dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const point = why => JSON.stringify({ date: stamp(), why, state: PL.state });
  // Unreadable text moves aside unchanged. Move, not copy, when there is no room for two.
  const setAside = () => {
    const raw = PL.brokenRaw; if (raw === null || PL.device.set('broken', raw)) return true;
    const older = PL.device.get('broken');
    try { localStorage.removeItem(PL.KEY); PL.device.drop('broken'); } catch (_) { return false; }
    if (PL.device.set('broken', raw)) return true;
    try { if (older !== null) PL.device.set('broken', older); localStorage.setItem(PL.KEY, raw); } catch (_) { /* It fitted a moment ago. */ }
    return false;
  };
  /* One restore point: the records as they were before a copy was opened or everything was erased. */
  PL.restore = {
    read() { try { const p = JSON.parse(PL.device.get('before')); return p && typeof p === 'object' && p.state ? { date: String(p.date), why: String(p.why), state: PL.readState(JSON.stringify(p.state)) } : null; } catch (_) { return null; } },
    info() { const p = PL.restore.read(); return p && { date: p.date, why: p.why }; },
    // false = no room, nothing changed
    make(why) {
      if (preserveStored) return setAside();
      if (!PL.hasRecords(PL.state) && !['fayl','custom'].includes(why)) return true;
      const next = point(why); if (PL.device.set('before', next)) return true;
      const older = PL.device.get('before'); if (older === null) return false;
      PL.device.drop('before'); if (PL.device.set('before', next)) return true;
      PL.device.set('before', older); return false;
    },
    // Swaps: what was on screen becomes the restore point, so "return" can be undone too.
    apply(force = false) {
      const saved = PL.restore.read(); if (!saved) return 'nothing';
      const older = PL.device.get('before'), broken = preserveStored;
      if (!broken) PL.store.save();
      const current = PL.clone(PL.state), keep = !broken && PL.hasRecords(current);
      if (broken) { if (!setAside() && !force) return 'no-room'; }
      else {
        PL.device.drop('before');
        if (keep && !PL.device.set('before', point('vozvrat')) && !force) { PL.device.set('before', older); return 'no-room'; }
      }
      PL.replaceState(saved.state); if (PL.store.save()) { PL.god?.forgetReceipt?.(); return 'ok'; }
      if (broken) { PL.god?.forgetReceipt?.(); return 'memory'; }
      PL.device.drop('before'); PL.device.set('before', older); PL.replaceState(current); PL.store.save(); return 'too-big';
    },
    drop() { PL.device.drop('before'); }
  };
  /* Replace everything, keeping a way back. Returns:
     'ok' | 'no-room' nothing changed, no space for the restore point | 'too-big' nothing changed, the new
     records do not fit | 'memory' shown but not saved because storage is off. */
  PL.replaceSafely = (next, why, force = false) => {
    const stored = PL.store.save(), old = PL.clone(PL.state);
    if (!PL.restore.make(why)) { if (!force) return 'no-room'; PL.restore.drop(); }
    PL.replaceState(next); if (PL.store.save()) { PL.god?.forgetReceipt?.(); return 'ok'; }
    if (!stored || !PL.hasRecords(old)) { PL.god?.forgetReceipt?.(); return 'memory'; }
    PL.replaceState(old); PL.store.save(); return 'too-big';
  };
  PL.freshState = () => {
    const seed = readSeed(); if (seed.profile.setup === false) return seed;
    const blank = PL.normalizeState(empty); blank.profile.setup = false; return blank;
  };
  // The same beginning as on the very first visit, settings files included.
  const beginAgain = () => {
    PL.screen = 'today'; PL.replaceState(PL.freshState()); PL.view?.initialize(); PL.day = PL.today();
    PL.applyAppearance(); PL.start?.sync(); PL.navigate('today'); return PL.store.save() ? 'ok' : 'memory';
  };
  // Leave unreadable records aside and begin with an empty planner.
  PL.startOver = (force = false) => {
    if (!preserveStored) return 'ok';
    if (!setAside() && !force) return 'no-room';
    return beginAgain();
  };
  // Erase this planner only: other planners may share the storage (all file:// pages do).
  PL.eraseAll = (keepPoint, force = false) => {
    PL.store.save();
    if (keepPoint && !PL.restore.make('styorto') && !force) return 'no-room';
    for (const name of Object.keys(PL.serviceKeys)) if (name !== 'before' || !keepPoint) PL.device.drop(name);
    try { localStorage.removeItem(PL.KEY); } catch (_) { /* Storage is off: there is nothing in it. */ }
    PL._persistRequested = false; return beginAgain();
  };
  // Hand a file over: the share sheet on a phone, an ordinary download elsewhere.
  PL.deliver = async (name, text, type = 'text/plain') => {
    const file = new File([text], name, { type }), desktop = global.matchMedia?.('(hover:hover) and (pointer:fine)').matches;
    if (!desktop && global.navigator?.canShare?.({ files: [file] })) {
      try { await global.navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') throw error; /* Otherwise download. */ }
    }
    const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url),60000);
  };

  PL.remindCopy = () => {
    const p = PL.state.profile, today = PL.today(), baseline = p.lastCopy || p.firstRun;
    if (p.setup !== true || !p.copyDirty || !baseline || p.copyAsked === today || PL.daysBetween(baseline,today) < 7) return;
    p.copyAsked = today; dirty = true; PL.store.save();
    PL.toast('Записи живут только в этом браузере. Сохрани копию', () => PL.backup.save(), 'Сохранить копию');
  };
  PL.set = (fn, what = 'all') => {
    fn(PL.state); dirty = true;
    if (currentInput) delete currentInput.dataset.draft;
    if (PL.state.profile.setup === true) PL.state.profile.firstRun ||= PL.today();
    if (PL.state.profile.setup === true && !['backup','theme','decor','cards'].includes(what)) PL.state.profile.copyDirty = true;
    clearTimeout(saveTimer); saveTimer = setTimeout(() => { PL.store.save(); PL.remindCopy(); },120);
    PL.screens[PL.screen]?.update?.(what);
    document.title = `${PL.dayScore(PL.day)}% · ${PL.view?.brand() || 'Планер 2027'}`;
  };
  window.addEventListener('storage', e => {
    if (e.key !== PL.KEY || !e.newValue) return;
    try { const next = PL.readState(e.newValue); if (preserveStored) { location.reload(); return; } pendingRemote = next; lastRaw = e.newValue; acceptRemote(); } catch (_) { /* Keep current records if another file is malformed. */ }
  });
  // Capture before the field's handler: PL.set clears only inputs it actually saves.
  document.addEventListener('input', e => {
    if (!e.target.matches('input,textarea')) return;
    currentInput = e.target; e.target.dataset.draft = 'true';
    queueMicrotask(() => { currentInput = null; });
  }, true);
  document.addEventListener('submit', e => setTimeout(() => { e.target.querySelectorAll('[data-draft]').forEach(n => delete n.dataset.draft); acceptRemote(); },0));
  document.addEventListener('focusout', () => setTimeout(acceptRemote,0));
  // Typed text stays within what a copy can bring back.
  document.addEventListener('focusin', e => { if (e.target.matches?.('textarea,input') && e.target.maxLength === -1) e.target.maxLength = e.target.matches('.notes-text') ? PL.limits.note : PL.limits.text; });
  // Phones may drop a hidden page without any further event.
  document.addEventListener('visibilitychange', () => { if (document.hidden) PL.store.save(); else PL.store.refresh(); });
  window.addEventListener('focus', () => PL.store.refresh());
  window.addEventListener('beforeunload', e => {
    if (!dirty || !['full','blocked','foreign'].includes(PL.trouble) || !PL.hasRecords(PL.state) || PL.state.profile.setup === true && !PL.state.profile.copyDirty) return;
    e.preventDefault(); e.returnValue = '';
  });
  PL.toast = (text, undoFn, buttonText = 'Вернуть') => {
    const root = document.getElementById('toast'); clearTimeout(root._timeout); root.replaceChildren(PL.el('span', '', text));
    if (undoFn) root.append(PL.button(buttonText, () => { undoFn(); root.hidden = true; }, 'toast-undo'));
    root.append(PL.iconButton('close', 'Закрыть уведомление', () => { root.hidden = true; })); root.hidden = false;
    root._timeout = setTimeout(() => { root.hidden = true; }, undoFn ? 8000 : 6000);
  };
  // Native dialog semantics, with fully styled fields and buttons.
  PL.dialog = ({ title, text = [], fields = [], body, accept = 'Сохранить', cancel = 'Отмена', onSave }) => {
    const dialog = document.getElementById('editor'), form = PL.el('form', 'dialog-form'); form.method = 'dialog';
    const h = PL.el('h2', '', title); h.id = 'dialog-title'; form.append(h); const inputs = {};
    for (const line of [].concat(text)) form.append(PL.el('p', 'dialog-text', line));
    if (body) form.append(body);
    for (const f of fields) {
      const label = PL.el('label', 'field-label', f.label), input = PL.el('input', 'field'); input.name = f.key; input.type = f.type || 'text'; input.value = f.value || ''; if (f.required) input.required = true;
      // A mistyped year such as 20277 is refused by the field instead of spoiling the records.
      if (f.type === 'date') { input.min = '1900-01-01'; input.max = '2999-12-31'; }
      if (f.min !== undefined) input.min = f.min; if (f.max !== undefined) input.max = f.max; if (f.step !== undefined) input.step = f.step;
      label.append(input); form.append(label); inputs[f.key] = input;
    }
    const actions = PL.el('div', 'dialog-actions'); actions.append(PL.button(cancel, () => dialog.close(), 'soft'));
    const submit = PL.el('button', 'primary', accept); submit.type = 'submit'; actions.append(submit); form.append(actions);
    form.addEventListener('submit', e => { e.preventDefault(); const values = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value.trim()])); if (fields.some(f => f.required && !values[f.key])) return; onSave(values); dialog.close(); });
    dialog.classList.remove('cards-dialog');dialog.replaceChildren(form); dialog.showModal();
  };
  PL.changeTheme = async (theme, origin) => {
    if (!Object.hasOwn(PL.themes, theme)) return;
    if (PL._changingTheme) { PL._nextTheme = [theme, origin]; return; }
    const apply = () => { document.documentElement.dataset.theme = theme; PL.set(s => { s.profile.theme = theme;s.profile.themeChanged=true; }, 'theme'); PL.view?.applyColor(); document.querySelectorAll('[data-theme-choice]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme))); };
    if (!document.startViewTransition || PL.reducedMotion()) {
      if (!PL.reducedMotion()) { document.documentElement.classList.add('theme-fallback'); setTimeout(() => document.documentElement.classList.remove('theme-fallback'), 700); }
      apply(); return;
    }
    PL._changingTheme = true;
    const r = (origin || document.getElementById('theme-toggle')).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    try {
      const transition = document.startViewTransition(apply); await transition.ready;
      document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, { duration: 900, easing: 'cubic-bezier(.2,.6,.25,1)', pseudoElement: '::view-transition-new(root)' });
      const rim = PL.el('div', 'theme-rim'); rim.style.left = `${x}px`; rim.style.top = `${y}px`; document.body.append(rim);
      const animation = rim.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: .8 }, { transform: `translate(-50%,-50%) scale(${radius / 50})`, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.6,.25,1)' }); animation.onfinish = () => rim.remove();
      await transition.finished;
    } catch (_) { apply(); } finally { PL._changingTheme = false; const next = PL._nextTheme; PL._nextTheme = null; if (next) PL.changeTheme(...next); }
  };
  // Подложка меню повторяет настоящую кнопку: названия экранов разной длины, поэтому и кнопки разной ширины.
  let pillWatch = null, enterTimer = 0;
  PL.placePill = (slide = false) => {
    const nav = document.querySelector('.nav'), pill = nav?.querySelector('.nav-pill'), active = nav?.querySelector('[aria-current=page]');
    if (!pill || !active) return;
    const box = nav.getBoundingClientRect(), item = active.getBoundingClientRect(); if (!item.width) return;
    const left = `${(item.left - box.left - nav.clientLeft).toFixed(2)}px`, width = `${item.width.toFixed(2)}px`, was = nav.style.getPropertyValue('--pill-width');
    if (was === width && nav.style.getPropertyValue('--pill-left') === left) return;
    const still = !slide || !was; if (still) pill.style.transition = 'none';
    nav.style.setProperty('--pill-left', left); nav.style.setProperty('--pill-width', width);
    if (still) { pill.getBoundingClientRect(); pill.style.transition = ''; }
  };
  PL.navigate = screen => {
    if (PL.view && !PL.view.screens().some(s => s.id === screen)) screen = 'today';
    if (!Object.hasOwn(PL.screens, screen)) screen = 'today';
    PL.screens[PL.screen]?.destroy?.(); PL.screen = screen;
    const root = document.getElementById('screen'); root.replaceChildren(); root.dataset.screen = screen;
    // Карточки плавно появляются только при входе на экран: перерисованная после нажатия карточка не должна гаснуть.
    root.classList.add('screen-enter'); clearTimeout(enterTimer); enterTimer = setTimeout(() => root.classList.remove('screen-enter'), 700);
    PL.screens[screen].render(root); document.getElementById('cards-toggle')?.toggleAttribute('hidden', screen !== 'today');
    const buttons = [...document.querySelectorAll('[data-screen-link]')];
    buttons.forEach(b => { const active = b.dataset.screenLink === screen; b.setAttribute('aria-current', active ? 'page' : 'false'); });
    PL.placePill(true); pillWatch?.disconnect(); pillWatch = new ResizeObserver(() => PL.placePill()); [document.querySelector('.nav'), ...buttons].forEach(node => pillWatch.observe(node));
    if (location.hash !== '#' + screen) location.hash = screen;
    PL.decor?.refresh(); document.title = `${PL.dayScore(PL.day)}% · ${PL.view?.brand() || 'Планер 2027'}`;
  };
  PL.init = () => {
    PL.state = PL.store.load();
    PL.view?.initialize();
    PL.day = PL.today();
    if (PL.today() >= '2027-01-15' && !PL.state.profile.decorAfterCutoff && PL.view?.decorMode() !== true) { PL.state.profile.decor = false; }
    const theme = params.get('theme'); if (Object.hasOwn(PL.themes, theme)) PL.state.profile.theme = theme;
    if (!Object.hasOwn(PL.themes, PL.state.profile.theme)) PL.state.profile.theme = 'zhar';
    document.documentElement.dataset.theme = PL.state.profile.theme;
    // One-shot query switches must not undo changes on a subsequent reload.
    if (params.has('reset') || params.has('theme')) { params.delete('reset'); params.delete('theme'); try { history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash); } catch (_) { /* file:// browsers may disallow replacing the URL */ } }
    const nav = document.querySelector('.nav'); nav.style.setProperty('--screen-count',PL.view?.screens().length||5);
    for (const {id:key,nazvanie} of (PL.view?.screens() || Object.keys(PL.screens).map(id=>({id,nazvanie:PL.screens[id].title})))) { const b = PL.button('', () => PL.navigate(key)); b.dataset.screenLink = key; b.append(PL.icon(PL.screens[key].icon), PL.el('span', '', nazvanie)); nav.append(b); }
    PL.view?.syncBrand();
    const toggle = document.getElementById('theme-toggle'), panel = document.getElementById('theme-panel');
    toggle.append(PL.icon('palette')); toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); });
    const swatches = document.getElementById('swatches');
    Object.entries(PL.themes).forEach(([key, title]) => { const b = PL.button('', () => PL.changeTheme(key, b), `swatch swatch-${key}`, title); b.title = title; b.dataset.themeChoice = key; b.setAttribute('aria-pressed', String(key === PL.state.profile.theme)); b.append(PL.el('span', '', title)); swatches.append(b); });
    const decor = document.getElementById('decor-toggle');
    const syncDecor = () => { decor.setAttribute('aria-checked', String(PL.state.profile.decor)); PL.view?.applyColor();
    document.body.classList.toggle('with-decor', !!PL.state.profile.decor); PL.decor?.refresh(); };
    decor.addEventListener('click', () => { PL.set(s => { s.profile.decor = !s.profile.decor; s.profile.decorChanged=true; if (PL.today() >= '2027-01-15') s.profile.decorAfterCutoff = true; }, 'decor'); syncDecor(); });
    document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !toggle.contains(e.target)) { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }
      if (PL.state.profile.setup === false) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,[contenteditable="true"],dialog')) return;
      const keys = PL.view?.screens().map(s=>s.id) || ['today', 'week', 'year', 'notes', 'me'];
      if (/^[1-5]$/.test(e.key)) { e.preventDefault(); PL.navigate(keys[Number(e.key) - 1]); }
      if (e.code === 'KeyN') { e.preventDefault(); if (PL.screen !== 'today') PL.navigate('today'); document.getElementById('brain-input')?.focus(); }
    });
    window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== PL.screen) PL.navigate(location.hash.slice(1)); });
    window.addEventListener('pagehide', () => PL.store.save());
    let lastToday = PL.today();
    const clock = () => { const today = PL.today(); if (today !== lastToday) { if (PL.day === lastToday) { PL.day = today; PL.screens[PL.screen]?.update?.('day'); } lastToday = today; } const now = PL.now(); document.getElementById('clock-time').textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`; document.getElementById('clock-date').textContent = now.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''); PL.screens[PL.screen]?.update?.('clock'); };
    PL.navigate(location.hash.slice(1) || 'today'); syncDecor(); clock(); setInterval(clock, 30000); PL.safety?.sync(); PL.start?.sync(); PL.remindCopy();
    document.addEventListener('pointermove', e => { const card = e.target.closest?.('.card'); if (!card || PL.reducedMotion()) return; const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
