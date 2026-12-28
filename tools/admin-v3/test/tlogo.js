// «Թիմ»: логотип Arev Energy вместо Solar, в остальных разделах — Solar (запись 793)
const T=require('./t.js');let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch();for(const W of [1568,1100]){const p=await T.open(b,'v3',W,772,{});
for(const [n,v] of [['today',0],['team',1],['objs',0],['money',0],['dec',0],['more',0],['team',1]]){const r=await p.evaluate(async n=>{go({n});await new Promise(z=>setTimeout(z,500));const i=document.querySelector('.fw [data-firm=ae] img');return{s:i.getAttribute('src'),w:i.naturalWidth,c:document.querySelectorAll('.fw small').length,o:document.documentElement.scrollWidth-innerWidth}},n);
ok(W+' '+n,/arev-energy/.test(r.s)===!!v&&r.w>0&&r.c===(v?0:2)&&r.o<=0,JSON.stringify(r))}
await p.evaluate(async()=>{go({n:'person',id:R.d.staff[0].id});await new Promise(z=>setTimeout(z,600))});ok(W+' страница работника',await p.evaluate(()=>/arev-energy/.test(document.querySelector('.fw [data-firm=ae] img').src)));
await p.screenshot({path:T.OUT+`tlogo_${W}.png`});await p.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
