// ================= Ожидаемые расходы объекта по столбцам (запись 778) =================
// План / запрос / подтверждено / разница, по видам расхода и отдельно «Վճար» и «Փոխանցում».
// Перевод, записанный работником (статус noted), по правилу 31r отдельно не подтверждается: считается подтверждённым сразу.
const KN3=[['mat','Նյութեր'],['work','Աշխատանք'],['mech','Մեքենամեխանիզմ'],['oth','Լրացուցիչ պատվերներ'],['non','Տեսակը նշված չէ']];
// вид расхода = стикер (запись 780): на стройке три, топливо — только через офис; старые «инструмент» и «прочее» — материалы
const KC3={materials:'mat',crew:'work',machinery:'mech',tool:'mat',fuel:'mech',other:'mat'};
const off3=()=>(R.d.cfg||{}).office_place||null,isoff3=p=>!!p&&p.id===off3();
const KD3={crew:['Աշխատանք','st_crew'],machinery:['Մեքենամեխանիզմ','st_mech'],materials:['Նյութեր','st_mat'],fuel:['Վառելիք','st_fuel'],'':['Այլ','coins']};
const kl3=p=>isoff3(p)?['fuel','']:!p||p.dir_own?[]:['crew','machinery','materials'];
// у клиента ещё нет объекта — деньги идут через офис
const mpl3=(pl,ld)=>pl||(ld&&R.d.places.find(p=>p.id===ld.place_id))||(ld&&R.d.places.find(p=>p.id===off3()))||null;
const kt3=(act,id,p,cur)=>{const L=kl3(p);return L.length?`<div class="ktl3" role="radiogroup" aria-label="Ծախսի տեսակը">${L.map(k=>`<button class="tz ${cur===k?'on':''}" role="radio" aria-checked="${cur===k}" data-act="${act}" data-id="${id}|${k}">${i3(KD3[k][1])}<span>${KD3[k][0]}</span></button>`).join('')}</div>`:''};
// касса раньше вид не писала, но получателя без приложения выбирает из списка: техника, рабочие, бригада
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
function pctb3(p){if(p.dir_own)return pown3(p);const C=pcalc3(p),f0=x=>fm(x).replace(/\s*֏$/,''),v=x=>x==null?'<i>—</i>':x?f0(x):'<i>0</i>',d=x=>x==null?'<i>—</i>':x<0?`<b class="rd">−${f0(-x)}</b>`:f0(x);
 const row=(n,c,o={})=>`<tr class="${o.c||''}${o.k&&PK3===p.id+o.k?' on':''}"><th scope="row">${o.k&&c.n?`<button data-act="pk3" data-id="${p.id}${o.k}" aria-pressed="${PK3===p.id+o.k}" title="Ցույց տալ հայտերը">${n}</button>`:n}</th><td>${v(c.plan)}</td><td>${v(c.ask)}</td><td>${v(c.ok)}</td><td>${d(c.diff)}</td></tr>`;
 const body=KN3.map(([k,n])=>{const c=C.cell(k),t=C.cell(k,'tr');if((k==='oth'||k==='non')&&!c.n&&c.plan==null)return '';
  return row(n,c,{k})+(t.n||t.plan>0?row('Վճար',C.cell(k,'cash'),{c:'sb'})+row('Փոխանցում',t,{c:'sb'}):'')}).join('');
 const T=C.cell(),tr=C.cell('','tr'),non=C.cell('non');
 const nt=[C.all==null?'Նախատեսված գումարը դեռ նշված չէ, այն լրացնում է Թամարան դրամարկղից։':C.split?'':'Նախատեսված գումարը դեռ բաժանված չէ վճարի և փոխանցման, բաժանումը լրացնում է Թամարան դրամարկղից։',
  T.ok>T.paid+tr.ok?`Հաստատվածից դեռ չի տրվել ${fm(T.ok-T.paid-tr.ok)}։`:'',tr.ok?'Փոխանցումը առանձին հաստատում չի պահանջում, գրանցվելուց հետո համարվում է հաստատված։':'',non.n?`${non.n} հայտի տեսակը նշված չէ, այն կարելի է նշել ներքևի ցանկում։`:''].filter(Boolean);
 return `<section class="card px3"><table><thead><tr><th scope="col">Դրամով</th><th scope="col">Նախատեսված</th><th scope="col">Հայտ</th><th scope="col">Հաստատված</th><th scope="col">Տարբերություն</th></tr></thead><tbody>${body}</tbody><tfoot>${row('Ընդամենը',T,{c:'tt'})}${row('Վճար',C.cell('','cash'),{c:'sb'})}${row('Փոխանցում',tr,{c:'sb'})}</tfoot></table>${nt.map(x=>`<p class="note">${x}</p>`).join('')}</section>`}
