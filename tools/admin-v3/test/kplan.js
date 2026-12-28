// касса: план расходов объекта по «Վճար» и «Փոխանցում» (запись 778); без таблицы 32k — прежняя форма
const T=require('./t.js');let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ok ':'ПЛОХО',n,x)};
// код кассы закрыт в функции: для проверки открывается временная копия с выходом наружу
const fs=require('fs'),AD=require('path').resolve(__dirname,'../../../admin')+'/',KT=AD+'_kt/';fs.mkdirSync(KT,{recursive:true});process.on('exit',()=>fs.rmSync(KT,{recursive:true,force:true}));
{const h=fs.readFileSync(AD+'kassa/index.html','utf8'),e='render();\n})();';if(h.split(e).length!==2)throw 'конец скрипта кассы изменился';fs.writeFileSync(KT+'index.html',h.replace(e,'window.K$={S,A,sb,fcRow,off:()=>{load=async()=>{}}};'+e))}
(async()=>{const b=await T.launch(),p=await T.open(b,'_kt',1200,800,{}),ev=(f,...a)=>p.evaluate(f,...a);
const r=await ev(async()=>{const out={},{S,A,sb,fcRow}=K$;K$.off();S.fix=[];S.reqs=[];S.form={};S.pstage={x1:{id:'x1',forecast:900,forecast_mat:600,forecast_work:300,forecast_mech:null}};const inp=()=>{const d=document.createElement('div');d.innerHTML=fcRow({id:'x1'});return[...d.querySelectorAll('input')].map(e=>e.id.split('_')[0]+'='+e.placeholder).join()};
 S.ptr=null;out.old=inp();S.ptr={};out.nosplit=inp();S.ptr={x1:{mat:150,work:300,mech:0}};out.split=inp();
 const d=document.createElement('div');d.id='kt';d.style.cssText='background:#fff;padding:16px;max-width:560px';d.innerHTML=fcRow({id:'x1'});document.body.prepend(d);out.ov=d.scrollWidth-d.clientWidth;
 const C=[];const o=sb.rpc;sb.rpc=(n,a)=>{C.push([n,a]);return Promise.resolve({data:{ok:true},error:null})};S.form={fcwt_x1:'100',fch_x1:'50'};await A.fcsave({id:'x1'});out.new=JSON.stringify(C.pop());S.ptr=null;S.form={fcm_x1:'700'};await A.fcsave({id:'x1'});out.oldcall=JSON.stringify(C.pop());sb.rpc=o;return out});
console.log(r);
ok('без 32k прежняя форма',r.old==='fcm=600,fcw=300,fch=0');ok('без деления весь план в «Վճար»',r.nosplit==='fcm=600,fcw=300,fch=0,fcmt=0,fcwt=0,fcht=0',r.nosplit);ok('с делением',r.split==='fcm=450,fcw=0,fch=0,fcmt=150,fcwt=300,fcht=0',r.split);
ok('сохраняются обе части',/"place_forecast_set4".*"p_mat":450,"p_work":0,"p_mech":50,"p_mat_tr":150,"p_work_tr":100,"p_mech_tr":null/.test(r.new));ok('прежний путь жив',/"place_forecast_set3".*"p_mat":700,"p_work":300,"p_mech":null/.test(r.oldcall));ok('без сдвига',r.ov<=0,r.ov);
await p.screenshot({path:T.OUT+'kplan.png',clip:{x:0,y:0,width:640,height:330}});console.log(BAD?'ПЛОХО '+BAD:'всё хорошо');await b.close()})()
