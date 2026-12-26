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
const fb3=f=>f==='ae'?'<em class="fb ae">Arev</em>':f==='eb'?'<em class="fb eb">Energo</em>':f==='common'?'<em class="fb">ընդհանուր</em>':'<em class="fb no">ընկերություն չկա</em>';
const oic=p=>p.firm==='eb'?'o_electro':'o_solar';

// ---------- վերևից իջնող պատուհան ----------
let BT3=null;
function ban3(t,L){let e=document.getElementById('ban3');if(!e){e=document.createElement('div');e.id='ban3';e.setAttribute('role','status');document.body.appendChild(e);e.addEventListener('click',()=>{e.className=''})}
 e.innerHTML=`${i3('ok')}<span><b>${esc(t)}</b>${L.filter(Boolean).map(x=>`<small>${esc(x)}</small>`).join('')}</span>`;e.className='on';clearTimeout(BT3);BT3=setTimeout(()=>{e.className=''},7000)}
async function cashBan(t){let k=null;try{const c=await sb.rpc('cash_state');k=c&&c.data&&!c.data.error?c.data:null}catch(e){}
 ban3(t,k&&k.left!=null?['Դրամարկղում կմնա՝ '+fm(k.left),`Սպասում են գանձապահի տալուն՝ ${k.appr_n} · ${fm(k.appr_sum)}`,k.pend_n&&k.disp_n!=null?`Տրված է, ստացումը հաստատված չէ՝ ${k.pend_n} · ${fm(k.pend_sum)}`:'']:['Գանձապահը կտա գումարը'])}

// ---------- գումարի հայտ ----------
const amt3=id=>parseInt(String((document.getElementById('ra_'+id)||{}).value||'').replace(/\D/g,''),10)||0,rnote3=id=>((document.getElementById('rn_'+id)||{}).value||'').trim()||null;
function rq3(r){const M=(R.d.msgs[r.id]||[]).filter(m=>m.actor_role==='cashier'||m.actor_role==='worker'),P=R.d.pics[r.id]||[],o=r.place_id&&olk(r.place_id),nt=!!(R.so||{})['rn'+r.id];
 return `<article class="rq" data-rq="${r.id}"><div class="hd3">${i3(FUEL_RE.test(r.purpose||'')?'fuel':'coins')}<span class="a"><b>${plk(r.requester_id)||esc(r.requester_name||'—')}</b><small>${esc(r.purpose||'')}</small></span><input class="ram" type="text" inputmode="numeric" id="ra_${r.id}" value="${+r.amount_approved||+r.amount_asked||0}" aria-label="Հաստատվող գումար"><span class="dr">֏</span></div>
 <div class="rqi">${fb3(r.firm)}<span>${dm(r.t)} ${hm(r.t)}</span>${r.status==='waiting'?'<span class="am">խնդրել եք սպասել</span>':r.status==='new'?'<span>դեռ դրամարկղում է</span>':'<span>փոխանցել է դրամարկղը</span>'}${o?`<span>${o}</span>`:''}</div>
 ${M.map(m=>`<p class="rqm"><b>${esc(n1(m.actor_name))}՝</b> ${esc(m.body)}</p>`).join('')}
 ${P.length?`<div class="rqp">${P.map(m=>R.urls&&R.urls[m.path]?`<a href="${esc(R.urls[m.path])}" target="_blank" rel="noopener" title="Կտրոն"><img src="${esc(R.urls[m.path])}" alt="Կտրոն"></a>`:'<span class="chip">կտրոն</span>').join('')}</div>`:''}
 ${r.firm?'':`<div class="rqi"><span>Նշել ընկերությունը՝</span><button class="bt s ae3" data-act="fset" data-k="req" data-id="${r.id}" data-v="ae">Arev</button><button class="bt s eb3" data-act="fset" data-k="req" data-id="${r.id}" data-v="eb">Energo</button></div>`}
 ${nt?`<input type="text" id="rn_${r.id}" placeholder="Նշում աշխատակցին" aria-label="Նշում" class="rnt">`:''}
 <div class="b3"><button class="bt g" data-act="reqok" data-id="${r.id}">Հաստատել</button><button class="bt o" data-act="reqwt" data-id="${r.id}">Սպասել</button><button class="bt r" data-act="reqno" data-id="${r.id}">Մերժել</button><button class="rn s3" data-act="sopen" data-id="rn${r.id}" aria-pressed="${nt}" title="Ավելացնել նշում" aria-label="Ավելացնել նշում">${ic('chat')}</button></div></article>`}
