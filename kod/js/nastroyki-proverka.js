/* Shared, dependency-free settings validation. Accessors are never executed. */
(function (root) {
  'use strict';
  const cards = ['hero','brain','top','plan','water','sleep','move','habits','book','feeling','later','streaks','win','word','goal'];
  const pictures = ['book','box','chat','coins','cup','drop','dumbbell','eye','heart','king','medal','mic','moon','news','robot','rocket','star','target'];
  const screens = ['today','week','year','notes','me'];
  const screenTitles = ['Сегодня','Неделя','2027','Заметки','Я'];
  const unsafe = ['__proto__','constructor','prototype'];
  const copy = v => JSON.parse(JSON.stringify(v));
  const text = (value='',max=40) => ({kind:'text',value,max});
  const num = (value,min=0,max=Number.MAX_SAFE_INTEGER,integer=false) => ({kind:'number',value,min,max,integer});
  const choice = (values,value=values[0]) => ({kind:'choice',values,value});
  const obj = fields => ({kind:'object',fields});
  const arr = (item,value=[],max=100) => ({kind:'array',item,value,max});
  const goal = obj({nazvanie:text('',40),skolko:num(1,Number.MIN_VALUE),edinica:text(),est:num(0),srok:{kind:'date',value:'2027-12-31'}});
  const presets = [
    {nazvanie:'Спорт',skolko:150,edinica:'тренировок'}, {nazvanie:'Книги',skolko:24,edinica:'книги'},
    {nazvanie:'Накопить',skolko:300,edinica:'тыс. ₽'}, {nazvanie:'Доход в месяц',skolko:200,edinica:'тыс. ₽'},
    {nazvanie:'Английский',skolko:200,edinica:'уроков'}, {nazvanie:'Подписчики',skolko:10000,edinica:'человек'}
  ];
  const ownFields = {id:{kind:'id',value:''},vid:choice(['schetchik','spisok','tekst'],'tekst'),nazvanie:text('Своя карточка'),kartinka:choice(pictures,'star'),norma:num(100,Number.MIN_VALUE),shag:num(1,Number.MIN_VALUE),edinica:text(),punkty:arr(text('',200),[],50),vopros:text('',200)};
  const nSchema = obj({
    konecDnya:num(5,0,8,true),nazvanie:text('Планер 2027',24),tema:choice(['zhar','noch','yantar','led','neon','svoya']),cvet:{kind:'color',value:''},bukva:text('п',1),
    ekrany:arr(obj({id:choice(screens),nazvanie:text()}),screens.map((id,i)=>({id,nazvanie:screenTitles[i]})),5),
    kartochki:arr(text(),['hero','brain','top','plan','habits','goal','word'],23),podpisi:obj({}),
    normy:obj({voda:num(8,Number.MIN_VALUE,1000),dvizhenie:num(30,Number.MIN_VALUE,1440),son:num(8,Number.MIN_VALUE,24)}),
    vidyDel:obj({work:text('Работа'),me:text('Для себя'),people:text('Близкие')}),valyuta:text('₽'),
    zagotovkiCeley:arr(obj({nazvanie:text(),skolko:num(1,Number.MIN_VALUE),edinica:text()}),presets),
    zagotovkiPrivychek:arr(text(),['Прогулка','Чтение 10 минут','Вода','Лечь до полуночи']),
    sfery:arr(text(),['Тело','Развитие','Работа','Финансы','Отношения','Близкие','Отдых','Впечатления'],32),
    svoiKartochki:arr(obj(ownFields),[],8),prazdnik:choice(['avto',true,false]),golos:choice([true,false])
  });
  const mSchema = obj({versiya:num(0,0,Number.MAX_SAFE_INTEGER,true),imya:text(),slovo:text(),poyasnenie:text('',5000),celi:arr(goal),privychki:arr(text()),dela:arr(obj({chto:text('',200)}),[],500),mesyacy:obj({}),zametki:arr(obj({zagolovok:text(),tekst:text('',5000),metka:text()}))});
  function defaults(s) {
    if(s.kind==='object') return Object.fromEntries(Object.entries(s.fields).map(([k,v])=>[k,defaults(v)]));
    return copy(s.value);
  }
  function distance(a,b) {
    let row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]!==b[j])));row=next;}
    return row[b.length];
  }
  function proverit(nastroyki,moyGod) {
    const oshibki=[];
    let file='nastroyki.js';
    const error=(path,what,how)=>{if(oshibki.length<100)oshibki.push({fayl:file,gde:(path||'весь файл').slice(0,180),chto:what,kak:how});};
    const unknown=(key,path,known)=>{const near=known.slice().sort((a,b)=>distance(key.slice(0,64),a)-distance(key.slice(0,64),b))[0];error(path,'Незнакомое поле',near?`Возможно, нужно «${near}». Исправь название или убери поле`:'Убери это поле');};
    // Descriptor reads avoid running a getter, including one that never returns.
    function read(value,key,path) {
      try {const d=Object.getOwnPropertyDescriptor(value,key);if(!d)return undefined;if(!('value' in d)){error(path,'Вместо значения стоит выполняемый код','Запиши обычное значение');return undefined;}return d.value;}
      catch(_){error(path,'Не удалось прочитать поле','Запиши обычное значение');return undefined;}
    }
    function keys(value,path) {
      try {const k=Object.getOwnPropertyNames(value);if(k.length>1000)error(path,'Слишком много полей','Оставь не больше 1000 полей');return k.slice(0,1000);}
      catch(_){error(path,'Не удалось прочитать объект','Запиши обычный объект в фигурных скобках');return [];}
    }
    function object(value,path) {
      try {if(value && typeof value==='object' && !Array.isArray(value))return true;}catch(_){}
      error(path,'Нужен объект','Запиши поля в фигурных скобках: {}');return false;
    }
    function validate(value,s,path) {
      if(value===undefined)return defaults(s);
      if(s.kind==='object') {
        if(!object(value,path))return defaults(s);
        const out=defaults(s),known=Object.keys(s.fields);
        for(const k of keys(value,path)) {
          const p=path?path+'.'+k:k;
          if(unsafe.includes(k)||!Object.hasOwn(s.fields,k)){unknown(k,p,known);continue;}
          out[k]=validate(read(value,k,p),s.fields[k],p);
        }
        return out;
      }
      if(s.kind==='array') {
        let isArray=false;try{isArray=Array.isArray(value);}catch(_){}
        if(!isArray){error(path,'Нужен список','Запиши значения в квадратных скобках: []');return defaults(s);}
        const size=read(value,'length',path);
        if(!Number.isSafeInteger(size)||size<0){error(path,'Не удалось прочитать список','Запиши обычный список');return defaults(s);}
        if(size>s.max)error(path,'Список слишком длинный',`Оставь не больше ${s.max} элементов`);
        const result=[];
        for(let i=0;i<Math.min(size,s.max);i++)result.push(validate(read(value,String(i),`${path}[${i}]`),s.item,`${path}[${i}]`));
        return result;
      }
      let ok=false,how='';
      if(s.kind==='text') {ok=typeof value==='string' && value.length<=s.max*2 && Array.from(value).length<=s.max;how=`Напиши текст до ${s.max} знаков`;}
      if(s.kind==='number'){ok=typeof value==='number'&&Number.isFinite(value)&&value>=s.min&&value<=s.max&&(!s.integer||Number.isSafeInteger(value));const maximum=s.max===Number.MAX_SAFE_INTEGER?'9 007 199 254 740 991':String(s.max);how=`Напиши ${s.integer?'целое ':''}число ${s.min===Number.MIN_VALUE?'больше нуля и не больше '+maximum:'от '+s.min+' до '+maximum}, например ${s.value}`;}
      if(s.kind==='choice'){ok=s.values.includes(value);how='Выбери: '+s.values.map(v=>String(v)).join(', ');}
      if(s.kind==='color'){ok=typeof value==='string'&&(value===''||/^#[\da-f]{6}$/i.test(value));how='Напиши цвет вида #7c5cff или пустую строку';}
      if(s.kind==='id'){ok=typeof value==='string'&&value.length<=40&&/^[a-z0-9-]+$/i.test(value)&&!unsafe.includes(value)&&!(value in Object.prototype)&&!cards.includes(value);how='Используй латиницу, цифры и дефис, до 40 знаков, например shagi; имена обычных карточек уже заняты';}
      if(s.kind==='date'){ok=typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value);if(ok){const d=new Date(value+'T12:00:00Z');ok=Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;}how='Напиши существующую дату, например 2027-12-31';}
      if(ok)return value;
      error(path,'Неверное значение',how);return defaults(s);
    }
    let n=defaults(nSchema),m=defaults(mSchema);
    try {
      // Dynamic fields are checked after custom IDs have been cleaned.
      const validateRoot=(raw,s,skip)=>{
        if(raw===undefined)return defaults(s);
        if(!object(raw,''))return defaults(s);
        const out=defaults(s),known=Object.keys(s.fields);
        for(const k of keys(raw,'')){
          if(unsafe.includes(k)||!Object.hasOwn(s.fields,k)){unknown(k,k,known);continue;}
          if(skip.includes(k))continue;
          out[k]=validate(read(raw,k,k),s.fields[k],k);
        }
        return out;
      };
      n=validateRoot(nastroyki,nSchema,['podpisi']);
      const seen=new Set(cards);
      n.svoiKartochki=n.svoiKartochki.filter((c,i)=>{
        if(!c.id||seen.has(c.id)){error(`svoiKartochki[${i}].id`,'Пустое или повторное имя','Дай карточке своё имя, например shagi');return false;}
        seen.add(c.id);
        return true;
      }).map(c=>Object.fromEntries(['id','vid','nazvanie','kartinka',...(c.vid==='tekst'?['vopros']:c.vid==='spisok'?['punkty']:['norma','shag','edinica'])].map(k=>[k,c[k]])));
      const used=new Set();
      n.kartochki=n.kartochki.filter((id,i)=>{if(!seen.has(id)||used.has(id)){error(`kartochki[${i}]`,'Незнакомая или повторная карточка','Укажи разные имена (id) обычных или своих карточек');return false;}used.add(id);return true;});
      const titles=Object.fromEntries([...seen].map(id=>[id,text()]));
      let rawTitles;try{if(nastroyki&&typeof nastroyki==='object')rawTitles=read(nastroyki,'podpisi','podpisi');}catch(_){}
      n.podpisi={};
      if(rawTitles!==undefined&&object(rawTitles,'podpisi'))for(const k of keys(rawTitles,'podpisi')){
        if(unsafe.includes(k)||!Object.hasOwn(titles,k)){unknown(k,'podpisi.'+k,[...seen]);continue;}
        const v=validate(read(rawTitles,k,'podpisi.'+k),titles[k],'podpisi.'+k);if(v)n.podpisi[k]=v;
      }
      const usedScreens=new Set();
      n.ekrany=n.ekrany.filter((s,i)=>{if(usedScreens.has(s.id)){error(`ekrany[${i}]`,'Экран повторяется','Оставь один такой экран');return false;}usedScreens.add(s.id);if(!s.nazvanie)s.nazvanie=screenTitles[screens.indexOf(s.id)];return true;});
      for(const id of ['today','me'])if(!usedScreens.has(id)){error('ekrany','Нельзя убрать «Сегодня» и «Я»','Верни обязательные экраны');const s={id,nazvanie:screenTitles[screens.indexOf(id)]};if(id==='today')n.ekrany.unshift(s);else n.ekrany.push(s);}
      file='moy-god.js';
      m=validateRoot(moyGod,mSchema,['mesyacy']);
      let months;if(moyGod&&typeof moyGod==='object')months=read(moyGod,'mesyacy','mesyacy');
      if(months!==undefined&&object(months,'mesyacy'))for(const k of keys(months,'mesyacy')){
        if(!/^2027-(0[1-9]|1[0-2])$/.test(k)){error('mesyacy.'+k,'Незнакомый месяц','Напиши месяц 2027 года, например 2027-02');continue;}
        m.mesyacy[k]=validate(read(months,k,'mesyacy.'+k),obj({tema:text(),dela:arr(text('',200),[],100)}),'mesyacy.'+k);
      }
    } catch(_) {error('весь файл','Не удалось прочитать настройки','Используй обычные значения, списки и объекты');}
    return {nastroyki:n,moyGod:m,oshibki};
  }
  const api=Object.freeze({proverit});
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PLANER_PROVERKA=api;
})(typeof window==='object'?window:null);
