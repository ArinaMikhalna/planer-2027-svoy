(function(){
'use strict';const P=window.PL;
const yearErrors=()=>(P.view.errors||[]).filter(e=>e.fayl==='moy-god.js');
// A record with a mistake or without a name is left out, not added with made-up values.
const data=()=>{
 const m=P.view.year;if(!m)return m;
 const wrong=new Set(yearErrors().map(e=>/^(?:celi|privychki|dela|zametki)\[\d+\]/.exec(e.gde)?.[0]));
 const keep=(key,filled)=>m[key].filter((item,i)=>!wrong.has(`${key}[${i}]`)&&filled(item));
 const mesyacy={};for(const [key,mth]of Object.entries(m.mesyacy)){const dela=mth.dela.filter(t=>t.trim());if(mth.tema.trim()||dela.length)mesyacy[key]={tema:mth.tema,dela};}
 return {...m,mesyacy,celi:keep('celi',g=>g.nazvanie.trim()),privychki:keep('privychki',t=>t.trim()),dela:keep('dela',d=>d.chto.trim()),zametki:keep('zametki',n=>n.zagolovok.trim()||n.tekst.trim())};
};
// The receipt is a small planner-shaped snapshot of added records, separate from the full restore point.
function readReceipt(){
 try{
  const raw=P.device?.get('godReceipt');if(!raw)return null;
  const delta=P.readState(raw),meta=delta.profile.godReceipt;
  if(!meta||typeof meta.text!=='string'||typeof meta.undo!=='boolean'||!Number.isSafeInteger(meta.version)||!Number.isSafeInteger(meta.previousVersion)||!Array.isArray(meta.months))return null;
  if(!['name','word','wordNote'].every(k=>typeof meta.after?.[k]==='string'))return null;
  if(!meta.months.every(m=>/^2027-(0[1-9]|1[0-2])$/.test(m.key)&&typeof m.before==='string'&&typeof m.after==='string'&&typeof m.created==='boolean'&&Object.hasOwn(delta.months,m.key)))return null;
  return {text:meta.text,undo:meta.undo,delta};
 }catch(_){return null;}
}
let receipt=readReceipt(),asking=false;
function activeReceipt(){
 if(P.device){const saved=readReceipt();if(!saved)receipt=null;else if(!receipt||!equal(receipt.delta,saved.delta))receipt=saved;}
 return receipt;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const collections=['goals','habits','events','notes'];
function makeReceipt(before,after,text,undo,version){
 const delta=P.normalizeState({version:1,profile:{name:before.profile.name,word:before.profile.word,wordNote:before.profile.wordNote}});
 for(const key of collections)delta[key]=P.clone(after[key].filter(item=>!before[key].some(old=>old.id===item.id)));
 const months=[];
 for(const [key,m] of Object.entries(after.months)){
  const old=before.months[key],items=m.items.filter(item=>!old?.items.some(o=>o.id===item.id));
  if(items.length||m.title!==(old?.title||'')){delta.months[key]={title:m.title,items:P.clone(items)};months.push({key,before:old?.title||'',after:m.title,created:!old});}
 }
 delta.profile.godReceipt={text,undo,version,previousVersion:before.profile.versiyaGoda||0,after:Object.fromEntries(['name','word','wordNote'].map(k=>[k,after.profile[k]])),months};
 return {text,undo,delta};
}
function changed(key,item,state){
 const now=state[key].find(x=>x.id===item.id);
 return !!now&&(!equal(now,item)||key==='habits'&&Object.values(state.days).some(d=>Object.hasOwn(d.habits,item.id)));
}
function hasChanges(r){return collections.some(key=>r.delta[key].some(item=>changed(key,item,P.state)))||Object.entries(r.delta.months).some(([key,m])=>m.items.some(item=>{const now=P.state.months[key]?.items.find(x=>x.id===item.id);return now&&!equal(now,item);}));}
function undoReceipt(r,removeChanged){
 if(activeReceipt()!==r)return false;
 if(P.store.save()===false){P.toast('Не удалось прочитать последние записи · возврат отложен');return false;}
 const meta=r.delta.profile.godReceipt,before=P.clone(P.state);
 P.set(s=>{
  for(const key of collections){
   const ids=new Set(r.delta[key].filter(item=>removeChanged||!changed(key,item,s)).map(item=>item.id));
   s[key]=s[key].filter(item=>!ids.has(item.id));
   if(key==='habits')for(const day of Object.values(s.days))for(const id of ids)delete day.habits[id];
  }
  for(const m of meta.months){
   const now=s.months[m.key];if(!now)continue;
   const added=r.delta.months[m.key].items;
   now.items=now.items.filter(item=>!added.some(a=>a.id===item.id&&(removeChanged||equal(a,item))));
   if(now.title===m.after)now.title=m.before;
   if(m.created&&!now.title&&!now.items.length)delete s.months[m.key];
  }
  for(const key of ['name','word','wordNote'])if(s.profile[key]===meta.after[key])s.profile[key]=r.delta.profile[key];
  if(s.profile.versiyaGoda===meta.version)s.profile.versiyaGoda=meta.previousVersion;
  s.profile.godDismissed=meta.version;
 },'all');
 const attempted=P.clone(P.state);
 if(P.store.save()===false){P.replaceState(P.mergeStates(attempted,before,P.state));P.store.save();P.toast('Не удалось сохранить возврат · попробуй ещё раз');return false;}
 receipt=null;P.device?.drop('godReceipt');P.navigate(P.screen);P.toast('Вернули как было');return true;
}

const same=(a,b)=>a.trim().toLocaleLowerCase()===b.trim().toLocaleLowerCase();
function append(s,m,afterSetup=false){
 // The first steps show up to three goals by name, number and unit; the rest of each goal comes from the file here.
 const offered=afterSetup?(Array.isArray(s.profile.godOffered)?s.profile.godOffered:m.celi.slice(0,3).map(g=>g.nazvanie)):[];
 for(const g of m.celi){
  const had=s.goals.find(x=>same(x.title,g.nazvanie)),shown=offered.some(t=>typeof t==='string'&&same(t,g.nazvanie));
  if(had){if(shown){if(!had.now)had.now=g.est;if(had.due==='2027-12-31')had.due=g.srok;}continue;}
  if(!shown)s.goals.push({id:P.uid(),title:g.nazvanie,target:g.skolko,unit:g.edinica,start:0,now:g.est,due:g.srok,note:''});
 }
 for(const title of m.privychki)if(!s.habits.some(x=>same(x.title,title)))s.habits.push({id:P.uid(),title});
 for(const d of m.dela){const p=P.parse(d.chto);if(p.title&&!s.events.some(e=>same(e.title,p.title)&&e.start===p.start&&(p.repeat&&!p.explicitDate||e.date===(p.date||P.today()))&&equal([...(e.repeat?.days||[])].sort(),[...(p.repeat?.days||[])].sort())))s.events.push({id:P.uid(),title:p.title,date:p.date||P.today(),start:p.start,dur:p.dur,repeat:p.repeat,kind:'work',doneDates:[],skipDates:[]});}
 for(const [key,mth]of Object.entries(m.mesyacy)){s.months[key]||={title:'',items:[]};const target=s.months[key];if(!target.title)target.title=mth.tema;for(const text of mth.dela)if(!target.items.some(t=>same(t.text,text)))target.items.push({id:P.uid(),text,done:false});}
 for(const n of m.zametki)if(!s.notes.some(x=>same(x.title,n.zagolovok)&&(n.zagolovok.trim()||same(x.text,n.tekst))))s.notes.push({id:P.uid(),title:n.zagolovok,text:n.tekst,tag:n.metka,pinned:false,updated:Date.now()});
}
const counts=s=>[s.goals.length,s.habits.length,s.events.length,s.notes.length,Object.values(s.months).reduce((n,m)=>n+m.items.length,0)];
const labels=[['цель','цели','целей'],['привычка','привычки','привычек'],['дело','дела','дел'],['заметка','заметки','заметок'],['пункт месяца','пункта месяца','пунктов месяца']];
const describe=values=>values.map((n,i)=>n?`${n} ${P.plural(n,labels[i])}`:'').filter(Boolean).join(', ');
P.god={
 forgetReceipt(){receipt=null;P.device?.drop('godReceipt');},
 undo(removeChanged){
  const r=activeReceipt();if(!r?.undo||asking)return false;
  if(P.store.save()===false){P.toast('Не удалось прочитать последние записи · возврат отложен');return false;}
  if(typeof removeChanged==='boolean'||!hasChanges(r))return undoReceipt(r,removeChanged===true);
  asking=true;
  const body=P.el('div','dialog-actions');
  body.append(P.button('Оставить изменённое',()=>{asking=false;document.getElementById('editor').close();undoReceipt(r,false);},'soft'));
  P.dialog({title:'Убрать и то, что уже изменено?',text:'В записях из файла уже есть твои правки или отметки',body,accept:'Убрать всё из файла',onSave:()=>{asking=false;undoReceipt(r,true);}});
  document.getElementById('editor').addEventListener('close',()=>{asking=false;},{once:true});return false;
 },
 additions(){const copy=P.clone(P.state),before=counts(copy);append(copy,data());return counts(copy).map((n,i)=>n-before[i]);},
 available(){const m=data();return !!(m?.versiya>0&&m.versiya>(P.state.profile.versiyaGoda||0));},
 pending(){return P.god.available()&&data().versiya>(P.state.profile.godDismissed||0);},
 prepareSetup(){const m=data(),p=P.state.profile;if(p.setup!==false||!P.god.pending()||p.godSetupVersion===m.versiya)return;P.set(s=>{const p=s.profile;if(!p.name)p.name=m.imya;if(!p.word){p.word=m.slovo;p.wordNote=m.poyasnenie;}p.setupGoals||=[];p.godOffered=[];for(const g of m.celi)if(p.setupGoals.length<3&&!p.setupGoals.some(x=>same(x.title,g.nazvanie))){p.setupGoals.push({title:g.nazvanie,target:String(g.skolko),unit:g.edinica});p.godOffered.push(g.nazvanie);}p.godSetupVersion=m.versiya;},'setup');},
 afterSetup(){if(!P.god.pending())return false;return P.god.apply(false,true);},
 async apply(ask=true,afterSetup=false){if(!P.god.available())return false;if(P.store?.save()===false)return false;if(!P.god.available())return false;const m=data();let replace=false;if(ask&&((m.imya&&P.state.profile.name&&m.imya!==P.state.profile.name)||(m.slovo&&P.state.profile.word&&m.slovo!==P.state.profile.word))){replace=await new Promise(resolve=>{P.dialog({title:'Имя и слово из файла',text:'Заменить имя и слово? Остальные записи добавятся в любом случае',accept:'Заменить',cancel:'Оставить мои',onSave:()=>resolve(true)});document.getElementById('editor').addEventListener('close',()=>resolve(false),{once:true});});}
 // The question may have stayed open while another tab wrote new records.
 if(P.store?.save()===false||!P.god.available())return false;
 // Right after erase, keep the full former planner as the restore point.
 const ownPoint=!(afterSetup&&P.restore.info?.()),olderPoint=P.device?.get('before')??null,old=P.clone(P.state),next=P.clone(old);
 if(ownPoint&&!P.restore.make('fayl')){P.toast('Не хватает места для точки возврата · ничего не добавлено');return false;}
 const restorePoint=()=>{if(ownPoint){P.restore.drop();if(olderPoint!==null)P.device.set('before',olderPoint);}};
 append(next,m,afterSetup);delete next.profile.godOffered;
 if(!next.profile.name||replace)next.profile.name=m.imya||next.profile.name;
 if(!next.profile.word||replace){next.profile.word=m.slovo||next.profile.word;next.profile.wordNote=m.poyasnenie||next.profile.wordNote;}
 if(!yearErrors().length)next.profile.versiyaGoda=m.versiya;
 const before=counts(old),summary=[describe(counts(next).map((n,i)=>n-before[i])),next.profile.name!==old.profile.name?'имя':'',next.profile.word!==old.profile.word?'слово года':''].filter(Boolean).join(', ');
 const nextReceipt=makeReceipt(old,next,summary?'Добавлено: '+summary:'Файл проверен · новых записей нет',true,m.versiya),olderReceipt=P.device?.get('godReceipt')??null;
 // Reserve the receipt before writing any imported records. A full disk cannot strand an import without undo.
 if(P.device&&P.device.set('godReceipt',JSON.stringify(nextReceipt.delta))===false){restorePoint();P.toast('Не хватает места для списка добавленного · ничего не добавлено');return false;}
 P.set(s=>{for(const key of [...collections,'months','profile'])s[key]=next[key];},'all');
 const attempted=P.clone(P.state);
 if(P.store.save()===false){
  P.device?.drop('godReceipt');if(olderReceipt!==null)P.device.set('godReceipt',olderReceipt);restorePoint();
  // save() may already have merged a second tab. Roll back this import, retaining that tab's changes.
  P.replaceState(P.mergeStates(attempted,old,P.state));P.store.save();P.toast('Не удалось сохранить добавление · ничего не добавлено');return false;
 }
 receipt=nextReceipt;P.navigate(P.screen);return true;},
 banner(root){
  if(P.state.profile.setup===false)return;
  activeReceipt();
  if(receipt){
   const box=P.el('div','god-banner');box.append(P.el('span','',receipt.text));if(receipt.undo)box.append(P.button('Вернуть как было',()=>P.god.undo(),'soft'));box.append(P.iconButton('close','Закрыть сообщение',()=>{receipt=null;P.device?.drop('godReceipt');box.remove();},'banner-close'));root.append(box);
  }else if(P.god.pending()){
   const m=data(),box=P.el('div','god-banner'),summary=describe(P.god.additions());
   box.append(P.el('span','',summary?'Из файла moy-god.js: '+summary:'Из файла moy-god.js: новых записей нет'),P.button('Добавить',()=>P.god.apply(),'primary'),P.button('Не сейчас',()=>{P.set(s=>s.profile.godDismissed=m.versiya,'god');box.remove();},'soft'));root.append(box);
  }
 }
};
})();
