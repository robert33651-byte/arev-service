// Новая админка: 1) режим «только просмотр»; 2) учёт того, что не загрузилось (чтобы деньги не считались нулём).
// Подключается ДО движка: оборачивает createClient.
(function(){
const KEY='arev.v3.live';
const V3=window.V3={live:true,miss:[],stale:[],good:{},blocked:0,dropBox:null};
// по умолчанию решения отправляются (запись 773: просмотр по умолчанию выглядел как рабочие кнопки, которые ничего не делают); просмотр — только если его включили сами
try{V3.live=localStorage.getItem(KEY)!=='0'}catch(e){}
V3.setLive=v=>{V3.live=!!v;try{localStorage.setItem(KEY,v?'1':'0')}catch(e){}};
// разрешены только чтения; всё, чего нет в списке, в режиме просмотра не уходит на сервер
const READ=new Set(['is_admin','cash_balance','last_positions','fuel_bal_all','place_members','cash_state','place_chain','lead_view','fixed_state','stage_card','lead_form_get','place_people']);
// фоновые вызовы движка (отметка «прочитано», создание регулярных заданий, токен): молча пропускаем, без ошибки на экране
const QUIET=new Set(['appeal_seen','tpl_generate','save_push_token']);
const MSG='դիտման ռեժիմ է, ոչինչ չի փոխվել';
const no=()=>{V3.blocked++;return{data:null,error:{message:MSG}}};
const dead=()=>{const p=new Proxy(function(){},{get:(_,k)=>k==='then'?(a,b)=>Promise.resolve(no()).then(a,b):()=>p,apply:()=>p});return p};
V3.wrap=c=>{
 const rpc=c.rpc.bind(c),from=c.from.bind(c),st=c.storage,au=c.auth;
 c.rpc=(n,...a)=>V3.live||READ.has(n)?rpc(n,...a):QUIET.has(n)?Promise.resolve({data:null,error:null}):dead();
 c.from=t=>{const q=from(t);if(V3.live)return q;return new Proxy(q,{get(o,k){if(['insert','update','upsert','delete'].includes(k))return dead;const v=o[k];return typeof v==='function'?v.bind(o):v}})};
 if(st){const sf=st.from.bind(st);st.from=b=>{const q=sf(b);if(V3.live)return q;return new Proxy(q,{get(o,k){if(['upload','update','remove','move','copy','uploadToSignedUrl','createSignedUploadUrl'].includes(k))return dead;const v=o[k];return typeof v==='function'?v.bind(o):v}})}}
 let fn;try{fn=c.functions}catch(e){}
 if(fn&&fn.invoke){const inv=fn.invoke.bind(fn),w={invoke:(...a)=>V3.live?inv(...a):Promise.resolve(no())};try{Object.defineProperty(c,'functions',{get:()=>w,configurable:true})}catch(e){}}
 if(au&&au.updateUser){const up=au.updateUser.bind(au);au.updateUser=(...a)=>V3.live?up(...a):Promise.resolve(no())}
 return c};
if(window.supabase){const mk=window.supabase.createClient,w={...window.supabase,createClient:(...a)=>V3.wrap(mk(...a))};try{window.supabase=w}catch(e){}if(window.supabase!==w)Object.defineProperty(window,'supabase',{value:w,configurable:true,writable:true})}
// --- что не загрузилось. Есть прежние данные — показываем их с пометкой «старые», нет — сумма не считается вовсе
const NM={6:'բացակայություններ',7:'օբյեկտներ',8:'հաճախորդներ',9:'ով որտեղ է',10:'դրամարկղի մնացորդ',11:'դիմումներ',12:'գործընկերների մնացորդներ',13:'գործընկերների վճարումներ',14:'բանկի մնացորդներ',15:'փուլեր',16:'ֆիքսված ծախսեր',17:'չնախատեսված ծախսեր',18:'հետին ամսաթվով գրառումներ',19:'մեքենաներ',20:'օբյեկտների ֆայլեր',21:'պատվերի գումարի փոփոխություններ',22:'հիշեցումներ',23:'առաջադրանքներ',
 debt_rows:'գործընկերների մնացորդներ',place_visits:'շրջայցեր',place_cash_hand:'գումար աշխատակիցների մոտ',cash_expected_log:'վճարումների պատմություն',cash_request_log:'հայտերի նշումներ'};
const add=(L,k)=>{if(!L.some(x=>x.k===k))L.push({k,t:NM[k]||k})};
V3.begin=()=>{V3.nm=[];V3.ns=[]};
V3.one=(k,r)=>{if(r&&r.error){if(V3.good[k]!==undefined){add(V3.ns,k);return{data:V3.good[k],error:null}}add(V3.nm,k);return r}if(r)V3.good[k]=r.data;return r};
V3.all=q=>{for(let i=6;i<q.length;i++)q[i]=V3.one(i,q[i])};
V3.part=t=>{if(V3.nm)add(V3.nm,t)};
V3.end=()=>{V3.miss=V3.nm||[];V3.stale=V3.ns||[];clearTimeout(V3.rt);if(V3.miss.length||V3.stale.length)V3.rt=setTimeout(()=>{if(!document.hidden&&!R.busy&&R.auth==='ok')load()},15000)};
V3.no=(...k)=>k.some(x=>V3.miss.some(m=>m.k===x));
})();
