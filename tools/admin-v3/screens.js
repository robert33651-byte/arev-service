// ================= ՆՈՐ ԷԿՐԱՆՆԵՐ: Այսօր և Օբյեկտներ (шаги 1–2) =================
// Прежние функции экранов остаются источником: из их вёрстки берутся готовые куски (стадия, переписка, деньги, файлы),
// поэтому правка в admin/v2 приходит и сюда, и ни одна кнопка не переписывается вручную.
const vObjOld=vObj,vLeadsOld=vLeads,decCardOld=decCard;
const TP3=document.createElement('template');
const cut3=(html,fn)=>{TP3.innerHTML=html;const r=fn(TP3.content);TP3.innerHTML='';return r};
const hOf=(F,re)=>[...F.querySelectorAll('h2.h')].find(h=>re.test(h.textContent.trim()));
const take3=(...E)=>E.map(e=>{if(!e)return '';const h=e.outerHTML;e.remove();return h}).join('');
const top3=(F,q)=>[...F.children].filter(e=>e.matches(q)); // :scope в куске вёрстки не работает
const rest3=F=>[...F.children].map(e=>e.outerHTML).join('');
const SM3=(k,d)=>{try{return JSON.parse(localStorage.getItem('arev.v3.'+k))||d}catch(e){return d}},SMS=(k,v)=>{try{localStorage.setItem('arev.v3.'+k,JSON.stringify(v))}catch(e){}};
const n1=s=>String(s||'').trim().split(' ')[0];
const fb3=f=>f==='ae'?'<em class="fb ae">Solar</em>':f==='eb'?'<em class="fb eb">Energo</em>':f==='common'?'<em class="fb">ընդհանուր</em>':'<em class="fb no">ընկերություն չկա</em>';
const oic=p=>p.firm==='eb'?'o_electro':'o_solar';

// ---------- վերևից իջնող պատուհան ----------
let BT3=null;
function ban3(t,L){let e=document.getElementById('ban3');if(!e){e=document.createElement('div');e.id='ban3';e.setAttribute('role','status');document.body.appendChild(e);e.addEventListener('click',()=>{e.className=''})}
 e.innerHTML=`${i3('ok')}<span><b>${esc(t)}</b>${L.filter(Boolean).map(x=>`<small>${esc(x)}</small>`).join('')}</span>`;e.className='on';clearTimeout(BT3);BT3=setTimeout(()=>{e.className=''},7000)}
async function cashBan(t){let k=null;try{const c=await sb.rpc('cash_state');k=c&&c.data&&!c.data.error?c.data:null}catch(e){}
 ban3(t,k&&k.left!=null?['Դրամարկղում կմնա՝ '+fm(k.left),`Սպասում են գանձապահի տալուն՝ ${k.appr_n} · ${fm(k.appr_sum)}`,k.pend_n&&k.disp_n!=null?`Տրված է, ստացումը հաստատված չէ՝ ${k.pend_n} · ${fm(k.pend_sum)}`:'']:['Գանձապահը կտա գումարը'])}

// ---------- գումարի հայտ ----------
const amt3=id=>parseInt(String((document.getElementById('ra_'+id)||{}).value||'').replace(/\D/g,''),10)||0,rnote3=id=>((document.getElementById('rn_'+id)||{}).value||'').trim()||null;
function rq3(r){const M=(R.d.msgs[r.id]||[]).filter(m=>['cashier','worker','admin'].includes(m.actor_role)),P=R.d.pics[r.id]||[],o=r.place_id&&olk(r.place_id),nt=!!(R.so||{})['rn'+r.id];
 return `<article class="rq" data-rq="${r.id}"><div class="hd3">${i3(FUEL_RE.test(r.purpose||'')?'fuel':'coins')}<span class="a"><b>${plk(r.requester_id)||esc(r.requester_name||'—')}</b><small>${esc(r.purpose||'')}</small></span><input class="ram" type="text" inputmode="numeric" id="ra_${r.id}" value="${+r.amount_approved||+r.amount_asked||0}" aria-label="Հաստատվող գումար"><span class="dr">֏</span></div>
 <div class="rqi">${fb3(r.firm)}<span>${dm(r.t)} ${hm(r.t)}</span>${r.status==='waiting'?'<span class="am">խնդրել եք սպասել</span>':r.status==='new'?'<span>դեռ դրամարկղում է</span>':'<span>փոխանցել է դրամարկղը</span>'}${o?`<span>${o}</span>`:''}</div>
 ${M.map(m=>`<p class="rqm"><b>${esc(n1(m.actor_name))}՝</b> ${esc(m.body)}</p>`).join('')}
 ${P.length?`<div class="rqp">${P.map(m=>R.urls&&R.urls[m.path]?`<a href="${esc(R.urls[m.path])}" target="_blank" rel="noopener" title="Կտրոն"><img src="${esc(R.urls[m.path])}" alt="Կտրոն"></a>`:'<span class="chip">կտրոն</span>').join('')}</div>`:''}
 ${r.firm?'':`<div class="rqi"><span>Նշել ընկերությունը՝</span><button class="bt s ae3" data-act="fset" data-k="req" data-id="${r.id}" data-v="ae">Solar</button><button class="bt s eb3" data-act="fset" data-k="req" data-id="${r.id}" data-v="eb">Energo</button></div>`}
 ${nt?`<div class="rsy3"><input type="text" id="rn_${r.id}" maxlength="500" placeholder="Պատասխանել աշխատակցին" aria-label="Պատասխան աշխատակցին" class="rnt"><button class="bt" data-act="rnsay" data-id="${r.id}">Ուղարկել</button></div>`:''}
 <div class="b3">${dcb3(r,'reqok')}<button class="rn s3" data-act="sopen" data-id="rn${r.id}" aria-pressed="${nt}" title="Պատասխանել" aria-label="Պատասխանել">${ic('chat')}</button></div></article>`}
const dec1=async(id,a,m)=>{let ok=false;await act(async()=>{const x=await sb.rpc('req_decide',{p_id:id,p_amount:null,p_note:rnote3(id),p_extra:null,p_task:null,...a});ok=!rpcErr(x);return x},m);return ok};
// имя склоняем только у человека; служебное «кому» (бригада, офис) — в кавычках, без окончания
const whoR3=(r,c)=>r.requester_id||stf(r.requester_id)?hyN(n1((stf(r.requester_id)||{}).name||r.requester_name),c):r.requester_name?`«${r.requester_name}»`:'';
// как в приложении: крестик, «Սպասել», птичка
const dcb3=(r,ok)=>`<button class="dcx" data-act="reqno" data-id="${r.id}" title="Մերժել" aria-label="Մերժել">${ic('x')}</button>${r.status==='waiting'?'':`<button class="dcw" data-act="reqwt" data-id="${r.id}">Սպասել</button>`}<button class="dck" data-act="${ok}" data-id="${r.id}" title="Հաստատել" aria-label="Հաստատել">${ic('check')}</button>`;
const reqok3=async(id,v,done)=>{const r=R.d.reqs.find(x=>x.id===id);if(!r)return;if(!v)return toast('Գրեք գումարը');const w=stf(r.requester_id);if(!confirm(`Հաստատե՞լ ${fm(v)}${w?' '+hyN(n1(w.name),'dat'):r.requester_name?` · «${r.requester_name}»`:''}`))return;if(await dec1(id,{p_decision:'approve',p_amount:v},'Հաստատված է')){if(done)done();cashBan('Հաստատված է · '+fm(v))}};
A.reqok=id=>reqok3(id,amt3(id));
A.reqwt=async id=>{const r=R.d.reqs.find(x=>x.id===id);if(!r||!confirm(`Խնդրե՞լ ${whoR3(r,'dat')} սպասել՝ ${fm(r.amount_asked)}\n\nՀայտը կմնա ցուցակում, աշխատակիցը ծանուցում կստանա։`))return;dec1(id,{p_decision:'wait'},'Խնդրել եք սպասել')};
decCard=x=>x.k==='req'?rq3(x.r):decCardOld(x);
A.gonotes=()=>go({n:'dec',k:'dn'});
// որոշումները, որոնք թաքցրել է ընկերության ընտրությունը
const oth3=()=>{if(!R.firm)return '';const n=decisions().length,f=R.firm;R.firm='';const all=decisions().length;R.firm=f;return all>n?`<button class="wb3 rd3 oth" data-firm="">${i3('bell')}<span class="a"><b>Մյուս ընկերությունում ևս ${all-n} որոշում է սպասում</b></span><span class="lk">Ցույց տալ բոլորը</span></button>`:''};

