// касса: постоянные расходы (вид + одна из двух компаний) и стадии, сделанные заранее (запись 784)
const T=require('./t.js');let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
const fs=require('fs'),AD=require('path').resolve(__dirname,'../../../admin')+'/',KT=AD+'_kf/';fs.mkdirSync(KT,{recursive:true});process.on('exit',()=>fs.rmSync(KT,{recursive:true,force:true}));
{const h=fs.readFileSync(AD+'kassa/index.html','utf8'),e='render();\n})();';if(h.split(e).length!==2)throw 'конец скрипта кассы изменился';fs.writeFileSync(KT+'index.html',h.replace(e,'window.K$={S,A,sb,fixBlock,finView,stageSel,firmField,off:()=>{load=async()=>{}},rd:f=>{render=f}};'+e))}
(async()=>{const b=await T.launch();for(const W of [1200,390]){const p=await T.open(b,'_kf',W,1100,{'arevadm.lang':'"hy"'}),ev=(f,...a)=>p.evaluate(f,...a);
await ev(()=>{const {S,A,sb,fixBlock,off,rd}=K$;off();const m=new Date(),ym=m.getFullYear()+'-'+('0'+(m.getMonth()+1)).slice(-2);
 S.fix=[{id:'f1',name:'Վարկեր',amount:900000,firm:'common'},{id:'f2',name:'Գրասենյակ',amount:300000,firm:'ae',cat:'rent'},{id:'f3',name:'Աշխատավարձ՝ վճար',amount:700000,firm:'eb',cat:'salary'},{id:'f4',name:'Հարկեր',amount:50000,firm:'eb',cat:'tax',skip_month:ym}];S.form={};S.reqs=[];S.busy=false;
 const d=document.createElement('div');d.id='kf';d.style.cssText='position:relative;z-index:9999;background:#eef0f3;padding:10px';document.body.prepend(d);window.V=()=>fixBlock();window.dr=()=>{d.innerHTML=V()};rd(dr);dr();
 window.C=[];sb.rpc=(n,a)=>{C.push([n,a]);return Promise.resolve({data:{ok:true},error:null})};window.confirm=()=>true});
const cl=async s=>{const e=await p.$('#kf '+s);if(!e)throw 'нет '+s;await e.click();await new Promise(z=>setTimeout(z,120))};
let t=await ev(()=>document.getElementById('kf').innerText);
ok(W+' итоги по компаниям',/1.900.000/.test(t)&&/300.000/.test(t)&&/700.000/.test(t)&&/900.000/.test(t));
ok(W+' оплаченное в этом месяце в итог компании не входит',!/750.000/.test(t));
ok(W+' «ընդհանուր» выбрать нельзя',await ev(()=>{K$.S.form.fxo=true;dr();return ![...document.querySelectorAll('#kf [data-v=common]')].length&&document.querySelectorAll('#fxnew .kseg button').length===2}));
ok(W+' подписи под логотипами',/Սոլար Տեխնոլոջիս ՍՊԸ/.test(t)&&/Արև Էներջի ՍՊԸ/.test(t));
await new Promise(z=>setTimeout(z,300));ok(W+' всё по-армянски',!/[А-Яа-яЁё]/.test(await ev(()=>document.getElementById('kf').innerText)),((await ev(()=>document.getElementById('kf').innerText)).match(/[^\n]*[А-Яа-я][^\n]*/g)||[]).join('|'));
await p.screenshot({path:T.OUT+`kfix_${W}.png`,clip:{x:0,y:0,width:W,height:1100}});
await cl('[data-a=fixadd]');ok(W+' без вида не отправляется',!(await ev(()=>C.length)));
await cl('[data-a=fxkind][data-v=salary_tr]');await ev(()=>{K$.S.form.fxa='1 200 000'});await cl('[data-a=fixadd]');ok(W+' без компании не отправляется',!(await ev(()=>C.length)));
await cl('#fxnew .kseg [data-v=eb]');await cl('[data-a=fixadd]');let c=await ev(()=>JSON.stringify(C.pop()));ok(W+' новый расход',/"fixed_cost_save2".*"p_id":null,"p_name":"Աշխատավարձ՝ փոխանցում","p_amount":1200000,"p_firm":"eb","p_cat":"salary_tr"/.test(c),c);
await cl('[data-a=fixfirm][data-id=f1][data-v=ae]');c=await ev(()=>JSON.stringify(C.pop()));ok(W+' общую строку — на компанию',/"p_id":"f1","p_name":"Վարկեր","p_amount":900000,"p_firm":"ae"/.test(c),c);
await cl('[data-a=fixedit][data-id=f2]');await cl('.fxr.ed .kseg [data-v=eb]');await cl('[data-a=fixsave]');c=await ev(()=>JSON.stringify(C.pop()));ok(W+' сменить компанию у строки',/"p_id":"f2","p_name":"Գրասենյակ","p_amount":300000,"p_firm":"eb","p_cat":"rent"/.test(c),c);
ok(W+' без сдвига',await ev(()=>{const d=document.getElementById('kf');return d.scrollWidth-d.clientWidth})<=0);
// финансы: окно 7 по компаниям
t=await ev(()=>{const {S,finView}=K$;S.exp=[];S.bank=[];S.unpl=[];S.debt={a:1,s:2,asof:''};S.pstage={};const d=document.createElement('div');d.innerHTML=finView();return [...d.querySelectorAll('.ft')].find(e=>/7․/.test(e.textContent)).innerText||[...d.querySelectorAll('.ft')].find(e=>/7․/.test(e.textContent)).textContent});ok(W+' окно 7 делится',/Արև.*700.000.*Սոլար.*300.000.*Ընդհանուր.*900.000/s.test(t),t.replace(/\s+/g,' '));
// стадии
await ev(()=>{const {S,stageSel}=K$;S.form={};S.sdef={ae:['Չափագրում','3D մոդելավորում','Գնառաջարկ','Վարկավորում','ՀԷՑ / տեխ. պայման','Շինապրանքի առաքում','Շինարարական փուլ','Որակի վերահսկում'].map((name,idx)=>({firm:'ae',idx,name})),eb:[],hh:[]};S.pstage={p1:{id:'p1',firm:'ae',stage:3,stage_done:false},p2:{id:'p2',firm:'ae',stage:3,stage_done:true}};S.early={p1:{5:{by:'Թամարա'}}};window.V=()=>'<section class="card">'+stageSel({id:'p1',firm:'ae'})+'</section>';dr()});
ok(W+' сделанная заранее голубая',await ev(()=>[...document.querySelectorAll('#kf .erb i')].map(e=>e.className).join())==='dn,dn,dn,nw,,er,,');
await cl('[data-a=erlo]');ok(W+' отметить можно только будущие',await ev(()=>[...document.querySelectorAll('#kf [data-a=erls]')].map(e=>e.dataset.k).join())==='4,5,6,7');
await new Promise(z=>setTimeout(z,300));ok(W+' стадии по-армянски',!/[А-Яа-яЁё]/.test(await ev(()=>document.getElementById('kf').innerText)),((await ev(()=>document.getElementById('kf').innerText)).match(/[^\n]*[А-Яа-я][^\n]*/g)||[]).join('|'));
await p.screenshot({path:T.OUT+`kearly_${W}.png`,clip:{x:0,y:0,width:W,height:420}});
await cl('[data-a=erls][data-k="6"]');c=await ev(()=>JSON.stringify(C.pop()));ok(W+' отметка',/"place_stage_early".*"p_place":"p1","p_stage":6,"p_on":true/.test(c),c);
await cl('[data-a=erls][data-k="5"]');c=await ev(()=>JSON.stringify(C.pop()));ok(W+' снять отметку',/"p_stage":5,"p_on":false/.test(c),c);
ok(W+' у завершённого и без миграции кнопки нет',await ev(()=>{const {S,stageSel}=K$;const a=stageSel({id:'p2',firm:'ae'});S.early=null;return !/erlo/.test(a)&&!/erlo/.test(stageSel({id:'p1',firm:'ae'}))}));
await p.close()}
console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
