// окно 7 админки: считается только неоплаченное, с долгом прошлых месяцев (запись 826)
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch();const rows=[{id:'f0',debt:50000,paid:100000,wait:20000,left:300000},{id:'f1',debt:0,paid:1800000,wait:0,left:0},{id:'f2',debt:0,paid:0,wait:0,left:60000},{id:'f3',debt:0,paid:0,wait:0,left:120000}];
for(const v of ['v2','v2t','v3']){const p=await T.open(b,v,1568,900,{'arev.v3.live':'0',fst:JSON.stringify({month:'x',rows})}),ev=(f,...a)=>p.evaluate(f,...a);
ok(v+' в расчёт идёт остаток',await ev(()=>{R.firm='';return M().fixed})===480000,await ev(()=>M().fixed));
if(v!=='v2t'){await ev(v=>{go(v==='v3'?{n:'money',id:'fx'}:{n:'money'})},v);await z(400);if(v==='v2'){await ev(()=>{const e=document.querySelector('[data-act=tile][data-id=fx]');e&&e.click()});await z(300)}const t=(await ev(()=>document.body.innerText)).replace(/\u00a0/g,' ');
ok(v+' видно, из чего остаток',/ամսական 350 000[^\n]*նախորդ ամիսներից 50 000[^\n]*վճարված 100 000[^\n]*հաստատման է սպասում 20 000/.test(t),(t.match(/[^\n]*ամսական[^\n]*/)||[t.slice(0,300)])[0]);await p.screenshot({path:T.OUT+'fixleft_'+v+'.png'})}
ok(v+' без ошибок',!p.errs.length,p.errs.join());await p.close();
const q=await T.open(b,v,1568,900,{'arev.v3.live':'0',fst:null});ok(v+' без 32t — вся сумма',await q.evaluate(()=>{R.firm='';return M().fixed})===2330000);await q.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
