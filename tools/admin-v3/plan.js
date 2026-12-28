// ================= Ожидаемые расходы объекта по столбцам (запись 778) =================
// План / запрос / подтверждено / разница, по видам расхода и отдельно «Վճար» и «Փոխանցում».
// Перевод, записанный работником (статус noted), по правилу 31r отдельно не подтверждается: считается подтверждённым сразу.
const KN3=[['mat','Նյութեր'],['work','Աշխատանք'],['mech','Մեքենամեխանիզմ'],['oth','Այլ'],['non','Տեսակը նշված չէ']];
const KC3={materials:'mat',crew:'work',machinery:'mech',tool:'oth',fuel:'oth',other:'oth'};
const KO3=[['','Նշել տեսակը'],['materials','Նյութեր'],['crew','Աշխատանք'],['machinery','Մեքենամեխանիզմ'],['tool','Գործիք'],['fuel','Վառելիք'],['other','Այլ']];
// касса вид не пишет, но получателя без приложения выбирает из списка: техника, рабочие, бригада
const kd3=r=>KC3[r.cat]||(r.requester_id?'non':/^Մեքենա/.test(r.requester_name||'')?'mech':/^(Բանվոր|Շին)/.test(r.requester_name||'')?'work':'non');
const hw3=r=>r.pay_how==='transfer'||r.status==='noted'?'tr':'cash';
const am3=r=>+r.amount_approved||+r.amount_asked||0,cf3=r=>r.status==='approved'||r.status==='paid'||r.status==='noted';
let PT3={of:null,m:null},PK3=null; // деление плана (таблица 32k) и выбранная строка
function ptr3(){if(PT3.of===R.d||PT3.busy)return;const d=R.d;PT3.busy=1;setTimeout(async()=>{let r;try{r=await sb.from('place_plan_tr').select('*').limit(2000)}catch(e){r={error:e}}
  PT3={of:d,m:r&&!r.error?Object.fromEntries((r.data||[]).map(x=>[x.place_id,x])):null};if(R.view.n==='obj'&&R.view.ot==='money')render()},0)}
function pcalc3(p){const T=PT3.m&&PT3.m[p.id],n=v=>v==null?null:+v,P={mat:n(p.forecast_mat),work:n(p.forecast_work),mech:n(p.forecast_mech)},all=n(p.forecast),k0=sum(Object.values(P),v=>v||0);
 P.oth=all!=null&&all-k0>0?all-k0:null; // дополнительные заказы прибавляются только к общему плану
 P.non=null;const L=R.d.reqs.filter(r=>r.place_id===p.id&&r.status!=='cancelled'&&r.status!=='rejected');
 const cell=(k,h)=>{const X=L.filter(r=>(!k||kd3(r)===k)&&(!h||hw3(r)===h)),full=k?P[k]:all,tr=T&&full!=null?Math.min(full,k?+T[k]||0:sum(['mat','work','mech'],q=>+T[q]||0)):null;
  const plan=!h?full:tr==null?null:h==='tr'?tr:full-tr,ok=sum(X.filter(cf3),am3);return{plan,ask:sum(X,r=>+r.amount_asked||0),ok,paid:sum(X.filter(r=>r.status==='paid'),am3),diff:plan==null?null:plan-ok,n:X.length}};
 return{L,split:!!T,all,cell}}