// «наш объект»: видов стройки нет; в офисе отдельно топливо
function pown3(p){const C=pcalc3(p),L=C.L,row=(n,X,c='')=>`<tr class="${c}"><th scope="row">${n}</th><td>${fm(sum(X,r=>+r.amount_asked||0)).replace(/\s*֏$/,'')}</td><td>${fm(sum(X.filter(cf3),am3)).replace(/\s*֏$/,'')}</td></tr>`,F=L.filter(r=>r.cat==='fuel');
 return `<section class="card px3 ow3"><table><thead><tr><th scope="col">Դրամով</th><th scope="col">Հայտ</th><th scope="col">Հաստատված</th></tr></thead><tbody>${isoff3(p)?row('Վառելիք',F)+row('Այլ ծախսեր',L.filter(r=>r.cat!=='fuel')):''}</tbody><tfoot>${row('Ընդամենը',L,'tt')}${row('Վճար',L.filter(r=>hw3(r)==='cash'),'sb')}${row('Փոխանցում',L.filter(r=>hw3(r)==='tr'),'sb')}</tfoot></table>${isoff3(p)?'<p class="note">Գրասենյակի ծախսերը և վառելիքը ընդհանուր են, բաժանվում են երկու ընկերությունների միջև։</p>':''}</section>`}

// ---------- старые записи без объекта или без вида: выбрать один раз (запись 779) ----------
const L3S=()=>R.d.reqs.filter(r=>r.status!=='cancelled'&&r.status!=='rejected'&&(!r.place_id||(()=>{const p=R.d.places.find(x=>x.id===r.place_id);return p&&!p.dir_own&&kd3(r)==='non'})()));
const pls3=()=>R.d.places.filter(p=>p.kind==='client'||!p.kind).sort((a,b)=>isoff3(b)-isoff3(a)||(!!b.dir_own)-(!!a.dir_own)||pfull(a).localeCompare(pfull(b)));
function sort3(){const L=L3S().sort((a,b)=>(!!a.place_id)-(!!b.place_id)||b.t-a.t),A=L.filter(r=>!r.place_id),B=L.filter(r=>r.place_id),P=pls3();
 const row=r=>{const p=r.place_id&&R.d.places.find(x=>x.id===r.place_id);return `<div class="li so3"><b style="flex:none;width:46px">${dm(r.t)}</b><span class="a"><b style="display:inline">${plk(r.requester_id)||esc(r.requester_name||'—')}</b> ${fb3(r.firm)}<br><small>${esc(r.purpose||'')}</small></span><b class="v">${fm(am3(r))}</b><span class="sr3"><select data-ch="srp3" data-id="${r.id}" aria-label="Օբյեկտ"><option value="">Ընտրել օբյեկտը</option>${P.map(q=>`<option value="${q.id}" ${q.id===r.place_id?'selected':''}>${esc(pfull(q))}</option>`).join('')}</select>${p&&!p.dir_own?kt3('srk3',r.id,p,null):''}</span></div>`};
 return mhd3('folders','Լրացնել հին գրառումները',L.length?'Ընտրեք օբյեկտը, հետո՝ տեսակը։ Լրացված գրառումն ինքն անհետանում է ցուցակից։':'')+sc3('sort',L.length?`${A.length?`<h2 class="h3">Օբյեկտ չունի<b>${A.length} · ${fm(sum(A,am3))}</b></h2><section class="card">${A.slice(0,200).map(row).join('')}</section>`:''}${B.length?`<h2 class="h3">Տեսակը նշված չէ<b>${B.length} · ${fm(sum(B,am3))}</b></h2><section class="card">${B.slice(0,200).map(row).join('')}</section>`:''}`:`<section class="card"><div class="allok">${i3('ok')}<b>Բոլոր ծախսերն ունեն օբյեկտ և տեսակ</b></div></section>`)}
