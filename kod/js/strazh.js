'use strict';
window.PLANER_FAYLY = {};
for (const [type, mark] of [['load','est'],['error','net']]) document.addEventListener(type, event => {
  const name = event.target?.getAttribute?.('src');
  if (name === 'nastroyki.js' || name === 'moy-god.js') window.PLANER_FAYLY[name] = mark;
}, true);
