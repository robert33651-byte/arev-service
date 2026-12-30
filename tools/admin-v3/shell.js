// ---------- նոր կմախք ----------
// Заменяет меню, шапку и значки поверх движка v2; экраны разделов пока прежние.
const I3={cash:'coins',wallet:'wallet',sun:'o_solar',users:'helmet',clock:'clock',bank:'walletin',doc:'doc',alert:'warn',cal:'calendar',cart:'cart',check:'ok',chat:'chat',leave:'walk',fuel:'fuel',map:'pin',down:'walletin',up:'handover',gear:'wrench',truck:'car',cam:'camera',home:'house',task:'tasks',box:'box',ruler:'tape',log:'folders',tool:'wrench',mic:'mic',hand:'handshake'};
const i3=(n,c='')=>`<span class="i3 ${c}" style="background-image:url(i3/${n}.webp)"></span>`;
{const old=ico;ico=(k,c,sm)=>I3[k]?i3(I3[k],sm?'sm':'md'):old(k,c,sm)}

const NAV3=[['today','Այսօր','home'],['objs','Օբյեկտներ','sun'],['team','Թիմ','users'],['money','Գումար','wallet'],['dec','Որոշումներ','check'],['more','Այլ','gear']];
const SEC3={dec:'dec',more:'more',set:'more',log:'more',task:'team',person:'team',team:'team',appeals:'dec',objs:'objs',obj:'objs',objed:'objs',today:'today'};
const sect3=()=>SEC3[R.view.n]||'money';
// главные числа меню: деньги — запросы, решения — всё остальное (как в приложении)
const dec3=()=>{const d=decisions(),n=k=>d.filter(x=>x.k===k).length;return{d,n,req:n('req'),rest:d.length-n('req')}};
const bdg3=k=>{if(!R.d)return '';const x=dec3(),n=k==='money'?x.req:k==='dec'?x.rest+hands3().length+newStaff3().length:k==='objs'?x.n('late'):0;return n?`<i class="bd">${n}</i>`:''};
const hands3=()=>(R.d.hands||[]).filter(h=>h.status==='held');
const newStaff3=()=>R.d.staff.filter(m=>m.status==='pending');
side=function(){return `<nav class="rail" aria-label="Բաժիններ"><button class="lg3" data-go="today" aria-label="Arev Service">${i3('o_solar')}</button>${NAV3.map(([k,t,i])=>`<button class="rb ${sect3()===k?'on':''}" data-go="${k}" ${sect3()===k?'aria-current="page"':''}>${ic(i)}<span>${t}</span>${bdg3(k)}</button>`).join('')}<span class="sp"></span><button class="rb sm3" data-act="reload" title="Թարմացնել">${ic('clock')}<span>${R.at?hm(R.at):'…'}</span></button></nav>`};
tabs=function(){return `<nav class="tabs t6">${NAV3.map(([k,t,i])=>`<button class="${sect3()===k?'on':''}" data-go="${k}">${ic(i)}${t}${bdg3(k).replace('bd','bdg')}</button>`).join('')}</nav>`};