// ---------- իմ սալիկները ----------
let PINS=SM3('pins',null)||['f:Ով որտեղ է','f:Նոր առաջադրանք','f:Վառելիք','f:Օբյեկտների քարտեզ','f:Դրամարկղի գրառումներ','f:Մատյան՝ ով ինչ է արել'],PED=false;
A.pin3=k=>{PINS=PINS.includes(k)?PINS.filter(x=>x!==k):[...PINS,k];SMS('pins',PINS);render()};
A.ped3=()=>{PED=!PED;render()};
const star3=k=>`<button class="rn st3 ${PINS.includes(k)?'on':''}" data-act="pin3" data-id="${esc(k)}" aria-pressed="${PINS.includes(k)}" title="${PINS.includes(k)?'Հանել իմ սալիկներից':'Ավելացնել իմ սալիկներին'}" aria-label="Իմ սալիկներ"><svg viewBox="0 0 24 24" width="21" height="21"><path fill="currentColor" d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"/></svg></button>`;
function pins3(){const D=R.d,one=k=>{const id=k.slice(2);if(k[0]==='f'){const f=F3.find(x=>x.t===id);return f?ftile(f):''}if(k[0]==='o'){const p=D.places.find(x=>x.id===id);return p?`<button class="tz" data-go="obj" data-id="${id}">${i3(oic(p))}<span>${esc(pcl(p)||p.name)}</span></button>`:''}if(k[0]==='l'){const l=D.leads.find(x=>x.id===id);return l?`<button class="tz" data-act="golead" data-id="${id}">${i3('client')}<span>${esc(l.client_name||l.phone||'—')}</span></button>`:''}return ''};
 return `<section class="card cdf"><h2 class="h3">Իմ սալիկները<button class="lk" data-act="ped3">${PED?'պատրաստ է':'փոխել'}</button></h2><div class="scr" data-scr="pins">${PED?`<p class="cap3" style="padding:0 0 8px">Սեղմեք՝ ավելացնելու կամ հանելու համար։ Օբյեկտն ու հաճախորդն ավելացվում են իրենց էջի աստղով։</p><div class="t3">${F3.map(f=>`<button class="tz ${PINS.includes('f:'+f.t)?'on':''}" data-act="pin3" data-id="f:${esc(f.t)}" aria-pressed="${PINS.includes('f:'+f.t)}">${i3(f.i)}<span>${f.s||f.t}</span></button>`).join('')}</div>`:`<div class="t3">${PINS.map(one).join('')||'<p class="emp" style="grid-column:1/-1">Սալիկ դեռ չկա</p>'}</div>`}</div></section>`}

// ---------- ԱՅՍՕՐ ----------
const MON3=['հունվարի','փետրվարի','մարտի','ապրիլի','մայիսի','հունիսի','հուլիսի','օգոստոսի','սեպտեմբերի','հոկտեմբերի','նոյեմբերի','դեկտեմբերի'];
function vDay3(){const D=R.d,x=dec3(),H=hands3(),N=newStaff3(),T=team(),on=T.filter(m=>stat(m).c==='gr').length,L=lateObjs().map(p=>({p,s:stg(p)})).sort((a,b)=>(b.s.days-b.s.lim)-(a.s.days-a.s.lim)),oth=x.rest+H.length+N.length,fo=R.view.fin,m=M(),d=new Date();
 const kp=(i,t,v,s,at,c)=>`<button class="kp3" ${at}>${i3(i)}<span class="a"><small>${t}</small><b class="${c||''}">${v}</b><small>${s}</small></span></button>`,mt=(l,v,c,k)=>`<button class="kp3 mn3" data-go="money"><span class="a"><small>${l}</small><b class="${c||''}">${v}</b>${k&&!R.firm?fi5(k):''}</span></button>`;
 const n=k=>k==='hand'?H.length:k==='staff'?N.length:x.n(k),rq=x.d.filter(y=>y.k==='req').map(y=>y.r).sort((a,b)=>(a.status==='waiting')-(b.status==='waiting')||a.t-b.t);
 const ins=insToday(),inn=ins?cut3(ins,F=>[...F.querySelector('section').children].map(e=>e.outerHTML).join('')):'',tot=ins?cut3(ins,F=>F.querySelector('h2 small').textContent):'';
 return hdr(`Այսօր, ${MON3[d.getMonth()]} ${d.getDate()}`)+oth3()+`<div class="full day3"><div class="k4">${kp('bell','Սպասում են ձեզ',x.req+oth,`${x.req} հայտ, ${oth} այլ որոշում`,'data-go="dec"',x.req+oth?'rd':'gr')}${kp('helmet','Հիմա աշխատում են',on+' / '+T.length,on<T.length?(T.length-on)+'-ը դեռ չի սկսել կամ ավարտել է':'բոլորն աշխատում են','data-go="team"')}${kp(R.firm==='eb'?'o_electro':'o_solar','Ուշացող օբյեկտներ',L.length,L.length?`ամենաշատը՝ ${esc(pcl(L[0].p)||L[0].p.name)}, ${L[0].s.days-L[0].s.lim} օր`:'բոլորը ժամկետում են','data-act="late3"',L.length?'rd':'gr')}${kp('wallet','Դրամարկղ և բանկ',fo?fm(m.have):'• • • • •',fo?(R.firm?'':fi5(o=>o.cash+o.bank))+'սեղմեք՝ փակելու համար':'սեղմեք՝ գումարը տեսնելու համար','data-act="sumtg"')}</div>
 ${fo?`<div class="k4">${mt('Սպասվող մուտք',fm(m.s34),'gr',o=>o.ec+o.eb)}${mt('Ծախս՝ 5–8',fm(m.exp),'rd','out')}${mt('Մուտք − ծախս',sg(m.left),m.left<0?'rd':'','left')}${mt('Ամբողջ պատկերը','Գումար')}</div>${lost(m.open,'սպասվող մուտք')}`:''}
 <div class="d3"><section class="card cdf"><h2 class="h3">Գումարի հայտեր${rq.length?` <span class="bdg">${rq.length}</span>`:''}<button class="lk" data-go="reqs">պատմությունը</button></h2><div class="scr g1" data-scr="rq">${rq.map(rq3).join('')||`<div class="allok" style="min-height:140px">${i3('ok')}<b>Նոր հայտ չկա</b></div>`}</div>
 <h2 class="h3 oh3">Այլ որոշումներ</h2><div class="t4d">${DK3.filter(q=>q[0]!=='req').map(q=>[...q,n(q[0])]).sort((a,b)=>!!b[3]-!!a[3]).slice(0,8).map(([k,t,i,c])=>`<button class="tz" data-act="dkgo" data-id="${k}">${i3(i)}<span>${DS3[k]||t}</span>${c?`<i class="bd">${c}</i>`:`<i class="okk">${ic('check')}</i>`}</button>`).join('')}</div></section>
 <section class="card cdf"><h2 class="h3">Ով որտեղ է հիմա<button class="lk" data-go="team">թիմը</button></h2><div class="mp3"><div id="map" data-kind="now" data-k="now|today"></div></div><div class="pps">${T.map(q=>{const s=stat(q),w=work(q);return `<button data-go="person" data-id="${q.id}" title="${esc(q.name)} · ${esc(s.t)}"><span class="av c${w.late.length?'rd':s.c}">${esc((q.name||'?')[0])}</span><span>${esc(n1(q.name))}</span></button>`}).join('')}</div></section>
 <div class="cl3"><section class="card cdf ins3"><h2 class="h3">Այսօրվա մուտքեր${tot?` <small class="gr">${tot}</small>`:''}<button class="lk" data-go="cash">դրամարկղ</button></h2><div class="scr" data-scr="ins">${inn||'<p class="emp">Այսօր մուտք դեռ չկա</p>'}</div></section>${pins3()}</div></div></div>`}
vToday=vDay3;
const DS3={hand:'Գումար աշխ. մոտ',er:'Պատվերի գումար',due:'Ուշացած վճար.',trep:'Առաջադր.',leave:'Բացակայ.',appeal:'Դիմումներ',dn:'Հիշեցումներ',late:'Ուշացող փուլեր',staff:'Նոր աշխ.',bf:'Հետին ամսաթիվ',disp:'Առարկված'};
A.dkgo=k=>go({n:'dec',k});
// опаздывающие: список и карта показывают только их; из меню слева «Օբյեկտներ» снова открывается как обычно (запись 777)
A.late3=()=>{LS3.of='late';LS3.who='';R.form.q='';go({n:'objs'})};
document.addEventListener('click',e=>{if(LS3.of==='late'&&e.target.closest&&e.target.closest('.rail [data-go="objs"]'))LS3.of='cur'},true);

// ---------- ՕԲՅԵԿՏՆԵՐ. ցուցակը ----------
const LS3={of:'cur',lf:'new',who:'',more:false};
const objBase=()=>objsAll().filter(p=>fok(p)||!p.firm).map(p=>({p,s:ost(p),g:stg(p)}));
const reqAt=()=>{const S={};reqWait().forEach(r=>{if(r.place_id)S[r.place_id]=(S[r.place_id]||0)+1});return S};
const OF3={cur:['Ընթացիկ',(x,Q)=>!x.p.stage_done&&!x.p.dir_own],req:['Հայտեր',(x,Q)=>!!Q[x.p.id]],fin:['Ավարտված',x=>!!x.p.stage_done&&!x.p.dir_own],own:['Մեր',x=>!!x.p.dir_own],
 late:['Ուշացող',x=>!!(x.g&&x.g.late)&&fok(x.p)], wait:['Սպասվող վճարումով',x=>x.s.wait>0],got:['Վճար ստացված',x=>x.s.got>0],paid:['Վճարված, ընթացքում',x=>x.s.paid],all:['Բոլորը',()=>true]};