const dec1=async(id,a,m)=>{let ok=false;await act(async()=>{const x=await sb.rpc('req_decide',{p_id:id,p_amount:null,p_note:rnote3(id),p_extra:null,p_task:null,...a});ok=!rpcErr(x);return x},m);return ok};
A.reqok=async id=>{const r=R.d.reqs.find(x=>x.id===id);if(!r)return;const v=amt3(id);if(!v)return toast('Գրեք գումարը');const w=stf(r.requester_id);if(!confirm(`Հաստատե՞լ ${fm(v)}${w?' '+hyN(n1(w.name),'dat'):r.requester_name?' · '+r.requester_name:''}`))return;if(await dec1(id,{p_decision:'approve',p_amount:v},'Հաստատված է'))cashBan('Հաստատված է · '+fm(v))};
A.reqwt=async id=>{const r=R.d.reqs.find(x=>x.id===id);if(!r||!confirm(`Խնդրե՞լ սպասել · ${r.requester_name||''} · ${fm(r.amount_asked)}\n\nՀայտը կմնա ցուցակում, աշխատակիցը ծանուցում կստանա։`))return;dec1(id,{p_decision:'wait'},'Խնդրել եք սպասել')};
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
 const kp=(i,t,v,s,at,c)=>`<button class="kp3" ${at}>${i3(i)}<span class="a"><small>${t}</small><b class="${c||''}">${v}</b><small>${s}</small></span></button>`,mt=(l,v,c)=>`<button class="kp3 mn3" data-go="money"><span class="a"><small>${l}</small><b class="${c||''}">${v}</b></span></button>`;
 const n=k=>k==='hand'?H.length:k==='staff'?N.length:x.n(k),rq=x.d.filter(y=>y.k==='req').map(y=>y.r).sort((a,b)=>(a.status==='waiting')-(b.status==='waiting')||a.t-b.t);
 const ins=insToday(),inn=ins?cut3(ins,F=>[...F.querySelector('section').children].map(e=>e.outerHTML).join('')):'',tot=ins?cut3(ins,F=>F.querySelector('h2 small').textContent):'';
 return hdr(`Այսօր, ${d.getDate()} ${MON3[d.getMonth()]}`)+oth3()+`<div class="full day3"><div class="k4">${kp('bell','Սպասում են ձեզ',x.req+oth,`${x.req} հայտ, ${oth} այլ որոշում`,'data-go="dec"',x.req+oth?'rd':'gr')}${kp('helmet','Հիմա աշխատում են',on+' / '+T.length,on<T.length?(T.length-on)+'-ը դեռ չի սկսել կամ ավարտել է':'բոլորն աշխատում են','data-go="team"')}${kp(R.firm==='eb'?'o_electro':'o_solar','Ուշացող օբյեկտներ',L.length,L.length?`ամենաշատը՝ ${esc(pcl(L[0].p)||L[0].p.name)}, ${L[0].s.days-L[0].s.lim} օր`:'բոլորը ժամկետում են','data-act="late3"',L.length?'rd':'gr')}${kp('wallet','Դրամարկղ և բանկ',fo?fm(m.have):'• • • • •',fo?'սեղմեք՝ փակելու համար':'սեղմեք՝ գումարը տեսնելու համար','data-act="sumtg"')}</div>
 ${fo?`<div class="k4">${mt('Սպասվող մուտք',fm(m.s34),'gr')}${mt('Ծախս՝ 5–8',fm(m.exp),'rd')}${mt('Մուտք − ծախս',sg(m.left),m.left<0?'rd':'')}${mt('Ամբողջ պատկերը','Գումար')}</div>${lost(m.open,'սպասվող մուտք')}`:''}
 <div class="d3"><section class="card cdf"><h2 class="h3">Գումարի հայտեր${rq.length?` <span class="bdg">${rq.length}</span>`:''}<button class="lk" data-go="reqs">պատմությունը</button></h2><div class="scr g1" data-scr="rq">${rq.map(rq3).join('')||`<div class="allok" style="min-height:140px">${i3('ok')}<b>Նոր հայտ չկա</b></div>`}</div>
 <h2 class="h3 oh3">Այլ որոշումներ</h2><div class="t4d">${DK3.filter(q=>q[0]!=='req').map(q=>[...q,n(q[0])]).sort((a,b)=>!!b[3]-!!a[3]).slice(0,8).map(([k,t,i,c])=>`<button class="tz" data-act="dkgo" data-id="${k}">${i3(i)}<span>${DS3[k]||t}</span>${c?`<i class="bd">${c}</i>`:`<i class="okk">${ic('check')}</i>`}</button>`).join('')}</div></section>
 <section class="card cdf"><h2 class="h3">Ով որտեղ է հիմա<button class="lk" data-go="team">թիմը</button></h2><div class="mp3"><div id="map" data-kind="now" data-k="now|today"></div></div><div class="pps">${T.map(q=>{const s=stat(q),w=work(q);return `<button data-go="person" data-id="${q.id}" title="${esc(q.name)} · ${esc(s.t)}"><span class="av c${w.late.length?'rd':s.c}">${esc((q.name||'?')[0])}</span><span>${esc(n1(q.name))}</span></button>`}).join('')}</div></section>
 <div class="cl3"><section class="card cdf ins3"><h2 class="h3">Այսօրվա մուտքեր${tot?` <small class="gr">${tot}</small>`:''}<button class="lk" data-go="cash">դրամարկղ</button></h2><div class="scr" data-scr="ins">${inn||'<p class="emp">Այսօր մուտք դեռ չկա</p>'}</div></section>${pins3()}</div></div></div>`}
