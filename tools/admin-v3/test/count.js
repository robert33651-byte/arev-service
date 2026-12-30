// «Օբյեկտներ» показывает только идущие работы: без завершённых и без «наших» (запись 832)
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,c?'':x)};
(async()=>{const b=await T.launch();for(const v of ['v2','v3'])for(const W of [1440,390]){const p=await T.open(b,v,W,900,{'arev.v3.live':'0'}),ev=(f,...a)=>p.evaluate(f,...a);
await ev(()=>{R.d.places.forEach((x,i)=>{x.stage_done=i<10;x.dir_own=i>=14});R.firm='';go({n:'objs'})});await z(500);
const n=await ev(v=>v==='v3'?document.querySelector('.q33 .nq.on b').textContent:[...document.querySelectorAll('[data-act=of][data-id=cur]')].map(e=>e.innerText.replace(/\s+/g,' ')).join(),v);ok(v+' '+W+' число — идущие работы (18 = 4 + 10 + 4)',v==='v3'?n==='4':/ 4 /.test(' '+n+' ')&&/ավարտված՝ 10 · մեր՝ 4/.test(n),n);
const list=()=>ev(v=>document.querySelectorAll(v==='v3'?'.lsc .ow':'.ocw').length,v);ok(v+' '+W+' в списке столько же',await list()===4,await list());
for(const [k,c] of [['fin',10],['own',4]]){await ev(k=>A.of(k),k);await z(250);ok(v+' '+W+' '+k,await list()===c,await list())}
if(v==='v3'){await ev(()=>{A.more3()});await z(200);ok(v+' '+W+' «Բոլորը» есть под значком отбора',await ev(()=>/18\s*Բոլորը/.test([...document.querySelectorAll('.nq')].map(e=>e.innerText.replace(/\s+/g,' ')).join('|'))));await ev(()=>A.of('all'));await z(200);ok(v+' все 18',await list()===18);await ev(()=>document.querySelector('.ht3').click());await z(250);ok(v+' нажатие на «Օբյեկտներ» возвращает идущие',await list()===4,await list())}
ok(v+' '+W+' сдвиг',await ev(()=>document.documentElement.scrollWidth-innerWidth)<=0);ok(v+' '+W+' ошибки',!p.errs.length,p.errs.join());await p.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
