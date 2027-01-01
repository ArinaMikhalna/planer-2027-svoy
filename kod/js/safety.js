/* Сохранность записей: что случилось с хранилищем, точка возврата, «стереть всё», согласие на голос.
   Сама логика хранения – в core.js, здесь только экраны и вопросы. Тексты людей – только через textContent. */
(() => {
  'use strict';
  const P = PL, E = P.el, B = P.button, Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  let strip, screen, shown = null;

  // Вопрос с ответом «да» или «нет»; Escape и «Отмена» – это «нет».
  const ask = options => new Promise(resolve => {
    const dialog = document.getElementById('editor'); let yes = false;
    if (dialog.open) dialog.close();
    P.dialog({ ...options, onSave() { yes = true; } });
    const closed = () => { if (dialog.open) return; dialog.removeEventListener('close', closed); resolve(yes); };
    dialog.addEventListener('close', closed);
  });
  const when = date => { const [day, time = ''] = date.split('T'); return P.validDate(day) ? `${P.date(day).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}${time ? ', ' + time : ''}` : 'прошлого раза'; };
  const row = (...nodes) => { const box = E('div', 'safety-actions'); box.append(...nodes); return box; };
  function copyButton(cls = 'soft') {
    const button = B('Сохранить копию', async () => { button.disabled = true; try { button.textContent = await P.backup.save() ? 'Копия сохранена' : 'Сохранить копию'; } finally { button.disabled = false; } }, cls);
    return button;
  }
  async function downloadRaw(raw) {
    try { await P.deliver(`Планер 2027 – записи как есть ${P.today()}.txt`, raw); return true; }
    catch (error) { if (error.name !== 'AbortError') P.toast('Не удалось скачать · попробуй ещё раз'); return false; }
  }
  const count = (n, words) => `${n} ${P.plural(n, words)}`;
  function summary(s) {
    const days = Object.keys(s.days).length, parts = [];
    if (days) parts.push(count(days, ['день', 'дня', 'дней']));
    if (s.events.length) parts.push(count(s.events.length, ['дело в плане', 'дела в плане', 'дел в плане']));
    if (s.goals.length) parts.push(count(s.goals.length, ['цель', 'цели', 'целей']));
    if (s.notes.length) parts.push(count(s.notes.length, ['заметка', 'заметки', 'заметок']));
    return parts.length ? `В копии: ${parts.join(', ')}` : 'В копии пока нет дел, целей и заметок';
  }

  const stripText = {
    blocked: ['Записи не сохранятся', 'Браузер не даёт планеру ничего хранить, так бывает в приватном окне. Закроешь страницу – всё пропадёт. Открой планер в обычном окне или сохрани копию перед выходом'],
    full: ['Последние правки не сохранены', 'В памяти браузера кончилось место. Сначала сохрани копию, потом удали лишнее'],
    foreign: ['Эта вкладка отстала', 'Записи изменились в другой вкладке, и правки отсюда не сохраняются. Сохрани копию и обнови страницу']
  };
  function drawStrip(kind) {
    const [title, text] = stripText[kind], box = E('div', 'safety-strip-text'), actions = row(copyButton('primary'));
    box.append(E('strong', '', title), E('p', '', text));
    if (kind === 'foreign') actions.append(B('Обновить страницу', () => location.reload(), 'soft'));
    if (kind === 'full' && (P.device.get('before') !== null || P.device.get('broken') !== null)) actions.append(B('Удалить запасную версию', async () => {
      if (!await ask({ title: 'Удалить запасную версию?', text: 'Место освободится, но вернуть прежние записи из неё будет нельзя', accept: 'Удалить' })) return;
      P.device.drop('before'); P.device.drop('broken');
      if (P.store.save()) P.toast('Место нашлось, записи сохранены'); else { shown = null; P.safety.sync(); }
    }, 'soft'));
    strip = E('section', 'card safety-strip'); strip.setAttribute('role', 'alert'); strip.append(box, actions);
  }
  function drawScreen(kind) {
    const card = E('section', 'card start-card safety-card'), art = E('div', 'start-art'), body = E('div', 'start-body'), footer = E('div', 'start-footer');
    art.style.backgroundImage = 'var(--art-box)'; art.setAttribute('aria-hidden', 'true');
    const heading = E('h1', '', kind === 'broken' ? 'Записи не читаются' : 'Не нашлись настройки'); heading.id = 'safety-title'; heading.tabIndex = -1; body.append(heading);
    if (kind === 'broken') {
      body.append(E('p', 'start-subtitle', 'Записи в этом браузере повреждены, поэтому планер их не показывает и ничего в них не меняет. Сначала скачай их как есть, потом выбери, что делать дальше'),
        E('p', 'muted', 'Скачанный файл можно отдать тому, кто поможет его починить. В нём все твои записи'));
      const choices = row(B('Открыть копию', () => P.backup.load(), 'soft')), point = P.restore.info();
      if (point) choices.append(B(`Вернуть версию от ${when(point.date)}`, () => P.safety.undoReplace(), 'soft'));
      choices.append(B('Начать заново', async () => {
        if (!await ask({ title: 'Начать заново?', text: 'Планер откроется пустым. Повреждённые записи останутся в этом браузере отдельно, их можно будет скачать на экране «Я»', accept: 'Начать заново' })) return;
        if (P.startOver() === 'no-room' && await P.safety.confirmNoRoom('Начать без них')) P.startOver(true);
      }, 'soft'));
      body.append(choices); footer.append(B('Скачать мои записи как есть', () => downloadRaw(P.brokenRaw), 'primary start-next'));
    } else {
      body.append(E('p', 'start-subtitle', 'Планер не видит PLANER_KEY – имя, под которым лежат записи. Сами записи на месте, планер их не трогал. Верни файл настроек как был и обнови страницу'));
      footer.append(B('Обновить страницу', () => location.reload(), 'primary start-next'));
    }
    card.append(art, body, footer); screen = E('div', 'start-overlay safety-overlay'); screen.setAttribute('role', 'dialog'); screen.setAttribute('aria-modal', 'true'); screen.setAttribute('aria-labelledby', heading.id);
    screen.append(card); document.body.append(screen); requestAnimationFrame(() => heading.focus({ preventScroll: true }));
  }

  P.safety = {
    ask, when,
    // Показать или убрать полосу и экран по P.trouble. Вызывать можно сколько угодно раз.
    sync() {
      if (!P.state) return; // PL.init зовёт ещё раз, когда записи прочитаны
      const kind = P.trouble, full = kind === 'broken' || kind === 'settings';
      if (kind !== shown) {
        strip?.remove(); screen?.remove(); strip = screen = null; shown = kind;
        if (full) drawScreen(kind); else if (kind) drawStrip(kind);
      }
      const app = document.querySelector('.app');
      if (full) { app.inert = true; document.body.classList.add('setting-up'); }
      else if (!document.querySelector('.start-overlay')) { app.inert = false; document.body.classList.remove('setting-up'); }
      const setup = document.querySelector('.start-overlay:not(.safety-overlay)');
      setup?.classList.toggle('has-strip', !!strip);
      if (strip) { if (setup) { if (strip.parentNode !== setup) setup.prepend(strip); } else if (!strip.isConnected || strip.parentNode !== app) document.getElementById('screen').before(strip); }
    },
    confirmImport(next) {
      const broken = P.trouble === 'broken';
      if (!broken && !P.hasRecords(P.state)) return true;
      return ask({ title: broken ? 'Открыть эту копию?' : 'Заменить записи на этом устройстве?', accept: broken ? 'Открыть копию' : 'Заменить',
        text: [summary(next), broken ? 'Повреждённые записи останутся в этом браузере отдельно' : 'Нынешние записи останутся запасной версией, их можно будет вернуть на экране «Я»'] });
    },
    confirmNoRoom(accept) {
      const raw = P.brokenRaw, save = raw === null ? copyButton() : B('Скачать записи как есть', () => downloadRaw(raw), 'soft');
      return ask({ title: 'Не хватает места для запасной версии', text: 'Если продолжить, вернуть нынешние записи будет нельзя. Сначала сохрани их в файл', body: row(save), accept });
    },
    async undoReplace() {
      let result = P.restore.apply();
      if (result === 'no-room') { if (!await P.safety.confirmNoRoom('Вернуть всё равно')) return false; result = P.restore.apply(true); }
      P.toast({ ok: 'Вернули как было', memory: 'Вернули, но браузер не смог это сохранить · сохрани копию', 'too-big': 'Не поместилось в память браузера · записи остались прежними', nothing: 'Запасной версии уже нет' }[result]);
      return result === 'ok';
    },
    async erase() {
      let keep = true;
      const toggle = B('', () => { keep = !keep; toggle.setAttribute('aria-checked', String(keep)); }, 'switch'), line = E('div', 'safety-option'), words = E('div');
      toggle.setAttribute('role', 'switch'); toggle.setAttribute('aria-label', 'Оставить запасную версию'); toggle.setAttribute('aria-checked', 'true'); toggle.append(E('span'));
      words.append(E('span', '', 'Оставить запасную версию'), E('small', 'muted', 'В этом браузере, если передумаешь. На чужом устройстве выключи'));
      line.append(words, toggle); const body = E('div'); body.append(row(copyButton()), line);
      if (!await ask({ title: 'Стереть всё с этого устройства?', text: ['Пропадут дела, заметки, цели, привычки и настройки планера в этом браузере. Скачанные файлы копий останутся', ...(window.PLANER_NABOR ? ['Файлы nastroyki.js и moy-god.js в папке планера тоже останутся, их удали отдельно'] : [])], body, accept: 'Стереть всё' })) return false;
      if (P.eraseAll(keep) === 'no-room') { if (!await P.safety.confirmNoRoom('Стереть без возврата')) return false; keep = false; P.eraseAll(false); }
      if (keep && P.restore.info()) P.toast('Записи стёрты', () => P.safety.undoReplace(), 'Вернуть как было'); else P.toast('Записи стёрты');
      return true;
    },
    // Строки для карточки копии: запасная версия и нечитаемые записи. Пусто, если их нет.
    cardRows() {
      const box = E('div', 'safety-rows');
      const draw = () => {
        box.replaceChildren(); const point = P.restore.info(), raw = P.device.get('broken');
        const line = (text, ...buttons) => { const item = E('div', 'safety-row'); item.append(E('p', '', text), row(...buttons)); box.append(item); };
        const remove = (name, text) => B('Удалить', async () => { if (!await ask({ title: 'Удалить навсегда?', text, accept: 'Удалить' })) return; P.device.drop(name); draw(); }, 'soft');
        if (point) line(`Есть запасная версия от ${when(point.date)}`, B('Вернуть как было', () => P.safety.undoReplace(), 'soft'), remove('before', 'Вернуть записи из этой запасной версии будет нельзя'));
        if (raw !== null) line('Есть записи, которые не прочитались', B('Скачать как есть', () => downloadRaw(raw), 'soft'), remove('broken', 'Нечитаемые записи пропадут из браузера. Скачай их, если ещё не сделали это'));
        box.hidden = !box.children.length;
      };
      draw(); return box;
    },
    // Safari стирает записи сайта после недели без захода, если сайт не установлен. Куда его добавить – или '', если это не тот случай.
    get installPlace() {
      const agent = navigator.userAgent, safari = /iPhone|iPad/.test(agent) || /Safari\//.test(agent) && !/Chrom|Android/.test(agent);
      if (!safari || !location.protocol.startsWith('http') || navigator.standalone || matchMedia('(display-mode: standalone)').matches) return '';
      return /iPhone|iPad/.test(agent) || navigator.maxTouchPoints > 1 ? 'на экран «Домой»' : 'в Dock';
    }
  };

  P.voice = {
    supported: !!Speech, Speech,
    // '1' можно, '0' выключен, null ещё не спрашивали. Живёт на устройстве и в копию не попадает.
    get state() { return P.device.get('voice'); },
    async allow() {
      if (P.voice.state === '1') return true;
      const yes = await ask({ title: 'Голос распознаёт браузер', accept: 'Включить голос', cancel: 'Не сейчас',
        text: ['Планер звук не записывает и не хранит. Но чтобы превратить речь в текст, Chrome может отправить звук на серверы Google, а Safari – на серверы Apple', 'Выключить голос можно на экране «Я»'] });
      if (yes) P.device.set('voice', '1');
      return yes;
    },
    off() { P.device.set('voice', '0'); }
  };
})();