vToday=vDay3;
const DS3={hand:'Գումար աշխ. մոտ',er:'Պատվերի գումար',due:'Ուշացած վճար.',trep:'Առաջադր.',leave:'Բացակայ.',appeal:'Դիմումներ',dn:'Հիշեցումներ',late:'Ուշացող փուլեր',staff:'Նոր աշխ.',bf:'Հետին ամսաթիվ',disp:'Առարկված'};
A.dkgo=k=>go({n:'dec',k});
A.late3=()=>{LS3.of='cur';go({n:'objs'})};

// ---------- ՕԲՅԵԿՏՆԵՐ. ցուցակը ----------
const LS3={of:'cur',lf:'new',who:'',more:false};
const objBase=()=>objsAll().filter(p=>fok(p)||!p.firm).map(p=>({p,s:ost(p),g:stg(p)}));
const reqAt=()=>{const S={};reqWait().forEach(r=>{if(r.place_id)S[r.place_id]=(S[r.place_id]||0)+1});return S};
const OF3={cur:['Ընթացիկ',(x,Q)=>!x.p.stage_done&&!x.p.dir_own],req:['Հայտեր',(x,Q)=>!!Q[x.p.id]],fin:['Ավարտված',x=>!!x.p.stage_done&&!x.p.dir_own],own:['Մեր',x=>!!x.p.dir_own],
 wait:['Սպասվող վճարումով',x=>x.s.wait>0],got:['Վճար ստացված',x=>x.s.got>0],paid:['Վճարված, աշխ. շարունակվում է',x=>x.s.paid],all:['Բոլորը',()=>true]};