// ---------- ինչ կարելի է անել. որոնումը, «Ավելացնել»-ը և «Այլ»-ը նույն ցուցակից են ----------
// pc:1 — есть только на компьютере, в приложении директора нет
const F3=[
 {t:'Նոր առաջադրանք',i:'tasks',add:1,go:()=>A.tnew()},
 {t:'Նոր օբյեկտ',i:'house',add:1,go:()=>A.objnew()},
 {t:'Տալ դրամարկղից',i:'coins',add:1,go:()=>A.give3('')},
 {t:'Համալրել դրամարկղը',p:'Գումար, Դրամարկղ',i:'walletin',add:1,pc:1,g:'m',w:'пополнить кассу',go:()=>{R.ctop=true;go({n:'cash'})}},
 {t:'Կանոնավոր առաջադրանք',i:'calendar',add:1,go:()=>go({n:'team',id:'r'})},
 {t:'Նոր գործընկեր',p:'Գումար, Կգնա',i:'handshake',add:1,pc:1,g:'m',go:()=>go({n:'partners'})},
 {t:'Գործընկերների ֆայլ, պլան, վճարումներ',p:'Գումար, Կգնա',s:'Գործընկերների ֆայլ',i:'doc',add:1,pc:1,g:'m',go:()=>A.dxo()},
 {t:'Աշխ. օր՝ առանց մեքենայի',p:'Թիմ',i:'walk',add:1,pc:1,g:'t',go:()=>{go({n:'team',id:'x'});at3('ncSel')}},
 {t:'Չեղարկել դրամարկղի գրառում',p:'Գումար, Դրամարկղ',i:'coins',pc:1,g:'m',go:()=>go({n:'cash',per:'month'})},
 {t:'Գնումներ',p:'Գումար, Դրամարկղ',i:'cart',pc:1,g:'m',go:()=>go({n:'buys'})},
 {t:'Գումարի հայտերի պատմություն',p:'Գումար, Վճարված և Մերժված',i:'clock',pc:1,g:'m',go:()=>go({n:'reqs'})},
 {t:'Չեղարկված գրառումներ',p:'Գումար, Դրամարկղ',i:'warn',pc:1,g:'m',go:()=>go({n:'cash',cf:'void',per:'month'})},
 {t:'Աշխատակցի կարգավորումներ',p:'Այլ, Մուտքեր և իրավունքներ',i:'wrench',pc:1,g:'t',s:'Աշխատակցի կարգավորումներ',go:()=>pick3()},
 {t:'PIN, Authenticator, նոր հեռախոս',p:'Այլ, Մուտքեր և իրավունքներ',i:'warn',pc:1,g:'t',go:()=>pick3()},
 {t:'Արխիվ, կասեցում, վերադարձ',p:'Այլ, Մուտքեր և իրավունքներ',i:'folders',pc:1,g:'t',go:()=>pick3()},
 {t:'Աշխ. օրեր և շեղումներ',p:'Թիմ, Աշխ. օրեր',i:'calendar',pc:1,g:'t',go:()=>go({n:'team',id:'d'})},
 {t:'Օդոմետրի ստուգում AI-ով',p:'Թիմ, Աշխ. օրեր',i:'speedo',pc:1,g:'t',go:()=>go({n:'team',id:'d'})},
 {t:'Բոլոր լուսանկարները',p:'Թիմ, Լուսանկար',i:'camera',pc:1,g:'t',go:()=>go({n:'team',id:'p'})},
 {t:'Ով ինչով է զբաղված',p:'Թիմ, Առաջադր.',i:'helmet',pc:1,g:'t',go:()=>go({n:'team',id:'w'})},
 {t:'Ուղևոր ուրիշի մեքենայում',p:'Թիմ, օրվա քարտում',i:'car',pc:1,g:'t',go:()=>go({n:'team',id:'d'})},
 {t:'Հաստատել հաճախորդին աշխատակցի փոխարեն',p:'Օբյեկտներ, հաճախորդի էջում',s:'Հաստատել հաճախորդին',i:'client',pc:1,g:'o',go:()=>go({n:'objs',id:'leads'})},
 {t:'Հետաձգել կամ մերժել հաճախորդին',p:'Օբյեկտներ, հաճախորդի էջում',i:'o_newclient',pc:1,g:'o',go:()=>go({n:'objs',id:'leads'})},
 {t:'Ջնջել օբյեկտը',p:'Օբյեկտներ, օբյեկտի տվյալների խմբագրում',i:'house',pc:1,g:'o',go:()=>go({n:'objs'})},
 {t:'Մատյան՝ ով ինչ է արել',i:'folders',pc:1,g:'s',go:()=>go({n:'log',tab:'log'})},
 {t:'Ամսվա ամփոփում',i:'doc',pc:1,g:'s',go:()=>go({n:'log',tab:'an'})},
 {t:'Ընկերության կարգավորումներ',i:'wrench',pc:1,g:'s',w:'настройки',go:()=>A.setopen()},
 {t:'Իմ անունը և բոլոր սարքերից ելք',i:'bell',pc:1,g:'s',w:'դուրս գալ выйти',go:()=>go({n:'more',id:'me'})},
 {t:'Գրասենյակի տեղը և Wi-Fi-ը',i:'pin',w:'կարգավորում',go:()=>go({n:'set',id:'office'})},
 {t:'Աշխ. ժամեր և ուշացման չափ',i:'clock',w:'կարգավորում',go:()=>go({n:'set',id:'hours'})},
 {t:'Կանգառի և լուսանկարի ժամկետներ',i:'calendar',w:'կարգավորում երթուղի',go:()=>go({n:'set',id:'route'})},
 {t:'Վառելիքի գինը',i:'fuel',w:'կարգավորում բենզին մեթան պրոպան դիզել',go:()=>go({n:'set',id:'fuel'})},
 {t:'Դոլարի փոխարժեքը, տրամադրման նպատակներ',i:'coins',w:'կարգավորում դրամարկղ курс',go:()=>go({n:'set',id:'kassa'})},
 {t:'Մուտքեր և իրավունքներ',i:'helmet',w:'գանձապահ արխիվ PIN',go:()=>go({n:'more',id:'acc'})},
 {t:'Ով որտեղ է',i:'pin',go:()=>go({n:'team',id:'m'})},
 {t:'Օբյեկտների քարտեզ',i:'o_solar',go:()=>go({n:'objs',of:'map'})},
 {t:'Վառելիք',i:'fuel',go:()=>go({n:'team',id:'f'})},
 {t:'Դիմումներ',i:'chat',go:()=>go({n:'appeals'})},
 {t:'Դրամարկղի գրառումներ',i:'wallet',go:()=>go({n:'cash'})},
 {t:'Գործընկերներ',i:'handshake',go:()=>go({n:'partners'})},
 {t:'Գործընկերների մնացորդներ',i:'handover',go:()=>go({n:'debts'})},
 {t:'Առանց ընկերության',i:'docwarn',go:()=>go({n:'nofirm'})}];
