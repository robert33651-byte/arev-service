// Карта объектов: законченные — переключателем, идущие пульсируют (запись 834). Нужен /tmp/leaflet.js
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,c?'':x)};
(async()=>{const b=await T.launch();for(const [W,H] of [[1568,980],[1366,768],[390,900]]){const p=await T.open(b,'v3',W,H,{'arev.v3.live':'1'}),ev=(f,...a)=>p.evaluate(f,...a);
await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
const N=()=>ev(()=>{const M=[...document.querySelectorAll('#map .mpin')];return{all:M.length,live:M.filter(e=>e.classList.contains('lv33')).length,fin:M.filter(e=>e.classList.contains('s')).length,bad:M.filter(e=>e.classList.contains('s')&&e.classList.contains('lv33')).length,row:document.querySelectorAll('.lsc .ow').length,an:M.filter(e=>getComputedStyle(e,':before').animationName==='lv33').length}});
await ev(()=>{R.d.places.forEach((x,i)=>{x.stage_done=i<5;x.dir_own=i>=16;if(x.lat==null){x.lat=40.1+i/50;x.lng=44.4+i/40}});R.firm='';go({n:'objs'})});await z(600);
let n=await N();ok(W+' по умолчанию только идущие',n.all===11&&n.live===11&&!n.fin&&n.an===11,JSON.stringify(n));await p.screenshot({path:`/tmp/mf_${W}_0.png`});
await ev(()=>document.querySelector('.sw33').click());await z(500);n=await N();ok(W+' включили: +5 законченных, не пульсируют, список прежний',n.all===16&&n.fin===5&&!n.bad&&n.live===11&&n.row===11,JSON.stringify(n));await z(700);await p.screenshot({path:`/tmp/mf_${W}_1.png`});
await ev(()=>A.of('own'));await z(400);n=await N();ok(W+' «Մեր» не пульсируют',n.live===0&&n.all===7,JSON.stringify(n));
await ev(()=>A.of('fin'));await z(400);n=await N();ok(W+' «Ավարտված»: переключателя нет',n.all===5&&!await ev(()=>!!document.querySelector('.sw33')),JSON.stringify(n));
await ev(()=>{A.of('cur')});await z(300);await ev(()=>document.querySelector('.sw33').click());await z(400);n=await N();ok(W+' выключили',n.all===11,JSON.stringify(n));
ok(W+' сдвиг',await ev(()=>document.documentElement.scrollWidth-innerWidth)<=0);ok(W+' ошибки',!p.errs.length,p.errs.join());await p.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
