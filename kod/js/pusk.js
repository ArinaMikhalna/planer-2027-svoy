'use strict';
window.PLANER_NABOR = true;
window.PLANER_KEY = 'planer2027-uchenik:v1';
window.PLANER_SEED = {
  version:1,
  profile:{name:'',word:'',wordNote:'',theme:'zhar',decor:true,dayStart:5,setup:false},
  days:{},later:[],events:[],habits:[],streaks:[],
  book:{title:'',unit:'страниц',total:0,target:200},goals:[],months:{},notes:[],
  spheres:['Тело','Развитие','Работа','Финансы','Отношения','Близкие','Отдых','Впечатления'].map((title,i)=>({id:`sphere-${i+1}`,title})),wheel:{}
};

(() => {
  const base = new URL('../../', document.currentScript.src);
  const pictures = {"--art-book": "kod/img/art/art-book.webp", "--art-box": "kod/img/art/art-box.webp", "--art-chat": "kod/img/art/art-chat.webp", "--art-coins": "kod/img/art/art-coins.webp", "--art-cup": "kod/img/art/art-cup.webp", "--art-drop": "kod/img/art/art-drop.webp", "--art-dumbbell": "kod/img/art/art-dumbbell.webp", "--art-eye": "kod/img/art/art-eye.webp", "--art-heart": "kod/img/art/art-heart.webp", "--art-king": "kod/img/art/art-king.webp", "--art-medal": "kod/img/art/art-medal.webp", "--art-mic": "kod/img/art/art-mic.webp", "--art-moon": "kod/img/art/art-moon.webp", "--art-news": "kod/img/art/art-news.webp", "--art-robot": "kod/img/art/art-robot.webp", "--art-rocket": "kod/img/art/art-rocket.webp", "--art-star": "kod/img/art/art-star.webp", "--art-target": "kod/img/art/art-target.webp", "--fire-1": "kod/img/art/fire-1.webp", "--fire-2": "kod/img/art/fire-2.webp", "--fire-3": "kod/img/art/fire-3.webp", "--fire-4": "kod/img/art/fire-4.webp", "--fire-5": "kod/img/art/fire-5.webp", "--sneg-1": "kod/img/art/sneg-1.webp", "--sneg-2": "kod/img/art/sneg-2.webp", "--sneg-3": "kod/img/art/sneg-3.webp", "--vetka": "kod/img/vetka.webp"};
  for (const [name, path] of Object.entries(pictures)) {
    document.documentElement.style.setProperty(name, 'url("' + new URL(path, base).href + '")');
  }
  if (location.protocol === 'https:') {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest'; manifest.href = new URL('manifest.webmanifest', base).href;
    document.head.append(manifest);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(new URL('sw.js', base).href, {scope:base.href}).catch(() => {});
    }
  }
})();