const at3=id=>setTimeout(()=>{const e=document.getElementById(id);if(e){e.scrollIntoView({block:'center'});e.focus({preventScroll:true})}},450);
const pick3=()=>go({n:'more',id:'acc'});
A.f3=i=>{const f=F3[+i];ADD3=false;R.form.v3q='';if(f)f.go()};
const ftile=(f,cls='')=>`<button class="tz ${cls}" data-act="f3" data-id="${F3.indexOf(f)}">${i3(f.i)}<span>${f.s||f.t}</span></button>`;

// ---------- վերնագիր ----------
let ADD3=false;
// ---------- գործընկերների ֆայլ (запись 775): та же страница поверх админки; под ней ничего не закрывается ----------
let DXB=null;
const dxfit=()=>{const b=document.getElementById('dxw');if(!b)return;const m=document.querySelector('main'),w=innerWidth<900,q=m&&!w?m.getBoundingClientRect():null;b.style.left=(q?Math.max(8,q.left-8):0)+'px';b.style.right=(q?Math.max(8,innerWidth-q.right-8):0)+'px'};
A.dxo=()=>{if(document.getElementById('dxw'))return;DXB=document.activeElement;const b=document.createElement('section');b.id='dxw';b.setAttribute('role','dialog');b.setAttribute('aria-label','Գործընկերների ֆայլ');
 b.innerHTML=`<header><h2>Գործընկերների ֆայլ</h2><button type="button" aria-label="Փակել" title="Փակել">${ic('x')}</button></header><iframe src="debts.html?in=1" title="Գործընկերների ֆայլ"></iframe>`;
 b.querySelector('button').onclick=()=>dxc();document.body.appendChild(b);dxfit();b.querySelector('button').focus()};
