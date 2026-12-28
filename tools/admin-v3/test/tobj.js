// «Այսօր» → опаздывающие: список и карта только с ними; «Թիմ»: задания человека по объектам, на карте те же объекты (запись 777)
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
const PIN=()=>[...document.querySelectorAll('#map .leaflet-marker-icon')].filter(e=>e.querySelector('.mpin')).map(e=>e.title).sort();
(async()=>{const b=await T.launch(),p=await T.open(b,'v3',1568,772,{'arev.v3.live':'1'}),ev=(f,...a)=>p.evaluate(f,...a);
for(const f of ['','ae','eb']){await ev(f=>{R.firm=f;R.form.q='чужое';LS3.who='s1';go({n:'today'});render()},f);await z(200);const kp=await ev(()=>+document.querySelector('[data-act=late3] b').textContent);await ev(()=>document.querySelector('[data-act=late3]').click());await z(700);
 const r=await ev(()=>({n:document.querySelectorAll('.lst3 .ow').length,late:lateObjs().filter(p=>p.lat!=null).map(p=>pfull(p)).sort(),allrd:[...document.querySelectorAll('#map .mpin')].every(e=>e.classList.contains('rd')),t:document.querySelector('.mpo h2').textContent.slice(0,40),on:[...document.querySelectorAll('.nq.on')].map(e=>e.textContent).join()})),pins=await ev(PIN);
 ok('опаздывающие '+(f||'все'),r.n===kp&&pins.join()===r.late.join()&&r.allrd,[kp,r.n,pins.length,r.on,r.t].join(' | '))}
await p.screenshot({path:T.OUT+'late.png'});
await ev(()=>{R.firm='';render();document.querySelector('.rail [data-go=objs]').click()});await z(500);ok('меню «Օբյեկտներ» возвращает обычный список',await ev(()=>LS3.of==='cur'));
const ids=await ev(()=>team().map(m=>m.id));let nObj=0;for(const id of ids){await ev(()=>go({n:'team',id:'m'}));await z(150);
 const L=await ev(id=>{const e=document.querySelector(`.pw3 .ft3[data-id="${id}|work"]`);if(e)e.click();return !!e},id);await z(500);if(!L)continue;
 const r=await ev(id=>{const O=topen3(id),P=[...new Set(O.map(t=>t.place_id).filter(x=>x&&R.d.places.some(p=>p.id===x)))],D=[...document.querySelectorAll('.tg3')];return{v:R.view.n+R.view.id+R.view.tab,want:P.sort().join(),got:D.map(e=>e.querySelector('.th3[data-go=obj]')).filter(Boolean).map(e=>e.dataset.id).sort().join(),tasks:O.map(t=>t.id).sort().join(),shown:[...document.querySelectorAll('.tg3 [data-go=task]')].map(e=>e.dataset.id).sort().join(),dup:[...document.querySelectorAll('.det3 [data-go=task]')].length,pins:P.map(x=>R.d.places.find(p=>p.id===x)).filter(p=>p.lat!=null).map(pfull).sort().join()}},id),pins=await ev(PIN);nObj+=r.got?r.got.split(',').length:0;
 ok('задания по объектам '+id,r.v==='person'+id+'work'&&r.want===r.got&&r.tasks===r.shown&&r.pins===pins.join(),[r.got||'без объекта',r.shown.split(',').length+' зад.',pins.length+' на карте'].join(' | '))}
ok('объекты в группах есть',nObj>0,nObj);
await ev(()=>{go({n:'person',id:'s1',tab:'work'})});await z(500);await p.screenshot({path:T.OUT+'tobj.png'});
await ev(()=>document.querySelector('.th3[data-go=obj]').click());await z(300);ok('нажатие на объект открывает его',await ev(()=>R.view.n==='obj'));
for(const w of [1920,1280,1100,760,390]){await p.setViewport({width:w,height:780});await ev(()=>go({n:'person',id:'s1',tab:'work'}));await z(400);const a=await ev(()=>document.documentElement.scrollWidth-innerWidth);await ev(()=>A.late3());await z(300);ok('ширина '+w,a<=0&&await ev(()=>document.documentElement.scrollWidth<=innerWidth))}
ok('ошибок страницы нет',!p.errs.length,p.errs.join());await b.close();console.log(BAD?'ПЛОХО '+BAD:'всё хорошо')})()