function pctb3(p){const C=pcalc3(p),f0=x=>fm(x).replace(/\s*֏$/,''),v=x=>x==null?'<i>—</i>':x?f0(x):'<i>0</i>',d=x=>x==null?'<i>—</i>':x<0?`<b class="rd">−${f0(-x)}</b>`:f0(x);
 const row=(n,c,o={})=>`<tr class="${o.c||''}${o.k&&PK3===p.id+o.k?' on':''}"><th scope="row">${o.k&&c.n?`<button data-act="pk3" data-id="${p.id}${o.k}" aria-pressed="${PK3===p.id+o.k}" title="Ցույց տալ հայտերը">${n}</button>`:n}</th><td>${v(c.plan)}</td><td>${v(c.ask)}</td><td>${v(c.ok)}</td><td>${d(c.diff)}</td></tr>`;
 const body=KN3.map(([k,n])=>{const c=C.cell(k),t=C.cell(k,'tr');if((k==='oth'||k==='non')&&!c.n&&c.plan==null)return '';
  return row(n,c,{k})+(t.n||t.plan>0?row('Վճար',C.cell(k,'cash'),{c:'sb'})+row('Փոխանցում',t,{c:'sb'}):'')}).join('');
 const T=C.cell(),tr=C.cell('','tr'),non=C.cell('non');
 const nt=[C.all==null?'Նախատեսված գումարը դեռ նշված չէ, այն լրացնում է Թամարան դրամարկղից։':C.split?'':'Նախատեսված գումարը դեռ բաժանված չէ վճարի և փոխանցման, բաժանումը լրացնում է Թամարան դրամարկղից։',
  T.ok>T.paid+tr.ok?`Հաստատվածից դեռ չի տրվել ${fm(T.ok-T.paid-tr.ok)}։`:'',tr.ok?'Փոխանցումը առանձին հաստատում չի պահանջում, գրանցվելուց հետո համարվում է հաստատված։':'',non.n?`${non.n} հայտի տեսակը նշված չէ, այն կարելի է նշել ներքևի ցանկում։`:''].filter(Boolean);
 return `<section class="card px3"><table><thead><tr><th scope="col">Դրամով</th><th scope="col">Նախատեսված</th><th scope="col">Հայտ</th><th scope="col">Հաստատված</th><th scope="col">Տարբերություն</th></tr></thead><tbody>${body}</tbody><tfoot>${row('Ընդամենը',T,{c:'tt'})}${row('Վճար',C.cell('','cash'),{c:'sb'})}${row('Փոխանցում',tr,{c:'sb'})}</tfoot></table>${nt.map(x=>`<p class="note">${x}</p>`).join('')}</section>`}
// вкладка «Գումար» объекта: вместо трёх плиток и списка плана — таблица; у каждого запроса ниже — вид и способ оплаты
function plan3(F,p){const h=hOf(F,/^Ծախսեր այս օբյեկտի վրա/);if(!h)return;ptr3();const sp=F.querySelector('#o-spent');
 for(let e=h.nextElementSibling;e&&e!==sp&&!e.matches('h2');){const n=e.nextElementSibling;e.remove();e=n}
 h.insertAdjacentHTML('afterend',pctb3(p));if(!sp)return;
 const L=R.d.reqs.filter(r=>r.place_id===p.id&&r.status!=='cancelled'&&r.status!=='rejected').sort((a,b)=>b.t-a.t),k=PK3&&PK3.startsWith(p.id)?PK3.slice(p.id.length):'',E=[...sp.children];
 E.forEach((e,i)=>{const r=L[i];if(!r)return;if(k&&kd3(r)!==k)return e.remove();
  e.querySelector('.a').insertAdjacentHTML('beforeend',`<span class="pkr">${hw3(r)==='tr'?'Փոխանցում':'Վճար'}<select data-ch="rcat3" data-id="${r.id}" aria-label="Ծախսի տեսակ">${KO3.map(([v,n])=>`<option value="${v}" ${(r.cat||'')===v?'selected':''}>${!v&&!r.cat&&kd3(r)!=='non'?KN3.find(x=>x[0]===kd3(r))[1]+' (ըստ ստացողի)':n}</option>`).join('')}</select></span>`)});
 sp.insertAdjacentHTML('beforebegin',`<h2 class="h">${k?'Հայտեր՝ '+KN3.find(x=>x[0]===k)[1].toLowerCase():'Հայտեր'}${k?` <button class="lk" data-act="pk3" data-id="${PK3}">Ցույց տալ բոլորը</button>`:''}</h2>`)}
A.pk3=id=>{PK3=PK3===id?null:id;render()};
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.ch==='rcat3')act(()=>sb.rpc('req_cat_set',{p_id:t.dataset.id,p_cat:t.value||null,p_device:'pc'}),'Ծախսի տեսակը նշված է').then(()=>render())});
