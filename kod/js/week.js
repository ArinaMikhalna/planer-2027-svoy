(function () {
  'use strict';
  const P = window.PL, E = P.el;
  const DAY_NAMES = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const HOUR = 60, SCALE = 1, MIN_DURATION = 15;
  let ui, days, selected, anchor, startMinute, endMinute, lifecycle, drag, swipe, suppressSwipeClick = false;
  const minutes = value => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };
  const time = value => `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  const dayStart = () => {
    const value = P.state.profile.dayStart ?? 5;
    return typeof value === 'string' && value.includes(':') ? minutes(value) : Number(value) * 60;
  };
  const timelineMinute = value => { const m = minutes(value); return m < dayStart() ? m + 1440 : m; };
  const actualDate = (date, minute) => minute >= 1440 ? P.addDays(date, 1) : date;
  const shortDate = date => P.date(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const listen = (target, type, fn, options = {}) => target.addEventListener(type, fn, { ...options, signal: lifecycle.signal });

  // Occurrence dates stay calendar dates in storage. Only the displayed column shifts.
  function occurrences(date) {
    const rows = [];
    for (const occurrence of [date, P.addDays(date, 1)]) {
      for (const event of P.eventsFor(occurrence)) {
        const early = event.start !== null && minutes(event.start) < dayStart();
        if ((occurrence === date && !early) || (occurrence !== date && early)) {
          rows.push({ event, occurrence, date, minute: event.start === null ? null : timelineMinute(event.start) });
        }
      }
    }
    return rows;
  }
  function range() {
    const dates = days.map(date => occurrences(date));
    startMinute = Math.max(0, Math.min(dayStart(), ...dates.flat().filter(x => x.minute !== null).map(x => x.minute - 30)));
    startMinute = Math.floor(startMinute / HOUR) * HOUR;
    endMinute = 1440 + Math.max(300, dayStart());
    return dates;
  }
  function go(date, pick = date) {
    cancelDrag(); anchor = date; days = P.week(anchor); selected = pick;
    renderDays(); renderEvents(); renderSummary(); updateNow();
  }
  function select(date) {
    selected = date;
    ui.root.querySelectorAll('[data-week-date]').forEach(node => node.classList.toggle('wk-selected', node.dataset.weekDate === selected));
    ui.header.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.weekDate === selected)));
    ui.calendar.setAttribute('aria-label', `План на ${shortDate(selected)}`);
  }
  function renderDays() {
    ui.range.textContent = `${P.date(days[0]).getDate()}–${shortDate(days[6])}`;
    if (P.date(days[0]).getMonth() !== P.date(days[6]).getMonth()) ui.range.textContent = `${shortDate(days[0])} – ${shortDate(days[6])}`;
    ui.year.textContent = P.date(days[6]).getFullYear();
    ui.header.replaceChildren(E('span', 'wk-zone mono', 'ДЕНЬ'));
    days.forEach((date, i) => {
      const button = P.button('', () => select(date), 'wk-day', shortDate(date));
      button.dataset.weekDate = date;
      button.classList.toggle('wk-today', date === P.today());
      button.append(E('span', 'wk-weekday', DAY_NAMES[i]), E('strong', '', P.date(date).getDate()), E('span', 'wk-day-note', date === P.today() ? 'сегодня' : ''));
      ui.header.append(button);
    });
    select(selected);
  }
  function edit(row, date, minute) {
    P.editEvent(row?.event.id, row?.occurrence || actualDate(date,minute||0), {start:minute==null?null:time(minute)});
  }
  function changeOccurrence(row, patch) {
    P.changeEvent(row.event.id,row.occurrence,patch,moved=>{
      if(!moved||!ui?.root?.isConnected)return;
      const date=moved.start&&minutes(moved.start)<dayStart()?P.addDays(moved.occurrence,-1):moved.occurrence;
      if(!days.includes(date))go(date);else select(date);
      ui.root.querySelector(`[data-event-id="${CSS.escape(moved.id)}"][data-occurrence="${moved.occurrence}"]`)?.focus({preventScroll:true});
    });
  }
  function toggleDone(row) {
    P.set(s => {
      const event = s.events.find(e => e.id === row.event.id);
      if (!event) return;
      const done = event.doneDates || [];
      event.doneDates = done.includes(row.occurrence) ? done.filter(d => d !== row.occurrence) : [...done, row.occurrence];
    }, 'events');
  }
  function repeatLabel(repeat) {
    if (P.repeatLabel) return P.repeatLabel(repeat);
    const days = [...new Set(repeat?.days || [])].sort((a,b)=>a-b);
    return days.length === 7 ? 'каждый день' : days.join(',') === '1,2,3,4,5' ? 'по будням' : days.map(d=>DAY_NAMES[d-1]).join(', ');
  }
  function eventNode(row, timed) {
    const { event, occurrence } = row;
    const done = (event.doneDates || []).includes(occurrence);
    const node = E('div', `wk-event wk-kind-${['me', 'people'].includes(event.kind) ? event.kind : 'work'}${done ? ' wk-done' : ''}${timed ? '' : ' wk-untimed'}`);
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.dataset.eventId = event.id; node.dataset.occurrence = occurrence;
    node.setAttribute('aria-label', `${event.title}, ${event.start || 'без времени'}${done ? ', сделано' : ''}. Enter: изменить. Alt и стрелки: перенести. Alt Shift и стрелки: длительность`);
    const title = E('span', 'wk-event-title', event.title);
    const meta = E('span', 'wk-event-time', timed ? `${event.start} · ${event.dur} мин${event.repeat ? ` · ${repeatLabel(event.repeat)}` : ''}` : event.repeat ? repeatLabel(event.repeat) : '');
    const check = P.button('', e => { e.stopPropagation(); toggleDone(row); }, 'wk-check', done ? 'Снять отметку' : 'Отметить сделанным');
    check.setAttribute('aria-pressed', String(done)); check.append(P.icon('check'));
    node.append(title, meta, check);
    node.addEventListener('click', e => { if (!e.target.closest('button') && !node._suppressClick) edit(row); });
    node.addEventListener('keydown', e => {
      if (e.target !== node) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); edit(row); return; }
      if (!e.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey && timed && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        const dur = P.clamp(event.dur + (e.key === 'ArrowUp' ? -15 : 15), 15, Math.min(1440, endMinute - row.minute));
        changeOccurrence(row, { dur }, `Длительность ${dur} мин`);
      } else {
        let date = row.date, minute = row.minute;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') date = P.addDays(date, e.key === 'ArrowLeft' ? -1 : 1);
        else if (timed) minute = P.clamp(minute + (e.key === 'ArrowUp' ? -15 : 15), startMinute, endMinute - 15);
        changeOccurrence(row, { date: actualDate(date, minute || 0), start: minute === null ? null : time(minute) }, `Перенесено на ${DAY_NAMES[P.weekday(date) - 1]} ${minute === null ? 'без времени' : time(minute)}`);
      }

    });
    if (timed) {
      const resize = P.button('', null, 'wk-resize', 'Изменить длительность перетаскиванием');
      resize.tabIndex = -1; resize.append(E('i')); node.append(resize);
    }
    node.addEventListener('pointerdown', e => pointerDown(e, row, node));
    return node;
  }
  // Greedy lanes inside connected overlap groups keep chains from covering each other.
  function layout(rows) {
    const sorted = rows.slice().sort((a, b) => a.minute - b.minute || b.event.dur - a.event.dur);
    let group = [], until = -Infinity;
    const finish = () => {
      const lanes = [];
      for (const row of group) {
        let lane = lanes.findIndex(end => end <= row.minute);
        if (lane === -1) lane = lanes.length;
        row.lane = lane;
        lanes[lane] = row.minute + Math.max(row.event.dur, 40 / SCALE);
      }
      group.forEach(row => { row.lanes = lanes.length; });
    };
    for (const row of sorted) {
      if (row.minute >= until) { finish(); group = []; until = -Infinity; }
      group.push(row); until = Math.max(until, row.minute + Math.max(row.event.dur, 40 / SCALE));
    }
    finish(); return sorted;
  }
  function renderEvents() {
    const focus = document.activeElement?.closest('.wk-event');
    const focusId = focus?.dataset.eventId, focusDate = focus?.dataset.occurrence;
    const previousStart = startMinute, scroll = ui.viewport.scrollTop;
    const all = range();
    ui.grid.style.height = `${(endMinute - startMinute) * SCALE + 40}px`;
    ui.grid.replaceChildren(); ui.allDay.replaceChildren(E('span', 'wk-all-label mono', 'Без времени'));
    const ruler = E('div', 'wk-ruler');
    for (let minute = startMinute; minute < endMinute; minute += HOUR) {
      const label = E('span', 'wk-hour', time(minute)); label.style.top = `${(minute - startMinute) * SCALE}px`; ruler.append(label);
    }
    ui.grid.append(ruler);
    all.forEach((rows, i) => {
      const date = days[i], cell = E('div', 'wk-all-cell'), column = E('div', 'wk-column');
      for (const node of [cell, column]) { node.dataset.weekDate = date; node.classList.toggle('wk-today', date === P.today()); }
      cell.setAttribute('aria-label', `${shortDate(date)}, без времени`);
      const untimed = rows.filter(row => row.minute === null);
      if (!untimed.length) cell.append(P.button('+', () => edit(null, date, null), 'wk-empty-add', `Добавить без времени на ${shortDate(date)}`));
      else untimed.forEach(row => cell.append(eventNode(row, false)));
      column.setAttribute('aria-label', shortDate(date));
      const ghost = E('span', 'wk-slot-hint'); ghost.hidden = true; column.append(ghost);
      let tap = null, slot = null;
      const at = e => snap(startMinute + (e.clientY - column.getBoundingClientRect().top) / SCALE);
      column.addEventListener('pointermove', e => {
        if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = null;
        ghost.hidden = e.pointerType !== 'mouse' || !!e.buttons || !!e.target.closest('.wk-event');
        if (!ghost.hidden) { const minute = at(e); ghost.textContent = `+ ${time(minute)}`; ghost.style.top = `${(minute - startMinute) * SCALE}px`; }
      });
      column.addEventListener('pointerleave', () => { ghost.hidden = true; tap = null; });
      column.addEventListener('pointercancel', () => { tap = null; });
      column.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.wk-event')) return;
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY, when: Date.now(), scroll: ui.viewport.scrollTop };
      });
      column.addEventListener('pointerup', e => {
        const start = tap; tap = slot = null; ghost.hidden = true;
        if (!start || start.id !== e.pointerId || Date.now() - start.when > 350 || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6 || Math.abs(ui.viewport.scrollTop - start.scroll) > 2 || e.target.closest('.wk-event')) return;
        slot = at(e);
      });
      // Окно открываем на click: в Safari касание после pointerup даёт ещё click, и он попадал в «Отмена» уже открытого окна.
      column.addEventListener('click', e => { const minute = slot; slot = null; if (minute !== null && !e.target.closest('.wk-event')) edit(null, date, minute); });
      layout(rows.filter(row => row.minute !== null)).forEach(row => {
        const node = eventNode(row, true);
        node.style.top = `${(row.minute - startMinute) * SCALE}px`;
        node.style.height = `${Math.max(40, Math.min(row.event.dur, endMinute - row.minute) * SCALE - 3)}px`;
        node.style.left = `calc(${100 * row.lane / row.lanes}% + 4px)`;
        node.style.width = `calc(${100 / row.lanes}% - 8px)`;
        node.classList.toggle('wk-compact', row.event.dur < 50);
        column.append(node);
      });
      ui.allDay.append(cell); ui.grid.append(column);
    });
    ui.empty.hidden = all.some(rows => rows.length);
    select(selected); updateNow();
    if (Number.isFinite(previousStart)) ui.viewport.scrollTop = Math.max(0, scroll + (previousStart - startMinute) * SCALE);
    if (focusId) ui.root.querySelector(`[data-event-id="${CSS.escape(focusId)}"][data-occurrence="${focusDate}"]`)?.focus({ preventScroll: true });
  }
  function summary(dates) {
    let done = 0, total = 0, move = 0, pages = 0, habits = 0;
    const sleeps = [];
    dates.forEach(date => {
      const day = P.getDay(date), events = occurrences(date);
      total += day.top.length + events.length;
      done += day.top.filter(t => t.done).length + events.filter(r => (r.event.doneDates || []).includes(r.occurrence)).length;
      if (day.sleep !== null) sleeps.push(day.sleep);
      move += day.move; pages += day.pages;
      habits += P.state.habits.filter(h => day.habits[h.id]).length;
    });
    return { done: total ? Math.round(done / total * 100) : null, sleep: sleeps.length ? Math.round(sleeps.reduce((a, b) => a + b, 0) / sleeps.length * 10) / 10 : null, move, pages, habits: P.state.habits.length ? Math.round(habits / (P.state.habits.length * dates.length) * 100) : 0 };
  }
  function renderSummary() {
    ui.rings.replaceChildren();
    const habits = P.state.habits;
    days.forEach((date, index) => {
      const future = date > P.today();
      const value = !future && habits.length ? Math.round(habits.filter(h => P.getDay(date).habits[h.id]).length / habits.length * 100) : 0;
      const button = P.button('', () => select(date), 'wk-habit-day', `${shortDate(date)}: ${future ? 'впереди' : `привычки ${value}%`}`);
      button.classList.toggle('wk-today', date === P.today());
      const ring = E('div', 'wk-habit-ring');
      ring.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="wk-ring-track" cx="32" cy="32" r="27"/><circle class="wk-ring-fill" cx="32" cy="32" r="27" pathLength="100"/></svg>';
      ring.querySelector('.wk-ring-fill').style.strokeDashoffset = 100 - value;
      ring.append(E('strong', '', future ? '–' : `${value}`));
      if (!future) ring.append(E('span', '', '%'));
      button.append(E('span', 'mono', DAY_NAMES[index]), ring); ui.rings.append(button);
    });
    ui.habits.querySelector('.card-hint').textContent = habits.length ? `${habits.length} ${P.plural(habits.length, ['привычка', 'привычки', 'привычек'])}` : 'добавь в «Сегодня»';
    const current = summary(days), previous = summary(days.map(date => P.addDays(date, -7)));
    const reading = P.state.book.title?.trim() || P.state.book.total > 0 || Object.values(P.state.days).some(d => d.pages > 0);
    const hasPrevious = days.some(date => { const d = P.addDays(date, -7); return P.state.days[d] || occurrences(d).length; });
    const definitions = [['done', 'Сделано', '%'], ['sleep', 'Сон в среднем', 'ч'], ['move', 'Движение', 'мин'], reading ? ['pages', 'Страницы', 'стр'] : ['habits', 'Привычки, %', '%']];
    definitions.forEach(([key, title, unit], index) => {
      const card = ui.metrics.children[index], value = current[key], before = previous[key];
      card.querySelector('.wk-metric-label').textContent = title;
      card.querySelector('strong').textContent = value === null ? '–' : String(value).replace('.', ',');
      card.querySelector('strong').classList.toggle('wk-metric-empty', value === null);
      card.querySelector('.wk-unit').textContent = key === 'sleep' && value === null ? '' : unit;
      const delta = value === null || before === null ? null : Math.round((value - before) * 10) / 10;
      card.querySelector('.wk-comparison').textContent = !hasPrevious || delta === null ? 'первая неделя' : delta === 0 ? 'как на прошлой' : `${delta > 0 ? '↑' : '↓'} ${String(Math.abs(delta)).replace('.', ',')} ${key === 'done' || key === 'habits' ? 'п.п.' : unit}`;
    });
  }
  function updateNow() {
    if (!ui) return;
    ui.grid.querySelector('.wk-now')?.remove();
    const today = P.today(), now = P.now(), minute = timelineMinute(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    const column = [...ui.grid.querySelectorAll('.wk-column')].find(node => node.dataset.weekDate === today);
    if (column && minute >= startMinute && minute < endMinute) {
      const line = E('div', 'wk-now'); line.style.top = `${(minute - startMinute) * SCALE}px`;
      line.append(E('span', '', `${time(minute)} · сейчас`)); column.append(line);
    }
    ui.root.querySelectorAll('[data-week-date]').forEach(node => node.classList.toggle('wk-today', node.dataset.weekDate === today));
    ui.header.querySelectorAll('.wk-day').forEach((node, i) => { node.querySelector('.wk-day-note').textContent = node.dataset.weekDate === today ? 'сегодня' : ''; });
  }
  function scrollToNow() {
    const now = P.now(), minute = timelineMinute(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    const earliest = Math.min(minute, ...occurrences(P.today()).filter(row=>row.minute !== null).map(row=>row.minute));
    ui.viewport.scrollTop = Math.max(0, (earliest - 30 - startMinute) * SCALE);
  }
  const snap = minute => P.clamp(Math.round(minute / 15) * 15, startMinute, endMinute - 15);
  function pointerDown(e, row, node) {
    if (e.button !== 0 || e.target.closest('.wk-check')) return;
    cancelDrag();
    const resize = !!e.target.closest('.wk-resize');
    drag = { row, node, resize, pointerId: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, active: false, touch: e.pointerType === 'touch', offset: row.minute === null ? 0 : (e.clientY - node.getBoundingClientRect().top) / SCALE };
    if (drag.touch) drag.timer = setTimeout(() => { if (drag) beginDrag(); }, 380);
    else e.preventDefault();
  }
  function beginDrag() {
    if (!drag || drag.active) return;
    drag.active = true; drag.node._suppressClick = true;
    const rect = drag.node.getBoundingClientRect();
    drag.clone = drag.node.cloneNode(true); drag.clone.classList.add('wk-lifted'); drag.clone.removeAttribute('tabindex'); drag.clone.setAttribute('aria-hidden', 'true');
    drag.clone.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
    drag.offset = drag.row.minute === null ? 0 : (drag.y - rect.top) / SCALE;
    document.body.append(drag.clone); drag.node.classList.add('wk-source');
    drag.ghost = E('div', 'wk-drop'); drag.ghost.append(E('span'));
    document.body.classList.add('wk-dragging');
    try { drag.node.setPointerCapture(drag.pointerId); } catch (_) { /* Synthetic pointers have no capture. */ }
    drag.frame = requestAnimationFrame(autoScroll);
    moveDrag(drag.lastX, drag.lastY);
  }
  function autoScroll() {
    if (!drag?.active) return;
    const rect = ui.viewport.getBoundingClientRect();
    if (drag.lastX >= rect.left && drag.lastX <= rect.right && drag.lastY > rect.top - 30 && drag.lastY < rect.bottom + 30) {
      const speed = drag.lastY < rect.top + 44 ? -12 : drag.lastY > rect.bottom - 44 ? 12 : 0;
      if (speed) { ui.viewport.scrollTop += speed; moveDrag(drag.lastX, drag.lastY); }
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }
  function moveDrag(x, y) {
    if (!drag?.active) return;
    drag.lastX = x; drag.lastY = y;
    drag.clone.style.transform = drag.resize ? 'translateY(-2px)' : `translate(${x - drag.x}px,${y - drag.y - 5}px) rotate(-1deg)`;
    const bounds = ui.viewport.getBoundingClientRect();
    const dayButton = !drag.resize && matchMedia('(max-width:700px)').matches ? [...ui.header.querySelectorAll('.wk-day')].find(node => { const r = node.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y <= r.bottom; }) : null;
    if (dayButton) select(dayButton.dataset.weekDate);
    let column = [...ui.grid.querySelectorAll('.wk-column')].find(node => { const r = node.getBoundingClientRect(); return r.width && x >= r.left && x < r.right; });
    if (dayButton) column = [...ui.grid.querySelectorAll('.wk-column')].find(node => node.dataset.weekDate === dayButton.dataset.weekDate);
    if (drag.resize) column = [...ui.grid.querySelectorAll('.wk-column')].find(node => node.dataset.weekDate === drag.row.date);
    if (!column || (!dayButton && (y < bounds.top - 25 || y > bounds.bottom + 30))) { drag.target = null; drag.ghost.remove(); return; }
    const rect = column.getBoundingClientRect(), raw = startMinute + (y - rect.top) / SCALE;
    const minute = drag.resize ? drag.row.minute : dayButton ? (drag.target?.minute ?? drag.row.minute ?? 600) : snap(raw - drag.offset);
    const dur = drag.resize ? P.clamp(Math.round((raw - minute) / 15) * 15, MIN_DURATION, Math.min(1440, endMinute - minute)) : drag.row.event.dur;
    drag.target = { date: column.dataset.weekDate, minute, dur };
    drag.ghost.style.top = `${(minute - startMinute) * SCALE}px`;
    drag.ghost.style.height = `${Math.max(40, Math.min(dur, endMinute - minute) * SCALE - 3)}px`;
    drag.ghost.firstChild.textContent = drag.resize ? `${time(minute)}–${time(minute + dur)} · ${dur} мин` : `${DAY_NAMES[P.weekday(drag.target.date) - 1]} ${time(minute)}`;
    column.append(drag.ghost);
    if (drag.resize) drag.clone.style.height = `${Math.max(40, dur * SCALE - 3)}px`;
  }
  function pointerMove(e) {
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.lastX = e.clientX; drag.lastY = e.clientY;
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      if (drag.touch) { cancelDrag(); return; }
      beginDrag();
    }
    if (drag?.active) { e.preventDefault(); moveDrag(e.clientX, e.clientY); }
  }
  function pointerUp(e) {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { target, row, resize, active } = drag;
    cancelDrag();
    if (!active || !target) return;
    const patch = resize ? { dur: target.dur } : { date: actualDate(target.date, target.minute), start: time(target.minute) };
    if (resize ? patch.dur === row.event.dur : patch.date === row.occurrence && patch.start === row.event.start) return;
    changeOccurrence(row, patch, resize ? `Длительность ${target.dur} мин` : `Перенесено на ${DAY_NAMES[P.weekday(target.date) - 1]} ${time(target.minute)}`);
  }
  function cancelDrag() {
    if (!drag) return;
    clearTimeout(drag.timer); cancelAnimationFrame(drag.frame);
    drag.clone?.remove(); drag.ghost?.remove(); drag.node.classList.remove('wk-source');
    const node = drag.node;
    try { if (node.hasPointerCapture(drag.pointerId)) node.releasePointerCapture(drag.pointerId); } catch (_) { /* Pointer already released. */ }
    setTimeout(() => { node._suppressClick = false; }, 0);
    document.body.classList.remove('wk-dragging'); drag = null;
  }
  function render(root) {
    lifecycle?.abort(); lifecycle = new AbortController();
    anchor = P.today(); days = P.week(anchor); selected = anchor;
    const wrap = E('div', 'week-screen'); root.append(wrap);
    const toolbar = E('section', 'wk-toolbar');
    const heading = E('div', 'wk-heading'), eyebrow = E('div', 'wk-eyebrow mono', 'ТВОЯ НЕДЕЛЯ'), year = E('span', 'mono');
    const rangeText = E('h1', 'wk-range'); eyebrow.append(year); heading.append(eyebrow, rangeText);
    const nav = E('div', 'wk-navigation');
    nav.append(P.iconButton('left', 'Предыдущая неделя', () => go(P.addDays(days[0], -7), P.addDays(selected, -7))), P.button('Эта неделя', () => { go(P.today()); scrollToNow(); }, 'soft'), P.iconButton('right', 'Следующая неделя', () => go(P.addDays(days[0], 7), P.addDays(selected, 7))));
    const quick = E('form', 'wk-quick'), input = E('input'); input.id = 'week-quick-input'; input.placeholder = 'Напиши как говоришь'; input.setAttribute('aria-label', 'Добавить событие обычной фразой'); input.autocomplete = 'off';
    const submit = E('button', 'primary'); submit.type = 'submit'; submit.setAttribute('aria-label', 'Добавить событие'); submit.append(P.icon('plus'));
    const entry = E('div', 'wk-entry'); entry.append(input, submit);
    const chips = E('div', 'wk-examples');
    ['созвон завтра в 14', 'прогулка в пт в 18:30', 'почитать в 00:30'].forEach(text => chips.append(P.button(text, () => { input.value = text; input.focus(); }, 'wk-chip')));
    quick.append(entry, chips);
    quick.addEventListener('submit', e => {
      e.preventDefault(); const text = input.value.trim(); if (!text) { input.focus(); return; }
      const parsed = P.parse(text); if (!parsed.title) { P.toast('Добавь название события'); return; }
      const date = parsed.date || selected;
      P.editEvent(null,date,{ title: parsed.title, start: parsed.start, dur: parsed.dur, repeat: parsed.repeat });
      input.value = '';
      const displayDate = parsed.start && minutes(parsed.start) < dayStart() ? P.addDays(date, -1) : date;
      if (!days.includes(displayDate)) go(displayDate); else select(displayDate);
      if (parsed.start) ui.viewport.scrollTop = Math.max(0, (timelineMinute(parsed.start) - startMinute) * SCALE - ui.viewport.clientHeight / 3);
    });
    toolbar.append(heading, nav, quick);
    const calendar = E('section', 'card wk-calendar');
    const header = E('div', 'wk-day-header'), allDay = E('div', 'wk-all-day');
    const viewport = E('div', 'wk-viewport'); viewport.tabIndex = 0; viewport.setAttribute('aria-label', 'Расписание недели, прокручивается по часам');
    const grid = E('div', 'wk-time-grid'); viewport.append(grid);
    const frame = E('div', 'wk-grid-frame'), empty = E('div', 'wk-empty-week');
    empty.append(E('strong', '', 'Здесь пока свободно'), E('span', '', 'Нажми на любое время или напиши сверху как говоришь'));
    frame.append(viewport, empty);
    const helper = E('div', 'wk-calendar-foot'); helper.append(E('span', 'wk-desktop-help', 'Нажми на пустое место – новое дело. Дело можно перетащить, за нижний край – продлить'), E('span', 'wk-mobile-help', 'Нажми на время – новое дело. Подержи дело, чтобы перетащить'));
    const legend = E('div', 'wk-legend'); const labels=P.view?.kinds?.() || {work:'Работа',me:'Для себя',people:'Близкие'}; for(const key of ['work','me','people'])legend.append(E('span',`wk-legend-${key}`,labels[key])); helper.append(legend);
    calendar.append(header, allDay, frame, helper);
    const bottom = E('div', 'wk-bottom'), habits = P.card('week-habits', 'Привычки недели', 'habit'), rings = E('div', 'wk-rings'); habits.append(rings);
    const stats = P.card('week-stats', 'Неделя в цифрах', 'move', 'к прошлой неделе'), metrics = E('div', 'wk-metrics');
    for (let i = 0; i < 4; i++) {
      const metric = E('div', 'wk-metric'), value = E('div', 'wk-metric-value'); value.append(E('strong'), E('span', 'wk-unit'));
      metric.append(E('span', 'wk-metric-label'), value, E('span', 'wk-comparison')); metrics.append(metric);
    }
    stats.append(metrics); bottom.append(habits, stats); wrap.append(toolbar, calendar, bottom);
    ui = { root: wrap, range: rangeText, year, header, calendar, allDay, viewport, grid, empty, habits, rings, metrics };
    renderDays(); renderEvents(); renderSummary(); scrollToNow();
    listen(window, 'pointermove', pointerMove, { passive: false }); listen(window, 'pointerup', pointerUp);
    listen(window, 'pointercancel', cancelDrag); listen(window, 'blur', cancelDrag);
    listen(window, 'keydown', e => { if (e.key === 'Escape') cancelDrag(); });
    listen(calendar, 'pointerdown', e => { if (e.pointerType === 'touch' && !e.target.closest('.wk-event') && (!e.target.closest('button') || e.target.closest('.wk-day'))) swipe = { x: e.clientX, y: e.clientY }; });
    listen(window, 'pointerup', e => {
      if (swipe && matchMedia('(max-width:700px)').matches) {
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          suppressSwipeClick = true; setTimeout(() => { suppressSwipeClick = false; }, 0);
          const date = P.addDays(selected, dx < 0 ? 1 : -1);
          if (days.includes(date)) select(date); else go(date);
        }
      }
      swipe = null;
    });
    listen(window, 'pointercancel', () => { swipe = null; });
    listen(ui.header, 'click', e => { if (suppressSwipeClick) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
  }
  P.screens.week = {
    title: 'Неделя', icon: 'calendar', render,
    update(what) {
      if (!ui) return;
      const parts = Array.isArray(what) ? what : [what];
      if (parts.every(part => ['theme', 'decor'].includes(part))) return;
      if (parts.includes('clock')) { updateNow(); return; }
      if (drag) cancelDrag();
      renderEvents(); renderSummary();
    },
    destroy() { cancelDrag(); lifecycle?.abort(); ui = null; swipe = null; }
  };
})();