const sfix3=async(q,fn)=>{if(R.busy)return;R.busy=true;try{const x=await q(),e=rpcErr(x);if(e)toast('Չհաջողվեց՝ '+e);else fn()}catch(e){toast('Չհաջողվեց՝ '+(e.message||e))}finally{R.busy=false}render()};
A.srk3=v=>{const [id,k]=v.split('|'),r=rq33(id);if(r)sfix3(()=>sb.rpc('req_cat_set',{p_id:id,p_cat:k,p_device:'pc'}),()=>{r.cat=k})};
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||t.dataset.ch!=='srp3'||!t.value)return;const r=rq33(t.dataset.id),p=R.d.places.find(x=>x.id===t.value);if(!r||!p)return;
 sfix3(()=>sb.rpc('req_set_place',{p_id:r.id,p_place:p.id,p_device:'pc'}),()=>{r.place_id=p.id;const f=isoff3(p)?'common':p.firm;if(f){r.firm=f;const c=R.d.cash.find(x=>x.id===r.issue_id);if(c)c.firm=f}if(!p.dir_own&&!['crew','machinery','materials'].includes(r.cat))r.cat=null})});

// вкладка «Գումար» объекта: вместо трёх плиток и списка плана — таблица; у каждого запроса ниже — вид и способ оплаты
function plan3(F,p){const h=hOf(F,/^Ծախսեր այս օբյեկտի վրա/);if(!h)return;ptr3();const sp=F.querySelector('#o-spent');
 for(let e=h.nextElementSibling;e&&e!==sp&&!e.matches('h2');){const n=e.nextElementSibling;e.remove();e=n}
 h.insertAdjacentHTML('afterend',pctb3(p));if(!sp)return;
 const L=R.d.reqs.filter(r=>r.place_id===p.id&&r.status!=='cancelled'&&r.status!=='rejected').sort((a,b)=>b.t-a.t),k=PK3&&PK3.startsWith(p.id)?PK3.slice(p.id.length):'',E=[...sp.children];
 E.forEach((e,i)=>{const r=L[i];if(!r)return;if(k&&kd3(r)!==k)return e.remove();
  e.querySelector('.a').insertAdjacentHTML('beforeend',`<span class="pkr">${hw3(r)==='tr'?'Փոխանցում':'Վճար'}${p.dir_own?(r.cat==='fuel'?' · Վառելիք':''):`<select data-ch="rcat3" data-id="${r.id}" aria-label="Ծախսի տեսակ"><option value="">${kd3(r)==='non'?'Նշել տեսակը':KN3.find(x=>x[0]===kd3(r))[1]}</option>${['crew','machinery','materials'].map(k=>`<option value="${k}" ${r.cat===k?'selected':''}>${KD3[k][0]}</option>`).join('')}</select>`}</span>`)});
 sp.insertAdjacentHTML('beforebegin',`<h2 class="h">${k?'Հայտեր՝ '+KN3.find(x=>x[0]===k)[1].toLowerCase():'Հայտեր'}${k?` <button class="lk" data-act="pk3" data-id="${PK3}">Ցույց տալ բոլորը</button>`:''}</h2>`)}
A.pk3=id=>{PK3=PK3===id?null:id;render()};
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.ch==='rcat3')act(()=>sb.rpc('req_cat_set',{p_id:t.dataset.id,p_cat:t.value||null,p_device:'pc'}),'Ծախսի տեսակը նշված է').then(()=>render())});