const LL3=()=>R.d.leads.filter(l=>l.stage!=='object'&&(fok(l)||!l.firm)),lv=l=>l.stage!=='closed';
const LF3={new:['Նոր',l=>lv(l)&&!l.hold_until&&!l.need_meas],meas:['Չափագրում',l=>lv(l)&&!l.hold_until&&!!l.need_meas],hold:['Հետաձգված',l=>lv(l)&&!!l.hold_until],closed:['Մերժված',l=>!lv(l)],
 office:['Գրասենյակում',l=>l.stage==='new'||l.stage==='fix'],bank:['Բանկում',l=>l.stage==='bank'],confirm:['Սպասում է աշխատողին',l=>l.stage==='confirm'],miss:['Պակասում է փաստաթուղթ',l=>ldMiss(l).length>0],live:['Բոլոր ընթացիկները',lv]};
A.of=id=>{if(id==='leads')return go({n:'objs',id:'leads'});if(id==='map'){LS3.of='all';return go({n:'objs'})}LS3.of=OF3[id]?id:'cur';R.view.n==='obj'||(R.view.n==='objs'&&!R.view.id)?render():go({n:'objs'})};
A.lf3=id=>{if(LF3[id])LS3.lf=id;R.view.n==='objs'&&R.view.id==='leads'?render():go({n:'objs',id:'leads'})};A.lsort=id=>A.lf3(id==='new'?'office':id);
A.more3=()=>{LS3.more=!LS3.more;render()};
A.leadall=()=>go({n:'objs',id:'leads'});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.ch==='who3'){LS3.who=e.target.value;render()}});
const who3=()=>`<select data-ch="who3" data-sel3 aria-label="Աշխատակից"><option value="">Բոլոր աշխատակիցները</option>${team().map(m=>`<option value="${m.id}" ${LS3.who===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select>`;
const nq3=(act1,cur,k,n,t)=>`<button class="nq ${cur===k?'on':''}" data-act="${act1}" data-id="${k}" aria-pressed="${cur===k}"><b>${n}</b><span>${t}</span></button>`;
function list3(){const D=R.d,ld=R.view.n==='objs'&&R.view.id==='leads',B=objBase(),LA=LL3(),Q=reqAt();
 const top=`<div class="g2"><button class="big ${ld?'':'on'}" data-act="of" data-id="${ld?LS3.of:'all'}" title="Բոլոր օբյեկտները">${i3('house')}<span>Օբյեկտներ</span><b>${B.length}</b></button><button class="big ${ld?'on':''}" data-act="${ld?'lf3':'of'}" data-id="${ld?'live':'leads'}" title="Բոլոր ընթացիկ հաճախորդները">${i3('client')}<span>Հաճախորդներ</span><b>${LA.filter(lv).length}</b></button></div>`;
 const F=ld?LF3:OF3,cur=ld?LS3.lf:LS3.of,ac=ld?'lf3':'of',cnt=k=>ld?LA.filter(LF3[k][1]).length:B.filter(x=>OF3[k][1](x,Q)).length,K=Object.keys(F).filter(k=>k!=='all'&&k!=='live'),mo=LS3.more||K.indexOf(cur)>3;
 const flt=`<div class="nq4">${K.slice(0,4).map(k=>nq3(ac,cur,k,cnt(k),F[k][0])).join('')}</div>${mo?`<div class="nq3 n${K.length-4}">${K.slice(4).map(k=>nq3(ac,cur,k,cnt(k),F[k][0])).join('')}</div>`:''}<div class="lrow">${who3()}<button class="bt w3" data-act="more3" aria-expanded="${mo}">${mo?'Պակաս':'Ավելին'}</button>${R.view.n==='obj'||R.view.lead?`<button class="rn" ${ld?'data-act="leadall"':'data-go="objs"'} title="${ld?'Ըստ աշխատակիցների':'Քարտեզ'}" aria-label="${ld?'Ըստ աշխատակիցների':'Քարտեզ'}">${ic(ld?'users':'map')}</button>`:''}</div><input type="search" data-in="q" class="ls3" value="${esc(R.form.q||'')}" placeholder="Որոնում այս ցուցակում" aria-label="Որոնում այս ցուցակում">`;
 let body='';
 if(ld){const L=pick3l().sort((a,b)=>LS3.lf==='closed'?ms(b.closed_at||b.created_at)-ms(a.closed_at||a.created_at):ms(a.created_at)-ms(b.created_at));
  body=L.map(l=>{const dy=Math.floor((Date.now()-ms(l.stage==='bank'&&l.bank_at?l.bank_at:l.created_at))/864e5),c=LDS[l.stage]||LDS.new,bad=lv(l)&&(l.stage==='fix'||dy>=3&&!l.hold_until);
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
const pick3o=()=>{const q=nz(R.form.q||'').trim(),Q=reqAt();return objBase().filter(x=>OF3[LS3.of][1](x,Q)&&(!LS3.who||x.p.holder_id===LS3.who)&&(!q||nz([x.p.name,x.p.client_name,x.p.address,x.p.phone].join(' ')).includes(q)))};
const pick3l=()=>{const q=nz(R.form.q||'').trim();return LL3().filter(l=>LF3[LS3.lf][1](l)&&(!LS3.who||l.staff_id===LS3.who||l.holder_id===LS3.who)&&(!q||nz([l.client_name,l.phone,l.address,l.staff_name].join(' ')).includes(q)))};
R.mapOk=p=>R.view.n!=='objs'||pick3o().some(x=>x.p.id===p.id);
const two3=(title,right,open)=>hdr(title)+oth3()+`<div class="full tw3 ${open?'op':''}">${list3()}<div class="det3">${right}</div></div>`;

// ---------- ընդհանուր պատկերը, երբ ոչինչ բացված չէ ----------
const tot3=L=>`<span class="tt3">${L.map(([t,v,c])=>`<span>${t} <b class="${c||''}">${v}</b></span>`).join('')}</span>`;
function over3(){const D=R.d,X=pick3o(),all=objsAll(),no=D.exp.filter(e=>e.status==='open'&&!e.place_id&&(fok(e)||!e.firm)),off=X.filter(x=>x.p.lat==null).length;
 return `${lost(all,'օբյեկտ')}${D.sdef?'':'<p class="note">Փուլերը բազայում դեռ ավելացված չեն։</p>'}
 <section class="card cdf mpo"><h2 class="h3">Քարտեզում՝ ${LS3.of==='all'?'բոլոր օբյեկտները':'«'+OF3[LS3.of][0]+'»'}${tot3([['Սպասվում է',fm(sum(X,x=>x.s.wait)),'am'],['Ստացված',fm(sum(X,x=>x.s.got)),'gr']])}</h2><div class="mp3"><div id="map" data-kind="objs" data-k="objs|${esc([R.firm,LS3.of,LS3.who,nz(R.form.q||'').trim()].join('|'))}"></div></div><p class="lg4"><span><i class="g"></i>ժամկետում է</span><span><i class="y"></i>սպասվող վճարում կա</span><span><i class="r"></i>փուլն ուշանում է</span><span><i class="s"></i>ավարտված է</span>${off?`<span>տեղը նշված չէ՝ ${off}</span>`:''}</p></section>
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
const steps3=(L,act1)=>`<div class="stp ${L.length>8?'mny':''}">${L.map(x=>`<button class="${x.c}" ${act1&&x.v!=null?`data-act="${act1}" data-v="${x.v}"`:'disabled'} title="${esc(x.t)}"><i>${x.n}</i><span class="tt">${esc(x.t)}</span></button>`).join('')}</div>`;
const quick3=k=>{const F=R.form;return `<section class="card nf3"><b>Նոր առաջադրանք</b><input type="text" data-in="tq_t" maxlength="300" value="${esc(F.tq_t||'')}" placeholder="Ի՞նչ պետք է անել" aria-label="Ի՞նչ պետք է անել"><div class="lrow"><select data-sel="tq_w" aria-label="Ում"><option value="">Ո՞ւմ</option>${team().map(m=>`<option value="${m.id}" ${F.tq_w===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select><select data-sel="tq_dk" aria-label="Ժամկետ">${[['today','Այսօր'],['tom','Վաղը'],['none','Առանց ժամկետի']].map(([v,t])=>`<option value="${v}" ${(F.tq_dk||'today')===v?'selected':''}>${t}</option>`).join('')}</select><button class="bt g" data-act="tq3" data-id="${k}">Տալ</button></div><button class="lk" data-act="tfor" data-id="${k}">այլ օր, երկրորդ կատարող, լուսանկար, ձայն</button></section>`};
A.tq3=async k=>{const F=R.form;Object.assign(F,{tk_t:F.tq_t,tk_w:F.tq_w,tk_dk:F.tq_dk||'today',tk_o:k,tk_pr:'normal'});['tk_w2','tk_n','tk_d'].forEach(x=>delete F[x]);R.tatt=[];await A.tadd();if(F.tk_t===undefined&&F.tq_t){delete F.tq_t;render()}};
const chat3=(html,key)=>`<section class="card ch3" data-chat="${key}">${html}</section>`;
vObj=function(){const D=R.d,p=D.places.find(x=>x.id===R.view.id);if(!p)return two3('Օբյեկտներ',empty('alert','Օբյեկտը չի գտնվել'),true);
 const s=ost(p),g=stg(p),SD=sdefs(p),ot=OT3.some(t=>t[0]===R.view.ot)?R.view.ot:'tasks',ld=D.leads.filter(l=>l.place_id===p.id),op=relTasks(p.id,ld.map(l=>l.id)).filter(t=>t.status!=='done'&&t.status!=='cancelled'),nR=reqAt()[p.id]||0,hd=(D.hands||[]).filter(h=>h.place_id===p.id&&h.status==='held').length,miss=sum(ld,l=>ldMiss({...l,stage:'new'}).length),hh=p.hh||p.stage>=100,vd=(D.visits||[]).filter(v=>v.place_id===p.id&&v.done_at).length;
 if(STP3&&(STP3.id!==p.id||STP3.at!==p.stage+'|'+p.stage_done))STP3=null;
 const X=cut3(oldObj('main'),F=>{const o={};F.querySelectorAll('header.top3,.otl,.wb3').forEach(e=>e.remove());
  const ph=F.querySelector('#pchat'),cs=ph&&ph.nextElementSibling;if(ph)ph.remove();
  if(cs){o.miss=take3(...cs.querySelectorAll('.ldmiss'));const pn=cs.querySelector('.pcpin');if(pn)pn.setAttribute('open','');o.pin=take3(pn);cs.querySelectorAll('[data-act=pcmode]').forEach(e=>{const r=e.closest('.row');if(r)r.remove()});o.chat=cs.innerHTML;cs.remove()}
  const sh=hOf(F,/^Փուլ(\s|$)/);if(sh){const dt=sh.nextElementSibling.querySelector('details');if(dt)dt.remove()}o.stage=sh?take3(sh.nextElementSibling):'';if(sh)sh.remove();const nof=[...F.querySelectorAll('p.note')].find(e=>e.querySelector('[data-go=nofirm]'));o.nof=take3(nof);
  const ad=top3(F,'p.note').find(e=>p.address&&e.textContent.trim()===String(p.address).trim());if(ad)ad.remove();o.del=take3([...F.querySelectorAll('p.note')].find(e=>e.querySelector('[data-act=objdel]')));top3(F,'.row').forEach(e=>e.remove());o.rest=rest3(F);return o});
 const body=()=>{if(ot==='hist'){const okc=R.ch3&&R.ch3.id===p.id&&R.ch3.d,H=objHist(p).filter(x=>!okc||!CH_DUP.test(x.tx));let pd='';return chain3(p)+`<h2 class="h">Մյուս գործողությունները</h2><section class="card hs3">${H.map(x=>{const d=ymd(x.t),h=d!==pd?`<div class="gh3">${dmy(d)}</div>`:'';pd=d;return h+`<div class="hx3">${ico(x.ic,x.c?'var(--'+x.c+')':'var(--p)',1)}<span>${x.tx}<small>${x.by&&x.by!=='—'?esc(x.by)+', ':''}${hm(x.t)}</small></span></div>`}).join('')||'<p class="emp">Գրառում դեռ չկա</p>'}</section>`}
  if(ot==='info'){const kv=(l,v)=>v?`<span class="k">${l}</span><span class="v">${v}</span>`:'';return `${X.miss?`<section class="card" id="miss3">${X.miss}</section>`:''}<section class="card"><div class="lkv">${kv('Հաճախորդ',esc(p.client_name||''))}${kv('Հեռախոս',p.phone?`<a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>`:'')}${kv('Հասցե',esc(p.address||''))}${kv('Հզորություն',p.power_kw?esc(p.power_kw)+' կՎտ':'')}${kv('Պատասխանատու',esc(p.holder_name||(stf(p.holder_id)||{}).name||''))}${kv('Ընկերություն',fchip(p.firm))}${kv('Ավելացվել է',p.created_at?dmy(p.created_at)+(p.created_by_name?' · '+esc(p.created_by_name):''):'')}${kv('Նշում',esc(p.note||''))}</div><div class="row" style="padding-top:12px"><button class="bt o" data-act="objedit" data-id="${p.id}">Փոխել տվյալները կամ տեղը</button></div></section>${X.rest}${X.del}`}
  return cut3(oldObj(ot),F=>{F.querySelectorAll('header.top3,.otl,.wb3').forEach(e=>e.remove());top3(F,'.row').forEach(e=>e.remove());const a=[...F.children].find(e=>e.matches('p.note')&&p.address&&e.textContent===p.address);if(a)a.remove();return (ot==='files'?X.pin:ot==='tasks'?quick3('p:'+p.id):'')+rest3(F)})};
 const st=SD.length?steps3(SD.map((d,i)=>({n:i+1,t:d.name,v:d.idx,c:g&&(g.done||i<g.i)?'dn':g&&i===g.i?(g.late?'lt':'nw1'):''})),'stp3'):'';
 const wh=p.holder_name||(stf(p.holder_id)||{}).name,nt=!SD.length?X.nof:p.dir_own&&!g?'<p class="hn3">Մեր օբյեկտ։ Փուլերը և գումարը պարտադիր չեն։</p>':`<p class="hn3 ${g&&g.late?'rd':''}">${!g?'Փուլը նշված չէ։ ':g.done?'Օբյեկտն ավարտված է։ ':g.late?`Ուշանում է ${g.days-g.lim} օր։ `:`${g.days} օր այս փուլում${g.lim?', ժամկետը՝ '+g.lim+' օր':''}։ `}${wh?`Հիմա ${esc(hyN(n1(wh),'gen'))} մոտ է։ `:''}Փուլը փոխելու համար սեղմեք համարին։${g&&!g.done?` <button class="lk" data-act="stp3" data-v="done">Նշել ավարտված</button>`:''}</p>`;
 const right=`<section class="card he3"><div class="hd3"><button class="rn bk3" data-go="objs" aria-label="Հետ">${ic('left')}</button>${i3(oic(p),'xl3')}<span class="a"><b class="nm3">${esc(pcl(p)||p.name)}</b><small>${[pcl(p)?p.name:'',p.address,p.power_kw&&!String(p.name).includes('կՎտ')?p.power_kw+' կՎտ':'',p.phone].filter(Boolean).map(esc).join(', ')}</small></span>${fb3(p.firm)}${p.phone?`<a class="rn" href="tel:${esc(p.phone)}" aria-label="Զանգել" title="Զանգել">${ic('phone')}</a>`:''}${p.lat!=null?`<a class="rn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}" aria-label="Բացել քարտեզում" title="Բացել քարտեզում">${ic('map')}</a>`:`<button class="bt r" data-act="objedit" data-id="${p.id}">Նշել տեղը</button>`}<button class="bt o" data-act="objedit" data-id="${p.id}">Փոխել</button>${star3('o:'+p.id)}</div>${st}${nt}${STP3?`<div class="stb3">${X.stage}</div>`:''}
 ${miss||hh||s.paid||hd?`<div class="row al3">${miss?`<button class="chip rd" data-act="otab" data-id="info">պակասում է ${miss} փաստաթուղթ</button>`:''}${hh?`<button class="chip am" data-act="otab" data-id="info">Շրջայցեր ${vd}/3</button>`:''}${hd?'<button class="chip am" data-act="otab" data-id="money">գումար կա աշխատակցի մոտ</button>':''}${s.paid?'<span class="chip gr">Վճարված է ամբողջությամբ, աշխ. շարունակվում է</span>':''}</div>`:''}</section>
 <div class="ob3">${chat3(X.chat||'','o'+p.id)}<div class="rc3">${tabs3(OT3.map(t=>[...t,t[0]==='tasks'?op.length:t[0]==='money'?nR+hd:t[0]==='info'?miss:0,t[0]!=='tasks'||op.some(tLate)]),ot)}<div class="scr rw3" data-scr="ot${p.id}${ot}">${body()}</div></div></div>`;
 return two3('Օբյեկտներ',right,true)};
A.otab=id=>{R.view={...R.view,ot:id};render()};

// ---------- հաճախորդի էջը ----------
function lead3(l){const h=vLeadsOld(),g=LDS[l.stage]||LDS.new,rt=relTasks(l.place_id||null,[l.id]).filter(t=>t.status!=='done'&&t.status!=='cancelled');
 const ot=['info','tasks'].includes(R.view.ot)?R.view.ot:'info';
 return cut3(h,F=>{const ar=F.querySelector('article.dayc'),fd=F.querySelector('#ldfeed'),hf=fd&&fd.previousElementSibling;let chat='';if(fd){if(hf&&hf.matches('h2'))hf.remove();chat=fd.innerHTML;fd.remove()}
  const ac=ar&&ar.querySelector(':scope>.row:last-child'),acts=ac?ac.innerHTML:'';if(ac)ac.remove();const hd=ar&&ar.querySelector('.hd .row'),chips=hd?hd.innerHTML:'';if(ar){const q=ar.querySelector('.hd');if(q)q.remove()}
  const inf=ar?ar.innerHTML:'';top3(F,'.row,.g3').forEach(e=>e.remove());const th=F.querySelector('#o-tasks'),TK=[];if(th){let e=th;while(e){const nx=e.nextElementSibling;TK.push(e.outerHTML);e.remove();e=nx}}
  const o=l.stage==='object',cl=l.stage==='closed',i=o?4:l.stage==='bank'||l.stage==='confirm'?3:l.need_meas?1:2,S=['Նոր','Չափագրում','Գրասենյակում',l.stage==='confirm'?'Սպասում է աշխատողին':'Բանկում','Օբյեկտ'];
  const right=`<section class="card he3"><div class="hd3"><button class="rn bk3" data-act="leadall" aria-label="Հետ">${ic('left')}</button>${i3('o_newclient','xl3')}<span class="a"><b class="nm3">${esc(l.client_name||'—')}</b><small>${[l.address,l.phone,l.price?fm(l.price):''].filter(Boolean).map(esc).join(', ')}</small></span>${l.phone?`<a class="rn" href="tel:${esc(l.phone)}" aria-label="Զանգել" title="Զանգել">${ic('phone')}</a>`:''}${star3('l:'+l.id)}</div>${cl?'':steps3(S.map((t,k)=>({n:k+1,t,c:k<i||o?'dn':k===i?(l.stage==='fix'?'lt':'nw1'):''})))}<div class="row al3">${chips}</div><div class="row la3">${acts}</div></section>
  <div class="ob3">${chat3(chat,'l'+l.id)}<div class="rc3">${tabs3([['info','Տվյալներ','doc',ldMiss(l).length,1],['tasks','Առաջադրանքներ','tasks',rt.length,rt.some(tLate)]],ot)}<div class="scr rw3" data-scr="lt${l.id}${ot}">${ot==='tasks'?(cl||o?'':quick3('l:'+l.id))+TK.join(''):`<section class="card">${inf}</section>${rest3(F)}`}</div></div></div>`;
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
const in3=v=>v.n==='objs'||v.n==='obj';
{const g0=go;go=function(v){if(in3(v)&&in3(R.view)&&innerWidth>999){hst(0);R.view=v;hst(1);render();return}return g0(v)}}
