// окно 7 админки: считается только неоплаченное, с долгом прошлых месяцев (запись 826)
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch();const rows=[{id:'f0',debt:50000,paid:100000,wait:20000,left:300000},{id:'f1',debt:0,paid:1800000,wait:0,left:0},{id:'f2',debt:0,paid:0,wait:0,left:60000},{id:'f3',debt:0,paid:0,wait:0,left:120000}];
for(const v of ['v2','v2t','v3']){const p=await T.open(b,v,1568,900,{'arev.v3.live':'0',fst:JSON.stringify({month:'x',rows})}),ev=(f,...a)=>p.evaluate(f,...a);
ok(v+' в расчёт идёт остаток',await ev(()=>{R.firm='';return M().fixed})===480000,await ev(()=>M().fixed));
if(v!=='v2t'){await ev(v=>{go(v==='v3'?{n:'money',id:'fx'}:{n:'money'})},v);await z(400);if(v==='v2'){await ev(()=>{const e=document.querySelector('[data-act=tile][data-id=fx]');e&&e.click()});await z(300)}const t=(await ev(()=>document.body.innerText)).replace(/\u00a0/g,' ');
ok(v+' видно, из чего остаток',(v==='v2'?/ընդհանուր 400 000[^\n]*նախորդ ամիսներից 50 000[^\n]*վճարված 100 000[^\n]*հաստատման է սպասում 20 000/:/նախորդ ամիսներից՝ 50 000[^\n]*հաստատման է սպասում՝ 20 000[^\n]*\s+400 000[^\n]*\s+100 000[^\n]*\s+300 000/).test(t),(t.match(/[^\n]*նախորդ[^\n]*\n.*\n.*\n.*/)||[t.slice(0,300)])[0]);ok(v+' общая сумма и оплачено на окне',(v==='v2'?/ընդհանուր՝ 2 380 000[^\n]*վճարված՝ 1 900 000/:/մնացել է 2 380 000 ֏-ից/).test(t));await p.screenshot({path:T.OUT+'fixleft_'+v+'.png'})}
// из бюджета вычитается остаток, а не вся сумма
ok(v+' бюджет: вычтен остаток',await ev(v=>{const m=M();return Math.abs(m.have+m.s34-m.part-m.fore-m.unpl-480000-m.left)<1&&(v==='v2t'||m.fxT-m.fxG===m.fixed)},v));
if(v==='v3')for(const f of ['ae','eb','']){await ev(f=>{R.firm=f;render()},f);await z(150);ok('v3 '+(f||'все')+': строки сходятся с итогом',await ev(()=>{const N=t=>+t.replace(/\D/g,'')||0,L=[...document.querySelectorAll('.ft7 .fr7:not(.h7):not(.g7):not(.t7)')].map(e=>[...e.querySelectorAll('.f27')].map(x=>N(x.textContent))),T=[...document.querySelectorAll('.ft7 .t7 .f27')].map(x=>N(x.textContent)),m=M();return !L.length||[0,1,2].every(i=>L.reduce((a,x)=>a+x[i],0)===T[i])&&T[2]===m.fixed&&T[0]===m.fxT}))}
if(v==='v3'){await p.setViewport({width:390,height:900});await z(300);ok('v3 390 без сдвига',await ev(()=>document.documentElement.scrollWidth-innerWidth)<=0);await p.screenshot({path:T.OUT+'fixleft_390.png'})}
ok(v+' без ошибок',!p.errs.length,p.errs.join());await p.close();
const q=await T.open(b,v,1568,900,{'arev.v3.live':'0',fst:null});ok(v+' без 32t — вся сумма',await q.evaluate(()=>{R.firm='';return M().fixed})===2330000);await q.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
