// ================= ЛЕНТА ОБЪЕКТА (запись 757) =================
// Прежняя лента показывала запрос денег одним словом («Այլ»). Здесь, как в приложении директора (DirObject, DirReqCard, Stickers):
// стикер с картинкой, суммой, состоянием и решением; запросы без стикера (их создаёт касса или директор) тоже в ленте;
// ответить можно на любое сообщение, файл или запрос. Ссылка на исходное — place_msg_reply (32e), у запроса без стикера — цитата первой строкой.
const SK3={fuel:'Վառելիք',coins:'Գումարի հայտ',crew:'Շին. խումբ',mech:'Մեխանիզմ',mat:'Նյութ է պակասում',cash:'Ստացել է հաճախորդից',extra:'Լրացուցիչ աշխատանք',lead:'Նոր հայտ'};
const sk3=(k,c)=>k==='hand'?'cash':k==='extra'?'extra':k==='lead'?'lead':c==='crew'?'crew':c==='machinery'?'mech':c==='fuel'?'fuel':k==='req'&&!c?'coins':'mat';
// старые служебные строки хранят имя в именительном: «Փուլն ավարտված է · փոխանցվել է՝ Վիգեն … · Թամարա …»
const sy3=t=>{t=String(t||'');let m=/^Փուլն ավարտված է · փոխանցվել է՝\s*([^·]+?)\s*·\s*([^·]+?)(\s*·.*)?$/.exec(t);if(m)return `Փուլն ավարտված է · ${hyN(n1(m[2]),'nomv')} օբյեկտը փոխանցել է ${hyN(n1(m[1]),'dat')}${m[3]||''}`;m=/^Օբյեկտը փոխանցվել է՝\s*([^·]+?)(\s*·.*)?$/.exec(t);return m?`Օբյեկտը փոխանցվել է ${hyN(n1(m[1]),'dat')}${m[2]||''}`:fixHy(t)};
const RS3={new:['դեռ գանձապահի մոտ է','bl'],forwarded:['սպասում է ձեր որոշմանը','am'],waiting:['խնդրել եք սպասել','am'],approved:['հաստատված է, գանձապահը դեռ չի տվել','gr'],rejected:['մերժված է','rd'],paid:['տրված է','gr'],cancelled:['չեղարկված է','s'],noted:['գրանցված է օբյեկտի պլանում','bl']};
const XS3={request:['հայտ','am'],doing:['կատարվում է','bl'],done:['հանձնված է','gr']},HS3={held:['դեռ չի հանձնվել դրամարկղ','am'],accepted:['դրամարկղն ընդունել է','gr']};
// заявка из объекта (32q): шаг тот же, что в приложении (_lead_st)
const LS33={meas:['սպասում է չափագրման','am'],sent:['չափագրված է, գրասենյակում է','bl'],bank:['բանկում է','bl'],confirm:['սպասում է աշխատակցի հաստատմանը','am'],fix:['ուղղվում է գրասենյակում','am'],hold:['հետաձգված է','s'],object:['դարձել է օբյեկտ','gr'],closed:['չի կայացել','rd']};
const lst3=l=>l.stage==='object'||l.stage==='closed'?l.stage:l.hold_until?'hold':l.stage==='new'?(l.need_meas?'meas':'sent'):l.stage,ltt3=b=>String(b||'').replace(/^Նոր հայտ\s*·\s*/,'');
const CAT3={materials:'Նյութեր',machinery:'Մեքենամեխանիզմ',crew:'Շին. խումբ',tool:'Գործիք',fuel:'Վառելիք',other:'Այլ'};
const one3=(t,n)=>{const s=String(t||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1)+'…':s};
const mkq3=(by,t,full)=>'↪ '+(one3(full?by:n1(by),24).replace(/:/g,' ')||'—')+': '+one3(t,90)+'\n';
const spq3=t=>{const s=String(t||''),m=/^↪ ([^:\n]{0,40}): ?([^\n]*)(?:\n([\s\S]*))?$/.exec(s);return m?{q:{by:m[1],t:m[2]},t:(m[3]||'').trim()}:{q:null,t:s}};
const rq33=id=>R.d.reqs.find(r=>r.id===id);
// на что деньги: слова автора; если он ничего не написал — вид расхода. Название объекта не повторяем
const rti3=(r,b,p)=>{const V=Object.values(CAT3),u=String((r&&r.purpose)||'').trim(),cut=u.replace(' · '+p.name,'').trim(),x=String(b||'').trim(),t=x&&!V.includes(x)?x:cut||x||CAT3[r&&r.cat]||'Գումարի հայտ';return t==='Այլ'?'Այլ ծախս':t};
const msgs3=p=>{const P=R.pc&&R.pc.id===p.id?R.pc.msgs:null;if(!P)return null;const has=new Set(P.filter(m=>m.kind==='sticker'&&m.ref_kind==='req').map(m=>m.ref_id));
 return P.concat(R.d.reqs.filter(r=>r.place_id===p.id&&!has.has(r.id)&&r.status!=='cancelled').map(r=>({id:'vr'+r.id,kind:'sticker',ref_kind:'req',ref_id:r.id,at:r.created_at,by_name:r.requester_name,role:'worker',body:''}))).sort((a,b)=>ms(a.at)-ms(b.at))};
