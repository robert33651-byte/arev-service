// доли Arev / Energo под каждой общей суммой; отбор по работнику в «Որոշումներ → Առաջադրանքներ» (запись 783)
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch(),p=await T.open(b,'v3',1568,772,{'arev.v3.live':'1'}),ev=(f,...a)=>p.evaluate(f,...a);
await ev(()=>{R.d.exp[0].firm='common';R.d.fix[0].firm='common';R.firm='';go({n:'money'})});await z(400);
const num="t=>{const n=+t.replace(/[^\\d]/g,'');return /−/.test(t)?-n:n}";
let r=await ev(n=>{const N=eval(n);return[...document.querySelectorAll('.qb5')].map(e=>({k:e.dataset.id,v:N(e.querySelector(':scope>b').textContent),s:[...e.querySelectorAll('.w5')].map(x=>[x.querySelector('i').textContent,N(x.querySelector('b').textContent)])}))},num);
for(const c of r)ok('кубик '+c.k,c.s.length>=2&&Math.abs(c.s.reduce((a,x)=>a+x[1],0)-c.v)<=1,c.v+' = '+c.s.map(x=>x.join(' ')).join(' + '));
r=await ev(n=>{const N=eval(n);return[...document.querySelectorAll('.ph5,.bg5')].map(e=>({v:N(e.lastElementChild.textContent),s:[...e.querySelectorAll('.fi5 b')].map(x=>N(x.textContent))}))},num);ok('итоги блоков и бюджет',r.length===3&&r.every(c=>c.s.length>=2&&Math.abs(c.s.reduce((a,x)=>a+x,0)-c.v)<=1),JSON.stringify(r));
await p.screenshot({path:T.OUT+'split.png'});
r=await ev(()=>{const o=[];for(const f of ['ae','eb']){R.firm=f;render();o.push(document.querySelectorAll('.qb5 .w5,.fi5').length)}R.firm='';render();return o});ok('при выбранной компании разбивки нет',r.join()==='0,0',r.join());
await ev(()=>go({n:'today',fin:1}));await z(400);r=await ev(()=>document.querySelectorAll('.kp3 .fi5').length);ok('«Այսօր»: разбивка под суммами',r===4,r);await p.screenshot({path:T.OUT+'split_today.png'});
// отбор по работнику
await ev(()=>{const O=R.d.tasks.filter(t=>t.status!=='done').slice(0,7);O.forEach((t,i)=>{t.status='report';t.staff_id='s'+(i%3);t.staff2_id=i===0?'s4':null});go({n:'dec',k:'trep'})});await z(300);
const all=await ev(()=>document.querySelectorAll('.dl3 .dec').length);r=await ev(()=>[...document.querySelectorAll('.dw3 .tz')].slice(1).map(e=>[e.dataset.id,+e.querySelector('.bd').textContent]));ok('плитки работников с числом',r.length>=3,JSON.stringify(r));
for(const [id,n] of r){await ev(id=>document.querySelector(`.dw3 [data-id="${id}"]`).click(),id);await z(100);const k=await ev(id=>[document.querySelectorAll('.dl3 .dec').length,document.querySelector('.dw3 .on').dataset.id],id);ok('задания '+id,k[0]===n&&k[1]===id,k.join())}
await p.screenshot({path:T.OUT+'dec_who.png'});await ev(()=>document.querySelector('.dw3 [data-id=""]').click());await z(100);ok('«Բոլորը» возвращает всё',await ev(()=>document.querySelectorAll('.dl3 .dec').length)===all,all);
await ev(()=>{document.querySelector('.dw3 [data-id="s1"]').click();document.querySelector('[data-act=dk3][data-id=due]').click()});await z(150);ok('в других решениях отбора нет',await ev(()=>!document.querySelector('.dw3')&&document.querySelectorAll('.dl3 .dec').length>0));
for(const w of [1920,1366,1280,1100,760,390]){await p.setViewport({width:w,height:772});const o=[];for(const v of [{n:'money'},{n:'today',fin:1},{n:'dec',k:'trep'}]){await ev(v=>go(v),v);await z(200);o.push(await ev(()=>Math.max(document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.qb5 .w5')].map(e=>e.scrollWidth-e.clientWidth))))}ok('ширина '+w,Math.max(...o)<=0,o.join());if(w===1280||w===390){await ev(()=>go({n:'money'}));await z(200);await p.screenshot({path:T.OUT+'split_'+w+'.png'})}}
ok('ошибок страницы нет',!p.errs.length,p.errs.join());await b.close();console.log(BAD?'ПЛОХО '+BAD:'всё хорошо')})()
