// новое задание с объекта и от клиента: деньги, вложения, отдельные черновики, обрыв связи
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch(),p=await T.open(b,'v3',1568,772,{'arev.v3.live':'1'});
await p.evaluate(()=>{window.L=[];window.MODE='';const r=sb.rpc,f=sb.from;sb.rpc=(n,a)=>{if(['req_admin_create2','req_set_place','firm_set','task_reply','task_reply_file'].includes(n))L.push([n,a]);
  if(n==='req_admin_create2'){if(MODE==='net'||MODE==='net-made')return Promise.resolve({data:null,error:{message:'Failed to fetch',code:''}});if(MODE==='err')return Promise.resolve({data:{error:'BAD_AMOUNT'},error:null});return Promise.resolve({data:{id:'rq1',task_id:'tk1'},error:null})}return r(n,a)};
 sb.from=t=>{const q=f(t);return new Proxy(q,{get(o,k){if(t==='tasks'&&['update','insert'].includes(k))return v=>{L.push(['tasks.'+k,v]);return o[k](v)};if(t==='cash_requests'&&k==='select'&&MODE==='load')return()=>({});if(t==='cash_requests'&&k==='select'&&MODE.startsWith('net'))return(...z)=>{const c={};['eq','gte'].forEach(m=>c[m]=()=>c);c.limit=()=>Promise.resolve(MODE==='net-made'?{data:[{id:'rqN',task_id:'tkN'}],error:null}:{data:null,error:{message:'Failed to fetch'}});const q2=o.select(...z);return new Proxy(q2,{get(x,m){return m==='eq'?(a,b)=>a==='origin'?c:x.eq(a,b):x[m]}})};return o[k]}})};
 window.cf=[];window.confirm=x=>{cf.push(x);return true};window.ts=[];const o=toast;toast=x=>{ts.push(x);o(x)};
 window.fill=(k,o)=>{if(!R.d.cfg.office_place){R.d.places.push({id:'of',name:'Գրասենյակ',firm:'common',dir_own:true,kind:'client',active:true,lat:40.18,lng:44.5});R.d.cfg={...R.d.cfg,office_place:'of'}};if(o.s&&o.c===undefined)R.form['nt:'+k+':c']='materials';for(const f in o)R.form['nt:'+k+':'+f]=o[f];render()};window.clk=a=>document.querySelector(`[data-act=${a}]`).click()});
