/* Настройки файла и личный выбор. Загружается до чтения записей. */
(function(root){
'use strict';
const P=root.PL, checker=root.PLANER_PROVERKA;
const checked=checker?.proverit(root.PLANER_NASTROYKI,root.PLANER_MOY_GOD);
const file=checked?.nastroyki || {}, personal=()=>P.state?.profile.view || {};
const fileObject=root.PLANER_NASTROYKI&&typeof root.PLANER_NASTROYKI==='object'&&!Array.isArray(root.PLANER_NASTROYKI);
// The script was there but left nothing behind: a slip in punctuation, unlike a file deliberately removed.
const yearBroken=root.PLANER_FAYLY?.['moy-god.js']==='est'&&root.PLANER_MOY_GOD===undefined;
const titles={hero:'Твой день',brain:'Выгрузи из головы',top:'Топ-3',plan:'План дня',water:'Вода',sleep:'Сон',move:'Движение',habits:'Привычки',book:'Книга',feeling:'Как ты',later:'Потом',streaks:'Дней подряд',win:'Победа дня',word:'Слово года',goal:'Главная цель'};
const old=P.cardIds.filter(id=>id!=='goal'), defaultScreens=['today','week','year','notes','me'].map((id,i)=>({id,nazvanie:['Сегодня','Неделя','2027','Заметки','Я'][i]}));
// While the list in the file is unreadable, its last good version keeps the cards and their records in sight.
const fileCards=()=>{
 const now=file.svoiKartochki||[],wrong=(checked?.oshibki||[]).some(e=>e.fayl==='nastroyki.js'&&/^(весь файл|svoiKartochki)/.test(e.gde));
 if(fileObject&&!wrong)return now;
 const seen=P.state?.profile.fileSeen?.svoiKartochki||[];return [...seen,...now.filter(c=>!seen.some(s=>s.id===c.id))];
};
const validId=id=>typeof id==='string'&&/^[a-z0-9-]{1,40}$/i.test(id)&&!(id in Object.prototype);
const assert=ok=>{if(!ok)throw new TypeError('Invalid planner view');};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
P.view={
 file, errors:[...(checked?.oshibki || []),...(yearBroken?[{fayl:'moy-god.js',gde:'весь файл',chto:'Файл не прочитан',kak:'Проверь запятые, кавычки и скобки'}]:[])], year:checked?.moyGod,
 brand:()=>file.nazvanie||'Планер 2027',letter:()=>file.bukva||'п',
 screens:()=>personal().screens||file.ekrany||defaultScreens,
 cardTitle:id=>personal().titles?.[id]||file.podpisi?.[id]||P.view.customCards().find(c=>c.id===id)?.nazvanie||titles[id]||id,
 norm:key=>personal().norms?.[key]||file.normy?.[{water:'voda',move:'dvizhenie',sleep:'son'}[key]]||{water:8,move:30,sleep:8}[key],
 kinds:()=>({...{work:'Работа',me:'Для себя',people:'Близкие'},...file.vidyDel,...personal().kinds}),
 currency:()=>file.valyuta||'₽',
 goalPresets:()=>file.zagotovkiCeley?.map(g=>({title:g.nazvanie,target:g.skolko,unit:g.edinica.replace(/₽/g,()=>P.view.currency())}))||P.goalPresets,
 habitPresets:()=>file.zagotovkiPrivychek||['Прогулка','Чтение 10 минут','Вода','Лечь до полуночи'],
 spheres:()=> (file.sfery||['Тело','Развитие','Работа','Финансы','Отношения','Близкие','Отдых','Впечатления']).map((title,i)=>({id:`sphere-${i+1}`,title})),
 customCards:()=>personal().customCards||fileCards(),decorMode:()=>file.prazdnik??'avto',voiceAllowed:()=>file.golos!==false,
 dayStart:()=>file.konecDnya??5,color:()=>personal().color||file.cvet||'#7c5cff',
 cards:()=>(P.state?.profile.cards||old).filter(id=>!personal().hiddenCustom?.includes(id)),
 order:()=>{
  if(P.state&&!P.state.profile.cards&&!personal().cardOrder)return old;
  const normal=(P.cardCatalog?.map(c=>c[0])||P.cardIds),enabled=P.view.cards();
  const base=[...normal,...P.view.customCards().map(c=>c.id)];
  const configured=root.PLANER_NASTROYKI?file.kartochki:[];
  const canonical=base.filter(id=>configured.includes(id));
  const explicit=configured.length&&configured.join(',')!==canonical.join(',');
  return personal().cardOrder|| (explicit?[...new Set([...configured,...base])]:base).filter(id=>enabled.includes(id));
 },
 set(change){P.set(s=>{s.profile.view||={};change(s.profile.view);},'view');},
 validateProfile(p){
  for(const key of ['dayStartChanged','decorChanged','themeChanged'])if(key in p)assert(typeof p[key]==='boolean');if('themeFromFile'in p)assert(Object.hasOwn(P.themes,p.themeFromFile));if('dayStartFromFile'in p)assert(Number.isInteger(p.dayStartFromFile)&&p.dayStartFromFile>=0&&p.dayStartFromFile<=8);
  for(const key of ['versiyaGoda','godDismissed','godSetupVersion'])if(key in p)assert(Number.isSafeInteger(p[key])&&p[key]>=0);
  if('fileSeen' in p){assert(object(p.fileSeen));const seen=checker?.proverit(p.fileSeen);assert(seen&&!seen.oshibki.length);}
  if(!('view'in p))return;const v=p.view;assert(object(v));
  if(v.color!==undefined)assert(/^#[0-9a-f]{6}$/i.test(v.color));
  if(v.hiddenCustom!==undefined)assert(Array.isArray(v.hiddenCustom)&&v.hiddenCustom.length<=100&&v.hiddenCustom.every(validId)&&new Set(v.hiddenCustom).size===v.hiddenCustom.length);
  if(v.cardOrder!==undefined)assert(Array.isArray(v.cardOrder)&&v.cardOrder.length<=100&&v.cardOrder.every(validId)&&new Set(v.cardOrder).size===v.cardOrder.length);
  for(const key of ['titles','kinds'])if(v[key]!==undefined){assert(object(v[key]));for(const [id,t]of Object.entries(v[key]))assert(validId(id)&&typeof t==='string'&&t.length<=80);}
  if(v.norms!==undefined){assert(object(v.norms));for(const [k,n]of Object.entries(v.norms))assert(['water','move','sleep'].includes(k)&&Number.isFinite(n)&&n>0&&n<=({water:1000,move:1440,sleep:24}[k]));}
  if(v.screens!==undefined)assert(Array.isArray(v.screens)&&v.screens.length<=5&&['today','me'].every(id=>v.screens.some(s=>s.id===id))&&new Set(v.screens.map(s=>s.id)).size===v.screens.length&&v.screens.every(s=>defaultScreens.some(d=>d.id===s.id)&&typeof s.nazvanie==='string'&&s.nazvanie.length<=40));
  if(v.customCards!==undefined){
   // Each source offers up to eight, but their saved union must retain local definitions.
   assert(Array.isArray(v.customCards)&&v.customCards.length<=100&&new Set(v.customCards.map(c=>c.id)).size===v.customCards.length);
   v.customCards=v.customCards.map(card=>{const c=checker?.proverit({svoiKartochki:[card]});assert(c&&!c.oshibki.length);return c.nastroyki.svoiKartochki[0];});
  }
 },
 // Appearance that no longer fits (a picture or a limit changed in the code) must never make the records unreadable.
 softenProfile(p){
  const fits=part=>{try{P.view.validateProfile(part);return true;}catch(_){return false;}};
  for(const key of ['dayStartChanged','decorChanged','themeChanged','themeFromFile','dayStartFromFile','versiyaGoda','godDismissed','godSetupVersion','fileSeen'])if(key in p&&!fits({[key]:p[key]}))delete p[key];
  if(!('view'in p))return;
  if(!object(p.view)){delete p.view;return;}
  const v=p.view;
  if(Array.isArray(v.customCards)){const ids=new Set();v.customCards=v.customCards.filter(c=>object(c)&&!ids.has(c.id)&&fits({view:{customCards:[c]}})&&ids.add(c.id)).slice(0,100);}
  for(const key of Object.keys(v))if(!fits({view:{[key]:v[key]}}))delete v[key];
 },
 // A copy comes from another browser, where the file said something else. Opening it is the person's latest choice:
 // this browser keeps its own memory of the file, and cards known only to that other file come along.
 adopt(next){
  const p=next.profile,here=P.state.profile.fileSeen,local=fileCards(),theirs=p.fileSeen?.svoiKartochki||[];
  // Convert legacy marks using the copy's own descriptions before adopting this browser's file.
  P.custom?.migrateLists(next,p.view?.customCards||p.fileSeen?.svoiKartochki||local);
  if(here)p.fileSeen=P.clone(here);else delete p.fileSeen;
  const have=new Set([...local,...(p.view?.customCards||[])].map(c=>c.id)),extra=theirs.filter(c=>!have.has(c.id));
  if(extra.length){p.view||={};p.view.customCards=[...(p.view.customCards||local),...extra].slice(0,100);}
 },
 validateDay(d){if(d.custom===undefined)return;assert(object(d.custom)&&Object.keys(d.custom).length<=100);for(const [id,v]of Object.entries(d.custom)){assert(validId(id));assert(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=P.limits.count||typeof v==='string'&&v.length<=P.limits.text||object(v)&&Object.keys(v).length<=50&&Object.values(v).every(x=>typeof x==='boolean'));}},
 initialize(){
  // Missing/syntactically broken files must not replace the last valid snapshot.
  const readable=object(root.PLANER_NASTROYKI)&&!P.view.errors.some(e=>e.fayl==='nastroyki.js'&&e.gde==='весь файл');
  const settle=s=>{
   const p=s.profile,previous=p.fileSeen,first=previous===undefined,fresh=first&&p.setup===false;
   const next=P.clone(previous||{}),v=p.view||{};
   P.custom?.migrateLists(s,v.customCards||previous?.svoiKartochki||fileCards());
   const related=['svoiKartochki','kartochki','podpisi'];
   const valid=key=>!P.view.errors.some(e=>e.fayl==='nastroyki.js'&&(e.gde===key||e.gde.startsWith(key+'.')||e.gde.startsWith(key+'[')||related.includes(key)&&related.some(k=>e.gde===k||e.gde.startsWith(k+'.')||e.gde.startsWith(k+'['))));
   const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const changed=key=>!first&&valid(key)&&!equal(previous[key],file[key]);
   // Only the edited member loses its override (e.g. water leaves sleep alone).
   for(const [key,personalKey,map] of [['normy','norms',{voda:'water',dvizhenie:'move',son:'sleep'}],['podpisi','titles'],['vidyDel','kinds']]){
    const before=previous?.[key]||{},after=file[key]||{};
    for(const id of new Set([...Object.keys(before),...Object.keys(after)])){
     const path=key+'.'+id;
     const ok=(key!=='podpisi'||valid(key))&&!P.view.errors.some(e=>e.fayl==='nastroyki.js'&&(e.gde===key||e.gde===path));
     if(ok){next[key]||={};if(Object.hasOwn(after,id))next[key][id]=after[id];else delete next[key][id];
      if(!first&&!equal(before[id],after[id])&&v[personalKey])delete v[personalKey][map?.[id]||id];}
    }
   }
   if(fresh||changed('tema')){p.theme=file.tema;delete p.themeChanged;delete p.themeFromFile;}
   if(changed('cvet')){delete v.color;if(file.cvet&&!changed('tema')){p.theme='svoya';delete p.themeChanged;delete p.themeFromFile;}}
   if(fresh||changed('konecDnya')){p.dayStart=file.konecDnya;delete p.dayStartChanged;delete p.dayStartFromFile;}
   if(fresh||changed('prazdnik')){p.decor=file.prazdnik==='avto'?P.today()<'2027-01-15':file.prazdnik;delete p.decorChanged;delete p.decorAfterCutoff;}
   if(fresh&&valid('kartochki')||changed('kartochki')){p.cards=P.clone(file.kartochki);delete v.cardOrder;}
   if(changed('ekrany'))delete v.screens;
   if(fresh&&valid('svoiKartochki')||changed('svoiKartochki')){
    const oldIds=new Set(previous?.svoiKartochki?.map(c=>c.id)||[]),added=file.svoiKartochki.filter(c=>!oldIds.has(c.id)).map(c=>c.id);
    // Keep definitions created in the planner: changing a file must not orphan their records.
    if(v.customCards){const local=v.customCards.filter(c=>(!oldIds.has(c.id)||v.hiddenCustom?.includes(c.id))&&!file.svoiKartochki.some(f=>f.id===c.id));v.customCards=[...file.svoiKartochki,...local];}
    if(added.length){p.cards=[...new Set([...(p.cards||P.view.cards()),...added])];if(v.cardOrder)v.cardOrder=[...new Set([...v.cardOrder,...added])];}
   }
   if(fresh&&!p.spheresConfigured)s.spheres=P.view.spheres();
   for(const key of Object.keys(file))if(!['normy','podpisi','vidyDel'].includes(key)&&valid(key))next[key]=P.clone(file[key]);
   p.fileSeen=next;
  };
  if(readable&&!['broken','settings'].includes(P.trouble)){
   // Opening the page is not an edit: write only real differences and keep the copy reminder honest.
   const draft=P.clone(P.state);settle(draft);
   if(JSON.stringify(draft)!==JSON.stringify(P.state)){
    const unsaved=P.state.profile.copyDirty;P.set(s=>Object.assign(s,draft),'setup');
    if(unsaved===undefined)delete P.state.profile.copyDirty;else P.state.profile.copyDirty=unsaved;
   }
  }
  P.view.applyColor();P.god?.prepareSetup();
 },
 syncBrand(){const brand=document.querySelector('.brand');if(brand){brand.setAttribute('aria-label',P.view.brand());brand.querySelector('.brand-mark').textContent=P.view.letter();brand.lastElementChild.textContent=P.view.brand().toUpperCase();}},
 // The personal file must stay on the computer; a site that serves it has leaked it already.
 yearPublished:()=>{const at=root.location;return !!checker&&/^https?:$/.test(at?.protocol||'')&&!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(at.hostname)&&JSON.stringify(P.view.year)!==JSON.stringify(checker.proverit({},{}).moyGod);},
 applyColor(){
  if(!root.document)return;
  // Inline custom properties only: under file:// browsers refuse to open cssRules of linked sheets.
  const style=document.documentElement.style,active=P.state?.profile.theme==='svoya',palette=P.temaIzCveta(P.view.color());
  document.documentElement.toggleAttribute('data-custom-theme',active);
  for(const [k,v]of Object.entries(palette))active?style.setProperty(k,v):style.removeProperty(k);
  style.setProperty('--svoya-glow',`rgb(${palette['--hot']})`);style.setProperty('--svoya-accent',palette['--accent']);
 },
 // Definitions of cards made in the planner stay: without them their records could not be reached.
 reset(){const keys=['view','cards','theme','dayStart','dayStartChanged','themeChanged','themeFromFile'],before=P.clone(P.state.profile),local=fileCards(),own=(before.view?.customCards||[]).filter(c=>!local.some(f=>f.id===c.id));
 P.set(s=>{delete s.profile.view;if(own.length)s.profile.view={customCards:[...local,...own]};s.profile.cards=[...new Set([...(file.kartochki||old),...(file.svoiKartochki||[]).map(c=>c.id)])];s.profile.theme=file.tema||'zhar';s.profile.dayStart=P.view.dayStart();delete s.profile.dayStartChanged;delete s.profile.themeChanged;delete s.profile.themeFromFile;},'view');P.view.applyColor();document.documentElement.dataset.theme=P.state.profile.theme;P.view.syncNav();P.navigate(P.screen);
 P.toast(own.length?'Вид взят из файла · свои карточки ждут в окне «Карточки»':'Вид взят из файла',()=>{P.set(s=>{for(const key of keys)if(key in before)s.profile[key]=before[key];else delete s.profile[key];},'view');P.applyAppearance();P.view.syncNav();P.navigate(P.screen);});},
 syncNav(){const nav=document.querySelector('.nav');if(!nav)return;nav.style.setProperty('--screen-count',P.view.screens().length);nav.querySelectorAll('[data-screen-link]').forEach(n=>n.remove());P.view.screens().forEach(s=>{const b=P.button('',()=>P.navigate(s.id));b.dataset.screenLink=s.id;b.append(P.icon(P.screens[s.id].icon),P.el('span','',s.nazvanie));nav.append(b);});},
 banner(rootNode){
  if(P.view.yearPublished()){const box=P.el('div','settings-warning');box.append(P.el('span','','Файл moy-god.js с личными планами лежит на сайте, его откроет любой по ссылке. Убери его оттуда'));rootNode.append(box);}
  const errors=[...P.view.errors];if(root.PLANER_NABOR&&!root.PLANER_NASTROYKI)errors.unshift({gde:'nastroyki.js',chto:'Файл не прочитан',kak:'Проверь запятые и скобки'});if(!errors.length)return;const box=P.el('div','settings-warning');box.append(P.el('span','','В файле настроек ошибка · записи на месте'),P.button('Скопировать для Claude',async()=>{const text=errors.map(e=>`${e.fayl||'nastroyki.js'} · ${e.gde}: ${e.chto}. ${e.kak}`).join('\n');try{await navigator.clipboard.writeText(text);P.toast('Скопировано');}catch(_){const field=P.el('textarea');field.value=text;field.readOnly=true;P.dialog({title:'Скопируй этот текст',body:field,accept:'Закрыть',onSave(){}});field.select();}},'soft'));rootNode.append(box);}
};
P.view.settings=()=>{
 const E=P.el,B=P.button,box=E('div','view-settings');
 const tile=(key,title,icon,summary,action)=>{const b=B('',action,'view-tile');b.dataset.settings=key;const text=E('span');text.append(E('strong','',title),E('small','',summary));b.append(P.icon(icon),text,P.icon('right'));box.append(b);};
 tile('cards','Карточки','grid',`${new Set([...P.view.cards(),'hero','plan']).size} на сегодня`,()=>P.cardsPanel());
 tile('norms','Нормы на день','drop',`${P.view.norm('water')} ${P.plural(P.view.norm('water'),['стакан','стакана','стаканов'])} · ${P.view.norm('move')} минут · ${P.view.norm('sleep')} часов`,()=>{
  const fields=[['water','Стаканов воды',1000],['move','Минут движения',1440],['sleep','Часов сна',24]].map(([key,label,max])=>({key,label,type:'number',value:P.view.norm(key),min:.5,max,step:.5,required:true}));
  P.dialog({title:'Нормы на день',fields,onSave:values=>P.view.set(v=>v.norms=Object.fromEntries(Object.entries(values).map(([k,n])=>[k,Number(n)])))});
 });
 tile('kinds','Виды дел','calendar',Object.values(P.view.kinds()).join(' · '),()=>P.dialog({title:'Виды дел',fields:Object.entries(P.view.kinds()).map(([key,value])=>({key,label:{work:'Работа',me:'Для себя',people:'Близкие'}[key],value,required:true})),onSave:values=>P.view.set(v=>v.kinds=Object.fromEntries(Object.entries(values).map(([k,t])=>[k,t.slice(0,40)])))}));
 tile('screens','Экраны','grid',P.view.screens().map(s=>s.nazvanie).join(' · '),()=>{
  let draft=P.clone(P.view.screens());const body=E('div','view-screens');
  const draw=()=>{body.replaceChildren();for(const item of [...draft,...defaultScreens.filter(x=>!draft.some(s=>s.id===x.id))]){
   const row=E('div','view-screen'),on=draft.some(x=>x.id===item.id),fixed=['today','me'].includes(item.id),name=E('input');name.value=item.nazvanie;name.maxLength=40;name.setAttribute('aria-label','Название экрана '+item.nazvanie);
   name.addEventListener('input',()=>{const active=draft.find(s=>s.id===item.id);if(active)active.nazvanie=name.value.trim()||item.nazvanie;});name.disabled=!on;
   const move=delta=>{const i=draft.findIndex(s=>s.id===item.id),j=i+delta;if(i<0||j<0||j>=draft.length)return;[draft[i],draft[j]]=[draft[j],draft[i]];draw();};
   const up=P.iconButton('up','Выше: '+item.nazvanie,()=>move(-1)),down=P.iconButton('down','Ниже: '+item.nazvanie,()=>move(1));up.disabled=!on||draft[0].id===item.id;down.disabled=!on||draft.at(-1).id===item.id;
   row.append(name,up,down);
   if(!fixed){const toggle=B('',()=>{draft=on?draft.filter(x=>x.id!==item.id):[...draft,item];draw();},'switch');toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',item.nazvanie);toggle.setAttribute('aria-checked',String(on));toggle.append(E('span'));row.append(toggle);}else row.append(E('small','muted','Всегда на месте'));
   body.append(row);
  }};draw();
  P.dialog({title:'Экраны',body,onSave:()=>{P.view.set(v=>v.screens=draft);P.view.syncNav();P.navigate(P.screen);}});
 });return box;
};
P.view.resetButton=()=>P.button('Взять вид из файла настроек',()=>P.dialog({title:'Взять вид из файла настроек',text:'Записи останутся на месте',accept:'Взять',onSave:()=>P.view.reset()}),'soft');
// Relative luminance; choose a light accent and dark button interior independently.
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const hex=a=>'#'+a.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
P.contrast=(a,b)=>{const l=h=>rgb(h).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);return(Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05);};
P.temaIzCveta=color=>{
 if(!/^#[\da-f]{6}$/i.test(color))color='#7c5cff';
 const a=rgb(color),mix=(base,t)=>a.map((n,i)=>Math.round(n*t+base[i]*(1-t)));
 const lift=(base,bg)=>{let b=base.slice();while(P.contrast(hex(b),bg)<4.5)b=b.map(n=>Math.min(255,n+1));return hex(b);};
 const darken=(base,fg)=>{let b=base.slice();while(P.contrast(fg,hex(b))<4.5)b=b.map(n=>Math.max(0,n-1));return b;};
 const glass=hex(mix([40,49,63],.12)),accent=lift(a,glass),r=rgb(accent),hot=darken(a,'#ffffff');
 const max=Math.max(...a),min=Math.min(...a),d=max-min;
 const hue=d===0?0:max===a[0]?60*((a[1]-a[2])/d%6):max===a[1]?60*((a[2]-a[0])/d+2):60*((a[0]-a[1])/d+4);
 const muted='#bdc9df',btn=hex(darken(a,muted));
 return {'--bg':'#040507','--text':'#f4f7ff','--muted':muted,'--placeholder':muted,
 '--accent':accent,'--accent-bright':accent,'--accent-ink':'#ffffff','--accent-rgb':r.join(','),
 '--light1':hex(hot),'--light2':hex(hot.map(n=>n*.65)),'--light3':hex(hot.map(n=>n*.3)),'--hot':hot.join(','),'--mid':hot.map(n=>Math.round(n*.62)).join(','),'--deep':hot.map(n=>Math.round(n*.24)).join(','),
 '--glass-top':glass,'--glass-mid':hex(mix([18,22,29],.035)),'--glass-low':'#080a0e',
 '--line':`rgba(${r.join(',')},.18)`,'--line-top':`rgba(${r.join(',')},.45)`,'--field':'#1b2432','--bar':accent,'--nav':'#12161e',
 '--day-a':'#ffffff','--day-b':accent,'--art-hue':`${hue-15}deg`,'--art-sat':d===0?'0':'1.1','--btn':btn,'--btn-top':btn};
};
})(typeof window==='object'?window:globalThis);