const dxc=fresh=>{const b=document.getElementById('dxw');if(!b)return;b.remove();const e=DXB;DXB=null;if(e&&e.isConnected)e.focus();if(fresh!==false&&R.auth==='ok')load()};
addEventListener('resize',dxfit);
addEventListener('message',e=>{const f=document.querySelector('#dxw iframe');if(!f||e.source!==f.contentWindow)return;if(e.data==='arev-dx:act'){if(window.__idle)window.__idle.set(Date.now())}else if(e.data==='arev-dx:close')dxc();else if(e.data==='arev-dx:out')dxc(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('dxw')){e.preventDefault();dxc()}});
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.rail'))dxc()},true);
A.add3=()=>{ADD3=!ADD3;render()};
const RO=()=>V3.live?`<button class="bt ro on" data-act="ro3" title="Որոշումներն ուղարկվում են">${ic('check')}Որոշումներն ուղարկվում են</button>`:`<button class="bt ro" data-act="ro3">${ic('eye')}Միայն դիտում</button>`;
A.ro3=()=>{if(V3.live){if(!confirm('Անցնե՞լ միայն դիտման։\n\nՈրոշումները չեն ուղարկվի, մինչև նորից չմիացնեք։'))return;V3.setLive(false);toast('Միացված է միայն դիտումը');return}
 if(confirm('Միացնե՞լ իրական գործողությունները։\n\nԱյս պահից հաստատելը, մերժելը, փոխելը և ջնջելը կկատարվեն իսկապես, ինչպես սովորական ադմինում։')){V3.setLive(true);toast('Գործողություններն այժմ իրական են')}};
const warn3=()=>{const m=V3.miss,s=V3.stale,L=x=>[...new Set(x.map(y=>y.t))].join(', ');return (V3.live?'':`<div class="wb3 rd3" role="alert">${i3('warn')}<span class="a"><b>Միացված է միայն դիտումը, որոշումները չեն ուղարկվում</b><small>Հաստատումը, մերժումը և մյուս փոփոխությունները չեն հասնի ո՛չ դրամարկղ, ո՛չ աշխատակցին։</small></span><button class="bt" data-act="ro3">Միացնել ուղարկումը</button></div>`)+(m.length?`<div class="wb3 rd3" role="alert">${i3('warn')}<span class="a"><b>Չբեռնվեց՝ ${L(m)}</b><small>Դրանցից կախված գումարները ցույց են տրված «—»-ով, ոչ թե զրոյով։</small></span><button class="bt" data-act="reload">Փորձել նորից</button></div>`:'')+(s.length?`<div class="wb3" role="status">${i3('clock')}<span class="a"><b>Նախորդ տվյալներն են՝ ${L(s)}</b><small>Վերջին բեռնումը չստացվեց, էջը կփորձի նորից։</small></span><button class="bt" data-act="reload">Փորձել նորից</button></div>`:'')};
hdr=function(title,sub,back){const f=(k,inner,l)=>`<button class="${R.firm===k?'on':''}" data-firm="${k}" aria-pressed="${R.firm===k}" ${l?`aria-label="${l}"`:''}>${inner}</button>`,ld=R.view.n==='objs'&&R.view.id==='leads'&&R.view.lead;
 return `<header class="top3 ${String(title).length>14?'lng':''}">${back?`<button class="rn" data-go="${back}" aria-label="Հետ">${ic('left')}</button>`:''}<h1>${title}${sub&&back?`<small>${sub}</small>`:''}</h1><span class="lg8"><img alt="Arev Energy" src="../icons/arev-energy.png"></span>${RO()}<div class="fw">${f('','Բոլորը')}${f('ae',`<img alt="" src="../icons/firm-ae.png"><small>${FL.ae}</small>`,FN.ae+', '+FL.ae)}${f('eb',`<img alt="" src="../icons/firm-eb.png"><small>${FL.eb}</small>`,FN.eb+', '+FL.eb)}</div>
 <div class="srb"><label class="sr">${ic('search')}<input id="v3q" data-in="v3q" type="search" autocomplete="off" placeholder="Գտնել ամեն ինչ" aria-label="Գտնել ամեն ինչ" value="${esc(R.form.v3q||'')}"></label><div id="found3">${found3()}</div></div>
 <div class="srb"><button class="bt sun" data-act="add3" aria-expanded="${ADD3}">${ic('plus')}<span>Ավելացնել</span></button>${ADD3?`<div class="mu8">${F3.filter(x=>x.add).map(x=>ftile(x)).join('')}</div>`:''}</div></header>${R.err?`<div class="wb3 rd3">${i3('warn')}<span class="a"><b>Կապի սխալ</b><small>${esc(R.err)}. Էկրանին նախորդ տվյալներն են։</small></span></div>`:''}${warn3()}`};

