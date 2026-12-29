// касса: «Ամեն ամսվա ծախսերը» таблицей (запись 826): суммы двух компаний, частичные оплаты, остаток, деление общих строк
const T=require('./t.js');let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,c?'':x)};
const fs=require('fs'),AD=require('path').resolve(__dirname,'../../../admin')+'/',KT=AD+'_kf2/';fs.mkdirSync(KT,{recursive:true});process.on('exit',()=>fs.rmSync(KT,{recursive:true,force:true}));
{const h=fs.readFileSync(AD+'kassa/index.html','utf8'),e='render();\n})();';if(h.split(e).length!==2)throw 'конец скрипта кассы изменился';fs.writeFileSync(KT+'index.html',h.replace(e,'window.K$={S,A,sb,fixBlock,finView,off:()=>{load=async()=>{}},rd:f=>{render=f}};'+e))}
(async()=>{const b=await T.launch();for(const W of [1280,820,390]){const p=await T.open(b,'_kf2',W,1500,{'arevadm.lang':'"hy"'}),ev=(f,...a)=>p.evaluate(f,...a);
await ev(()=>{const {S,sb,fixBlock,off,rd}=K$;off();let n=0;const now=new Date().toISOString(),R=(name,cat,firm,full,paid,o={})=>{const i='f'+(++n),d=o.debt||0,w=o.wait||0,pays=[];if(paid)pays.push({id:'p'+n,at:now,amount:paid,how:'transfer',st:'paid'});if(w)pays.push({id:'w'+n,at:now,amount:w,how:'cash',st:'wait'});
  return {id:i,name,cat,firm,amount:full,st:{id:i,name,cat,firm,full,debt:d,paid,wait:w,skip:false,left:Math.max(0,d+full-paid),pays}}};
 S.fst={month:'2026-12',rows:[]};S.fix=[R('Հարկեր','tax','ae',1500000,500000),R('Հարկեր','tax','eb',3600000,0,{wait:600000}),R('Վարկ','loan','ae',2000000,2000000),R('Վարկ','loan','eb',3900000,1000000,{debt:700000}),R('Ս․Գ','other','ae',1000000,0),R('Աշխատավարձ',null,'common',2200000,0)];
 S.form={};S.reqs=[];S.busy=false;const d=document.createElement('div');d.id='kf';d.style.cssText='position:relative;z-index:9999;background:#eef0f3;padding:10px';document.body.prepend(d);window.dr=()=>{d.innerHTML=fixBlock()};rd(dr);dr();
 window.C=[];window.TT=[];sb.rpc=(n,a)=>{C.push([n,a]);return Promise.resolve({data:{ok:true},error:null})};window.CF=[];window.confirm=x=>{CF.push(x);return true}});
const cl=async s=>{const e=await p.$('#kf '+s);if(!e)throw 'нет '+s;await e.click();await new Promise(z=>setTimeout(z,130))},txt=()=>ev(()=>document.getElementById('kf').innerText),call=()=>ev(()=>JSON.stringify(C)),clr=()=>ev(()=>{C.length=0;CF.length=0});
const set=(k,v)=>ev((k,v)=>{const e=document.querySelector('#kf [data-f="'+k+'"]');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));K$.S.form[k]=v},k,v);
const shot=(n)=>ev(()=>document.getElementById('kf').getBoundingClientRect().height).then(h=>p.screenshot({path:T.OUT+`kfix2_${n}_${W}.png`,clip:{x:0,y:0,width:W,height:Math.min(h,1500)}}));
await new Promise(z=>setTimeout(z,300));let t=(await txt()).replace(/\u00a0/g,' ');await shot('a');
ok(W+' одна строка на вид у двух компаний',await ev(()=>document.querySelectorAll('#kf .ftr:not(.hd):not(.tot)').length)===3);
const L=await ev(()=>[...document.querySelectorAll('#kf .ftr:not(.hd) .fl b')].map(e=>e.innerText.replace(/\D/g,'')).join());ok(W+' остаток по строкам и итог',L==='4600000,3600000,1000000,9200000',L);
ok(W+' долг прошлых месяцев виден',/նախորդ ամիսներից/.test(t)&&/700 000/.test(t),t);ok(W+' ждущее директора видно',/սպասում է տնօրենին/.test(t),t);
ok(W+' всё по-армянски',!/[А-Яа-яЁё]/.test(t),(t.match(/[^\n]*[А-Яа-я][^\n]*/g)||[]).join('|'));ok(W+' нет запрещённых слов',!/Կանխիկ|Առձեռն|ֆիրմա/i.test(t));
ok(W+' без сдвига',await ev(()=>{const d=document.getElementById('kf');return d.scrollWidth-d.clientWidth})<=0);
const over=()=>ev(()=>[...document.querySelectorAll('#kf .ftr>div,#kf .fxr>*,#kf .ftp>*')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+':'+e.innerText).join('|'));ok(W+' ничего не вылезает',!(await over()),await over());
// оплата
await cl('.fpb[data-id=f1]');ok(W+' подставлен остаток',await ev(()=>document.querySelector('#fp-a').value)==='1000000');await cl('[data-a=fpsave]');ok(W+' без способа не идёт',await call()==='[]');
await set('fpa','300 000');await cl('[data-a=fphow][data-v=transfer]');await new Promise(z=>setTimeout(z,250));await shot('b');t=await txt();ok(W+' форма оплаты по-армянски',!/[А-Яа-яЁё]/.test(t),(t.match(/[^\n]*[А-Яа-я][^\n]*/g)||[]).join('|'));ok(W+' форма не вылезает',!(await over()),await over());
await cl('[data-a=fpsave]');ok(W+' частичная оплата',/"fixed_pay",{"p_id":"f1","p_amount":300000,"p_how":"transfer","p_device":"web"}/.test(await call()),await call());await clr();
await cl('[data-a=fpvoid][data-id=p1]');ok(W+' отмена оплаты',/"fixed_pay_void",{"p_pay":"p1"/.test(await call()));await clr();
await cl('.fpb[data-id=f2]');ok(W+' ждущее вычтено из подставленного',await ev(()=>document.querySelector('#fp-a').value)==='3000000');await cl('[data-a=fphow][data-v=cash]');await cl('[data-a=fpsave]');ok(W+' из кассы — запрос',/"p_id":"f2","p_amount":3000000,"p_how":"cash"/.test(await call()));await clr();
await cl('.fpb[data-id=f3]');ok(W+' оплаченное второй раз не платится',!(await p.$('#kf #fp-a')));
// правка строки
await cl('.fn [data-id=f1]');await set('fra','1 600 000');await new Promise(z=>setTimeout(z,250));await shot('c');ok(W+' правка не вылезает',!(await over()),await over());await cl('[data-a=frsave]');let c=await call();ok(W+' меняется только изменённая сумма',/"p_id":"f1","p_name":"Հարկեր","p_amount":1600000,"p_firm":"ae","p_cat":"tax"/.test(c)&&!/"f2"/.test(c),c);await clr();
await cl('.fn [data-id=f5]');await set('fra','');await set('frb','1000000');await cl('[data-a=frsave]');c=await call();ok(W+' перенос в другую компанию — та же строка',c==='[["fixed_cost_save2",{"p_id":"f5","p_name":"Ս․Գ","p_amount":1000000,"p_firm":"eb","p_cat":"other","p_device":"web"}]]',c);await clr();
await cl('.fn [data-id=f5]');await set('frb','400000');await cl('[data-a=frsave]');c=await call();ok(W+' вторая компания добавляется',/"p_id":null,"p_name":"Ս․Գ","p_amount":400000,"p_firm":"eb"/.test(c)&&!/"p_id":"f5"/.test(c),c);await clr();
await cl('.fn [data-id=f1]');await set('frb','');await cl('[data-a=frsave]');ok(W+' ждущую директора не убрать',await call()==='[]',await call());await cl('.fn [data-id=f3]');
// новая и деление
await cl('.ftr .fn [data-id=f1]').catch(()=>{});await cl('[data-a=fredit][data-id=new]');await cl('[data-a=frsave]');ok(W+' без вида не идёт',await call()==='[]');await cl('[data-a=frkind][data-v=rent]');await set('fra','100000');await set('frb','50000');await cl('[data-a=frsave]');c=await call();ok(W+' новый расход сразу на обе',/Վարձակալություն","p_amount":100000,"p_firm":"ae","p_cat":"rent"/.test(c)&&/"p_amount":50000,"p_firm":"eb","p_cat":"rent"/.test(c),c);await clr();
await set('fsaef6','1 200 000');await cl('[data-a=fxsplit]');c=await call();ok(W+' остальное — второй компании',/"fixed_cost_split",{"p_id":"f6","p_ae":1200000,"p_eb":1000000/.test(c),c);await clr();
// окно 7
t=await ev(()=>{const {S,finView}=K$;S.exp=[];S.bank=[];S.unpl=[];S.debt={a:1,s:2,asof:''};S.pstage={};S.fix[5].st.left=2200000;const d=document.createElement('div');d.innerHTML=finView();return [...d.querySelectorAll('.ft')].find(e=>/7․/.test(e.textContent)).textContent.replace(/\s+/g,' ')});ok(W+' окно 7 — только остаток',/Արև7.200.000.*Սոլար2.000.000/.test(t),t);
// без миграции — прежний вид
ok(W+' без миграции прежний вид',await ev(()=>{K$.S.fst=null;dr();return !document.querySelector('#kf .ftt')&&!!document.querySelector('#kf .fxg')}));ok(W+' ошибок нет',!p.errs.length,p.errs.join());await p.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