const LL3=()=>R.d.leads.filter(l=>l.stage!=='object'&&(fok(l)||!l.firm)),lv=l=>l.stage!=='closed';
const LF3={new:['Նոր',l=>lv(l)&&!l.hold_until&&!l.need_meas],meas:['Չափագրում',l=>lv(l)&&!l.hold_until&&!!l.need_meas],hold:['Հետաձգված',l=>lv(l)&&!!l.hold_until],closed:['Մերժված',l=>!lv(l)],
 office:['Գրասենյակում',l=>l.stage==='new'||l.stage==='fix'],bank:['Բանկում',l=>l.stage==='bank'],confirm:['Սպասում է աշխատողին',l=>l.stage==='confirm'],miss:['Պակասում է փաստաթուղթ',l=>ldMiss(l).length>0],live:['Բոլոր ընթացիկները',lv]};
A.of=id=>{if(id==='leads')return go({n:'objs',id:'leads'});if(id==='map'){LS3.of='all';return go({n:'objs'})}LS3.of=OF3[id]?id:'cur';R.form.q='';R.view.n==='objs'&&!R.view.id?render():go({n:'objs'})};
A.lf3=id=>{if(LF3[id])LS3.lf=id;R.form.q='';R.view.n==='objs'&&R.view.id==='leads'&&!R.view.lead?render():go({n:'objs',id:'leads'})};A.lsort=id=>A.lf3(id==='new'?'office':id);
IP.flt='<path d="M4 7h16M7 12h10M10 17h4"/>';
A.more3=()=>{LS3.more=!LS3.more;render()};A.who0=()=>{LS3.who='';list0()};
A.leadall=()=>go({n:'objs',id:'leads'});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.ch==='who3'){LS3.who=e.target.value;list0()}});
const who3=()=>`<select data-ch="who3" data-sel3 aria-label="Աշխատակից"><option value="">Բոլոր աշխատակիցները</option>${team().map(m=>`<option value="${m.id}" ${LS3.who===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select>`;
const nq3=(act1,cur,k,n,t)=>`<button class="nq ${cur===k?'on':''}" data-act="${act1}" data-id="${k}" aria-pressed="${cur===k}"><b>${n}</b><span>${t}</span></button>`;
function list3(){const D=R.d,ld=R.view.n==='objs'&&R.view.id==='leads',B=objBase(),LA=LL3(),Q=reqAt();
 // шапка списка в три спокойных ряда (запись 833): что смотрим, четыре главных отбора, поиск; остальное — под значком отбора
 const top=`<div class="hd33" role="tablist"><button class="ht3 ${ld?'':'on'}" role="tab" aria-selected="${!ld}" data-act="of" data-id="${ld?LS3.of:'cur'}">Օբյեկտներ</button><button class="ht3 ${ld?'on':''}" role="tab" aria-selected="${ld}" data-act="${ld?'lf3':'of'}" data-id="${ld?'live':'leads'}" title="Բոլոր ընթացիկ հաճախորդները">Հաճախորդներ</button></div>`;
 const F=ld?LF3:OF3,cur=ld?LS3.lf:LS3.of,ac=ld?'lf3':'of',cnt=k=>ld?LA.filter(l=>LF3[k][1](l)&&whl3(l)).length:B.filter(x=>OF3[k][1](x,Q)&&who33(x)).length,K=Object.keys(F),mo=LS3.more,ex=K.indexOf(cur)>3,wh=LS3.who&&stf(LS3.who);
 const flt=`<div class="nq4 q33">${K.slice(0,4).map(k=>nq3(ac,cur,k,cnt(k),F[k][0])).join('')}</div><div class="lrow"><label class="sr33">${ic('search')}<input type="search" data-in="q" class="ls3" value="${esc(R.form.q||'')}" placeholder="Որոնել ցուցակում" aria-label="Որոնել ցուցակում"></label><button class="rn fl33 ${mo?'on':''}" data-act="more3" aria-expanded="${mo}" title="Այլ ընտրություն" aria-label="Այլ ընտրություն">${ic('flt')}${!mo&&(ex||wh)?'<i></i>':''}</button></div>${mo?`<div class="mo33">${who3()}<div class="nq3 ${K.length-4===4?'n4':''}">${K.slice(4).map(k=>nq3(ac,cur,k,cnt(k),F[k][0])).join('')}</div></div>`:ex||wh?`<div class="ch33">${ex?`<button data-act="${ac}" data-id="${ld?'new':'cur'}" title="Հանել">${F[cur][0]}${ic('x')}</button>`:''}${wh?`<button data-act="who0" title="Հանել">${esc(n1(wh.name))}${ic('x')}</button>`:''}</div>`:''}`;
 let body='';
 if(ld){const L=pick3l().sort((a,b)=>LS3.lf==='closed'?ms(b.closed_at||b.created_at)-ms(a.closed_at||a.created_at):ms(a.created_at)-ms(b.created_at));
  body=L.map(l=>{const dy=Math.floor((Date.now()-ms(l.stage==='bank'&&l.bank_at?l.bank_at:l.created_at))/864e5),c=lds17(l),bad=lv(l)&&(l.stage==='fix'||dy>=3&&!l.hold_until);
   return `<button class="ow ${R.view.lead===l.id?'on':''}" data-act="golead" data-id="${l.id}">${i3(l.need_meas?'tape':'client')}<span class="a"><b>${esc(l.client_name||l.phone||'—')}</b><small class="${bad?'rd':''}">${esc(n1(l.holder_name&&lv(l)?l.holder_name:l.staff_name)||'—')}, ${!lv(l)?'մերժված է':l.hold_until?'մինչև '+dmy(l.hold_until):l.need_meas?'պետք է չափագրել':c[0]}${lv(l)&&dy>0&&!l.hold_until?', '+dy+' օր':''}</small></span><span class="rt">${l.price?`<b>${fm(l.price).replace(/\s?֏/,'')}</b>`:''}${fb3(l.firm)}</span></button>`}).join('');
 }else{const L=pick3o();
  const row=({p,s,g})=>{const lt=g&&g.late,v=LS3.of==='got'?s.got:s.wait;return `<button class="ow ${R.view.n==='obj'&&R.view.id===p.id?'on':''}" data-go="obj" data-id="${p.id}">${i3(oic(p))}<span class="a"><b>${esc(pcl(p)||p.name)}</b><small class="${lt?'rd':''}">${lt?esc(g.d.name)+', ուշանում է '+(g.days-g.lim)+' օր':[pcl(p)?esc(p.name):p.dir_own&&p.client_name&&p.client_name!==p.name?esc(p.client_name):'',p.holder_name||stf(p.holder_id)?esc(n1(p.holder_name||stf(p.holder_id).name)):''].filter(Boolean).join(', ')||esc(p.address||'')}</small>${p.lat==null?'<small class="am">տեղը նշված չէ</small>':''}</span><span class="rt">${v?`<b class="${LS3.of==='got'?'gr':''}">${fm(v).replace(/\s?֏/,'')}</b>`:''}<span class="rt2">${Q[p.id]?`<em class="fb rq0" title="Գումարի հայտ է սպասում">${Q[p.id]} հայտ</em>`:''}${fb3(p.firm)}</span></span></button>`};
  const nm=(a,b)=>pfull(a.p).localeCompare(pfull(b.p),'hy');
  if(LS3.of==='got')body=L.sort((a,b)=>b.s.got-a.s.got).map(row).join('');
  else if(LS3.of==='own'||LS3.of==='fin')body=L.sort((a,b)=>b.s.wait-a.s.wait||nm(a,b)).map(row).join('');
  else{const G=[],lt=L.filter(x=>x.g&&x.g.late).sort((a,b)=>(b.g.days-b.g.lim)-(a.g.days-a.g.lim)),ok=L.filter(x=>!(x.g&&x.g.late)),by={};
   ok.forEach(x=>{const k=x.p.stage_done?'z8':x.p.dir_own?'z7':!x.g?'z9':'s'+String(x.p.stage).padStart(3,'0')+(x.p.stage>=100||x.p.hh?'hh':x.p.firm||'');(by[k]=by[k]||[]).push(x)});
   if(lt.length)G.push(['Ուշացող','rd',lt]);Object.keys(by).sort().forEach(k=>{const X=by[k].sort((a,b)=>b.s.wait-a.s.wait||nm(a,b)),g=X[0].g;G.push([k==='z8'?'Ավարտված':k==='z7'?'Մեր օբյեկտները':k==='z9'?'Փուլը նշված չէ':`${g.i+1}/${g.n} · ${esc(g.d.name)}`,'',X])});
   body=G.map(([t,c,X])=>`<div class="gh3 ${c}">${t}<span>${X.length}</span></div>${X.map(row).join('')}`).join('')}}
 return `<aside class="lst3">${top}${flt}<div class="scr lsc" data-scr="lst${ld?'l'+LS3.lf:'o'+LS3.of}">${body||'<p class="emp">Այստեղ դատարկ է</p>'}</div></aside>`}
const who33=x=>!LS3.who||x.p.holder_id===LS3.who,whl3=l=>!LS3.who||l.staff_id===LS3.who||l.holder_id===LS3.who;
const pick3o=()=>{const q=nz(R.form.q||'').trim(),Q=reqAt();return objBase().filter(x=>OF3[LS3.of][1](x,Q)&&who33(x)&&(!q||nz([x.p.name,x.p.client_name,x.p.address,x.p.phone].join(' ')).includes(q)))};
const pick3l=()=>{const q=nz(R.form.q||'').trim();return LL3().filter(l=>LF3[LS3.lf][1](l)&&whl3(l)&&(!q||nz([l.client_name,l.phone,l.address,l.staff_name].join(' ')).includes(q)))};
// законченные на карте — переключателем (запись 834): по умолчанию карта показывает то же, что список; те же работник и поиск действуют и на законченные
let FIN3=false;try{FIN3=localStorage.getItem('arev.v3.mapfin')==='1'}catch(e){}
const fin3=()=>{const o=LS3.of;LS3.of='fin';try{return pick3o()}finally{LS3.of=o}},fsw3=()=>!['fin','all'].includes(LS3.of);
A.mfin=()=>{FIN3=!FIN3;try{localStorage.setItem('arev.v3.mapfin',FIN3?'1':'0')}catch(e){}render()};
R.mapOk=p=>R.view.n==='person'?topen3(R.view.id).some(t=>t.place_id===p.id):R.view.n!=='objs'||pick3o().some(x=>x.p.id===p.id)||(FIN3&&fsw3()&&fin3().some(x=>x.p.id===p.id));
const two3=(title,right,open)=>hdr(title)+oth3()+`<div class="full tw3 ${open?'op':''}">${list3()}<div class="det3">${right}</div></div>`;

// ---------- ընդհանուր պատկերը, երբ ոչինչ բացված չէ ----------
const tot3=L=>`<span class="tt3">${L.map(([t,v,c])=>`<span>${t} <b class="${c||''}">${v}</b></span>`).join('')}</span>`;
function over3(){const D=R.d,X=pick3o(),all=objsAll(),no=D.exp.filter(e=>e.status==='open'&&!e.place_id&&(fok(e)||!e.firm)),off=X.filter(x=>x.p.lat==null).length,sw=fsw3(),FX=sw?fin3().filter(x=>x.p.lat!=null).length:0,fs=sw?FIN3&&FX>0:X.some(x=>x.p.stage_done);
 return `${lost(all,'օբյեկտ')}${D.sdef?'':'<p class="note">Փուլերը բազայում դեռ ավելացված չեն։</p>'}
 <section class="card cdf mpo"><h2 class="h3">Քարտեզում՝ ${LS3.of==='all'?'բոլոր օբյեկտները':'«'+OF3[LS3.of][0]+'»'}${tot3([['Սպասվում է',fm(sum(X,x=>x.s.wait)),'am'],['Ստացված',fm(sum(X,x=>x.s.got)),'gr']])}</h2><div class="mp3"><div id="map" data-kind="objs" data-k="objs|${esc([R.firm,LS3.of,LS3.who,nz(R.form.q||'').trim(),sw&&FIN3?'f':''].join('|'))}"></div></div><p class="lg4">${sw&&FX?`<button class="sw33" role="switch" aria-checked="${FIN3}" data-act="mfin"><i></i>Ցույց տալ ավարտվածները<b>${FX}</b></button>`:''}<span><i class="g"></i>ժամկետում է</span><span><i class="y"></i>սպասվող վճարում կա</span><span><i class="r"></i>փուլն ուշանում է</span>${fs?'<span><i class="s"></i>ավարտված է</span>':''}${off?`<span>տեղը նշված չէ՝ ${off}</span>`:''}</p></section>
 ${no.length?`<section class="card cdf nob"><h2 class="h3">Սպասվող մուտքեր՝ առանց օբյեկտի <span class="chip am">${no.length}</span><small>${fm(sum(no))}</small></h2><div class="scr" data-scr="nob">${no.map(e=>`<div class="li lnk" data-go="exp" data-id="${e.id}" role="button" tabindex="0"><span class="a"><b style="display:inline">${esc(e.partner||e.source||'—')}</b> ${fb3(e.firm)}<br><small class="mu">${e.partner&&e.source&&e.partner!==e.source?esc(e.source)+' · ':''}${(e.origin||'worker')==='worker'?'աշխատակցի պատվեր':'գրանցել է'}${e.by_name?'՝ '+esc(e.by_name):''} · ${dm(ms(e.created_at))}</small></span><b class="v">${fm(e.amount)}</b></div>`).join('')}</div></section>`:''}`}
function overL3(){const X=pick3l();return cut3(vLeadsOld(),F=>{const by=hOf(F,/^Ըստ աշխատակիցների/),sec=by&&by.nextElementSibling;
 return `<section class="card cdf mpo"><h2 class="h3">Հաճախորդներն ըստ աշխատակիցների${tot3([[LS3.lf==='live'?'Բոլոր ընթացիկների արժեքը':'«'+LF3[LS3.lf][0]+'» խմբի արժեքը',fm(sum(X,x=>+x.price||0))]])}</h2><div class="scr" data-scr="ovl">${sec?sec.innerHTML:'<p class="emp">Հաճախորդ դեռ չկա</p>'}</div></section>`})}

// ---------- փուլերի և փոխանցումների պատմություն (правила — mobile/src/Chain.js, менять вместе) ----------
const CH_DUP=/^(փուլը փոխել է՝|օբյեկտը նշել է ավարտված|պատասխանատու է նշանակվել՝)/;
const held3=t=>{const d=Math.floor(t/864e5);if(d>=1)return d+' օր';const h=Math.floor(t/36e5);return h>=1?h+' ժամ':'մեկ ժամից քիչ'};
function chainB(data,p,now){const ev=[],H=data.hands||[],S=data.stages||[];H.forEach(h=>ev.push({t:ms(h.at),k:'h',x:h}));S.forEach(s=>ev.push({t:ms(s.at),k:'s',x:s}));
 ev.sort((a,b)=>Math.abs(a.t-b.t)<5000&&a.k!==b.k?(a.k==='h'?-1:1):a.t-b.t);
 const B=[],h0=H[0],s0=S[0],cr=data.created_at||p.created_at;let holder=h0?h0.from||null:p.holder_name||null,since=!h0&&p.holder_at?ms(p.holder_at):cr?ms(cr):ev[0]?ev[0].t:now;
 let cur={stage:s0?(s0.from!=null?s0.from:null):p.stage!=null?p.stage:null,at:cr?ms(cr):since,rows:[],by:null,note:null,done:false};
 const close=(t,to,x)=>{if(holder?(to||t-since>60000):(to&&t-since>60000))cur.rows.push({who:holder,from:since,till:t,to:to||null,by:x?x.by:null,note:x?x.note:null});since=t};
 ev.forEach(e=>{if(e.k==='h'){close(e.t,e.x.to||'—',e.x);holder=e.x.to||null}else{if(holder)close(e.t,null,null);if(cur.rows.length||cur.stage!=null)B.push(cur);cur={stage:e.x.to,at:e.t,rows:[],by:e.x.by,note:e.x.note,done:!!e.x.done}}});
 if(holder)cur.rows.push({who:holder,from:since,till:null,to:null,now:true});if(cur.rows.length||cur.stage!=null)B.push(cur);
 B.forEach((b,i)=>{b.end=B[i+1]?B[i+1].at:null;b.dur=(b.end||now)-b.at;b.rows.forEach(r=>{r.dur=(r.till||now)-r.from})});return B}
function chainT(r){const w=r.who?n1(r.who):'',to=r.to&&r.to!=='—'?n1(r.to):'',by=r.by?n1(r.by):'';
 if(r.now)return 'Հիմա '+hyN(w,'gen')+' մոտ է';if(r.to==='—')return by&&by!==w?hyN(by,'nom')+' '+hyN(w,'abl')+' վերցրել է օբյեկտը':hyN(w,'gen')+' մոտից օբյեկտը հանվել է';
 if(to&&!w)return (by&&by!==to?hyN(by,'nomv')+' ':'')+'օբյեկտը տվել է '+hyN(to,'dat');if(to)return by&&by!==w?hyN(by,'nom')+' '+hyN(w,'abl')+' փոխանցել է '+hyN(to,'dat'):hyN(w,'nomv')+' օբյեկտը փոխանցել է '+hyN(to,'dat');return hyN(w,'gen')+' մոտ էր'}
let CHB=false;async function loadCh3(p){if(CHB)return;CHB=true;let d=null,e='';try{const q=await sb.rpc('place_chain',{p_place:p.id});e=q.error?q.error.message:q.data&&q.data.error?q.data.error:'';d=e?null:q.data}catch(x){e=String(x.message||x)}
 const old=R.ch3&&R.ch3.id===p.id?R.ch3.d:null;R.ch3={id:p.id,d:d||old,e:d?'':e||'—',at:Date.now()};CHB=false;if(R.view.n==='obj'&&R.view.id===p.id&&R.view.ot==='hist')render();else if(R.view.n==='obj'&&R.view.ot==='hist')render()}
A.ch3r=()=>{R.ch3=null;render()};
const dt3=t=>{const[y,m,d]=ymd(t).split('-');return d+'.'+m+'.'+y.slice(2)};
function chain3(p){const C=R.ch3&&R.ch3.id===p.id?R.ch3:null;if((!C||C.at<(R.at||0))&&!CHB)setTimeout(()=>loadCh3(p),0);
 const hd='<h2 class="h">Փուլերը և փոխանցումները</h2>';if(!C)return hd+'<section class="card"><p class="note" style="margin:0">Բեռնվում է…</p></section>';
 if(!C.d)return hd+`<section class="card"><p class="note" style="margin:0 0 10px">Չհաջողվեց բեռնել փուլերի պատմությունը։</p><button class="bt o" data-act="ch3r">Փորձել նորից</button></section>`;
 const SD=sdefs(p),B=chainB(C.d,p,Date.now()),lim=d=>d?(d.per10&&p.power_kw?d.lim_days*Math.max(1,Math.ceil(p.power_kw/10)):d.lim_days)||0:0;
 return hd+`<section class="card chn">${B.map((b,i)=>{const d=SD.find(x=>x.idx===b.stage),L=b.done?0:lim(d),dy=Math.floor(b.dur/864e5),lt=L>0&&dy>L,last=i===B.length-1;
  return `<div class="cb3 ${b.done||!last?'dn':lt?'lt':'nw1'}"><i>${b.done?ic('check'):d?sno(d.idx):'–'}</i><div class="a"><div class="ct3"><b>${b.done?'Աշխատանքն ավարտված է':d?esc(d.name):'Փուլը նշված չէ'}</b>${b.done?`<span>${dt3(b.at)}</span>`:`<span class="${lt?'rd':''}">${held3(b.dur)}${L?`, ժամկետը՝ ${L} օր`:''}</span>`}</div>${b.done?'':`<small>${dt3(b.at)} – ${b.end?dt3(b.end):'հիմա'}</small>`}${b.by||b.note?`<p class="cn3">${b.by?`${b.done?'Ավարտել է':'Փուլը դրել է'}՝ ${esc(n1(b.by))}`:''}${b.note?`${b.by?'։ ':''}«${esc(b.note)}»`:''}</p>`:''}${b.rows.map(r=>`<div class="cr3 ${r.now?'now':''}"><span class="a"><b>${esc(chainT(r))}</b><small>${dt3(r.from)} – ${r.now?'հիմա':dt3(r.till)}</small>${r.note?`<small class="cq3">«${esc(r.note)}»</small>`:''}</span><span>${held3(r.dur)}</span></div>`).join('')}</div></div>`}).join('')||'<p class="emp">Փուլ կամ փոխանցում դեռ չի եղել</p>'}</section>`}

// ---------- օբյեկտի էջը ----------
const OT3=[['tasks','Առաջադր.','tasks'],['money','Գումար','wallet'],['files','Ֆայլեր','folders'],['hist','Պատմություն','clock'],['info','Տվյալներ','doc']];
const oldObj=ot=>{const v=R.view;R.view={...v,ot,pcm:''};try{return vObjOld()}finally{R.view=v}};
let STP3=null;
A.stp3=(id,el)=>{const p=R.d.places.find(x=>x.id===R.view.id);if(!p)return;const v=el.dataset.v||'';if(STP3&&STP3.id===p.id&&STP3.v===v){STP3=null;return render()}STP3={id:p.id,v,at:p.stage+'|'+p.stage_done};render();const s=document.getElementById('stsel');if(s&&v&&[...s.options].some(o=>o.value===v))s.value=v};
const tabs3=(L,cur)=>`<div class="tb3" role="tablist">${L.map(([k,t,i,n,b])=>`<button class="tz ${cur===k?'on':''}" role="tab" aria-selected="${cur===k}" data-act="otab" data-id="${k}">${i3(i)}<span>${t}</span>${n?`<i class="bd ${b?'':'nb'}">${n}</i>`:''}</button>`).join('')}</div>`;
const steps3=(L,act1)=>`<div class="stp ${L.length>8?'mny':''}">${L.map(x=>`<button class="${x.c}" ${act1&&x.v!=null?`data-act="${act1}" data-v="${x.v}"`:'disabled'} title="${esc(x.t)}${x.er?', վաղաժամ կատարված':''}"><i>${x.n}</i><span class="tt">${esc(x.t)}</span></button>`).join('')}</div>`;
// ---------- նոր առաջադրանք օբյեկտից կամ հաճախորդից. ամեն ինչ տեղում (հավելվածի ձևը՝ mobile/src/dir/DirTasks.js) ----------
// Սևագիրը պահվում է յուրաքանչյուր օբյեկտի համար առանձին, որ տեքստը կամ գումարը չանցնի ուրիշ օբյեկտի
const NTA={},NTM={},NTU={};let NTR=null;
const ntk=(k,f)=>'nt:'+k+':'+f,ntv=(k,f)=>R.form[ntk(k,f)]||'',nta=k=>NTA[k]=NTA[k]||[],ntsum=k=>Math.min(parseInt(String(ntv(k,'s')).replace(/\D/g,''),10)||0,1e8);
const ntclr=k=>{['t','w','dk','d','s','w2','pr','n','o','c'].forEach(f=>delete R.form[ntk(k,f)]);nta(k).forEach(a=>a.u&&URL.revokeObjectURL(a.u));delete NTA[k];delete NTM[k];delete NTU[k]};
// k: p:объект, l:клиент, s:работник (исполнитель подставлен), g: общая форма. У двух последних объект выбирается здесь же
const ntw=k=>ntv(k,'w')||(k[0]==='s'?k.slice(2):''),fr3=k=>k[0]==='s'||k[0]==='g';
const ntpay=k=>{const o=fr3(k)?ntv(k,'o'):k;return mpl3(o[0]==='p'?R.d.places.find(p=>p.id===o.slice(2)):null,o[0]==='l'?R.d.leads.find(l=>l.id===o.slice(2)):null)},ntcat=(k,p)=>{const c=R.form[ntk(k,'c')];return c!=null&&kl3(p).includes(c)?c:null};
const FU3=/վառել|բենզ|գազ|դիզել|լիցք|топлив|бензин|заправ|газ|дизел/i,npur3=(t,c)=>c==='fuel'&&!FU3.test(t)?('Վառելիք'+(t?' · '+t:'')).slice(0,200):t; // то же слово ставит и база (_req_purpose)
A.ntc=v=>{const i=v.lastIndexOf('|'),f=ntk(v.slice(0,i),'c'),c=v.slice(i+1);R.form[f]=R.form[f]===c?null:c;render()};
function ntobj(k,must){const o=ntv(k,'o'),Ld=leadsOpen(),Pl=R.d.places.filter(p=>(p.kind==='client'||!p.kind)&&p.active!==false&&!p.stage_done).sort((a,b)=>must?isoff3(b)-isoff3(a):0);return `<select data-sel="${ntk(k,'o')}" aria-label="Օբյեկտ կամ հաճախորդ"><option value="">${must?'Ընտրել օբյեկտը':'Առանց օբյեկտի'}</option>${Pl.length?`<optgroup label="Օբյեկտներ">${Pl.map(p=>`<option value="p:${p.id}" ${o==='p:'+p.id?'selected':''}>${esc(pfull(p))}</option>`).join('')}</optgroup>`:''}${Ld.length?`<optgroup label="Հաճախորդներ">${Ld.map(l=>`<option value="l:${l.id}" ${o==='l:'+l.id?'selected':''}>${esc(l.client_name||'—')}</option>`).join('')}</optgroup>`:''}</select>`}
function quick3(k){const w=ntw(k),dk=ntv(k,'dk')||'today',pr=ntv(k,'pr')||'normal',m=NTM[k]||ntv(k,'w2')||ntv(k,'n')||pr!=='normal',A1=nta(k),rec=NTR&&NTR.k===k,s=ntsum(k),wh=stf(w);
 const st=(f,none,skip)=>`<option value="">${none}</option>${team().filter(x=>x.id!==skip).map(x=>`<option value="${x.id}" ${(f==='w'?w:ntv(k,f))===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}`,b=(a,i,t,o,x='')=>`<button class="nb3 ${o?'on':''}" data-act="${a}" data-id="${k}" ${x}>${ic(i)}<span>${t}</span></button>`;
 return `<section class="card nf3" data-nt="${k}"><b>Նոր առաջադրանք</b><input type="text" data-in="${ntk(k,'t')}" maxlength="${s?200:300}" value="${esc(ntv(k,'t'))}" placeholder="Ի՞նչ պետք է անել" aria-label="Ի՞նչ պետք է անել">
 <div class="nr3"><select data-sel="${ntk(k,'w')}" aria-label="Ում">${st('w','Ո՞ւմ')}</select><select data-sel="${ntk(k,'dk')}" aria-label="Ժամկետ">${[['today','Այսօր'],['tom','Վաղը'],['date','Այլ օր'],['none','Առանց ժամկետի']].map(([v,t])=>`<option value="${v}" ${dk===v?'selected':''}>${t}</option>`).join('')}</select>${dk==='date'?`<input type="date" data-sel="${ntk(k,'d')}" value="${esc(ntv(k,'d'))}" min="${ymd(Date.now())}" aria-label="Ամսաթիվ">`:''}<label class="ns3"><input type="text" inputmode="numeric" data-in="${ntk(k,'s')}" data-sum3 value="${esc(ntv(k,'s'))}" placeholder="Գումար" title="Եթե պետք է՝ գրեք, որքան գումար տալ այս առաջադրանքի համար" aria-label="Գումար՝ եթե պետք է"><span>֏</span></label></div>${fr3(k)?`<div class="nr3">${ntobj(k,!!s)}</div>`:''}
 ${s?kt3('ntc',k,ntpay(k),ntcat(k,ntpay(k))):''}${s?`<p class="note" style="margin:0">${wh&&wh.is_cashier?'<span style="color:var(--rd)">Գանձապահին գումար տալ հնարավոր չէ․ ընտրեք այլ աշխատակցի։</span>':'Գանձապահը կտեսնի հաստատված վճարումը։'}</p>`:''}
 ${m?`<div class="nmo3"><label class="tf"><span>Երկրորդ կատարող</span><select data-sel="${ntk(k,'w2')}">${st('w2','— չկա —',w)}</select></label><label class="tf"><span>Կարևորություն</span><select data-sel="${ntk(k,'pr')}">${[['normal','Սովորական'],['important','Կարևոր'],['urgent','Շտապ']].map(([v,t])=>`<option value="${v}" ${pr===v?'selected':''}>${t}</option>`).join('')}</select></label><label class="tf w2"><span>Մանրամասներ</span><textarea data-in="${ntk(k,'n')}" rows="2" maxlength="1500">${esc(ntv(k,'n'))}</textarea></label></div>`:''}
 ${A1.length?`<div class="na3">${A1.map((a,i)=>`<span class="${a.kind}">${a.kind==='photo'?`<img src="${a.u}" alt="${esc(a.name||'Լուսանկար')}">`:a.kind==='voice'?`<audio controls preload="metadata" src="${a.u}"></audio>`:`${ic('doc')}<em>${esc(a.name)}</em>`}<button data-act="ntdel" data-id="${k}" data-i="${i}" aria-label="Հանել">${ic('x')}</button></span>`).join('')}</div>`:''}
 <div class="nt3">${b('ntphoto','cam','Լուսանկար')}${b('ntfile','doc','Ֆայլ')}${b('ntrec','mic',rec?'Ավարտել':'Ձայն',rec,rec?'aria-pressed="true"':'')}${b('ntmore','plus','Ավելին',m,`aria-expanded="${!!m}"`)}<button class="bt g" data-act="tq3" data-id="${k}" ${R.busy?'disabled':''}>Տալ</button></div>${rec?'<p class="note" style="margin:0;color:var(--rd)">Ձայնագրվում է… սեղմեք «Ավարտել», երբ վերջացնեք։</p>':''}</section>`}
A.ntmore=k=>{const v=NTM[k]||ntv(k,'w2')||ntv(k,'n')||(ntv(k,'pr')||'normal')!=='normal';if(v)['w2','n','pr'].forEach(f=>delete R.form[ntk(k,f)]);NTM[k]=!v;render()};
A.ntdel=(k,el)=>{const a=nta(k).splice(+el.dataset.i,1)[0];if(a&&a.u)URL.revokeObjectURL(a.u);render()};
const NTX=10,pick33=(acc,fn)=>{const i=document.createElement('input');i.type='file';if(acc)i.accept=acc;i.multiple=true;i.onchange=()=>fn([...(i.files||[])]);i.click()};
async function ntadd(k,L){for(const f of L){if(nta(k).length>=NTX){toast(`Մեկ առաջադրանքին՝ մինչև ${NTX} կցորդ`);break}if(/^image\//.test(f.type||'')){const blob=await shrinkImg(f);nta(k).push({kind:'photo',blob,name:f.name,u:URL.createObjectURL(blob)})}else if(f.size>25*1024*1024)toast('Ֆայլը շատ մեծ է, կարելի է մինչև 25 ՄԲ՝ '+f.name);else nta(k).push({kind:'file',blob:f,name:f.name||'ֆայլ'})}render()}
A.ntphoto=k=>pick33('image/*',L=>ntadd(k,L));A.ntfile=k=>pick33('',L=>ntadd(k,L));
A.ntrec=async k=>{if(NTR){NTR.mr.stop();return}if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Այս բրաուզերը չի կարողանում ձայն գրել');let st;try{st=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return toast('Խոսափողի թույլտվություն չկա')}
 const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported(x))||'',mr=new MediaRecorder(st,mime?{mimeType:mime}:undefined),ch=[];
 mr.ondataavailable=e=>{if(e.data&&e.data.size)ch.push(e.data)};mr.onstop=()=>{st.getTracks().forEach(t=>t.stop());NTR=null;const blob=new Blob(ch,{type:mr.mimeType||mime||'audio/webm'});if(blob.size)nta(k).push({kind:'voice',blob,u:URL.createObjectURL(blob)});else toast('Ձայնը չգրվեց, փորձեք նորից');render()};NTR={k,mr};mr.start();render()};
// գումարը գրելիս՝ 20 000
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||t.dataset.sum3===undefined)return;const n=Math.min(parseInt(t.value.replace(/\D/g,''),10)||0,1e8),v=n?String(n).replace(/\B(?=(\d{3})+$)/g,' '):'',r=t.value.length-t.selectionEnd;t.value=v;const q=Math.max(0,v.length-r);try{t.setSelectionRange(q,q)}catch(_){}const had=!!t.closest('.nf3').querySelector('.nr3+p');R.form[t.dataset.in]=v;if(had!==!!n)render()});
const NERR={BAD_RECIPIENT:'Գանձապահին գումար տալ հնարավոր չէ․ ընտրեք այլ աշխատակցի',BAD_AMOUNT:'Ստուգեք գումարը',NEED_PURPOSE:'Գրեք՝ ինչ է պետք անել',NEED_PLACE:'Ընտրեք օբյեկտը',NEED_KIND:'Ընտրեք ծախսի տեսակը',FUEL_OFFICE:'Վառելիքը գրանցվում է միայն գրասենյակի միջոցով',NOT_FOUND:'Օբյեկտը չի գտնվել',FORBIDDEN:'Թույլատրված չէ'};
const NTL='Կապն ընդհատվեց, և հնարավոր չեղավ ստուգել՝ գումարը տրվե՞լ է։ Կրկին «Տալ» սեղմելիս նախ կստուգվի';
// կապի խզումից հետո՝ ստեղծվե՞լ է արդյոք վճարումը, որ նույն գումարը երկու անգամ չտրվի
async function ntfind(u){const b=sb.from('cash_requests').select('id,task_id,created_at').eq('origin',u.w?'boss':'self'),q=await (u.w?b.eq('requester_id',u.w):b).eq('amount_asked',u.s).eq('purpose',u.t).gte('created_at',new Date(u.at-6e5).toISOString()).limit(20);if(q.error)throw new Error(NTL);return (q.data||[]).find(x=>(x.task_id||!u.w)&&!u.known.has(x.id))||null}
// հաստատված վճարում գանձապահին (w=null՝ տնօրենն իր համար). կրկնակի չի տրվում. կապի խզումից հետո նախ ստուգվում է նախորդ փորձը
async function mkreq3(k,w,s,title,pl,cat){title=npur3(title,cat);const old=NTU[k];if(old){const r=await ntfind(old);if(r&&!(old.w===w&&old.s===s&&old.t===title)){delete NTU[k];await load();throw new Error(`նախորդ փորձը ստացվել էր՝ ${fm(old.s)} արդեն տրված է։ Ստուգեք ցուցակը, հետո նոր տվեք`)}delete NTU[k];if(r)return r}
 const u={w,s,t:title,at:Date.now(),known:new Set(R.d.reqs.map(x=>x.id))};let q;try{q=await sb.rpc('req_admin_create2',{p_staff:w,p_amount:s,p_purpose:title,p_place:pl,p_cat:cat||null,p_note:null,p_voice:null})}catch(e){q={error:{message:String(e.message||e)}}}
 if(q.error){if(!V3.live||q.error.code)throw new Error(q.error.message);NTU[k]=u;const r=await ntfind(u);delete NTU[k];if(!r)throw new Error('կապ չկա, ոչինչ չի տրվել։ Փորձեք նորից');return r}
 if(q.data&&q.data.error)throw new Error(NERR[q.data.error]||q.data.error);return q.data}
async function ntput(tid,a){const ty=a.blob.type||'',m=/\.([a-z0-9]{1,5})$/i.exec(a.name||''),ext=a.kind==='file'?(m?m[1].toLowerCase():'bin'):ty.includes('mp4')?'m4a':ty.includes('webm')?'webm':ty.includes('ogg')?'ogg':ty.includes('png')?'png':'jpg',path=R.uid+'/task-'+a.kind+'-'+Date.now()+'-'+Math.floor(Math.random()*1000)+'.'+ext;
 const up=await sb.storage.from('photos').upload(path,a.blob,{contentType:ty||(a.kind==='file'?'application/octet-stream':undefined),upsert:false});if(up.error)throw up.error;
 const q=a.kind==='file'?await sb.rpc('task_reply_file',{p_id:tid,p_path:path,p_name:a.name,p_body:null}):await sb.rpc('task_reply',{p_id:tid,p_kind:a.kind,p_body:null,p_path:path});if(q.error||(q.data&&q.data.error))throw new Error('reply')}
A.tq3=async k=>{if(R.busy)return;const D=R.d,title=ntv(k,'t').trim(),w=ntw(k),w2=ntv(k,'w2')||null,s=ntsum(k),dk=ntv(k,'dk')||'today',m=stf(w),td=ymd(Date.now());
 if(!title)return toast('Գրեք՝ ինչ է պետք անել');if(!m)return toast('Ընտրեք՝ ում տալ առաջադրանքը');if(w2&&w2===w)return toast('Երկրորդ կատարողը պետք է տարբերվի առաջինից');
 const due=dk==='today'?td:dk==='tom'?ymd(Date.now()+864e5):dk==='date'?ntv(k,'d'):null;if(dk==='date'&&!due)return toast('Ընտրեք ամսաթիվը');if(due&&due<td)return toast('Ժամկետը չի կարող անցյալում լինել');
 if(NTR)return toast('Նախ ավարտեք ձայնագրումը');if(s&&m.is_cashier)return toast(NERR.BAD_RECIPIENT);if(s&&title.length>200)return toast('Գումարով առաջադրանքի տեքստը՝ մինչև 200 նիշ, մնացածը գրեք «Մանրամասներ» դաշտում');
 const o=fr3(k)?ntv(k,'o'):k,pl=o[0]==='p'?D.places.find(p=>p.id===o.slice(2)):null,ld=o[0]==='l'?D.leads.find(l=>l.id===o.slice(2)):null,src=pl||ld||(o?null:{}),pay=mpl3(pl,ld),cat=ntcat(k,pay);if(!src)return toast('Օբյեկտը չի գտնվել');if(s&&!pay)return toast('Գումարի համար ընտրեք օբյեկտը');if(s&&!pay.dir_own&&!cat)return toast(NERR.NEED_KIND);
 if(s&&V3.live&&!confirm(`Տրամադրե՞լ ${fm(s)} ${hyN(n1(m.name),'dat')}\n\n${title}\n\nԳանձապահը կտեսնի հաստատված վճարումը։`))return;
 const c=[src.client_name,src.phone].filter(Boolean).join(' · '),note=[c?'👤 '+c:'',src.address?'📍 '+src.address:'',ntv(k,'n').trim()].filter(Boolean).join('\n')||null,geo=src.lat!=null;
 const link={due,note,place_id:pl?pl.id:(ld&&ld.place_id)||null,lead_id:ld?ld.id:null,lat:geo?src.lat:null,lng:geo?src.lng:null,staff2_id:w2,priority:ntv(k,'pr')||'normal'},att=nta(k).slice(),W=[];let bad=0,made=false;
 const ok=await tact(async()=>{let tid;
  if(s){const r=await mkreq3(k,w,s,title,pay.id,cat);
   tid=r&&r.task_id;if(!tid)return{error:{message:'առաջադրանքը չստեղծվեց'}};made=true;
   const no=async f=>{try{const q=await f();return !!(q.error||(q.data&&q.data.error))}catch(e){return true}};
   if(await no(()=>sb.from('tasks').update(link).eq('id',tid)))W.push('ժամկետը չգրանցվեց առաջադրանքում')}
  else{const r=await sb.from('tasks').insert({staff_id:w,day:td,created_by:R.uid,title,ord:0,...link}).select('id').single();if(r.error||!r.data)return r.error?r:{error:{message:'առաջադրանքը չստեղծվեց'}};tid=r.data.id;made=true}
  for(const a of att){try{await ntput(tid,a)}catch(e){bad++}}return{data:{}}},s?null:'Առաջադրանքը տրված է · աշխատակիցը կստանա ծանուցում');
 if(!made)return render();if(!ok)W.push('էջի տվյալները չթարմացան');ntclr(k);render();if(bad)W.push(bad+' կցորդ չբեռնվեց, ավելացրեք առաջադրանքի էջից');if(W.length)toast('Առաջադրանքը տրված է, բայց '+W.join(', '));if(s)cashBan('Հաստատված է · '+fm(s))};
// առաջադրանքի էջում՝ նաև ֆայլ կցել, ինչպես հավելվածում
const vTask3=vTask;vTask=function(){const id=R.view.id;return vTask3().replace(/(<button class="cb [^"]*" data-act="trec")/,`<button class="cb" data-act="tfile3" data-id="${id}" aria-label="Ֆայլ" title="Ֆայլ">${ic('doc')}</button>$1`)};
A.tfile3=id=>pick33('',async L=>{for(const f of L){if(/^image\//.test(f.type||'')){await sendTaskMedia(id,'photo',await shrinkImg(f));continue}if(f.size>25*1024*1024){toast('Ֆայլը շատ մեծ է, կարելի է մինչև 25 ՄԲ');continue}await tact(async()=>{await ntput(id,{kind:'file',blob:f,name:f.name||'ֆայլ'});return{data:{}}},'Ուղարկված է');render()}});
const chat3=(html,key)=>`<section class="card ch3" data-chat="${key}">${html}</section>`;
vObj=function(){const D=R.d,p=D.places.find(x=>x.id===R.view.id);if(!p)return two3('Օբյեկտներ',empty('alert','Օբյեկտը չի գտնվել'),true);
 const s=ost(p),g=stg(p),SD=sdefs(p),ot=OT3.some(t=>t[0]===R.view.ot)||(R.view.ot==='stg'&&is17(SD))?R.view.ot:'tasks',ld=D.leads.filter(l=>l.place_id===p.id),op=relTasks(p.id,ld.map(l=>l.id)).filter(t=>t.status!=='done'&&t.status!=='cancelled'),nR=reqAt()[p.id]||0,hd=(D.hands||[]).filter(h=>h.place_id===p.id&&h.status==='held').length,miss=sum(ld,l=>ldMiss({...l,stage:'new'}).length),hh=p.hh||p.stage>=100,vd=(D.visits||[]).filter(v=>v.place_id===p.id&&v.done_at).length;
 if(STP3&&(STP3.id!==p.id||STP3.at!==p.stage+'|'+p.stage_done))STP3=null;
 const X=cut3(oldObj('main'),F=>{const o={};F.querySelectorAll('header.top3,.otl,.wb3').forEach(e=>e.remove());
  const ph=F.querySelector('#pchat'),cs=ph&&ph.nextElementSibling;if(ph)ph.remove();
  if(cs){o.miss=take3(...cs.querySelectorAll('.ldmiss'));const pn=cs.querySelector('.pcpin');if(pn)pn.setAttribute('open','');o.pin=take3(pn);cs.querySelectorAll('[data-act=pcmode]').forEach(e=>{const r=e.closest('.row');if(r)r.remove()});const fh=feed3(p),pt=cs.querySelector('.pcth');if(fh&&pt)pt.innerHTML=`<div class="chat">${fh}</div>`;const cb=cs.querySelector('.cbar');if(cb)cb.insertAdjacentHTML('beforebegin',rps3(p));o.chat=cs.innerHTML;cs.remove()}
  const sh=hOf(F,/^Փուլ(\s|$)/);if(sh){const dt=sh.nextElementSibling.querySelector('details');if(dt)dt.remove()}o.stage=sh?take3(sh.nextElementSibling):'';if(sh)sh.remove();const nof=[...F.querySelectorAll('p.note')].find(e=>e.querySelector('[data-go=nofirm]'));o.nof=take3(nof);
  const ad=top3(F,'p.note').find(e=>p.address&&e.textContent.trim()===String(p.address).trim());if(ad)ad.remove();o.del=take3([...F.querySelectorAll('p.note')].find(e=>e.querySelector('[data-act=objdel]')));top3(F,'.row').forEach(e=>e.remove());o.rest=rest3(F);return o});
 const who17=i=>window.WH17?window.WH17(i):'';const body=()=>{if(ot==='stg')return card17(p,SD,g?g.i:-1,g&&g.done,g&&g.late,who17,d=>`<div class="row"><button class="bt o" data-act="stp3" data-v="${d.idx}">Փոխել փուլը</button></div>`);if(ot==='hist'){const okc=R.ch3&&R.ch3.id===p.id&&R.ch3.d,H=objHist(p).filter(x=>!okc||!CH_DUP.test(x.tx));let pd='';return chain3(p)+`<h2 class="h">Մյուս գործողությունները</h2><section class="card hs3">${H.map(x=>{const d=ymd(x.t),h=d!==pd?`<div class="gh3">${dmy(d)}</div>`:'';pd=d;return h+`<div class="hx3">${ico(x.ic,x.c?'var(--'+x.c+')':'var(--p)',1)}<span>${x.tx}<small>${x.by&&x.by!=='—'?esc(x.by)+', ':''}${hm(x.t)}</small></span></div>`}).join('')||'<p class="emp">Գրառում դեռ չկա</p>'}</section>`}
  if(ot==='info'){const kv=(l,v)=>v?`<span class="k">${l}</span><span class="v">${v}</span>`:'';return `${X.miss?`<section class="card" id="miss3">${X.miss}</section>`:''}<section class="card"><div class="lkv">${kv('Հաճախորդ',esc(p.client_name||''))}${kv('Հեռախոս',p.phone?`<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>`:'')}${kv('Հասցե',esc(p.address||''))}${kv('Հզորություն',p.power_kw?esc(p.power_kw)+' կՎտ':'')}${kv('Պատասխանատու',esc(p.holder_name||(stf(p.holder_id)||{}).name||''))}${kv('Ընկերություն',fchip(p.firm))}${kv('Ավելացվել է',p.created_at?dmy(p.created_at)+(p.created_by_name?' · '+esc(p.created_by_name):''):'')}${kv('Նշում',esc(p.note||''))}</div><div class="row" style="padding-top:12px"><button class="bt o" data-act="objedit" data-id="${p.id}">Փոխել տվյալները կամ տեղը</button></div></section>${measOf(p)}${X.rest}${X.del}`}
  return cut3(oldObj(ot),F=>{F.querySelectorAll('header.top3,.otl,.wb3').forEach(e=>e.remove());top3(F,'.row').forEach(e=>e.remove());const a=[...F.children].find(e=>e.matches('p.note')&&p.address&&e.textContent===p.address);if(a)a.remove();if(ot==='money')plan3(F,p);return (ot==='files'?X.pin:ot==='tasks'?quick3('p:'+p.id):'')+rest3(F)})};
 const st=is17(SD)&&!p.dir_own?strip17(SD,g?g.i:-1,g&&g.done,g&&g.late,true,p.id):SD.length?steps3(SD.map((d,i)=>({n:i+1,t:d.name,v:d.idx,c:g&&g.er[i]&&(g.done||i!==g.i)?'er'+(g.done||i<g.i?' dn':''):g&&(g.done||i<g.i)?'dn':g&&i===g.i?(g.late?'lt':'nw1'):'',er:g&&g.er[i]})),'stp3'):'';
 const wh=p.holder_name||(stf(p.holder_id)||{}).name,nt=!SD.length?X.nof:p.dir_own&&!g?'<p class="hn3">Մեր օբյեկտ։ Փուլերը և գումարը պարտադիր չեն։</p>':`<p class="hn3 ${g&&g.late?'rd':''}">${!g?'Փուլը նշված չէ։ ':g.done?'Օբյեկտն ավարտված է։ ':g.late?`Ուշանում է ${g.days-g.lim} օր։ `:`${g.days} օր այս փուլում${g.lim?', ժամկետը՝ '+g.lim+' օր':''}։ `}${wh?`Հիմա ${esc(hyN(n1(wh),'gen'))} մոտ է։ `:''}${is17(SD)?'Սեղմեք փուլին, և կբացվի դրա պատմությունը։':'Փուլը փոխելու համար սեղմեք համարին։'}${g&&!g.done?` <button class="lk" data-act="stp3" data-v="done">Նշել ավարտված</button>`:''}</p>`;
 const right=`<section class="card he3"><div class="hd3">${bkb3()}${i3(oic(p),'xl3')}<span class="a"><b class="nm3">${esc(pcl(p)||p.name)}</b><small>${[pcl(p)?p.name:'',p.address,p.power_kw&&!String(p.name).includes('կՎտ')?p.power_kw+' կՎտ':'',p.phone].filter(Boolean).map(esc).join(', ')}</small>${p.src?`<small class="src17">Եկել է՝ ${esc(p.src)}</small>`:''}</span>${fb3(p.firm)}${p.phone?`<a class="rn" href="tel:${esc(p.phone)}" aria-label="Զանգել" title="Զանգել">${ic('phone')}</a>`:''}${p.lat!=null?`<a class="rn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}" aria-label="Բացել քարտեզում" title="Բացել քարտեզում">${ic('map')}</a>`:`<button class="bt r" data-act="objedit" data-id="${p.id}">Նշել տեղը</button>`}<button class="bt o" data-act="objedit" data-id="${p.id}">Փոխել</button>${star3('o:'+p.id)}</div>${st}${ern(p)}${nt}${STP3?`<div class="stb3">${X.stage}</div>`:''}
 ${miss||hh||s.paid||hd?`<div class="row al3">${miss?`<button class="chip rd" data-act="otab" data-id="info">պակասում է ${miss} փաստաթուղթ</button>`:''}${hh?`<button class="chip am" data-act="otab" data-id="info">Շրջայցեր ${vd}/3</button>`:''}${hd?'<button class="chip am" data-act="otab" data-id="money">գումար կա աշխատակցի մոտ</button>':''}${s.paid?'<span class="chip gr">Վճարված է ամբողջությամբ, աշխ. շարունակվում է</span>':''}</div>`:''}</section>
 <div class="ob3">${chat3(X.chat||'','o'+p.id)}<div class="rc3">${tabs3(OT3.map(t=>[...t,t[0]==='tasks'?op.length:t[0]==='money'?nR+hd:t[0]==='info'?miss:0,t[0]!=='tasks'||op.some(tLate)]),ot)}<div class="scr rw3" data-scr="ot${p.id}${ot}">${body()}</div></div></div>`;
 return two3('Օբյեկտներ',right,true)};
A.otab=id=>{R.view={...R.view,ot:id};render()};

// ---------- հաճախորդի էջը ----------
function lead3(l){const h=vLeadsOld(),g=LDS[l.stage]||LDS.new,rt=relTasks(l.place_id||null,[l.id]).filter(t=>t.status!=='done'&&t.status!=='cancelled');
 const D17=sdefs(l),n17=is17(D17)&&l.stage!=='object',ot=['info','tasks'].includes(R.view.ot)||(n17&&R.view.ot==='stg')?R.view.ot:'info',c17=n17?Math.max(0,D17.findIndex(d=>d.idx===l.work_stage)):0;
 return cut3(h,F=>{const ar=F.querySelector('article.dayc'),fd=F.querySelector('#ldfeed'),hf=fd&&fd.previousElementSibling;let chat='';if(fd){if(hf&&hf.matches('h2'))hf.remove();chat=fd.innerHTML;fd.remove()}
  const ac=ar&&ar.querySelector(':scope>.row:last-child'),acts=ac?ac.innerHTML:'';if(ac)ac.remove();const hd=ar&&ar.querySelector('.hd .row'),chips=hd?hd.innerHTML:'';if(ar){const q=ar.querySelector('.hd');if(q)q.remove()}
  const inf=ar?ar.innerHTML:'';top3(F,'.row,.g3').forEach(e=>e.remove());const th=F.querySelector('#o-tasks'),TK=[];if(th){let e=th;while(e){const nx=e.nextElementSibling;TK.push(e.outerHTML);e.remove();e=nx}}
  const o=l.stage==='object',cl=l.stage==='closed',i=o?4:l.stage==='bank'||l.stage==='confirm'?3:l.need_meas?1:2,S=['Նոր','Չափագրում','Գրասենյակում',l.stage==='confirm'?'Սպասում է աշխատողին':'Բանկում','Օբյեկտ'];
  const right=`<section class="card he3"><div class="hd3">${bkb3()}${i3('o_newclient','xl3')}<span class="a"><b class="nm3">${esc(l.client_name||'—')}</b><small>${[l.address,l.phone,l.price?fm(l.price):''].filter(Boolean).map(esc).join(', ')}</small>${l.src?`<small class="src17">Եկել է՝ ${esc(l.src)}</small>`:''}</span>${l.phone?`<a class="rn" href="tel:${esc(l.phone)}" aria-label="Զանգել" title="Զանգել">${ic('phone')}</a>`:''}${star3('l:'+l.id)}</div>${cl?'':n17?strip17(D17,c17,false,false,false,l.id):steps3(S.map((t,k)=>({n:k+1,t,c:k<i||o?'dn':k===i?(l.stage==='fix'?'lt':'nw1'):''})))}<div class="row al3">${chips}</div><div class="row la3">${acts}</div></section>
  <div class="ob3">${chat3(chat,'l'+l.id)}<div class="rc3">${tabs3([['info','Տվյալներ','doc',ldMiss(l).length,1],['tasks','Առաջադրանքներ','tasks',rt.length,rt.some(tLate)]],ot)}<div class="scr rw3" data-scr="lt${l.id}${ot}">${ot==='stg'?card17(l,D17,c17,false,false,i=>window.WH17?window.WH17(i):''):ot==='tasks'?(cl||o?'':quick3('l:'+l.id))+TK.join(''):`${meas3(l)}<section class="card">${inf}</section>${rest3(F)}`}</div></div></div>`;
  return right})}
vObjs=function(){const v=R.view;if(v.of){const o=v.of;delete v.of;LS3.of=o==='map'?'all':OF3[o]?o:'cur';if(o==='leads'){v.id='leads'}}
 if(v.id==='leads'){const l=v.lead&&R.d.leads.find(x=>x.id===v.lead);return two3('Հաճախորդներ',l?lead3(l):overL3(),!!l)}
 return two3('Օբյեկտներ',over3(),false)};

// ---------- տեղից չցատկող էջ. ցուցակների ոլորումը պահվում է, նամակագրությունը բացվում է վերջից ----------
const SCR3={};
const scr3=()=>[...document.querySelectorAll('#root [data-scr]')].map(e=>[e.dataset.scr,e]).concat([...document.querySelectorAll('#root [data-chat]')].map(c=>['c:'+c.dataset.chat,c.querySelector('.pcth')||c]));
{const r1=render;render=function(nav){scr3().forEach(([k,e])=>{SCR3[k]={t:e.scrollTop,b:e.scrollHeight-e.scrollTop-e.clientHeight<40}});const was=document.querySelector('#root .ow.on'),wid=was&&was.dataset.id;r1(nav);
  scr3().forEach(([k,e])=>{const o=SCR3[k];if(k[0]==='c'&&k[1]===':'&&(!o||o.b))e.scrollTop=e.scrollHeight;else if(o)e.scrollTop=o.t});
  const on=document.querySelector('#root .ow.on');if(on&&on.dataset.id!==wid){const b=on.closest('.scr');if(b){const y=on.offsetTop-b.offsetTop;if(y<b.scrollTop||y+on.offsetHeight>b.scrollTop+b.clientHeight)b.scrollTop=y-b.clientHeight/3}}}}
const in3=v=>v.n==='objs'||v.n==='obj'?1:['team','person','task'].includes(v.n)?2:MV3.includes(v.n)?3:['more','set','log'].includes(v.n)?4:0;
{const g0=go;go=function(v){if(in3(v)&&in3(v)===in3(R.view)&&innerWidth>999){hst(0);R.view=v;hst(1);render();return}return g0(v)}}
