/* Скин: настоящий снег на карточках и объёмные предметы. */
(function () {
  'use strict';
  const P = window.PL, root = document.documentElement;
  const has = name => { const v = getComputedStyle(root).getPropertyValue(name).trim(); return v && v !== 'none'; };
  const ART = { word: 'rocket', win: 'cup', book: 'book', sleep: 'moon', streaks: 'medal' };
  const MINI = { hero: 'star', brain: 'chat', top: 'target', water: 'drop', sleep: 'moon', move: 'dumbbell', later: 'box', win: 'cup', feeling: 'heart', book: 'book', streaks: 'medal', word: 'rocket' };
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  function snow(card, i) {
    let cap = card.querySelector(':scope>.snow-real');
    if (!P.state?.profile.decor || !has('--sneg-1')) { cap?.remove(); return; }
    if (cap) return;
    const n = hash((card.dataset.card || '') + i) + i * 5;
    cap = P.el('div', 'snow-real'); cap.setAttribute('aria-hidden', 'true');
    cap.style.backgroundImage = `var(--sneg-${n % 3 + 1})`;
    cap.style.backgroundSize = 'auto 100%';
    cap.style.backgroundPosition = `${(n >> 3) % 100}% 0`;
    if (n % 2) cap.style.transform = 'scaleX(-1)';
    card.append(cap);
    const fit = () => { const w = cap.clientWidth, ratio = n % 3 === 1 ? 10 : 12; /* вторая полоска выше и потому короче */ cap.style.backgroundSize = w > cap.clientHeight * ratio * .6 ? '100% 100%' : 'auto 100%'; };
    requestAnimationFrame(fit); new ResizeObserver(fit).observe(card);
  }
  const GOALS = [[/деньг|доход|выруч|накоп|₽|\$/i, 'coins'], [/клуб|люд|подписч|клиент/i, 'heart'], [/книг|чита/i, 'book'], [/сми|публикац|пресс|статья/i, 'mic'], [/охват|просмотр|лиц/i, 'eye'], [/аватар|ии|робот|продукт/i, 'robot'], [/спорт|тело|бег|зал/i, 'dumbbell'], [/сон/i, 'moon']];
  function nameFor(card) {
    if (card.classList.contains('start-card')) return null;
    if (card.classList.contains('card-goal')) { const t=card.querySelector('.today-goal-title')?.textContent || ''; return (GOALS.find(([re])=>re.test(t)) || [0,'target'])[1]; }
    if (card.classList.contains('year-hero')) return 'rocket';
    if (card.classList.contains('year-goal') && !card.classList.contains('year-empty-goal')) { const t = card.querySelector('h2')?.textContent || ''; return (GOALS.find(([re]) => re.test(t)) || [0, 'target'])[1]; }
    return ART[card.dataset.card];
  }
  function art(card) {
    const name = nameFor(card);
    if (!name || card.querySelector(':scope>.art') || !has(`--art-${name}`)) return;
    const item = P.el('div', 'art art-' + name); item.setAttribute('aria-hidden', 'true');
    item.style.backgroundImage = `var(--art-${name})`; item.style.animationDelay = `-${(hash(name) % 7 + performance.now() / 1000).toFixed(2)}s`; card.prepend(item);
  }
  function mini(card) {
    const name = MINI[card.dataset.card], badge = card.querySelector('.card-head .badge');
    if (!name || ART[card.dataset.card] || !badge || !has(`--art-${name}`)) return;
    badge.classList.add('has-art'); badge.style.backgroundImage = `var(--art-${name})`;
  }
  function fire() {
    if (!has('--fire-1')) return;
    document.querySelectorAll('.card-feeling .feeling-choices').forEach((row, k) => {
      if (k) return;
      [...row.children].forEach((b, i) => { const bars = b.querySelector('.level-bars'); if (!bars) return; const f = P.el('span', 'fire'); f.style.backgroundImage = `var(--fire-${i + 1})`; bars.replaceWith(f); });
    });
  }
  function light() {
    const screen = document.getElementById('screen'), box = screen.getBoundingClientRect(), top = scrollY;
    root.style.setProperty('--pw', innerWidth + 'px'); root.style.setProperty('--ph', Math.max(innerHeight, box.bottom + top) + 'px');
    document.querySelectorAll('.card').forEach(c => { let x = 0, y = 0, n = c; while (n) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } c.style.setProperty('--x', x + 'px'); c.style.setProperty('--y', y + 'px'); });
  }
  const measure = document.createElement('canvas').getContext('2d');
  P.fitWords = () => {
    document.querySelectorAll('.today-grid .year-word,.start-word').forEach(node => {
      const style=getComputedStyle(node), wide=node.closest('.today-short'), reordered=innerWidth>1100&&node.closest('.today-reordered'), setup=node.classList.contains('start-word');
      if(!wide&&!setup&&!reordered){if(node.style.fontSize)node.style.fontSize='';return;}
      const maximum=reordered?Math.max(28,Math.min(96,node.closest('.card').clientHeight-126)):setup?(innerWidth>700?96:76):wide?(innerWidth>1100?120:78):(innerWidth>700?64:79);
      const available=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      if(available<=0)return;
      measure.font=`${style.fontWeight} ${maximum}px ${style.fontFamily}`;
      const width=measure.measureText(node.textContent.toUpperCase()).width;
      const size=Math.max(16,Math.min(maximum,maximum*available/Math.max(1,width)));
      const value=`${Math.floor(size)}px`;if(node.style.fontSize!==value)node.style.fontSize=value;
    });
  };
  document.fonts?.ready.then(()=>P.fitWords());
  let queued = 0; const relight = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(()=>{light();P.fitWords();}); };
  addEventListener('resize', relight); new ResizeObserver(relight).observe(document.getElementById('screen'));
  const base = P.decor.refresh.bind(P.decor);
  const dress = () => { document.querySelectorAll('.card').forEach((c, i) => { snow(c, i); art(c); mini(c); }); fire(); relight(); };
  P.decor.refresh = () => { base(); dress(); };
  /* карточки, которые экран создал заново, одеваем сразу */
  let dressing = 0;
  new MutationObserver(() => { cancelAnimationFrame(dressing); dressing = requestAnimationFrame(dress); }).observe(document.getElementById('screen'), { childList: true, subtree: true });
})();