// ---------- որոնում ----------
const nz=s=>String(s||'').toLowerCase().replace(/և/g,'եվ').replace(/[՞՛՜«».,·\-–—()]/g,' ');
function hits3(q){const W=nz(q).split(/\s+/).filter(Boolean),D=R.d;if(!W.length||!D)return[];const dg=q.replace(/\D/g,''),ok=(...x)=>{const h=nz(x.join(' '));return W.every(w=>h.includes(w))||(dg.length>4&&x.join(' ').replace(/\D/g,'').includes(dg))},cut=(a,n)=>a.slice(0,n);
 return [].concat(
  cut(D.places.filter(p=>ok(p.name,p.client_name,p.address,p.client_phone,p.phone)),6).map(p=>({i:p.firm==='eb'?'o_electro':'o_solar',t:pfull(p),s:p.address||FN[p.firm]||'',k:'օբյեկտ',v:{n:'obj',id:p.id}})),
  cut(D.leads.filter(l=>l.stage!=='object'&&ok(l.name,l.phone,l.address)),5).map(l=>({i:'client',t:l.name||l.phone||'—',s:l.address||l.phone||'',k:'հաճախորդ',v:{n:'objs',id:'leads',lead:l.id}})),
  cut(D.staff.filter(m=>m.status!=='rejected'&&ok(m.name,m.phone,m.car_plate)),5).map(m=>({i:'helmet',t:m.name,s:m.phone||'',k:'աշխատակից',v:{n:'person',id:m.id}})),
  cut((D.tasks||[]).filter(t=>ok(t.title,t.note)),5).map(t=>({i:'tasks',t:t.title||'—',s:tWho(t),k:'առաջադրանք',v:{n:'task',id:t.id}})),
  cut(D.debts.filter(x=>ok(x.name)),4).map(x=>({i:'handshake',t:x.name,s:'մնացորդ՝ '+fm(x.debt),k:'գործընկեր',v:{n:'debts'}})),
  cut(F3.filter(f=>ok(f.t,f.s,f.w)),5).map(f=>({i:f.i,t:f.t,s:'',k:'բաժին',f:F3.indexOf(f)})))}
let HIT=[],HSEL=0;
function found3(){const q=(R.form||{}).v3q||'';if(!q.trim())return '';HIT=hits3(q);HSEL=Math.min(HSEL,Math.max(0,HIT.length-1));
 return `<div class="found" role="listbox">${HIT.map((x,i)=>`<button class="rw ${i===HSEL?'cur':''}" role="option" aria-selected="${i===HSEL}" data-act="hit3" data-id="${i}">${i3(x.i)}<span class="a"><b>${esc(x.t)}</b>${x.s?`<small>${esc(x.s)}</small>`:''}</span><em>${x.k}</em></button>`).join('')||'<p class="emp">Ոչինչ չի գտնվել</p>'}</div>`}
A.hit3=i=>{const x=HIT[+i];if(!x)return;R.form.v3q='';if(x.f!=null)A.f3(x.f);else go(x.v)};
const redraw3=()=>{const e=document.getElementById('found3');if(e)e.innerHTML=found3()};
document.addEventListener('input',e=>{if(e.target.id==='v3q'){HSEL=0;R.form.v3q=e.target.value;redraw3()}});
document.addEventListener('keydown',e=>{const on=e.target.id==='v3q';
 if(!on&&e.key==='/'&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){const q=document.getElementById('v3q');if(q){e.preventDefault();q.focus()}return}
 if(e.key==='Escape'){if(on){R.form.v3q='';e.target.value='';redraw3();e.target.blur()}else if(ADD3){ADD3=false;render()}return}
 if(!on)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();HSEL=Math.max(0,Math.min(HIT.length-1,HSEL+(e.key==='ArrowDown'?1:-1)));redraw3()}else if(e.key==='Enter'&&HIT.length){e.preventDefault();e.target.blur();A.hit3(HSEL)}});
document.addEventListener('click',e=>{if(e.target.closest('.srb'))return;let c=false;if(ADD3){ADD3=false;c=true}if(R.form.v3q){R.form.v3q='';c=true}if(c&&!e.target.closest('[data-go],[data-act],[data-firm]'))render()},true);