const qt3=(m,p)=>{if(m.kind==='sticker'){const r=m.ref_kind==='req'&&rq33(m.ref_id);return r?`Գումարի հայտ · ${fm(ra3(r))} · ${rti3(r,m.body,p)}`:SK3[sk3(m.ref_kind)]+(m.body&&m.ref_kind!=='hand'?' · '+ltt3(m.body):'')}const t=spq3(m.body).t;return t||(m.kind==='voice'?'Ձայնային հաղորդագրություն':m.kind==='photo'||LD_IMG.test(m.path||'')?'Լուսանկար':m.fname||'Ֆայլ')};
const qb3=(by,t,id)=>`<${id?'button':'span'} class="qb3" ${id?`data-act="rpgo" data-id="${id}" title="Ցույց տալ"`:''}><b>${esc(n1(by)||'—')}</b><span>${esc(one3(t,140))}</span></${id?'button':'span'}>`;
const rb3=m=>`<button class="rpb" data-act="rp3" data-id="${m.id}" title="Պատասխանել" aria-label="Պատասխանել՝ ${esc(n1(m.by_name))}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7 4 12l5 5"/><path d="M4 12h9a7 7 0 0 1 7 7"/></svg></button>`;
function card33(m,p){const D=R.d,k=m.ref_kind,r=k==='req'?rq33(m.ref_id):null,x=k==='extra'?D.exp.find(e=>e.id===m.ref_id):null,h=k==='hand'?(D.hands||[]).find(e=>e.id===m.ref_id):null,key=sk3(k,r&&r.cat),l=k==='lead'?D.leads.find(e=>e.id===m.ref_id):null;
 let t=k==='req'?rti3(r,m.body,p):k==='lead'?'Նոր հայտ՝ '+ltt3(m.body):SK3[key]+(k==='extra'&&m.body?'՝ '+m.body:''),st=null,sm=null,old=null,ex='',dc='';
 if(r){st=RS3[r.status];const a=+r.amount_asked||0,w=['new','forwarded','waiting'].includes(r.status);sm=ra3(r);if(!w&&sm!==a)old=a;
  ex=(D.msgs[r.id]||[]).map(n=>`<span class="nt">${n.actor_role==='worker'?'':`<b>${esc(n1(n.actor_name))}՝</b> `}${esc(n.body)}</span>`).join('');const P=D.pics[r.id]||[];
  if(P.length)ex+=`<span class="rqp">${P.map(f=>(R.urls||{})[f.path]?`<a href="${esc(R.urls[f.path])}" target="_blank" rel="noopener" title="Կտրոն"><img src="${esc(R.urls[f.path])}" alt="Կտրոն"></a>`:'<span class="chip">կտրոն</span>').join('')}</span>`;
  if(w)dc=`<span class="sr3"><input class="ram" type="text" inputmode="numeric" data-keep="rf_${r.id}" value="${esc(R.form['rf_'+r.id]!=null&&R.form['rf_'+r.id]!==''?R.form['rf_'+r.id]:String(sm))}" aria-label="Հաստատվող գումար"><span class="dr">֏</span></span><span class="b3">${dcb3(r,'fqok')}</span>`}
 else if(x){st=XS3[x.work_state||'request'];sm=+x.amount_total||+x.amount||0}else if(h){st=HS3[h.status];sm=+h.amount||0;t+=h.how==='bank'?' · փոխանցում':' · վճար';if(h.note)ex=`<span class="nt">${esc(h.note)}</span>`}
 else if(l){st=LS33[lst3(l)];const o=l.place_id&&D.places.find(e=>e.id===l.place_id);ex=`<span class="nt">${[l.client_name,l.address].filter(Boolean).map(esc).join(', ')}</span><span><button class="bt s o" ${o?`data-go="obj" data-id="${o.id}"`:`data-act="golead" data-id="${l.id}"`}>${o?'Բացել նոր օբյեկտը':'Բացել հայտը'}</button></span>`}
 return `<div class="m sk33 ${dc?'wt':''}" id="fm_${m.id}"><span class="i3" style="background-image:url(${STK3(key)})" role="img" aria-label="${SK3[key]}"></span><div class="sb3"><small class="w">${esc(m.by_name||'')}</small><b class="ti">${esc(t)}</b>${ex}${dc||(sm!=null?`<b class="am3">${fm(sm)}${old?` <s>${fm(old)}</s>`:''}</b>`:'')}${st?`<span class="st3s ${st[1]}">${st[0]}</span>`:''}<span class="tm">${hm(ms(m.at))}</span></div>${rb3(m)}</div>`}
