#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const errors = [];
const report = (file, where, how) => errors.push(`${file} · ${where} · ${how}`);
const expected = "default-src 'none'; script-src 'self' file:; style-src 'self' file:; img-src 'self' file: data:; font-src 'self' file: data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'self'; manifest-src 'self'; form-action 'none'; base-uri 'none'";
const normalize = policy => policy.trim().split(';').map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean).sort().join(';');
function read(file) {
  const target=path.join(root,file);
  try {
    if(fs.lstatSync(target).isSymbolicLink())throw Error('link');
    if(fs.statSync(target).size>2*1024*1024){report(file,'весь файл','Файл слишком большой. Оставь не больше 2 МБ');return null;}
    return fs.readFileSync(target,'utf8');
  } catch(_) {report(file,'весь файл','Не удалось прочитать файл. Верни его из исходной папки набора');return null;}
}
function syntaxError(error, file, source) {
  const escaped=file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const found=String(error.stack||'').match(new RegExp(escaped+':(\\d+)'));
  const line=found?Number(found[1]):1;
  report(file,`строка ${line}: ${(source.split(/\r?\n/)[line-1]||'').slice(0,240)}`,'Проверь запятые, кавычки и скобки в этой строке и перед ней');
}
// Settings are text, numbers and lists. Anything that computes is refused before it runs:
// vm is not a sandbox, and code could also behave differently here and in the browser.
function onlyValues(source, key) {
  let rest='';
  for(let i=0;i<source.length;i++){
    const c=source[i],two=source.slice(i,i+2);
    if(two==='//'){while(i<source.length&&!/[\n\r\u2028\u2029]/.test(source[i]))i++;rest+=' ';}
    else if(two==='/*'){const end=source.indexOf('*/',i+2);if(end<0)return false;i=end+1;rest+=' ';}
    else if(c==='"'||c==="'"){for(i++;i<source.length&&source[i]!==c;i++)if(source[i]==='\\')i++;rest+='""';}
    else rest+=c;
  }
  const found=rest.replace(/^\uFEFF/,'').match(new RegExp('^\\s*(?:""\\s*;\\s*)?window\\s*\\.\\s*'+key+'\\s*=\\s*(\\{[\\s\\S]*\\})\\s*;?\\s*$'));
  if(!found||/[()=`;\\/#@]|\.\.\./.test(found[1]))return false;
  const words=found[1].replace(/[\p{L}\p{N}_$]+(?=\s*:)/gu,' ').match(/[\p{L}_$][\p{L}\p{N}_$]*/gu)||[];
  return words.every(w=>['true','false','null','undefined'].includes(w)||/^[eE]\d*$/.test(w));
}
function load(file, key) {
  const source=read(file);if(source===null)return undefined;
  let script;
  try { script=new vm.Script(source,{filename:file}); }
  catch(error) { syntaxError(error,file,source); return undefined; }
  if(!onlyValues(source,key)){report(file,'весь файл',`Оставь только window.${key} = { ... }; с обычными текстами, числами и списками. Убери функции, вычисления и всё остальное`);return undefined;}
  const context=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false},microtaskMode:'afterEvaluate'});
  try {
    vm.runInContext('globalThis.window = Object.create(null)',context,{timeout:1000});
    script.runInContext(context,{timeout:1000});
    // Even reading the global may invoke a user getter: keep it inside the timeout.
    const value=new vm.Script(`window.${key}`).runInContext(context,{timeout:1000});
    if(value===undefined)report(file,'весь файл',`Запиши window.${key} = { ... };`);
    return value;
  } catch(_) {
    // A thrown value may itself have hostile getters. Never inspect it here.
    report(file,'весь файл','Не удалось выполнить файл за 1 секунду. Оставь только window и обычный объект; убери вычисления и циклы');
    return undefined;
  }
}
const n=load('nastroyki.js','PLANER_NASTROYKI');
const m=load('moy-god.js','PLANER_MOY_GOD');
if(m&&typeof m==='object'&&(m.versiya===0||m.versiya===undefined)&&['imya','slovo','poyasnenie','celi','privychki','dela','mesyacy','zametki'].some(k=>{const v=m[k];return typeof v==='string'?v.trim():v&&typeof v==='object'&&Object.keys(v).length;}))report('moy-god.js','versiya','Сейчас 0, и планер не смотрит на этот файл. Поставь число больше прежнего, например 1');
const checker=read('kod/js/nastroyki-proverka.js');
if(checker!==null)try {
  // Proxy traps also run under the deadline; no user code is called outside vm.
  const context=vm.createContext(Object.assign(Object.create(null),{n,m}),{codeGeneration:{strings:false,wasm:false},microtaskMode:'afterEvaluate'});
  vm.runInContext('globalThis.window = Object.create(null);\n'+checker+'\nglobalThis.result = window.PLANER_PROVERKA.proverit(n,m);',context,{timeout:1000});
  for(const e of context.result.oshibki)report(e.fayl,e.gde,e.chto+'. '+e.kak);
} catch(_) {report('nastroyki.js / moy-god.js','весь файл','Проверка не завершилась за 1 секунду или повреждён проверяльщик. Оставь обычные объекты и верни kod из исходного набора');}
const html=read('planer.html');
if(html!==null){
  const visible=html.replace(/<!--[\s\S]*?(?:-->|$)/g,'');
  // Match whole tags, keeping quoted attribute values together.
  const tags=[...visible.matchAll(/<\/?[a-z][a-z0-9-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)];
  const headStart=tags.findIndex(m=>/^<head\b/i.test(m[0]));
  const headEnd=tags.findIndex((m,i)=>i>headStart&&/^<\/head\b/i.test(m[0]));
  const head=headStart>=0&&headEnd>headStart?tags.slice(headStart+1,headEnd):[];
  const policies=[];
  let early=true;
  for(const tag of head){
    if(/^<(?:script|style|link|title|template|noscript|body)\b/i.test(tag[0]))early=false;
    if(!/^<meta\b/i.test(tag[0]))continue;
    const attributes=Object.create(null);
    let duplicate=false;
    for(const a of tag[0].slice(5,-1).matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)){
      const name=a[1].toLowerCase();
      if(Object.hasOwn(attributes,name))duplicate=true;
      attributes[name]=a[2]??a[3]??a[4]??'';
    }
    if(attributes['http-equiv']?.toLowerCase()==='content-security-policy')policies.push({content:attributes.content,valid:early&&!duplicate});
  }
  if(policies.length!==1||!policies[0].valid||typeof policies[0].content!=='string'||normalize(policies[0].content)!==normalize(expected))report('planer.html','Content-Security-Policy','Верни защитную строку в начало head из исходного набора без изменений');
  for(const m of visible.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)){
    if(m[1]==='moy-god.js'||/^[a-z]+:/i.test(m[1]))continue;
    if(!fs.existsSync(path.join(root,m[1])))report('planer.html',m[1].slice(0,120),'Нет такого файла. Верни его из исходной папки набора');
  }
  if(/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)||/\son[a-z]+\s*=/i.test(html))report('planer.html','скрипты','Убери встроенные скрипты и обработчики. Подключай файлы из kod/js');
}
function checkAddresses(file, content) {
  for(const match of content.matchAll(/https?:\/\/[^\s"'<>\\)]+/gi)){
    if(match[0]==='http://www.w3.org/2000/svg')continue;
    report(file,'внешний адрес','Убери сетевой адрес. Все файлы планера должны лежать в этой папке');break;
  }
}
if(html!==null)checkAddresses('planer.html',html);
// macOS keeps "._name" companions on USB sticks. Skip them only by their own signature, never by name alone.
function macDouble(name) {
  if(!path.basename(name).startsWith('._'))return false;
  try{return fs.readFileSync(path.join(root,name)).subarray(0,4).equals(Buffer.from([0,5,22,7]));}catch(_){return false;}
}
function walk(folder) {
  let entries;try{entries=fs.readdirSync(path.join(root,folder),{withFileTypes:true});}catch(_){report(folder,'папка','Верни папку из исходного набора');return;}
  for(const e of entries){
    const name=folder+'/'+e.name;
    if(e.isSymbolicLink()){report(name,'ссылка','Замени ссылку обычным файлом из набора');continue;}
    if(e.isFile()&&macDouble(name))continue;
    if(e.isDirectory())walk(name);
    else if(name.startsWith('kod/fonts/licenzii/')&&['OFL.txt','CHITAY.txt'].includes(e.name))continue;
    else if(/\.(?:js|css|html|svg|txt|json|webmanifest)$/i.test(name)){const value=read(name);if(value!==null){checkAddresses(name,value);if(name.endsWith('.js'))try{new vm.Script(value,{filename:name});}catch(error){syntaxError(error,name,value);}}}
  }
}
walk('kod');
const ignore=read('.gitignore');
if(ignore!==null){
  const lines=ignore.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
  const protectedIndex=lines.findIndex(s=>s==='moy-god.js'||s==='/moy-god.js');
  if(protectedIndex<0||lines.slice(protectedIndex+1).some(s=>s.startsWith('!')))report('.gitignore','moy-god.js','Добавь строку moy-god.js и убери следующие за ней строки с !');
}
if(errors.length){for(const e of errors)console.error(e);process.exitCode=1;}
else console.log('Всё в порядке');