// ---------- ՈՐՈՇՈՒՄՆԵՐ ----------
const DK3=[['req','Գումարի հայտեր','coins'],['hand','Գումար աշխատակիցների մոտ','walletin'],['er','Պատվերի գումարի փոփոխություն','docwarn'],['due','Ուշացած վճարումներ','calendar'],['trep','Առաջադրանքներ','tasks'],['leave','Բացակայություններ','walk'],['appeal','Դիմումներ','chat'],['dn','Դրամարկղի հիշեցումներ','bell'],['late','Ուշացող փուլեր','clock'],['staff','Նոր աշխատակիցներ','helmet'],['bf','Հետին ամսաթվով գրառումներ','folders'],['disp','Առարկված վճարումներ','warn']];
A.dk3=k=>{R.view={...R.view,k:R.view.k===k?'':k,w:''};render()};
// задания: отбор по работнику плитками, у каждого число его заданий (запись 783)
A.dw3=id=>{R.view={...R.view,w:R.view.w===id?'':id};render()};
function dwho3(L){const C=team().map(m=>({m,c:L.filter(y=>y.r.staff_id===m.id||y.r.staff2_id===m.id).length})).filter(o=>o.c||o.m.id===R.view.w).sort((a,b)=>b.c-a.c);return C.length<2&&!R.view.w?'':`<div class="pp3 dw3"><button class="tz ${R.view.w?'':'on'}" data-act="dw3" data-id="" aria-pressed="${!R.view.w}"><span class="av">${L.length}</span><span>Բոլորը</span></button>${C.map(({m,c})=>`<button class="tz ${R.view.w===m.id?'on':''}" data-act="dw3" data-id="${m.id}" aria-pressed="${R.view.w===m.id}" title="${esc(m.name)}"><span class="av">${esc((m.name||'?')[0])}</span><span>${esc(n1(m.name))}</span><i class="bd nb">${c}</i></button>`).join('')}</div>`}
function vDec(){const x=dec3(),H=hands3(),N=newStaff3(),n=k=>k==='hand'?H.length:k==='staff'?N.length:x.n(k),k=DK3.some(d=>d[0]===R.view.k)?R.view.k:(DK3.find(d=>n(d[0]))||DK3[0])[0],nm=DK3.find(d=>d[0]===k)[1],D=R.d;
 const body=k==='hand'?(H.length?`<section class="card" style="padding:4px 16px">${H.map(h=>handLine(h,D.exp.filter(e=>e.place_id===h.place_id&&e.status==='open'),true)).join('')}</section>`:''):k==='staff'?N.map(m=>`<article class="dec">${i3('helmet','md')}<div class="tx"><b>${esc(m.name)}</b><span>${esc(m.phone||'')} ուզում է մտնել հավելված</span></div><div class="row"><button class="bt" data-act="stok" data-id="${m.id}">Ընդունել</button><button class="bt r" data-act="stno" data-id="${m.id}">Մերժել</button></div></article>`).join(''):x.d.filter(y=>y.k===k&&(k!=='trep'||!R.view.w||y.r.staff_id===R.view.w||y.r.staff2_id===R.view.w)).map(decCard).join('');
 return hdr('Որոշումներ')+`<div class="dsp3"><div class="t2 dkt">${DK3.map(([q,t,i])=>`<button class="tz ${q===k?'on':''}" data-act="dk3" data-id="${q}" aria-pressed="${q===k}">${i3(i)}<span>${t}</span>${n(q)?`<i class="bd">${n(q)}</i>`:`<i class="okk">${ic('check')}</i>`}</button>`).join('')}</div><div class="dl3"><h2 class="h3">${nm}${n(k)?` <span class="bdg">${n(k)}</span>`:''}</h2>${k==='trep'?dwho3(x.d.filter(y=>y.k==='trep')):''}${body||`<div class="allok">${i3('ok')}<b>Այստեղ որոշում պետք չէ</b></div>`}</div></div>`}

function vMore(){return ''} // экран — в more.js