const STK3=k=>{const e=i3(k==='coins'?k:'st_'+k);return e.slice(e.indexOf('url(')+4,e.lastIndexOf(')'))};
function feed3(p){const L=msgs3(p);if(!L)return null;const SD=sdefs(p),sn=i=>i==null?'':(SD.find(x=>x.idx===i)?sno(i)+'. '+SD.find(x=>x.idx===i).name:'Փուլ '+sno(i)),HO=/[Փփ]ոխանցվել է|օբյեկտը փոխանցել է|Պատասխանատուն հանվել է|հանել է պատասխանատուին/,U=R.urls||{},by=new Map(L.map(m=>[m.id,m]));let pd='';
 return L.map(m=>{const t=ms(m.at),d=ymd(t),h=d!==pd?`<span class="d">${dmy(d)}</span>`:'';pd=d;
  if(m.kind==='sticker')return h+card33(m,p);
  if(m.kind==='sys'||m.role==='system')return h+(HO.test(m.body||'')?`<span class="ev ho">${ic('users')}<span>${esc(sy3(m.body))} · ${hm(t)}</span></span>`:`<span class="ev">${esc(sy3(m.body))} · ${hm(t)}</span>`);
  const me=m.role==='admin',u=m.path&&U[m.path],q=m.reply_to&&by.get(m.reply_to),s=spq3(m.body),md=!m.path?'':m.kind==='voice'?(u?`<audio controls preload="none" src="${esc(u)}"></audio>`:'<span class="mu">ձայնային հաղորդագրություն</span>'):`<div class="ldf" style="padding-top:2px">${pcTile({path:m.path,name:m.fname||''})}</div>`+srcL(m,p);
  return h+`<div class="m ${me?'me':''}" id="fm_${m.id}"><small class="w">${esc(m.by_name||'')}${m.stage!=null&&m.kind==='photo'?' · '+esc(sn(m.stage)):''}</small>${q?qb3(q.by_name,qt3(q,p),q.id):s.q?qb3(s.q.by,s.q.t):''}${md}${s.t?`<span class="tx">${esc(s.t)}</span>`:''}<span class="tm">${hm(t)}</span>${rb3(m)}</div>`}).join('')}