const ev=(f,...a)=>p.evaluate(f,...a);
await ev(()=>go({n:'obj',id:'p1'}));await z(400);
// деньги: печатаем руками
await p.click('.ns3 input');await p.keyboard.type('20000');ok('сумма с пробелами, курсор на месте',await ev(()=>document.activeElement.dataset.sum3!==undefined&&document.activeElement.value)==='20 000');
await p.focus('.nf3>input');await p.keyboard.type('Գնել մալուխ');
await ev(()=>fill('p:p1',{w:'s2',c:'materials',dk:'tom',w2:'s0',pr:'important',n:'20 մետր'}));await ev(async()=>{const f=(n,t)=>new File([new Uint8Array(500)],n,{type:t});const c=document.createElement('canvas');c.width=c.height=300;const x=c.getContext('2d');x.fillStyle='#2c8a57';x.fillRect(0,0,300,300);const im=await new Promise(r=>c.toBlob(r,'image/png'));await ntadd('p:p1',[new File([im],'տանիք.png',{type:'image/png'}),f('Նախագիծ.pdf','application/pdf')])});await z(300);
await p.screenshot({path:T.OUT+'nt_full.png'});
await ev(()=>go({n:'obj',id:'p4'}));await z(300);ok('черновик не переходит на другой объект',await ev(()=>!document.querySelector('.nf3>input').value&&!document.querySelector('.ns3 input').value&&!document.querySelector('.na3')));
await p.screenshot({path:T.OUT+'nt_empty.png'});
await ev(()=>go({n:'obj',id:'p1'}));await z(300);await ev(()=>{L=[];clk('tq3')});await z(900);
let r=await ev(()=>({L,cf,ts,left:document.querySelector('.nf3>input').value,ban:document.getElementById('ban3').innerText}));console.log(r.cf[0].replace(/\n+/g,' | '));
const g=n=>r.L.filter(x=>x[0]===n).map(x=>x[1]);
ok('деньги: одна выдача с нужной суммой и работником',g('req_admin_create2').length===1&&g('req_admin_create2')[0].p_amount===20000&&g('req_admin_create2')[0].p_staff==='s2'&&g('req_admin_create2')[0].p_purpose==='Գնել մալուխ');
const u=g('tasks.update')[0]||{};ok('в задании объект, срок, второй, важность, подробности',u.place_id==='p1'&&!!u.due&&u.staff2_id==='s0'&&u.priority==='important'&&/20 մետր/.test(u.note),JSON.stringify(u));
ok('выдача: объект и вид одним запросом',g('req_admin_create2')[0].p_place==='p1'&&g('req_admin_create2')[0].p_cat==='materials'&&!g('req_set_place').length);ok('обычного задания рядом не создано',!g('tasks.insert').length);
ok('фото и документ ушли в это же задание',g('task_reply')[0]&&g('task_reply')[0].p_id==='tk1'&&g('task_reply')[0].p_kind==='photo'&&g('task_reply_file')[0]&&g('task_reply_file')[0].p_name==='Նախագիծ.pdf');
ok('форма очищена, окно кассы показано',!r.left&&/20 000/.test(r.ban),r.ban.replace(/\n/g,' | '));
// без денег
await ev(()=>{L=[];cf=[];fill('p:p1',{t:'Զանգել',w:'s2'});clk('tq3')});await z(700);r=await ev(()=>({L,cf}));ok('без суммы: обычное задание, без вопроса о деньгах',g('tasks.insert').length===1&&!g('req_admin_create2').length&&!r.cf.length&&g('tasks.insert')[0].place_id==='p1');
// проверки
r=await ev(async()=>{const o=[];const t=async(k,f)=>{L=[];ts=[];fill('p:p1',{t:'',w:'',s:'',dk:'today',d:'',w2:'',...f});clk('tq3');await new Promise(r=>setTimeout(r,150));o.push([k,L.length,ts[0]])};const c=R.d.staff.find(x=>x.is_cashier);const z0=R.d.staff[3],was=z0.is_cashier;z0.is_cashier=true;await t('пусто',{});await t('без работника',{t:'x'});await t('кассиру',{t:'x',w:z0.id,s:'500'});z0.is_cashier=was;await t('дата',{t:'x',w:'s2',dk:'date'});await t('прошлое',{t:'x',w:'s2',dk:'date',d:'2020-01-01'});await t('второй=первый',{t:'x',w:'s2',w2:'s2'});return o});ok('неверное не уходит, причина названа',r.every(x=>x[1]===0&&x[2]),'\n   '+r.map(x=>x.join(' · ')).join('\n   '));
// обрыв: выдача создалась
await ev(()=>{L=[];ts=[];MODE='net-made';fill('p:p1',{t:'Վառելիք',w:'s2',s:'5 000',w2:'',dk:'today'});clk('tq3')});await z(900);r=await ev(()=>({L,ts,left:document.querySelector('.nf3>input').value}));ok('обрыв, но выдача создалась: подхвачена, второй нет',g('req_admin_create2').length===1&&!r.left,JSON.stringify([r.ts,r.L,await ev(()=>Object.keys(NTU))]));
// обрыв: связи нет совсем
await ev(()=>{L=[];ts=[];MODE='net';fill('p:p1',{t:'Վառելիք 2',w:'s2',s:'6 000'});clk('tq3')});await z(700);r=await ev(()=>({L,ts,left:document.querySelector('.nf3>input').value}));ok('связи нет: текст остался, сказано честно',r.left==='Վառելիք 2'&&r.ts.length===1,r.ts[0]);
await ev(()=>{L=[];ts=[];MODE='net-made';clk('tq3')});await z(900);r=await ev(()=>({L,left:document.querySelector('.nf3>input').value}));ok('повтор после обрыва: сначала проверка, вторая выдача не создаётся',!g('req_admin_create2').length&&!r.left);
await ev(()=>{L=[];ts=[];MODE='err';fill('p:p1',{t:'Ա',w:'s2',s:'7'});clk('tq3')});await z(500);r=await ev(()=>({ts,left:document.querySelector('.nf3>input').value}));ok('отказ базы: текст остался',r.left==='Ա',r.ts[0]);await ev(()=>{MODE='';fill('p:p1',{t:'',w:'',s:''})});
// деньги даны, но данные страницы не обновились: повторить нельзя
await ev(()=>{L=[];ts=[];MODE='load';fill('p:p1',{t:'Յուղ',w:'s2',s:'4 000'});clk('tq3')});await z(700);r=await ev(()=>({L,ts,left:document.querySelector('.nf3>input').value}));ok('сбой обновления после выдачи: форма очищена, повтора нет',g('req_admin_create2').length===1&&!r.left,r.ts.join(' / '));await ev(()=>{MODE=''});
// клиент
const lid=await ev(()=>{const l=R.d.leads.find(l=>['new','fix','confirm','bank'].includes(l.stage)&&!l.place_id);l.firm=l.firm||'ae';go({n:'objs',id:'leads',lead:l.id,ot:'tasks'});return l.id});await z(500);ok('форма у клиента',await ev(()=>!!document.querySelector('.nf3 .ns3')));
await ev(k=>{L=[];fill(k,{t:'Չափագրել',w:'s2',s:'3 000'});clk('tq3')},'l:'+lid);await z(800);r=await ev(()=>({L}));ok('клиент без объекта: деньги через офис',g('tasks.update')[0].lead_id===lid&&g('req_admin_create2')[0].p_place==='of');
// голос
r=await ev(async()=>{go({n:'obj',id:'p1'});await new Promise(r=>setTimeout(r,200));const a=new AudioContext();await a.resume();const d=a.createMediaStreamDestination();const os=a.createOscillator();os.connect(d);os.start();Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:()=>Promise.resolve(d.stream)},configurable:true});clk('ntrec');await new Promise(r=>setTimeout(r,1500));const on=/Ավարտել/.test(document.querySelector('.nt3').innerText);clk('ntrec');await new Promise(r=>setTimeout(r,400));return[on,NTA['p:p1']&&NTA['p:p1'].map(x=>x.kind)]});ok('голос записан',r[0]&&r[1]&&r[1][0]==='voice',JSON.stringify(r));
await ev(()=>go({n:'task',id:'t0'}));await z(400);ok('в задании есть кнопка файла',await ev(()=>!!document.querySelector('[data-act=tfile3]')));
await ev(()=>go({n:'obj',id:'p1'}));for(const w of [1920,1280,1100,760,390]){await p.setViewport({width:w,height:800});await ev(()=>render());ok('ширина '+w,await ev(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.nb3 span')].every(e=>e.getBoundingClientRect().width<=e.parentElement.getBoundingClientRect().width)),JSON.stringify(await ev(()=>[document.documentElement.scrollWidth,[...document.querySelectorAll('.nb3')].map(e=>[Math.round(e.clientWidth),Math.round(e.firstElementChild.nextElementSibling.getBoundingClientRect().width)])])))}await p.screenshot({path:T.OUT+'nt_390.png'});
ok('ошибок страницы нет',!p.errs.length,p.errs.join('|'));
// просмотр
const q=await T.open(b,'v3',1440,900,{'arev.v3.live':'0'});r=await q.evaluate(async()=>{go({n:'obj',id:'p1'});R.form['nt:p:p1:t']='x';R.form['nt:p:p1:w']='s2';R.form['nt:p:p1:s']='500';render();__w=[];document.querySelector('[data-act=tq3]').click();await new Promise(r=>setTimeout(r,500));return[__w,document.querySelector('.nf3>input').value,NTU]});ok('режим просмотра: ничего не ушло, текст остался',!r[0].length&&r[1]==='x'&&!Object.keys(r[2]).length,JSON.stringify(r));
await b.close();process.exit(BAD?1:0)})()