// ---------- գումար, որը չի բեռնվել, զրո չէ ----------
{const M0=M;M=function(){const m=M0(),N=NaN,no=V3.no;if(!V3.miss.length)return m;
 if(no(10)){m.cashAll=N;if(!R.firm)m.cash=N}if(no(14)){m.hasBank=true;m.bank=m.ba=m.bs=N}if(no(12,13,'debt_rows'))m.pa=m.ps=m.part=N;
 if(no(16)){m.hasCost=true;m.fixed=N}if(no(17))m.unpl=N;if(no(7))m.fore=N;
 m.have=m.cash+m.bank;m.exp=m.part+m.fixed+m.fore+m.unpl;m.left=m.have+m.s3+m.s4-m.exp;return m}}

// ---------- գրվող տեքստը չի կորչում, երբ էջը թարմացվում է ----------
const TX3='input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=password]):not([data-in]),textarea:not([data-in]),select:not([data-sel])';
const vkey3=()=>{const v=R.view;return [v.n,v.id,v.lead,v.tab,v.ot,v.g].join('|')};
const dv3=e=>e.tagName==='SELECT'?([...e.options].find(o=>o.defaultSelected)||e.options[0]||{}).value:e.defaultValue;
const box3=e=>e.closest('section,article,.card,.dec,form')||document.body;
const kid3=(e,i)=>e.id?'#'+e.id:[e.tagName,e.name||'',e.placeholder||'',e.getAttribute('aria-label')||'',e.dataset.id||'',i].join('~');
let KEY3='';
{const r0=render;render=function(nav){const root=document.getElementById('root'),same=!nav&&KEY3===vkey3(),K=[];
  if(same){const n={};root.querySelectorAll(TX3).forEach(e=>{const b=kid3(e,''),i=n[b]=(n[b]||0)+1,d=dv3(e);if(e.value!==d&&!(V3.sent&&V3.sent.has(kid3(e,i))))K.push([kid3(e,i),e.value,d])})}
  V3.sent=null;r0(nav);KEY3=vkey3();
  if(K.length){const n={},M2={};root.querySelectorAll(TX3).forEach(e=>{const b=kid3(e,''),i=n[b]=(n[b]||0)+1;M2[kid3(e,i)]=e});K.forEach(([k,v,d])=>{const e=M2[k];if(e&&e!==document.activeElement&&dv3(e)===d&&e.value===d&&(e.tagName!=='SELECT'||[...e.options].some(o=>o.value===v)))e.value=v})}}}
// в прежней админке эти два поля очищались ещё до ответа сервера: при обрыве связи текст пропадал
const clr3=k=>{delete R.form[k];document.querySelectorAll('#root [data-keep="'+k+'"],#root [data-in="'+k+'"]').forEach(e=>{e.value=''});render()};
A.ldnote=async id=>{const v=((document.getElementById('ldnt')||{}).value||'').trim();if(!v)return toast('Գրեք նշումը');if(await tact(()=>sb.rpc('lead_note',{p_id:id,p_text:v,p_photos:null}),'Ուղարկված է')){if(DRK==='l'+id)clr3('ldnt');else delete DR['l'+id]}};
A.apsay=async id=>{const v=String(R.form['apn_'+id]||'').trim();if(!v)return toast('Գրեք պատասխանը');if(await tact(()=>sb.rpc('appeal_say',{p_id:id,p_body:v,p_voice:null,p_files:[]}),'Պատասխանն ուղարկվեց'))clr3('apn_'+id)};
// после удачной отправки поля именно этой карточки очищаются, остальные остаются
let CLK3=null;document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)CLK3=box3(b)},true);
const sent3=()=>{const S=new Set(),n={};document.querySelectorAll('#root input,#root textarea,#root select').forEach(e=>{if(!e.matches(TX3))return;const b=kid3(e,''),i=n[b]=(n[b]||0)+1;if(!CLK3||!CLK3.isConnected||CLK3.contains(e))S.add(kid3(e,i))});V3.sent=S};
{const t0=tact,a0=act,w=fn=>async()=>{const x=await fn();if(x&&!x.error&&!(x.data&&x.data.error))V3.sentNext=true;return x};
 tact=(fn,m)=>t0(w(fn),m);act=(fn,m)=>a0(w(fn),m);
 const l0=load;load=async function(){const s=V3.sentNext;V3.sentNext=false;if(s)sent3();return l0()}}