// сообщение человека или служебное («Շին. խումբ», «Գրասենյակ»): второе не склоняем и не обрезаем
const prs3=m=>{const r=m.kind==='sticker'&&m.ref_kind==='req'?rq33(m.ref_id):null;return r?!!r.requester_id:true};
const rpm3=p=>R.rp3&&R.rp3.p===p.id?(msgs3(p)||[]).find(m=>m.id===R.rp3.id):null;
const rps3=p=>{const m=rpm3(p);return m?`<div class="rps3"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7 4 12l5 5"/><path d="M4 12h9a7 7 0 0 1 7 7"/></svg><span class="a"><b>${prs3(m)?`Պատասխան ${esc(hyN(n1(m.by_name),'dat'))}`:`Պատասխան՝ «${esc(m.by_name||'')}»`}</b><small>${esc(one3(qt3(m,p),120))}</small></span><button class="rn" data-act="rp3" data-id="" aria-label="Չեղարկել պատասխանը" title="Չեղարկել">${ic('x')}</button></div>`:''};
A.rp3=id=>{keepForm();R.rp3=id?{p:R.view.id,id}:null;render();const t=document.getElementById('pc-text');if(t&&id)t.focus({preventScroll:true})};
A.rpgo=id=>{const e=document.getElementById('fm_'+id);if(!e)return;e.scrollIntoView({block:'center',behavior:'smooth'});e.classList.add('hit3');setTimeout(()=>e.classList.remove('hit3'),1600)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&R.rp3&&document.activeElement&&document.activeElement.id==='pc-text')A.rp3('')});
A.fqok=id=>{keepForm();reqok3(id,parseInt(String(R.form['rf_'+id]||'').replace(/\D/g,''),10)||0,()=>{delete R.form['rf_'+id]})};
// отправка: тот же place_msg_send, затем отметка, на что это ответ
pcSend=async function(id,kind,body,path,name,size){if(R.pcSending)return false;const p=R.d.places.find(x=>x.id===id),to=p&&rpm3(p),vr=to&&String(to.id).startsWith('vr'),cl=crypto.randomUUID();R.pcSending=1;let r,bad=false;
 if(vr)body=mkq3(to.by_name,qt3(to,p),!prs3(to))+(body||'');
 try{r=await sb.rpc('place_msg_send',{p_place:id,p_client:cl,p_kind:kind,p_body:body||null,p_path:path||null,p_name:name||null,p_size:size||null})}catch(e){r={error:e}}
 const e=r.error?(r.error.message||String(r.error)):(r.data&&r.data.error?(PCERR[r.data.error]||r.data.error):'');
 // у запроса без стикера цитата уже в тексте, а номер запроса нужен, чтобы об ответе узнал его автор (32j)
 if(!e&&to){try{const q=await sb.rpc('place_msg_reply',{p_place:id,p_client:cl,p_to:vr?to.ref_id:to.id});bad=!vr&&!!(q.error||(q.data&&q.data.error))}catch(x){bad=!vr}}
 R.pcSending=0;if(e){toast('Չհաջողվեց՝ '+e);return false}
 if(DRK==='o'+id){R.rp3=null;R.form.pc_tx='';const t=document.getElementById('pc-text');if(t)t.value=''}else delete DR['o'+id];toast(bad?'Ուղարկված է, բայց առանց մեջբերման':'Ուղարկված է');R.pcAt=0;await loadPChat(id);return true};
// из списка запросов: написать автору, не принимая решения. Автор и кассир получают уведомление (req_say)
A.rnsay=async id=>{const e=document.getElementById('rn_'+id),v=e?e.value.trim():'';if(!v)return toast('Գրեք պատասխանը');if(await tact(()=>sb.rpc('req_say',{p_id:id,p_body:v,p_voice:null,p_device:'web'}),'Ուղարկված է աշխատակցին')){const n=document.getElementById('rn_'+id);if(n)n.value='';if(R.so)delete R.so['rn'+id];render()}};
