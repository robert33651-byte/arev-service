/* Arev Service — админка. Работает напрямую с вашим сервером Supabase. */
(function(){
"use strict";
const CFG=window.AREV_CONFIG||{};
const sb=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});

/* ---------- иконки ---------- */
const I={
 chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
 team:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/></svg>',
 cash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/></svg>',
 clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
 fuel:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 9h6"/><path d="M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
 list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
 cog:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
 alert:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
 check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
 plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
 camera:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
 route:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/></svg>',
 more:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
 refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
 mic:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
 map:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
 book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 0-3 3z"/><path d="M4 4v16M8 8h7M8 12h7"/></svg>',
 box:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
 pin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
 info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>'
};
const CATS={inverter:'Не работает инвертор',output:'Упала выработка',panel:'Повреждена панель',wiring:'Проводка и разъёмы',battery:'Аккумулятор',cleaning:'Чистка панелей',checkup:'Плановый техосмотр',expand:'Расширение или чужая станция',other:'Другое'};
const ST={new:['Новая','c-info'],assigned:['Взята','c-info'],enroute:['В пути','c-warn'],onsite:['На месте','c-sun'],done:['Выполнена','c-ok'],closed:['Закрыта','c-muted'],cancelled:['Отменена','c-muted']};
const ACTIVE=['new','assigned','enroute','onsite'];

/* ---------- помощники ---------- */
const h=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// текст, который ввёл человек или написал ИИ: при армянском языке админки он не переводится
const SRV_X=['Офис','Директор','Рабочие (подённая работа)','Машины и механизмы','Строительная бригада','По запросу','Пополнение кассы','Приход (внёс кассир)','Куплено за свои','Куплено за свои, возврат через кассу','Тестовая корректировка остатка','Внесено задним числом','Начальный остаток','Закупка материалов','Командировка','Топливо','Заправка','Зарплата / аванс','Прочее','Инструмент'],SRV_P=['Начальный остаток на ','Возврат за покупку: ','Доп. задача: ','К запросу: ','Ожидаемый приход: '];
const srvT=s=>{if(window.ARLANG!=='hy'||s==null)return s;s=String(s);const D=window.HY_DICT||{};if(SRV_X.includes(s)&&D[s])return D[s];for(const p of SRV_P)if(s.startsWith(p)&&D[p])return D[p]+s.slice(p.length);return s};
const hu=s=>'<span data-noi18n>'+h(srvT(s))+'</span>';
const puT=x=>window.ARLANG==='hy'&&window.HY_DICT&&window.HY_DICT[x]?window.HY_DICT[x]:x;
// текст отклонения: t — фраза интерфейса (переводится), u — слова человека или ИИ (не переводятся)
const ft=f=>h(f.t)+(f.u?hu(f.u):'');
const mapBtn=f=>f&&f.loc&&f.loc.lat!=null?'<a class="maplink" href="'+mapUrl(f.loc)+'" target="_blank" rel="noopener" data-stop>'+I.pin+'<span>Показать на карте</span></a>':'';
const ms=v=>v?new Date(v).getTime():null;
const MON=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];const WD=['вс','пн','вт','ср','чт','пт','сб'];
const p2=n=>String(n).padStart(2,'0');
const fT=ts=>{if(!ts)return '—';const d=new Date(ts);return d.getDate()+' '+MON[d.getMonth()]+', '+p2(d.getHours())+':'+p2(d.getMinutes())};
const fHM=ts=>{if(!ts)return '—';const d=new Date(ts);return p2(d.getHours())+':'+p2(d.getMinutes())};
const fDay=ts=>{const d=new Date(ts);return WD[d.getDay()]+', '+d.getDate()+' '+MON[d.getMonth()]};
const uMin=()=>window.ARLANG==='hy'?'ր':'м',uHr=()=>window.ARLANG==='hy'?'ժ':'ч';   // короткие «мин» и «ч» на метках карты (по-армянски ր и ժ, а не մ — это метр)
const fDur=m=>{if(m==null||m<0)return '—';const x=Math.round(m/60000);return x<60?x+' мин':Math.floor(x/60)+' ч '+p2(x%60)+' мин'};
const ago=ts=>{const m=Math.round((Date.now()-ts)/60000);if(m<1)return 'только что';if(m<60)return m+' мин назад';const hh=Math.floor(m/60);if(hh<24)return hh+' ч назад';return fT(ts)};
const money=n=>n==null||isNaN(n)?'—':Math.round(n).toLocaleString('ru-RU')+' ֏';
const n1=x=>(Math.round((+x||0)*10)/10).toLocaleString('ru-RU');
const fDist=m=>m==null?'—':m<1000?Math.round(m)+' м':(m/1000).toFixed(1).replace('.',',')+' км';
function distM(a,b){if(!a||!b||a.lat==null||b.lat==null)return null;const R=6371000,t=Math.PI/180;const dLa=(b.lat-a.lat)*t,dLo=(b.lng-a.lng)*t;const x=Math.sin(dLa/2)**2+Math.cos(a.lat*t)*Math.cos(b.lat*t)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
const mapUrl=p=>'https://www.google.com/maps?q='+(+p.lat).toFixed(6)+','+(+p.lng).toFixed(6);
const initials=n=>String(n||'?').split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase();
const dayStart=ts=>{const d=new Date(ts);d.setHours(0,0,0,0);return d.getTime()};
const monthStart=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1).getTime()};
const schedOf=ts=>{const c=S.cfg||{},d=new Date(ts).getDay();if(d===0)return null;return d===6?{s:String(c.sat_start||'10:00'),e:String(c.sat_end||'17:00')}:{s:String(c.work_start||'09:30'),e:String(c.work_end||'18:30')}};
const isOff=id=>{const m=S.staff.find(x=>x.id===id);return !!(m&&m.kind==='office')};
const fieldStaff=()=>S.staff.filter(m=>m.status==='approved'&&m.kind!=='office');
const hmToTs=(day,hm)=>{const p=String(hm||'09:00').split(':').map(Number);return dayStart(day)+((p[0]||0)*60+(p[1]||0))*60000};
const LS={get(k,d){try{const v=localStorage.getItem('arevadm.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('arevadm.'+k,JSON.stringify(v))}catch(e){}}};

/* ---------- состояние ---------- */
const S={session:null,isAdmin:false,loaded:false,view:{name:'a-dash',p:{}},form:{},filter:'active',per:LS.get('per','week'),firmV:LS.get('firmV',''),navOpen:LS.get('navOpen',{}),empF:null,
 cfg:{},staff:[],shifts:[],fuel:[],tickets:[],buys:[],bf:'open',wph:[],places:[],equip:[],alog:[],live:[],liveView:null,tasks:[],taskDate:null,dayEmp:null,dayDate:null,dayPts:{},dayLoading:null,map:null,dayCtx:null,tphotos:{},alerts:[],checks:{},tx:[],track:{},urls:{},imp:null,busy:false};
const tech=id=>S.staff.find(m=>m.id===id);
const approved=()=>S.staff.filter(m=>m.status==='approved');
const kindOk=id=>{if(!S.kindF)return true;const m=S.staff.find(x=>x.id===id);return !!m&&(m.kind==='office'?'office':'field')===S.kindF};
// панель фильтров: у каждой группы своя подпись, чтобы было ясно, что к чему относится
const segOf=(items,cur,act)=>'<div class="seg">'+items.map(x=>'<button class="'+(cur===x[0]?'on':'')+'" data-act="'+act+'" data-v="'+h(x[0])+'">'+x[1]+'</button>').join('')+'</div>';
const chipsOf=(items,cur,act)=>'<div class="filters" style="margin:0">'+items.map(x=>'<button class="'+(cur===x[0]?'on':'')+'" data-act="'+act+'" data-v="'+h(x[0])+'">'+x[1]+'</button>').join('')+'</div>';
const fgrp=(l,x)=>'<div class="fgrp'+(/class="filters"/.test(x)?' wide':'')+'"><span class="fglab">'+l+'</span>'+x+'</div>';
const fbar=g=>'<section class="card tight fbar"><div class="fpanel">'+g.map(x=>fgrp(x[0],x[1])).join('')+'</div></section>';
const kindSeg=()=>segOf([['','Все'],['office','Офис'],['field','Выездные']],S.kindF||'','kindf');
const T=id=>S.tickets.find(t=>t.id===id);
const fuelUnit=m=>m&&m.fuel_type==='gas'?'кг':'л';   // метан считаем в килограммах, бензин, пропан и дизель — в литрах
const FUELT=[['petrol','Бензин, л'],['lpg','Пропан, л'],['gas','Метан, кг'],['diesel','Дизель, л']];
const fuelPrice=m=>+((S.cfg||{})['price_'+((m&&m.fuel_type)||'petrol')])||0;
// ставка в драмах на 100 км: заданная вручную, иначе расход машины × цена топлива
// ставка (֏ за 100 км) для конкретного рабочего дня: если ехал на дополнительной машине — её ставка, иначе ставка сотрудника
const vehOf=id=>id?((S.vehicles||[]).find(v=>v.id===id)||null):null;
const vehRate=(v,m)=>+v.fuel_rate||((+v.norm&&+((S.cfg||{})['price_'+(v.fuel_type||'petrol')]))?Math.round(+v.norm*+((S.cfg||{})['price_'+(v.fuel_type||'petrol')])):0)||fuelRate(m);
const shRate=(m,sh)=>{const v=vehOf(sh.vehicle_id);return v?vehRate(v,m):fuelRate(m)};
// Пробег дня для расчёта топлива. С 07.12.2026: не больше, чем проехала собственная машина по одометру
// (кто ехал пассажиром — своя машина стояла, пробег ему не считается). Отмеченному пассажиру — ноль.
const ODO_CAP_FROM=Date.UTC(2026,11,6,20,0,0);   // 07.12.2026 00:00 по Еревану
// День без показаний одометра (нет утреннего или вечернего, либо вечернее меньше утреннего) с этой даты не считается совсем.
// Пока рабочий день не закрыт, показывается пробег по GPS — предварительно.
/* километры по одометру за вычетом отлучек (топливо — только рабочее время) */
const odoNet=z=>{const k=odoKm(z);return k==null?null:Math.max(0,k-lvShift(z).km)};
const odoMiss=z=>!z.ride_with&&!z.no_car&&z.startAt>=ODO_CAP_FROM&&!!z.endAt&&!(odoKm(z)!=null&&odoKm(z)>=0);
function fuelKm(z){if(z.ride_with||z.no_car)return 0;const g=shiftGps(z);let km=g!=null&&g>=1?g:routeKm(z);if(z.startAt>=ODO_CAP_FROM){if(odoMiss(z))return 0;const k=odoNet(z);if(k!=null&&k>=0&&k<km)km=k}return km}
const odoCut=z=>{if(z.no_car||z.ride_with||z.startAt<ODO_CAP_FROM||odoMiss(z))return 0;const g=shiftGps(z),raw=g!=null&&g>=1?g:routeKm(z),k=odoNet(z);return k!=null&&k>=0&&k<raw?raw-k:0};   // сколько км срезано по одометру
const shKm=z=>fuelKm(z);
// разбивка км по машинам за набор рабочих дней: [{name,km,rate}], и сумма «положено»
function vehSplit(m,shs){const G={};shs.forEach(z=>{const v=vehOf(z.vehicle_id);const k=v?v.id:'-';const g=G[k]||(G[k]={name:v?v.name:(m.car_model||'основная'),km:0,rate:shRate(m,z),main:!v});g.km+=shKm(z)});
 const L=Object.values(G).filter(g=>g.km>0||g.main);const due=L.some(g=>g.rate)?Math.round(L.reduce((a,g)=>a+g.km*g.rate/100,0)):null;return{L,due,multi:L.some(g=>!g.main)}}
const fuelRate=m=>+m.fuel_rate||((+m.norm_approved&&fuelPrice(m))?Math.round(+m.norm_approved*fuelPrice(m)):0);
const office=()=>S.cfg.office_lat!=null?{lat:S.cfg.office_lat,lng:S.cfg.office_lng}:null;

/* ---------- загрузка ---------- */
// Supabase отдаёт не больше 1000 строк за запрос, поэтому читаем частями
async function pages(mk,max){let out=[];for(let i=0;i<(max||100000);i+=1000){const r=await mk().range(i,i+999);if(r.error)return{error:r.error,data:out};const d=r.data||[];out=out.concat(d);if(d.length<1000)break}return{data:out}}
// быстрая постраничная загрузка: по 6 страниц одновременно (последовательная занимала десятки секунд)
async function pagesPar(mk,n){let out=[];for(let i=0;;i+=1000*(n||6)){const rs=await Promise.all(Array.from({length:n||6},(_,k)=>mk().range(i+k*1000,i+k*1000+999)));
 for(const r of rs){if(r.error)return{error:r.error,data:out};const d=r.data||[];out=out.concat(d);if(d.length<1000)return{data:out}}}}
function trkApply(d){const t8=Date.now()-2*864e5;S.trkRaw=(S.trkRaw||[]).filter(p=>ms(p.at)>=t8).concat(d||[]);(d||[]).forEach(p=>{if(p.id>(S.trkMax||0))S.trkMax=p.id});
 S.track={};(S.trkRaw||[]).forEach(p=>{(S.track[p.staff_id]=S.track[p.staff_id]||[]).push({lat:p.lat,lng:p.lng,acc:p.acc,at:ms(p.device_at||p.at),mocked:p.mocked,what:'трек'})});
 Object.values(S.track).forEach(a=>a.sort((x,y)=>x.at-y.at))}
async function loadTrack(trkMin,from8){S.trkLoading=true;try{const r=await pagesPar(()=>{let x=sb.from('track_points').select('id,staff_id,at,device_at,lat,lng,acc,mocked');if(trkMin)x=x.gte('id',trkMin);else x=x.gte('at',from8);return x.order('id')},3);if(!r.error&&!S.trkMax){trkApply(r.data||[]);if(!document.querySelector('#scrim')){const ae=document.activeElement;if(!(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)))render(true)}}}catch(e){}S.trkLoading=false}
// Живое обновление: как только в кассе, запросах или ожидаемых приходах что-то меняется, экран перечитывает данные сам (через 1–2 секунды).
let rtCh=null,rtT=null;
function rtHit(){clearTimeout(rtT);rtT=setTimeout(function go(){if(!S.isAdmin)return;if(S.busy||document.querySelector('#scrim')||document.querySelector('#root input:focus,#root textarea:focus,#root select:focus')){rtT=setTimeout(go,4000);return}load()},1200)}
function rtSub(){if(rtCh)return;try{rtCh=sb.channel('arev-cash-admin');['cash_ledger','cash_requests','cash_expected','cash_backfill_req','appeals'].forEach(t=>rtCh.on('postgres_changes',{event:'*',schema:'public',table:t},rtHit));rtCh.subscribe()}catch(e){rtCh=null}}
function mapShift(x){return {...x,masterId:x.staff_id,startAt:ms(x.start_at),endAt:ms(x.end_at),
   start:{lat:x.start_lat,lng:x.start_lng,acc:x.start_acc,dist:x.start_dist,odo:x.start_odo,photo:x.start_photo,wifi:x.start_wifi_ok},
   end:x.end_at?{lat:x.end_lat,lng:x.end_lng,acc:x.end_acc,dist:x.end_dist,odo:x.end_odo,photo:x.end_photo,wifi:x.end_wifi_ok}:null}}
async function load(){
 const from=new Date(Date.now()-62*864e5).toISOString();const from7=new Date(Date.now()-7*864e5).toISOString();
 const from8=new Date(Date.now()-2*864e5).toISOString();
 // Первая загрузка трека: сначала находим номер первой точки за 2 дня (быстро, по индексу времени) и читаем по номеру.
 // Иначе база на каждую страницу перебирала всю таблицу точек, и вход в админку занимал десятки секунд.
 let trkMin=0;if(!S.trkMax){try{const r0=await sb.from('track_points').select('id').gte('at',from8).order('at').limit(1);if(!r0.error&&r0.data&&r0.data[0])trkMin=r0.data[0].id}catch(e){}}
 const balP=sb.rpc('cash_balance');   // остаток считает сервер — та же цифра, что у кассира
 const q=await Promise.all([
  sb.from('config').select('*').eq('id',1).maybeSingle(),
  pages(()=>sb.from('staff').select('*').order('created_at')),
  pages(()=>sb.from('shifts').select('*').gte('start_at',from).order('start_at',{ascending:false})),
  pages(()=>sb.from('fuel').select('*').gte('at',from).order('at',{ascending:false})),
  pages(()=>sb.from('tickets').select('*').or('created_at.gte.'+from+',status.in.(new,assigned,enroute,onsite,done)').order('created_at',{ascending:false})),
  pages(()=>sb.from('alerts').select('*').gte('at',from).order('at',{ascending:false})),
  pages(()=>sb.from('ai_checks').select('*').order('photo')),
  pages(()=>sb.from('card_tx').select('*').gte('at',from).order('at',{ascending:false})),
  S.trkMax?pagesPar(()=>sb.from('track_points').select('id,staff_id,at,device_at,lat,lng,acc,mocked').gt('id',S.trkMax).order('id')):Promise.resolve({data:[]}),  // первая загрузка трека идёт в фоне (loadTrack), чтобы админка открывалась сразу  // после первой загрузки читаем только новые точки
  pages(()=>sb.from('purchases').select('*').or('created_at.gte.'+from+',status.in.(bought,partial,delivered)').order('created_at',{ascending:false})),
  pages(()=>sb.from('work_photos').select('*').gte('at',from).order('at',{ascending:false})),
  pages(()=>sb.from('places').select('*').order('name')),
  pages(()=>sb.from('tasks').select('*').or('day.gte.'+from.slice(0,10)+',archived_at.is.null').order('day').order('ord').order('created_at')),
  pages(()=>sb.from('talks').select('*').gte('at',from).order('at',{ascending:false})),
  pages(()=>sb.from('talk_ai').select('*').gte('at',from)),
  pages(()=>sb.from('equipment').select('*').order('created_at')),
  pages(()=>sb.from('admin_log').select('*').gte('at',new Date(Date.now()-60*864e5).toISOString()).order('id',{ascending:false}),3000),
  sb.rpc('last_positions'),
  pages(()=>sb.from('cash_ledger').select('*').gte('at',new Date(Date.now()-400*864e5).toISOString()).order('at',{ascending:false}),5000),
  pages(()=>sb.from('cash_requests').select('*').order('created_at',{ascending:false}),2000),
  sb.from('partners').select('*').order('name').limit(3000),
  sb.from('leaves').select('*').order('created_at',{ascending:false}).limit(300),
  sb.from('vehicles').select('*').order('created_at').limit(500),
  sb.from('leads').select('*').order('created_at',{ascending:false}).limit(500)
 ]);
 S.leads=q[23]&&!q[23].error?(q[23].data||[]):null;
 S.vehicles=q[22]&&!q[22].error?(q[22].data||[]):null;
 S.leaves=q[21]&&!q[21].error?(q[21].data||[]):null;
 S.partners=q[20]&&!q[20].error?(q[20].data||[]):null;
 const err=q.slice(0,13).find(r=>r&&r.error);if(err){toast('Ошибка загрузки: '+err.error.message);if(S.loaded)return}  // при сбое связи оставляем прежние данные на экране
 S.cfg=q[0].data||{};S.staff=q[1].data||[];
 S.shifts=(q[2].data||[]).map(mapShift);
 S.fuel=(q[3].data||[]).map(x=>({...x,masterId:x.staff_id,at:ms(x.at),sum:x.amount,loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null}));
 S.tickets=(q[4].data||[]).map(x=>({...x,techId:x.staff_id,createdAt:ms(x.created_at),loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null,
   times:{assigned:ms(x.assigned_at),enroute:ms(x.enroute_at),onsite:ms(x.onsite_at),done:ms(x.done_at),closed:ms(x.closed_at)},
   gps:{enroute:x.enroute_lat!=null?{lat:x.enroute_lat,lng:x.enroute_lng}:null,onsite:x.onsite_lat!=null?{lat:x.onsite_lat,lng:x.onsite_lng,dist:x.onsite_dist}:null,done:x.done_lat!=null?{lat:x.done_lat,lng:x.done_lng,dist:x.done_dist}:null}}));
 S.alerts=(q[5].data||[]).map(x=>({...x,at:ms(x.at)}));
 S.checks={};(q[6].data||[]).forEach(c=>S.checks[c.photo]=c);
 S.tx=(q[7].data||[]).map(x=>({...x,at:ms(x.at)}));
 if(!q[8].error)trkApply(q[8].data||[]);
 S.wph=(q[10].data||[]).map(x=>({...x,masterId:x.staff_id,at:ms(x.taken_at||x.at),sentAt:ms(x.at),offline:!!x.taken_at&&ms(x.at)-ms(x.taken_at)>10*60000,loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null}));
 S.equip=q[15].data||[];S.alog=(q[16].data||[]).map(x=>({...x,at:ms(x.at)}));S.live=(Array.isArray(q[17].data)?q[17].data:[]).map(x=>({...x,at:ms(x.at)}));S.registryMissing=!!(q[15].error||q[17].error);
 S.talks=(q[13].data||[]).map(x=>({...x,masterId:x.staff_id,at:ms(x.at),loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null}));S.talkAi={};(q[14].data||[]).forEach(a=>S.talkAi[a.talk_id]=a);S.talksMissing=!!(q[13].error);
 S.tasks=(q[12].data||[]).map(x=>({...x,masterId:x.staff_id,dAt:ms(x.done_at),loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null}));
 S.places=(q[11].data||[]).filter(x=>x.active!==false&&x.lat!=null);
 sb.from('place_admin').select('*').then(r=>{S.pa={};(r.data||[]).forEach(x=>{S.pa[x.place_id]=x});S.paMissing=!!r.error;if(S.loaded&&/^a-place/.test(S.view.name))render(true)});
 // сохранены без места (с кассы): в маршрутах не участвуют, пока директор или кассир не укажет точку
 S.placesNoLL=(q[11].data||[]).filter(x=>x.lat==null);
 S.dayPts={};
 S.buys=(q[9].data||[]).map(x=>({...x,masterId:x.staff_id,at:ms(x.created_at),dAt:ms(x.delivered_at),lAt:ms(x.left_at),accAt:ms(x.accepted_at),loc:x.lat!=null?{lat:x.lat,lng:x.lng}:null}));
 const ids=S.tickets.map(t=>t.id);S.tphotos={};
 if(ids.length){for(let i=0;i<ids.length;i+=150){const r=await sb.from('ticket_photos').select('*').in('ticket_id',ids.slice(i,i+150));(r.data||[]).forEach(p=>{(S.tphotos[p.ticket_id]=S.tphotos[p.ticket_id]||[]).push({...p,at:ms(p.at)})})}}
 S.cash=(q[18].data||[]).map(x=>({...x,at:ms(x.at),cAt:ms(x.confirmed_at),vAt:ms(x.voided_at)}));S.cashMissing=!!q[18].error;S.reqMissing=!!(q[19]&&q[19].error);S.reqs=S.reqMissing?[]:((q[19]&&q[19].data)||[]).map(x=>({...x,at:ms(x.created_at)}));
 try{const b=await balP;if(!b.error&&b.data!=null)S.cashBalSrv=Number(b.data)}catch(e){}
 S.loaded=true;render(true);rqLoadMsgs();loadExp();loadAppeals();loadTpl();loadBf();rtSub();if(!S.trkMax&&!S.trkLoading)loadTrack(trkMin,from8);
 // раз в день — очистка старых данных по срокам из настроек
 if(LS.get('clean','')!==ymd(Date.now())){LS.set('clean',ymd(Date.now()));ACT.cleanup()}}

/* ---------- фото: подписанные ссылки ---------- */
let pending=new Set(),pendT=null;
function thumb(path,cls){if(!path)return '<span class="tiny muted">нет фото</span>';const u=S.urls[path];const ch=S.checks[path];
 if(!u){pending.add(path);clearTimeout(pendT);pendT=setTimeout(signPending,30)}
 return '<span class="thw"><img class="'+(cls||'thumb')+'" alt="Фото" data-path="'+h(path)+'" '+(u?'src="'+h(u)+'"':'')+' data-act="view">'+(ch?'<span class="aib" title="Проверено ИИ">ИИ</span>':'')+'</span>'}
async function signPending(){const list=[...pending].filter(p=>!S.urls[p]);pending.clear();if(!list.length)return;
 const r=await sb.storage.from('photos').createSignedUrls(list,3600);(r.data||[]).forEach(x=>{if(x.signedUrl)S.urls[x.path]=x.signedUrl});
 document.querySelectorAll('img[data-path]').forEach(im=>{const u=S.urls[im.dataset.path];if(u&&!im.getAttribute('src'))im.src=u});
 document.querySelectorAll('audio[data-apath]').forEach(a=>{const u=S.urls[a.dataset.apath];if(u&&!a.getAttribute('src'))a.src=u})}
function audioEl(path){if(!path)return '';const u=S.urls[path];if(!u){pending.add(path);clearTimeout(pendT);pendT=setTimeout(signPending,30)}return ''+VPB+'<audio hidden preload="none" data-apath="'+h(path)+'" '+(u?'src="'+h(u)+'"':'')+' style="width:100%;max-width:420px"></audio>'}

/* ---------- расчёты и отклонения ---------- */
function routeKm(sh){return sh.ride_with||sh.no_car?0:sh.route_km!=null?+sh.route_km:0}   // пассажиру пробег не считается
const odoKm=sh=>sh.ride_with?null:sh.end&&sh.end.odo!=null&&sh.start.odo!=null?sh.end.odo-sh.start.odo:null;
const normOf=m=>+(m&&m.norm_approved)||+S.cfg.default_norm||9;
function aiOdo(mk){const f=[];const ch=mk&&mk.photo&&S.checks[mk.photo];if(!ch)return f;const r=ch.result||{};if(r.error){f.push({lv:'warn',t:'ИИ не смог проверить фото: файл не открывается'});return f}
 if(r.isDashboard===false)f.push({lv:'bad',t:'ИИ: на фото нет приборной панели'});if(r.isScreen)f.push({lv:'bad',t:'ИИ: похоже на фото экрана или снимка'});
 if(r.odo!=null&&mk.odo!=null&&Math.abs(+r.odo-mk.odo)>2)f.push({lv:'bad',t:'ИИ: на фото '+(+r.odo).toLocaleString('ru-RU')+' км, введено '+mk.odo.toLocaleString('ru-RU')});return f}
function aiRcpt(rec){const f=[];const ch=S.checks[rec.photo];if(!ch)return f;const r=ch.result||{};if(r.error){f.push({lv:'warn',t:'ИИ не смог проверить фото: файл не открывается'});return f}
 if(r.isReceipt===false)f.push({lv:'bad',t:'ИИ: на фото не чек'});if(r.isScreen)f.push({lv:'bad',t:'ИИ: похоже на фото экрана или снимка'});
 if(r.liters!=null&&Math.abs(+r.liters-rec.liters)>0.5)f.push({lv:'bad',t:'ИИ: в чеке '+n1(r.liters)+', введено '+n1(rec.liters)});
 if(r.sum!=null&&rec.sum&&Math.abs(+r.sum-rec.sum)>Math.max(100,rec.sum*0.02))f.push({lv:'warn',t:'ИИ: в чеке сумма '+money(+r.sum)+', введено '+money(rec.sum)});
 if(r.date){const m=String(r.date).match(/(\d{1,2})\D(\d{1,2})\D(\d{2,4})/);if(m){const d=new Date(+(m[3].length===2?'20'+m[3]:m[3]),+m[2]-1,+m[1]).getTime();if(Math.abs(d-dayStart(rec.at))>864e5)f.push({lv:'bad',t:'ИИ: чек от '+r.date+', а заправка внесена '+fDay(rec.at)})}}
 if(r.nonFuel)f.push({lv:'warn',t:'ИИ: в чеке есть не только топливо'});return f}
/* --- маршрут по GPS: километры и стоянки --- */
const whPoint=()=>S.cfg.warehouse_lat!=null?{lat:S.cfg.warehouse_lat,lng:S.cfg.warehouse_lng}:office();
function trackOf(id,a,b,pts){return (pts||S.track[id]||[]).filter(p=>p.at>=a&&p.at<=b&&!p.mocked&&(p.acc==null||p.acc<=100))}
function gpsKm(id,a,b,pts){const p=trackOf(id,a,b,pts);if(p.length<2)return null;let d=0;for(let i=1;i<p.length;i++){const x=distM(p[i-1],p[i]),dt=(p[i].at-p[i-1].at)/1000;if(dt>0&&x/dt<55)d+=x}return d/1000}
const shiftGps=sh=>sh.gps_km!=null?+sh.gps_km:gpsKm(sh.masterId,sh.startAt,sh.endAt||Date.now());
const PLK={client:['Клиент','client'],supplier:['Поставщик','shop'],warehouse:['Склад','office'],other:['Другое','client']};
function placeOf(id,p){const o=office(),w=whPoint();
 const pl=S.places.map(x=>({x,d:distM(p,x)})).filter(r=>r.d<=(+r.x.radius||200)).sort((a,b)=>a.d-b.d)[0];if(pl)return{k:(PLK[pl.x.kind]||PLK.other)[1],t:pl.x.name,place:1};
 if(o&&distM(p,o)<=Math.max(250,+S.cfg.office_radius||150))return{k:'office',t:'Офис'};
 if(w&&distM(p,w)<=250)return{k:'office',t:'Склад'};
 const t=S.tickets.find(t=>t.techId===id&&t.loc&&distM(p,t.loc)<=(+S.cfg.client_radius||200)+100);if(t)return{k:'client',t:'Клиент '+t.num};
 const wf=S.wph.find(x=>x.masterId===id&&x.loc&&distM(p,x.loc)<=250);if(wf)return{k:'client',t:'Объект: '+(wf.object||'фото работ')};
 const b=S.buys.find(b=>b.masterId===id&&b.loc&&distM(p,b.loc)<=250);if(b)return{k:'shop',t:'Закупка: '+b.supplier};
 const r=S.fuel.find(r=>r.masterId===id&&r.loc&&distM(p,r.loc)<=250);if(r)return{k:'fuel',t:'Заправка'};
 return{k:'unknown',t:'Неизвестное место'}}
// стоянка: подряд идущие точки в радиусе 200 м. Телефон не шлёт точки, пока машина стоит,
// поэтому конец стоянки = время следующей точки минус время на дорогу до неё (~40 км/ч).
function stopsOf(id,a,b,pts,minOver){const p=trackOf(id,a,b,pts);const out=[];const minMs=minOver||(+S.cfg.stop_min||20)*60000;let i=0;
 while(i<p.length){const anc=p[i];let j=i;while(j+1<p.length&&distM(anc,p[j+1])<=200)j++;const nx=p[j+1];
  let end,gap=false;if(nx){const d=distM(p[j],nx)||0;end=Math.max(p[j].at,nx.at-d/11*1000);gap=d>3000&&nx.at-p[j].at>minMs}else end=Math.max(p[j].at,Math.min(b,Date.now()));
  if(end-anc.at>=minMs)out.push({at:anc.at,end,dur:end-anc.at,lat:anc.lat,lng:anc.lng,place:placeOf(id,anc),gap});i=j+1}
 return out}
function longStops(sh){const lim=(+S.cfg.long_stop_min||30)*60000;return stopsOf(sh.masterId,sh.startAt,sh.endAt||Date.now()).filter(x=>x.place.k==='unknown'&&x.dur>=lim)}

/* --- закупки --- */
const BST={bought:['Не сдано','c-warn'],partial:['Остаток не сдан','c-warn'],delivered:['Ждёт приёмки','c-info'],accepted:['Принято','c-ok'],cancelled:['Отменено','c-muted']};
const lineTxt=l=>h(l.name)+' — '+n1(l.qty)+(l.unit?' '+h(l.unit):'');
const leftLines=b=>(b.left_lines||[]).filter(l=>+l.qty>0);
const acceptLines=b=>b.dest!=='warehouse'?leftLines(b):(b.lines||[]);
function aiBuy(b){const f=[];const ch=S.checks[b.photo];if(!ch)return f;const r=ch.result||{};if(r.error){f.push({lv:'warn',t:'ИИ не смог проверить фото: файл не открывается'});return f}
 if(r.isReceipt===false)f.push({lv:'bad',t:'ИИ: на фото не чек и не накладная'});if(r.isScreen)f.push({lv:'bad',t:'ИИ: похоже на фото экрана или снимка'});
 if(r.handwritten)f.push({lv:'warn',t:'ИИ: документ написан от руки'});
 if(r.sum!=null&&b.amount&&Math.abs(+r.sum-b.amount)>Math.max(200,b.amount*0.03))f.push({lv:'bad',t:'ИИ: в чеке '+money(+r.sum)+', введено '+money(b.amount)});
 if(r.date){const m=String(r.date).match(/(\d{1,2})\D(\d{1,2})\D(\d{2,4})/);if(m){const d=new Date(+(m[3].length===2?'20'+m[3]:m[3]),+m[2]-1,+m[1]).getTime();if(Math.abs(d-dayStart(b.at))>864e5)f.push({lv:'bad',t:'ИИ: чек от '+r.date+', а закупка внесена '+fDay(b.at)})}}
 if(r.note)f.push({lv:'warn',t:'ИИ: '+r.note});return f}
function buyFlags(b){const c=S.cfg,f=[];if(b.status==='cancelled')return f;const now=Date.now();const maxH=(+c.purchase_max_hours||24)*36e5;const radO=+c.office_radius||150,radC=+c.client_radius||200;const t=b.ticket_id?T(b.ticket_id):null;
 if(b.status==='bought'&&now-b.at>maxH)f.push({lv:'bad',t:(b.dest!=='warehouse'?'Не отмечено на объекте':'Не сдано на склад')+' уже '+fDur(now-b.at)});
 if(b.status==='partial'&&now-(b.dAt||b.at)>maxH)f.push({lv:'bad',t:'Остаток не сдан на склад уже '+fDur(now-(b.dAt||b.at))});
 if(b.delivered_dist!=null&&b.delivered_dist>(b.dest==='ticket'?radC:radO))f.push({lv:'bad',t:(b.dest==='ticket'?'На объекте отмечено в '+fDist(b.delivered_dist)+' от объекта':'Сдача отмечена в '+fDist(b.delivered_dist)+' от склада')});
 if(b.left_dist!=null&&b.left_dist>radO)f.push({lv:'bad',t:'Остаток сдан в '+fDist(b.left_dist)+' от склада'});
 if(t&&t.status==='cancelled')f.push({lv:'bad',t:'Заказ '+t.num+' отменён, а материал записан на него'});
 if(t&&t.rating===1&&/не было/.test(t.review||''))f.push({lv:'bad',t:'Клиент заказа '+t.num+' сказал, что мастера не было'});
 if(b.dest==='site'&&b.delivered_lat!=null){const dl={lat:b.delivered_lat,lng:b.delivered_lng};if(!S.wph.some(w=>w.masterId===b.masterId&&w.loc&&Math.abs(w.at-b.dAt)<864e5&&distM(w.loc,dl)<=300))f.push({lv:'warn',t:'Материал отмечен там, где нет фото работ'})}
 if(b.shortage)f.push({lv:'bad',t:'Недостача при приёмке'+(b.accept_note?': '+b.accept_note:'')});
 if(b.status==='delivered'&&now-(b.lAt||b.dAt||b.at)>864e5)f.push({lv:'warn',t:'Ждёт приёмки больше суток'});
 if(!b.shift_id)f.push({lv:'warn',t:(b.source==='warehouse'?'Взято':'Куплено')+' вне рабочего дня'});
 if(b.source==='warehouse'&&b.loc){const w=whPoint();const d=w?distM(b.loc,w):null;if(d!=null&&d>300)f.push({lv:'bad',t:'Отмечено «со склада», а снято в '+fDist(d)+' от склада'})}
 if(!b.loc)f.push({lv:'warn',t:'Чек без координат'});
 const dup=b.source!=='warehouse'&&b.amount>0&&S.buys.find(x=>x.id!==b.id&&x.source!=='warehouse'&&x.status!=='cancelled'&&x.amount===b.amount&&Math.abs(x.at-b.at)<3*864e5&&String(x.supplier).trim().toLowerCase()===String(b.supplier).trim().toLowerCase());
 if(dup)f.push({lv:'warn',t:'Похожая закупка на ту же сумму '+fDay(dup.at)+(dup.masterId!==b.masterId?' у другого сотрудника':'')});
 if(b.source!=='warehouse')f.push(...aiBuy(b));return f}

function taskFlags(t){const f=[];if(t.status==='cancelled')return f;const pl=S.places.find(p=>p.id===t.place_id);const lim=(pl&&pl.radius)||+S.cfg.client_radius||200;
 if(t.status==='done'&&t.done_dist!=null&&t.done_dist>lim)f.push({lv:'bad',t:'Задача «'+t.title+'» отмечена в '+fDist(t.done_dist)+' от места'});
 if(t.status==='new'&&(t.due?ymdTs(t.due):(t.place_id||t.lat!=null)?ymdTs(t.day):1e15)+864e5<=Date.now())f.push({lv:'warn',t:'Задача «'+t.title+'» не выполнена'});return f}
function shiftFlags(sh){const f0=shiftFlags0(sh);if(!sh.no_car)return f0;return [{lv:'warn',t:'Не на машине — день отметил директор'}].concat(f0.filter(q=>/Опоздание|Ушёл раньше/.test(q.t)))}
function shiftFlags0(sh){const c=S.cfg;const f=[];const s=sh.start,e=sh.end;const g=+c.grace_min||0;const rad=+c.office_radius||150;
 const off=isOff(sh.masterId),sc=schedOf(sh.startAt);const late=sc?Math.round((sh.startAt-hmToTs(sh.startAt,sc.s))/60000):0;if(sc&&late>g)f.push({lv:'warn',t:'Опоздание '+fDur(late*60000)});
 if(s.dist!=null&&s.dist>rad)f.push({lv:'bad',t:'Приход отмечен в '+fDist(s.dist)+' от офиса'});else if(s.lat==null)f.push({lv:'warn',t:'Приход без координат'});
 if(c.office_wifi&&s.wifi===false)f.push({lv:'warn',t:'При приходе телефон не видел офисный Wi-Fi'});
 const prev=S.shifts.filter(x=>x.masterId===sh.masterId&&x.endAt&&x.endAt<=sh.startAt).sort((a,b)=>b.endAt-a.endAt)[0];
 if(prev&&prev.end&&s.odo!=null&&prev.end.odo!=null&&s.odo<prev.end.odo)f.push({lv:'bad',t:'Утром одометр меньше, чем был '+fDay(prev.endAt)+' вечером ('+(s.odo-prev.end.odo)+' км)'});
 f.push(...aiOdo(s));
 if(sh.endAt){const sc2=schedOf(sh.endAt);const early=sc2?Math.round((hmToTs(sh.endAt,sc2.e)-sh.endAt)/60000):0;if(sc2&&early>g)f.push({lv:'warn',t:'Ушёл раньше на '+fDur(early*60000)});
  if(e.dist!=null&&e.dist>rad)f.push({lv:'warn',t:'Рабочий день закончен не в офисе: '+fDist(e.dist)+' от офиса (место — на карте маршрута, метка «К»)'});
  if(c.office_wifi&&e.wifi===false)f.push({lv:'warn',t:'При уходе телефон не видел офисный Wi-Fi'});
  const ok=off?null:odoKm(sh),rk=off?0:routeKm(sh),gk=off?null:shiftGps(sh);/* сравнение с заказами — только если в этот день заказы были: сейчас заказы не ведутся, и без этого условия любой пробег считался серьёзным отклонением */
  if(rk>0&&ok!=null&&ok>rk*1.3+10)f.push({lv:'bad',t:'Пробег за рабочий день '+ok+' км, по заказам '+n1(rk)+' км'});
  if(ok!=null&&gk!=null&&gk>=1&&ok>gk*1.25+10)f.push({lv:'bad',t:'По одометру '+ok+' км, а по GPS '+n1(gk)+' км'});
  if(rk>0&&gk!=null&&gk>rk*1.5+15&&!(ok!=null&&ok>rk*1.3+10))f.push({lv:'warn',t:'По GPS '+n1(gk)+' км, по заказам '+n1(rk)+' км'});
  if(!off&&sh.endAt-sh.startAt>3*36e5&&!S.wph.some(w=>w.masterId===sh.masterId&&w.at>=sh.startAt&&w.at<=sh.endAt)&&!Object.values(S.tphotos).some(a=>a.some(p=>p.staff_id===sh.masterId&&p.at>=sh.startAt&&p.at<=sh.endAt)))f.push({lv:'warn',t:'За рабочий день нет фото работ'});
  f.push(...aiOdo(e));
 }else if(dayStart(sh.startAt)<dayStart(Date.now()))f.push({lv:'warn',t:'Рабочий день не закрыт'});
 const tk=S.tickets.filter(t=>t.techId===sh.masterId&&t.times.enroute>=sh.startAt&&t.times.enroute<=(sh.endAt||Date.now())).sort((a,b)=>a.times.enroute-b.times.enroute);
 for(let i=1;i<tk.length;i++){const d=tk[i-1].times.done;if(d&&tk[i].times.enroute-d>(+c.max_idle_min||120)*60000)f.push({lv:'warn',t:'Пауза '+fDur(tk[i].times.enroute-d)+' между заказами '+tk[i-1].num+' и '+tk[i].num})}
 const tr=(S.track[sh.masterId]||[]).filter(p=>p.at>=sh.startAt&&p.at<=(sh.endAt||Date.now()));
 if(!off)longStops(sh).forEach(x=>f.push({lv:x.dur>=90*60000?'bad':'warn',t:'Стоянка '+fDur(x.dur)+' в неизвестном месте ('+fHM(x.at)+'–'+fHM(x.end)+')'+(x.gap?', возможно, пропал сигнал':''),loc:{lat:x.lat,lng:x.lng}}));
  if(!off&&tr.length>=3&&sh.startAt>Date.now()-7*864e5){const ts=tr.map(p=>p.at).sort((a,b)=>a-b);ts.unshift(sh.startAt);ts.push(sh.endAt||Date.now());let tot=0,big=0,b0=0,b1=0;
   for(let i=1;i<ts.length;i++){const g=ts[i]-ts[i-1];if(g>=25*60000){tot+=g;if(g>big){big=g;b0=ts[i-1];b1=ts[i]}}}
   if(tot)f.push({lv:tot>=60*60000?'bad':'warn',t:'Маршрут не записывался '+fDur(tot)+' ('+fHM(b0)+'–'+fHM(b1)+'): не было связи, GPS или приложение было закрыто'})}
  if(!off&&tr.length>=3&&sh.startAt>Date.now()-7*864e5){const q=tr.slice().sort((a,b)=>a.at-b.at);let sp=0;
   for(let i=1;i<q.length;i++){const g=q[i].at-q[i-1].at;if(g>=5*60000&&g<25*60000&&distM(q[i-1],q[i])>=500)sp+=g}
   if(sp>=30*60000)f.push({lv:'warn',t:'Маршрут писался редко (раз в 5–10 минут) в течение '+fDur(sp)+': слабый интернет или приложение на телефоне было закрыто'})}
  if(!off&&sh.endAt&&sh.endAt-sh.startAt>2*36e5&&tr.length<3&&S.shifts.length)f.push({lv:'warn',t:'Маршрут рабочего дня почти не записан (нет разрешения «всегда» или выключен GPS)'});
 return f}
const cardOf=m=>String((m&&m.card_last4)||'').replace(/\D/g,'');
function txOf(id){const c=cardOf(tech(id));if(!c)return [];return S.tx.filter(x=>String(x.card||'').replace(/\D/g,'').endsWith(c))}
const txRange=()=>{if(!S.tx.length)return null;let a=Infinity,b=0;S.tx.forEach(x=>{if(x.at<a)a=x.at;if(x.at>b)b=x.at});return{from:dayStart(a),to:dayStart(b)+864e5}};
const covered=at=>{const r=txRange();return r&&at>=r.from&&at<r.to};
const inShiftAt=(id,at)=>S.shifts.some(s=>s.masterId===id&&at>=s.startAt-30*60000&&at<=(s.endAt||Date.now())+30*60000);
const matchTx=r=>txOf(r.masterId).filter(x=>Math.abs(x.at-r.at)<3*36e5).sort((a,b)=>Math.abs(a.at-r.at)-Math.abs(b.at-r.at))[0]||null;
const matchRec=(tx,id)=>S.fuel.filter(r=>r.masterId===id&&Math.abs(r.at-tx.at)<3*36e5).sort((a,b)=>Math.abs(a.at-tx.at)-Math.abs(b.at-tx.at))[0]||null;
const NONFUEL=/кофе|напит|вода|сигар|табак|магаз|товар|шоколад|снек|мойк|масло мотор|омывай|coffee|shop|market|wash/i;
function txFlags(tx,id){const f=[];const m=tech(id);const rec=matchRec(tx,id);
 if(!rec)f.push({lv:'bad',t:'Заправка по карте не внесена в приложение'});else if(Math.abs(rec.liters-tx.liters)>0.5)f.push({lv:'bad',t:'По выписке '+n1(tx.liters)+', в приложении '+n1(rec.liters)+' '+fuelUnit(m)});
 if(!inShiftAt(id,tx.at))f.push({lv:'bad',t:'Заправка по карте вне рабочего дня'+([0,6].includes(new Date(tx.at).getDay())?' (выходной)':'')});
 if(m&&m.tank&&tx.liters>m.tank*1.05)f.push({lv:'bad',t:'По карте '+n1(tx.liters)+' '+fuelUnit(m)+', а бак '+m.tank});
 if(tx.product&&NONFUEL.test(tx.product))f.push({lv:'bad',t:'По топливной карте куплено: '+tx.product});return f}
function fuelFlags(r){const m=tech(r.masterId);const f=[];
 if(m&&m.tank&&r.liters>m.tank*1.05)f.push({lv:'bad',t:'Залито '+n1(r.liters)+' '+fuelUnit(m)+', а бак '+m.tank});
 if(!inShiftAt(r.masterId,r.at))f.push({lv:'warn',t:'Заправка вне рабочего дня'});
 if(!r.loc)f.push({lv:'warn',t:'Чек без координат'});
 if(cardOf(m)&&covered(r.at)){const tx=matchTx(r);if(!tx)f.push({lv:'warn',t:'Нет в выписке по карте'});else if(Math.abs(tx.liters-r.liters)>0.5)f.push({lv:'bad',t:'По выписке '+n1(tx.liters)+', в приложении '+n1(r.liters)+' '+fuelUnit(m)})}
 f.push(...aiRcpt(r));return f}
function fuelBal(id,from){const m=tech(id);const norm=normOf(m);const sh=S.shifts.filter(s=>s.masterId===id&&s.startAt>=from);
 const rk=sh.reduce((a,s)=>a+routeKm(s),0);const ok=sh.reduce((a,s)=>{const k=odoKm(s);return a+(k>0?k:0)},0);
 const tx=txOf(id).filter(x=>x.at>=from);const useTx=tx.length>0;const fl=S.fuel.filter(r=>r.masterId===id&&r.at>=from&&!(useTx&&covered(r.at)));
 const filled=tx.reduce((a,x)=>a+(+x.liters||0),0)+fl.reduce((a,r)=>a+(+r.liters||0),0);const sum=tx.reduce((a,x)=>a+(+x.amount||0),0)+fl.reduce((a,r)=>a+(+r.sum||0),0);
 const gk=sh.reduce((a,s)=>{const g=shiftGps(s);return a+(g>0?g:0)},0);const base=sh.reduce((a,s)=>a+fuelKm(s),0),cut=sh.reduce((a,s)=>a+odoCut(s),0),miss=sh.filter(odoMiss).length;
 const ord=S.shifts.filter(s=>s.masterId===id).sort((a,b)=>a.startAt-b.startAt);let off=0;for(let i=1;i<ord.length;i++){const cu=ord[i];let pv=null;for(let j=i-1;j>=0;j--)if((ord[j].vehicle_id||null)===(cu.vehicle_id||null)){pv=ord[j];break}if(pv&&cu.startAt>=from&&pv.end&&pv.end.odo!=null&&cu.start.odo!=null&&cu.start.odo>pv.end.odo)off+=cu.start.odo-pv.end.odo}
 const allowed=base*norm/100;const over=filled-allowed;return{gk,base,cut,miss,off,fact:ok>0?filled/ok*100:null,rk,ok,allowed,filled,sum,over,bad:over>Math.max(5,allowed*0.2),norm,days:sh.length,unit:fuelUnit(m),src:useTx?'выписка':'приложение',normOk:!!(m&&m.norm_approved)}}
function ticketFlags(t){const f=[];const c=S.cfg;const g=t.gps,tm=t.times;const rad=+c.client_radius||200;
 if(g.onsite&&g.onsite.dist!=null&&g.onsite.dist>rad)f.push({lv:'bad',t:'«На месте» отмечено в '+fDist(g.onsite.dist)+' от объекта'});
 if(g.done&&g.done.dist!=null&&g.done.dist>rad)f.push({lv:'bad',t:'Работа завершена в '+fDist(g.done.dist)+' от объекта'});
 if(tm.enroute&&tm.onsite&&tm.onsite-tm.enroute>90*60000)f.push({lv:'warn',t:'Дорога заняла '+fDur(tm.onsite-tm.enroute)});
 if(tm.onsite&&tm.done&&tm.done-tm.onsite<10*60000)f.push({lv:'warn',t:'На объекте всего '+fDur(tm.done-tm.onsite)});
 if(t.price&&t.est_max&&t.price>t.est_max*1.2)f.push({lv:'warn',t:'Цена выше оценки на '+Math.round((t.price/t.est_max-1)*100)+'%'});
 if((t.refusals||[]).length>=2)f.push({lv:'warn',t:'От заказа отказались '+t.refusals.length+' раза'});
 if(t.rating&&t.rating<=3)f.push({lv:'warn',t:'Низкая оценка клиента: '+t.rating+' из 5'});
 if(t.status==='done'&&tm.done&&Date.now()-tm.done>2*864e5)f.push({lv:'warn',t:'Визит не подтверждён клиентом больше 2 дней'});return f}
function marksOf(id){const out=[];const add=(p,at,what)=>{if(p&&p.lat!=null&&at)out.push({lat:p.lat,lng:p.lng,at,what})};
 S.shifts.filter(s=>s.masterId===id).forEach(s=>{add(s.start,s.startAt,'приход');if(s.endAt)add(s.end,s.endAt,'уход')});
 S.fuel.filter(r=>r.masterId===id).forEach(r=>add(r.loc,r.at,'заправка'));
 S.buys.filter(b=>b.masterId===id).forEach(b=>{add(b.loc,b.at,'закупка');if(b.delivered_lat!=null)add({lat:b.delivered_lat,lng:b.delivered_lng},b.dAt,'сдача закупки');if(b.left_lat!=null)add({lat:b.left_lat,lng:b.left_lng},b.lAt,'сдача остатка')});
 S.tickets.filter(t=>t.techId===id).forEach(t=>{add(t.gps.enroute,t.times.enroute,'выезд '+t.num);add(t.gps.onsite,t.times.onsite,'на месте '+t.num);add(t.gps.done,t.times.done,'завершение '+t.num)});
 return out.concat(S.track[id]||[]).sort((a,b)=>a.at-b.at)}
function teleports(id){const ms_=marksOf(id);const out=[];for(let i=1;i<ms_.length;i++){const a=ms_[i-1],b=ms_[i];const dt=(b.at-a.at)/36e5;if(dt<=0||dt>8)continue;const d=distM(a,b)/1000;if(d>3&&d/dt>130)out.push({lv:'bad',t:'Невозможное перемещение: '+n1(d)+' км за '+fDur(b.at-a.at)+' ('+a.what+' → '+b.what+')',at:b.at,loc:b.lat!=null?{lat:b.lat,lng:b.lng}:null})}return out}
function todayStatus(m){const now=Date.now(),t0=dayStart(now),c=S.cfg;const sh=S.shifts.filter(s=>s.masterId===m.id&&s.startAt>=t0).sort((a,b)=>a.startAt-b.startAt)[0];
 const sc=schedOf(now);const wk=!sc;const due=!!sc&&now>hmToTs(now,sc.s)+(+c.grace_min||0)*60000;
 if(!sh){if(wk)return{code:'off',label:'Выходной',chip:'c-muted',flags:[]};return due?{code:'absent',label:'Не отметился',chip:'c-bad',flags:[{lv:'bad',t:'Нет отметки о приходе'}]}:{code:'notyet',label:'Ещё не пришёл',chip:'c-muted',flags:[]}}
 const fl=shiftFlags(sh);return sh.endAt?{code:'done',label:'Ушёл',chip:'c-muted',sh,flags:fl}:{code:'on',label:'На работе',chip:'c-ok',sh,flags:fl}}
const nowDoing=m=>{const t=S.tickets.find(x=>x.techId===m.id&&['enroute','onsite'].includes(x.status))||S.tickets.find(x=>x.techId===m.id&&x.status==='assigned');return t?ST[t.status][0]+' · '+t.num:''};
function allIssues(from){const out=[];const t0=dayStart(Date.now());
 S.alerts.filter(a=>a.at>=from).forEach(a=>out.push({lv:a.level,t:a.message,who:a.staff_id,at:a.at,kind:a.kind==='mock'?'Подмена GPS':a.kind==='device'?'Чужой телефон':'Сервер',go:['a-emp',a.staff_id]}));
 (S.reqs||[]).filter(r=>r.status==='forwarded').forEach(r=>out.push({lv:'warn',t:'Запрос денег '+money(r.amount_asked)+' ждёт решения: '+(r.requester_name||'')+', '+(r.purpose||''),who:r.requester_id,at:ms(r.created_at),kind:'Запрос денег',go:['a-req','']}));
 try{ridePairs(Math.max(from,Date.now()-45*864e5)).open.forEach(x=>out.push({lv:'warn',t:'Ехали на одной машине, пробег посчитан обоим: '+((tech(x.a.masterId)||{}).name||'')+' + '+((tech(x.b.masterId)||{}).name||''),who:x.a.masterId,at:x.a.startAt,kind:'Топливо',go:['a-fuel','']}))}catch(e){}
 cashLate().forEach(x=>out.push({lv:'warn',t:'Выдача '+money(x.amount)+' не подтверждена: '+ago(x.at),who:x.staff_id,at:x.at,kind:'Касса',go:['a-cash','']}));
 if(S.cash&&S.cash.length&&cashBal()<0)out.push({lv:'warn',t:'Остаток кассы отрицательный: '+money(cashBal()),who:null,at:Date.now(),kind:'Касса',go:['a-cash','']});
 approved().forEach(m=>{const st=todayStatus(m);if(st.code==='absent')out.push({lv:'bad',t:'Нет отметки о приходе',who:m.id,at:hmToTs(t0,(schedOf(t0)||{s:S.cfg.work_start}).s),kind:'Рабочий день',go:['a-emp',m.id]});
  teleports(m.id).filter(x=>x.at>=from).forEach(x=>out.push({lv:'bad',t:x.t,loc:x.loc,who:m.id,at:x.at,kind:'GPS',go:['a-emp',m.id]}));
  txOf(m.id).filter(x=>x.at>=from).forEach(x=>txFlags(x,m.id).forEach(f=>out.push({lv:f.lv,t:f.t,who:m.id,at:x.at,kind:'Выписка по карте',go:['a-fuel','']})));
  if(m.norm_claimed&&+m.norm_claimed!==+m.norm_approved)out.push({lv:'warn',t:'Расход машины ждёт утверждения: '+n1(m.norm_claimed),who:m.id,at:ms(m.created_at),kind:'Профиль',go:['a-emp',m.id]})});
 S.shifts.filter(s=>s.startAt>=from).forEach(s=>shiftFlags(s).forEach(f=>out.push({lv:f.lv,t:f.t,u:f.u,loc:f.loc,who:s.masterId,at:s.startAt,kind:'Рабочий день',go:['a-emp',s.masterId]})));
 S.fuel.filter(r=>r.at>=from).forEach(r=>fuelFlags(r).forEach(f=>out.push({lv:f.lv,t:f.t,who:r.masterId,at:r.at,kind:'Заправка',go:['a-fuel','']})));
 (S.talks||[]).filter(t=>t.at>=from).forEach(t=>talkFlags(t).forEach(f=>out.push({lv:f.lv,t:f.t,u:(f.u||'')+' ('+(t.object||'')+')',who:t.masterId,at:t.at,kind:'Разговор',go:['a-talks','']})));
 S.tasks.filter(t=>ymdTs(t.day)>=dayStart(from)).forEach(t=>taskFlags(t).forEach(f=>out.push({lv:f.lv,t:f.t,who:t.masterId,at:t.dAt||ymdTs(t.day)+18*36e5,kind:'Задача',go:['a-tasks','']})));
 S.buys.filter(b=>b.at>=from||['bought','partial','delivered'].includes(b.status)).forEach(b=>buyFlags(b).forEach(f=>out.push({lv:f.lv,t:f.t+' ('+b.supplier+', '+money(b.amount)+')',who:b.masterId,at:b.at,kind:'Закупка',go:['a-buys','']})));
 S.tickets.filter(t=>(t.createdAt>=from||(t.times.done>=from))&&t.status!=='cancelled').forEach(t=>ticketFlags(t).forEach(f=>out.push({lv:f.lv,t:f.t,who:t.techId,at:t.times.done||t.times.onsite||t.createdAt,kind:'Заказ '+t.num,go:['a-order',t.id]})));
 const seen={};return out.filter(x=>{const k=x.who+'|'+x.t+'|'+dayStart(x.at);return seen[k]?false:(seen[k]=1)}).sort((a,b)=>((a.lv==='bad'?0:1)-(b.lv==='bad'?0:1))||(b.at-a.at))}
const todayIssues=()=>approved().filter(m=>todayStatus(m).flags.length).length;

/* ---------- общий интерфейс ---------- */
const xline=(t,sub,r)=>'<div class="row between" style="padding:8px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><div style="min-width:0"><b>'+t+'</b>'+(sub?'<div class="tiny muted">'+sub+'</div>':'')+'</div><div class="hamt">'+r+'</div></div>';
const kgridX=(grp,items,cls)=>{const cur=S.kx&&S.kx.indexOf(grp+':')===0?S.kx.slice(grp.length+1):null;let s='<div class="kgrid'+(cls?' '+cls:'')+'">'+items.map(it=>'<button class="kpi go exptile'+(it.alert?' alert':'')+(cur===it.key?' on':'')+'" data-act="kx" data-v="'+h(grp+':'+it.key)+'"><b class="num">'+it.v+'</b><span>'+it.l+'</span><i class="kmore">'+(cur===it.key?'Скрыть':'Подробнее')+' <em data-noi18n>'+(cur===it.key?'▴':'▾')+'</em></i></button>').join('')+'</div>';const it=items.find(x=>x.key===cur);if(it){const b=it.body();s+='<section class="card" style="margin-top:-4px">'+(b||'<div class="empty">Записей нет.</div>')+'</section>'}return s};
const byWho=(L,nm,amt,col,item)=>{const m={};L.forEach(x=>{const k=String(srvT(nm(x)||'—'));const g=(m[k]=m[k]||{n:0,s:0,L:[]});g.n++;g.s+=(+amt(x)||0);g.L.push(x)});
 return Object.keys(m).sort((p,q)=>m[q].s-m[p].s).map(k=>{const line=xline('<span data-noi18n>'+h(k)+'</span>','<span data-noi18n>'+m[k].n+(item?' ▾':'')+'</span>',col?'<span style="color:var(--'+col+')">−'+money(m[k].s)+'</span>':money(m[k].s));
  return item?'<details class="bwd"><summary>'+line+'</summary><div class="bwl">'+m[k].L.map(item).join('')+'</div></details>':line}).join('')};
const kpiF=(k,v,l,alert)=>'<button class="kpi go exptile'+(alert?' alert':'')+((S.rqF||'wait')===k?' on':'')+'" data-act="rqf" data-v="'+k+'"><b class="num">'+v+'</b><span>'+l+'</span></button>';
const kpi=(v,l,alert,go)=>go?'<button class="kpi go'+(alert?' alert':'')+'" data-act="kgo" data-v="'+h(go)+'"><b class="num">'+v+'</b><span>'+l+'</span><i class="kmore">Открыть <em data-noi18n>→</em></i></button>':'<button class="kpi go'+(alert?' alert':'')+'" data-act="kjump"><b class="num">'+v+'</b><span>'+l+'</span><i class="kmore">Показать <em data-noi18n>↓</em></i></button>';
// плитка-фильтр: нажали — список ниже показывает только это
const kpiFl=(v,l,alert,act,val,on)=>'<button class="kpi go exptile'+(alert?' alert':'')+(on?' on':'')+'" data-act="'+act+'" data-v="'+h(val)+'"><b class="num">'+v+'</b><span>'+l+'</span><i class="kmore">'+(on?'Показать всех':'Показать')+' <em data-noi18n>'+(on?'×':'↓')+'</em></i></button>';
const chip=st=>{const s=ST[st]||ST.new;return '<span class="chip '+s[1]+'">'+s[0]+'</span>'};
const back=(l,to)=>'<button class="btn ghost sm" style="align-self:flex-start" data-act="nav" data-v="'+to+'">'+I.back+h(l)+'</button>';
function firmSwitch(){const v=S.firmV==='ae'||S.firmV==='eb'?S.firmV:'';document.documentElement.dataset.firm=v;const b=(k,inner,lab)=>'<button class="fsw'+(v===k?' on':'')+'" data-act="firmv" data-v="'+k+'" aria-label="'+lab+'" aria-pressed="'+(v===k)+'">'+inner+'</button>';
 return '<div class="fswrow" role="group" aria-label="Фирма">'+b('','<span>Все</span>','Все фирмы')+b('ae','<img src="icons/firm-ae.png" alt="Arev Energy">','Arev Energy')+b('eb','<img src="icons/firm-eb.png" alt="EnergoBuild">','EnergoBuild')+'</div>'}
const atop=(t,r)=>'<div class="atop"><h1>'+t+'</h1>'+(r||'')+'</div>';
function geoChip(mk,ref){if(!mk||mk.lat==null)return '<span class="chip c-warn">без координат</span>';const r=ref==='office'?(+S.cfg.office_radius||150):(+S.cfg.client_radius||200);
 if(mk.dist==null)return '<a class="chip c-muted" href="'+mapUrl(mk)+'" target="_blank" rel="noopener">на карте</a>';
 return '<a class="chip '+(mk.dist>r?'c-bad':'c-ok')+'" href="'+mapUrl(mk)+'" target="_blank" rel="noopener">'+fDist(mk.dist)+(ref==='office'?' от офиса':'')+'</a>'}
const flagCell=fl=>fl.length?fl.map(f=>'<span style="color:'+(f.lv==='bad'?'var(--bad)':'var(--warn)')+'">'+ft(f)+'</span>').join('<br>'):'<span class="okv">нет</span>';
function issueGroups(a){if(!a.length)return '<div class="empty" style="padding:18px"><p>Отклонений нет.</p></div>';const g={};a.forEach(i=>{const k=i.who||'-';const x=g[k]||(g[k]={who:k,bad:0,warn:0,kinds:{},last:0});x[i.lv==='bad'?'bad':'warn']++;x.kinds[i.kind]=(x.kinds[i.kind]||0)+1;x.last=Math.max(x.last,i.at||0)});
 return '<div class="igr">'+Object.values(g).sort((x,y)=>y.bad-x.bad||(y.bad+y.warn)-(x.bad+x.warn)).map(x=>{const m=tech(x.who);return '<button class="igc" data-act="'+(m?'ago':'kgo')+'" data-v="'+(m?'a-emp':'a-issues')+'" data-id="'+h(m?x.who:'')+'"><div class="row between"><b data-noi18n>'+h(m?m.name:'—')+'</b><span class="row" style="gap:6px">'+(x.bad?'<span class="chip c-bad" data-noi18n>'+x.bad+'</span>':'')+(x.warn?'<span class="chip c-warn" data-noi18n>'+x.warn+'</span>':'')+'</span></div>'+Object.keys(x.kinds).sort((p,q)=>x.kinds[q]-x.kinds[p]).slice(0,4).map(k=>'<div class="row between small"><span>'+h(k)+'</span><b data-noi18n>'+x.kinds[k]+'</b></div>').join('')+'</button>'}).join('')+'</div>'}
function issueList(a){if(!a.length)return '<div class="empty" style="padding:18px"><p>Отклонений нет.</p></div>';
 return '<div class="ilist">'+a.map(i=>{const m=tech(i.who);return '<button class="irow" data-act="ago" data-v="'+i.go[0]+'" data-id="'+h(i.go[1]||'')+'"><span class="sev '+(i.lv==='bad'?'bad':'warn')+'"></span><span class="grow"><b>'+ft(i)+'</b><span class="tiny muted" style="display:block">'+h(m?m.name:'—')+' · '+h(i.kind)+' · '+fDay(i.at)+'</span></span></button>'}).join('')+'</div>'}
const PERS=[['today','Сегодня'],['week','7 дней'],['month','Месяц']];
const perFrom=p=>{const t0=dayStart(Date.now());return p==='today'?t0:p==='week'?t0-6*864e5:monthStart()};
const perSeg=()=>'<div class="seg">'+PERS.map(x=>'<button class="'+(S.per===x[0]?'on':'')+'" data-act="per" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>';
const empSel=()=>'<select class="inp" id="f-emp" data-act="emp" style="width:100%;padding:9px 12px;font-size:14px"><option value="">Все сотрудники</option>'+approved().map(m=>'<option value="'+h(m.id)+'"'+(S.empF===m.id?' selected':'')+'>'+h(m.name)+'</option>').join('')+'</select>';
const officeWarn=()=>office()?'':'<div class="flag warn">'+I.alert+'<span>Не задана точка офиса. Откройте «Настройки» и укажите координаты, иначе приход и уход не проверяются.</span><button class="btn primary sm" style="flex:none" data-act="nav" data-v="a-settings">Открыть настройки</button></div>';

const NIC={'a-dash':'home','a-cash':'cash','a-req':'req','a-debts':'debt','a-fuel':'fuel','a-buys':'cart','a-places':'obj','a-tasks':'task','a-leads':'ord','a-photos':'photo','a-partners':'prt','a-live':'map','a-day':'bus','a-shifts':'day','a-leaves':'leave','a-appeals':'talk','a-talks':'mic','a-staff':'team','a-report':'cal','a-log':'log','a-settings':'set'};
const NGI={'Деньги':'bank','Работа':'panel','Команда':'team','Прочее':'set'};
const nic=(k,sz,n)=>'<span class="nicw"><img class="nic" src="icons/s/'+k+'.png" alt="" width="'+(sz||30)+'" height="'+(sz||30)+'">'+(n?'<i class="nbadge" data-noi18n>'+n+'</i>':'')+'</span>';
const NGR=[['',['a-dash']],['Деньги',['a-cash','a-req','a-debts','a-fuel','a-buys']],['Работа',['a-places','a-tasks','a-leads','a-photos','a-partners']],['Команда',['a-live','a-day','a-shifts','a-leaves','a-appeals','a-talks','a-staff']],['Прочее',['a-report','a-log','a-settings']]];
const ANAV=[['a-dash','Сводка','chart'],['a-live','Где все сейчас','map'],['a-report','Отчёт','chart'],['a-day','Маршрут дня','route'],['a-tasks','Задачи','check'],['a-photos','Фото работ','camera'],['a-talks','Разговоры','mic'],['a-buys','Закупки','box'],['a-cash','Касса','cash'],['a-partners','Партнёры','team'],['a-debts','Долги','book'],['a-leads','Заявки','alert'],['a-req','Запросы денег','cash'],['a-appeals','Обращения','alert'],['a-places','Объекты','pin'],['a-fuel','Топливо','fuel'],['a-shifts','Рабочие дни','clock'],['a-leaves','Отпросились','clock'],['a-staff','Сотрудники','team'],['a-log','Журнал','book'],['a-settings','Настройки','cog']];
function shell(body){const n=S.view.name;const cur={'a-issues':'a-dash','a-emp':'a-staff','a-place':'a-places','a-order':'a-orders','a-new':'a-orders'}[n]||n;
 const cnt={'a-leads':(S.leads||[]).filter(x=>x.stage==='new'||x.stage==='fix'||x.stage==='confirm'||x.stage==='bank').length,'a-leaves':(S.leaves||[]).filter(x=>x.status==='pending').length,'a-appeals':apWait().length,'a-staff':S.staff.filter(m=>m.status==='pending').length,'a-req':(S.reqs||[]).filter(r=>r.status==='forwarded'||r.status==='waiting').length+bfWait().length,'a-orders':S.tickets.filter(t=>t.status==='new').length,'a-dash':todayIssues(),'a-tasks':S.tasks.filter(t=>!t.archived_at&&t.disc_status==='open'&&(t.status==='new'||t.status==='report')).length,'a-buys':S.buys.filter(b=>['bought','partial','delivered'].includes(b.status)&&buyFlags(b).some(f=>f.lv==='bad')||b.status==='delivered').length};
 const MN=[['a-dash','Сводка','chart'],['a-req','Запросы','cash'],['a-tasks','Задачи','check','Առաջադր․'],['a-cash','Касса','cash']];const inMN=MN.some(x=>x[0]===cur);
 const title=(ANAV.find(x=>x[0]===cur)||['','Arev Admin'])[1];
 const top='<header class="mtop"><button data-act="nav" data-v="a-dash" aria-label="На главную" style="border:0;background:none;padding:0;display:flex;cursor:pointer"><span class="sunmark" aria-hidden="true"></span></button><b class="grow">'+h(title)+'</b>'+(installable()?'<button class="mtbtn" data-act="install">Установить</button>':'')+'<button class="mtbtn ic" data-act="reload" aria-label="Обновить данные">'+I.refresh+'</button><button class="mtbtn ic" data-act="nav" data-v="a-settings" aria-label="Настройки">'+I.cog+'</button></header>';
 const bot='<nav class="mnav" aria-label="Разделы">'+MN.map(i=>'<button class="'+(cur===i[0]?'on':'')+'" data-act="nav" data-v="'+i[0]+'">'+I[i[2]]+(i[3]&&window.ARLANG==='hy'?'<span data-noi18n>'+i[3]+'</span>':'<span>'+i[1]+'</span>')+(cnt[i[0]]?'<i>'+cnt[i[0]]+'</i>':'')+'</button>').join('')+'<button class="'+(!inMN?'on':'')+'" data-act="more">'+I.more+'<span>Ещё</span>'+(ANAV.filter(x=>!MN.some(y=>y[0]===x[0])).some(x=>cnt[x[0]])?'<i>•</i>':'')+'</button></nav>';
 return top+'<div class="adm"><aside class="side"><button class="brand" data-act="nav" data-v="a-dash" aria-label="На главную"><span class="sunmark" aria-hidden="true"></span><div style="min-width:0"><b>'+h(S.cfg.company||'Arev Service')+'</b><small>Контроль сотрудников</small></div></button>'+firmSwitch()+'<nav class="nav">'+NGR.map(g=>{const its=g[1].map(id=>ANAV.find(x=>x[0]===id)).filter(Boolean);const row=i=>'<button class="'+(cur===i[0]?'on':'')+'" data-act="nav" data-v="'+i[0]+'">'+nic(NIC[i[0]]||'home',30,cnt[i[0]])+'<span class="lbl">'+i[1]+'</span></button>';if(!g[0])return its.map(row).join('');const has=g[1].includes(cur);const open=has||(S.navOpen||{})[g[0]];const n=g[1].reduce((q,id)=>q+(+cnt[id]||0),0);return '<button class="navg'+(open?' open':'')+(has?' cur':'')+'" data-act="navg" data-v="'+h(g[0])+'" aria-expanded="'+(!!open)+'">'+nic(NGI[g[0]]||'set',34,open?0:n)+'<span class="lbl">'+g[0]+'</span><span class="chev" aria-hidden="true">'+(open?'▾':'▸')+'</span></button>'+(open?'<div class="navsub">'+its.map(row).join('')+'</div>':'')}).join('')+'</nav><div class="foot"><button class="lnk" style="color:inherit" data-act="reload">Обновить данные</button><br><button class="lnk" style="color:inherit" data-act="logout">Выйти</button></div></aside><main class="amain">'+body+'</main></div>'+bot}
// установка как приложения
let installEvt=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(S.loaded)render(true)});
const standalone=()=>window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches||(window.navigator||{}).standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test((typeof navigator!=='undefined'&&navigator.userAgent)||'');
const installable=()=>!window.AREV_NATIVE&&!standalone()&&(!!installEvt||isIOS());

/* ---------- экраны ---------- */
function vLogin(){const f=S.form;return '<div class="loginwrap"><div class="card" style="max-width:420px;width:100%"><div class="row"><span class="sunmark"></span><h2>Arev Service</h2></div><p class="muted small">'+(f.reg?'Новый администратор. Имя увидят сотрудники в переписке по задачам.':'Вход в админку. Используйте свой e-mail, не номер сотрудника.')+'</p>'+
 (f.reg?'<div class="field"><label for="l-nm">Ваше имя</label><input id="l-nm" class="inp" data-f="name" value="'+h(f.name||'')+'" autocomplete="name" placeholder="Роберт Акопян"></div>':'')+
 '<div class="field"><label for="l-em">E-mail</label><input id="l-em" class="inp" data-f="email" type="email" value="'+h(f.email||'')+'" autocomplete="email"></div><div class="field"><label for="l-pw">Пароль</label><input id="l-pw" class="inp" data-f="pw" type="password" value="'+h(f.pw||'')+'" autocomplete="current-password"></div>'+
 (f.reg?'<button class="btn primary block" data-act="signup">Создать аккаунт</button><button class="btn ghost block" data-act="regmode" data-v="">У меня уже есть аккаунт</button>':'<button class="btn primary block" data-act="login">Войти</button><button class="btn ghost block" data-act="regmode" data-v="1">Создать аккаунт администратора</button>')+'</div></div>'}
function vClaim(){return '<div class="loginwrap"><div class="card" style="max-width:460px"><h2>Нет прав администратора</h2><p class="small">Вы вошли как '+h(S.session.user.email)+'. Если вы владелец и это первый вход, нажмите кнопку ниже. Она сработает только один раз, пока в системе нет ни одного администратора.</p><button class="btn primary block" data-act="claim">Стать администратором</button><button class="btn ghost block" data-act="logout">Выйти</button></div></div>'}

function dashCells(m,sh,t0){const gk=sh?shiftGps(sh):null;const ls=sh?longStops(sh):[];const wp=S.wph.filter(w=>w.masterId===m.id&&w.at>=t0).length;const nb=S.buys.filter(b=>b.masterId===m.id&&['bought','partial'].includes(b.status)).length;
 return '<td>'+(gk!=null?n1(gk):'—')+'</td><td class="'+(ls.length?'over':'')+'">'+(ls.length?ls.length+' · '+fDur(ls.reduce((a,x)=>a+x.dur,0)):sh?'нет':'—')+'</td><td class="'+(sh&&!wp&&Date.now()-sh.startAt>3*36e5?'over':'')+'">'+(sh||wp?wp:'—')+'</td><td class="'+(nb?'over':'')+'">'+(nb||'—')+'</td>'}
function teamCard(m,st,t0){const sh=st.sh;const late=st.flags.find(f=>/Опоздание/.test(f.t));const bad=st.flags.filter(f=>f.lv==='bad').length,wr=st.flags.length-bad;const gk=sh?shiftGps(sh):null;
 let lab=st.label,chip=st.chip;if(sh&&sh.no_car&&!sh.endAt){lab='Без машины';chip='c-warn'}else if(st.code==='on'&&late){lab=ft(late);chip='c-warn'}
 const oth=st.flags.filter(f=>f!==late);
 return '<button class="tmc '+st.code+'" data-act="day" data-id="'+h(m.id)+'"><div class="row" style="gap:10px"><span class="ava" data-noi18n>'+h((m.name||'?').trim().charAt(0))+'</span><div class="grow"><b data-noi18n>'+h(m.name)+'</b><div><span class="chip '+chip+'">'+lab+'</span></div></div></div><div class="row between small"><span class="muted">'+(sh?'<span>пришёл</span> <b data-noi18n>'+fHM(sh.startAt)+'</b>'+(sh.endAt?' · <span>ушёл</span> <b data-noi18n>'+fHM(sh.endAt)+'</b>':''):'—')+'</span><span>'+(gk!=null&&gk>0?'<b data-noi18n>'+n1(gk)+'</b> км':'')+'</span></div>'+(oth.length?'<div class="tiny tmf">'+(bad?'<span class="sev bad"></span>':'<span class="sev warn"></span>')+'<span>'+ft(oth[0])+'</span>'+(oth.length>1?' <span class="muted" data-noi18n>+'+(oth.length-1)+'</span>':'')+'</div>':'')+'</button>'}
function dashCard(m,st,t0){const sh=st.sh;const gk=sh?shiftGps(sh):null;const ls=sh?longStops(sh):[];const wp=S.wph.filter(w=>w.masterId===m.id&&w.at>=t0).length;const nb=S.buys.filter(b=>b.masterId===m.id&&['bought','partial'].includes(b.status)).length;
 const tk=S.tasks.filter(t=>t.masterId===m.id&&t.day===ymd(t0)&&t.status!=='cancelled');const bad=st.flags.filter(f=>f.lv==='bad').length;
 const cell=(v,l,cls)=>'<span class="mc '+(cls||'')+'"><b>'+v+'</b><small>'+l+'</small></span>';
 return '<button class="mcard'+(bad?' bad':'')+'" data-act="day" data-id="'+h(m.id)+'"><span class="mrow"><span class="avatar" data-noi18n>'+h(initials(m.name))+'</span><span class="grow"><b>'+h(m.name)+'</b><small>'+h(nowDoing(m)||(sh?(sh.endAt?'Рабочий день закончен в '+fHM(sh.endAt):'На работе'):st.label))+'</small></span><span class="chip '+st.chip+'">'+(sh?(sh.endAt?'ушёл':'с '+fHM(sh.startAt)):st.label)+'</span></span>'+
  (sh?'<span class="mgrid">'+cell(gk!=null?n1(gk):'—','км GPS')+cell(ls.length,'стоянки',ls.length?'w':'')+cell(wp,'фото',!wp&&Date.now()-sh.startAt>3*36e5?'w':'')+cell(tk.length?tk.filter(t=>t.status==='done').length+'/'+tk.length:nb,tk.length?'задачи':'не сдано',!tk.length&&nb?'b':'')+'</span>':'')+
  (st.flags.length?'<span class="mflags">'+st.flags.slice(0,3).map(f=>'<span class="'+f.lv+'">'+ft(f)+'</span>').join('')+(st.flags.length>3?'<span class="muted">и ещё '+(st.flags.length-3)+'</span>':'')+'</span>':'')+'</button>'}
// Три цветные плитки: что просят, что одобрено и ждёт выдачи, что выдано и ждёт подтверждения работником. И хватит ли кассы на всё.
function flowStrip(){const all=S.reqs||[];const ask=all.filter(r=>['new','forwarded','waiting'].includes(r.status)),pay=all.filter(r=>r.status==='approved'),pend=cashPend();
 const sm=(L,f)=>L.reduce((a,x)=>a+(+f(x)||0),0);const sAsk=sm(ask,r=>r.amount_asked)+sm(bfWait().filter(x=>x.kind!=='topup'),x=>x.amount),nAsk=ask.length+bfWait().filter(x=>x.kind!=='topup').length,sPay=sm(pay,r=>r.amount_approved||r.amount_asked),sPend=sm(pend,x=>x.amount);
 const bal=cashBal(),left=bal-sAsk;
 return '<div class="flow"><button class="f1" data-act="nav" data-v="a-req"><b>'+money(sAsk)+'</b><span>Просят, ждут решения · <em data-noi18n style="font-style:normal">'+nAsk+'</em></span></button><button class="f2" data-act="flowgo" data-v="pay"><b>'+money(sPay)+'</b><span>Одобрено, ждёт выдачи · <em data-noi18n style="font-style:normal">'+pay.length+'</em></span></button><button class="f3" data-act="nav" data-v="a-cash"><b>'+money(sPend)+'</b><span>Выдано, работник не подтвердил · <em data-noi18n style="font-style:normal">'+pend.length+'</em></span></button></div>'+
  '<div class="flowsum '+(left<0?'bad':'ok')+'"><span>'+(left<0?'Кассы не хватит на всё, что просят':'Кассы хватит на всё, что просят')+'</span><span data-noi18n>'+money(bal)+' − '+money(sAsk)+' = '+money(left)+'</span></div>'}
function planTile(){if(S.dplan===undefined){S.dplan=null;(async()=>{try{const u=await sb.from('debt_uploads').select('id,as_of').order('as_of',{ascending:false}).order('uploaded_at',{ascending:false}).limit(1);const up=u.data&&u.data[0];if(!up){S.dplan={none:1};return}const r=await sb.from('debt_rows').select('amount,plan,gone').eq('upload_id',up.id).range(0,4999);let d=0,p=0;(r.data||[]).forEach(x=>{if(!x.gone)d+=+x.amount||0;p+=+x.plan||0});S.dplan={debt:d,plan:p,asOf:up.as_of};render(true)}catch(e){S.dplan={none:1}}})()}
 const d=S.dplan;if(!d||d.none)return '';
 return '<button class="ptile" data-act="nav" data-v="a-debts"><div><i>Долги партнёрам</i><b data-noi18n>'+money(d.debt)+'</b></div><div><i>Планирование оплаты</i><b data-noi18n>'+(d.plan?'− '+money(d.plan):'—')+'</b></div><div><i>Останется долга</i><b data-noi18n>'+money(d.debt-d.plan)+'</b></div></button>'}
function bossTop(){const all=S.reqs||[];const wait=all.filter(r=>r.status==='forwarded'),hold=all.filter(r=>r.status==='waiting'),pay=all.filter(r=>r.status==='approved'),nw=all.filter(r=>r.status==='new');
 const bal=cashBal(),pend=cashPend(),t0=dayStart(Date.now());const td=cashLive().filter(x=>x.at>=t0);const tin=td.filter(x=>x.kind==='topup').reduce((a,x)=>a+x.amount,0),tout=td.filter(x=>x.kind!=='topup').reduce((a,x)=>a+x.amount,0);
 const tOpen=(S.tasks||[]).filter(t=>t.status==='new'&&!t.archived_at&&!tplQuiet(t)).length,tRep=(S.tasks||[]).filter(t=>t.status==='report').length;
 const hero='<button class="chero'+(bal<0?' neg':'')+'" data-act="nav" data-v="a-cash"><span class="hl">Касса сейчас</span><b class="num">'+money(bal)+'</b><div class="hrow"><div><i>сегодня пришло</i><em>+'+money(tin)+'</em></div><div><i>сегодня выдано</i><em>−'+money(tout)+'</em></div>'+(pend.length?'<div><i>не подтверждено</i><em>'+pend.length+' · '+money(pend.reduce((a,x)=>a+x.amount,0))+'</em></div>':'')+'</div></button>';
 const right=expTiles()+planTile();
 let s='<div class="dgrid"><div>'+hero+'</div><div class="dcol">'+right+'</div></div>';
 const w1=wait.length?('<section class="card hreq"><div class="row between"><h2 style="margin:0">Запросы денег</h2><span class="chip c-bad" data-noi18n>'+wait.length+' · '+money(wait.reduce((a,r)=>a+(+r.amount_asked||0),0))+'</span></div>'+wait.slice(0,4).map(r=>'<div class="hreqrow" style="cursor:default;flex-wrap:wrap"><div style="min-width:0;flex:1 1 200px"><b>'+hu(r.requester_name||'—')+'</b><div class="small">'+hu(r.purpose||'')+'</div>'+rqMsgs(r,true)+'</div><div class="hamt">'+rqAmt(r)+'</div><div class="row" style="gap:6px;flex:1 1 100%"><button class="btn primary sm" style="flex:1" data-act="rqdo" data-id="'+h(r.id)+'" data-v="approve">✓ Одобрить</button><button class="btn ghost sm" style="flex:1" data-act="rqdo" data-id="'+h(r.id)+'" data-v="reject">✕ Отклонить</button><button class="btn ghost sm" data-act="nav" data-v="a-req">Открыть</button></div></div>').join('')+(wait.length>4?'<button class="btn ghost block" data-act="nav" data-v="a-req">Все запросы</button>':'')+'</section>'):'';const w2=apDash();const w3=bfBlock();
 if(w1||w2||w3)s+='<h2 class="dh">Ждут вашего решения</h2><div class="dgrid">'+[w1,w2,w3].filter(Boolean).map(x=>'<div>'+x+'</div>').join('')+'</div>';
 s+='<div class="qa"><button class="qbtn" data-act="hometask">'+nic('task',34)+'<span>Дать задачу</span></button><button class="qbtn" data-act="rqnew">'+nic('req',34)+'<span>Выдать деньги</span></button></div>';
 S._dashMore=flowStrip()+'<div class="hchips"><button data-act="nav" data-v="a-req"><b>'+(nw.length+hold.length)+'</b><span>запросы у кассира</span></button><button data-act="nav" data-v="a-req"><b>'+pay.length+'</b><span>к выдаче</span></button><button data-act="nav" data-v="a-tasks"><b>'+tOpen+'</b><span>задач в работе</span></button><button data-act="nav" data-v="a-tasks" class="'+(tRep?'al':'')+'"><b>'+tRep+'</b><span>ждут приёмки</span></button></div>';
 return s}
function vDash(){const now=Date.now(),t0=dayStart(now);const staff=approved();const rows=staff.map(m=>({m,st:todayStatus(m)}));
 const on=rows.filter(r=>r.st.code==='on').length;const lateAbs=rows.filter(r=>r.st.code==='absent'||r.st.flags.some(f=>/Опоздание/.test(f.t))).length;
 const act=S.tickets.filter(t=>['assigned','enroute','onsite'].includes(t.status)).length;const nw=S.tickets.filter(t=>t.status==='new').length;
 const fb=staff.map(m=>fuelBal(m.id,monthStart()));const fsum=fb.reduce((a,b)=>a+b.sum,0);const over=fb.filter(b=>b.bad).length;
 const iss=allIssues(t0-6*864e5);const bad=iss.filter(i=>i.lv==='bad').length;const tr=txRange();
 const ph=[];S.shifts.filter(s=>s.startAt>=monthStart()).forEach(s=>{ph.push(s.start.photo);if(s.end)ph.push(s.end.photo)});S.fuel.filter(r=>r.at>=monthStart()).forEach(r=>ph.push(r.photo));const chk=ph.filter(p=>S.checks[p]).length;
 const bOpen=S.buys.filter(b=>['bought','partial'].includes(b.status));const bLate=bOpen.filter(b=>buyFlags(b).some(f=>/уже/.test(f.t))).length;
 let s=atop('Сводка','<span class="muted">'+fDay(now)+', '+fHM(now)+'</span>')+officeWarn()+bossTop();
 const kg='<div class="kgrid">'+kpi(on+' из '+staff.length,'на работе сейчас',false,'a-staff')+kpi(lateAbs,'опоздали или не пришли',lateAbs>0,'a-shifts|today')+kpi(bad,'серьёзных отклонений за 7 дней',bad>0,'a-issues')+kpi(money(fsum),'топливо за месяц'+(over?', перерасход у '+over:''),over>0,'a-fuel|month')+'</div>';
 s+='<div class="stack"><section class="card"><div class="row between"><h2>Команда сегодня</h2><span class="tiny muted">нажмите на сотрудника, чтобы открыть маршрут</span><span class="muted small">график '+h(String(S.cfg.work_start||'').slice(0,5))+'–'+h(String(S.cfg.work_end||'').slice(0,5))+'</span></div>'+
  '<div class="tmg only-d">'+(rows.length?rows.slice().sort((p,q)=>({absent:0,on:1,notyet:2,done:3,off:4}[p.st.code]-{absent:0,on:1,notyet:2,done:3,off:4}[q.st.code])).map(r=>teamCard(r.m,r.st,t0)).join(''):'<p class="muted small">Сотрудников пока нет. Они регистрируются сами в приложении.</p>')+'</div>'+
  '<div class="only-m mcards">'+(rows.length?rows.map(r=>dashCard(r.m,r.st,t0)).join(''):'<p class="muted small">Сотрудников пока нет.</p>')+'</div>'+
  '<div class="prot"><span class="label">Перекрёстные проверки за месяц</span><div class="row wrapx" style="gap:8px"><span class="chip '+(chk===ph.length?'c-ok':'c-warn')+'">ИИ проверил '+chk+' из '+ph.length+' фото</span><span class="chip '+(tr?'c-ok':'c-warn')+'">'+(tr?'Выписка по картам: '+fDay(tr.from)+' – '+fDay(tr.to-1):'Выписка по картам не загружена')+'</span></div></div></section>'+
  '<section class="card"><div class="row between"><h2>Требует внимания</h2><span class="muted small">7 дней · по сотрудникам</span></div>'+issueGroups(iss)+(iss.length?'<button class="btn ghost sm" style="align-self:flex-start" data-act="kgo" data-v="a-issues">Все отклонения ('+iss.length+')</button>':'')+'</section></div>';
 s+='<details class="fdet"><summary>Ещё цифры: запросы по шагам, топливо, отклонения</summary>'+kg+(S._dashMore||'')+'</details>';
 return s}

function vStaff(){const pend=S.staff.filter(x=>x.status==='pending');const from=monthStart();
 let s=atop('Сотрудники','<span class="muted small">Сотрудник сам регистрируется в приложении на телефоне</span>');
 if(pend.length)s+='<section class="card"><div class="row between"><h2>Новые анкеты</h2><span class="chip c-warn">'+pend.length+'</span></div><div class="tblw flat"><table class="tbl"><thead><tr><th>Имя</th><th>Телефон</th><th class="l">Машина</th><th>Когда</th><th></th></tr></thead><tbody>'+
  pend.map(x=>'<tr><td><b>'+h(x.name)+'</b></td><td class="num" style="user-select:all">'+h(x.phone)+'</td><td class="l">'+h(x.car_model||'—')+(x.norm_claimed?' · '+n1(x.norm_claimed)+' '+fuelUnit(x)+'/100':'')+'</td><td>'+ago(ms(x.created_at))+'</td><td><div class="row" style="justify-content:flex-end"><button class="btn primary sm" data-act="approve" data-id="'+h(x.id)+'">Принять</button><button class="btn danger sm" data-act="reject" data-id="'+h(x.id)+'">Отклонить</button></div></td></tr>').join('')+'</tbody></table></div><p class="tiny muted">При приёме расход из анкеты утверждается автоматически. Сверьте его с паспортной нормой модели.</p></section>';
 const rows=approved().filter(m=>kindOk(m.id)).map(m=>{const sh=S.shifts.filter(x=>x.masterId===m.id&&x.startAt>=from);const fl=sh.reduce((a,x)=>a.concat(shiftFlags(x)),[]).concat(teleports(m.id).filter(x=>x.at>=from));
  const rated=S.tickets.filter(t=>t.techId===m.id&&t.rating);return {m,sh,late:fl.filter(f=>/Опоздание/.test(f.t)).length,bad:fl.filter(f=>f.lv==='bad').length+S.alerts.filter(a=>a.staff_id===m.id&&a.at>=from).length,b:fuelBal(m.id,from),st:todayStatus(m),avg:rated.length?(rated.reduce((a,t)=>a+t.rating,0)/rated.length).toFixed(1).replace('.',','):'—'}});
 s+='<div class="row between wrapx"><h2>Работают</h2><div class="row wrapx">'+kindSeg()+'<span class="muted small">показатели за месяц</span></div></div>'+(rows.length?'<div class="shgrid">'+rows.map(r=>{const off=r.m.kind==='office';const lv=r.bad?'bad':r.late?'warn':'ok';const tk=(S.tasks||[]).filter(t=>!t.archived_at&&(t.staff_id===r.m.id||t.staff2_id===r.m.id)&&(t.status==='new'||t.status==='report')).length;
   const st=(l,v,c)=>'<div class="shst'+(c?' '+c:'')+'"><i>'+l+'</i><b>'+v+'</b></div>';
   return '<article class="shc slim '+lv+'"><div class="shband" aria-hidden="true"></div><div class="shbody"><div class="shtop go" data-act="ago" data-v="a-emp" data-id="'+h(r.m.id)+'" role="button" tabindex="0">'+
    '<div class="shhead"><div style="min-width:0"><span class="shname">'+h(r.m.name)+'</span>'+(off?' <span class="chip c-info">Офис</span>':'')+(r.m.is_cashier?' <span class="chip c-ok">Кассир</span>':'')+'<div class="small muted num">'+h(r.m.phone)+'</div></div><span class="chip '+r.st.chip+'">'+r.st.label+(r.st.sh?' '+fHM(r.st.sh.startAt):'')+'</span></div>'+
    '<div class="shstats k4">'+st('Раб. дней',r.sh.length)+st('Опозданий',r.late,r.late?'over':'')+st('Серьёзных отклонений',r.bad,r.bad?'over':'')+st('Задач в работе',tk)+'</div>'+
    (off?'':'<div class="shline"><span>'+h(r.m.car_model||'не указана')+' · '+(r.b.normOk?n1(r.b.norm)+' '+fuelUnit(r.m)+'/100 км':'<span style="color:var(--warn)">расход не утверждён</span>')+'</span><span class="'+(r.b.bad?'over':'')+'"><span class="muted">Топливо:</span> '+n1(r.b.filled)+' / '+n1(r.b.allowed)+' '+r.b.unit+'</span></div>')+
    '</div></div></article>'}).join('')+'</div>':'<div class="empty">Пока никого нет</div>');
 const off=S.staff.filter(x=>x.status==='blocked'||x.status==='rejected');
 if(off.length)s+='<section class="card tight"><h2>Архив, отклонённые и приостановленные</h2>'+off.map(x=>'<div class="row between"><span>'+h(x.name)+' <span class="muted small">'+(x.note==='Удалён из штата'?'в архиве':x.status==='blocked'?'приостановлен':'отклонён')+'</span></span><button class="btn ghost sm" data-act="restore" data-id="'+h(x.id)+'">Вернуть</button></div>').join('')+'</section>';
 return s}

// Рабочие дни карточками: сверху цветная полоса (есть ли отклонения), главное крупно, остальное под «Подробнее». Без прокрутки вбок.
function shiftRows(list,showName){if(!list.length)return '<div class="empty">Рабочих дней за этот период нет</div>';
 return '<div class="shgrid">'+list.map(x=>{const m=tech(x.masterId);const ff=shiftFlags(x);const off=isOff(x.masterId);const lv=ff.some(f=>f.lv==='bad')?'bad':ff.length?'warn':'ok';
  const gps=!off&&shiftGps(x)!=null?shiftGps(x):null,odo=odoKm(x),km=odo!=null?odo:gps;
  const st=(l,v,c)=>'<div class="shst'+(c?' '+c:'')+'"><i>'+l+'</i><b>'+v+'</b></div>';
  const odoB=(mk)=>'<div class="odo" style="justify-content:flex-start">'+(off?'':thumb(mk.photo))+'<div><span class="num">'+(mk.odo!=null?mk.odo.toLocaleString('ru-RU'):'—')+'</span><br>'+geoChip(mk,'office')+'</div></div>';
  return '<article class="shc '+lv+'"><div class="shband">'+(lv==='bad'?'Есть серьёзные отклонения':lv==='warn'?'Есть замечания':'Без отклонений')+'</div><div class="shbody">'+
   '<div class="shtop'+(showName?' go':'')+'"'+(showName?' data-act="ago" data-v="a-emp" data-id="'+h(x.masterId)+'" role="button" tabindex="0"':'')+'><div class="shhead"><div style="min-width:0">'+(showName?'<span class="shname">'+h(m?m.name:'—')+'</span>':'')+'<div class="small muted">'+fDay(x.startAt)+'</div></div>'+(x.endAt?'<span class="chip">ушёл в '+fHM(x.endAt)+'</span>':x.no_car?'<button class="btn dark sm" data-act="ncend" data-id="'+h(x.id)+'">Завершить день</button>':'<span class="chip c-ok">идёт</span>')+'</div>'+
   '<div class="shstats">'+st('Начало дня',fHM(x.startAt))+st('Часов',x.endAt?n1((x.endAt-x.startAt)/36e5):'—')+(off?'':st('Пробег, км',km!=null?n1(km):'—',ff.some(f=>/Пробег|По одометру|по GPS/.test(f.t))?'over':''))+'</div>'+
   (ff.length?'<div class="shflags">'+ff.map(f=>'<div class="shflag '+(f.lv==='bad'?'bad':'warn')+'"><span>'+ft(f)+'</span>'+mapBtn(f)+'</div>').join('')+'</div>':'')+(showName?'<span class="shopen">Задачи, проблемы и карточка сотрудника →</span>':'')+'</div>'+
   '<details class="shmore"><summary>Подробнее</summary><div class="shdet">'+
    '<div><i>Одометр утром</i>'+odoB(x.start)+'</div><div><i>Одометр вечером</i>'+(x.end?odoB(x.end):'<b>—</b>')+'</div>'+
    (off?'':(routeKm(x)>0?'<div><i>Км по заказам</i><b>'+n1(routeKm(x))+'</b></div>':'')+'<div><i>Км по GPS</i><b>'+(gps!=null?n1(gps):'—')+'</b></div><div><i>Км по одометру</i><b>'+(odo!=null?odo:'—')+'</b></div>')+
   '</div></details></div></article>'}).join('')+'</div>'}
function aiBar(){return '<div class="card tight aibar"><div class="row between wrapx"><div><b>Проверка фото ИИ</b><div class="small muted">ИИ читает пробег на фото одометра и данные чеков, ищет фото экрана вместо реальной панели и сравнивает с тем, что ввёл сотрудник.</div></div><button class="btn dark sm" data-act="ai"'+(S.busy?' disabled':'')+'>'+(S.busy==='ai'?'Проверяю…':'Проверить новые фото')+'</button></div></div>'}
function noCarCard(){const free=approved().filter(m=>!S.shifts.some(x=>x.masterId===m.id&&!x.endAt)).sort((a,b)=>a.name.localeCompare(b.name));
 return '<div class="card tight"><b>Отметить приход вручную — не на машине</b><div class="small muted">Если работник приехал без своей машины и не может отметиться в приложении. Пробег и топливо за такой день не считаются. Завершить день тоже нужно здесь.</div><div class="row wrapx" style="margin-top:8px;gap:8px"><select class="inp" id="ncSel" style="max-width:260px"><option value="">— выберите сотрудника —</option>'+free.map(m=>'<option value="'+h(m.id)+'" data-noi18n>'+h(m.name)+'</option>').join('')+'</select><button class="btn dark sm" data-act="ncstart">Начать рабочий день</button></div></div>'}
function vShifts(){const from=perFrom(S.per);const list=S.shifts.filter(x=>x.startAt>=from&&(!S.empF||x.masterId===S.empF)&&kindOk(x.masterId)).sort((a,b)=>b.startAt-a.startAt);
 return atop('Рабочие дни')+fbar([['Сотрудник',empSel()],['Тип работы',kindSeg()],['Период',perSeg()]])+officeWarn()+noCarCard()+shiftTop(list)+aiBar()+(S.shF?'<div class="row between"><b>'+(S.shF==='late'?'Только дни с опозданием':'Только дни с отклонениями')+'</b><button class="btn ghost sm" data-act="shf" data-v="">Показать всё</button></div>':'')+shiftRows(list.filter(x=>!S.shF||(S.shF==='late'?shiftFlags(x).some(q=>/Опоздание/.test(q.t)):shiftFlags(x).length>0)),true)}
// Верх экрана «Рабочие дни»: четыре показателя с кольцами и столбики часов за последние 7 дней
const ring=(part,col)=>{const r=16,c=2*Math.PI*r,p=Math.max(0,Math.min(1,part||0));return '<svg class="ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="'+r+'" fill="none" stroke="var(--mute-soft)" stroke-width="5"/><circle cx="20" cy="20" r="'+r+'" fill="none" stroke="'+col+'" stroke-width="5" stroke-linecap="round" stroke-dasharray="'+(c*p).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 20 20)"/></svg>'};
function shiftTop(list){const now=Date.now(),t0=dayStart(now);const staff=approved().filter(m=>(!S.empF||m.id===S.empF)&&kindOk(m.id));
 const onNow=staff.filter(m=>S.shifts.some(x=>x.masterId===m.id&&x.startAt>=t0&&!x.endAt)).length;
 const fl=list.map(x=>shiftFlags(x));const late=fl.filter(f=>f.some(q=>/Опоздание/.test(q.t))).length,dev=fl.filter(f=>f.length).length;
 const hrs=x=>Math.max(0,((x.endAt||(x.startAt>=t0?now:x.startAt))-x.startAt)/36e5-lvShift(x).min/60);const tot=list.reduce((a,x)=>a+hrs(x),0);
 const days=[];for(let i=6;i>=0;i--){const a=t0-i*864e5,b=a+864e5;const L=S.shifts.filter(x=>x.startAt>=a&&x.startAt<b&&(!S.empF||x.masterId===S.empF)&&kindOk(x.masterId));days.push({a,h:L.reduce((q,x)=>q+hrs(x),0),n:L.length,today:i===0})}
 const mx=Math.max(1,...days.map(d=>d.h));
 const tile=(rg,v,l,act,val,on)=>'<button class="rtile ibtn'+(on?' on':'')+'" style="--ic:var(--pine)" data-act="'+act+'" data-v="'+(val||'')+'">'+rg+'<div style="min-width:0"><b>'+v+'</b><span>'+l+'</span></div></button>';
 return '<div class="rtiles">'+tile(ring(staff.length?onNow/staff.length:0,'var(--ok)'),'<span data-noi18n>'+onNow+' / '+staff.length+'</span>','сейчас на работе','nav','a-live')+tile(ring(list.length?late/list.length:0,'#f0a31a'),late,'опозданий за период','shf','late',S.shF==='late')+tile(ring(list.length?dev/list.length:0,'var(--bad)'),'<span data-noi18n>'+dev+' / '+list.length+'</span>','дней с отклонениями','shf','dev',S.shF==='dev')+tile(ring(1,'var(--info)'),n1(tot),'часов за период','shf','',false)+'</div>'+
  '<section class="card tight"><div class="row between"><b>Часы по дням, последние 7 дней</b><span class="small muted">'+(S.empF?hu((tech(S.empF)||{}).name||''):'все сотрудники')+'</span></div><div class="hbars">'+days.map(d=>'<div class="hbar'+(d.today?' td':'')+'"><span class="hv" data-noi18n>'+(d.h?n1(d.h):'')+'</span><div class="hcol"><i style="height:'+Math.round(d.h/mx*100)+'%"></i></div><span class="hd">'+WD[new Date(d.a).getDay()]+'</span><span class="hn" data-noi18n>'+new Date(d.a).getDate()+'</span></div>').join('')+'</div></section>'}

/* --- выписка --- */
const KEYS={date:/дата|date/i,time:/^время|time/i,card:/карт|card|pan/i,liters:/литр|кол-?во|количеств|объ[её]м|qty|quantit|volume|liter/i,sum:/сумм|amount|стоимост|total|sum/i,station:/азс|станц|station|адрес|точк|место/i,product:/товар|продукт|вид топлива|услуг|product|наименов|номенкл/i};
function guessMap(hd){const m={};Object.keys(KEYS).forEach(k=>{m[k]=hd.findIndex(x=>KEYS[k].test(String(x||'')))});if(m.time===m.date)m.time=-1;return m}
const numOf=v=>{if(typeof v==='number')return v;return parseFloat(String(v||'').replace(/\s| /g,'').replace(/[^\d,.\-]/g,'').replace(',','.'))};
function dateOf(v,t){const tt=t instanceof Date?p2(t.getHours())+':'+p2(t.getMinutes()):t;if(v instanceof Date&&!isNaN(v)){const d=new Date(v.getTime());const m=String(tt||'').match(/(\d{1,2}):(\d{2})/);if(m)d.setHours(+m[1],+m[2],0,0);return d.getTime()}
 const s=String(v||'')+(tt?' '+tt:'');let m=s.match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})(?:\D+(\d{1,2}):(\d{2}))?/);if(m)return new Date(+(m[3].length===2?'20'+m[3]:m[3]),+m[2]-1,+m[1],+(m[4]||12),+(m[5]||0)).getTime();
 m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);if(m)return new Date(+m[1],+m[2]-1,+m[3],+(m[4]||12),+(m[5]||0)).getTime();return null}
function parseTxRow(r,mp){const g=k=>mp[k]>=0?r[mp[k]]:'';const at=dateOf(g('date'),mp.time>=0?g('time'):null);const liters=numOf(g('liters'));if(!at||!(liters>0))return null;
 return{at,liters:Math.round(liters*100)/100,amount:Math.round(numOf(g('sum'))||0),card:String(g('card')||'').trim(),station:String(g('station')||'').trim().slice(0,80),product:String(g('product')||'').trim().slice(0,60)}}
function strHash(s){let x=5381;for(let i=0;i<s.length;i++)x=((x<<5)+x+s.charCodeAt(i))>>>0;return x.toString(36)}
async function readSheet(file){const buf=await file.arrayBuffer();let wb;
 if(/\.csv$|\.txt$/i.test(file.name)){let txt=new TextDecoder('utf-8').decode(buf);if(txt.indexOf('�')>=0)try{txt=new TextDecoder('windows-1251').decode(buf)}catch(e){}wb=XLSX.read(txt,{type:'string',cellDates:true})}
 else wb=XLSX.read(buf,{type:'array',cellDates:true});
 const ws=wb.Sheets[wb.SheetNames[0]];const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
 const hi=rows.findIndex(r=>r.filter(x=>typeof x==='string'&&x.trim()&&isNaN(+x)).length>=3);const hd=(rows[hi>=0?hi:0]||[]).map(x=>String(x||'').trim());
 return{name:file.name,header:hd,rows:rows.slice((hi>=0?hi:0)+1).filter(r=>r.some(x=>String(x).trim())),map:guessMap(hd)}}
function impPanel(){const im=S.imp;if(!im)return '';const F=[['date','Дата'],['time','Время (если отдельно)'],['card','Номер карты'],['liters','Литры / кубы'],['sum','Сумма'],['station','АЗС'],['product','Товар / вид топлива']];
 const opt=sel=>'<option value="-1">—</option>'+im.header.map((x,i)=>'<option value="'+i+'"'+(sel===i?' selected':'')+'>'+h(x||('Столбец '+(i+1)))+'</option>').join('');
 const prev=im.rows.slice(0,5).map(r=>parseTxRow(r,im.map)).filter(Boolean);
 return '<section class="card"><div class="row between"><h2>Загрузка выписки: '+h(im.name)+'</h2><button class="btn ghost sm" data-act="impcancel">Отмена</button></div><p class="small muted">Проверьте, какие столбцы чему соответствуют. Строк в файле: '+im.rows.length+'.</p>'+
 '<div class="cols">'+F.map(x=>'<div class="field"><label>'+x[1]+'</label><select class="inp" data-act="impmap" data-k="'+x[0]+'" style="padding:9px 12px;font-size:14px">'+opt(im.map[x[0]])+'</select></div>').join('')+'</div>'+
 '<div class="tblw flat"><table class="tbl"><thead><tr><th>Дата</th><th>Карта</th><th>Объём</th><th>Сумма</th><th class="l">АЗС</th><th class="l">Товар</th></tr></thead><tbody>'+(prev.length?prev.map(t=>'<tr><td>'+fT(t.at)+'</td><td>'+h(t.card)+'</td><td>'+n1(t.liters)+'</td><td>'+money(t.amount)+'</td><td class="l">'+h(t.station)+'</td><td class="l">'+h(t.product)+'</td></tr>').join(''):'<tr><td colspan="6" class="l" style="color:var(--bad)">Не удалось разобрать строки. Укажите столбцы даты и объёма.</td></tr>')+'</tbody></table></div>'+
 '<button class="btn primary" style="align-self:flex-start" data-act="impsave"'+(prev.length&&!S.busy?'':' disabled')+'>Загрузить '+im.rows.length+' строк</button></section>'}
// цена топлива прямо на экране «Топливо» (то же, что в настройках): по ней считается стоимость километра
function fuelPriceCard(){const c=S.cfg||{},f=S.form;const v=k=>f['fp_'+k]!=null?f['fp_'+k]:(c['price_'+k]!=null?c['price_'+k]:'');
 const it=(k,l)=>'<div class="field"><label for="fp-'+k+'">'+l+'</label><input id="fp-'+k+'" class="inp num" inputmode="numeric" data-f="fp_'+k+'" value="'+h(v(k))+'" placeholder="—"></div>';
 const empty=['petrol','lpg','gas','diesel'].every(k=>!c['price_'+k]);
 return '<section class="card tight'+(empty?' hreq':'')+'"><div class="row between"><h2 style="margin:0">Цена топлива</h2><button class="btn primary sm" data-act="fuelprice">Сохранить цены</button></div>'+(empty?'<p class="small" style="margin:6px 0 0;color:var(--warn)">Цены не заданы — стоимость километра не считается. Впишите цену за литр (метан — за кг).</p>':'<p class="tiny muted" style="margin:4px 0 0">По этим ценам и расходу машины считается стоимость километра у каждого сотрудника.</p>')+
  '<div class="cols" style="margin-top:8px">'+it('petrol','Бензин, драм за 1 л')+it('lpg','Пропан, драм за 1 л')+it('gas','Метан, драм за 1 кг')+it('diesel','Дизель, драм за 1 л')+'</div></section>'}
const FUEL_RE=/топлив|бензин|заправ|газ|дизел|пропан|метан|վառել|բենզ|լիցք|գազ|դիզել|պրոպան|մեթան|benzin|gaz|fuel/i;   // как в кассе
// км по спидометру за период: сумма (вечер − утро) по рабочим дням, где есть оба показания
function odoCell(ok,od,days,rate,gk,off){if(!od)return '<span class="muted">нет показаний</span>';let t='<b data-noi18n>'+n1(ok)+'</b> км'+(rate?' → <b data-noi18n>'+money(Math.round(ok*rate/100))+'</b>':'');const sub=[];if(od<days)sub.push('показания есть не за все дни: '+od+' / '+days);if(gk>=1&&ok>0&&od===days){const p=Math.round((ok/gk-1)*100);if(Math.abs(p)>=15)sub.push('отличие от GPS: '+(p>0?'+':'−')+Math.abs(p)+'%')}if(off>0)sub.push('вне работы: '+n1(off)+' км');return t+(sub.length?'<div class="tiny muted">'+sub.join(' · ')+'</div>':'')}
// рабочие дни для «остатка за всё время»: если первая выдача старше загруженных 62 дней — дочитываем
function fuelShifts(minFrom){const lo=Date.now()-61*864e5;if(minFrom>=lo)return S.shifts;const c=S.fuelOld;if(c&&c.from<=minFrom&&Date.now()-c.t<6e5)return c.list;if(!S.fuelOldBusy){S.fuelOldBusy=true;pages(()=>sb.from('shifts').select('*').gte('start_at',new Date(minFrom).toISOString()).order('start_at',{ascending:false})).then(r=>{S.fuelOldBusy=false;if(!r.error){S.fuelOld={from:minFrom,t:Date.now(),list:(r.data||[]).map(mapShift)};if(S.view.name==='a-fuel')render(true)}}).catch(()=>{S.fuelOldBusy=false})}return c?c.list:null}
// ---------- двое на одной машине: пробег только водителю ----------
// Пары смен за один день с почти одинаковым одометром (или одной и той же машиной) — похоже, ехали вместе.
function ridePairs(from){const by={};(S.shifts||[]).forEach(z=>{if(z.startAt<from||!tech(z.masterId)||tech(z.masterId).kind==='office')return;(by[dayStart(z.startAt)]=by[dayStart(z.startAt)]||[]).push(z)});
 const near=(a,b)=>a!=null&&b!=null&&Math.abs(a-b)<=5;const open=[],done=[];
 Object.keys(by).forEach(d=>{const L=by[d];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.masterId===b.masterId)continue;
   const sameOdo=near(a.start.odo,b.start.odo)&&(!a.end||!b.end||a.end.odo==null||b.end.odo==null||near(a.end.odo,b.end.odo));const sameCar=a.vehicle_id&&a.vehicle_id===b.vehicle_id;
   if(!sameOdo&&!sameCar)continue;const pr={a,b,day:+d,odo:sameOdo?a.start.odo+(a.end&&a.end.odo!=null?' → '+a.end.odo:''):''};
   if(a.ride_with===b.masterId||b.ride_with===a.masterId)done.push(pr);else if(!(a.ride_skip&&b.ride_skip)&&!a.ride_with&&!b.ride_with)open.push(pr)}});
 const s=(x,y)=>y.day-x.day;return{open:open.sort(s),done:done.sort(s)}}
function rideCard(from){const r=ridePairs(from);const marked=(S.shifts||[]).filter(z=>z.startAt>=from&&z.ride_with);if(!r.open.length&&!marked.length)return '';
 const nm=id=>hu((tech(id)||{}).name||'—');
 return '<section class="card"'+(r.open.length?' style="border-color:var(--warn)"':'')+'><h2>Ехали на одной машине</h2>'+
  (r.open.length?'<p class="small muted" style="margin:-4px 0 10px">У этих сотрудников в один день совпал одометр — похоже, ехали вместе, и пробег сейчас посчитан обоим. Выберите пассажира: ему пробег и топливо за этот день не считаются.</p>'+
   r.open.map(x=>'<div class="lrow" style="grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line)"><div style="min-width:0"><b>'+nm(x.a.masterId)+'</b> <span class="muted" data-noi18n>+</span> <b>'+nm(x.b.masterId)+'</b><div class="tiny muted"><span data-noi18n>'+fDay(x.day)+'</span> · '+(x.odo?'<span>одометр</span> <span data-noi18n>'+x.odo+'</span>':'<span>одна и та же машина</span>')+' · <span>пробег каждого:</span> <span data-noi18n>'+n1(shKm(x.a))+' / '+n1(shKm(x.b))+'</span> км</div></div>'+
    '<div class="row wrapx" style="gap:6px;justify-content:flex-end"><button class="btn ghost sm" data-act="ride" data-id="'+h(x.a.id)+'" data-v="'+h(x.b.masterId)+'"><span>Пассажир:</span> '+nm(x.a.masterId)+'</button><button class="btn ghost sm" data-act="ride" data-id="'+h(x.b.id)+'" data-v="'+h(x.a.masterId)+'"><span>Пассажир:</span> '+nm(x.b.masterId)+'</button><button class="btn ghost sm" data-act="rideskip" data-id="'+h(x.a.id)+'" data-v="'+h(x.b.id)+'">Разные машины</button></div></div>').join(''):'')+
  (marked.length?'<div class="tiny muted" style="margin-top:10px">Уже отмечено:</div>'+marked.sort((x,y)=>y.startAt-x.startAt).slice(0,40).map(z=>'<div class="small" style="padding:4px 0"><span data-noi18n>'+fDay(z.startAt)+'</span> — <b>'+nm(z.masterId)+'</b> <span>ехал(а) пассажиром с</span> <b>'+nm(z.ride_with)+'</b> · <span class="muted">пробег не считается</span> <button class="linkbtn" data-act="rideoff" data-id="'+h(z.id)+'">отменить</button></div>').join(''):'')+'</section>'}

function fuelLeft(m,shAll){const rate=fuelRate(m);const iss=(S.cash||[]).filter(x=>x.kind==='issue'&&!x.voided_at&&x.staff_id===m.id&&FUEL_RE.test(x.purpose||''));if(!iss.length)return{m,rate,none:true};const from=dayStart(Math.min(...iss.map(x=>x.at)));const got=iss.reduce((a,x)=>a+x.amount,0);
 const sh=shAll.filter(z=>z.masterId===m.id&&z.startAt>=from);const km=sh.reduce((a,z)=>a+fuelKm(z),0);let ok=0,od=0;sh.forEach(z=>{const k=odoKm(z);if(k!=null&&k>=0){ok+=k;od++}});
 const vs=vehSplit(m,sh);const last=sh.slice().sort((a,b)=>b.startAt-a.startAt)[0];const per=(last?shRate(m,last):rate)/100;const due=vs.multi?vs.due:(rate?Math.round(km*rate/100):null);const left=due==null?null:got-due;return{m,rate,from,got,n:iss.length,km,days:sh.length,ok,od,due,left,kmLeft:left!=null&&per?left/per:null,leftO:rate&&od?got-Math.round(sh.reduce((a,z)=>{const k=odoKm(z);return a+(k!=null&&k>=0?k*shRate(m,z)/100:0)},0)):null}}
function fuelLeftCard(staff){const mins=staff.map(m=>(S.cash||[]).filter(x=>x.kind==='issue'&&!x.voided_at&&x.staff_id===m.id&&FUEL_RE.test(x.purpose||'')).reduce((a,x)=>Math.min(a,x.at),Infinity)).filter(isFinite);
 let s='<section class="card"><h2>Остаток денег на топливо</h2>';if(!mins.length)return s+'<p class="muted">Денег на топливо из кассы пока не выдавали.</p></section>';
 const shAll=fuelShifts(dayStart(Math.min(...mins)));if(!shAll)return s+'<p class="muted">Загружаю рабочие дни…</p></section>';
 const rows=staff.map(m=>fuelLeft(m,shAll)).filter(x=>!x.none).sort((a,b)=>(a.left==null?1e12:a.left)-(b.left==null?1e12:b.left));
 s+='<div class="tblw flat"><table class="tbl"><thead><tr><th>Сотрудник</th><th>Выдано на топливо</th><th>Проехал по GPS</th><th>Остаток</th><th>Хватит ещё на</th><th>По одометру</th></tr></thead><tbody>'+rows.map(x=>{const L=x.left;
  const left=L==null?'<span style="color:var(--warn)">ставка за 1 км не задана</span>':'<b class="'+(L<0?'over':'okv')+'" data-noi18n>'+(L<0?'−':'')+money(Math.abs(L))+'</b><div class="tiny muted">'+(L<0?'проехал больше, чем выдано':'запас')+'</div>';
  const odo=!x.od?'<span class="muted">нет показаний</span>':'<b data-noi18n>'+n1(x.ok)+'</b> км'+(x.leftO!=null?'<div class="tiny muted">остаток по одометру: <span data-noi18n>'+(x.leftO<0?'−':'')+money(Math.abs(x.leftO))+'</span></div>':'')+(x.od<x.days?'<div class="tiny muted">показания есть не за все дни: '+x.od+' / '+x.days+'</div>':'');
  return '<tr class="click" data-act="ago" data-v="a-emp" data-id="'+h(x.m.id)+'"><td><b>'+h(x.m.name)+'</b></td><td><b>'+money(x.got)+'</b><div class="tiny muted">первая выдача: '+fDay(x.from)+' · всего выдач: '+x.n+'</div></td><td><b data-noi18n>'+n1(x.km)+'</b> км'+(x.due!=null?' → <b data-noi18n>'+money(x.due)+'</b>':'')+'<div class="tiny muted">рабочих дней: <span data-noi18n>'+x.days+'</span></div></td><td>'+left+'</td><td>'+(x.kmLeft!=null&&x.kmLeft>0?'≈ <b data-noi18n>'+Math.round(x.kmLeft)+'</b> км':'—')+'</td><td>'+odo+'</td></tr>'}).join('')+'</tbody></table></div>';
 return s+'<p class="tiny muted">Считается за всё время, с первой выдачи денег на топливо этому сотруднику; выбранный выше период сюда не влияет. Остаток = все деньги, выданные на топливо, − км за рабочие дни с того дня × ставка за 1 км. «Хватит ещё на» — сколько км можно проехать на остаток. «По одометру» — тот же расчёт по показаниям одометра в начале и в конце рабочего дня.</p></section>'}
function vFuel(){const from=perFrom(S.per);const staff=fieldStaff().filter(m=>!S.empF||m.id===S.empF);const rows=staff.map(m=>Object.assign({m},fuelBal(m.id,from)));const tot=rows.reduce((a,r)=>a+r.sum,0);const tr=txRange();
 let s=atop('Топливо')+fbar([['Сотрудник',empSel()],['Период',perSeg()]]);const pc=S.cfg||{};const pr=[['price_petrol','Бензин'],['price_lpg','Газ'],['price_methane','Метан'],['price_diesel','Дизель']].filter(p=>+pc[p[0]]>0).map(p=>'<span>'+p[1]+'</span> <b data-noi18n>'+money(+pc[p[0]])+'</b>').join(' · ');
 s+='<details class="fdet"><summary><span>Цена топлива</span>'+(pr?': '+pr:'')+' <span class="muted">· изменить</span></summary>'+fuelPriceCard()+'</details>';
 const FRE=FUEL_RE;const toF=Date.now()+864e5;
 const mrows=rows.map(r=>{const rate=fuelRate(r.m);const base=r.base;const vs=vehSplit(r.m,S.shifts.filter(z=>z.masterId===r.m.id&&z.startAt>=from));const due=vs.multi?vs.due:(rate?Math.round(base*rate/100):null);const got=(S.cash||[]).filter(x=>x.kind==='issue'&&!x.voided_at&&x.staff_id===r.m.id&&x.at>=from&&x.at<toF&&FRE.test(x.purpose||'')).reduce((a,x)=>a+x.amount,0);let od=0;S.shifts.forEach(z=>{if(z.masterId===r.m.id&&z.startAt>=from){const k=odoKm(z);if(k!=null&&k>=0)od++}});return{r,rate,base,due,got,diff:due==null?null:got-due,od,vs}});
 const gotT=mrows.reduce((a,x)=>a+x.got,0),dueT=mrows.reduce((a,x)=>a+(x.due||0),0);
 s+='<div class="ptile" style="cursor:default"><div><i>Выдано на топливо за период</i><b data-noi18n>'+money(gotT)+'</b></div><div><i>Положено по пробегу</i><b data-noi18n>'+money(dueT)+'</b></div><div><i>Разница</i><b data-noi18n>'+(Math.abs(gotT-dueT)<1?'0 ֏':(gotT>dueT?'+ ':'− ')+money(Math.abs(gotT-dueT)))+'</b></div></div>';
 s+='<div class="igr" style="margin:10px 0">'+mrows.map(x=>{const d=x.diff;const okk=d!=null&&Math.abs(d)<=Math.max(300,(x.due||0)*0.03);return '<button class="igc" data-act="ago" data-v="a-emp" data-id="'+h(x.r.m.id)+'"><div class="row between"><b data-noi18n>'+h(x.r.m.name)+'</b>'+(d==null?'<span class="chip c-warn">нет ставки</span>':okk?'<span class="chip c-ok">сходится</span>':'<span class="chip '+(d>0?'c-bad':'c-warn')+'" data-noi18n>'+(d>0?'+ ':'− ')+money(Math.abs(d))+'</span>')+'</div><div class="row between small"><span>Получил на топливо</span><b data-noi18n>'+money(x.got)+'</b></div><div class="row between small"><span>Положено</span><b data-noi18n>'+(x.due!=null?money(x.due):'—')+'</b></div>'+(x.r.miss?'<div class="tiny" style="color:var(--bad)"><span>дней без одометра:</span> <span data-noi18n>'+x.r.miss+'</span></div>':'')+'</button>'}).join('')+'</div>';
 s+='<details class="fdet"><summary>Подробные таблицы: остаток денег, пробег и расчёт</summary>';
 s+=rideCard(Math.min(from,Date.now()-45*864e5));
 s+=fuelLeftCard(staff);
 s+='<section class="card"><h2>Топливо деньгами</h2><div class="tblw flat"><table class="tbl"><thead><tr><th>Сотрудник</th><th>Как считается</th><th>По одометру</th><th>Положено</th><th>Получил на топливо</th><th>Итог</th></tr></thead><tbody>'+mrows.map(x=>{const d=x.diff;const res=d==null?'—':Math.abs(d)<=Math.max(300,(x.due||0)*0.03)?'<span class="okv">сходится</span>':'<b data-noi18n>'+(d>0?'+':'−')+money(Math.abs(d))+'</b><div class="tiny muted">'+(d>0?'выдано больше положенного':'выдано меньше положенного')+'</div>';return '<tr class="click" data-act="ago" data-v="a-emp" data-id="'+h(x.r.m.id)+'"><td><b>'+h(x.r.m.name)+'</b></td><td>'+(x.vs.multi?x.vs.L.map(g=>'<div><span data-noi18n>'+h(g.name)+'</span>: <b data-noi18n>'+n1(g.km)+'</b> км × <b data-noi18n>'+n1(g.rate/100)+' ֏</b></div>').join('')+'<div class="tiny muted">несколько машин</div>':x.rate?'<b data-noi18n>'+n1(x.base)+'</b> км × <b data-noi18n>'+n1(x.rate/100)+' ֏</b><div class="tiny muted">'+(x.r.gk>=1?'км по GPS':'км по заказам')+' · '+(+x.r.m.fuel_rate?'ставка задана вручную':'расход × цена топлива')+'</div>'+(x.r.cut>=1?'<div class="tiny" style="color:var(--warn)"><span>не больше одометра своей машины:</span> <span data-noi18n>−'+n1(x.r.cut)+'</span> км</div>':'')+(x.r.miss?'<div class="tiny" style="color:var(--bad)"><span>дней без одометра, не посчитано:</span> <span data-noi18n>'+x.r.miss+'</span></div>':''):'<span data-noi18n>'+n1(x.base)+'</span> км<div class="tiny" style="color:var(--warn)">ставка за 1 км не задана</div>')+'</td><td>'+odoCell(x.r.ok,x.od,x.r.days,x.rate,x.base,x.r.off)+'</td><td>'+(x.due!=null?'<b>'+money(x.due)+'</b>':'—')+'</td><td>'+money(x.got)+'</td><td class="'+(d!=null&&d>Math.max(1000,x.due*0.2)?'over':'')+'">'+res+'</td></tr>'}).join('')+'<tr class="tot"><td>Итого</td><td></td><td></td><td>'+money(mrows.reduce((a,x)=>a+(x.due||0),0))+'</td><td>'+money(mrows.reduce((a,x)=>a+x.got,0))+'</td><td></td></tr></tbody></table></div><p class="tiny muted">Положено = км за рабочие дни × ставка за 1 км. С 07.12.2026 км берутся не больше, чем проехала собственная машина по одометру, а день без показаний одометра не считается совсем. «Получил на топливо» — деньги, выданные из кассы с целью «топливо». Итог = получил − положено: плюс — выдано больше, чем положено за проеханные км, минус — меньше. «По одометру» — км по показаниям одометра в начале и в конце рабочего дня и сколько это стоило бы по той же ставке. Ставка за 1 км задаётся в карточке сотрудника.</p></section>';
 s+='</details>';
 s+='<details class="fdet"><summary>Литры, топливные карты и чеки</summary>';
 s+='<section class="card tight"><div class="row between wrapx"><div><b>Выписка по топливным картам</b><div class="small muted">'+(tr?'Загружено '+S.tx.length+' операций за '+fDay(tr.from)+' – '+fDay(tr.to-1)+'. Литры из выписки заменяют то, что вводят сотрудники.':'Главная защита от занижения литров. Загрузите выписку от поставщика карт (Excel или CSV) и укажите номер карты у каждого сотрудника.')+'</div></div><button class="btn dark sm" data-act="imppick">'+I.plus+'Загрузить выписку</button></div></section>';
 s+=impPanel()+aiBar();
 s+='<section class="card"><h2>Баланс</h2><div class="tblw flat"><table class="tbl"><thead><tr><th>Сотрудник</th><th>Раб. дней</th><th>Км по GPS</th><th>Км по одометру</th><th>Км вне рабочих дней</th><th>Расход</th><th>Факт. расход</th><th>Положено</th><th>Залито</th><th>Разница</th><th>Сумма</th><th>Источник</th></tr></thead><tbody>'+
  rows.map(r=>'<tr class="click" data-act="ago" data-v="a-emp" data-id="'+h(r.m.id)+'"><td><b>'+h(r.m.name)+'</b></td><td>'+r.days+'</td><td>'+n1(r.gk)+'</td><td>'+n1(r.ok)+'</td><td class="'+(r.off>50?'over':'')+'">'+n1(r.off)+'</td><td>'+(r.normOk?n1(r.norm)+' '+r.unit+'/100':'<span style="color:var(--warn)">не утверждён</span>')+'</td><td>'+(r.fact!=null?n1(r.fact):'—')+'</td><td>'+n1(r.allowed)+' '+r.unit+'</td><td>'+n1(r.filled)+' '+r.unit+'</td><td class="'+(r.bad?'over':'okv')+'">'+(r.over>0?'+':'')+n1(r.over)+' '+r.unit+'</td><td>'+money(r.sum)+'</td><td>'+(r.src==='выписка'?'<span class="chip c-ok">выписка</span>':'<span class="chip c-warn">со слов</span>')+'</td></tr>').join('')+
  '<tr class="tot"><td>Итого</td><td colspan="9"></td><td>'+money(tot)+'</td><td></td></tr></tbody></table></div><p class="tiny muted">Положено = км по GPS-треку рабочих дней × утверждённый расход (если трека нет — км по заказам). Км вне рабочих дней: разница одометра между вечером и следующим утром, это личные поездки. Факт. расход = залито / км по одометру × 100.</p><p class="tiny muted">С 07.12.2026 пробег дня считается не больше, чем проехала собственная машина сотрудника по одометру: кто ехал пассажиром в чужой машине, за этот путь топливо не получает. День без показаний одометра не считается.</p></section>';
 const txl=[];staff.forEach(m=>txOf(m.id).filter(x=>x.at>=from).forEach(x=>{const f=txFlags(x,m.id);if(f.length)txl.push({x,m,f})}));txl.sort((a,b)=>b.x.at-a.x.at);
 if(tr)s+='<section class="card"><h2>Расхождения с выпиской</h2>'+(txl.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>Дата</th><th class="l">Сотрудник</th><th>Объём</th><th>Сумма</th><th class="l">АЗС</th><th class="l">Что не так</th></tr></thead><tbody>'+txl.map(r=>'<tr><td>'+fDay(r.x.at)+', '+fHM(r.x.at)+'</td><td class="l">'+h(r.m.name)+'</td><td>'+n1(r.x.liters)+' '+fuelUnit(r.m)+'</td><td>'+money(r.x.amount)+'</td><td class="l">'+h(r.x.station||'')+'</td><td class="l wrapc">'+flagCell(r.f)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="small okv">Все операции по картам совпадают с приложением.</p>')+'</section>';
 const fl=S.fuel.filter(r=>r.at>=from&&staff.some(m=>m.id===r.masterId)).sort((a,b)=>b.at-a.at);
 s+='<section class="card"><h2>Заправки в приложении</h2><div class="tblw flat"><table class="tbl"><thead><tr><th>Дата</th><th class="l">Сотрудник</th><th>Чек</th><th>Объём</th><th>Сумма</th><th>Где</th><th class="l">Отклонения</th></tr></thead><tbody>'+
  (fl.length?fl.map(r=>{const m=tech(r.masterId);return '<tr><td>'+fDay(r.at)+', '+fHM(r.at)+'</td><td class="l">'+h(m?m.name:'—')+'</td><td>'+thumb(r.photo)+'</td><td>'+n1(r.liters)+' '+fuelUnit(m)+'</td><td>'+money(r.sum)+'</td><td>'+(r.loc?'<a class="chip c-muted" href="'+mapUrl(r.loc)+'" target="_blank" rel="noopener">на карте</a>':'—')+'</td><td class="l wrapc">'+flagCell(fuelFlags(r))+'</td></tr>'}).join(''):'<tr><td colspan="7" class="l muted">Заправок за этот период нет</td></tr>')+'</tbody></table></div></section>';
 s+='</details>';
 return s}

function vEmp(){const m=tech(S.view.p.id);if(!m)return back('Сотрудники','a-staff')+'<div class="empty">Сотрудник не найден</div>';const from=monthStart();const f=S.form;
 const sh=S.shifts.filter(x=>x.masterId===m.id&&x.startAt>=from).sort((a,b)=>b.startAt-a.startAt);const b=fuelBal(m.id,from);const st=todayStatus(m);
 const fl=sh.reduce((a,x)=>a.concat(shiftFlags(x)),[]);const tp=teleports(m.id).filter(x=>x.at>=from);const al=S.alerts.filter(a=>a.staff_id===m.id&&a.at>=from);const hours=sh.filter(x=>x.endAt).reduce((a,x)=>a+(x.endAt-x.startAt)/36e5,0);
 const orders=S.tickets.filter(t=>t.techId===m.id).slice(0,15);const fuel=S.fuel.filter(r=>r.masterId===m.id&&r.at>=from);
 let s='<div class="row wrapx" style="align-items:center">'+back('Сотрудники','a-staff')+'<select class="inp empsw" data-act="empgo" aria-label="Другой сотрудник">'+approved().map(x=>'<option value="'+h(x.id)+'"'+(x.id===m.id?' selected':'')+'>'+h(x.name)+'</option>').join('')+'</select></div><div class="atop"><div class="row"><span class="avatar" data-noi18n style="width:52px;height:52px;font-size:18px">'+h(initials(m.name))+'</span><div><h1>'+h(m.name)+' <button class="btn ghost sm" data-act="staffname" data-id="'+h(m.id)+'" aria-label="Изменить имя" style="vertical-align:middle">Изменить имя</button></h1><div class="muted small"><span class="num" style="user-select:all">'+h(m.phone)+'</span> · '+h(m.car_model||'машина не указана')+(m.car_plate?' · '+h(m.car_plate):'')+(m.tank?' · бак '+m.tank:'')+'</div></div></div><div class="row wrapx"><button class="btn dark sm" data-act="day" data-id="'+h(m.id)+'">'+I.route+'Маршрут за сегодня</button><button class="btn ghost sm" data-act="empset">'+I.cog+'Настройки</button><span class="chip '+st.chip+'">Сегодня: '+st.label+'</span>'+(m.status==='approved'?'<button class="btn danger sm" data-act="block" data-id="'+h(m.id)+'">Приостановить</button>':'<button class="btn ghost sm" data-act="restore" data-id="'+h(m.id)+'">Вернуть</button>')+'</div></div>';
 {const flx=sh.reduce((a,x)=>a.concat(shiftFlags(x).map(f=>({f,x}))),[]);const lateL=flx.filter(q=>/Опоздание/.test(q.f.t)),badL=flx.filter(q=>q.f.lv==='bad');const nBad=badL.length+tp.length+al.length;
  const dline=(at,txt,col,f)=>'<div class="irow2" style="cursor:default"><span class="sev '+(col==='bad'?'bad':'warn')+'"></span><span class="grow" style="min-width:0"><b class="iname" style="font-size:14px">'+fDay(at)+'</b><span class="itxt">'+txt+'</span></span>'+mapBtn(f)+'</div>';
  const days=()=>sh.map(x=>xline(fDay(x.startAt),fHM(x.startAt)+'–'+(x.endAt?fHM(x.endAt):'<span>идёт</span>'),x.endAt?n1((x.endAt-x.startAt)/36e5)+' <span data-noi18n>'+(window.ARLANG==='hy'?'ժ':'ч')+'</span>':'—')).join('');
  s+=kgridX('emp',[
   {key:'days',v:sh.length,l:'рабочих дней в этом месяце',body:days},
   {key:'hours',v:n1(hours),l:'часов отработано',body:days},
   {key:'late',v:lateL.length,l:'опозданий',alert:lateL.length>0,body:()=>lateL.map(q=>dline(q.x.startAt,ft(q.f),'warn')).join('')},
   {key:'bad',v:nBad,l:'серьёзных отклонений',alert:nBad>0,body:()=>badL.map(q=>dline(q.x.startAt,ft(q.f),'bad',q.f)).join('')+tp.map(x=>dline(x.at,h(x.t),'bad',x)).join('')+al.map(a=>dline(a.at,hu(a.message),a.level==='bad'?'bad':'warn')).join('')},
   (isOff(m.id)?(()=>{const td=(S.tasks||[]).filter(t=>(t.staff_id===m.id||t.staff2_id===m.id)&&t.status==='done'&&t.dAt&&t.dAt>=from).sort((a,b)=>b.dAt-a.dAt);return{key:'tdone',v:td.length,l:'задач выполнено в этом месяце',body:()=>td.slice(0,40).map(t=>xline(fDay(t.dAt),h(t.title||''),fHM(t.dAt))).join('')||'<p class="muted small">Пока нет.</p>'}})():{key:'fuel',v:n1(b.filled)+' / '+n1(b.allowed)+' '+b.unit,l:'топливо: залито / положено ('+b.src+')',alert:b.bad,body:()=>xline('Залито','',n1(b.filled)+' '+b.unit)+xline('Положено','',n1(b.allowed)+' '+b.unit)+xline('Разница','',(b.filled-b.allowed>0?'+':'')+n1(b.filled-b.allowed)+' '+b.unit)})
  ],'k5c')}
 const setHtml='<section class="card"><div class="cols"><div class="field"><label>Тип работы</label><div class="filters"><button class="'+(m.kind!=='office'?'on':'')+'" data-act="setkind" data-id="'+h(m.id)+'" data-v="field">Выездной</button><button class="'+(m.kind==='office'?'on':'')+'" data-act="setkind" data-id="'+h(m.id)+'" data-v="office">Офисный</button></div><p class="tiny muted">'+(m.kind==='office'?'Офисный: отмечает приход и уход без фото одометра, маршрут не записывается. Переключение действует сразу, без обновления приложения.':'Выездной: фото одометра, запись маршрута, топливо. Переключение действует сразу, без обновления приложения.')+'</p></div><div class="field"><label for="e-card">Последние 4 цифры топливной карты</label><div class="row"><input id="e-card" class="inp num" inputmode="numeric" maxlength="8" data-f="card" value="'+h(f.card!=null?f.card:(m.card_last4||''))+'" placeholder="1234"><button class="btn ghost sm" data-act="setcard" data-id="'+h(m.id)+'">Сохранить</button></div></div>'+
  '<div class="field"><label>Касса и компьютер</label><div class="filters"><button class="'+(m.is_cashier?'on':'')+'" data-act="setflag" data-id="'+h(m.id)+'" data-v="is_cashier">Кассир</button><button class="'+(m.web_access?'on':'')+'" data-act="setflag" data-id="'+h(m.id)+'" data-v="web_access">Вход с компьютера</button>'+(m.is_cashier?'<button class="btn ghost sm" data-act="cashpinreset" data-id="'+h(m.id)+'">Сбросить кассовый PIN</button><button class="btn ghost sm" data-act="cashtotpreset" data-id="'+h(m.id)+'">Отвязать Google Authenticator</button>':'')+'</div><p class="tiny muted">Кассир выдаёт наличные из кассы. «Вход с компьютера» нужен, чтобы работать на странице кассы в браузере. На компьютере кассир открывает кассу кассовым PIN-кодом (4–6 цифр, задаёт сам при первом входе); через 10 минут без действий касса блокируется.</p></div><div class="field"><label>Вид топлива</label><div class="filters">'+FUELT.map(x=>'<button class="'+((m.fuel_type||'petrol')===x[0]?'on':'')+'" data-act="setfuel" data-id="'+h(m.id)+'" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><p class="tiny muted">Сейчас по расходу и цене топлива: <b data-noi18n>'+(fuelPrice(m)&&+m.norm_approved?n1(+m.norm_approved*fuelPrice(m)/100)+' ֏':'—')+'</b> за 1 км. Цена топлива задаётся в настройках.</p></div><div class="field"><label for="e-rate">Топливо: драм на 100 км</label><div class="row"><input id="e-rate" class="inp num" inputmode="numeric" data-f="frate" value="'+h(f.frate!=null?f.frate:(m.fuel_rate||''))+'" placeholder="2500"><button class="btn ghost sm" data-act="setrate" data-id="'+h(m.id)+'">Сохранить</button></div><p class="tiny muted">Например: 3000 ֏ хватает на 120 км — значит 2500 ֏ на 100 км.</p></div><div class="field"><label for="e-norm">Утверждённый расход, '+fuelUnit(m)+'/100 км</label><div class="row"><input id="e-norm" class="inp num" inputmode="decimal" data-f="norm" value="'+h(f.norm!=null?f.norm:(m.norm_approved||''))+'" placeholder="'+h(m.norm_claimed||'')+'"><button class="btn ghost sm" data-act="setnorm" data-id="'+h(m.id)+'">Утвердить</button></div>'+(m.norm_claimed&&+m.norm_claimed!==+m.norm_approved?'<p class="tiny" style="color:var(--warn)">Сотрудник указал '+n1(m.norm_claimed)+'. Сверьте с паспортной нормой модели.</p>':'')+'</div>'+
  '<div class="field"><label>Телефон сотрудника</label><div class="row wrapx"><span class="small muted">'+(m.device_id?'привязан':'не привязан')+'</span><button class="btn ghost sm" data-act="resetdev" data-id="'+h(m.id)+'">Разрешить вход с нового телефона</button></div></div>'+
  '<div class="field"><label for="e-pin">Новый PIN-код (если сотрудник забыл)</label><div class="row"><input id="e-pin" class="inp num" inputmode="numeric" maxlength="12" data-f="pin" value="'+h(f.pin||'')+'" placeholder="6 цифр"><button class="btn ghost sm" data-act="resetpin" data-id="'+h(m.id)+'">Задать</button></div></div></div></section>';
 if(al.length||tp.length){const G={};al.forEach(a=>{const k=String(a.message||'').replace(/[\d.,:]+/g,'#');(G[k]=G[k]||{lv:a.level==='bad'?'bad':'warn',items:[]}).items.push({at:a.at,t:a.message})});if(tp.length){G.__tp={lv:'bad',title:'Невозможное перемещение — возможна подмена GPS',items:tp.map(x=>({at:x.at,t:x.t}))}}
  s+='<section class="card tight"><h2>Тревоги</h2>'+Object.values(G).map(g=>{const it=g.items.slice().sort((p,q)=>q.at-p.at);if(it.length===1&&!g.title)return '<div class="flag '+g.lv+'">'+I.alert+'<span>'+fT(it[0].at)+': '+h(it[0].t)+'</span></div>';return '<details class="algr '+g.lv+'"><summary>'+I.alert+'<span class="grow"><b>'+h(g.title||String(it[0].t).replace(/\s*\d[\d.,: ]*(км|мин|ч)?/g,' ').replace(/\s+/g,' ').trim())+'</b></span><span class="chip c-'+(g.lv==='bad'?'bad':'warn')+'" data-noi18n>× '+it.length+'</span><span class="tiny muted" data-noi18n>'+fDay(it[it.length-1].at)+(dayStart(it[0].at)!==dayStart(it[it.length-1].at)?' – '+fDay(it[0].at):'')+'</span></summary>'+it.map(x=>'<div class="tiny">'+fT(x.at)+': '+h(x.t)+'</div>').join('')+'</details>'}).join('')+'</section>'}
 {const tk=(S.tasks||[]).filter(t=>!t.archived_at&&(t.staff_id===m.id||t.staff2_id===m.id)&&(t.status==='new'||t.status==='report')).sort((a,b)=>String(a.due||'9').localeCompare(String(b.due||'9')));const td=ymd(Date.now());
  s+='<section class="card"><div class="row between"><h2>Задачи в работе</h2><span class="chip" data-noi18n>'+tk.length+'</span></div>'+(tk.length?'<div class="ilist2">'+tk.slice(0,30).map(t=>{const od=t.due&&t.due<td&&t.status==='new';return '<button class="irow2" data-act="nav" data-v="a-tasks"><span class="sev '+(od?'bad':'warn')+'"></span><span class="grow" style="min-width:0"><b class="iname">'+hu(t.title||'')+'</b>'+(t.note?'<span class="itxt">'+hu(t.note)+'</span>':'')+'<span class="tiny muted">'+(t.status==='report'?'сотрудник сообщил о готовности':od?'просрочена':'в работе')+(t.due?' · <span>срок</span> <span data-noi18n>'+h(String(t.due).split('-').reverse().join('.'))+'</span>':'')+'</span></span><span class="iarr" data-noi18n>→</span></button>'}).join('')+'</div>':'<div class="empty">Задач в работе нет.</div>')+'</section>'}
 s+='<section class="card"><h2>Рабочие дни за месяц</h2>'+shiftRows(sh,false)+'</section>';
 const st7=S.shifts.filter(x=>x.masterId===m.id&&x.startAt>=dayStart(Date.now())-6*864e5).sort((a,b)=>b.startAt-a.startAt).map(x=>({x,stops:stopsOf(m.id,x.startAt,x.endAt||Date.now())}));const lim=(+S.cfg.long_stop_min||30)*60000;
 const PK={office:'c-muted',client:'c-ok',shop:'c-info',fuel:'c-info',unknown:'c-warn'};
 if(S.stopUnk)st7.forEach(r=>{r.stops=r.stops.filter(z=>z.place.k==='unknown')});
 if(!isOff(m.id))s+='<section class="card"><div class="row between wrapx"><h2>Стоянки за 7 дней</h2><div class="row wrapx"><div class="filters" style="margin:0"><button class="'+(S.stopUnk?'':'on')+'" data-act="stopunk" data-v="">Все стоянки</button><button class="'+(S.stopUnk?'on':'')+'" data-act="stopunk" data-v="1">Только неизвестные места</button></div><span class="muted small">от '+(+S.cfg.stop_min||20)+' мин по GPS-треку</span></div></div>'+(st7.some(r=>r.stops.length)?'<div class="tblw flat"><table class="tbl"><thead><tr><th>День</th><th>Время</th><th>Сколько</th><th class="l">Где</th><th>Км по GPS за рабочий день</th></tr></thead><tbody>'+
  st7.map(r=>r.stops.map((z,i)=>'<tr><td>'+(i?'':fDay(r.x.startAt))+'</td><td>'+fHM(z.at)+'–'+fHM(z.end)+'</td><td class="'+(z.place.k==='unknown'&&z.dur>=lim?'over':'')+'">'+fDur(z.dur)+'</td><td class="l"><div class="stoprow"><span class="chip stchip '+PK[z.place.k]+'">'+h(z.place.t)+'</span><a class="maplink" href="'+mapUrl(z)+'" target="_blank" rel="noopener">'+I.pin+'<span>Показать на карте</span></a>'+(z.place.k==='unknown'?'<button class="maplink alt" data-act="addplace" data-lat="'+z.lat+'" data-lng="'+z.lng+'">'+I.plus+'<span>Добавить место</span></button>':'<span></span>')+(z.gap?'<span class="tiny muted">возможно, пропал сигнал</span>':'')+'</div></td><td>'+(i?'':(shiftGps(r.x)!=null?n1(shiftGps(r.x)):'—'))+'</td></tr>').join('')).join('')+'</tbody></table></div>':'<p class="muted small">Стоянок нет или маршрут не записывался.</p>')+'</section>';
 const mb=S.buys.filter(b=>b.masterId===m.id&&(b.at>=from||['bought','partial','delivered'].includes(b.status))).sort((a,b)=>b.at-a.at);
 if(mb.length)s+='<section class="card"><h2>Закупки</h2>'+buyRows(mb,false)+'</section>';
 if(!isOff(m.id))s+='<div class="cols2"><section class="card"><h2>Заправки за месяц</h2>'+(fuel.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>Дата</th><th>Чек</th><th>Объём</th><th>Сумма</th><th class="l">Отклонения</th></tr></thead><tbody>'+fuel.map(r=>'<tr><td>'+fDay(r.at)+', '+fHM(r.at)+'</td><td>'+thumb(r.photo)+'</td><td>'+n1(r.liters)+' '+fuelUnit(m)+'</td><td>'+money(r.sum)+'</td><td class="l wrapc">'+flagCell(fuelFlags(r))+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted small">Заправок нет.</p>')+'</section>'+
  '<section class="card"><h2>Заказы</h2>'+(orders.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>№</th><th class="l">Работа</th><th class="l">Статус</th><th>Сумма</th><th class="l">Отклонения</th></tr></thead><tbody>'+orders.map(t=>'<tr class="click" data-act="ago" data-v="a-order" data-id="'+h(t.id)+'"><td>'+h(t.num)+'</td><td class="l">'+h(CATS[t.category]||t.category)+'</td><td class="l">'+chip(t.status)+'</td><td>'+money(t.price)+'</td><td class="l wrapc">'+flagCell(ticketFlags(t))+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted small">Заказов пока нет.</p>')+'</section></div>';
 const delHtml='<section class="card tight" style="border-color:color-mix(in srgb,var(--bad) 35%,var(--line))"><h2>Удалить сотрудника</h2><p class="small muted" style="margin:0">«В архив» — вход в приложение закрывается, вся история (рабочие дни, фото, закупки, топливо) остаётся в отчётах. Вернуть можно в любой момент. «Удалить полностью» — для ошибочных и тестовых аккаунтов: удаляется вход и вся история с фото, восстановить нельзя.</p><div class="row wrapx"><button class="btn ghost sm" data-act="staffarch" data-id="'+h(m.id)+'">В архив</button><button class="btn danger sm" data-act="staffdel" data-id="'+h(m.id)+'">Удалить полностью</button></div></section>';
 if(!isOff(m.id))s+=vehCard(m);
 s+='<details class="setfold" id="empset"'+(S.empSet?' open':'')+'><summary>'+I.cog+'<span>Настройки сотрудника</span><i data-noi18n>▾</i></summary><div class="setbody">'+setHtml+delHtml+'</div></details>';
 return s}

function vOrders(){const flt=S.filter;const all=S.tickets;let list=all;
 if(flt==='active')list=all.filter(t=>ACTIVE.includes(t.status)||t.status==='done');else if(flt==='new')list=all.filter(t=>t.status==='new');else if(flt==='flags')list=all.filter(t=>t.status!=='cancelled'&&ticketFlags(t).length);else if(flt==='done')list=all.filter(t=>['done','closed'].includes(t.status));
 const F=[['active','Активные'],['new','Новые'],['flags','С отклонениями'],['done','Выполненные'],['all','Все']];
 return atop('Заявки','<div class="row wrapx"><div class="filters">'+F.map(x=>'<button class="'+(flt===x[0]?'on':'')+'" data-act="filter" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><button class="btn primary sm" data-act="nav" data-v="a-new">'+I.plus+'Новая заявка</button></div>')+
 '<div class="tblw"><table class="tbl"><thead><tr><th>№</th><th>Создана</th><th class="l">Клиент</th><th class="l">Адрес</th><th class="l">Работа</th><th class="l">Сотрудник</th><th class="l">Статус</th><th>Сумма</th><th class="l">Отклонения</th></tr></thead><tbody>'+
 (list.length?list.map(t=>{const m=tech(t.techId);return '<tr class="click" data-act="ago" data-v="a-order" data-id="'+h(t.id)+'"><td>'+h(t.num)+(t.urgent?' <span class="chip c-bad">срочно</span>':'')+'</td><td>'+fT(t.createdAt)+'</td><td class="l">'+h(t.client_name)+'</td><td class="l" style="max-width:220px;white-space:normal">'+h(t.address)+'</td><td class="l">'+h(CATS[t.category]||t.category)+'</td><td class="l">'+(m?h(m.name):'<span style="color:var(--info)">не назначен</span>')+'</td><td class="l">'+chip(t.status)+'</td><td>'+(t.price?money(t.price):t.est_min?'<span class="muted">'+money(t.est_min)+'–'+money(t.est_max)+'</span>':'—')+'</td><td class="l wrapc">'+flagCell(t.status==='cancelled'?[]:ticketFlags(t))+'</td></tr>'}).join(''):'<tr><td colspan="9" class="l muted">В этом списке пусто</td></tr>')+'</tbody></table></div>'}
function vNew(){const f=S.form;if(!f.init){Object.assign(f,{init:1,cat:'inverter',urgent:false})}
 return back('Заявки','a-orders')+atop('Новая заявка')+'<section class="card" style="max-width:760px"><div class="cols">'+
 '<div class="field"><label for="n-name">Имя клиента</label><input id="n-name" class="inp" data-f="cname" value="'+h(f.cname||'')+'"></div><div class="field"><label for="n-phone">Телефон</label><input id="n-phone" class="inp" data-f="cphone" value="'+h(f.cphone||'')+'" placeholder="+374 __ ___ ___"></div></div>'+
 '<div class="field"><label for="n-addr">Адрес станции</label><input id="n-addr" class="inp" data-f="addr" value="'+h(f.addr||'')+'"></div>'+
 '<div class="field"><label for="n-ll">Координаты (из Google Maps: нажмите на точку и скопируйте цифры)</label><input id="n-ll" class="inp" data-f="ll" value="'+h(f.ll||'')+'" placeholder="40.18110, 44.51360"><p class="tiny muted">Нужны, чтобы проверять, что сотрудник действительно приехал к клиенту.</p></div>'+
 '<div class="cols"><div class="field"><label for="n-cat">Что случилось</label><select id="n-cat" class="inp" data-f="cat">'+Object.keys(CATS).map(k=>'<option value="'+k+'"'+(f.cat===k?' selected':'')+'>'+CATS[k]+'</option>').join('')+'</select></div><div class="field"><label for="n-err">Код ошибки инвертора</label><input id="n-err" class="inp" data-f="err" value="'+h(f.err||'')+'"></div>'+
 '<div class="field"><label for="n-min">Оценка от, ֏</label><input id="n-min" class="inp num" type="number" data-f="emin" value="'+h(f.emin||'')+'"></div><div class="field"><label for="n-max">Оценка до, ֏</label><input id="n-max" class="inp num" type="number" data-f="emax" value="'+h(f.emax||'')+'"></div></div>'+
 '<div class="field"><label for="n-desc">Описание</label><textarea id="n-desc" class="inp" data-f="desc">'+h(f.desc||'')+'</textarea></div>'+
 '<label class="toggle small" for="n-urg"><input type="checkbox" id="n-urg" data-act="urg"'+(f.urgent?' checked':'')+'><span>Срочно</span></label>'+
 '<button class="btn primary" style="align-self:flex-start" data-act="createorder"'+(S.busy?' disabled':'')+'>Создать заявку</button></section>'}
function vOrder(){const t=T(S.view.p.id);if(!t)return back('Заявки','a-orders')+'<div class="empty">Заявка не найдена</div>';const tm=t.times,g=t.gps;const fl=ticketFlags(t);const ph=S.tphotos[t.id]||[];
 const ev=[['Заявка создана',t.createdAt,null],['Сотрудник взял заказ',tm.assigned,null],['Выехал',tm.enroute,g.enroute],['На месте',tm.onsite,g.onsite],['Работа завершена',tm.done,g.done],['Подтверждено'+(t.confirmed_by==='admin'?' (по звонку)':''),tm.closed,null]].filter(e=>e[1]);
 let L='<section class="card tight"><div class="row between"><span class="label">'+h(t.num)+'</span>'+chip(t.status)+'</div><h2>'+h(CATS[t.category]||t.category)+(t.urgent?' <span class="chip c-bad">срочно</span>':'')+'</h2>'+
  '<dl class="kv"><dt>Клиент</dt><dd>'+h(t.client_name)+'</dd><dt>Телефон</dt><dd class="num" style="user-select:all">'+h(t.client_phone)+'</dd><dt>Адрес</dt><dd>'+h(t.address)+(t.loc?' · <a href="'+mapUrl(t.loc)+'" target="_blank" rel="noopener">карта</a>':' · <span style="color:var(--warn)">нет точки</span>')+'</dd><dt>Оценка</dt><dd class="num">'+(t.est_min?money(t.est_min)+' – '+money(t.est_max):'—')+'</dd><dt>Итог</dt><dd class="num"><b>'+money(t.price)+'</b></dd>'+(t.rating?'<dt>Оценка клиента</dt><dd style="color:var(--warn)">'+'★'.repeat(t.rating)+'</dd>':'')+'</dl>'+(t.descr?'<p class="small">'+hu(t.descr)+'</p>':'')+(t.err_code?'<p class="small">Код ошибки: <b>'+h(t.err_code)+'</b></p>':'')+(t.review?'<p class="small muted">Отзыв: '+hu(t.review)+'</p>':'')+'</section>';
 L+='<section class="card tight"><span class="label">Сотрудник</span><select class="inp" id="m-assign" data-act="assign"'+(['done','closed','cancelled'].includes(t.status)?' disabled':'')+'><option value="">— не назначен —</option>'+approved().map(x=>'<option value="'+h(x.id)+'"'+(t.techId===x.id?' selected':'')+'>'+h(x.name)+'</option>').join('')+'</select>'+(t.status==='new'?'<p class="tiny muted">Заказ видят все сотрудники, которые сейчас на работе. Можно назначить вручную.</p>':'')+((t.refusals||[]).length?'<p class="tiny" style="color:var(--warn)">Отказы: '+t.refusals.map(r=>h((tech(r.by)||{}).name||'сотрудник')+' в '+fHM(ms(r.at))).join(', ')+'</p>':'')+'</section>';
 if(t.status==='done')L+='<section class="card tight"><span class="label">Подтверждение визита</span><p class="small">Позвоните клиенту: был ли мастер, всё ли сделано, сколько заплатили.</p><div class="row wrapx"><select class="inp" id="o-rate" data-f="rate" style="width:auto">'+[5,4,3,2,1].map(n=>'<option value="'+n+'"'+(+S.form.rate===n?' selected':'')+'>'+'★'.repeat(n)+'</option>').join('')+'</select><button class="btn primary sm" data-act="confirm">Клиент подтвердил</button><button class="btn danger sm" data-act="dispute">Мастера не было</button></div></section>';
 let R='<section class="card tight"><span class="label">Контроль выезда</span>'+(fl.length?fl.map(f=>'<div class="flag '+f.lv+'">'+I.alert+'<span>'+ft(f)+'</span></div>').join(''):tm.onsite?'<div class="flag note" style="background:var(--ok-soft);color:var(--ok)">'+I.check+'<span>Отклонений нет</span></div>':'<p class="small muted">Появится после отметок сотрудника.</p>')+'</section>';
 R+='<section class="card tight"><span class="label">Хронология</span><div class="tl">'+ev.map(e=>'<div class="tl-i"><time>'+fHM(e[1])+'</time><span>'+e[0]+' '+(e[2]?geoChip(e[2],'obj'):'')+'</span></div>').join('')+'</div></section>';
 if(ph.length)R+='<section class="card tight"><span class="label">Фото</span>'+(t.work?'<p class="small">'+h(t.work)+'</p>':'')+'<div class="row wrapx" style="gap:10px">'+ph.map(p=>'<div style="display:flex;flex-direction:column;gap:3px;align-items:center">'+thumb(p.path,'thumb lg')+'<span class="tiny muted">'+(p.kind==='before'?'до':p.kind==='after'?'после':'клиент')+' '+fHM(p.at)+'</span></div>').join('')+'</div></section>';
 const tb=S.buys.filter(b=>b.ticket_id===t.id&&b.status!=='cancelled');
 if(tb.length)R+='<section class="card tight"><span class="label">Докупленный материал</span>'+tb.map(b=>'<div class="row between wrapx" style="align-items:flex-start"><div class="small"><b>'+h(b.supplier)+' · '+money(b.amount)+'</b><br>'+(b.lines||[]).map((l,i)=>lineTxt(l)+(b.used_lines?' <span class="muted">(использовано '+n1(b.used_lines[i])+')</span>':'')).join('<br>')+'</div><div class="row" style="gap:6px">'+thumb(b.photo)+(b.delivered_photo?thumb(b.delivered_photo):'')+'</div></div>'+flagCell(buyFlags(b))).join('<hr style="border:0;border-top:1px solid var(--line);margin:8px 0">')+(t.status==='done'?'<p class="tiny muted">При звонке спросите клиента, установлен ли этот материал.</p>':'')+'</section>';
 if(!['closed','cancelled'].includes(t.status))R+='<button class="btn danger" style="align-self:flex-start" data-act="cancel">Отменить заявку</button>';
 return back('Заявки','a-orders')+'<div class="cols2"><div class="stack">'+L+'</div><div class="stack">'+R+'</div></div>'}

const dChip=(lat,lng,dist,rad,what)=>lat==null?'<span class="chip c-warn">без координат</span>':'<a class="chip '+(dist==null?'c-muted':dist>rad?'c-bad':'c-ok')+'" href="'+mapUrl({lat,lng})+'" target="_blank" rel="noopener">'+(dist==null?'на карте':fDist(dist)+' от '+what)+'</a>';
function buyDeliv(b){const c=S.cfg,radO=+c.office_radius||150,radC=+c.client_radius||200;let x='';
 if(b.dAt)x+='<div class="odo">'+thumb(b.delivered_photo)+'<div><span class="tiny">'+(b.dest!=='warehouse'?'на объекте':'на складе')+' '+fT(b.dAt)+'</span><br>'+dChip(b.delivered_lat,b.delivered_lng,b.delivered_dist,b.dest==='ticket'?radC:radO,b.dest==='ticket'?'объекта':'склада')+'</div></div>';
 if(b.dest!=='warehouse'&&b.used_lines&&leftLines(b).length)x+='<div class="tiny muted">использовано: '+(b.lines||[]).map((l,i)=>h(l.name)+' '+n1(b.used_lines[i])+' из '+n1(l.qty)).join(', ')+'</div>';
 if(b.lAt)x+='<div class="odo">'+thumb(b.left_photo)+'<div><span class="tiny">остаток на складе '+fT(b.lAt)+'</span><br>'+dChip(b.left_lat,b.left_lng,b.left_dist,radO,'склада')+'</div></div>';
 else if(b.status==='partial')x+='<div class="tiny" style="color:var(--warn)">Остаток к сдаче: '+leftLines(b).map(lineTxt).join(', ')+'</div>';
 return x||'—'}
function buyRows(list,showName){return '<div class="tblw flat"><table class="tbl"><thead><tr><th>Куплено</th>'+(showName?'<th class="l">Сотрудник</th>':'')+'<th class="l">Где и что</th><th>Сумма</th><th>Чек</th><th class="l">Куда</th><th class="l">Сдача</th><th class="l">Статус</th><th class="l">Отклонения</th><th></th></tr></thead><tbody>'+
 (list.length?list.map(b=>{const m=tech(b.masterId);const t=b.ticket_id?T(b.ticket_id):null;const st=BST[b.status]||BST.bought;
  return '<tr><td>'+fT(b.at)+'<br>'+(b.loc?'<a class="tiny" href="'+mapUrl(b.loc)+'" target="_blank" rel="noopener">где купил</a>':'')+'</td>'+(showName?'<td class="l"><button class="lnk" data-act="ago" data-v="a-emp" data-id="'+h(b.masterId)+'">'+h(m?m.name:'—')+'</button></td>':'')+
  '<td class="l wrapc"><b>'+(b.source==='warehouse'?'<span class="chip c-info">Со склада</span>':h(b.supplier))+'</b>'+(b.task_id?(()=>{const tk=S.tasks.find(x=>x.id===b.task_id);return '<div class="tiny">Задача: '+h(tk?tk.title:'…')+'</div>'})():'')+'<div class="small">'+(b.lines||[]).map(lineTxt).join('<br>')+'</div></td><td class="num">'+(b.source==='warehouse'?'—':money(b.amount))+'</td><td>'+thumb(b.photo)+'</td>'+
  '<td class="l">'+(b.dest==='ticket'?(t?'<button class="lnk" data-act="ago" data-v="a-order" data-id="'+h(t.id)+'">Объект '+h(t.num)+'</button><div class="tiny muted">'+h(t.address)+'</div>':'Объект'):b.dest==='site'?'Объект<div class="tiny muted">'+h(b.site||'')+'</div>':'Склад')+'</td>'+
  '<td class="l wrapc">'+buyDeliv(b)+'</td><td class="l"><span class="chip '+st[1]+'">'+(b.status==='delivered'&&b.dest!=='warehouse'&&!leftLines(b).length?'Ждёт проверки':st[0])+'</span>'+(b.accepted_lines&&b.status==='accepted'?'<div class="tiny muted">принято: '+b.accepted_lines.map(lineTxt).join(', ')+'</div>':'')+'</td>'+
  '<td class="l wrapc">'+flagCell(buyFlags(b))+'</td><td><div class="row" style="justify-content:flex-end;gap:6px">'+(b.status==='delivered'?'<button class="btn primary sm" data-act="buyacc" data-id="'+h(b.id)+'">'+(acceptLines(b).length?'Принять':'Подтвердить')+'</button>':'')+(['bought','partial','delivered'].includes(b.status)?'<button class="btn ghost sm" data-act="buycancel" data-id="'+h(b.id)+'">Отменить</button>':'')+'</div></td></tr>'}).join(''):'<tr><td colspan="10" class="l muted">Закупок нет</td></tr>')+'</tbody></table></div>'}
function vBuys(){const f=S.bf;let list=S.buys.filter(b=>!S.empF||b.masterId===S.empF);
 if(f==='open')list=list.filter(b=>['bought','partial'].includes(b.status));else if(f==='accept')list=list.filter(b=>b.status==='delivered');else if(f==='flags')list=list.filter(b=>buyFlags(b).length);
 list=list.slice().sort((a,b)=>b.at-a.at);
 const F=[['open','Не сданы'],['accept','На приёмке'],['flags','С отклонениями'],['all','Все']];
 const sumOpen=S.buys.filter(b=>['bought','partial'].includes(b.status)).reduce((a,b)=>a+(+b.amount||0),0);const sumMonth=S.buys.filter(b=>b.at>=monthStart()&&b.status!=='cancelled').reduce((a,b)=>a+(+b.amount||0),0);
 return atop('Закупки')+fbar([['Сотрудник',empSel()],['Статус',chipsOf(F,f,'bfilter')]])+
  '<div class="kgrid">'+kpi(money(sumOpen),'куплено и не сдано',sumOpen>0)+kpi(S.buys.filter(b=>b.status==='delivered').length,'ждут приёмки')+kpi(money(sumMonth),'закупок за месяц')+kpi(S.buys.filter(b=>b.shortage&&b.accAt>=monthStart()).length,'недостач за месяц',S.buys.some(b=>b.shortage&&b.accAt>=monthStart()))+'</div>'+
  '<div class="card tight"><p class="small" style="margin:0">Каждая покупка должна дойти до склада или до объекта. Сотрудник отмечает это фото на месте, телефон записывает координаты. Материал на объект нельзя отметить, пока сотрудник не нажал «Я на месте», а заказ не закроется, пока материал не отмечен. Остаток после объекта сотрудник обязан сдать на склад. При приёмке пересчитайте товар: недостача будет видна в отклонениях. Материал на объекте сверьте по фото и при звонке клиенту.</p></div>'+
  aiBar()+buyRows(list,true)}

/* ---------- маршрут дня ---------- */
const ymd=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const ymdTs=v=>{const a=String(v).split('-').map(Number);return new Date(a[0],a[1]-1,a[2]).getTime()};
const WK={before:'до',after:'после',other:'работа'};
async function loadDayPts(id,date,force){const key=id+'|'+date;if((S.dayPts[key]&&!force)||S.dayLoading===key)return;S.dayLoading=key;const a=ymdTs(date),b=a+864e5;
 const r=await pages(()=>sb.from('track_points').select('at,device_at,lat,lng,acc,mocked').eq('staff_id',id).gte('at',new Date(a-36e5).toISOString()).lt('at',new Date(b+36e5).toISOString()).order('id'));
 if(r.error)toast('Маршрут не загрузился: '+r.error.message);
 if(r.error&&force){S.dayLoading=null;return}
 const old=S.dayPts[key];
 // одинаковые точки (телефон отправил дважды) убираем
 S.dayPts[key]=(r.data||[]).map(p=>({lat:p.lat,lng:p.lng,acc:p.acc,mocked:p.mocked,at:ms(p.device_at||p.at)})).filter(p=>p.at>=a&&p.at<b).sort((x,y)=>x.at-y.at).filter((p,i,q)=>!i||p.at!==q[i-1].at||p.lat!==q[i-1].lat||p.lng!==q[i-1].lng);
 S.dayLoading=null;if(S.view.name!=='a-day')return;
 if(force){if(old&&old.length===S.dayPts[key].length&&Date.now()-(S.dayDrawn||0)<5*60000)return;   // новых точек нет — карту не трогаем
  if(S.map){try{S.keepView={c:S.map.getCenter(),z:S.map.getZoom()}}catch(e){}}}
 S.dayDrawn=Date.now();render(true)}
function dayEvents(id,a,b,pts,shs){const ev=[];const add=(at,lat,lng,c,lbl,t,extra)=>{if(at&&at>=a&&at<b)ev.push(Object.assign({at,lat,lng,c,lbl,t},extra||{}))};
 const lim=(+S.cfg.long_stop_min||30)*60000;
 shs.forEach(sh=>{add(sh.startAt,sh.start.lat,sh.start.lng,'#123a33','Н','Начало рабочего дня, одометр '+sh.start.odo+(sh.start.dist!=null?', '+fDist(sh.start.dist)+' от офиса':''),{photo:sh.start.photo});
  if(sh.endAt)add(sh.endAt,sh.end.lat,sh.end.lng,'#123a33','К','Конец рабочего дня, одометр '+sh.end.odo+(sh.end.dist!=null?', '+fDist(sh.end.dist)+' от офиса':''),{photo:sh.end.photo});
  stopsOf(id,sh.startAt,sh.endAt||Date.now(),pts).forEach(z=>{const bad=z.place.k==='unknown'&&z.dur>=lim;add(z.at,z.lat,z.lng,bad?'#c23d2c':z.place.k==='unknown'?'#b86d06':'#7c8a85',fDur(z.dur).replace(' мин',uMin()).replace(' ч ',uHr()),'Стоянка '+fDur(z.dur)+' ('+fHM(z.at)+'–'+fHM(z.end)+'): '+z.place.t+(z.gap?', возможно, пропал сигнал':''),{stop:1,bad,unk:z.place.k==='unknown'})})});
 S.wph.filter(w=>w.masterId===id).forEach(w=>add(w.at,w.lat,w.lng,'#2c8a57','Ф','Фото работ ('+WK[w.kind]+'): ',{photo:w.path,u:(w.object||'')+(w.note?' — '+w.note:'')}));
 S.buys.filter(x=>x.masterId===id).forEach(x=>{add(x.at,x.lat,x.lng,'#2c67a6','З','Закупка: '+x.supplier+', '+money(x.amount)+' → '+(x.dest==='warehouse'?'склад':'объект'+(x.site?' '+x.site:'')),{photo:x.photo});
  if(x.dAt)add(x.dAt,x.delivered_lat,x.delivered_lng,'#2c67a6','С',(x.dest==='warehouse'?'Сдано на склад: ':'Материал на объекте: ')+x.supplier,{photo:x.delivered_photo});
  if(x.lAt)add(x.lAt,x.left_lat,x.left_lng,'#2c67a6','С','Остаток сдан на склад: '+x.supplier,{photo:x.left_photo})});
 S.fuel.filter(r=>r.masterId===id).forEach(r=>add(r.at,r.loc&&r.loc.lat,r.loc&&r.loc.lng,'#8a4fd8','А','Заправка '+n1(r.liters)+' '+fuelUnit(tech(id))+', '+money(r.sum),{photo:r.photo}));
 S.tickets.filter(t=>t.techId===id).forEach(t=>{const g=t.gps;if(g.onsite)add(t.times.onsite,g.onsite.lat,g.onsite.lng,'#e9a11b','№','Заказ '+t.num+': на месте');if(g.done)add(t.times.done,g.done.lat,g.done.lng,'#e9a11b','✓','Заказ '+t.num+': завершён')});
 S.tasks.filter(t=>t.masterId===id&&t.status==='done').forEach(t=>add(t.dAt,t.done_lat,t.done_lng,'#0f766e','✓','Задача выполнена'+(t.done_dist!=null?' ('+fDist(t.done_dist)+' от места)':'')+': ',{u:t.title,photo:t.done_photo,bad:taskFlags(t).length>0}));
 (S.talks||[]).filter(x=>x.masterId===id).forEach(x=>{const a=S.talkAi[x.id];add(x.at,x.lat,x.lng,'#0e7490','Р','Разговор с клиентом, '+Math.max(1,Math.round((x.duration_s||0)/60))+' мин: ',{u:(x.object||'')+(a&&a.summary&&a.summary.summary?' — '+((window.ARLANG==='hy'&&a.summary.hy&&a.summary.hy.summary)||a.summary.summary):''),bad:talkFlags(x).some(f=>f.lv==='bad')})});
 S.alerts.filter(x=>x.staff_id===id).forEach(x=>add(x.at,null,null,'#c23d2c','!',x.message,{bad:1}));
 return ev.sort((x,y)=>x.at-y.at)}
// Поездки: маршрут дня режется по стоянкам на отрезки «откуда → куда», у каждого свой цвет и номер
const TRIPC=['#2c67a6','#d9480f','#7b2cbf','#0b7285','#c2255c','#5c940d','#b35c00','#364fc7'];
function dayTrips(id,a,b,pts,shs){const out=[];const wins=shs.length?shs.map(sh=>[sh.startAt,sh.endAt||Date.now(),!sh.endAt]):[[a,Math.min(b,Date.now()),false]];
 wins.forEach(w=>{const p=trackOf(id,w[0],w[1],pts);if(p.length<2)return;const st=stopsOf(id,w[0],w[1],pts);const lim=(+S.cfg.stop_min||20)*60000;const sh5=stopsOf(id,w[0],w[1],pts,5*60000).filter(z=>z.dur<lim);
  let from=w[0],fromT=shs.length?'Начало рабочего дня':'Начало дня';
  const push=(to,toT,live)=>{const seg=p.filter(x=>x.at>=from-1000&&x.at<=to+1000);if(seg.length>=2){let m=0;for(let i=1;i<seg.length;i++)m+=distM(seg[i-1],seg[i])||0;
    if(m>=300){const t={from:seg[0].at,to:seg[seg.length-1].at,fromT,toT,km:m/1000,pts:seg,live:!!live};
     // короткие остановки по дороге (5 мин и больше, но меньше порога «стоянки»)
     t.short=sh5.filter(z=>z.at>t.from+60000&&z.end<t.to-60000);
     // поездка «туда и обратно»: вернулся туда же, откуда выехал — отмечаем самую дальнюю точку
     if(!live&&m>=2000&&(distM(seg[0],seg[seg.length-1])<=400||(fromT===toT&&distM(seg[0],seg[seg.length-1])<=3000))){let far=seg[0],fd=0;seg.forEach(x=>{const d=distM(seg[0],x);if(d>fd){fd=d;far=x}});if(fd>=700){t.far=far;t.farD=fd}}
     out.push(t)}}};
  st.forEach(z=>{push(z.at,z.place.t);from=z.end;fromT=z.place.t});
  push(w[1],w[2]?'в пути':(shs.length?'Конец рабочего дня':'Конец дня'),w[2])});
 out.forEach((t,i)=>{t.i=i;t.c=TRIPC[i%TRIPC.length]});return out}
function vDay(){const list=approved();const emp=S.dayEmp&&tech(S.dayEmp)?S.dayEmp:(list[0]||{}).id;const date=S.dayDate||ymd(Date.now());S.dayEmp=emp;S.dayDate=date;
 const bar='<div class="daybar"><select class="inp" data-act="dayemp" style="width:auto;padding:9px 12px;font-size:14px">'+list.map(m=>'<option value="'+h(m.id)+'"'+(m.id===emp?' selected':'')+'>'+h(m.name)+'</option>').join('')+'</select><button class="btn ghost sm" data-act="dayshift" data-v="-1" aria-label="Предыдущий день">←</button><input type="date" class="inp" data-act="daydate" value="'+h(date)+'" max="'+ymd(Date.now())+'"><button class="btn ghost sm" data-act="dayshift" data-v="1" aria-label="Следующий день"'+(date>=ymd(Date.now())?' disabled':'')+'>→</button></div>';
 let s=atop('Маршрут дня',bar);if(!emp)return s+'<div class="empty">Сотрудников пока нет</div>';
 const key=emp+'|'+date;const pts=S.dayPts[key];if(!pts){loadDayPts(emp,date);S.dayCtx=null;return s+'<div class="empty">Загружаю маршрут…</div>'}
 const a=ymdTs(date),b=a+864e5;const m=tech(emp);const shs=S.shifts.filter(x=>x.masterId===emp&&x.startAt>=a&&x.startAt<b).sort((x,y)=>x.startAt-y.startAt);
 const ev=dayEvents(emp,a,b,pts,shs);const trips=dayTrips(emp,a,b,pts,shs);if(S.tripKey!==key){S.tripKey=key;S.tripSel=null}if(S.tripSel!=null&&!trips[S.tripSel])S.tripSel=null;
 S.dayCtx={pts:pts.filter(p=>!p.mocked&&(p.acc==null||p.acc<=100)),bad:pts.filter(p=>p.mocked),ev,trips,live:date===ymd(Date.now())&&shs.some(sh=>!sh.endAt)};
 const gk=shs.length?shs.reduce((x,sh)=>x+(gpsKm(emp,sh.startAt,sh.endAt||Date.now(),pts)||0),0):gpsKm(emp,a,b,pts);const ok=shs.reduce((x,sh)=>x+(odoKm(sh)>0?odoKm(sh):0),0);
 const stops=ev.filter(e=>e.stop);const longs=stops.filter(e=>e.bad||/#b86d06/.test(e.c));const wp=S.wph.filter(w=>w.masterId===emp&&w.at>=a&&w.at<b);
 const by=S.buys.filter(x=>x.masterId===emp&&x.at>=a&&x.at<b);const nb=S.buys.filter(x=>x.masterId===emp&&['bought','partial'].includes(x.status));const fu=S.fuel.filter(r=>r.masterId===emp&&r.at>=a&&r.at<b);
 const hrs=shs.reduce((x,sh)=>x+((sh.endAt||Date.now())-sh.startAt),0);
 s+='<div class="kgrid">'+kpi(shs.length?fHM(shs[0].startAt)+'–'+(shs[shs.length-1].endAt?fHM(shs[shs.length-1].endAt):'идёт'):'День не начат','рабочий день'+(hrs?', '+fDur(hrs):''),!shs.length&&![0,6].includes(new Date(a).getDay()))+
  kpi(gk!=null?n1(gk)+' км':'—','по GPS'+(ok?', по одометру '+ok+' км':''),ok&&gk!=null&&gk>=1&&ok>gk*1.25+10)+
  kpi(longs.length,'долгих стоянок в неизвестных местах',longs.length>0)+kpi(wp.length,'фото работ',shs.length&&!wp.length)+(()=>{const tk=S.tasks.filter(t=>t.masterId===emp&&t.day===date&&t.status!=='cancelled');return tk.length?kpi(tk.filter(t=>t.status==='done').length+' из '+tk.length,'задач выполнено',tk.some(t=>taskFlags(t).length)):''})()+
  kpi(by.length+(nb.length?' · '+nb.length+' не сдано':''),'закупок',nb.some(x=>buyFlags(x).some(f=>f.lv==='bad')))+kpi(fu.length?n1(fu.reduce((x,r)=>x+(+r.liters||0),0))+' '+fuelUnit(m)+' · '+money(fu.reduce((x,r)=>x+(+r.sum||0),0)):'—','заправки')+'</div>';
 if(!pts.length)s+='<div class="flag warn">'+I.alert+'<span>'+(shs.length?'Маршрут за этот день не записан: у сотрудника нет разрешения на местоположение «всегда», выключен GPS или телефон был без интернета весь день.':'В этот день рабочий день не отмечен.')+'</span></div>';
 const tripCard=t=>{const on=S.tripSel===t.i;return '<button class="trip2'+(on?' on':'')+'" data-act="trip" data-i="'+t.i+'" style="--tc:'+t.c+'"><span class="t2n" data-noi18n>'+(t.i+1)+'</span><span class="t2t"><b data-noi18n>'+fHM(t.from)+' – '+(t.live?'…':fHM(t.to))+'</b><span class="t2r">'+h(t.fromT)+' → '+h(t.toT)+'</span><span class="t2k">'+n1(t.km)+' км · '+fDur(Math.max(60000,t.to-t.from))+'</span>'+
   (on?'<span class="t2h"><span class="t2hr"><i data-noi18n>'+fHM(t.from)+'</i><span>Выехал: '+h(t.fromT)+'</span></span>'+(t.short||[]).map(z=>'<span class="t2hr"><i data-noi18n>'+fHM(z.at)+'</i><span>Остановка '+fDur(z.dur)+'</span></span>').join('')+(t.far?'<span class="t2hr"><i data-noi18n>'+fHM(t.far.at)+'</i><span>Дальняя точка, '+fDist(t.farD)+' от старта</span></span>':'')+'<span class="t2hr"><i data-noi18n>'+(t.live?'…':fHM(t.to))+'</i><span>'+(t.live?'В пути сейчас':'Приехал: '+h(t.toT))+'</span></span></span>':'')+'</span></button>'};
 s+='<section class="card tight"><div class="daysplit'+(trips.length?'':' one')+'">'+(trips.length?'<div class="tripcol"><div class="row between"><b>Поездки за день · <span data-noi18n>'+trips.length+'</span></b>'+(S.tripSel!=null?'<button class="btn ghost sm" data-act="trip" data-i="">Весь маршрут</button>':'')+'</div><p class="tiny muted" style="margin:0">Нажмите на поездку: она выделится на карте, а здесь раскроется её история.</p><div class="triplist">'+trips.map(tripCard).join('')+'</div></div>':'')+'<div id="daymap" class="daymap" role="img" aria-label="Карта маршрута"></div></div>'+'<div class="dlegend"><span><i style="background:#2c67a6"></i>маршрут, закупки и сдача</span><span><i style="background:#c23d2c"></i>долгая стоянка в неизвестном месте</span><span><i style="background:#b86d06"></i>стоянка в неизвестном месте</span><span><i style="background:#7c8a85"></i>стоянка в известном месте</span><span><i style="background:#2c8a57"></i>фото работ</span><span><i style="background:#8a4fd8"></i>заправка</span><span><i style="background:#0f766e"></i>задача выполнена</span><span><i style="background:#123a33"></i>начало и конец рабочего дня</span></div></section>';
 const fl=shs.reduce((x,sh)=>x.concat(shiftFlags(sh)),[]);if(fl.length)s+='<section class="card tight"><span class="label">Отклонения</span>'+fl.map(f=>'<div class="flag '+f.lv+'">'+I.alert+'<span>'+ft(f)+'</span></div>').join('')+'</section>';
 s+='<section class="card"><h2>Хронология</h2>'+(ev.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>Время</th><th class="l">Что</th><th>Фото</th><th>Где</th></tr></thead><tbody>'+ev.map(e=>'<tr class="tlrow"><td>'+fHM(e.at)+'</td><td class="l wrapc"'+(e.bad?' style="color:var(--bad)"':'')+'><span class="mk" style="display:inline-flex;background:'+e.c+';margin-right:8px">'+h(e.lbl)+'</span>'+h(e.t)+(e.u?hu(e.u):'')+'</td><td>'+(e.photo?thumb(e.photo):'')+'</td><td>'+(e.lat!=null?'<button class="lnk" data-act="dayfly" data-lat="'+e.lat+'" data-lng="'+e.lng+'">на карте</button>':'—')+(e.unk?'<br><button class="lnk" data-act="addplace" data-lat="'+e.lat+'" data-lng="'+e.lng+'">+ добавить место</button>':'')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted small">Событий нет.</p>')+'</section>';
 return s}
function initDayMap(){const el=document.getElementById('daymap');if(S.map){try{S.map.remove()}catch(e){}S.map=null}if(!el||!S.dayCtx)return;
 if(typeof L==='undefined'){el.innerHTML='<div class="empty">Карта не загрузилась. Обновите страницу.</div>';return}
 const c=S.dayCtx;const map=L.map(el,{scrollWheelZoom:true});S.map=map;
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
 const ll=[];const sel=S.tripSel;let fit=null;
 if(c.trips&&c.trips.length){c.trips.forEach(t=>{const line=t.pts.map(p=>[p.lat,p.lng]);const on=sel==null||sel===t.i;
   L.polyline(line,{color:'#fff',weight:on?8:4,opacity:on?.9:.25}).addTo(map);L.polyline(line,{color:t.c,weight:on?5:3,opacity:on?.95:.3}).addTo(map);ll.push(...line);if(sel===t.i)fit=line;
   if(!on)return;
   // стрелки направления и номер поездки
   // стрелки ставим по пройденному расстоянию, а не по числу точек: на длинной поездке их больше, и они идут ровно
   const n=t.pts.length;const cum=[0];for(let k=1;k<n;k++)cum.push(cum[k-1]+(distM(t.pts[k-1],t.pts[k])||0));const tot=cum[n-1];
   const cnt=tot<150?0:Math.max(2,Math.min(sel===t.i?26:12,Math.round(tot/(sel===t.i?350:700))));
   for(let a=1,k=1;a<=cnt;a++){const d=tot*a/(cnt+1);while(k<n-1&&cum[k]<d)k++;let i0=k-1,i1=k;while(i0>0&&distM(t.pts[i0],t.pts[i1])<25)i0--;while(i1<n-1&&distM(t.pts[i0],t.pts[i1])<25)i1++;
    const p0=t.pts[i0],p1=t.pts[i1];if(!(distM(p0,p1)>5))continue;const ang=Math.atan2((p1.lng-p0.lng)*Math.cos(p0.lat*Math.PI/180),p1.lat-p0.lat)*180/Math.PI;
    L.marker([t.pts[k].lat,t.pts[k].lng],{interactive:false,icon:L.divIcon({className:'',html:'<div class="arrow" style="transform:rotate('+ang.toFixed(0)+'deg);background:'+t.c+'"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 2 13.5 13H2.5z" fill="#fff"/></svg></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:100}).addTo(map)}
   if(t.far)L.marker([t.far.lat,t.far.lng],{icon:L.divIcon({className:'',html:'<div class="mk" style="background:#fff;color:'+t.c+';border-color:'+t.c+'">↩ '+fHM(t.far.at)+'</div>',iconSize:null,iconAnchor:[11,11]}),zIndexOffset:400}).bindTooltip('Дальняя точка поездки '+(t.i+1)+': '+fHM(t.far.at)+', '+fDist(t.farD)+' от старта').addTo(map);
   (t.short||[]).forEach(z=>L.marker([z.lat,z.lng],{icon:L.divIcon({className:'',html:'<div class="mk sm" style="background:'+t.c+'">'+Math.round(z.dur/60000)+uMin()+'</div>',iconSize:null,iconAnchor:[9,9]}),zIndexOffset:350}).bindTooltip('Остановка '+fDur(z.dur)+' ('+fHM(z.at)+'–'+fHM(z.end)+')').addTo(map));
   const mid=t.pts[Math.floor(n*.35)];L.marker([mid.lat,mid.lng],{icon:L.divIcon({className:'',html:'<div class="mk" style="background:'+t.c+'">'+(t.i+1)+'</div>',iconSize:null,iconAnchor:[11,11]}),zIndexOffset:300}).bindTooltip(fHM(t.from)+'–'+(t.live?'сейчас':fHM(t.to))+' · '+h(t.fromT)+' → '+h(t.toT)+' · '+n1(t.km)+' км').addTo(map)})}
 else if(c.pts.length>1){const line=c.pts.map(p=>[p.lat,p.lng]);L.polyline(line,{color:'#2c67a6',weight:4,opacity:.75}).addTo(map);ll.push(...line)}
 if(c.live&&c.pts.length){const lp=c.pts[c.pts.length-1];L.marker([lp.lat,lp.lng],{icon:L.divIcon({className:'',html:'<div class="nowdot'+(Date.now()-lp.at<6*60000?'':' old')+'"></div>',iconSize:[20,20],iconAnchor:[10,10]}),zIndexOffset:2000}).bindTooltip(Date.now()-lp.at<6*60000?'Сейчас здесь · '+fHM(lp.at):'Последняя точка '+fHM(lp.at)+' · '+fDur(Date.now()-lp.at)+' назад, новых данных с телефона нет',{permanent:true,direction:'top',offset:[0,-8]}).addTo(map)}
 c.bad.forEach(p=>L.circleMarker([p.lat,p.lng],{radius:5,color:'#c23d2c',fillOpacity:.8}).bindTooltip('Подмена GPS, '+fHM(p.at)).addTo(map));
 c.ev.filter(e=>e.lat!=null).forEach(e=>{const mk=L.marker([e.lat,e.lng],{icon:L.divIcon({className:'',html:'<div class="mk" style="background:'+e.c+'">'+h(e.lbl)+'</div>',iconSize:null,iconAnchor:[11,11]}),zIndexOffset:e.bad?1000:e.stop?500:0}).addTo(map);
  mk.bindPopup(()=>'<b>'+fHM(e.at)+'</b> '+h(e.t)+(e.u?hu(e.u):'')+(e.photo&&S.urls[e.photo]?'<img src="'+h(S.urls[e.photo])+'" alt="Фото">':''));ll.push([e.lat,e.lng])});
 if(fit||ll.length)map.fitBounds(fit||ll,{padding:[30,30],maxZoom:16});else{const o=office();map.setView(o?[o.lat,o.lng]:[40.18,44.51],12)}
 // карта обновилась сама (пришли новые точки) — оставляем тот же масштаб и место, куда смотрел руководитель
 if(S.keepView){try{map.setView(S.keepView.c,S.keepView.z,{animate:false})}catch(e){}S.keepView=null}}

/* ---------- фото работ ---------- */
function vPhotos(){const from=perFrom(S.per);const list=S.wph.filter(w=>w.at>=from&&(!S.empF||w.masterId===S.empF)).sort((a,b)=>b.at-a.at);
 const g={};list.forEach(w=>{const k=w.masterId+'|'+dayStart(w.at)+'|'+String(w.object||'').trim().toLowerCase();(g[k]=g[k]||[]).push(w)});
 const groups=Object.values(g).sort((a,b)=>b[0].at-a[0].at);
 // офисные фото работ не делают — их дни здесь не считаем
 const shs=S.shifts.filter(x=>x.startAt>=from&&x.endAt&&(!S.empF||x.masterId===S.empF)&&x.endAt-x.startAt>3*36e5&&(tech(x.masterId)||{}).kind!=='office');const empty=shs.filter(sh=>!S.wph.some(w=>w.masterId===sh.masterId&&w.at>=sh.startAt&&w.at<=sh.endAt));
 let s=atop('Фото работ')+fbar([['Сотрудник',empSel()],['Период',perSeg()]]);
 s+='<div class="kgrid">'+kpi(list.length,'фото')+kpi(groups.length,'объектов по дням')+kpi(groups.filter(x=>!x.some(w=>w.kind==='after')).length,'объектов без фото «после»',groups.some(x=>!x.some(w=>w.kind==='after')))+'</div>';
 // список «дни без фото работ» убран по просьбе директора
 s+='<section class="card">'+(groups.length?groups.map(gr=>{const w0=gr[gr.length-1];const m=tech(w0.masterId);const pts=gr.filter(w=>w.loc);let spread=0;pts.forEach(x=>pts.forEach(y=>{const d=distM(x.loc,y.loc);if(d>spread)spread=d}));
  const fl=[];if(!gr.some(w=>w.kind==='after'))fl.push({lv:'warn',t:'Нет фото «после»'});if(!gr.some(w=>w.kind==='before'))fl.push({lv:'warn',t:'Нет фото «до»'});if(spread>500)fl.push({lv:'bad',t:'Фото одного объекта сделаны в местах, далёких друг от друга ('+fDist(spread)+')'});
  return '<div class="pgrp"><div class="row between wrapx"><div><b>'+h(w0.object||'Без названия')+'</b><div class="tiny muted">'+h(m?m.name:'—')+' · '+fDay(w0.at)+', '+fHM(w0.at)+'–'+fHM(gr[0].at)+' · '+gr.length+' фото</div></div><div class="row wrapx">'+(w0.loc?'<a class="chip c-muted" href="'+mapUrl(w0.loc)+'" target="_blank" rel="noopener">на карте</a>':'')+'<button class="btn ghost sm" data-act="dayopen" data-id="'+h(w0.masterId)+'" data-v="'+ymd(w0.at)+'">Маршрут дня</button></div></div>'+
   (fl.length?'<div>'+flagCell(fl)+'</div>':'')+'<div class="pgrid">'+gr.slice().reverse().map(w=>'<figure>'+thumb(w.path,'thumb lg')+'<figcaption class="tiny muted">'+WK[w.kind]+' '+fHM(w.at)+(w.offline?'<br><span style="color:var(--warn)">без сети, отправлено '+fHM(w.sentAt)+'</span>':'')+'</figcaption></figure>').join('')+'</div>'+(gr.some(w=>w.note)?'<p class="small" style="margin:0">'+gr.filter(w=>w.note).map(w=>hu(w.note)).join(' · ')+'</p>':'')+'</div>'}).join(''):'<div class="empty" style="padding:18px"><p>Фото работ за этот период нет.</p></div>')+'</section>';
 return s}

// Виды отклонений: «не явился» и «связь пропала» — отдельными заметными группами
const ICATS=[['absent','Не явился','var(--bad)'],['conn','Связь пропала','var(--info)'],['late','Опоздания','#f0a31a'],['stop','Долгие стоянки','#8a6be0'],['other','Остальное','var(--muted)']];
const icat=i=>/^Нет отметки о приходе/.test(i.t)?'absent':/^Маршрут не записывался|^По GPS|сигнал/.test(i.t)?'conn':/^Опоздание/.test(i.t)?'late':/^Стоянка/.test(i.t)?'stop':'other';
function vIssues(){const lv=S.ilv||'bad',per=S.iper||'week',cat=S.icat||'';const t0=dayStart(Date.now());const from=per==='today'?t0:per==='month'?monthStart():t0-6*864e5;
 const base=allIssues(from).filter(i=>(lv==='all'||i.lv==='bad')&&(!S.kindF||(i.who&&kindOk(i.who))));          // период + важность
 const byEmp=base.filter(i=>!cat||icat(i)===cat);                          // для сводки по людям
 const byCat=base.filter(i=>!S.empF||i.who===S.empF);                      // для плиток по видам
 const list=base.filter(i=>(!S.empF||i.who===S.empF)&&(!cat||icat(i)===cat)).sort((a,b)=>b.at-a.at);
 const nb=allIssues(from).filter(i=>i.lv==='bad'&&(!S.empF||i.who===S.empF)).length;
 let s=back('Сводка','a-dash')+atop('Отклонения','');
 s+=fbar([['Сотрудник',empSel()],['Период',segOf([['today','Сегодня'],['week','7 дней'],['month','Месяц']],per,'iper')],['Какие отклонения',segOf([['bad','Серьёзные ('+nb+')'],['all','Все']],lv,'ilv')],['Тип работы',kindSeg()]]);
 // плитки по видам — нажимаются, работают как фильтр
 s+='<div class="rtiles k5">'+ICATS.map(c=>{const n=byCat.filter(i=>icat(i)===c[0]).length;return '<button class="rtile ibtn'+(cat===c[0]?' on':'')+'" data-act="icat" data-v="'+c[0]+'" style="--ic:'+c[2]+'"><span class="idot"></span><div style="min-width:0"><b data-noi18n>'+n+'</b><span>'+c[1]+'</span></div></button>'}).join('')+'</div>';
 // короткая сводка: у кого сколько
 const emps=approved().filter(m=>kindOk(m.id)).map(m=>{const L=byEmp.filter(i=>i.who===m.id);return {m,L,bad:L.filter(i=>i.lv==='bad').length}}).filter(e=>e.L.length).sort((a,b)=>b.bad-a.bad||b.L.length-a.L.length);
 s+='<div class="row between"><h2>У кого сколько</h2><span class="muted small">нажмите на сотрудника, чтобы видеть только его</span></div>'+(emps.length?'<div class="igrid">'+emps.map(e=>'<button class="icard'+(S.empF===e.m.id?' on':'')+'" data-act="iemp" data-id="'+h(e.m.id)+'"><div class="row between" style="gap:10px"><b class="iname">'+h(e.m.name)+'</b><span class="inum'+(e.bad?' bad':'')+'" data-noi18n>'+e.L.length+'</span></div><div class="ichips">'+ICATS.map(c=>{const n=e.L.filter(i=>icat(i)===c[0]).length;return n?'<span class="ichip" style="--ic:'+c[2]+'">'+c[1]+' <em data-noi18n>'+n+'</em></span>':''}).join('')+'</div></button>').join('')+'</div>':'<div class="empty">Отклонений нет.</div>');
 // подробный список, по группам
 const fname=S.empF?(tech(S.empF)||{}).name:'';
 s+='<div class="row between" style="margin-top:6px"><h2>Подробно'+(fname?': <span data-noi18n>'+h(fname)+'</span>':'')+'</h2>'+((S.empF||cat)?'<button class="btn ghost sm" data-act="ireset">Показать всё</button>':'')+'</div>';
 if(!list.length)s+='<section class="card"><div class="empty">Отклонений нет.</div></section>';
 else ICATS.forEach(c=>{const L=list.filter(i=>icat(i)===c[0]);if(!L.length)return;
  s+='<section class="card igroup" style="--ic:'+c[2]+'"><div class="row between"><h3><span class="idot"></span>'+c[1]+'</h3><span class="chip" data-noi18n>'+L.length+'</span></div><div class="ilist2">'+L.slice(0,150).map(i=>{const m=tech(i.who);return '<div class="irow2" role="button" tabindex="0" data-act="ago" data-v="'+i.go[0]+'" data-id="'+h(i.go[1]||'')+'"><span class="sev '+(i.lv==='bad'?'bad':'warn')+'"></span><span class="grow" style="min-width:0"><b class="iname">'+h(m?m.name:'Общее')+'</b><span class="itxt">'+ft(i)+'</span><span class="tiny muted">'+h(i.kind)+' · '+fDay(i.at)+'</span></span>'+mapBtn(i)+'<span class="iarr" data-noi18n>→</span></div>'}).join('')+'</div></section>'});
 return s}

/* ---------- места ---------- */
function unknownSpots(){const from=dayStart(Date.now())-6*864e5;const cl=[];
 S.shifts.filter(sh=>sh.startAt>=from).forEach(sh=>stopsOf(sh.masterId,sh.startAt,sh.endAt||Date.now()).filter(z=>z.place.k==='unknown').forEach(z=>{let c=cl.find(c=>distM(c,z)<=200);if(!c){c={lat:z.lat,lng:z.lng,n:0,dur:0,who:new Set(),last:0};cl.push(c)}c.n++;c.dur+=z.dur;c.who.add(sh.masterId);if(z.at>c.last)c.last=z.at}));
 return cl.sort((a,b)=>b.dur-a.dur)}
// заказы объекта, которые ещё ждут оплату (из кассы или от работника)
function plOrders(x){const L=((S.exp&&S.exp.rows)||[]).filter(e=>e.place_id===x.id);if(!L.length)return '';
 return '<div class="ordl">'+L.map(e=>'<div class="small"><b style="color:var(--ok)">'+money(e.amount)+'</b> <span class="muted">'+(e.kind==='bank'?'ждём на банк':e.kind==='cash'?'ждём наличными':'ждём')+'</span>'+(e.ack_status==='wait'?' <span style="color:var(--warn)">· ⏳ ждёт подтверждения работника</span>':e.ack_status==='ok'?' <span style="color:var(--ok)">· ✓ работник подтвердил</span>':e.ack_status==='dispute'?' <span style="color:var(--bad)">· ⚠️ работник оспорил</span>':'')+((e.amount_total||e.amount)>e.amount?' <span class="muted">· получено</span> <b>'+money(e.amount_total-e.amount)+'</b> <span class="muted">из</span> <b>'+money(e.amount_total)+'</b>':'')+(e.due?' · <span class="muted">срок</span> <span data-noi18n>'+h(String(e.due).split('-').reverse().join('.'))+'</span>':'')+(e.staff_id||e.brought_name?' · <span class="muted">принёс:</span> <b data-noi18n>'+h(e.brought_name||(tech(e.staff_id)||{}).name||'—')+'</b>':'')+'</div>').join('')+'</div>'}
/* ---------- объекты: стадии и закрытые поля (place_admin) ---------- */
const PSTG=[['Չափագրում հայտ','Չափագրում','Վիգեն, Արսեն, Վարդան'],['Նախագծային փուլ','Նախագիծ','Հայկուհի · ըստ անհրաժեշտության'],['Բանկային կամ պայմանագրային փուլ','Պայմանագիր','Թամարա'],['ՀԷՑ փուլ','ՀԷՑ','Թամարա'],['Առաքում','Առաքում','Վարդան, Արսեն'],['Տեղադրում','Տեղադրում','Արսեն'],['Բանկային','Բանկային','Թամարա']];
const paOf=id=>(S.pa&&S.pa[id])||null;
const paNum=v=>{const x=parseFloat(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return isFinite(x)?x:null};
function stageBar(n){return '<div class="stb">'+PSTG.map((_,i)=>'<i class="'+(i<n?'d':i===n?'n':'')+'"></i>').join('')+'</div>'}
function stageLine(a){const n=a?a.stage:0;return '<div class="row between small"><span class="muted">'+(n>=7?'Завершён':'<span>Стадия</span> <span data-noi18n>'+(n+1)+' / 7</span>')+'</span>'+(n<7?'<b data-noi18n>'+PSTG[n][1]+'</b>':'<b style="color:var(--ok)">✓</b>')+'</div>'+stageBar(n)}
function paCardBits(x){if(x.kind!=='client')return '';const a=paOf(x.id);const left=a&&a.builders_ask!=null?(+a.builders_ask||0)-(+a.builders_paid||0):null;
 return stageLine(a)+(a&&(a.price!=null||left!=null||a.team)?'<div class="pakv">'+(a.team?'<div><span>Группа</span><b data-noi18n>'+h(a.team)+'</b></div>':'')+(a.price!=null?'<div><span>Цена работы</span><b data-noi18n>'+money(+a.price)+'</b></div>':'')+(left!=null?'<div><span>Осталось строителям</span><b data-noi18n style="color:var(--warn)">'+money(left)+'</b></div>':'')+'</div>':'')}
function paBlock(x){if(x.kind!=='client')return '';if(S.paMissing)return '<div class="flag warn">'+I.alert+'<span>Стадии и расчёты не подключены: нужно обновление базы (migration_place_admin.sql).</span></div>';
 const a=paOf(x.id)||{stage:0,stage_log:[]};const n=a.stage;const f=S.form;if(!f.pa||f.pa.id!==x.id)f.pa={id:x.id,price:a.price==null?'':Math.round(a.price),ask:a.builders_ask==null?'':Math.round(a.builders_ask),paid:a.builders_paid==null?'':Math.round(a.builders_paid),team:a.team||'',login:a.inv_login||'',pass:a.inv_pass||''};const p=f.pa;
 const lg={};(a.stage_log||[]).forEach(l=>{lg[l.stage]=l});const ask=paNum(p.ask),paid=paNum(p.paid)||0;
 let s='<div class="cols2"><section class="card"><div class="row between"><h2>Стадии</h2><span class="muted small" data-noi18n>'+(n>=7?'':(n+1)+' / 7')+'</span></div><div class="stl">'+PSTG.map((g,i)=>{const st=i<n?'d':i===n?'n':'';const l=lg[i+1];return '<div class="sti '+st+'"><span class="dot">'+(i<n?'✓':'')+'</span><div class="grow"><b data-noi18n>'+g[0]+'</b><div class="tiny muted" data-noi18n>'+g[2]+(l?' · '+fDay(ms(l.at)):'')+'</div></div>'+(i===n?'<span class="chip c-warn">сейчас</span>':'')+'</div>'}).join('')+'</div>'+
  '<div class="row wrapx" style="margin-top:10px">'+(n<7?'<button class="btn primary" data-act="pastage" data-id="'+h(x.id)+'" data-v="1">'+(n===6?'Завершить объект':'Передать на следующую стадию')+'</button>':'<span class="chip c-ok">Объект завершён</span>')+(n>0?'<button class="btn ghost sm" data-act="pastage" data-id="'+h(x.id)+'" data-v="-1">Вернуть на шаг назад</button>':'')+'</div></section>';
 const fld=(k,l,ph,type)=>'<div class="field"><label for="pa-'+k+'">'+l+'</label><input id="pa-'+k+'" class="inp'+(type==='num'?' num':'')+'" data-pa="'+k+'" '+(type==='num'?'inputmode="numeric" ':'')+'type="text" name="pa-'+k+'-'+x.id.slice(0,6)+'" '+(type==='pass'&&!S.paShow?'style="-webkit-text-security:disc;text-security:disc" ':'')+'value="'+h(p[k])+'" placeholder="'+(ph||'')+'" autocomplete="off" data-lpignore="true" data-1p-ignore spellcheck="false"></div>';
 s+='<section class="card"><h2>Деньги и группа</h2>'+fld('team','Какая группа делает работу','Արսեն, Վարդան')+'<div class="cols">'+fld('price','Цена работы, ֏','','num')+fld('ask','Просят строители, ֏','','num')+fld('paid','Заплачено строителям, ֏','','num')+'</div>'+
  (ask!=null?'<div class="paleft"><span>Осталось заплатить строителям</span><b data-noi18n>'+money(ask-paid)+'</b></div>':'')+
  '<h2 style="margin-top:14px">Инвертор</h2><div class="cols">'+fld('login','Логин','')+fld('pass','Пароль','','pass')+'</div><div class="row wrapx"><button class="btn primary" data-act="pasave" data-id="'+h(x.id)+'">Сохранить</button><button class="btn ghost sm" data-act="pashow">'+(S.paShow?'Скрыть пароль':'Показать пароль')+'</button></div><p class="tiny muted" style="margin:8px 0 0">Эти данные видят только администраторы.</p></section></div>';
 return s}
function vPlaces(){const f=S.form;if(!f.pl)f.pl={kind:'client',radius:'200'};const pl=f.pl;const sp=unknownSpots();const fv=S.firmV==='ae'||S.firmV==='eb'?S.firmV:'';const fok=x=>!fv||x.firm===fv;const showForm=!!(pl.id||pl.ll||S.plOpen);if(!pl.id&&pl.firm==null&&fv)pl.firm=fv;
 const ll=pl.ll!=null?pl.ll:'';
 const od=S.places.filter(x=>placeStats(x).overdue);
 let s=atop('Объекты',showForm?'<button class="btn ghost sm" data-act="plopen" data-v="">Скрыть форму</button>':'<button class="btn primary" data-act="plopen" data-v="1">＋ Добавить объект</button>');
 if(od.length)s+='<div class="flag warn">'+I.alert+'<span>Просрочено плановое обслуживание: '+od.map(x=>'<button class="lnk" data-act="ago" data-v="a-place" data-id="'+h(x.id)+'">'+h(x.name)+'</button>').join(', ')+'</span></div>';
 if(showForm)s+='<p class="tiny muted" style="margin:0 4px 8px">Чтобы добавить место, нажмите на карту или вставьте координаты из Google Maps. Стоянки в этих местах не считаются подозрительными.</p>';
 if(showForm)s+='<div class="cols2"><section class="card tight"><div id="plmap" class="daymap" role="img" aria-label="Карта мест"></div></section>'+
  '<section class="card"><h2>'+(pl.id?'Изменить место':'Новое место')+'</h2>'+
  '<div class="field"><label for="p-name">Название (клиент, объект, магазин)</label><input id="p-name" class="inp" data-pl="name" value="'+h(pl.name||'')+'" placeholder="Ашот Петросян, Абовян"></div>'+
  '<div class="field"><label for="p-firm">Фирма</label><select id="p-firm" class="inp" data-pl="firm"><option value="">— не указана —</option>'+['ae','eb','common'].map(k=>'<option value="'+k+'"'+(pl.firm===k?' selected':'')+(k==='common'?'':' data-noi18n')+'>'+FIRMS[k][0]+'</option>').join('')+'</select></div>'+
  '<div class="cols"><div class="field"><label for="p-kind">Тип</label><select id="p-kind" class="inp" data-pl="kind">'+Object.keys(PLK).map(k=>'<option value="'+k+'"'+(pl.kind===k?' selected':'')+'>'+PLK[k][0]+'</option>').join('')+'</select></div>'+
  '<div class="field"><label for="p-rad">Радиус, м</label><input id="p-rad" class="inp num" type="number" data-pl="radius" value="'+h(pl.radius||'200')+'"></div></div>'+
  '<div class="field"><label for="p-ll">Координаты</label><input id="p-ll" class="inp" data-pl="ll" value="'+h(ll)+'" placeholder="нажмите на карту или вставьте 40.18110, 44.51360"></div>'+
  (pl.kind==='client'||!pl.kind?'<div class="cols"><div class="field"><label for="p-cn">Клиент (имя)</label><input id="p-cn" class="inp" data-pl="client_name" value="'+h(pl.client_name||'')+'"></div><div class="field"><label for="p-ph">Телефон клиента</label><input id="p-ph" class="inp" data-pl="phone" value="'+h(pl.phone||'')+'" placeholder="+374 ..."></div></div>'+
  '<div class="field"><label for="p-ad">Адрес</label><input id="p-ad" class="inp" data-pl="address" value="'+h(pl.address||'')+'"></div>'+
  '<div class="cols"><div class="field"><label for="p-kw">Мощность станции, кВт</label><input id="p-kw" class="inp num" data-pl="power_kw" value="'+h(pl.power_kw||'')+'"></div><div class="field"><label for="p-in">Дата монтажа</label><input id="p-in" class="inp" type="date" data-pl="installed_at" value="'+h(pl.installed_at||'')+'"></div><div class="field"><label for="p-sm">Обслуживание раз в, мес</label><input id="p-sm" class="inp num" data-pl="service_months" value="'+h(pl.service_months||'')+'" placeholder="пусто — не нужно"></div></div>':'')+
  '<div class="field"><label for="p-note">Заметка</label><input id="p-note" class="inp" data-pl="note" value="'+h(pl.note||'')+'"></div>'+
  '<div class="row wrapx"><button class="btn primary" data-act="plsave">'+(pl.id?'Сохранить':'Добавить место')+'</button>'+(pl.id||pl.ll?'<button class="btn ghost" data-act="plclear">Очистить</button>':'')+'</div></section></div>';
 if(fv){const nf=S.places.concat(S.placesNoLL||[]).filter(x=>!x.firm).length;if(nf)s+='<div class="flag warn">'+I.alert+'<span>Показаны только объекты выбранной фирмы. Без фирмы: <b data-noi18n>'+nf+'</b>. <button class="lnk" data-act="firmv" data-v="">Показать все</button> и отметить фирму на карточке.</span></div>'}
 if(sp.length)s+='<section class="card"><div class="row between"><h2>Неизвестные стоянки за 7 дней</h2><span class="muted small">если это объект клиента или магазин, добавьте его</span></div><div class="tblw flat"><table class="tbl"><thead><tr><th class="l">Где</th><th>Раз</th><th>Всего времени</th><th class="l">Кто</th><th>Последний раз</th><th></th></tr></thead><tbody>'+
  sp.slice(0,30).map(c=>'<tr><td class="l"><span class="tiny muted" data-noi18n>'+c.lat.toFixed(5)+', '+c.lng.toFixed(5)+'</span> <a class="maplink" href="'+mapUrl(c)+'" target="_blank" rel="noopener">'+I.pin+'<span>Показать на карте</span></a></td><td>'+c.n+'</td><td>'+fDur(c.dur)+'</td><td class="l">'+[...c.who].map(id=>h((tech(id)||{}).name||'—')).join(', ')+'</td><td>'+fT(c.last)+'</td><td><button class="btn ghost sm" data-act="addplace" data-lat="'+c.lat+'" data-lng="'+c.lng+'">Добавить место</button></td></tr>').join('')+'</tbody></table></div></section>';
 const nol=(S.placesNoLL||[]).filter(fok);const PL=S.places.filter(fok);
 if(nol.length)s+='<section class="card hreq"><h2 style="margin:0 0 6px">Без места · <span data-noi18n>'+nol.length+'</span></h2><p class="tiny muted" style="margin:0 0 4px">Пока точки на карте нет, объект не участвует в маршрутах.</p>'+nol.map(x=>{const E=((S.exp&&S.exp.rows)||[]).filter(e=>e.place_id===x.id).reduce((q,e)=>q+(+e.amount||0),0);return '<div class="hreqrow"><div style="min-width:0"><b data-noi18n>'+h(x.name)+'</b> '+firmChip(x.firm)+'<div class="small muted">'+[x.client_name,x.address].filter(Boolean).map(v=>'<span data-noi18n>'+h(v)+'</span>').join(' · ')+(E?(x.client_name||x.address?' · ':'')+'<span>ждём оплату</span> <b data-noi18n>'+money(E)+'</b>':'')+'</div></div><button class="btn primary sm" data-act="pledit" data-id="'+h(x.id)+'">📍 Указать место</button></div>'}).join('')+'</section>';
 const cl=PL.filter(x=>x.kind==='client');const stOf=x=>{const a=paOf(x.id);return a?a.stage:0};const sf=S.plStage;
 s+='<div class="stc">'+PSTG.map((g,i)=>'<button class="'+(sf===i?'on':'')+'" data-act="plstage" data-v="'+i+'"><b data-noi18n>'+cl.filter(x=>stOf(x)===i).length+'</b><span data-noi18n>'+g[1]+'</span></button>').join('')+'<button class="'+(sf===7?'on':'')+'" data-act="plstage" data-v="7"><b data-noi18n>'+cl.filter(x=>stOf(x)===7).length+'</b><span>Завершены</span></button><button class="all'+(sf==null?' on':'')+'" data-act="plstage" data-v=""><b data-noi18n>'+PL.length+'</b><span>Все</span></button></div>';
 const PL2=sf==null?PL:cl.filter(x=>stOf(x)===sf);
 s+='<div class="row between"><h2>'+(sf==null?'Все места':sf===7?'Завершены':'<span data-noi18n>'+PSTG[sf][0]+'</span>')+' ('+PL2.length+')</h2></div>'+(PL2.length?'<div class="plgrid">'+PL2.map(x=>{const st=placeStats(x);
   return '<article class="plc"><div class="row between" style="gap:10px;align-items:flex-start"><div style="min-width:0"><b class="iname">'+h(x.name)+'</b> '+firmCell('place',x.id,x.firm)+'<div class="small muted">'+(PLK[x.kind]||PLK.other)[0]+(x.client_name?' · '+h(x.client_name):'')+(x.phone?' · <span data-noi18n>'+h(x.phone)+'</span>':'')+'</div>'+(x.note?'<div class="tiny muted">'+hu(x.note)+'</div>':'')+(x.origin&&x.origin!=='admin'?'<div class="tiny" style="margin-top:3px">'+(Date.now()-ms(x.created_at)<7*864e5?'<span class="chip c-ok" style="margin-right:6px">новый</span>':'')+'<span class="muted">добавил(а): <span data-noi18n>'+h(x.created_by_name||'')+'</span>'+(x.origin==='cashier'?' (касса)':' (работник)')+' · '+fDay(ms(x.created_at))+'</span></div>':'')+'</div>'+(st.due?'<span class="chip '+(st.overdue?'c-bad':st.soon?'c-warn':'c-ok')+'">'+(st.overdue?'просрочено':'до '+fDay(st.due))+'</span>':'')+'</div>'+
    paCardBits(x)+plOrders(x)+'<div class="small muted"><span>Визитов</span>: <b data-noi18n>'+(st.visits||0)+'</b>'+(st.last?' · '+fDay(st.last):'')+(st.eq?' · <span>Оборуд.</span>: <b data-noi18n>'+st.eq+'</b>':'')+'</div>'+
    '<div class="plbtns"><button class="btn dark sm" data-act="ago" data-v="a-place" data-id="'+h(x.id)+'">Открыть</button><a class="btn ghost sm" href="'+mapUrl(x)+'" target="_blank" rel="noopener">Карта</a><details class="plmore"><summary aria-label="Ещё">⋯</summary><div><button class="maplink" data-act="pledit" data-id="'+h(x.id)+'">Изменить</button><button class="maplink" data-act="pltask" data-id="'+h(x.id)+'">Задача</button><button class="maplink del" data-act="pldel" data-id="'+h(x.id)+'">Удалить</button></div></details></div></article>'}).join('')+'</div>':'<p class="muted small">Пока ни одного места.</p>');
 return s}
function plLL(){const m=String((S.form.pl||{}).ll||'').match(/(-?\d+[.,]\d+)\s*[, ]\s*(-?\d+[.,]\d+)/);return m?{lat:+m[1].replace(',','.'),lng:+m[2].replace(',','.')}:null}
function initPlacesMap(){const el=document.getElementById('plmap');if(S.map){try{S.map.remove()}catch(e){}S.map=null}if(!el)return;
 if(typeof L==='undefined'){el.innerHTML='<div class="empty">Карта не загрузилась. Обновите страницу.</div>';return}
 const map=L.map(el);S.map=map;L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
 const col={client:'#2c8a57',supplier:'#2c67a6',warehouse:'#123a33',other:'#7c8a85'};const ll=[];
 S.places.forEach(x=>{L.circle([x.lat,x.lng],{radius:+x.radius||200,color:col[x.kind]||'#7c8a85',weight:2,fillOpacity:.15}).bindTooltip(h(x.name)).addTo(map);ll.push([x.lat,x.lng])});
 const o=office();if(o){L.circle([o.lat,o.lng],{radius:+S.cfg.office_radius||150,color:'#e9a11b',weight:2,fillOpacity:.15}).bindTooltip('Офис').addTo(map);ll.push([o.lat,o.lng])}
 const cur=plLL();if(cur){L.circle([cur.lat,cur.lng],{radius:+S.form.pl.radius||200,color:'#c23d2c',weight:2,dashArray:'5 5',fillOpacity:.1}).addTo(map);map.setView([cur.lat,cur.lng],16)}
 else if(ll.length)map.fitBounds(ll,{padding:[30,30],maxZoom:15});else map.setView([40.18,44.51],12);
 map.on('click',ev=>{S.form.pl=S.form.pl||{};S.form.pl.ll=ev.latlng.lat.toFixed(6)+', '+ev.latlng.lng.toFixed(6);render(true);const n=document.getElementById('p-name');if(n&&!n.value)n.focus()})}

/* ---------- задачи на день ---------- */
function vTasksDay(){const date=S.taskDate||ymd(Date.now());S.taskDate=date;const f=S.form;if(!f.tk)f.tk={emp:S.empF||'',place:''};const tk=f.tk;
 const list=S.tasks.filter(t=>t.day===date&&(!S.empF||t.masterId===S.empF)&&t.status!=='cancelled');
 const bar='<div class="daybar">'+empSel()+'<button class="btn ghost sm" data-act="tdshift" data-v="-1" aria-label="Предыдущий день">←</button><input type="date" class="inp" data-act="tdate" value="'+h(date)+'"><button class="btn ghost sm" data-act="tdshift" data-v="1" aria-label="Следующий день">→</button></div>';
 let s=atop('Задачи на день',bar);s+='<div class="filters"><button data-act="tmode" data-v="open">← Все задачи</button><button class="on">На день (GPS)</button></div>';
 s+='<div class="card tight"><p class="small" style="margin:0">Сотрудник видит задачи на главном экране: кнопка «Маршрут» ведёт в Google Maps, «Выполнено» — только с фото на месте. Расстояние до места проверяет сервер. Невыполненные задачи попадают в отклонения на следующий день.</p></div>';
 s+=taskForm(tk,date,true);
 const by={};list.forEach(t=>{(by[t.masterId]=by[t.masterId]||[]).push(t)});
 s+=Object.keys(by).length?Object.keys(by).map(id=>{const m=tech(id);const ts=by[id];const dn=ts.filter(t=>t.status==='done').length;
  return '<section class="card"><div class="row between"><h2>'+h(m?m.name:'—')+'</h2><div class="row"><span class="chip '+(dn===ts.length?'c-ok':'c-info')+'">'+dn+' из '+ts.length+'</span><button class="btn ghost sm" data-act="dayopen" data-id="'+h(id)+'" data-v="'+h(date)+'">Маршрут дня</button></div></div><div class="tblw flat"><table class="tbl"><thead><tr><th class="l">Задача</th><th class="l">Место</th><th class="l">Статус</th><th>Фото</th><th class="l">Отклонения</th><th></th></tr></thead><tbody>'+
   ts.map(t=>{const pl=S.places.find(p=>p.id===t.place_id);return '<tr><td class="l wrapc"><b>'+hu(t.title)+'</b>'+(t.origin==='cashier'?'<div class="tiny" style="color:var(--info,#2c67a6)">Задание дала касса: <b>'+h(t.by_name||'')+'</b></div>':'')+(t.note?'<div class="tiny muted">'+hu(t.note)+'</div>':'')+(t.done_note?'<div class="tiny">Сотрудник: '+hu(t.done_note)+'</div>':'')+'</td><td class="l">'+(pl?'<a href="'+mapUrl(pl)+'" target="_blank" rel="noopener">'+h(pl.name)+'</a>':'—')+'</td><td class="l">'+(t.status==='done'?'<span class="chip c-ok">выполнено '+fHM(t.dAt)+'</span>'+(t.done_dist!=null?'<div class="tiny muted">'+fDist(t.done_dist)+' от места</div>':''):'<span class="chip c-warn">не выполнено</span>')+'</td><td>'+(t.done_photo?thumb(t.done_photo):'—')+'</td><td class="l wrapc">'+flagCell(taskFlags(t))+'</td><td>'+(t.status==='new'?'<button class="btn ghost sm" data-act="tdel" data-id="'+h(t.id)+'">Отменить</button>':'')+'</td></tr>'}).join('')+'</tbody></table></div></section>'}).join(''):'<div class="empty" style="padding:18px"><p>На этот день задач нет.</p></div>';
 return s}

/* ---------- разговоры с клиентами ---------- */
const MOOD={positive:['доволен','c-ok'],neutral:['спокоен','c-muted'],negative:['недоволен','c-bad']};
const TKST={new:['ждёт обработки','c-muted'],processing:['ИИ готовит отчёт','c-info'],done:['отчёт готов','c-ok'],error:['ошибка обработки','c-bad']};
function talkFlags(t){const a=S.talkAi[t.id];const f=[];if(a)(a.flags||[]).forEach(x=>f.push({lv:x.level==='bad'?'bad':'warn',t:'Разговор: ',u:(window.ARLANG==='hy'&&x.text_hy)||x.text}));if(a&&a.mood==='negative')f.push({lv:'warn',t:'Разговор: клиент недоволен'});if(t.status==='error')f.push({lv:'warn',t:'Разговор не обработан ИИ'});return f}
function vTalks(){const from=perFrom(S.per);const tf=S.tf||'all';let list=(S.talks||[]).filter(t=>t.at>=from&&(!S.empF||t.masterId===S.empF));
 const nFlag=list.filter(t=>talkFlags(t).some(f=>f.lv==='bad')).length;const nNeg=list.filter(t=>(S.talkAi[t.id]||{}).mood==='negative').length;const mins=list.reduce((a,t)=>a+(t.duration_s||0),0)/60;
 if(tf==='flags')list=list.filter(t=>talkFlags(t).length);else if(tf==='err')list=list.filter(t=>t.status!=='done');
 const F=[['all','Все'],['flags','С флагами'],['err','Без отчёта']];
 let s=atop('Разговоры с клиентами')+fbar([['Сотрудник',empSel()],['Период',perSeg()],['Показать',chipsOf(F,tf,'tfilter')]]);
 if(S.talksMissing)return s+'<div class="flag warn">'+I.alert+'<span>Раздел ещё не включён на сервере. Выполните в Supabase файл migration_talks.sql и разверните функцию talk-ai.</span></div>';
 s+='<div class="kgrid">'+kpi(list.length,'записей')+kpi(Math.round(mins),'минут разговоров')+kpi(nFlag,'с серьёзными флагами',nFlag>0)+kpi(nNeg,'клиент недоволен',nNeg>0)+'</div>';
 s+='<div class="card tight"><p class="small" style="margin:0">Сотрудник записывает разговор на объекте только после того, как отметил согласие клиента. ИИ распознаёт армянскую речь, переводит на русский и делает отчёт. Флаги: работа или оплата мимо компании, несогласованные обещания, недовольство клиента. Распознавание бывает с ошибками — спорные места проверяйте по записи.</p></div>';
 s+=list.length?list.map(t=>{const m=tech(t.masterId);const a=S.talkAi[t.id];const sm0=(a&&a.summary)||{};const sm=window.ARLANG==='hy'&&sm0.hy?Object.assign({},sm0,sm0.hy):sm0;const st=TKST[t.status]||TKST.new;const fl=talkFlags(t);
  const li=x=>Array.isArray(x)&&x.length?'<ul style="margin:4px 0 0;padding-left:18px">'+x.map(i=>'<li>'+hu(i)+'</li>').join('')+'</ul>':'<span class="muted">—</span>';
  return '<section class="card"><div class="row between wrapx"><div><b>'+h(t.object||'Без объекта')+'</b><div class="tiny muted">'+h(m?m.name:'—')+' · '+fT(t.at)+' · '+Math.max(1,Math.round((t.duration_s||0)/60))+' мин'+(t.loc?' · <a href="'+mapUrl(t.loc)+'" target="_blank" rel="noopener">где</a>':'')+'</div></div><div class="row wrapx">'+(t.consent?'<span class="chip c-ok">клиент согласен</span>':'<span class="chip c-bad">нет согласия</span>')+'<span class="chip '+st[1]+'">'+st[0]+'</span>'+(a&&a.mood?'<span class="chip '+MOOD[a.mood][1]+'">клиент '+MOOD[a.mood][0]+'</span>':'')+'</div></div>'+
   audioEl(t.path)+
   (fl.length?'<div>'+fl.map(f=>'<div class="flag '+f.lv+'">'+I.alert+'<span>'+h(f.t.replace(/^Разговор: /,''))+'</span></div>').join('')+'</div>':'')+
   (a?'<dl class="kv"><dt>Кратко</dt><dd>'+hu(sm.summary||'—')+'</dd><dt>Проблема</dt><dd>'+hu(sm.problem||'—')+'</dd><dt>Сделано</dt><dd>'+hu(sm.done||'—')+'</dd><dt>Обещания</dt><dd>'+li(sm.promises)+'</dd><dt>Цена</dt><dd>'+hu(sm.price||'—')+'</dd><dt>Дальше</dt><dd>'+li(sm.next_steps)+'</dd></dl>'+
    '<details><summary class="small">Расшифровка на русском</summary><p class="small" style="white-space:pre-wrap">'+hu(a.transcript_ru||'—')+'</p></details><details><summary class="small">Оригинал на армянском</summary><p class="small" lang="hy" style="white-space:pre-wrap">'+hu(a.transcript||'—')+'</p></details>':'')+
   (t.status==='error'&&t.error?'<p class="tiny" style="color:var(--bad)">'+h(t.error)+'</p>':'')+
   '<div class="row wrapx">'+(t.status!=='processing'?'<button class="btn ghost sm" data-act="talkai" data-id="'+h(t.id)+'">'+(t.status==='done'?'Обработать заново':'Сделать отчёт')+'</button>':'<span class="tiny muted">Отчёт обычно готов через 1–2 минуты</span>')+'<button class="btn ghost sm" data-act="dayopen" data-id="'+h(t.masterId)+'" data-v="'+ymd(t.at)+'">Маршрут дня</button></div></section>'}).join(''):'<div class="empty" style="padding:18px"><p>Записей за этот период нет.</p></div>';
 return s}

/* ---------- карточка объекта ---------- */
const EQK={panel:'Панели',inverter:'Инвертор',battery:'Аккумулятор',mount:'Крепёж',meter:'Счётчик',other:'Другое'};
function placeEvents(x){const ev=[];const near=p=>p.loc&&distM(p.loc,x)<=(+x.radius||200)+100;const byId=p=>p.place_id===x.id;
 S.wph.filter(w=>byId(w)||(!w.place_id&&near(w))).forEach(w=>ev.push({at:w.at,k:'photo',who:w.masterId,t:'Фото работ ('+WK[w.kind]+')'+(w.note?': '+w.note:''),photo:w.path}));
 S.tasks.filter(t=>t.place_id===x.id&&t.status!=='cancelled').forEach(t=>ev.push({at:t.dAt||ymdTs(t.day)+9*36e5,k:'task',who:t.masterId,t:'Задача: '+t.title+(t.status==='done'?' — выполнена':' — не выполнена'),photo:t.done_photo}));
 (S.talks||[]).filter(t=>byId(t)||(!t.place_id&&near(t))).forEach(t=>{const a=S.talkAi[t.id];ev.push({at:t.at,k:'talk',who:t.masterId,t:'Разговор '+Math.max(1,Math.round((t.duration_s||0)/60))+' мин'+(a&&a.summary&&a.summary.summary?': '+a.summary.summary:'')})});
 S.buys.filter(b=>byId(b)||(b.dest!=='warehouse'&&!b.place_id&&b.delivered_lat!=null&&distM({lat:b.delivered_lat,lng:b.delivered_lng},x)<=(+x.radius||200)+100)).forEach(b=>ev.push({at:b.at,k:'buy',who:b.masterId,t:(b.source==='warehouse'?'Материал со склада: ':'Закупка '+money(b.amount)+': ')+(b.lines||[]).map(l=>l.name+' '+n1(l.qty)+(l.unit?' '+l.unit:'')).join(', ')}));
 S.tickets.filter(t=>t.loc&&distM(t.loc,x)<=(+x.radius||200)+100).forEach(t=>ev.push({at:t.times&&t.times.done||t.createdAt,k:'ticket',who:t.techId,t:'Заказ '+t.num+': '+(CATS[t.category]||t.category)+' — '+((ST[t.status]||[t.status])[0])}));
 return ev.sort((a,b)=>b.at-a.at)}
function placeStats(x){const ev=placeEvents(x);const days=new Set(ev.filter(e=>e.k!=='buy').map(e=>dayStart(e.at)));const last=ev.length?ev[0].at:null;const eq=S.equip.filter(e=>e.place_id===x.id).reduce((a,e)=>a+(+e.qty||1),0);
 let due=null,overdue=false,soon=false;if(x.kind==='client'&&x.service_months>0){const base=last||(x.installed_at?ymdTs(x.installed_at):null);if(base){const d=new Date(base);d.setMonth(d.getMonth()+x.service_months);due=d.getTime();overdue=due<Date.now();soon=!overdue&&due-Date.now()<14*864e5}}
 return{visits:days.size,last,eq,due,overdue,soon,ev}}
function vPlace(){const x=S.places.find(p=>p.id===S.view.p.id);if(!x)return back('Объекты','a-places')+'<div class="empty">Объект не найден</div>';
 const st=placeStats(x);const eq=S.equip.filter(e=>e.place_id===x.id);const f=S.form;if(!f.eq)f.eq={kind:'panel',qty:'1'};const e=f.eq;
 const buys=st.ev.filter(v=>v.k==='buy').length;const talks=st.ev.filter(v=>v.k==='talk').length;
 let s=back('Объекты','a-places')+'<div class="atop"><div><h1>'+h(x.name)+'</h1><div class="row wrapx"><span class="chip c-muted">'+(PLK[x.kind]||PLK.other)[0]+'</span>'+(x.client_name?'<span>'+h(x.client_name)+'</span>':'')+(x.phone?'<a class="chip c-info" href="tel:'+h(String(x.phone).replace(/[^\d+]/g,''))+'">'+h(x.phone)+'</a>':'')+(x.address?'<span class="muted">'+h(x.address)+'</span>':'')+'<a class="chip c-muted" href="'+mapUrl(x)+'" target="_blank" rel="noopener">на карте</a></div></div><div class="row wrapx"><button class="btn ghost sm" data-act="pltask" data-id="'+h(x.id)+'">Задача</button><button class="btn ghost sm" data-act="pledit" data-id="'+h(x.id)+'">Изменить</button><button class="btn danger sm" data-act="pldel" data-id="'+h(x.id)+'">Удалить</button></div></div>';
 s+=paBlock(x);
 s+='<div class="kgrid">'+kpi(x.power_kw!=null?n1(x.power_kw)+' кВт':'—','мощность'+(x.installed_at?', монтаж '+fDay(ymdTs(x.installed_at)):''))+kpi(st.visits,'визитов'+(st.last?', последний '+fDay(st.last):''))+kpi(st.due?(st.overdue?'просрочено':fDay(st.due)):'—','плановое обслуживание'+(x.service_months?' раз в '+x.service_months+' мес':''),st.overdue)+kpi(buys+(talks?' · '+talks:''),'закупок'+(talks?' · разговоров':''))+'</div>';
 s+='<section class="card"><div class="row between"><h2>Оборудование</h2><span class="muted small">мастер видит этот список в приложении</span></div>'+(eq.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th class="l">Тип</th><th class="l">Модель</th><th class="l">Серийный №</th><th>Кол-во</th><th>Установлено</th><th>Гарантия до</th><th class="l">Заметка</th><th></th></tr></thead><tbody>'+
  eq.map(q=>{const wexp=q.warranty_until&&ymdTs(q.warranty_until)<Date.now();return '<tr><td class="l">'+(EQK[q.kind]||q.kind)+'</td><td class="l"><b>'+h(q.model)+'</b></td><td class="l">'+h(q.serial||'—')+'</td><td>'+q.qty+'</td><td>'+(q.installed_at?fDay(ymdTs(q.installed_at)):'—')+'</td><td class="'+(wexp?'over':'')+'">'+(q.warranty_until?fDay(ymdTs(q.warranty_until)):'—')+'</td><td class="l">'+h(q.note||'')+'</td><td><button class="btn ghost sm" data-act="eqdel" data-id="'+h(q.id)+'">Убрать</button></td></tr>'}).join('')+'</tbody></table></div>':'<p class="muted small">Пока ничего не записано.</p>')+
  '<div class="cols" style="margin-top:8px"><div class="field"><label for="e-k">Тип</label><select id="e-k" class="inp" data-eq="kind">'+Object.keys(EQK).map(k=>'<option value="'+k+'"'+(e.kind===k?' selected':'')+'>'+EQK[k]+'</option>').join('')+'</select></div><div class="field"><label for="e-m">Модель</label><input id="e-m" class="inp" data-eq="model" value="'+h(e.model||'')+'" placeholder="Huawei SUN2000-10KTL"></div><div class="field"><label for="e-s">Серийный №</label><input id="e-s" class="inp" data-eq="serial" value="'+h(e.serial||'')+'"></div></div>'+
  '<div class="cols"><div class="field"><label for="e-q">Кол-во</label><input id="e-q" class="inp num" type="number" data-eq="qty" value="'+h(e.qty||'1')+'"></div><div class="field"><label for="e-i">Установлено</label><input id="e-i" class="inp" type="date" data-eq="installed_at" value="'+h(e.installed_at||'')+'"></div><div class="field"><label for="e-w">Гарантия до</label><input id="e-w" class="inp" type="date" data-eq="warranty_until" value="'+h(e.warranty_until||'')+'"></div></div>'+
  '<div class="field"><label for="e-n">Заметка</label><input id="e-n" class="inp" data-eq="note" value="'+h(e.note||'')+'"></div><button class="btn primary" style="align-self:flex-start" data-act="eqadd" data-id="'+h(x.id)+'">Добавить оборудование</button></section>';
 const ic={photo:'camera',task:'check',talk:'mic',buy:'box',ticket:'list'};
 s+='<section class="card"><h2>История объекта</h2>'+(st.ev.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>Когда</th><th class="l">Сотрудник</th><th class="l">Что</th><th>Фото</th></tr></thead><tbody>'+st.ev.slice(0,200).map(v=>'<tr><td>'+fT(v.at)+'</td><td class="l">'+h((tech(v.who)||{}).name||'—')+'</td><td class="l wrapc"><span class="ico" style="display:inline-flex;vertical-align:middle;margin-right:6px">'+I[ic[v.k]]+'</span>'+h(v.t)+'</td><td>'+(v.photo?thumb(v.photo):'')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted small">Выездов на этот объект ещё не было.</p>')+'</section>';
 return s}

/* ---------- живая карта: где все сейчас ---------- */
function liveRows(){const t0=dayStart(Date.now());return approved().map(m=>{const sh=S.shifts.find(x=>x.masterId===m.id&&!x.endAt);const p=S.live.find(x=>x.staff_id===m.id);const age=p?Date.now()-p.at:null;
 const st=!sh?'off':isOff(m.id)?'office':!p||age>20*60000?'lost':age>5*60000?'stale':'ok';
 const pl=p?placeOf(m.id,p):null;const km=sh?shiftGps(sh):null;
 return{m,sh,p,age,st,pl,km,flags:sh?shiftFlags(sh).filter(f=>f.lv==='bad'):[]}})}
const LST={ok:['на связи','c-ok','#2c8a57'],stale:['давно не было точек','c-warn','#b86d06'],lost:['связь потеряна','c-bad','#c23d2c'],office:['в офисе (отметка с компьютера)','c-info','#2c67a6'],off:['не на работе','c-muted','#7c8a85']};
function vLive(){const rows=liveRows();const on=rows.filter(r=>r.sh);const lost=on.filter(r=>r.st==='lost').length;
 let s=atop('Где все сейчас','<span class="muted small">обновляется каждую минуту · '+fHM(Date.now())+'</span>');
 if(S.registryMissing)s+='<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_registry.sql — без него карта и журнал не работают.</span></div>';
 const lf=S.liveF||'';const lfOk=r=>!lf||(lf==='on'?!!r.sh:lf==='ok'?(r.sh&&r.st==='ok'):lf==='lost'?(r.sh&&r.st==='lost'):lf==='client'?(r.sh&&r.pl&&r.pl.k==='client'):true);
 s+='<div class="kgrid">'+kpiFl(on.length+' из '+rows.length,'на работе',false,'livef','on',lf==='on')+kpiFl(on.filter(r=>r.st==='ok').length,'на связи',false,'livef','ok',lf==='ok')+kpiFl(lost,'связь потеряна',lost>0,'livef','lost',lf==='lost')+kpiFl(on.filter(r=>r.pl&&r.pl.k==='client').length,'у клиентов',false,'livef','client',lf==='client')+'</div>';
 if(lost)s+='<div class="flag warn">'+I.alert+'<span>Связь потеряна: '+on.filter(r=>r.st==='lost').map(r=>h(r.m.name)+(r.p?' (последняя точка '+fHM(r.p.at)+')':' (точек нет)')).join(', ')+'. Обычно телефон усыпил приложение или выключен GPS — позвоните и попросите открыть приложение.</span></div>';
 s+='<section class="card tight"><div id="livemap" class="daymap" role="img" aria-label="Карта: где сотрудники сейчас"></div><div class="dlegend">'+Object.keys(LST).map(k=>'<span><i style="background:'+LST[k][2]+'"></i>'+LST[k][0]+'</span>').join('')+'</div></section>';
 s+='<div class="tmg">'+rows.filter(lfOk).sort((a,b)=>(a.sh?0:1)-(b.sh?0:1)).map(r=>'<article class="tmc" style="cursor:default"><div class="row" style="gap:10px"><span class="ava" data-noi18n>'+h(initials(r.m.name))+'</span><div class="grow"><b data-noi18n>'+h(r.m.name)+'</b><div><span class="chip '+LST[r.st][1]+'">'+LST[r.st][0]+'</span>'+(r.p&&r.p.mocked?' <span class="chip c-bad">подмена GPS</span>':'')+'</div></div></div><div class="row between small"><span class="muted">'+(r.sh?'<span>пришёл</span> <b data-noi18n>'+fHM(r.sh.startAt)+'</b>':'—')+'</span><span>'+(r.km!=null?'<b data-noi18n>'+n1(r.km)+'</b> км':'')+'</span></div><div class="small"><span class="muted">Где:</span> <b>'+(r.pl?h(r.pl.t):'—')+'</b>'+(r.p?' <span class="muted">· <span data-noi18n>'+fHM(r.p.at)+'</span></span>':'')+'</div>'+(r.flags.length?'<details class="tiny tmd"><summary>Есть замечание</summary><div>'+h(r.flags[0].t)+'</div></details>':'')+'<div class="row wrapx" style="gap:6px;margin-top:auto">'+(r.p?'<button class="btn ghost sm" data-act="livefly" data-lat="'+r.p.lat+'" data-lng="'+r.p.lng+'">На карте</button>':'')+'<button class="btn ghost sm" data-act="day" data-id="'+h(r.m.id)+'">Маршрут</button>'+(r.m.phone?'<a class="btn ghost sm" href="tel:+'+h(String(r.m.phone).replace(/\D/g,''))+'">Позвонить</a>':'')+'</div></article>').join('')+'</div>';
 return s}
function initLiveMap(){const el=document.getElementById('livemap');if(S.map){try{S.liveView={c:S.map.getCenter(),z:S.map.getZoom()}}catch(e){}try{S.map.remove()}catch(e){}S.map=null}if(!el)return;
 if(typeof L==='undefined'){el.innerHTML='<div class="empty">Карта не загрузилась. Обновите страницу.</div>';return}
 const map=L.map(el);S.map=map;L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
 const o=office();if(o)L.circle([o.lat,o.lng],{radius:+S.cfg.office_radius||150,color:'#e9a11b',weight:2,fillOpacity:.15}).bindTooltip('Офис').addTo(map);
 S.places.filter(x=>x.kind==='client').forEach(x=>L.circle([x.lat,x.lng],{radius:+x.radius||200,color:'#2c8a57',weight:1,fillOpacity:.08}).bindTooltip(h(x.name)).addTo(map));
 const ll=[];liveRows().filter(r=>r.p&&r.sh).forEach(r=>{const c=LST[r.st][2];
  L.marker([r.p.lat,r.p.lng],{icon:L.divIcon({className:'',html:'<div class="mk'+(r.st==='lost'?'':' mkp')+'" style="background:'+c+';--pc:'+(c[0]==='#'&&c.length===7?[1,3,5].map(k=>parseInt(c.substr(k,2),16)).join(','):'44,138,87')+';height:26px;font-size:12px">'+h(initials(r.m.name))+'</div>',iconSize:null,iconAnchor:[14,13]}),zIndexOffset:r.st==='lost'?1000:0}).addTo(map)
   .bindPopup('<b>'+h(r.m.name)+'</b><br>'+LST[r.st][0]+', '+fHM(r.p.at)+(r.pl?'<br>'+h(r.pl.t):'')+(r.km!=null?'<br>'+n1(r.km)+' км сегодня':''));ll.push([r.p.lat,r.p.lng])});
 if(S.liveView&&S.liveView.c)map.setView(S.liveView.c,S.liveView.z);else if(ll.length)map.fitBounds(ll,{padding:[40,40],maxZoom:15});else map.setView(o?[o.lat,o.lng]:[40.18,44.51],12)}

/* ---------- журнал действий ---------- */
const LTBL={storage:'Хранилище',staff:'Сотрудник',purchases:'Закупка',tasks:'Задача',config:'Настройки',places:'Объект',equipment:'Оборудование',tickets:'Заказ',talks:'Разговор',fuel:'Заправка',admins:'Администратор'};
const LACT={cleanup:'очистил(а)',insert:'добавил(а)',update:'изменил(а)',delete:'удалил(а)',reset_pin:'сбросил(а) PIN-код',rename:'переименовал(а)',archive:'отправил(а) в архив',delete_full:'удалил(а) полностью',restore:'вернул(а) из архива'};
const LHIDE=['done_at','archived_at','created_at','updated_at','id','lat','lng','acc','device','photo','path','shift_id','report_at','seen_at'];
const LFLD={fuel_rate:'ставка за 1 км',price_lpg:'цена газа',price_petrol:'цена бензина',price_diesel:'цена дизеля',price_methane:'цена метана',fuel_type:'топливо',firm:'фирма',is_cashier:'кассир',web_access:'вход с компьютера',kind:'тип работы',sat_start:'начало субботы',sat_end:'конец субботы',name:'имя',status:'статус',note:'заметка',norm_approved:'утверждённый расход',norm_claimed:'заявленный расход',fuel_card:'топливная карта',car_model:'машина',car_plate:'номер',tank_l:'бак',amount:'сумма',accepted_lines:'принято',shortage:'недостача',accept_note:'комментарий приёмки',title:'задача',day:'день',place_id:'объект',staff_id:'сотрудник',office_lat:'широта офиса',office_lng:'долгота офиса',office_wifi:'Wi-Fi офиса',office_radius:'радиус офиса',client_radius:'радиус у клиента',work_start:'начало дня',work_end:'конец дня',office_phone:'телефон офиса',warehouse_lat:'широта склада',warehouse_lng:'долгота склада',purchase_max_hours:'срок сдачи закупки',long_stop_min:'долгая стоянка',stop_min:'стоянка от',photo_max_age_min:'фото действительно',company:'компания',radius:'радиус',kind:'тип',lat:'широта',lng:'долгота',address:'адрес',phone:'телефон',client_name:'клиент',model:'модель',serial:'серийный №',qty:'кол-во',price:'цена',device_id:'телефон (привязка)',active:'активно',service_months:'обслуживание раз в',power_kw:'мощность',installed_at:'монтаж',warranty_until:'гарантия'};
const SVAL={field:'выездной',lpg:'газ',petrol:'бензин',diesel:'дизель',methane:'метан',client:'клиент',office:'офис',report:'отчёт сдан',ae:'Arev Energy',eb:'EnergoBuild',common:'общее',pending:'ждёт',approved:'принят',rejected:'отклонён',blocked:'приостановлен',bought:'куплено',partial:'остаток',delivered:'сдано',accepted:'принято',cancelled:'отменено',new:'новая',done:'выполнена'};
const lval=v=>v==null?'—':typeof v==='object'?h(JSON.stringify(v)).slice(0,120):typeof v==='boolean'?(v?'да':'нет'):h(String(SVAL[v]!=null?SVAL[v]:v)).slice(0,120);
function logChanges(x){const c=x.changes;if(!c||typeof c!=='object')return '';if(x.action==='update'){return Object.keys(c).filter(k=>!LHIDE.includes(k)).map(k=>'<div class="tiny"><b>'+h(LFLD[k]||k)+'</b>: '+lval(c[k]&&c[k].from)+' → '+lval(c[k]&&c[k].to)+'</div>').join('')}
 const keys=Object.keys(c).filter(k=>c[k]!=null&&c[k]!==''&&!LHIDE.includes(k)).slice(0,6);return keys.map(k=>'<span class="tiny muted">'+h(LFLD[k]||k)+': '+lval(c[k])+'</span>').join(' · ')}
/* ---------- касса: выдачи наличных, подтверждение получателем, остаток ---------- */
const CPUR=()=>{const a=S.cfg&&S.cfg.cash_purposes;return Array.isArray(a)&&a.length?a:['Закупка материалов','Командировка','Топливо','Зарплата / аванс','Прочее']};
const cashLive=()=>(S.cash||[]).filter(x=>!x.voided_at);
const cashBal=()=>typeof S.cashBalSrv==='number'&&!isNaN(S.cashBalSrv)?S.cashBalSrv:cashLive().reduce((a,x)=>a+(x.kind==='topup'?x.amount:-x.amount),0)-(S.reqs||[]).filter(r=>r.status==='approved').reduce((a,r)=>a+(+r.amount_approved||+r.amount_asked||0),0);
const cashPend=()=>cashLive().filter(x=>x.kind==='issue'&&x.status==='pending');
const cashLate=()=>cashPend().filter(x=>Date.now()-x.at>(+S.cfg.cash_confirm_hours||24)*36e5);
const CERR={BAD_AMOUNT:'Неверная сумма',NEED_NOTE:'Впишите причину',NOT_FOUND:'Запись не найдена или уже обработана',CANNOT_VOID:'Эту запись отменить нельзя',NOT_CASHIER:'Нет прав кассира'};
const cashErr=r=>{const m=r.error?r.error.message:(r.data&&r.data.error)||'';return m?(CERR[m]||('Ошибка: '+m)):''};
// файлы, прикреплённые кассиром к приходу (договор, счёт, фото чека)
function cashFiles(x){return Array.isArray(x.files)&&x.files.length?'<div class="tiny" style="display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:2px">'+x.files.map(f=>'<button class="linkbtn" data-act="fopen" data-path="'+h(f.path)+'">📎 <span data-noi18n>'+h(f.name||'файл')+'</span></button>').join('')+'</div>':''}
/* ---------- машины сотрудника: основная (в настройках) + дополнительные ---------- */
function vehCard(m){if(S.vehicles==null)return '';const L=S.vehicles.filter(v=>v.staff_id===m.id);const f=S.form,ed=f.vid?L.find(v=>v.id===f.vid):null,open=S.vehAdd===m.id||ed;
 const days=id=>S.shifts.filter(z=>z.masterId===m.id&&(z.vehicle_id||null)===id).length;
 let s='<section class="card"><div class="row between wrapx"><h2 style="margin:0">Машины</h2>'+(open?'':'<button class="btn dark sm" data-act="vehnew" data-id="'+h(m.id)+'">'+I.plus+'Добавить машину</button>')+'</div>'+
  '<div class="prow"><div class="grow"><b data-noi18n>'+h(m.car_model||'—')+'</b>'+(m.car_plate?' <span class="muted" data-noi18n>'+h(m.car_plate)+'</span>':'')+' <span class="chip">основная</span><div class="tiny muted">'+(fuelRate(m)?'<span data-noi18n>'+n1(fuelRate(m)/100)+' ֏</span> за 1 км':'ставка за 1 км не задана')+' · рабочих дней: <span data-noi18n>'+days(null)+'</span> · меняется в настройках сотрудника</div></div></div>'+
  L.map(v=>'<div class="prow"'+(v.active?'':' style="opacity:.55"')+'><div class="grow"><b data-noi18n>'+h(v.name)+'</b>'+(v.plate?' <span class="muted" data-noi18n>'+h(v.plate)+'</span>':'')+(v.active?'':' <span class="chip c-muted">не используется</span>')+'<div class="tiny muted">'+((FUELT.find(x=>x[0]===v.fuel_type)||['',''])[1])+(v.norm?' · расход <span data-noi18n>'+n1(v.norm)+'</span>/100 км':'')+' · '+(vehRate(v,m)?'<span data-noi18n>'+n1(vehRate(v,m)/100)+' ֏</span> за 1 км'+(+v.fuel_rate?'':(+v.norm?'':' (как у основной)')):'ставка за 1 км не задана')+' · рабочих дней: <span data-noi18n>'+days(v.id)+'</span>'+(v.created_by_name?' · добавил(а): '+hu(v.created_by_name):'')+'</div></div><button class="btn ghost sm" data-act="vehedit" data-id="'+h(v.id)+'">Изменить</button></div>').join('');
 if(open)s+='<div class="ordl" style="background:var(--surface-2);padding:12px"><b>'+(ed?'Изменить машину':'Новая машина')+'</b><div class="cols" style="margin-top:8px">'+
  '<div class="field"><label for="v-n">Марка и модель</label><input id="v-n" class="inp" data-f="vn" maxlength="80" value="'+h(f.vn||'')+'"></div>'+
  '<div class="field"><label for="v-p">Номер</label><input id="v-p" class="inp" data-f="vp" maxlength="20" value="'+h(f.vp||'')+'"></div>'+
  '<div class="field"><label for="v-f">Топливо</label><select id="v-f" class="inp" data-f="vf">'+FUELT.map(x=>'<option value="'+x[0]+'"'+((f.vf||'petrol')===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></div></div><div class="cols">'+
  '<div class="field"><label for="v-o">Расход на 100 км</label><input id="v-o" class="inp" data-f="vo" inputmode="decimal" value="'+h(f.vo||'')+'"></div>'+
  '<div class="field"><label for="v-r">Ставка за 1 км, ֏ (если своя)</label><input id="v-r" class="inp" data-f="vr" inputmode="decimal" placeholder="пусто — расход × цена топлива" value="'+h(f.vr||'')+'"></div>'+
  (ed?'<div class="field"><label for="v-a">Используется</label><select id="v-a" class="inp" data-f="va"><option value="1"'+(f.va!=='0'?' selected':'')+'>да</option><option value="0"'+(f.va==='0'?' selected':'')+'>нет, убрать из выбора</option></select></div>':'')+'</div>'+
  '<div class="row"><button class="btn primary" data-act="vehsave" data-id="'+h(m.id)+'">Сохранить</button><button class="btn ghost" data-act="vehcancel">Отмена</button></div></div>';
 return s+'</section>'}
/* ---------- заявки (воронка): замер → кассир → банк → подтверждение работника → объект ---------- */
const LD_ST={new:['у кассира','c-warn'],fix:['работник вернул на исправление','c-bad'],bank:['в банке','c-info'],confirm:['ждёт подтверждения работника','c-warn'],object:['стала объектом','c-ok'],closed:['не состоялась','c-muted']};
function vLeads(){let s=atop('Заявки');
 if(S.leads==null)return s+'<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_leads.sql.</span></div>';
 const st=k=>S.leads.filter(x=>x.stage===k),sum=L=>L.reduce((a,x)=>a+(x.price||0),0);
 const T=(k,l)=>{const L=st(k);return '<div class="kpi"><b class="num" data-noi18n>'+L.length+'</b><span>'+l+'</span><div class="tiny muted" data-noi18n>'+money(sum(L))+'</div></div>'};
 s+='<div class="kgrid">'+T('new','у кассира')+T('bank','в банке')+T('confirm','ждут подтверждения работника')+T('object','стали объектом')+'</div>';
 const by={};S.leads.forEach(x=>{const g=by[x.staff_id]||(by[x.staff_id]={n:x.staff_name,all:0,obj:0,cl:0});g.all++;if(x.stage==='object')g.obj++;if(x.stage==='closed')g.cl++});
 const B=Object.values(by);if(B.length)s+='<section class="card"><h2>По сотрудникам</h2><div class="tblw flat"><table class="tbl"><thead><tr><th>Сотрудник</th><th>Замеров</th><th>Стали объектом</th><th>Не состоялись</th><th>В работе</th></tr></thead><tbody>'+B.sort((a,b)=>b.all-a.all).map(g=>'<tr><td><b data-noi18n>'+h(g.n||'—')+'</b></td><td data-noi18n>'+g.all+'</td><td data-noi18n>'+g.obj+'</td><td data-noi18n>'+g.cl+'</td><td data-noi18n>'+(g.all-g.obj-g.cl)+'</td></tr>').join('')+'</tbody></table></div></section>';
 const card=x=>{const c=LD_ST[x.stage]||LD_ST.new;const days=Math.floor((Date.now()-ms(x.stage==='bank'&&x.bank_at?x.bank_at:x.created_at))/864e5);
  return '<div class="prow"><div class="grow" style="min-width:0"><b data-noi18n>'+h(x.client_name||'—')+'</b>'+(x.phone?' <span class="muted" data-noi18n>'+h(x.phone)+'</span>':'')+' · <b data-noi18n>'+(x.price?money(x.price):'—')+'</b>'+(x.price0&&x.price0!==x.price?' <span class="tiny" style="color:var(--warn)">(работник предлагал: <span data-noi18n>'+money(x.price0)+'</span>)</span>':'')+
   '<div class="tiny muted">замер: <span data-noi18n>'+h(x.staff_name||'')+'</span> · '+fT(ms(x.created_at))+(x.credit?' · '+(x.bank_name?'<span data-noi18n>'+h(x.bank_name)+'</span>':'банк')+(x.bank_amount?' · одобрено <span data-noi18n>'+money(x.bank_amount)+'</span>':''):'')+(x.stage!=='object'&&x.stage!=='closed'&&days>=3?' · <span style="color:var(--warn)">ждёт дней: <span data-noi18n>'+days+'</span></span>':'')+(x.lat!=null?' · <a href="https://www.google.com/maps?q='+(+x.lat).toFixed(6)+','+(+x.lng).toFixed(6)+'" target="_blank" rel="noopener">📍 На карте</a>':'')+'</div>'+
   (x.equipment?'<div class="small" style="white-space:pre-wrap;overflow-wrap:anywhere" data-noi18n>'+h(x.equipment)+'</div>':'')+(x.equipment0&&x.equipment0!==x.equipment?'<details class="tiny" style="color:var(--warn)"><summary>работник предлагал другое</summary><div style="white-space:pre-wrap" data-noi18n>'+h(x.equipment0)+'</div></details>':'')+
   (x.note?'<div class="small muted" style="white-space:pre-wrap;overflow-wrap:anywhere" data-noi18n>'+h(x.note)+'</div>':'')+(x.stage==='fix'&&x.fix_note?'<div class="small" style="color:var(--bad)">↩️ <span data-noi18n>'+h(x.fix_note)+'</span></div>':'')+(x.stage==='closed'&&x.closed_reason?'<div class="small muted" data-noi18n>'+h(x.closed_reason)+'</div>':'')+
   ((x.photos||[]).length?'<div class="tiny" style="display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:2px">'+x.photos.map((p,i)=>'<button class="linkbtn" data-act="fopen" data-path="'+h(p.path)+'">📷 <span data-noi18n>'+(i+1)+'</span></button>').join('')+'</div>':'')+
   ((x.log||[]).length?'<details class="tiny muted" style="margin-top:4px"><summary>История <span data-noi18n>('+x.log.length+')</span></summary>'+x.log.map(l=>'<div style="padding:2px 0">'+fT(ms(l.at))+' · <b data-noi18n>'+h(l.by||'')+'</b>: <span data-noi18n>'+h(l.text||'')+'</span></div>').join('')+'</details>':'')+
   '</div><div class="pside"><span class="chip '+c[1]+'">'+c[0]+'</span>'+(x.stage==='confirm'?'<button class="btn primary sm" data-act="ldok" data-id="'+h(x.id)+'">Подтвердить за работника</button>':'')+(x.stage!=='object'&&x.stage!=='closed'?'<button class="btn ghost sm" data-act="ldclose" data-id="'+h(x.id)+'">Не состоялась</button>':'')+'</div></div>'};
 const live=S.leads.filter(x=>x.stage!=='object'&&x.stage!=='closed'),done=S.leads.filter(x=>x.stage==='object'||x.stage==='closed');
 s+='<section class="card"><h2>В работе <span class="muted small" data-noi18n>'+live.length+'</span></h2>'+(live.length?live.map(card).join(''):'<p class="muted">Сейчас заявок в работе нет. Они появятся, когда работник отправит замер из приложения.</p>')+'</section>';
 if(done.length)s+='<section class="card"><h2>Завершённые <span class="muted small" data-noi18n>'+done.length+'</span></h2>'+done.slice(0,100).map(card).join('')+'</section>';
 return s}
/* ---------- отпросились на несколько часов ---------- */
const LV_ST={pending:['ждёт вашего ответа','c-warn'],approved:['разрешено','c-ok'],refused:['отказано','c-bad'],cancelled:['отменено сотрудником','c-muted']};
function lvTrip(x){if(!x.out_at)return x.status==='approved'?'<div class="tiny muted">Ещё не уходил(а) — отметка «Ухожу» не нажата</div>':'';const t=v=>fT(ms(v));
  let r='<div class="small" data-noi18n>Ушёл(ла): '+t(x.out_at)+(x.out_odo!=null?' · одометр '+x.out_odo:'')+(x.back_at?' · вернулся(лась): '+t(x.back_at)+(x.back_odo!=null?' · одометр '+x.back_odo:''):'')+'</div>';
  if(x.back_at){const km=x.back_odo!=null&&x.out_odo!=null?x.back_odo-x.out_odo:null;r+='<div class="small"><b data-noi18n>'+n1((ms(x.back_at)-ms(x.out_at))/36e5)+' ч</b> вычитается из рабочего времени'+(km!=null?', <b data-noi18n>'+km+' км</b> — из рабочих километров':'')+(x.late_min>5?' · <span class="chip c-bad">позже разрешённого на '+x.late_min+' мин</span>':'')+'</div>'}
  else r+='<div class="small"><span class="chip c-warn">ещё не вернулся(лась)</span></div>';
  return r+'<div class="row" style="gap:8px;flex-wrap:wrap">'+thumb(x.out_photo,'apimg')+(x.back_photo?thumb(x.back_photo,'apimg'):'')+'</div>'}
/* отлучки: сколько часов и км вычесть из рабочих (уход и возвращение с фото одометра) */
function lvCut(mid,a,b){let min=0,km=0;(S.leaves||[]).forEach(x=>{if(x.staff_id!==mid||x.status!=='approved'||!x.out_at)return;const o=ms(x.out_at);if(o<a||o>=b)return;const e=x.back_at?ms(x.back_at):Math.min(Date.now(),b);if(e>o)min+=(e-o)/6e4;if(x.back_odo!=null&&x.out_odo!=null&&x.back_odo>=x.out_odo)km+=x.back_odo-x.out_odo});return{min,km}}
function lvShift(x){const e=x.endAt||Math.min(Date.now(),x.startAt+16*36e5);return lvCut(x.masterId,x.startAt,e)}
function vLeaves(){let s=atop('Отпросились');
 if(S.leaves==null)return s+'<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_leaves.sql.</span></div>';
 const hm=t=>String(t||'').slice(0,5),dd=d=>String(d).split('-').reverse().join('.');
 const row=x=>{const st=LV_ST[x.status]||LV_ST.pending;return '<div class="prow"><div class="grow" style="min-width:0"><b data-noi18n>'+h(x.staff_name||(tech(x.staff_id)||{}).name||'—')+'</b> · <b data-noi18n>'+dd(x.day)+', '+hm(x.t_from)+'–'+hm(x.t_to)+'</b>'+(x.reason?'<div class="small" data-noi18n>'+h(x.reason)+'</div>':'')+
   lvTrip(x)+'<div class="tiny muted">отправлено '+fT(ms(x.created_at))+(x.decided_by?' · ответил(а): '+hu(x.decided_by)+(x.decide_note?' — <span data-noi18n>'+h(x.decide_note)+'</span>':''):'')+'</div></div>'+
   '<div class="pside"><span class="chip '+st[1]+'">'+st[0]+'</span>'+(x.status==='pending'?'<div class="row" style="gap:6px"><button class="btn primary sm" data-act="lvok" data-id="'+h(x.id)+'">Разрешить</button><button class="btn ghost sm" data-act="lvno" data-id="'+h(x.id)+'">Отказать</button></div>':'')+'</div></div>'};
 const P=S.leaves.filter(x=>x.status==='pending'),O=S.leaves.filter(x=>x.status!=='pending');
 s+='<section class="card"><h2>Ждут ответа <span class="muted small" data-noi18n>'+P.length+'</span></h2>'+(P.length?P.map(row).join(''):'<p class="muted">Новых просьб нет.</p>')+'</section>';
 s+='<section class="card"><h2>История</h2>'+(O.length?O.slice(0,100).map(row).join(''):'<p class="muted">Пока пусто.</p>')+'</section>';
 return s}
/* ---------- партнёры (Գործընկերներ): кто платит в кассу ---------- */
function prtOps(p){const nm=String(p.name||'').trim().toLowerCase();return (S.cash||[]).filter(x=>x.kind==='topup'&&!x.voided_at&&(x.partner_id===p.id||(!x.partner_id&&x.partner&&x.partner.trim().toLowerCase()===nm)))}
function vPartners(){const f=S.form;let s=atop('Партнёры');
 if(S.partners==null)return s+'<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_partners.sql — без него список партнёров не работает.</span></div>';
 const ed=f.pid?S.partners.find(x=>x.id===f.pid):null;
 s+='<section class="card"><h2>'+(ed?'Изменить партнёра':'Новый партнёр')+'</h2><div class="cols">'+
  '<div class="field"><label for="p-n">Название или имя</label><input id="p-n" class="inp" data-f="pn" maxlength="120" placeholder="фирма или человек" value="'+h(f.pn||'')+'"></div>'+
  '<div class="field"><label for="p-ph">Телефон</label><input id="p-ph" class="inp" data-f="pph" maxlength="40" inputmode="tel" value="'+h(f.pph||'')+'"></div>'+
  '<div class="field"><label for="p-t">ՀՎՀՀ</label><input id="p-t" class="inp" data-f="ptx" maxlength="40" inputmode="numeric" value="'+h(f.ptx||'')+'"></div></div>'+
  '<div class="field"><label for="p-no">Примечание</label><input id="p-no" class="inp" data-f="pno" maxlength="500" placeholder="по желанию" value="'+h(f.pno||'')+'"></div>'+
  '<div class="row"><button class="btn primary" data-act="prtsave">'+(ed?'Сохранить':'Добавить партнёра')+'</button>'+(ed||f.pn||f.pph||f.ptx||f.pno?'<button class="btn ghost" data-act="prtclear">Отмена</button>':'')+'</div></section>';
 const q=String(f.pq||'').trim().toLowerCase();
 const L=S.partners.map(p=>{const ops=prtOps(p);return{p,ops,sum:ops.reduce((a,x)=>a+x.amount,0),last:ops.reduce((a,x)=>Math.max(a,x.at),0)}})
  .filter(r=>!q||[r.p.name,r.p.phone,r.p.tax_id,r.p.note,r.p.created_by_name].join(' ').toLowerCase().includes(q)).sort((a,b)=>(b.last-a.last)||String(a.p.name).localeCompare(String(b.p.name)));
 const tot=L.reduce((a,r)=>a+r.sum,0);
 s+='<section class="card"><div class="row between wrapx"><h2 style="margin:0">Все партнёры <span class="muted small" data-noi18n>'+S.partners.length+'</span></h2><div class="row wrapx"><span class="small muted">Всего получено: <b data-noi18n>'+money(tot)+'</b></span><input id="p-q" class="inp" data-f="pq" data-act="pqf" placeholder="Поиск: имя, телефон, ՀՎՀՀ" value="'+h(f.pq||'')+'" style="max-width:260px"></div></div>'+
  (L.length?'<div class="ilist2" style="margin-top:8px">'+L.map(r=>{const p=r.p,op=S.popen===p.id;
   return '<div class="prow"><div class="grow" style="min-width:0"><b data-noi18n>'+h(p.name)+'</b>'+
    '<div class="small muted">'+[p.phone?'<span data-noi18n>'+h(p.phone)+'</span>':'',p.tax_id?'ՀՎՀՀ <span data-noi18n>'+h(p.tax_id)+'</span>':''].filter(Boolean).join(' · ')+'</div>'+
    (p.note?'<div class="small" data-noi18n>'+h(p.note)+'</div>':'')+
    '<div class="tiny muted">'+(r.ops.length?'Приходов: <span data-noi18n>'+r.ops.length+'</span> · последний '+fT(r.last):'Приходов пока нет')+(p.created_by_name?' · добавил(а): '+hu(p.created_by_name):'')+'</div>'+
    (op?'<div class="phist">'+(r.ops.length?r.ops.slice().sort((a,b)=>b.at-a.at).map(x=>'<div class="prh"><span class="small muted">'+fT(x.at)+'</span><div class="grow" style="min-width:0">'+(x.note?'<div class="small" data-noi18n>'+h(x.note)+'</div>':'')+cashFiles(x)+'<div class="tiny muted">принял(а): '+hu(x.by_name||'—')+'</div></div><b style="color:var(--ok)">+'+money(x.amount)+'</b></div>').join(''):'<p class="muted small">Приходов пока нет.</p>')+'</div>':'')+
    '</div><div class="pside"><b class="pamt" data-noi18n>'+money(r.sum)+'</b><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn ghost sm" data-act="prtopen" data-id="'+h(p.id)+'">'+(op?'Скрыть':'История')+'</button><button class="btn ghost sm" data-act="prtedit" data-id="'+h(p.id)+'">Изменить</button></div></div></div>'}).join('')+'</div>':'<p class="muted">'+(q?'Ничего не найдено.':'Партнёров пока нет. Добавьте первого выше — или он появится сам, когда в приходе в кассу впишете нового партнёра.')+'</p>')+'</section>';
 return s}
function cashChip(x){if(x.kind==='topup')return '<span class="chip c-ok">пополнение</span>';
 if(x.voided_at)return '<span class="chip">отменено</span><div class="tiny muted">'+hu((x.void_by||'')+': '+(x.void_reason||''))+'</div>';
 if(x.status==='disputed')return '<span class="chip c-bad">оспорено</span><div class="tiny" style="color:var(--bad)">'+hu(x.dispute_note||'')+'</div>';
 if(x.status==='pending'){const late=Date.now()-x.at>(+S.cfg.cash_confirm_hours||24)*36e5;return '<span class="chip '+(late?'c-bad':'c-warn')+'">ждёт подтверждения</span><div class="tiny muted">'+ago(x.at)+'</div>'}
 return '<span class="chip c-ok">получено</span><div class="tiny muted">'+fT(x.cAt)+(x.confirmed_by_admin?' · подтвердил администратор':'')+'</div>'}
const CPERS=[['today','Сегодня'],['week','7 дней'],['prev','Прошлый месяц'],['all','Общий']];
const cashRange=()=>{const p=S.cashPer||'today',t0=dayStart(Date.now()),d=new Date();if(p==='day'&&S.cashDay){const a=new Date(S.cashDay+'T00:00:00').getTime();if(!isNaN(a))return [a,a+864e5]}return p==='week'?[t0-6*864e5,Infinity]:p==='prev'?[new Date(d.getFullYear(),d.getMonth()-1,1).getTime(),monthStart()]:p==='all'?[0,Infinity]:[t0,Infinity]};
const cashResv=()=>(S.reqs||[]).filter(r=>r.status==='approved').reduce((a,r)=>a+(+r.amount_approved||+r.amount_asked||0),0);   // директор одобрил, кассир ещё не выдал: уже вычтено из остатка
// ---------- две фирмы: одна касса, у записей метка фирмы ----------
const FIRMS={ae:['Arev Energy','AE','fae'],eb:['Energobuild','EB','feb'],common:['Общее','ОБЩ','fco']};
const firmChip=f=>{const t=FIRMS[f];return t?'<span class="ff '+t[2]+'"'+(f==='common'?'':' data-noi18n')+'>'+t[1]+'</span>':''};
function firmCell(kind,id,cur){const key=kind+':'+id,t=FIRMS[cur];
 if(S.firmEd===key)return '<span class="fpick">'+['ae','eb','common'].map(f=>'<button class="ff '+FIRMS[f][2]+'" data-act="firmset" data-k="'+kind+'" data-id="'+h(id)+'" data-v="'+f+'"'+(f==='common'?'':' data-noi18n')+'>'+FIRMS[f][1]+'</button>').join('')+(cur?'<button class="ff fno" data-act="firmset" data-k="'+kind+'" data-id="'+h(id)+'" data-v="">снять</button>':'')+'<button class="ff fno" data-act="firmopen" data-v="">✕</button></span>';
 return '<button class="ff '+(t?t[2]:'fno')+'" data-act="firmopen" data-v="'+h(key)+'"'+(t&&cur!=='common'?' data-noi18n':'')+'>'+(t?t[1]:'фирма?')+'</button>'}
const firmOk=x=>{const v=S.firmV;return !v||(v==='none'?!x.firm:x.firm===v)};
// три колонки: что принесла и потратила каждая фирма за период. Касса и остаток — общие.
function firmCard(from,to){
 const isOp=x=>x.note==='Начальный остаток';
 const L=(S.cash||[]).filter(x=>!x.voided_at&&!isOp(x)&&x.at>=from&&x.at<to);
 const E=S.exp||{rows:[],done:[],log:{}},ef={};E.rows.concat(E.done||[]).forEach(e=>{ef[e.id]=e.firm||null});
 // оплаты на банк в кассу не попадают, но это тоже приход фирмы
 const bank=[];Object.keys(E.log||{}).forEach(id=>(E.log[id]||[]).forEach(l=>{const t=ms(l.at);if(l.how==='bank'&&t>=from&&t<to)bank.push({firm:ef[id],amount:l.amount})}));
 const sum=a=>a.reduce((m,x)=>m+x.amount,0);
 const col=f=>{const t=FIRMS[f],cin=sum(L.filter(x=>x.kind==='topup'&&x.firm===f)),bk=sum(bank.filter(x=>x.firm===f)),out=sum(L.filter(x=>x.kind==='issue'&&x.firm===f)),res=cin+bk-out,wait=sum(E.rows.filter(e=>e.firm===f)),on=S.firmV===f;
  return '<button class="fcol '+t[2]+'c'+(on?' on':'')+'" data-act="firmv" data-v="'+(on?'':f)+'"><div class="fhd">'+firmChip(f)+' <b'+(f==='common'?'':' data-noi18n')+'>'+t[0]+'</b></div>'+
   '<div class="frow"><span>Приход</span><b style="color:var(--ok)" data-noi18n>+'+money(cin+bk)+'</b></div>'+(bk?'<div class="frow tiny muted"><span>из них на банк</span><span data-noi18n>'+money(bk)+'</span></div>':'')+
   '<div class="frow"><span>Расход</span><b style="color:var(--bad)" data-noi18n>−'+money(out)+'</b></div>'+
   '<div class="frow fres"><span>Результат</span><b data-noi18n>'+(res>=0?'+':'−')+money(Math.abs(res))+'</b></div>'+
   (f==='common'?'':'<div class="frow tiny muted"><span>Ждём по объектам</span><span data-noi18n>'+money(wait)+'</span></div>')+'</button>'};
 const nf=L.filter(x=>!x.firm),nfb=bank.filter(x=>!x.firm),nfw=E.rows.filter(e=>!e.firm);
 return '<section class="card tight"><div class="row wrapx" style="align-items:center;justify-content:space-between;margin-bottom:10px"><h3 style="margin:0">По фирмам за период</h3><div class="seg">'+[['','Все'],['ae','Arev Energy'],['eb','Energobuild']].map(x=>'<button class="'+((S.firmV||'')===x[0]?'on':'')+'" data-act="firmv" data-v="'+x[0]+'"'+(x[0]?' data-noi18n':'')+'>'+x[1]+'</button>').join('')+'</div></div>'+
  '<div class="fcols">'+col('ae')+col('eb')+col('common')+'</div>'+
  '<button class="fnote'+(S.firmV==='none'?' on':'')+'" data-act="firmv" data-v="'+(S.firmV==='none'?'':'none')+'"><span>Без фирмы за период:</span> <b data-noi18n>'+(nf.length+nfb.length)+'</b> <span>записей</span> · <span data-noi18n>+'+money(sum(nf.filter(x=>x.kind==='topup'))+sum(nfb))+' / −'+money(sum(nf.filter(x=>x.kind==='issue')))+'</span>'+(nfw.length?' · <span>ожидаемых без фирмы:</span> <b data-noi18n>'+nfw.length+'</b>':'')+'</button>'+
  '<p class="tiny muted" style="margin:8px 0 0">Касса одна, остаток общий. Нажмите на фирму — журнал ниже покажет только её записи. Метку фирмы у любой записи можно поставить или сменить прямо в журнале.</p></section>'}

function vCash(){const [from,to]=cashRange();const flt=S.cashSt||'';const empN=S.empF?((S.staff.find(m=>m.id===S.empF)||{}).name||''):'';
 const cashiers=S.staff.filter(m=>m.is_cashier&&m.status==='approved');
 const inPer=(S.cash||[]).filter(x=>((x.at>=from&&x.at<to)||(x.backfilled&&(ms(x.confirmed_at)||0)>=from&&(ms(x.confirmed_at)||0)<to))&&(!S.empF||x.staff_id===S.empF||(!x.staff_id&&empN&&x.staff_name===empN)));
 const purs=[...new Set(inPer.filter(x=>x.kind==='issue'&&!x.voided_at).map(x=>x.purpose||'—'))].sort();if(S.cashPur&&!purs.includes(S.cashPur))S.cashPur='';
 const list=inPer.filter(firmOk).filter(x=>!S.cashPur||(x.kind==='issue'&&(x.purpose||'—')===S.cashPur)).filter(x=>flt===''?true:flt==='in'?(x.kind==='topup'&&!x.voided_at):flt==='out'?(x.kind==='issue'&&!x.voided_at):flt==='disputed'?(x.status==='disputed'&&!x.voided_at):flt==='void'?!!x.voided_at:true);const hasDisp=(S.cash||[]).some(x=>x.status==='disputed'&&!x.voided_at);
 const live=inPer.filter(x=>!x.voided_at&&x.at>=from&&x.at<to&&x.note!=='Начальный остаток');const out=live.filter(x=>x.kind==='issue').reduce((a,x)=>a+x.amount,0),inn=live.filter(x=>x.kind==='topup').reduce((a,x)=>a+x.amount,0);
 const pend=cashPend(),late=cashLate(),bal=cashBal();
 const wrq=(S.reqs||[]).filter(r=>(r.status==='forwarded'||r.status==='waiting')&&(!S.empF||r.requester_id===S.empF)),wbf=bfWait().filter(x=>x.kind!=='topup'&&(!S.empF||(empN&&x.who===empN)));const wcnt=wrq.length+wbf.length,wsum=wrq.reduce((a,r)=>a+(+r.amount_asked||0),0)+wbf.reduce((a,x)=>a+(+x.amount||0),0);
 const asked=(S.reqs||[]).filter(r=>r.at>=from&&r.at<to&&r.status!=='cancelled'&&r.origin!=='cashier'&&r.origin!=='self'&&!cashiers.some(m=>m.id===r.requester_id)&&(!S.empF||r.requester_id===S.empF)).reduce((a,r)=>a+(+r.amount_asked||0),0);
 let dayLine='';{const isDay=S.cashPer==='day'&&to<Infinity,isNow=to===Infinity,isOp=x=>x.note==='Начальный остаток';const lv=(S.cash||[]).filter(x=>!x.voided_at),sg=x=>x.kind==='topup'?x.amount:-x.amount,b0=lv.filter(x=>x.at<from||(isOp(x)&&x.at<to)).reduce((a,x)=>a+sg(x),0),din=lv.filter(x=>x.at>=from&&x.at<to&&x.kind==='topup'&&x.note!=='Начальный остаток').reduce((a,x)=>a+x.amount,0),dout=lv.filter(x=>x.at>=from&&x.at<to&&x.kind==='issue'&&x.note!=='Начальный остаток').reduce((a,x)=>a+x.amount,0),b1=lv.filter(x=>x.at<to).reduce((a,x)=>a+sg(x),0)-(isNow?cashResv():0);
  const dl=lv.filter(x=>x.at>=from&&x.at<to&&x.note!=='Начальный остаток').sort((a,b)=>a.at-b.at);let rb=b0;const hm=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
  dayLine='<button class="card tight dayb" data-act="daytog"><div class="daysum"><div><i>'+(isDay?'В кассе на начало дня':from>0?'В кассе на начало периода':'Начальный остаток')+'</i><b>'+money(b0)+'</b></div><div><i>'+(isDay?'Пришло за день':'Приход за период')+'</i><b style="color:var(--ok)">+'+money(din)+'</b></div><div><i>'+(isDay?'Выдано за день':'Выдано за период')+'</i><b style="color:var(--bad)">−'+money(dout)+'</b></div><div><i>'+(isDay?'В кассе на конец дня':isNow?'Остаток кассы':'В кассе на конец периода')+'</i><b>'+money(b1)+'</b></div></div><i class="kmore" style="display:inline-block;margin-top:8px;font-style:normal;font-size:12px;font-weight:600;color:var(--sun);border:1px solid var(--sun);border-radius:999px;padding:3px 10px;background:var(--sun-soft)">'+(S.dayOpen?'Скрыть':'Подробнее')+' <em data-noi18n style="font-style:normal">'+(S.dayOpen?'▴':'▾')+'</em></i></button>'+
   (S.dayOpen?'<section class="card" style="margin-top:-4px">'+(dl.length?(dl.length>300?'<div class="tiny muted">Показаны первые 300 записей периода.</div>':'')+dl.slice(0,300).map(x=>{rb+=sg(x);return '<div class="dayrow"><span class="muted" data-noi18n>'+(isDay?'':p2(new Date(x.at).getDate())+'.'+p2(new Date(x.at).getMonth()+1)+' ')+hm(x.at)+'</span><div style="min-width:0"><b>'+(x.kind==='topup'?hu(puT(x.purpose||'Приход')):hu(x.staff_name||'—'))+'</b>'+(x.kind==='topup'?'':'<div class="small">'+hu(puT(x.purpose||''))+'</div>')+'<div class="tiny muted">'+(x.note?hu(x.note)+' · ':'')+hu(x.by_name||'')+'</div></div><b style="white-space:nowrap;color:var(--'+(x.kind==='topup'?'ok':'bad')+')">'+(x.kind==='topup'?'+':'−')+money(x.amount)+'</b><span class="rb"><span>остаток</span> <span data-noi18n>'+money(rb)+'</span></span></div>'}).join(''):'<div class="empty">Записей нет.</div>')+'</section>':'')}
 let s=atop('Касса','<div class="row wrapx"><button class="btn primary sm" data-act="cashtop">Пополнить кассу</button></div>');
 if(S.cashMissing)s+='<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл ALL.sql: без него касса не работает.</span></div>';
 if(!cashiers.length)s+='<div class="flag warn">'+I.alert+'<span>Кассир не назначен. Откройте сотрудника → «Настройки контроля» → «Кассир».</span></div>';
 const allLive=(S.cash||[]).filter(x=>!x.voided_at),op=allLive.filter(x=>x.note==='Начальный остаток').reduce((a,x)=>a+(x.kind==='topup'?x.amount:-x.amount),0),tIn=allLive.filter(x=>x.kind==='topup'&&x.note!=='Начальный остаток').reduce((a,x)=>a+x.amount,0),tOut=allLive.filter(x=>x.kind==='issue'&&x.note!=='Начальный остаток').reduce((a,x)=>a+x.amount,0);
 const dm=t=>{const d=new Date(t);return '<span data-noi18n>'+String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'</span>'};
 const askL=(S.reqs||[]).filter(r=>r.at>=from&&r.at<to&&r.status!=='cancelled'&&r.origin!=='cashier'&&r.origin!=='self'&&!cashiers.some(m=>m.id===r.requester_id)&&(!S.empF||r.requester_id===S.empF));
 s+='<section class="card tight cfilt"><div class="row wrapx" style="align-items:center">'+empSel()+'<div class="seg" style="width:min(100%,480px)">'+CPERS.map(x=>'<button class="'+((S.cashPer||'today')===x[0]?'on':'')+'" data-act="cashper" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><label class="small" style="display:flex;align-items:center;gap:6px"><span>День</span><input type="date" class="inp" style="width:auto'+(S.cashPer==='day'?';border-color:var(--sun)':'')+'" data-act="cashday" max="'+h(ymdL(Date.now()))+'" value="'+h(S.cashPer==='day'?(S.cashDay||''):'')+'"></label></div></section>'+dayLine;
 const _cb=kgridX('cashb',[
  {key:'bal',v:money(bal),l:'остаток кассы',alert:bal<0,body:()=>{const sg=x=>x.kind==='topup'?x.amount:-x.amount,isOp=x=>x.note==='Начальный остаток';
   // расшифровка следует за выбранным периодом: что было на начало, что пришло и ушло, что стало
   const b0=allLive.filter(x=>x.at<from||(isOp(x)&&x.at<to)).reduce((a,x)=>a+sg(x),0),pin=allLive.filter(x=>x.at>=from&&x.at<to&&x.kind==='topup'&&!isOp(x)).reduce((a,x)=>a+x.amount,0),pout=allLive.filter(x=>x.at>=from&&x.at<to&&x.kind==='issue'&&!isOp(x)).reduce((a,x)=>a+x.amount,0),now=to===Infinity,rv=now?cashResv():0;
   return xline(from>0?'В кассе на начало периода':'Начальный остаток','',money(b0))+xline('Приход за период','','<span style="color:var(--ok)">+'+money(pin)+'</span>')+xline('Выдано за период','','<span style="color:var(--bad)">−'+money(pout)+'</span>')+(rv?xline('Одобрено, ещё не выдано','вычитается сразу после одобрения','<span style="color:var(--bad)">−'+money(rv)+'</span>'):'')+xline(now?'Остаток кассы':'В кассе на конец периода','',money(b0+pin-pout-rv))}}
 ],'k1');
 s+='<details class="fdet"'+(S.firmV?' open':'')+'><summary>По фирмам: Arev Energy / EnergoBuild</summary>'+firmCard(from,to)+'</details>';
 s+=kgridX('cash',[
  {key:'out',v:'<em style="font-style:normal;color:var(--bad)">−'+money(out)+'</em>',l:'выдано за период',body:()=>byWho(live.filter(x=>x.kind==='issue'),x=>x.staff_name,x=>x.amount,'bad',x=>'<div class="bwi"><div><b>'+hu(puT(x.purpose||'—'))+'</b>'+(x.note?'<div class="tiny muted">'+hu(x.note)+'</div>':'')+'<div class="tiny muted">'+fT(x.at)+(x.by_name?' · '+hu(x.by_name):'')+'</div></div><div class="hamt" style="color:var(--bad)">−'+money(x.amount)+'</div></div>')},
  {key:'in',v:'<em style="font-style:normal;color:var(--ok)">+'+money(inn)+'</em>',l:'пополнено за период',body:()=>live.filter(x=>x.kind==='topup').map(x=>xline(x.partner?'<span data-noi18n>'+h(x.partner)+'</span>':hu(x.purpose||'—'),dm(x.at)+(x.staff_name?' · '+hu(x.staff_name):''),'<span style="color:var(--ok)">+'+money(x.amount)+'</span>')).join('')},
  {key:'ask',v:money(asked),l:'запрошено работниками за период',body:()=>byWho(askL,r=>r.requester_name,r=>r.amount_asked,null,r=>'<div class="bwi"><div><b>'+hu(r.purpose||'—')+'</b><div class="tiny muted">'+fT(r.at)+' · <span class="'+(RQST[r.status]||['','chip'])[1]+'">'+(RQST[r.status]||[r.status])[0]+'</span></div></div><div class="hamt">'+money(r.amount_asked)+'</div></div>')}
 ],'k3');s+='<details class="fdet"><summary>Ожидаемые оплаты, полученные оплаты и запросы по шагам</summary>'+expTiles()+payRecent(from,to)+flowStrip()+'</details>';
 if(cashiers.length)s+='<p class="small muted" style="margin:0">Кассир: '+cashiers.map(m=>hu(m.name)).join(', ')+'</p>';
 s+='<div class="filters">'+[['','Все'],['in','Приход'],['out','Выход из кассы'],['void','Отменённые']].concat(hasDisp?[['disputed','Оспоренные']]:[]).map(x=>'<button class="'+(flt===x[0]?'on':'')+'" data-act="cashst" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'<select class="inp" data-act="cashpur" aria-label="Тип расхода" style="width:auto;padding:8px 12px;font-size:14px"><option value="">Тип расхода: все</option>'+purs.map(p=>'<option value="'+h(p)+'"'+(S.cashPur===p?' selected':'')+'>'+hu(puT(p))+'</option>').join('')+'</select></div>';
 {const lv=list.filter(x=>!x.voided_at),so=lv.filter(x=>x.kind==='issue').reduce((a,x)=>a+x.amount,0),si=lv.filter(x=>x.kind==='topup').reduce((a,x)=>a+x.amount,0);if(S.cashPur||flt||S.firmV)s+='<p class="small" style="margin:0 4px"><span class="muted">Итого по фильтру:</span> '+(so?'<b style="color:var(--bad)" data-noi18n>−'+money(so)+'</b> ':'')+(si?'<b style="color:var(--ok)" data-noi18n>+'+money(si)+'</b>':'')+(!so&&!si?'<b data-noi18n>0 ֏</b>':'')+'</p>'}
 s+='<section class="card"><div class="tblw flat"><table class="tbl"><thead><tr><th>Когда</th><th class="l">Фирма</th><th class="l">Кому</th><th class="l">Партнёр</th><th>Сумма</th><th class="l">Цель</th><th class="l">Кто внёс</th><th class="l">Статус</th><th></th></tr></thead><tbody>'+
  (list.length?list.slice(0,400).map(x=>{const nm=x.kind==='topup'?'<span class="muted">Касса</span>':hu(x.staff_name||(tech(x.staff_id)||{}).name||'—');
   const acts=x.voided_at?'':'<div class="row" style="justify-content:flex-end;gap:6px">'+(x.kind==='issue'&&x.status!=='confirmed'?'<button class="btn ghost sm" data-act="cashconf" data-id="'+h(x.id)+'">Подтвердить</button>':'')+'<button class="btn ghost sm" data-act="cashvoid" data-id="'+h(x.id)+'">Отменить</button></div>';
   return '<tr><td>'+fT(x.at)+'</td><td class="l">'+firmCell('ledger',x.id,x.firm)+'</td><td class="l">'+nm+'</td><td class="l">'+(x.partner?'<b data-noi18n>'+h(x.partner)+'</b>':'<span class="muted">—</span>')+'</td><td class="num" style="font-weight:700;color:var(--'+(x.kind==='topup'?'ok':'bad')+')'+(x.voided_at?';text-decoration:line-through;opacity:.6':'')+'">'+(x.kind==='topup'?'+':'−')+money(x.amount)+'</td><td class="l wrapc">'+hu(puT(x.purpose||''))+(x.note?'<div class="tiny muted">'+hu(x.note)+'</div>':'')+cashFiles(x)+'</td><td class="l">'+hu(x.by_name||'—')+'</td><td class="l">'+cashChip(x)+'</td><td>'+acts+'</td></tr>'}).join(''):'<tr><td colspan="8" class="l muted">За этот период записей нет</td></tr>')+'</tbody></table></div></section>';
 const bh=(S.bfq||[]).filter(x=>x.status!=='wait');
 s+=bfBlock();
 if(bh.length)s+='<section class="card"><h2>Записи задним числом: решения</h2><div class="tblw flat"><table class="tbl"><thead><tr><th>Дата операции</th><th class="l">Что</th><th>Сумма</th><th class="l">Цель</th><th class="l">Кто внёс</th><th class="l">Решение</th></tr></thead><tbody>'+bh.map(x=>'<tr><td data-noi18n>'+h(String(x.op_date).split('-').reverse().join('.'))+'</td><td class="l">'+(x.kind==='topup'?'Приход':'Расход')+'</td><td class="num">'+money(x.amount)+(x.amount_asked&&x.amount_asked!==x.amount?'<div class="tiny muted"><span>кассир вписал</span> '+money(x.amount_asked)+'</div>':'')+'</td><td class="l wrapc">'+hu(x.purpose||'')+(x.who?' · '+hu(x.who):'')+(x.decide_note?'<div class="tiny muted">'+hu(x.decide_note)+'</div>':'')+'</td><td class="l">'+hu(x.by_name||'—')+'</td><td class="l">'+(x.status==='ok'?'<span class="chip c-ok">Подтверждено</span>':'<span class="chip c-bad">Отклонено</span>')+'<div class="tiny muted">'+hu(x.decided_by||'')+' · '+fT(ms(x.decided_at))+'</div></td></tr>').join('')+'</tbody></table></div></section>';
 s+='<p class="tiny muted">Выдачу вносит кассир в приложении или на компьютере, получатель подтверждает «Получил». Записи нельзя удалить или изменить: ошибка исправляется отменой, и отменённая запись остаётся в журнале. Остаток = пополнения минус выдачи (без отменённых).</p>';
 return s}
function vLog(){const from=perFrom(S.per);const who=S.logWho||'';const admins=[...new Set(S.alog.map(x=>x.actor).filter(Boolean))];
 const list=S.alog.filter(x=>x.at>=from&&(!who||x.actor===who));
 let s=atop('Журнал действий','<div class="row wrapx"><select class="inp" data-act="logwho" style="width:auto;padding:9px 12px;font-size:14px"><option value="">Все администраторы</option>'+admins.map(a=>'<option value="'+h(a)+'"'+(who===a?' selected':'')+'>'+h(a)+'</option>').join('')+'</select>'+perSeg()+'</div>');
 if(S.registryMissing)s+='<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_registry.sql — без него журнал не ведётся.</span></div>';
 s+='<p class="tiny muted" style="margin:0 4px 10px">Записывается автоматически, изменить или удалить журнал нельзя. Хранится 60 дней.</p>';
 let prevD=null;const rows=list.slice(0,500).map(x=>{const d=dayStart(x.at);const hd=d!==prevD?'<tr class="lgday"><td colspan="4" class="l"><b>'+fDay(x.at)+'</b></td></tr>':'';prevD=d;return hd+'<tr'+(/delete/.test(x.action)?' class="lgdel"':'')+'><td class="muted">'+fHM(x.at)+'</td><td class="l"><b>'+h(LACT[x.action]||x.action)+' · '+h(LTBL[x.tbl]||x.tbl)+'</b>'+(x.title?'<div>'+hu(x.title)+'</div>':'')+'</td><td class="l wrapc">'+logChanges(x)+'</td><td class="l muted">'+h(x.actor||'—')+'</td></tr>'}).join('');
 s+='<section class="card">'+(list.length?'<div class="tblw flat"><table class="tbl"><thead><tr><th>Время</th><th class="l">Что сделано</th><th class="l">Подробности</th><th class="l">Кто</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(list.length>500?'<p class="tiny muted">Показаны первые 500 записей.</p>':''):'<div class="empty" style="padding:18px"><p>Записей за этот период нет.</p></div>')+'</section>';
 return s}

function vSettings(){const f=S.form;if(!f.c){f.c=Object.assign({},S.cfg);f.c.work_start=String(f.c.work_start||'09:30').slice(0,5);f.c.work_end=String(f.c.work_end||'18:30').slice(0,5);f.c.sat_start=String(f.c.sat_start||'10:00').slice(0,5);f.c.sat_end=String(f.c.sat_end||'17:00').slice(0,5)}const c=f.c;
 const inp=(k,l,t,extra)=>'<div class="field"><label for="g-'+k+'">'+l+'</label><input id="g-'+k+'" class="inp num" type="'+(t||'number')+'" data-c="'+k+'" value="'+h(c[k]==null?'':c[k])+'"'+(extra||'')+'></div>';
 let s=atop('Настройки','<button class="btn primary" data-act="savecfg">Сохранить</button>');
 const hi=(k,l,hint,t,extra)=>'<div class="field"><label for="g-'+k+'">'+l+'</label><input id="g-'+k+'" class="inp num" type="'+(t||'number')+'" data-c="'+k+'" value="'+h(c[k]==null?'':c[k])+'"'+(extra||'')+'>'+(hint?'<p class="tiny muted">'+hint+'</p>':'')+'</div>';
 const sec=(t,sub,body)=>'<section class="card"><div><h2>'+t+'</h2>'+(sub?'<p class="small muted" style="margin:4px 0 0">'+sub+'</p>':'')+'</div>'+body+'</section>';
 s+='<div class="cols2">'+
  sec('Офис','Где находится офис: по нему проверяются приход и уход.',
   '<div class="field"><label for="g-ll">Координаты офиса (из Google Maps: правый клик по офису → скопировать цифры)</label><input id="g-ll" class="inp" data-c="ll" value="'+h(c.ll!=null?c.ll:(c.office_lat!=null?c.office_lat+', '+c.office_lng:''))+'" placeholder="40.17920, 44.49910"></div>'+
   '<button class="btn ghost sm" style="align-self:flex-start" data-act="here">'+I.pin+'Я сейчас в офисе, взять точку с этого устройства</button>'+
   hi('office_radius','Радиус офиса, м','На каком расстоянии от точки офиса отметка ещё считается сделанной в офисе.')+
   '<div class="field"><label for="g-wifi">Офисный Wi-Fi: имя сети (можно несколько через запятую)</label><input id="g-wifi" class="inp" data-c="office_wifi" value="'+h(c.office_wifi||'')+'" placeholder="ArevOffice"><p class="tiny muted">Если заполнено, приход и уход проверяются ещё и по Wi-Fi: подделать его сложнее, чем GPS.</p></div>')+
  sec('Рабочее время','По этим часам считаются опоздания.',
   '<div class="cols">'+hi('work_start','Начало дня (пн–пт)','','time')+hi('work_end','Конец дня (пн–пт)','','time')+hi('sat_start','Начало дня (суббота)','','time')+hi('sat_end','Конец дня (суббота)','','time')+'</div>'+
   hi('grace_min','Допуск опоздания, мин','Сколько минут после начала дня ещё не считается опозданием.'))+
  sec('Контроль маршрута','Когда остановка машины считается стоянкой и попадает в отклонения.',
   '<div class="cols">'+hi('stop_min','Стоянка считается от, мин','Короче — программа остановку не показывает.')+hi('long_stop_min','Долгая стоянка от, мин','Стоянка в неизвестном месте дольше этого времени — отклонение.')+'</div>'+
   hi('photo_max_age_min','Фото действительно, мин','Фото одометра должно быть сделано не раньше, чем за столько минут до отметки.'))+
  sec('Топливо: цена','Цена нужна, чтобы считать стоимость километра. Вид топлива и расход машины задаются в карточке сотрудника.',
   '<div class="cols">'+hi('price_petrol','Бензин, драм за 1 л','')+hi('price_lpg','Пропан, драм за 1 л','')+hi('price_gas','Метан, драм за 1 кг','')+hi('price_diesel','Дизель, драм за 1 л','')+'</div>')+
  sec('Касса','',
   hi('usd_rate','Курс доллара, драм за 1 $','Нужен, чтобы работник мог записать цену заказа в долларах. Пусто — работник вводит только в драмах.')+
   '<div class="field"><label for="g-cp">Цели выдачи из кассы (через запятую)</label><input id="g-cp" class="inp" data-c="cash_txt" data-noi18n value="'+h(c.cash_txt!=null?c.cash_txt:CPUR().join(', '))+'"></div>'+
   hi('cash_confirm_hours','Подтвердить получение денег не позже, ч','Если работник не подтвердил получение за это время — директору придёт напоминание.'))+
  sec('Компания','',
   '<div class="field"><label for="g-co">Название компании</label><input id="g-co" class="inp" data-c="company" value="'+h(c.company||'')+'"></div>'+
   '<div class="field"><label for="g-me">Моё имя (видно сотрудникам в переписке)</label><div class="row"><input id="g-me" class="inp" data-f="myname" value="'+h(S.form.myname!=null?S.form.myname:myName())+'" autocomplete="name"><button class="btn ghost sm" data-act="savemyname">Сохранить</button></div></div>'+
   '<div class="field"><label for="g-pj">Проекты для задач (через запятую)</label><input id="g-pj" class="inp" data-c="projects_txt" data-noi18n value="'+h(c.projects_txt!=null?c.projects_txt:PROJ().join(', '))+'"></div>'+
   '<div class="field"><label for="g-ph">Телефон офиса (кнопка «Позвонить» в приложении)</label><input id="g-ph" class="inp" data-c="office_phone" value="'+h(c.office_phone||'')+'" placeholder="+374 10 123456"></div>')+
  sec('Хранение данных','Хранилище не бесконечное. Старые точки маршрута удаляются сами; записи в отчётах остаются.',
   '<div class="cols">'+hi('keep_track_days','Хранить маршруты, дней','')+hi('keep_photo_months','Удалять файлы фото и записей старше, мес (0 — не удалять)','')+'</div>')+
  '</div>';
 // поля для заказов и закупок (радиус у клиента, пауза между заказами, коэффициент дорог, расход по умолчанию, срок сдачи закупки, склад) с экрана убраны: заказы не ведутся. Значения в базе сохраняются как были.
 s+='<section class="card"><h2>Язык · Լեզու</h2><p class="small">Язык этой админки на этом устройстве. Данные, которые вводят сотрудники, не переводятся.</p><div class="row wrapx" style="gap:8px"><button class="btn '+(window.ARLANG==='hy'?'ghost':'primary')+'" data-act="lang" data-v="ru">Русский</button><button class="btn '+(window.ARLANG==='hy'?'primary':'ghost')+'" data-act="lang" data-v="hy">Հայերեն</button></div></section>';
 return s}

/* ---------- задачи: в работе, на проверке, обсуждения, архив ---------- */
const TST={new:['В работе','c-info'],report:['Сообщили о готовности','c-warn'],done:['Выполнена','c-ok'],cancelled:['Отменена','c-muted']};
const PRI={important:['Важно','c-sun'],urgent:['Срочно','c-bad']};
const PRI_W={urgent:0,important:1,normal:2};
const tnames=t=>[t.staff_id,t.staff2_id].map(tech).filter(Boolean).map(m=>m.name).join(' + ')||'—';
// Проекты (направления работы), по которым делятся задачи. Список — в настройках.
const PROJ=()=>{const p=S.cfg&&S.cfg.projects;return Array.isArray(p)&&p.length?p:['Arev Energy','Energobuild']};
const PROJC=['#b9770e','#2c67a6','#2f7d4f','#7b2cbf','#b3365b','#0b7285'];
const projChip=t=>{if(!t.project)return '';const i=PROJ().indexOf(t.project);const c=PROJC[(i<0?PROJ().length:i)%PROJC.length];return '<span class="chip pj" data-noi18n style="color:'+c+';border-color:'+c+'">'+h(t.project)+'</span>'};
const projOk=t=>!S.projF||(S.projF==='-'?!t.project:t.project===S.projF);
const taskChips=t=>{const s=TST[t.status]||TST.new;return projChip(t)+(t.project?' ':'')+'<span class="chip '+s[1]+'">'+s[0]+'</span>'+(PRI[t.priority]?' <span class="chip '+PRI[t.priority][1]+'">'+PRI[t.priority][0]+'</span>':'')+(t.disc_status==='open'?' <span class="chip c-bad">💬 вопрос</span>':'')+(t.self_added?' <span class="chip c-muted">сам добавил</span>':'')};
const dueOver=t=>t.due&&t.status!=='done'&&t.status!=='cancelled'&&ymdTs(t.due)+864e5<=Date.now();
const dueText=t=>t.due?'<span'+(dueOver(t)?' class="over"':'')+'>'+h(fDay(ymdTs(t.due)))+(dueOver(t)?' · просрочено':'')+'</span>':'<span class="muted">без срока</span>';
function seenText(t){const late=t.status==='new'&&Date.now()-ms(t.created_at)>36e5;
 const one=(id,at)=>{const m=tech(id);if(!m)return '';const nm=h(m.name.split(' ')[0]);return '<div class="tiny">'+(at?'👀 '+nm+' · '+fT(ms(at)):'<span style="color:var(--'+(late?'bad':'muted')+')">не открыл(а): '+nm+'</span>')+'</div>'};
 return one(t.staff_id,t.seen_at)+(t.staff2_id?one(t.staff2_id,t.seen2_at):'')}
function taskRows(list){return list.length?'<div class="tblw"><table class="tbl"><thead><tr><th class="l">Задача</th><th class="l">Кто</th><th class="l">Срок</th><th class="l">Открыл</th><th class="l">Статус</th></tr></thead><tbody>'+
 list.map(t=>'<tr class="click" data-act="topen" data-id="'+h(t.id)+'"><td class="l wrapc"><b>'+hu(t.title)+'</b>'+(t.origin==='cashier'?'<div class="tiny" style="color:var(--info,#2c67a6)">Задание дала касса: <b>'+h(t.by_name||'')+'</b></div>':'')+(t.note?'<div class="tiny muted">'+hu(t.note)+'</div>':'')+(t.done_note&&t.status!=='new'?'<div class="tiny">Сотрудник: '+hu(t.done_note)+'</div>':'')+'</td><td class="l wrapc">'+h(tnames(t))+'</td><td class="l">'+dueText(t)+'</td><td class="l">'+seenText(t)+'</td><td class="l wrapc" style="min-width:170px">'+taskChips(t)+'</td></tr>').join('')+'</tbody></table></div>'
 :'<div class="empty" style="padding:22px"><p>Здесь пока пусто.</p></div>'}
const ymdPlus=n=>ymd(Date.now()+n*864e5);
function taskForm(tk,date,dayMode){
 const opts=sel=>approved().map(m=>'<option value="'+h(m.id)+'"'+(sel===m.id?' selected':'')+'>'+h(m.name)+'</option>').join('');
 const dueBtn=(lbl,n)=>{const v=n==null?'':ymdPlus(n);return '<button class="'+((tk.due||'')===v?'on':'')+'" data-act="tdue" data-v="'+v+'">'+lbl+'</button>'};
 const priBtn=(lbl,v)=>'<button class="'+((tk.pri||'normal')===v?'on':'')+'" data-act="tpri" data-v="'+v+'">'+lbl+'</button>';
 return '<section class="card"><h2>'+(dayMode?'Новая задача на '+h(fDay(ymdTs(date))):'Новая задача')+'</h2><div class="cols">'+
  '<div class="field"><label for="t-emp">Исполнитель</label><select id="t-emp" class="inp" data-tk="emp"><option value="">— выберите —</option>'+opts(tk.emp)+'</select></div>'+
  '<div class="field"><label for="t-emp2">Второй исполнитель (не обязательно)</label><select id="t-emp2" class="inp" data-tk="emp2"><option value="">— нет —</option>'+opts(tk.emp2)+'</select></div></div>'+
  '<div class="field"><label for="t-pj">Проект</label><select id="t-pj" class="inp" data-tk="proj" data-noi18n><option value="">—</option>'+PROJ().map(x=>'<option value="'+h(x)+'"'+((tk.proj!=null?tk.proj:LS.get('tproj',''))===x?' selected':'')+'>'+h(x)+'</option>').join('')+'</select></div>'+
  '<div class="field"><label for="t-ti">Что сделать</label><input id="t-ti" class="inp" data-tk="title" value="'+h(tk.title||'')+'" placeholder="Подготовить акт, заказать кабель"></div>'+
  '<div class="field"><label for="t-no">Заметка (не обязательно)</label><input id="t-no" class="inp" data-tk="note" value="'+h(tk.note||'')+'" placeholder="Подробности для исполнителя"></div>'+
  '<div class="cols"><div class="field"><label>Срок</label><div class="seg">'+dueBtn('Сегодня',0)+dueBtn('1 день',1)+dueBtn('3 дня',3)+dueBtn('Без срока',null)+'</div></div>'+
  '<div class="field"><label for="t-due">или выбрать дату</label><input id="t-due" type="date" class="inp" data-tk="due" value="'+h(tk.due||'')+'"></div></div>'+
  '<div class="cols"><div class="field"><label>Важность</label><div class="seg">'+priBtn('Обычная','normal')+priBtn('Важно','important')+priBtn('Срочно','urgent')+'</div></div>'+
  '<div class="field"><label for="t-pl">Место (для выезда с проверкой GPS)</label><select id="t-pl" class="inp" data-tk="place"><option value="">— без места —</option>'+S.places.map(p=>'<option value="'+h(p.id)+'"'+(tk.place===p.id?' selected':'')+'>'+h(p.name)+'</option>').join('')+'</select></div></div>'+
  '<button class="btn primary" style="align-self:flex-start" data-act="tadd">Добавить задачу</button></section>'}

// регулярная задача «тихая»: в работе, без вопросов и не просрочена — директору её не показываем
function tplQuiet(t){return !!t.tpl_id&&t.status==='new'&&t.disc_status!=='open'&&!(t.due&&String(t.due).slice(0,10)<ymd(Date.now()))}
async function loadTpl(){try{if(!S.tplGen){S.tplGen=1;await sb.rpc('tpl_generate')}const r=await sb.from('task_templates').select('*').order('created_at');if(r.error)return;S.tpls=r.data||[];if(S.view.name==='a-tasks'&&S.tmode==='tpl'&&!document.getElementById('scrim')){const ae=document.activeElement;if(!(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)))render(true)}}catch(e){}}
function vTpl(){const f=S.form;const L=S.tpls||[];const nm=id=>{const m=S.staff.find(x=>x.id===id);return m?m.name:'—'};
 let s=atop('Задачи','<button class="btn ghost sm" data-act="tplcsv">Скачать в Excel</button>')+'<div class="filters"><button data-act="tmode" data-v="open">← Все задачи</button><button class="on">Регулярные</button></div>';
 s+='<section class="card"><h2>Новая регулярная задача</h2><p class="small muted" style="margin:0">Задача сама появляется у сотрудника каждый месяц перед сроком. В общем списке вы увидите её, только если по ней задан вопрос, она выполнена или просрочена.</p>'+
  '<div class="field"><label>Кому</label><select class="inp" data-f="tps"><option value="">— выберите —</option>'+approved().map(m=>'<option value="'+h(m.id)+'"'+(f.tps===m.id?' selected':'')+' data-noi18n>'+h(m.name)+'</option>').join('')+'</select></div>'+
  '<div class="field"><label>Что нужно делать</label><input class="inp" data-f="tpt" maxlength="200" value="'+h(f.tpt||'')+'"></div>'+
  '<div class="row wrapx"><div class="field" style="flex:1;min-width:150px"><label>Числа месяца (через запятую)</label><input class="inp" data-f="tpd" inputmode="numeric" placeholder="1, 10, 20" value="'+h(f.tpd||'')+'"></div><div class="field" style="flex:1;min-width:150px"><label>Показать за сколько дней</label><input class="inp" data-f="tpl" inputmode="numeric" placeholder="3" value="'+h(f.tpl||'')+'"></div></div>'+
  '<button class="btn primary block" data-act="tpladd">Добавить</button></section>';
 const by={};L.forEach(t=>{(by[t.staff_id]=by[t.staff_id]||[]).push(t)});
 s+=Object.keys(by).map(id=>'<section class="card"><h2 data-noi18n>'+h(nm(id))+'</h2>'+by[id].sort((p,q)=>Math.min(...p.days)-Math.min(...q.days)).map(t=>'<div class="tplrow'+(t.active?'':' off')+'"><div><b>'+hu(t.title)+'</b><div class="small muted"><span>каждый месяц:</span> <span data-noi18n>'+h(t.days.slice().sort((x,y)=>x-y).join(', '))+'</span>'+(t.active?'':' · <span>выключена</span>')+'</div></div><div class="row"><button class="btn ghost sm" data-act="tpltoggle" data-id="'+h(t.id)+'">'+(t.active?'Выключить':'Включить')+'</button><button class="btn ghost sm" data-act="tpldel" data-id="'+h(t.id)+'">Удалить</button></div></div>').join('')+'</section>').join('')||'<div class="empty">Регулярных задач пока нет.</div>';
 const q=(S.tasks||[]).filter(t=>tplQuiet(t)&&!t.archived_at).sort((x,y)=>String(x.due).localeCompare(String(y.due)));
 if(q.length)s+='<section class="card"><h2>Сейчас в работе</h2><p class="small muted" style="margin:0">Эти задачи скрыты из общего списка, пока по ним нет вопросов.</p>'+q.map(t=>'<div class="tplrow"><div><b>'+hu(t.title)+'</b><div class="small muted"><span data-noi18n>'+h(nm(t.staff_id))+'</span> · <span>срок</span> <span data-noi18n>'+h(String(t.due).slice(0,10).split('-').reverse().slice(0,2).join('.'))+'</span>'+(t.due_moved_from?' · <span>перенесено с</span> <span data-noi18n>'+h(String(t.due_moved_from).split('-').reverse().slice(0,2).join('.'))+'</span>':'')+'</div></div></div>').join('')+'</section>';
 return s}
function vTasks(){
 const mode=S.tmode||'open';const today=ymd(Date.now());if(mode!=='day')S.taskDate=today;S.taskDate=S.taskDate||today;
 if(mode==='day')return vTasksDay();
 if(mode==='tpl')return vTpl();
 if(!S.form.tk)S.form.tk={emp:S.empF||'',place:''};
 if(S.projF===undefined)S.projF=LS.get('projf','')||null;if(S.projF&&S.projF!=='-'&&!PROJ().includes(S.projF))S.projF=null;
 const wk0=(()=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return d})(),wkA=ymd(wk0.getTime()),wkB=ymd(wk0.getTime()+6*864e5);
 const priOk=t=>!S.priF||(t.priority||'normal')===S.priF;const weekOk=t=>{if(!S.weekF)return true;const d=t.due||t.day||'';return d>=wkA&&d<=wkB};
 const mine=t=>(!S.empF||t.staff_id===S.empF||t.staff2_id===S.empF)&&projOk(t)&&!tplQuiet(t)&&priOk(t)&&weekOk(t);
 const live=S.tasks.filter(t=>!t.archived_at&&t.status!=='cancelled'&&t.status!=='done'&&mine(t));
 const sorter=(a,b)=>(PRI_W[a.priority]??2)-(PRI_W[b.priority]??2)||String(a.due||'9999').localeCompare(String(b.due||'9999'))||String(a.created_at).localeCompare(String(b.created_at));
 const lists={open:live.filter(t=>t.status==='new').sort(sorter),review:live.filter(t=>t.status==='report').sort(sorter),
  disc:live.filter(t=>t.disc_status==='open').sort(sorter),
  arch:S.tasks.filter(t=>t.status==='done'&&mine(t)).sort((a,b)=>(ms(b.archived_at||b.done_at)||0)-(ms(a.archived_at||a.done_at)||0))};
 // «За период»: все задачи сотрудника за неделю, месяц или всё загруженное время — открытые, выполненные и отменённые вместе
 const tper=S.tper||LS.get('tper','month');const d1=new Date();d1.setDate(1);d1.setHours(0,0,0,0);
 const pFrom=tper==='week'?Date.now()-7*864e5:tper==='month'?d1.getTime():0;
 const tAt=t=>ms(t.created_at)||ymdTs(t.day)||0;
 lists.all=S.tasks.filter(t=>mine(t)&&(tAt(t)>=pFrom||(!t.archived_at&&(t.status==='new'||t.status==='report'))||(ms(t.done_at)||0)>=pFrom)).sort((a,b)=>tAt(b)-tAt(a));
 const tabs=[['open','В работе'],['review','На проверке'],['disc','Обсуждения'],['arch','Архив'],['all','За период'],['tpl','Регулярные'],['day','На день (GPS)']];
 let s=atop('Задачи','<div class="row wrapx">'+empSel()+'<button class="btn ghost sm" data-act="tkcsv">Скачать в Excel</button><button class="btn primary sm" data-act="tnew">'+I.plus+(S.tnew?'Скрыть форму':'Новая задача')+'</button></div>');
 s+='<div class="filters">'+tabs.map(x=>'<button class="'+(mode===x[0]?'on':'')+'" data-act="tmode" data-v="'+x[0]+'">'+x[1]+(lists[x[0]]&&lists[x[0]].length&&x[0]!=='arch'&&x[0]!=='all'?' · '+lists[x[0]].length:'')+'</button>').join('')+'</div>';
 {const nf=(S.projF?1:0)+(S.priF?1:0)+(S.weekF?1:0);s+='<details class="fdet tf"'+(nf?' open':'')+'><summary>Фильтры: проект, важность, срок'+(nf?' · <span data-noi18n>'+nf+'</span>':'')+'</summary>'}
 s+='<div class="filters pjf"><span class="tiny muted" style="align-self:center">Проект:</span>'+[['','Все']].concat(PROJ().map(x=>[x,x])).concat([['-','Без проекта']]).map(x=>'<button class="'+((S.projF||'')===x[0]?'on':'')+'" data-act="projf" data-v="'+h(x[0])+'"'+(x[0]&&x[0]!=='-'?' data-noi18n':'')+'>'+h(x[1])+(x[0]?' · '+S.tasks.filter(t=>!t.archived_at&&(t.status==='new'||t.status==='report')&&(x[0]==='-'?!t.project:t.project===x[0])).length:'')+'</button>').join('')+'</div>';
 s+='<div class="filters pjf"><span class="tiny muted" style="align-self:center">Важность:</span>'+[['','Все'],['urgent','Срочно'],['important','Важно'],['normal','Обычная']].map(x=>'<button class="'+((S.priF||'')===x[0]?'on':'')+'" data-act="prif" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'<span class="tiny muted" style="align-self:center;margin-left:8px">Срок:</span><button class="'+(S.weekF?'':'on')+'" data-act="weekf" data-v="">Любой</button><button class="'+(S.weekF?'on':'')+'" data-act="weekf" data-v="1">Эта неделя</button></div></details>';
 if(S.tnew)s+=taskForm(S.form.tk,today,false);
 s+='<section class="card tight">'+(mode==='review'?'<p class="small muted" style="margin:0">Сотрудник нажал «Готово». Откройте задачу и нажмите «Принять»: она уйдёт в архив вместе с перепиской и файлами.</p>':mode==='disc'?'<p class="small muted" style="margin:0">Сотрудник задал вопрос. Ответьте текстом, голосом или фото. Закрыть вопрос может только менеджер.</p>':mode==='all'?'<div class="row wrapx between" style="gap:8px"><div class="filters" style="margin:0">'+[['week','7 дней'],['month','Этот месяц'],['all','Всё время']].map(x=>'<button class="'+(tper===x[0]?'on':'')+'" data-act="tper" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><span class="small muted">Всего: '+lists.all.length+' · выполнено: '+lists.all.filter(t=>t.status==='done').length+' · в работе: '+lists.all.filter(t=>t.status==='new'||t.status==='report').length+' · отменено: '+lists.all.filter(t=>t.status==='cancelled').length+'</span></div><p class="small muted" style="margin:6px 0 0">Задачи выбранного сотрудника, поставленные или выполненные за период, и все ещё не закрытые. Сотрудник выбирается в списке справа вверху. «Всё время» — примерно два последних месяца.</p>':mode==='arch'?'<p class="small muted" style="margin:0">Завершённые задачи. Откройте любую, чтобы увидеть хронологию: кто, что и когда сказал, с фото и голосовыми.</p>':'')+taskRows(lists[mode])+'</section>';
 return s}

const EVT={created:()=>'Задача создана',self_added:()=>'Сотрудник добавил задачу себе',assigned:b=>'Назначено: '+b,seen:()=>'👀 открыл(а) задачу',reported:()=>'✅ Сообщили о готовности',confirmed:()=>'✔ Принято менеджером',reopened:()=>'↩ Возвращена в работу',reminder:()=>'⏰ Отправлено напоминание: задачу не открыли',disc_open:()=>'💬 Открыто обсуждение',disc_closed:()=>'✔ Вопрос решён',due_changed:b=>'Срок или важность изменены: '+b,done_field:()=>'✅ Выполнено на месте (проверка GPS)',purchase:b=>'🛒 Закупка: '+b,overdue:b=>'⏰ Напоминание: задача просрочена, срок '+b,place_set:b=>'📍 Место: '+b,status:b=>'Статус: '+b};
function logHtml(t,log){if(!log.length)return '<p class="small muted">Записей пока нет.</p>';let day='',s='';
 log.forEach(l=>{const d=fDay(ms(l.at));if(d!==day){day=d;s+='<div class="label" style="margin-top:8px">'+h(d)+'</div>'}
  const who=h(l.actor_name)+(l.actor_role==='admin'?' <span class="tiny muted">менеджер</span>':l.actor_role==='staff'?' <span class="tiny muted">сотрудник</span>':'');
  let body;
  if(l.kind==='event'){const f=EVT[l.code];body='<span class="muted">'+h(f?f(l.body||''):(l.code||'событие'))+'</span>'+(l.actor_role!=='system'&&l.code!=='created'&&l.code!=='seen'?' · '+who:l.code==='seen'?' · '+who:'')}
  else{const to=l.actor_role==='staff'?'менеджеру':'→ '+h(tnames(t));
   body='<div><b>'+who+'</b> <span class="tiny muted">'+(l.actor_role==='staff'?'→ менеджеру':to)+'</span></div>'+
    (l.kind==='voice'&&l.path?''+VPB+'<audio hidden preload="none" style="width:100%;max-width:340px" src="'+h(S.urls[l.path]||'')+'"></audio>':l.kind==='photo'&&l.path?thumb(l.path,'thumb lg'):l.kind==='file'&&l.path?'<div><a href="'+h(S.urls[l.path]||'#')+'" target="_blank" rel="noopener">Файл: '+hu(l.code||'файл')+'</a></div>':'')+
    (l.body?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+hu(l.body)+'</div>':'')}
  s+='<div class="tl-i"><time>'+fHM(ms(l.at))+'</time><div>'+body+'</div></div>'});
 return '<div class="tl">'+s+'</div>'}
function taskSheet(t,log){const live=!t.archived_at&&t.status!=='cancelled';
 const fin=t.status==='done';
 return '<h2>'+hu(t.title)+'</h2><div class="row wrapx" style="gap:6px">'+taskChips(t)+'</div>'+
  '<dl class="kv"><dt>Кто</dt><dd>'+h(tnames(t))+'</dd><dt>Срок</dt><dd>'+dueText(t)+'</dd>'+(t.money?'<dt>Выдано на задачу</dt><dd><b>'+money(t.money)+'</b>'+(t.status==='done'?' · задача выполнена':'')+'</dd>':'')+'<dt>Создана</dt><dd>'+fT(ms(t.created_at))+'</dd><dt>Открыл</dt><dd>'+(seenText(t)||'—')+'</dd>'+(t.report_at?'<dt>Сообщили о готовности</dt><dd>'+fT(ms(t.report_at))+'</dd>':'')+(t.place_id||t.lat!=null?'<dt>Место</dt><dd>'+h((S.places.find(p=>p.id===t.place_id)||{}).name||'')+(t.lat!=null?' <a class="chip c-muted" href="'+mapUrl({lat:t.lat,lng:t.lng})+'" target="_blank" rel="noopener">на карте</a>':'')+'</dd>':'')+(t.done_lat!=null?'<dt>Фото сделано</dt><dd>'+dChip(t.done_lat,t.done_lng,t.done_dist,((S.places.find(p=>p.id===t.place_id)||{}).radius)||+S.cfg.client_radius||200,'места')+'</dd>':'')+'</dl>'+
  (()=>{const tb=S.buys.filter(b=>b.task_id===t.id&&b.status!=='cancelled');return tb.length?'<div class="label">Закупки по задаче</div>'+tb.map(b=>'<div class="small" style="margin-bottom:6px"><b>'+(b.source==='warehouse'?'Со склада':h(b.supplier)+' · '+money(b.amount))+'</b> <span class="muted">'+fT(b.at)+'</span><br>'+(b.lines||[]).map(lineTxt).join(', ')+'</div>').join('')+'<button class="btn ghost sm" data-act="kgo" data-v="a-buys|all">Открыть историю закупок</button>':''})()+
  (t.note?'<div class="flag note">'+hu(t.note)+'</div>':'')+(t.done_note?'<div class="flag note">Сотрудник: '+hu(t.done_note)+'</div>':'')+
  '<hr class="sep"><div class="label">Хронология</div>'+logHtml(t,log)+
  (live||fin?'<hr class="sep"><div class="field"><label for="tr-text">Ответ или комментарий</label><textarea id="tr-text" class="inp" placeholder="Напишите ответ, можно добавить фото или голосовое"></textarea></div>'+
   '<div class="row wrapx" style="gap:8px"><button class="btn primary sm" data-act="treply">Отправить</button><button class="btn ghost sm" data-act="tphoto">'+I.camera+'Фото</button><button class="btn ghost sm" id="tr-rec" data-act="trec">'+VIC+' Голосовое</button></div>':'')+
  '<div class="row wrapx" style="gap:8px">'+
   (t.disc_status==='open'?'<button class="btn ghost sm" data-act="tdisc">✔ Вопрос решён</button>':'')+
   (live&&(t.status==='new'||t.status==='report')?'<button class="btn dark sm" data-act="tconfirm">✔ Принять и в архив</button>':'')+
   ((t.status==='report'||fin)?'<button class="btn ghost sm" data-act="treopen">↩ Вернуть в работу</button>':'')+
   (live?'<button class="btn ghost sm" data-act="tstaff">👥 Исполнители</button>':'')+
   '<button class="btn ghost sm" data-act="tproj">🏷 Проект</button>'+
   (live?'<button class="btn ghost sm" data-act="tplace">'+I.pin+(t.place_id||t.lat!=null?'Изменить место':'Добавить место')+'</button>':'')+
   (live&&t.status==='new'?'<button class="btn danger sm" data-act="tcancel">Отменить задачу</button>':'')+'</div>'+
  '<button class="btn ghost block" data-act="sheet" data-v="">Закрыть</button>'}
async function openTask(id,keep){const t=S.tasks.find(x=>x.id===id);if(!t)return;
 const r=await sb.from('task_log').select('*').eq('task_id',id).order('at').order('id');if(r.error)return toast('Ошибка: '+r.error.message);const log=r.data||[];
 const need=log.map(l=>l.path).filter(Boolean).filter(p=>!S.urls[p]);
 if(need.length){const u=await sb.storage.from('photos').createSignedUrls(need,3600);(u.data||[]).forEach(x=>{if(x.signedUrl)S.urls[x.path]=x.signedUrl})}
 const prev=document.querySelector('.sheet');const sc=prev?prev.scrollTop:0;const keepTxt=(document.getElementById('tr-text')||{}).value||'';
 sheet(taskSheet(t,log));S.tcur=id;const el=document.querySelector('.sheet');if(el){el.style.maxWidth='680px';if(keep)el.scrollTop=sc}
 const tx=document.getElementById('tr-text');if(tx&&keep&&keepTxt)tx.value=keepTxt}
async function rpcA(name,args){const r=await sb.rpc(name,args);if(r.error)throw r.error;if(r.data&&r.data.error)throw new Error(r.data.error);return r.data}
const A_ERR={EMPTY:'Напишите текст ответа',TASK_CLOSED:'Задача уже в архиве',WRONG_STATUS:'Статус уже изменился, обновите экран',NOT_ADMIN:'Только для администратора',NO_OPEN_DISCUSSION:'Обсуждение уже закрыто'};
const aErr=e=>{const m=String((e&&(e.message||e.error))||e);for(const k in A_ERR)if(m.includes(k))return A_ERR[k];return 'Ошибка: '+m};
async function afterTask(msg){if(msg)toast(msg);await load();if(S.tcur)await openTask(S.tcur,true)}
let recSt=null;
function recUi(on){const b=document.getElementById('tr-rec');if(b){b.innerHTML=on?'⏹ Остановить и отправить':VIC+' Голосовое';b.classList.toggle('danger',on)}}
async function shrinkImg(file){try{const bmp=await createImageBitmap(file);const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
 return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',0.8))}catch(e){return file}}
async function sendTaskMedia(kind,blob){const id=S.tcur;if(!id)return;const uid=S.session.user.id;const ty=blob.type||'';const ext=ty.includes('mp4')?'m4a':ty.includes('webm')?'webm':ty.includes('ogg')?'ogg':ty.includes('jpeg')?'jpg':ty.includes('png')?'png':'bin';
 const path=uid+'/task-'+kind+'-'+Date.now()+'.'+ext;const up=await sb.storage.from('photos').upload(path,blob,{contentType:ty||undefined,upsert:false});
 if(up.error)return toast('Не загрузилось: '+up.error.message);const tx=document.getElementById('tr-text');const cap=tx?tx.value.trim():'';if(tx)tx.value='';
 try{await rpcA('task_reply',{p_id:id,p_kind:kind,p_body:cap||null,p_path:path});await afterTask('Отправлено')}catch(e){toast(aErr(e))}}

/* ---------- рендер ---------- */

/* ---------- отчёт: неделя / месяц ---------- */
const MONF=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const fDM=ts=>{const d=new Date(ts);return p2(d.getDate())+'.'+p2(d.getMonth()+1)};
const ymdL=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const rpState=()=>S.rp||(S.rp={m:'week',o:0});
function rpRange(){const r=rpState();const now=new Date();let a,b;
 if(r.m==='custom'){const pd=s=>{const x=String(s||'').split('-').map(Number);return x.length===3&&x[0]?new Date(x[0],x[1]-1,x[2]):null};const d0=new Date(now.getFullYear(),now.getMonth(),now.getDate());a=pd(r.f)||new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()-6);const t=pd(r.t)||d0;b=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1);if(b<=a)b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+1);return[a.getTime(),b.getTime()]}
 if(r.m==='week'){const d0=new Date(now.getFullYear(),now.getMonth(),now.getDate());const wd=(d0.getDay()+6)%7;a=new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()-wd+7*r.o);b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+7)}
 else{a=new Date(now.getFullYear(),now.getMonth()+r.o,1);b=new Date(a.getFullYear(),a.getMonth()+1,1)}
 return[a.getTime(),b.getTime()]}
const rpLabel=()=>{const[a,b]=rpRange();return rpState().m==='custom'?fDM(a)+' – '+fDM(b-864e5):rpState().m==='week'?fDM(a)+' – '+fDM(b-864e5):MONF[new Date(a).getMonth()]+' '+new Date(a).getFullYear()};
const fMin=m=>m==null?'—':m<90?Math.round(m)+' мин':(m/60).toFixed(1).replace('.',',')+' ч';
function rpRows(){const[a,b]=rpRange();const today=ymdL(Date.now());
 return approved().filter(m=>!S.empF||m.id===S.empF).map(m=>{
  const sh=S.shifts.filter(x=>x.masterId===m.id&&x.startAt>=a&&x.startAt<b);
  const days=new Set(sh.map(x=>ymdL(x.startAt))).size;
  const hrs=sh.reduce((s,x)=>s+Math.max(0,((x.endAt||Math.min(Date.now(),x.startAt+16*36e5))-x.startAt)/36e5-lvShift(x).min/60),0);
  const km=sh.reduce((s,x)=>s+Math.max(0,(x.end_odo!=null&&x.start_odo!=null&&x.end_odo>=x.start_odo?x.end_odo-x.start_odo:0)-lvShift(x).km),0);
  const gk=sh.reduce((s,x)=>s+(gpsKm(m.id,x.startAt,x.endAt||Math.min(Date.now(),x.startAt+16*36e5))||0),0);
  const bad=sh.reduce((s,x)=>s+shiftFlags(x).filter(f=>f.lv==='bad').length,0);
  const mine=S.tasks.filter(t=>(t.staff_id===m.id||t.staff2_id===m.id)&&t.status!=='cancelled');
  const given=mine.filter(t=>{const c=ms(t.created_at);return c>=a&&c<b});
  const done=mine.filter(t=>{const d=ms(t.done_at||t.archived_at);return t.status==='done'&&d>=a&&d<b});
  const ontime=done.filter(t=>!t.due||ymdL(ms(t.done_at||t.archived_at))<=String(t.due).slice(0,10));
  const open=mine.filter(t=>!t.archived_at&&(t.status==='new'||t.status==='report'));
  const late=open.filter(t=>t.status==='new'&&t.due&&String(t.due).slice(0,10)<today).length;
  const delays=given.map(t=>{const s=t.staff_id===m.id?t.seen_at:t.seen2_at;return s?(ms(s)-ms(t.created_at))/60000:null}).filter(x=>x!=null&&x>=0);
  const avgOpen=delays.length?delays.reduce((s,x)=>s+x,0)/delays.length:null;
  const ph=S.wph.filter(w=>w.masterId===m.id&&w.at>=a&&w.at<b).length;
  const by=S.buys.filter(x=>x.masterId===m.id&&x.status!=='cancelled'&&x.at>=a&&x.at<b);
  const byOpen=S.buys.filter(x=>x.masterId===m.id&&['bought','partial'].includes(x.status)).length;
  return{m,days,hrs,km,gk,bad,given:given.length,done:done.length,ontime:ontime.length,openN:open.length,late,avgOpen,ph,nb:by.length,sb:by.reduce((s,x)=>s+(+x.amount||0),0),byOpen}})}
function rpCars(rows){const G={};rows.forEach(x=>{const pl=String(x.m.car_plate||'').replace(/\s+/g,'').toUpperCase();if(!pl&&!x.m.car_model)return;const k=pl||('m:'+x.m.car_model);const g=G[k]||(G[k]={pl:x.m.car_plate||'',model:x.m.car_model||'',who:[],days:0,km:0,gk:0});g.who.push(x.m.name);g.days+=x.days;g.km+=x.km;g.gk+=x.gk;if(!g.model&&x.m.car_model)g.model=x.m.car_model});
 const L=Object.values(G).sort((p,q)=>q.km-p.km);if(!L.length)return '';
 return '<h2 style="margin-top:18px">Пробег по машинам</h2><div class="tblw flat"><table class="tbl"><thead><tr><th class="l">Машина</th><th class="l">Кто ездил</th><th>Раб. дней</th><th>Км по одометру</th><th>Км по GPS</th></tr></thead><tbody>'+L.map(g=>'<tr><td class="l"><b>'+hu(g.pl||'—')+'</b><div class="small muted">'+hu(g.model||'')+'</div></td><td class="l">'+g.who.map(n=>hu(n)).join(', ')+'</td><td>'+g.days+'</td><td><b>'+Math.round(g.km)+'</b></td><td>'+Math.round(g.gk)+'</td></tr>').join('')+'</tbody></table></div><p class="small muted">Машина берётся из профиля сотрудника. Сотрудники с одним и тем же номером считаются вместе.</p>'}
function vReport(){const r=rpState();const[a]=rpRange();const rows=rpRows();
 const T=rows.reduce((t,x)=>{['days','hrs','km','bad','given','done','ontime','late','ph','nb','sb'].forEach(k=>t[k]=(t[k]||0)+x[k]);return t},{});
 const pct=(x,y)=>y?Math.round(100*x/y)+'%':'—';
 const partial=a<Date.now()-60*864e5;
 const ctl='<div class="row wrapx"><div class="seg" style="width:min(100%,300px)"><button class="'+(r.m==='week'?'on':'')+'" data-act="rpm" data-v="week">Неделя</button><button class="'+(r.m==='month'?'on':'')+'" data-act="rpm" data-v="month">Месяц</button><button class="'+(r.m==='custom'?'on':'')+'" data-act="rpm" data-v="custom">Даты</button></div>'+
  (r.m==='custom'?'<label class="small">Начало <input type="date" class="inp" style="width:auto;display:inline-block" data-act="rpd" data-k="f" value="'+h(ymdL(a))+'"></label><label class="small">Конец <input type="date" class="inp" style="width:auto;display:inline-block" data-act="rpd" data-k="t" value="'+h(ymdL(rpRange()[1]-864e5))+'"></label>':'<button class="btn ghost sm" data-act="rpo" data-v="-1">←</button><b>'+h(rpLabel())+'</b><button class="btn ghost sm" data-act="rpo" data-v="1"'+(r.o>=0?' disabled':'')+'>→</button>'+(r.o?'<button class="btn ghost sm" data-act="rpo" data-v="0">Сейчас</button>':''))+'<button class="btn ghost sm" data-act="rpcsv">Скачать CSV</button>'+empSel()+'</div>';
 return atop('Отчёт',ctl)+
  (partial?'<div class="flag warn"><span>В админке загружено только последние ~2 месяца, данные за этот период могут быть неполными.</span></div>':'')+
  '<div class="kgrid">'+kpi(T.days||0,'рабочих дней')+kpi(Math.round(T.hrs||0)+' ч','отработано')+kpi((T.done||0)+' из '+(T.given||0),'задач выполнено / поставлено')+kpi(pct(T.ontime||0,T.done||0),'выполнено в срок',(T.done||0)>0&&T.ontime<T.done)+kpi(T.late||0,'просрочено сейчас',(T.late||0)>0)+kpi(money(T.sb||0),'закупок, '+(T.nb||0)+' шт.')+'</div>'+
  '<div class="tblw flat"><table class="tbl"><thead><tr><th class="l">Сотрудник</th><th>Раб. дней</th><th>Часов</th><th>Км</th><th>Задач поставлено</th><th>Выполнено</th><th>В срок</th><th>Просрочено сейчас</th><th>Открывает задачу за</th><th>Фото работ</th><th>Закупок</th><th>Сумма</th><th>Не сдано</th><th>Отклонений</th></tr></thead><tbody>'+
  rows.map(x=>'<tr><td class="l"><button class="lnk" data-act="ago" data-v="a-emp" data-id="'+h(x.m.id)+'">'+h(x.m.name)+'</button></td><td>'+x.days+'</td><td>'+(Math.round(x.hrs*10)/10)+'</td><td>'+Math.round(x.km)+'</td><td>'+x.given+'</td><td>'+x.done+'</td><td>'+pct(x.ontime,x.done)+'</td><td>'+(x.late?'<span class="chip c-bad">'+x.late+'</span>':'0')+'</td><td>'+fMin(x.avgOpen)+'</td><td>'+x.ph+'</td><td>'+x.nb+'</td><td class="num">'+money(x.sb)+'</td><td>'+(x.byOpen?'<span class="chip c-warn">'+x.byOpen+'</span>':'0')+'</td><td>'+(x.bad?'<span class="chip c-bad">'+x.bad+'</span>':'0')+'</td></tr>').join('')+
  '</tbody></table></div>'+rpCars(rows)+'<p class="small muted">«В срок» считается по сроку задачи: выполнено не позже даты срока (задачи без срока считаются в срок). «Открывает задачу за» — среднее время от постановки до «открыл». «Отклонений» — серьёзные отклонения по рабочим дням периода.</p>'}
const csvX=v=>window.tr?window.tr(String(v==null?'':v)):v;
const csvDT=t=>{if(!t)return '';const d=new Date(t);return p2(d.getDate())+'.'+p2(d.getMonth()+1)+'.'+d.getFullYear()+' '+p2(d.getHours())+':'+p2(d.getMinutes())};
const csvD=v=>{if(!v)return '';const a=String(v).slice(0,10).split('-');return a.length===3?a[2]+'.'+a[1]+'.'+a[0]:String(v)};
function dlCsv(name,hd,body){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';const csv='\ufeff'+[hd.map(csvX)].concat(body).map(r=>r.map(q).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const el=document.createElement('a');el.href=url;el.download=name+'-'+ymd(Date.now())+'.csv';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function rqCsv(){const L=(S.reqs||[]).slice().sort((a,b)=>b.at-a.at);if(!L.length)return toast('Запросов нет.');toast('Готовлю файл…');
 const logs={};try{let from=0;for(;;){const r=await sb.from('cash_request_log').select('request_id,at,actor_name,actor_role,kind,code,body').order('at').range(from,from+999);if(r.error||!r.data)break;r.data.forEach(x=>(logs[x.request_id]=logs[x.request_id]||[]).push(x));if(r.data.length<1000)break;from+=1000}}catch(e){}
 const OR={worker:'Сотрудник',boss:'Директор',cashier:'Кассир',self:'Директор'};
 const hist=id=>(logs[id]||[]).map(x=>csvDT(x.at)+' '+csvX(RQROLE[x.actor_role]||'')+(x.actor_name&&x.actor_role!=='system'?' ('+x.actor_name+')':'')+': '+(x.kind==='event'?csvX(RQEV[x.code]||x.code||'')+(x.body&&/^\d+$/.test(x.body)?' '+x.body+' ֏':''):x.kind==='voice'?csvX('голосовое сообщение'):x.kind==='photo'?csvX('фото'):(x.body||''))).join(' | ');
 dlCsv('arev-zaprosy',['Создан','Кому','Кто создал','На что','Запрошено','Одобрено','Статус','Решение принято','Кто решил','Выдано','История'],
  L.map(r=>[csvDT(r.created_at),srvT(r.requester_name||''),csvX(OR[r.origin]||''),r.purpose||'',r.amount_asked,r.amount_approved==null?'':r.amount_approved,csvX((RQST[r.status]||[r.status])[0]),csvDT(r.decided_at),srvT(r.decided_by||''),csvDT(r.paid_at),hist(r.id)]))}
function tkCsv(){const nm=id=>{const m=S.staff.find(x=>x.id===id);return m?m.name:''};const today=ymd(Date.now());
 const L=(S.tasks||[]).filter(t=>!S.empF||t.staff_id===S.empF||t.staff2_id===S.empF).slice().sort((a,b)=>String(b.day||'').localeCompare(String(a.day||'')));if(!L.length)return toast('Задач нет.');
 dlCsv('arev-zadachi',['День','Сотрудник','Второй исполнитель','Задача','Описание','Срок','Статус','Просрочена','Регулярная','Поставил сам','Открыл','Сообщил о готовности','Выполнена','Срок перенесён с'],
  L.map(t=>[csvD(t.day),nm(t.staff_id),nm(t.staff2_id),t.title||'',t.note||'',csvD(t.due),csvX((TST[t.status]||[t.status])[0]),(t.due&&t.status==='new'&&t.due<today)?csvX('да'):'',t.tpl_id?csvX('да'):'',t.self_added?csvX('да'):'',csvDT(t.seen_at),csvDT(t.report_at),csvDT(t.done_at),csvD(t.due_moved_from)]))}
function tplCsv(){const nm=id=>{const m=S.staff.find(x=>x.id===id);return m?m.name:''};const L=S.tpls||[];if(!L.length)return toast('Задач нет.');
 dlCsv('arev-regulyarnye',['Сотрудник','Задача','Описание','Числа месяца','За сколько дней ставить','Активна'],L.map(t=>[nm(t.staff_id),t.title||'',t.note||'',(t.days||[]).join(', '),t.lead_days,t.active?csvX('да'):csvX('нет')]))}
function rpCsv(){const rows=rpRows();const hd=['Сотрудник','Машина','Период','Раб. дней','Часов','Км','Км по GPS','Задач поставлено','Выполнено','В срок','Просрочено сейчас','Ср. время до открытия, мин','Фото работ','Закупок','Сумма закупок','Не сдано закупок','Отклонений'];
 const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';const per=rpLabel();
 const body=rows.map(x=>[x.m.name,[x.m.car_model,x.m.car_plate].filter(Boolean).join(' '),per,x.days,Math.round(x.hrs*10)/10,Math.round(x.km),Math.round(x.gk),x.given,x.done,x.ontime,x.late,x.avgOpen==null?'':Math.round(x.avgOpen),x.ph,x.nb,Math.round(x.sb),x.byOpen,x.bad]);
 const csv='﻿'+[hd].concat(body).map(r=>r.map(q).join(';')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const el=document.createElement('a');el.href=url;el.download='arev-otchet-'+per.replace(/[^0-9a-zа-я]+/gi,'_')+'.csv';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
/* ---------- запросы денег (директор) ---------- */
const RQST={new:['у кассира','chip'],forwarded:['ждёт решения директора','chip c-warn'],waiting:['директор: подождать','chip c-warn'],approved:['одобрено, касса выдаст','chip c-ok'],rejected:['отклонено','chip c-bad'],paid:['выдано','chip c-ok'],cancelled:['отменено','chip']};
const RQEV={created:'Запрос создан',forwarded:'Кассир передал директору',approved:'Одобрено',rejected:'Отклонено',waiting:'Директор: подождать',paid:'Деньги выданы',cancelled:'Отменён работником',boss_created:'Выдачу назначил директор',cashier_created:'Выдачу запросил кассир',extra_task:'Директор добавил задачу и сумму',reminder:'Напоминание'};
const RQROLE={worker:'Сотрудник',cashier:'Кассир',admin:'Директор',system:'Система'};
const rqAmt=r=>r.amount_approved&&r.amount_approved!==r.amount_asked?'<b>'+money(r.amount_approved)+'</b> <span class="small muted">(просили '+money(r.amount_asked)+')</span>':'<b>'+money(r.amount_approved||r.amount_asked)+'</b>';
async function loadBf(){try{const r=await sb.from('cash_backfill_req').select('*').order('created_at',{ascending:false}).limit(300);if(r.error)return;const sig=x=>JSON.stringify((x||[]).map(y=>y.id+y.status));const ch=sig(S.bfq)!==sig(r.data);S.bfq=r.data||[];if(ch&&['a-dash','a-req','a-cash'].includes(S.view.name)&&!document.getElementById('scrim')){const ae=document.activeElement;if(!(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)))render(true)}}catch(e){}}
const bfWait=()=>(S.bfq||[]).filter(x=>x.status==='wait').sort((p,q)=>String(p.op_date).localeCompare(String(q.op_date)));
function bfBlock(){const L=bfWait();if(!L.length)return '';return '<section class="card hreq"><div class="row between"><h2 style="margin:0">Кассир внёс задним числом</h2><span class="chip c-bad" data-noi18n>'+L.length+' · '+money(L.filter(x=>x.kind!=='topup').reduce((a,x)=>a+(+x.amount||0),0))+'</span></div><p class="small muted" style="margin:0">В кассу запись попадёт только после вашего подтверждения.</p>'+L.map(x=>'<div class="bfrow"><div><b>'+(x.kind==='topup'?'<span>Приход</span>':'<span>Расход</span>')+' · <span data-noi18n>'+h(String(x.op_date).split('-').reverse().slice(0,2).join('.'))+'</span></b><div class="small">'+hu(x.purpose||'')+(x.who?' · '+hu(x.who):'')+'</div><div class="tiny muted">'+hu(x.by_name||'')+'</div></div><div class="hamt" style="color:var(--'+(x.kind==='topup'?'ok':'bad')+')">'+(x.kind==='topup'?'+':'−')+money(x.amount)+'</div><div class="row" style="gap:8px;width:100%"><button class="btn ghost" style="min-width:52px;font-size:20px" data-act="bfstep" data-id="'+h(x.id)+'" data-v="-1000" aria-label="Меньше">−</button><input class="inp num" inputmode="numeric" data-f="bfa_'+x.id+'" value="'+h(S.form['bfa_'+x.id]!=null?S.form['bfa_'+x.id]:x.amount)+'" aria-label="Сумма" style="flex:1;text-align:center;font-weight:700"><button class="btn ghost" style="min-width:52px;font-size:20px" data-act="bfstep" data-id="'+h(x.id)+'" data-v="1000" aria-label="Больше">+</button></div><input class="inp" style="width:100%" data-f="bfn_'+x.id+'" maxlength="300" placeholder="Комментарий кассиру (необязательно)" value="'+h(S.form['bfn_'+x.id]||'')+'"><div class="row" style="width:100%"><button class="btn primary" style="flex:1" data-act="bfdo" data-id="'+h(x.id)+'" data-v="1">Подтвердить</button><button class="btn ghost" style="flex:1" data-act="bfdo" data-id="'+h(x.id)+'" data-v="0">Отклонить</button></div></div>').join('')+'</section>'}
async function loadExp(){try{const since=new Date(Date.now()-45*864e5).toISOString();const r=await sb.from('cash_expected').select('*').or('status.eq.open,and(status.eq.received,closed_at.gte.'+since+')').order('due',{ascending:true,nullsFirst:false});if(r.error)return;const all=r.data||[];const rows=all.filter(x=>x.status==='open'),done=all.filter(x=>x.status==='received').sort((a,b)=>String(b.closed_at).localeCompare(String(a.closed_at)));let log={};try{const ids=all.map(x=>x.id);if(ids.length){const l=await sb.from('cash_expected_log').select('*').in('exp_id',ids).order('at');if(!l.error)(l.data||[]).forEach(x=>(log[x.exp_id]=log[x.exp_id]||[]).push(x))}}catch(e){}const c=rows.filter(x=>x.kind==='cash').reduce((a,x)=>a+x.amount,0),b=rows.filter(x=>x.kind==='bank').reduce((a,x)=>a+x.amount,0),any=rows.filter(x=>x.kind==='any').reduce((a,x)=>a+x.amount,0);const sig=JSON.stringify(all.map(x=>x.id+':'+x.amount+':'+x.status));const ch=!S.exp||S.exp.sig!==sig;S.exp={c,b,any,rows,done,log,sig};if(ch&&['a-dash','a-cash'].includes(S.view.name)&&!document.querySelector('#scrim')){const ae=document.activeElement;if(!(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)))render(true)}}catch(e){}}
// поступления по заказам за период: и в кассу, и на банк — сразу видно, без раскрытия плиток
function payRecent(from,to){if(!S.exp)return '';const E=S.exp,all=(E.rows||[]).concat(E.done||[]),byId={};all.forEach(x=>{byId[x.id]=x});
 const L=[];Object.keys(E.log||{}).forEach(id=>(E.log[id]||[]).forEach(l=>{const t=ms(l.at);if((l.how==='cash'||l.how==='bank')&&t>=from&&t<to&&firmOk(byId[id]||{}))L.push({l,x:byId[id]||{},t})}));
 if(!L.length)return '';L.sort((a,b)=>b.t-a.t);const sum=k=>L.filter(r=>r.l.how===k).reduce((a,r)=>a+r.l.amount,0);
 return '<section class="card"><div class="row between wrapx" style="gap:8px;margin-bottom:6px"><h3 style="margin:0">Получено по заказам за период</h3><span class="small muted"><span>в кассу:</span> <b data-noi18n>'+money(sum('cash'))+'</b> · <span>на банк:</span> <b data-noi18n>'+money(sum('bank'))+'</b></span></div>'+
  L.slice(0,40).map(r=>{const x=r.x,l=r.l,ack=l.ack_status==='wait'?'<div class="tiny" style="color:var(--warn)">⏳ ждёт подтверждения работника</div>':l.ack_status==='ok'?'<div class="tiny" style="color:var(--ok)">✓ работник подтвердил</div>':l.ack_status==='dispute'?'<div class="tiny" style="color:var(--bad)">⚠️ работник оспорил'+(l.ack_note?': <span data-noi18n>'+h(l.ack_note)+'</span>':'')+'</div>':'';
   return '<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;padding:8px 0;border-top:1px solid var(--line)"><div style="min-width:0">'+(x.firm?firmChip(x.firm)+' ':'')+'<b>'+hu(x.source||'—')+'</b><div class="tiny muted"><span data-noi18n>'+fT(r.t)+'</span> · <span>принял(а)</span> '+hu(l.by_name||'')+(x.status==='received'?' · <span>заказ оплачен полностью</span>':x.amount?' · <span>осталось</span> <span data-noi18n>'+money(x.amount)+'</span>':'')+(l.note?' · <span data-noi18n>'+h(l.note)+'</span>':'')+'</div>'+ack+cashFiles(l)+'</div><div style="text-align:right"><b style="color:var(--ok)" data-noi18n>+'+money(l.amount)+'</b><div><span class="chip '+(l.how==='cash'?'c-ok':'c-warn')+'">'+(l.how==='cash'?'в кассу':'на банк')+'</span></div></div></div>'}).join('')+
  (L.length>40?'<div class="tiny muted" style="margin-top:6px">Показаны последние 40.</div>':'')+'</section>'}
function expTiles(){if(!S.exp)return '';const rows=(S.exp.rows||[]).filter(firmOk),DONE=(S.exp.done||[]).filter(firmOk),LOG=S.exp.log||{},esum=k=>rows.filter(x=>x.kind===k).reduce((a,x)=>a+x.amount,0);const dmy=v=>'<span data-noi18n>'+h(String(v).slice(0,10).split('-').reverse().join('.'))+'</span>';
 const T=k=>{const L=rows.filter(x=>x.kind===k);const on=S.expOpen===k;return '<button class="kpi go exptile'+(on?' on':'')+'" data-act="expt" data-v="'+k+'" style="border-left:4px solid var(--'+(k==='cash'?'ok':k==='bank'?'warn':'info')+')"><b class="num">'+money(esum(k))+'</b><span>'+(k==='cash'?'ожидается наличными':k==='bank'?'ожидается на банк':'ожидается по объектам')+'</span><i class="kmore"><em data-noi18n>'+L.length+'</em> · '+(on?'Скрыть':'Подробнее')+' <em data-noi18n>'+(on?'▴':'▾')+'</em></i></button>'};
 const item=x=>{const lg=LOG[x.id]||[];const got=x.status==='open'?Math.max(0,(x.amount_total||x.amount)-x.amount):lg.reduce((a,l)=>a+(l.how==='edit'?0:l.amount),0);const tot=x.amount_total||(x.status==='open'?x.amount+got:got)||x.amount;
  return '<div style="padding:10px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))"><div class="row between"><div style="min-width:0"><b>'+hu(x.source||'—')+'</b><div class="tiny muted">'+(x.due?'<span>срок</span> '+dmy(x.due):'<span>без срока</span>')+((x.staff_id||x.brought_name)&&(x.origin||'worker')!=='worker'?' · <span>принёс работу:</span> <b data-noi18n>'+h(x.brought_name||(tech(x.staff_id)||{}).name||'—')+'</b> · <span>записал(а):</span> '+hu(x.by_name||''):x.by_name?' · '+(x.staff_id?'<span class="chip c-info" style="margin:0 4px 0 0">заказ работника</span>':'')+hu(x.by_name):'')+'</div>'+((x.photo||x.lat!=null)?'<div class="row" style="gap:8px;margin-top:6px;align-items:center">'+(x.photo?thumb(x.photo):'')+(x.lat!=null?'<a class="maplink" href="'+mapUrl(x)+'" target="_blank" rel="noopener">📍 Место на карте</a>':'')+'</div>':'')+'</div><div class="hamt">'+money(x.status==='open'?x.amount:tot)+'</div></div>'+
   (x.ack_status==='wait'?'<div class="tiny" style="margin-top:4px;color:var(--warn)">⏳ ждёт подтверждения работника</div>':x.ack_status==='ok'?'<div class="tiny" style="margin-top:4px;color:var(--ok)">✓ работник подтвердил</div>':x.ack_status==='dispute'?'<div class="small" style="margin-top:4px;color:var(--bad)">⚠️ работник оспорил'+(x.ack_note?': <span data-noi18n>'+h(x.ack_note)+'</span>':'')+(x.ack_voice?' <button class="linkbtn" data-act="fopen" data-path="'+h(x.ack_voice)+'">🎤 голосовое</button>':'')+'</div>':'')+
   (lg.length?'<div class="tiny" style="margin-top:6px"><span class="muted">всего ждали</span> <b>'+money(tot)+'</b> · <span class="muted">получено</span> <b>'+money(got)+'</b>'+(x.status==='open'?' · <span class="muted">осталось</span> <b>'+money(x.amount)+'</b>':'')+'</div>'+lg.map(l=>l.how==='edit'?'<div class="tiny" style="margin-top:3px;color:var(--warn)">'+dmy(l.at)+' — ✏️ <span>изменил(а)</span> <b data-noi18n>'+h(l.by_name||'')+'</b>: <span data-noi18n>'+h(l.note||'')+'</span></div>':'<div class="tiny muted" style="margin-top:3px">'+dmy(l.at)+' — <b style="color:var(--ok)">+'+money(l.amount)+'</b>'+(l.how?' · <span>'+(l.how==='cash'?'наличными':'на банк')+'</span>':'')+(l.by_name?' · <span>принял(а)</span> '+hu(l.by_name):'')+(l.note?' · <span data-noi18n>'+h(l.note)+'</span>':'')+cashFiles(l)+(l.ack_status==='wait'?' · <span style="color:var(--warn)">⏳ ждёт подтверждения работника</span>':l.ack_status==='ok'?' · <span style="color:var(--ok)">✓ работник подтвердил</span>':l.ack_status==='dispute'?'<div style="color:var(--bad)">⚠️ работник оспорил платёж'+(l.ack_note?': <span data-noi18n>'+h(l.ack_note)+'</span>':'')+(l.ack_voice?' <button class="linkbtn" data-act="fopen" data-path="'+h(l.ack_voice)+'">🎤 голосовое</button>':'')+'</div>':'')+'</div>').join(''):'')+'</div>'};
 let s='<div class="kgrid">'+T('cash')+T('bank')+(esum('any')||DONE.some(x=>x.kind==='any')?T('any'):'')+'</div>';
 if(S.expOpen){const L=rows.filter(x=>x.kind===S.expOpen),D=DONE.filter(x=>x.kind===S.expOpen);s+='<section class="card" style="margin-top:-4px">'+(L.length?L.map(item).join(''):'<div class="empty">Ничего не ожидается.</div>')+(D.length?'<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Получено полностью за 45 дней ('+D.length+')</summary>'+D.map(item).join('')+'</details>':'')+'</section>'}return s}
async function rqLoadMsgs(){try{const ids=(S.reqs||[]).filter(r=>['new','forwarded','waiting','approved'].includes(r.status)).map(r=>r.id);if(!ids.length){S.rqMsgs={};return}
 const r=await sb.from('cash_request_log').select('request_id,at,actor_role,kind,body,path').in('request_id',ids.slice(0,150)).in('kind',['text','voice','photo']).order('at');if(r.error)return;const L=r.data||[];S.rqUrls=S.rqUrls||{};
 await Promise.all(L.filter(m=>(m.kind==='voice'||m.kind==='photo')&&m.path&&!S.rqUrls[m.path]).map(async m=>{try{const u=await sb.storage.from('photos').createSignedUrl(m.path,3600);if(u.data)S.rqUrls[m.path]=u.data.signedUrl}catch(e){}}));
 const M={};L.forEach(m=>{(M[m.request_id]=M[m.request_id]||[]).push(m)});const ch=JSON.stringify(M)!==JSON.stringify(S.rqMsgs||{});S.rqMsgs=M;if(ch&&['a-dash','a-req'].includes(S.view.name)&&!document.querySelector('#scrim')&&!rqRec){const ae=document.activeElement;if(!(ae&&/INPUT|TEXTAREA/.test(ae.tagName)))render(true)}}catch(e){}}
function rqMsgs(r,short){const L=((S.rqMsgs||{})[r.id]||[]).filter(m=>m.actor_role!=='admin');if(!L.length)return '';
 return '<div class="rqmsgs">'+L.map(m=>'<div class="rqmsg '+(m.actor_role==='cashier'?'c':'w')+'"><span class="tiny muted">'+(RQROLE[m.actor_role]||m.actor_role)+' · '+fT(ms(m.at))+'</span><div>'+(m.kind==='text'?hu(m.body||''):m.kind==='photo'?((m.body?hu(m.body)+'<br>':'')+(short?'<span class="muted">📷 Фото чека</span>':S.rqUrls&&S.rqUrls[m.path]?'<img src="'+h(S.rqUrls[m.path])+'" alt="Фото чека" style="max-width:100%;max-height:360px;border-radius:12px;display:block;margin-top:4px">':'<span class="muted">Фото чека</span>')):(!short&&S.rqUrls&&S.rqUrls[m.path]?VPB+'<audio hidden src="'+h(S.rqUrls[m.path])+'"></audio>':'<span class="muted">'+VIC+' Голосовое сообщение</span>'))+'</div></div>').join('')+'</div>'}
function rqThread(){const L=S.rqLog;if(L===null||L===undefined)return '<div class="small muted">Загрузка…</div>';
 return L.length?L.map(m=>{const txt=m.kind==='text'?hu(m.body||''):m.kind==='photo'?(S.rqUrls&&S.rqUrls[m.path]?'<img src="'+h(S.rqUrls[m.path])+'" alt="Фото чека" style="max-width:100%;max-height:360px;border-radius:12px">':'<span class="muted">Фото чека</span>'):m.kind==='voice'?(S.rqUrls&&S.rqUrls[m.path]?''+VPB+'<audio hidden src="'+h(S.rqUrls[m.path])+'" style="height:34px"></audio>':'<span class="muted">Голосовое сообщение</span>'):'<span class="muted">'+(RQEV[m.code]||hu(m.code||''))+((['created','approved','paid','boss_created'].includes(m.code)&&m.body)?': '+money(+m.body):'')+'</span>';
  return '<div class="small" style="padding:4px 0"><span class="tiny muted">'+fT(ms(m.at))+' · '+(RQROLE[m.actor_role]||m.actor_role)+'</span><div>'+txt+'</div></div>'}).join(''):'<div class="small muted">Сообщений пока нет.</div>'}
function rqVoiceBox(id){const R=S.rqVoice&&S.rqVoice.id===id?S.rqVoice:null;
 if(rqRec&&rqRec.rid===id)return '<div class="row" style="gap:8px"><b class="small" style="color:var(--bad)">● Идёт запись…</b><button class="btn danger" data-act="rqrec" data-id="'+h(id)+'">Остановить запись</button></div>';
 if(R)return '<div class="row wrapx" style="gap:8px">'+VPB+'<audio hidden src="'+h(R.url)+'" style="height:36px;max-width:100%"></audio><button class="btn ghost sm" data-act="rqrecdel">Удалить запись</button></div>';
 return '<button class="btn ghost block" data-act="rqrec" data-id="'+h(id)+'">'+VIC+' Записать голосовое</button>'}
function rqRow(r){const open=S.rqOpen===r.id;const t=RQST[r.status]||[r.status,'chip'];const live=['new','forwarded','waiting'].includes(r.status);
 const ak='rqa_'+r.id,nk='rqn_'+r.id;const av=S.form[ak]!=null?S.form[ak]:String(r.amount_approved||r.amount_asked);
 const dec=live?'<div class="rqdec">'+
  '<div class="rqamt"><label class="tiny muted" for="ra-'+h(r.id)+'">Сумма, ֏ (можно изменить)</label><div class="row" style="gap:6px"><button class="btn ghost" data-act="rqstep" data-id="'+h(r.id)+'" data-v="-5000" aria-label="Уменьшить">−</button><input id="ra-'+h(r.id)+'" class="inp num" inputmode="numeric" data-f="'+ak+'" value="'+h(av)+'"><button class="btn ghost" data-act="rqstep" data-id="'+h(r.id)+'" data-v="5000" aria-label="Увеличить">+</button></div></div>'+
  '<input class="inp rqnote" data-f="'+nk+'" maxlength="500" placeholder="Комментарий (необязательно)" value="'+h(S.form[nk]||'')+'">'+
  '<div class="rqtools">'+rqVoiceBox(r.id)+(r.origin==='boss'||S.form['rqo_'+r.id]?'':'<button class="btn ghost block" data-act="rqextra" data-id="'+h(r.id)+'">'+I.plus+'Добавить задачу и деньги сверху</button>')+'</div>'+
  (r.origin!=='boss'&&S.form['rqo_'+r.id]?'<div class="rqextra rqfull"><b class="small">Добавить задачу и деньги на неё</b><input class="inp" data-f="rqt_'+r.id+'" maxlength="200" placeholder="Что ещё сделать (например: купить отвёртки)" value="'+h(S.form['rqt_'+r.id]||'')+'"><input class="inp num" inputmode="numeric" data-f="rqx_'+r.id+'" placeholder="Сколько добавить сверху, ֏" value="'+h(S.form['rqx_'+r.id]||'')+'"><span class="tiny muted">Сумма прибавится к запросу, у сотрудника появится эта задача.</span></div>':'')+
  '<div class="rqbtns"><button class="btn primary ok" data-act="rqdo" data-id="'+h(r.id)+'" data-v="approve">✓ Одобрить</button><button class="btn ghost" data-act="rqdo" data-id="'+h(r.id)+'" data-v="wait">⏳ Подождать</button><button class="btn danger" data-act="rqdo" data-id="'+h(r.id)+'" data-v="reject">✕ Отклонить</button></div></div>':'';
 return '<section class="card tight rqcard"><div><div class="rqhead"><b>'+hu(r.requester_name||'—')+'</b><span class="rqsum">'+rqAmt(r)+'</span></div><div class="rqpurp">'+hu(r.purpose||'')+'</div><div class="tiny muted">'+fT(ms(r.created_at))+(r.origin==='boss'?' · назначили вы':r.origin==='cashier'?' · запросил кассир':'')+' · <span class="'+t[1]+'">'+t[0]+'</span></div>'+(r.task_id?(()=>{const tk=(S.tasks||[]).find(x=>x.id===r.task_id);return tk?'<div class="small">Задача: '+(tk.status==='done'?'<b style="color:var(--ok)">выполнена</b>, потрачено '+money(r.amount_approved||r.amount_asked):tk.status==='report'?'сотрудник сообщил о готовности':'в работе')+'</div>':''})():'')+'</div>'+rqMsgs(r)+dec+
  '<div style="margin-top:8px"><button class="btn ghost sm" data-act="rqopen" data-id="'+h(r.id)+'">'+(open?'Скрыть переписку':'Переписка и голосовые')+'</button></div>'+
  (open?'<div style="margin-top:8px;border-top:1px solid var(--line,#ddd);padding-top:8px">'+rqThread()+'</div>':'')+'</section>'}
function vReq(){const f=S.rqF||'wait';const all=S.reqs||[];
 const wait=all.filter(r=>r.status==='forwarded'||r.status==='waiting'),nw=all.filter(r=>r.status==='new'),pay=all.filter(r=>r.status==='approved');
 const lst=f==='wait'?wait:f==='new'?nw:f==='pay'?pay:all;
 let s=atop('Запросы денег','<div class="row wrapx"><button class="btn ghost sm" data-act="rqcsv">Скачать в Excel</button><button class="btn primary sm" data-act="rqnew">Назначить выдачу сотруднику</button></div>');
 if(S.reqMissing)s+='<div class="flag warn">'+I.alert+'<span>Выполните в Supabase файл migration_requests.sql: без него запросы денег не работают.</span></div>';
 s+='<div class="kgrid">'+kpiF('wait',(wait.length+bfWait().length)+' · '+money(wait.reduce((a,r)=>a+(+r.amount_asked||0),0)+bfWait().filter(x=>x.kind!=='topup').reduce((a,x)=>a+(+x.amount||0),0)),'ждут вашего решения',wait.some(r=>r.status==='forwarded')||bfWait().length>0)+kpiF('new',nw.length,'у кассира, ещё не переданы')+kpiF('pay',pay.length,'одобрено, касса выдаёт')+'</div>';
 s+='<div class="filters">'+[['wait','Ждут решения'],['new','У кассира'],['pay','К выдаче'],['all','Все']].map(x=>'<button class="'+(f===x[0]?'on':'')+'" data-act="rqf" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>';
 const bfh=(f==='wait'||f==='all')?bfBlock():'';s+=bfh;s+=lst.length?lst.slice(0,200).map(rqRow).join(''):(bfh?'':'<div class="empty">Запросов нет.</div>');
 s+='<p class="small muted">Запрос идёт кассиру; вы видите его сразу, но уведомление приходит, когда кассир передаст его вам. Решение: одобрить (можно изменить сумму), отклонить или попросить подождать. Выдаёт деньги кассир наличными.</p>';
 return s}
const VPB='<button type="button" class="vpb" data-vp aria-label="Слушать"><img class="vpi" src="icons/play.png" alt="" width="30" height="30"><span>Слушать</span></button>';
const VIC='<img class="vic" src="icons/voice.png" alt="" width="26" height="26" style="vertical-align:middle">';
let rqRec=null;
async function rqRecord(rid){if(rqRec){rqRec.stop();return}
 if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Этот браузер не умеет записывать голос');
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return toast('Нет доступа к микрофону')}
 const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(x))||'';
 const mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);const chunks=[];
 mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
 mr.onstop=()=>{stream.getTracks().forEach(t=>t.stop());rqRec=null;const blob=new Blob(chunks,{type:mr.mimeType||mime||'audio/webm'});if(S.rqVoice&&S.rqVoice.url)try{URL.revokeObjectURL(S.rqVoice.url)}catch(e){}S.rqVoice={id:rid,blob,url:URL.createObjectURL(blob)};render(true);rqVoiceUi()};
 if(S.rqVoice&&S.rqVoice.id!==rid)rqClear();
 rqRec=mr;mr.rid=rid;mr.start();render(true);rqVoiceUi()}
function rqVoiceUi(){const el=document.getElementById('rq-voice');if(!el)return;
 el.innerHTML=rqRec?'<b class="small">Идёт запись…</b> <button class="btn danger sm" data-act="rqrec" data-id="new">Остановить</button>':S.rqVoice?''+VPB+'<audio hidden src="'+h(S.rqVoice.url)+'" style="height:34px;vertical-align:middle"></audio> <button class="btn ghost sm" data-act="rqrecdel">Удалить</button>':'<button class="btn ghost" data-act="rqrec" data-id="new">'+VIC+' Записать голосовое</button>'}
async function rqUpload(){const R=S.rqVoice;if(!R||!R.blob)return null;const path=S.session.user.id+'/req_'+Date.now()+'.webm';
 const up=await sb.storage.from('photos').upload(path,R.blob,{contentType:R.blob.type||'audio/webm',upsert:false});if(up.error)throw new Error(up.error.message);return path}
function rqClear(){if(S.rqVoice&&S.rqVoice.url)try{URL.revokeObjectURL(S.rqVoice.url)}catch(e){}S.rqVoice=null;rqRec=null}
const RQERR={BAD_AMOUNT:'Неверная сумма',NEED_PURPOSE:'Впишите, на что деньги',NOT_FOUND:'Запрос не найден',FORBIDDEN:'Нет прав',BAD_DECISION:'Неверное решение',BAD_RECIPIENT:'Сотрудник не подходит',REQ_CLOSED:'Запрос уже закрыт',EMPTY:'Впишите сообщение или запишите голос'};
const rqErr=e=>RQERR[e&&e.message]||('Ошибка: '+(e&&e.message||e));
/* ---------- обращения сотрудников к директору ---------- */
const AP_ST={new:['новое','chip c-bad'],seen:['просмотрено, ждёт решения','chip c-warn'],approved:['одобрено','chip c-ok'],rejected:['отклонено','chip c-bad'],changes:['отправлено на правки','chip c-warn'],noted:['принято к сведению','chip c-ok']};
const AP_K={problem:'Проблема',approve:'На согласование'};
const AP_EV={created:'Обращение отправлено',seen:'Директор открыл',approved:'Одобрено',rejected:'Отклонено',changes:'Нужны правки',noted:'Принято к сведению',resubmitted:'Сотрудник прислал исправленное',reminder:'Напоминание'};
const AP_ERR={EMPTY:'Впишите текст, запишите голос или приложите файл',FORBIDDEN:'Нет прав',NOT_FOUND:'Обращение не найдено',BAD_DECISION:'Неверное решение',FILE_NOT_FOUND:'Файл не загрузился, попробуйте ещё раз'};
const apErr=e=>AP_ERR[e&&e.message]||('Ошибка: '+(e&&e.message||e));
const apWait=()=>(S.appeals||[]).filter(a=>a.status==='new'||a.status==='seen');
async function loadAppeals(){try{const since=new Date(Date.now()-180*864e5).toISOString();
 const r=await sb.from('appeals').select('*').or('status.in.(new,seen,changes),created_at.gte.'+since).order('created_at',{ascending:false}).limit(500);
 if(r.error){S.apMissing=true;return}S.apMissing=false;S.appeals=r.data||[];render(true)}catch(e){}}
function apDash(){const w=apWait();if(!w.length)return '';
 return '<section class="card hreq"><div class="row between"><h2 style="margin:0">Обращения сотрудников</h2><span class="chip c-bad" data-noi18n>'+w.length+'</span></div>'+w.slice(0,3).map(a=>'<button class="hreqrow" data-act="apgo" data-id="'+h(a.id)+'"><div><b>'+hu(a.staff_name||'—')+'</b> <span class="chip '+(a.kind==='approve'?'c-info':'c-warn')+'">'+AP_K[a.kind]+'</span><div class="small">'+hu(a.body||'вложения')+'</div></div><div class="tiny muted">'+fT(ms(a.created_at))+'</div></button>').join('')+(w.length>3?'<button class="btn ghost block" data-act="nav" data-v="a-appeals">Все обращения</button>':'')+'</section>'}
function apFile(m){const nm=m.code||'файл';const pdf=/\.pdf$/i.test(nm);
 return '<button class="btn ghost sm" data-act="apfile" data-path="'+h(m.path)+'" data-v="'+h(nm)+'">📎 <span data-noi18n>'+h(nm)+'</span>'+(pdf?' · PDF':'')+'</button>'}
function apThread(){const L=S.apLog;if(L==null)return '<div class="small muted">Загрузка…</div>';
 return L.length?L.map(m=>{const who=m.actor_role==='admin'?'Вы':m.actor_role==='worker'?hu(m.actor_name||'Сотрудник'):'Система';
  const body=m.kind==='text'?'<div data-noi18n style="white-space:pre-wrap">'+h(m.body||'')+'</div>':m.kind==='photo'?thumb(m.path,'apimg'):m.kind==='file'?apFile(m):m.kind==='voice'?audioEl(m.path):'<span class="muted">'+(AP_EV[m.code]||hu(m.code||''))+'</span>';
  return '<div class="small" style="padding:6px 0;border-bottom:1px dashed var(--line)"><span class="tiny muted">'+fT(ms(m.at))+' · '+who+'</span>'+body+'</div>'}).join(''):'<div class="small muted">Пусто.</div>'}
function apCard(a){const open=S.apOpen===a.id;const st=AP_ST[a.status]||[a.status,'chip'];const tk=a.task_id&&(S.tasks||[]).find(t=>t.id===a.task_id);
 const nk='apn_'+a.id;const live=a.status==='new'||a.status==='seen';
 const btns=a.kind==='approve'?'<button class="btn primary ok" data-act="apdo" data-id="'+h(a.id)+'" data-v="approved">✓ Одобрить</button><button class="btn ghost" data-act="apdo" data-id="'+h(a.id)+'" data-v="changes">✏️ Нужны правки</button><button class="btn danger" data-act="apdo" data-id="'+h(a.id)+'" data-v="rejected">✕ Отклонить</button>':'<button class="btn primary ok" data-act="apdo" data-id="'+h(a.id)+'" data-v="noted">✓ Принято к сведению</button>';
 const dec='<div class="rqdec"><input class="inp rqnote" data-f="'+nk+'" maxlength="1000" placeholder="Ваш ответ сотруднику (необязательно)" value="'+h(S.form[nk]||'')+'">'+
  '<div class="rqtools">'+rqVoiceBox(a.id)+'</div>'+
  '<div class="rqbtns">'+(live?btns:'')+'<button class="btn ghost" data-act="apsay" data-id="'+h(a.id)+'">💬 Только ответить</button></div></div>';
 return '<section class="card tight rqcard"><div class="rqhead"><b>'+hu(a.staff_name||'—')+'</b><span class="chip '+(a.kind==='approve'?'c-info':'c-warn')+'">'+AP_K[a.kind]+'</span></div>'+
  (a.body?'<div class="rqpurp" data-noi18n style="white-space:pre-wrap">'+h(a.body)+'</div>':'')+
  '<div class="tiny muted">'+fT(ms(a.created_at))+(tk?' · задача: <span data-noi18n>'+h(tk.title)+'</span>':'')+' · <span class="'+st[1]+'">'+st[0]+'</span>'+(a.decided_by&&!live?' · '+hu(a.decided_by):'')+'</div>'+
  '<div style="margin-top:8px"><button class="btn ghost sm" data-act="apopen" data-id="'+h(a.id)+'">'+(open?'Скрыть':'Открыть: файлы, голосовые, переписка')+'</button></div>'+
  (open?'<div style="margin-top:8px;border-top:1px solid var(--line);padding-top:4px">'+apThread()+'</div>'+dec:'')+'</section>'}
const apActions={
 async apopen(d){if(S.apOpen===d.id&&!d.keep){S.apOpen=null;render(true);return}S.apOpen=d.id;S.apLog=null;render(true);
  const a=(S.appeals||[]).find(x=>x.id===d.id);
  if(a&&a.status==='new'){try{await sb.rpc('appeal_seen',{p_id:d.id});a.status='seen'}catch(e){}}
  const r=await sb.from('appeal_log').select('at,actor_role,actor_name,kind,code,body,path').eq('appeal_id',d.id).order('at').order('id');
  if(S.apOpen===d.id){S.apLog=r.error?[]:(r.data||[]);render(true)}},
 async send(id,decision){if(S.busy)return;const a=(S.appeals||[]).find(x=>x.id===id);if(!a)return;const nk='apn_'+id;const note=String(S.form[nk]||'').trim()||null;
  const hasVoice=S.rqVoice&&S.rqVoice.id===id;
  if(!decision&&!note&&!hasVoice)return toast('Впишите ответ или запишите голос');
  if(decision==='rejected'&&await confirmBox('Отклонить?',hu((a.staff_name||'')+': '+(a.body||'')).slice(0,160),'Отклонить')!=='y')return;
  S.busy=true;try{const vp=hasVoice?await rqUpload():null;
   const x=decision?await sb.rpc('appeal_decide',{p_id:id,p_decision:decision,p_note:note,p_voice:vp}):await sb.rpc('appeal_say',{p_id:id,p_body:note,p_voice:vp,p_files:[]});
   if(x.error)throw x.error;if(x.data&&x.data.error)throw new Error(x.data.error);
   if(hasVoice)rqClear();delete S.form[nk];
   toast(decision==='approved'?'Одобрено, сотрудник получит уведомление':decision==='rejected'?'Отклонено':decision==='changes'?'Отправлено на правки':decision==='noted'?'Отмечено: принято к сведению':'Ответ отправлен');
   S.busy=false;await loadAppeals();await apActions.apopen({id,keep:1})}catch(e){S.busy=false;toast(apErr(e))}}};
function vAppeals(){const f=S.apF||'wait',k=S.apK||'';const all=S.appeals||[];
 const wait=apWait(),ch=all.filter(a=>a.status==='changes'),done=all.filter(a=>['approved','rejected','noted'].includes(a.status));
 const base=f==='wait'?wait:f==='changes'?ch:f==='done'?done:all;const lst=k?base.filter(a=>a.kind===k):base;
 let s=atop('Обращения сотрудников');
 if(S.apMissing)s+='<div class="flag warn">'+I.alert+'<span>В базе нет таблицы обращений: выполните в Supabase файл migration_appeals.sql.</span></div>';
 s+='<div class="kgrid">'+kpiFl(wait.length,'ждут вашего решения',wait.length>0,'apf','wait',f==='wait')+kpiFl(ch.length,'отправлены на правки',false,'apf','changes',f==='changes')+kpiFl(done.length,'решены',false,'apf','done',f==='done')+'</div>';
 s+='<div class="filters">'+[['','Все'],['problem','Проблемы'],['approve','На согласование']].map(x=>'<button class="'+(k===x[0]?'on':'')+'" data-act="apk" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>';
 s+=lst.length?lst.map(apCard).join(''):'<div class="empty">'+(f==='wait'?'Новых обращений нет.':'Обращений нет.')+'</div>';
 s+='<p class="small muted">Сотрудник пишет из приложения: о проблеме или присылает чертёж на согласование. Видите только вы. Пока решение не принято, напоминание приходит раз в 3 часа.</p>';
 return s}


function vDebts(){if(!window.ArevDebts){if(!vDebts.l){vDebts.l=1;const sc=document.createElement('script');sc.src='debts.js?v=185';sc.onload=()=>render(true);document.head.appendChild(sc)}return atop('Долги партнёрам')+'<div class="empty">Загрузка…</div>'}if(!vDebts.i){vDebts.i=1;ArevDebts.init({sb:sb,render:()=>render(true),toast:toast})}return atop('Долги партнёрам')+ArevDebts.view()}
const VIEWS={'a-partners':vPartners,'a-debts':vDebts,'a-leads':vLeads,'a-leaves':vLeaves,'a-appeals':vAppeals,'a-req':vReq,'a-cash':vCash,'a-report':vReport,'a-dash':vDash,'a-staff':vStaff,'a-emp':vEmp,'a-shifts':vShifts,'a-fuel':vFuel,'a-orders':vOrders,'a-new':vNew,'a-order':vOrder,'a-buys':vBuys,'a-day':vDay,'a-place':vPlace,'a-live':vLive,'a-log':vLog,'a-tasks':vTasks,'a-places':vPlaces,'a-issues':vIssues,'a-photos':vPhotos,'a-talks':vTalks,'a-settings':vSettings};
function render(keep){const y=window.scrollY;const root=document.getElementById('root');const _sd=document.querySelector('.side');const _sy=_sd?_sd.scrollTop:(S._sideY||0);
 if(!CFG.SUPABASE_URL||/ВАШ_ПРОЕКТ/.test(CFG.SUPABASE_URL)){root.innerHTML='<div class="loginwrap"><div class="card"><h2>Админка не настроена</h2><p class="small">Откройте файл config.js и вставьте адрес проекта Supabase и ключ anon public.</p></div></div>';return}
 if(S.boot||S.checking)root.innerHTML='<div class="bootsplash"><div class="bootlogo">Arev</div><div class="bootdot"></div></div>';else if(!S.session)root.innerHTML=vLogin();else if(!S.isAdmin)root.innerHTML=vClaim();else if(!S.loaded)root.innerHTML=shell('<div class="empty">Загрузка…</div>');else{let body;try{body=(VIEWS[S.view.name]||vDash)()}catch(e){console.error(e);body='<div class="card"><h2>Не удалось показать страницу</h2><p class="small">Сообщите разработчику текст ошибки: '+h(String(e&&e.message||e))+'</p></div>'}root.innerHTML=shell(body)}
 {const sd=document.querySelector('.side');if(sd){sd.scrollTop=_sy;const on=sd.querySelector('.nav button.on');if(on){const a=on.getBoundingClientRect(),b=sd.getBoundingClientRect();if(a.top<b.top+8||a.bottom>b.bottom-8)on.scrollIntoView({block:'center'})}S._sideY=sd.scrollTop}}
 if(keep)window.scrollTo(0,y);signPending();if(S.view.name==='a-day'&&S.loaded&&S.isAdmin)initDayMap();else if(S.view.name==='a-places'&&S.loaded&&S.isAdmin)initPlacesMap();else if(S.view.name==='a-live'&&S.loaded&&S.isAdmin)initLiveMap();else if(S.map){try{S.map.remove()}catch(e){}S.map=null}}
function go(name,p){if(S.view&&S.view.name&&(S.view.name!==name||JSON.stringify(S.view.p||{})!==JSON.stringify(p||{}))){S.hist=S.hist||[];S.hist.push(S.view);if(S.hist.length>40)S.hist.shift();try{history.pushState({a:1},'')}catch(e){}}S.view={name,p:p||{}};S.form={};render();window.scrollTo(0,0)}
// шаг назад: закрыть окно → предыдущий экран → главная; false — идти некуда (приложение закроется)
function stepBack(){const v=document.querySelector('.viewer');if(v){v.remove();return true}if(document.getElementById('scrim')){closeSheet(null);return true}if(!S.session||!S.isAdmin)return false;if(S.hist&&S.hist.length){S.view=S.hist.pop();S.form={};render();window.scrollTo(0,0);return true}if(S.view&&S.view.name!=='a-dash'){S.view={name:'a-dash',p:{}};S.form={};render();return true}return false}
// нажали на уведомление в приложении: открыть экран по теме
const GO_MAP={debt:'a-debts',task:'a-tasks',req:'a-req',cash:'a-cash',order:'a-cash',appeal:'a-appeals',leave:'a-leaves',lead:'a-leads',place:'a-places',vehicle:'a-staff',shift:'a-shifts'};
window.AREV_GO=(link,taskId)=>{const v=GO_MAP[link];if(!v)return false;if(!S.isAdmin||!S.loaded){if(!window.__goT){let n=0;window.__goT=setInterval(()=>{if(++n>80||(S.isAdmin&&S.loaded)){clearInterval(window.__goT);window.__goT=null;if(S.isAdmin&&S.loaded)window.AREV_GO(link,taskId)}},500)}return false}try{if(link==='task'&&taskId){go('a-tasks',{});if(typeof ACT.topen==='function')ACT.topen({id:taskId})}else go(v,{})}catch(e){}return true};
if(window.AREV_PENDING_GO)setTimeout(()=>window.AREV_GO(window.AREV_PENDING_GO[0],window.AREV_PENDING_GO[1]),0);
window.AREV_BACK=stepBack;window.addEventListener('popstate',()=>{if(!window.AREV_NATIVE)stepBack()});
let toastT;function toast(m){let el=document.getElementById('toast');if(!el){el=document.createElement('div');el.id='toast';el.className='toast';document.body.appendChild(el)}el.textContent=m;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{el.hidden=true},3500)}
let sheetRes=null;function sheet(html,cls){closeSheet(null);return new Promise(r=>{sheetRes=r;const s=document.createElement('div');s.className='scrim'+(cls?' '+cls:'');s.id='scrim';s.innerHTML='<div class="sheet" role="dialog" aria-modal="true">'+html+'</div>';s.addEventListener('click',e=>{if(e.target===s)closeSheet(null)});document.body.appendChild(s);const i=s.querySelector('input,button');if(i)i.focus()})}
function closeSheet(v){S.tcur=null;const s=document.getElementById('scrim');if(s)s.remove();if(sheetRes){const r=sheetRes;sheetRes=null;r(v)}}
const confirmBox=(title,text,ok)=>sheet('<h2>'+title+'</h2><p class="small">'+text+'</p><button class="btn danger block" data-act="sheet" data-v="y">'+ok+'</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
async function upd(table,id,patch,msg){const r=await sb.from(table).update(patch).eq('id',id);if(r.error){toast('Ошибка: '+r.error.message);return false}if(msg)toast(msg);await load();return true}

/* ---------- действия ---------- */
const ACT={
 async ldok(d){const x=(S.leads||[]).find(y=>y.id===d.id);if(!x||!confirm(window.tr('Подтвердить за работника? Заявка станет объектом с ожидаемой суммой.')+' '+(x.client_name||'')+' · '+money(x.price||0)))return;const r=await sb.rpc('lead_confirm',{p_id:d.id,p_ok:true,p_note:null});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));toast('Заявка стала объектом');await load();render(true)},
 async ldclose(d){const v=prompt(window.tr('Почему не состоялась? (отказ банка, клиент передумал…)'),'');if(v===null)return;const r=await sb.rpc('lead_stage',{p_id:d.id,p_to:'closed',p_reason:v||null});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));toast('Заявка закрыта');await load();render(true)},
 vehnew:d=>{S.vehAdd=d.id;['vid','vn','vp','vf','vo','vr','va'].forEach(k=>delete S.form[k]);render(true)},
 vehcancel:()=>{S.vehAdd=null;['vid','vn','vp','vf','vo','vr','va'].forEach(k=>delete S.form[k]);render(true)},
 vehedit:d=>{const v=(S.vehicles||[]).find(x=>x.id===d.id);if(!v)return;Object.assign(S.form,{vid:v.id,vn:v.name||'',vp:v.plate||'',vf:v.fuel_type,vo:v.norm!=null?String(v.norm):'',vr:v.fuel_rate?String(v.fuel_rate/100):'',va:v.active?'1':'0'});render(true)},
 async vehsave(d){const f=S.form,n=String(f.vn||'').trim();if(!n)return toast('Впишите марку и модель');const num=x=>{const v=parseFloat(String(x||'').replace(',','.'));return isFinite(v)&&v>0?v:null};const rt=num(f.vr);
  const r=await sb.rpc('vehicle_save',{p_id:f.vid||null,p_staff:d.id,p_name:n,p_plate:String(f.vp||'').trim()||null,p_fuel:f.vf||'petrol',p_norm:num(f.vo),p_rate:rt?Math.round(rt*100):null,p_active:f.va!=='0'});
  if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));S.vehAdd=null;['vid','vn','vp','vf','vo','vr','va'].forEach(k=>delete S.form[k]);toast('Сохранено');await load();render(true)},
 async lvok(d){const r=await sb.rpc('leave_decide',{p_id:d.id,p_ok:true,p_note:null});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));toast('Разрешено, сотрудник получит уведомление');await load();render(true)},
 async lvno(d){const n=prompt(window.tr('Причина отказа (необязательно)'),'');if(n===null)return;const r=await sb.rpc('leave_decide',{p_id:d.id,p_ok:false,p_note:n||null});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));toast('Отказано, сотрудник получит уведомление');await load();render(true)},
 prtclear:()=>{['pn','pph','ptx','pno','pid'].forEach(k=>delete S.form[k]);render(true)},
 prtedit:d=>{const p=(S.partners||[]).find(x=>x.id===d.id);if(!p)return;Object.assign(S.form,{pid:p.id,pn:p.name||'',pph:p.phone||'',ptx:p.tax_id||'',pno:p.note||''});render(true);window.scrollTo(0,0)},
 prtopen:d=>{S.popen=S.popen===d.id?null:d.id;render(true)},
 async prtsave(){const f=S.form,n=String(f.pn||'').trim();if(!n)return toast('Впишите название или имя партнёра');
  const args={p_name:n,p_phone:String(f.pph||'').trim()||null,p_tax:String(f.ptx||'').trim()||null,p_note:String(f.pno||'').trim()||null};
  const r=f.pid?await sb.rpc('partner_update',{p_id:f.pid,...args}):await sb.rpc('partner_add',args);
  if(r.error)return toast('Ошибка: '+r.error.message);const d=r.data||{};if(d.error==='EXISTS')return toast('Такой партнёр уже есть в списке');if(d.error)return toast(d.error);
  const was=!!f.pid;['pn','pph','ptx','pno','pid'].forEach(k=>delete S.form[k]);toast(was?'Сохранено':'Партнёр добавлен');await load();render(true)},
 fopen:d=>{const w=window.open('','_blank');sb.storage.from('photos').createSignedUrl(d.path,3600).then(u=>{if(u&&u.data){if(w)w.location=u.data.signedUrl;else location.href=u.data.signedUrl}else{if(w)w.close();toast('Файл недоступен')}},()=>{if(w)w.close();toast('Файл недоступен')})},
 sheet(d){closeSheet(d.v)},
 lang(d){if(window.setAdminLang)window.setAdminLang(d.v)},
 nav(d){go(d.v)},
 ago(d){go(d.v,d.id?{id:d.id}:{})},
 per(d){S.per=d.v;LS.set('per',d.v);render(true)},
 filter(d){S.filter=d.v;render(true)},
 bfilter(d){S.bf=d.v;render(true)},
 async more(){const MNk=['a-dash','a-req','a-tasks','a-cash'];const v=await sheet('<div class="grab"></div><div class="row between"><h2 style="margin:0">Разделы</h2><button class="xbtn" data-act="sheet" data-v="" aria-label="Закрыть">✕</button></div><div class="mtiles">'+ANAV.filter(x=>!MNk.includes(x[0])).map(x=>'<button class="mtile" data-act="sheet" data-v="'+x[0]+'">'+nic(NIC[x[0]]||'home',40)+'<span>'+x[1]+'</span></button>').join('')+'</div>'+(installable()?'<button class="btn primary block" data-act="sheet" data-v="install">Установить на телефон</button>':'')+'<button class="btn ghost block" data-act="sheet" data-v="logout">Выйти</button>','bot');
  if(!v)return;if(v==='logout')return ACT.logout();if(v==='install')return ACT.install();go(v)},
 async install(){if(installEvt){installEvt.prompt();try{await installEvt.userChoice}catch(e){}installEvt=null;render(true);return}
  if(isIOS())await sheet('<h2>Установка на iPhone</h2><p class="small">1. Нажмите кнопку «Поделиться» внизу Safari (квадрат со стрелкой).<br>2. Выберите «На экран «Домой»».<br>3. Нажмите «Добавить». Иконка Arev Admin появится на главном экране.</p><button class="btn primary block" data-act="sheet" data-v="">Понятно</button>')},
 ilv(d){S.ilv=d.v;render(true)},
 prif(d){S.priF=d.v||'';render(true)},weekf(d){S.weekF=!!d.v;render(true)},kindf(d){S.kindF=d.v||'';render(true)},stopunk(d){S.stopUnk=!!d.v;render(true)},
 empset(){S.empSet=!S.empSet;render(true);if(S.empSet){const e=document.getElementById('empset');if(e)e.scrollIntoView({behavior:'smooth',block:'start'})}},
 iper(d){S.iper=d.v;render(true)},icat(d){S.icat=S.icat===d.v?'':d.v;render(true)},iemp(d){S.empF=S.empF===d.id?null:d.id;render(true)},ireset(){S.empF=null;S.icat='';render(true)},
 livefly(d){if(S.map){S.map.setView([+d.lat,+d.lng],16);document.getElementById('livemap').scrollIntoView({behavior:'smooth',block:'center'})}},
 async eqadd(d){const e=S.form.eq||{};if(!(e.model||'').trim())return toast('Укажите модель');const row={place_id:d.id,kind:e.kind||'other',model:e.model.trim(),serial:(e.serial||'').trim()||null,qty:Math.max(1,parseInt(e.qty,10)||1),installed_at:e.installed_at||null,warranty_until:e.warranty_until||null,note:(e.note||'').trim()||null};
  const r=await sb.from('equipment').insert(row);if(r.error)return toast('Ошибка: '+r.error.message);S.form.eq={kind:e.kind,qty:'1'};toast('Добавлено: '+row.model);await load()},
 async eqdel(d){const q=S.equip.find(x=>x.id===d.id);if(!q)return;if(await confirmBox('Убрать оборудование?',h(q.model)+(q.serial?' № '+h(q.serial):''),'Убрать')!=='y')return;const r=await sb.from('equipment').delete().eq('id',d.id);if(r.error)return toast('Ошибка: '+r.error.message);toast('Убрано');await load()},
 tfilter(d){S.tf=d.v;render(true)},
 async talkai(d){const t=(S.talks||[]).find(x=>x.id===d.id);const r=await sb.functions.invoke('talk-ai',{body:{talk_id:d.id}});
  if(r.error||(r.data&&r.data.error)){let m=(r.data&&r.data.error)||'';if(!m&&r.error&&r.error.context&&r.error.context.json){try{m=(await r.error.context.json()).error}catch(e){}}return toast('Не получилось: '+(m||(r.error&&r.error.message)||'ошибка'))}
  if(t)t.status='processing';render(true);toast('ИИ готовит отчёт, обычно 1–2 минуты');setTimeout(()=>load(),60000);setTimeout(()=>load(),120000)},
 tdshift(d){S.taskDate=ymd(ymdTs(S.taskDate||ymd(Date.now()))+(+d.v)*864e5+36e5);render(true)},
 pltask(d){S.taskDate=S.taskDate||ymd(Date.now());go('a-tasks');S.form.tk={emp:S.empF||'',place:d.id};render()},
 async tadd(){const tk=S.form.tk||{};if(!tk.emp)return toast('Выберите сотрудника');const pl=S.places.find(p=>p.id===tk.place);const title=(tk.title||'').trim()||(pl?pl.name:'');if(!title)return toast('Напишите, что сделать');
  const n=S.tasks.filter(t=>t.masterId===tk.emp&&t.day===S.taskDate).length;
  if(tk.emp2&&tk.emp2===tk.emp)return toast('Второй исполнитель должен отличаться от первого');
  const proj=tk.proj!=null?tk.proj:LS.get('tproj','');LS.set('tproj',proj||'');
  const r=await sb.from('tasks').insert({project:proj&&PROJ().includes(proj)?proj:null,staff_id:tk.emp,staff2_id:tk.emp2||null,day:S.taskDate,due:tk.due||null,priority:tk.pri||'normal',created_by:S.session.user.id,place_id:pl?pl.id:null,title,note:(tk.note||'').trim()||null,lat:pl?pl.lat:null,lng:pl?pl.lng:null,ord:n});
  if(r.error)return toast('Ошибка: '+r.error.message);toast('Задача добавлена: '+(tech(tk.emp)||{}).name+(tk.emp2?' и '+(tech(tk.emp2)||{}).name:'')+'. Уведомление отправлено');S.form.tk={emp:tk.emp,place:''};S.tnew=false;await load()},
 async tdel(d){if(await confirmBox('Отменить задачу?','Сотрудник перестанет её видеть.','Отменить задачу')!=='y')return;await upd('tasks',d.id,{status:'cancelled'},'Задача отменена')},
 tnew(){S.tnew=!S.tnew;render(true)},
 hometask(){S.tnew=true;go('a-tasks')},
 tmode(d){S.tmode=d.v;S.form={};render(true)},
 async tpladd(){const f=S.form;const days=[...new Set(String(f.tpd||'').split(/[^0-9]+/).map(Number).filter(x=>x>=1&&x<=31))];const title=String(f.tpt||'').trim();
  if(!f.tps)return toast('Выберите сотрудника');if(!title)return toast('Впишите, что нужно делать');if(!days.length)return toast('Укажите числа месяца, например: 1, 10, 20');
  const lead=Math.min(15,Math.max(0,parseInt(f.tpl,10)||3));const r=await sb.from('task_templates').insert({staff_id:f.tps,title,days,lead_days:lead});if(r.error)return toast(r.error.message);
  S.form={tps:f.tps};S.tplGen=0;toast('Регулярная задача добавлена');await loadTpl();render(true)},
 async tpltoggle(d){const t=(S.tpls||[]).find(x=>x.id===d.id);if(!t)return;const r=await sb.from('task_templates').update({active:!t.active}).eq('id',t.id);if(r.error)return toast(r.error.message);S.tplGen=0;await loadTpl();render(true)},
 async tpldel(d){const v=await sheet('<h2>Удалить регулярную задачу?</h2><p class="small">Новые задачи по ней появляться не будут. Уже созданные останутся.</p><button class="btn danger block" data-act="sheet" data-v="y">Удалить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');if(v!=='y')return;const r=await sb.from('task_templates').delete().eq('id',d.id);if(r.error)return toast(r.error.message);await loadTpl();render(true)},
 tper(d){S.tper=d.v;LS.set('tper',d.v);render(true)},
 tdue(d){S.form.tk=S.form.tk||{};S.form.tk.due=d.v||'';render(true)},
 tpri(d){S.form.tk=S.form.tk||{};S.form.tk.pri=d.v;render(true)},
 topen(d){openTask(d.id)},
 async treply(){const id=S.tcur;const tx=document.getElementById('tr-text');const body=tx?tx.value.trim():'';if(!body)return toast('Напишите текст ответа');
  try{await rpcA('task_reply',{p_id:id,p_kind:'text',p_body:body,p_path:null});if(tx)tx.value='';await afterTask('Ответ отправлен')}catch(e){toast(aErr(e))}},
 tphoto(){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const f=i.files&&i.files[0];if(!f)return;toast('Загружаю фото…');await sendTaskMedia('photo',await shrinkImg(f))};i.click()},
 async trec(){if(recSt){recSt.stop();return}
  if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Этот браузер не умеет записывать голос');
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return toast('Нет доступа к микрофону')}
  const mime=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(x))||'';
  const mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);const chunks=[];
  mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  mr.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());recSt=null;recUi(false);await sendTaskMedia('voice',new Blob(chunks,{type:mr.mimeType||mime||'audio/webm'}))};
  recSt=mr;mr.start();recUi(true)},
 rpm(d){rpState().m=d.v;S.rp.o=0;render(true)},
 rpo(d){const r=rpState();r.o=d.v==='0'?0:Math.min(0,r.o+(+d.v));render(true)},
 rpcsv(){rpCsv()},
 rqcsv(){return rqCsv()},tkcsv(){tkCsv()},tplcsv(){tplCsv()},
 async tplace(){const id=S.tcur;const t=S.tasks.find(x=>x.id===id);if(!t)return;const pls=S.places.filter(p=>p.active!==false);
  await sheet('<h2>Место для задачи</h2><p class="small">Сотрудник увидит кнопку «Маршрут». Фото на месте сохранится с геолокацией.</p><div class="field"><label for="tp-sel">Место</label><select id="tp-sel" class="inp"><option value="">— без места —</option>'+pls.map(p=>'<option value="'+h(p.id)+'"'+(p.id===t.place_id?' selected':'')+'>'+h(p.name)+'</option>').join('')+'</select></div><button class="btn primary block" data-act="tplaceok" data-id="'+h(id)+'">Сохранить</button><button class="btn ghost block" data-act="tplaceno" data-id="'+h(id)+'">Отмена</button>');},
 projf(d){S.projF=d.v||null;LS.set('projf',d.v||'');render(true)},
 async tproj(){const id=S.tcur;const t=S.tasks.find(x=>x.id===id);if(!t)return;
  await sheet('<h2>Проект задачи</h2><p class="small">По проекту задачи отбираются в списке и в отчётах. Сотрудник видит проект в своей задаче.</p><div class="col" style="gap:8px">'+PROJ().map(x=>'<button class="btn '+(t.project===x?'primary':'ghost')+' block" data-act="tprojok" data-id="'+h(id)+'" data-v="'+h(x)+'" data-noi18n>'+h(x)+'</button>').join('')+'<button class="btn '+(!t.project?'primary':'ghost')+' block" data-act="tprojok" data-id="'+h(id)+'" data-v="">Без проекта</button></div><button class="btn ghost block" data-act="tplaceno" data-id="'+h(id)+'">Отмена</button>')},
 async tprojok(d){const t=S.tasks.find(x=>x.id===d.id);if(!t)return;if((t.project||'')!==(d.v||''))await upd('tasks',d.id,{project:d.v||null},'Проект изменён');closeSheet(null);await openTask(d.id)},
 async tstaff(){const id=S.tcur;const t=S.tasks.find(x=>x.id===id);if(!t)return;
  const act=S.staff.filter(m=>m.status==='approved'||m.id===t.staff_id||m.id===t.staff2_id);
  const o=(v,none)=>(none?'<option value="">— нет —</option>':'')+act.map(m=>'<option value="'+h(m.id)+'"'+(m.id===v?' selected':'')+'>'+h(m.name)+'</option>').join('');
  await sheet('<h2>Исполнители задачи</h2><p class="small">Добавленный сотрудник получит уведомление и увидит задачу с её перепиской и фото. Он сможет отвечать и отмечать работу.</p><div class="field"><label for="ts-1">Основной исполнитель</label><select id="ts-1" class="inp">'+o(t.staff_id)+'</select></div><div class="field"><label for="ts-2">Второй исполнитель</label><select id="ts-2" class="inp">'+o(t.staff2_id,1)+'</select></div><button class="btn primary block" data-act="tstaffok" data-id="'+h(id)+'">Сохранить</button><button class="btn ghost block" data-act="tplaceno" data-id="'+h(id)+'">Отмена</button>')},
 async tstaffok(d){const a=(document.getElementById('ts-1')||{}).value||'';const b=(document.getElementById('ts-2')||{}).value||'';
  if(!a)return toast('Выберите основного исполнителя');if(b&&a===b)return toast('Второй исполнитель должен отличаться от первого');
  const t=S.tasks.find(x=>x.id===d.id);if(!t)return;
  if(a===t.staff_id&&(b||null)===(t.staff2_id||null)){closeSheet(null);return openTask(d.id)}
  const patch={staff_id:a,staff2_id:b||null};if(a!==t.staff_id)patch.seen_at=null;if((b||null)!==(t.staff2_id||null))patch.seen2_at=null;
  const ok=await upd('tasks',d.id,patch,'Исполнители обновлены, уведомление отправлено');closeSheet(null);if(ok)await openTask(d.id)},
 async tplaceno(d){await openTask(d.id)},
 async tplaceok(d){const v=(document.getElementById('tp-sel')||{}).value||'';const pl=S.places.find(p=>p.id===v);
  const ok=await upd('tasks',d.id,{place_id:pl?pl.id:null,lat:pl?pl.lat:null,lng:pl?pl.lng:null},pl?'Место добавлено':'Место убрано');closeSheet(null);if(ok)await openTask(d.id)},
 async tdisc(){try{await rpcA('task_close_discussion',{p_id:S.tcur});await afterTask('Вопрос закрыт, сотрудники получили уведомление')}catch(e){toast(aErr(e))}},
 async tconfirm(){try{await rpcA('task_confirm',{p_id:S.tcur});toast('Принято, задача в архиве');S.tcur=null;closeSheet(null);await load()}catch(e){toast(aErr(e))}},
 async treopen(){const tx=document.getElementById('tr-text');try{await rpcA('task_reopen',{p_id:S.tcur,p_note:tx?tx.value.trim()||null:null});if(tx)tx.value='';await afterTask('Возвращено в работу')}catch(e){toast(aErr(e))}},
 async tcancel(){const id=S.tcur;if(await confirmBox('Отменить задачу?','Сотрудник перестанет её видеть.','Отменить задачу')!=='y')return;S.tcur=null;await upd('tasks',id,{status:'cancelled'},'Задача отменена')},
 addplace(d){go('a-places');S.form.pl={kind:'client',radius:'200',ll:(+d.lat).toFixed(6)+', '+(+d.lng).toFixed(6)};render();const n=document.getElementById('p-name');if(n)n.focus()},
 pledit(d){const x=S.places.find(p=>p.id===d.id)||(S.placesNoLL||[]).find(p=>p.id===d.id);if(!x)return;S.form.pl={id:x.id,firm:x.firm||'',name:x.name,kind:x.kind,radius:String(x.radius),ll:x.lat!=null?x.lat+', '+x.lng:'',note:x.note||'',client_name:x.client_name||'',phone:x.phone||'',address:x.address||'',power_kw:x.power_kw==null?'':x.power_kw,installed_at:x.installed_at||'',service_months:x.service_months==null?'':x.service_months};go('a-places');render();window.scrollTo(0,0)},
 plclear(){S.form.pl={kind:'client',radius:'200'};render(true)},
 async plsave(){const pl=S.form.pl||{};const c=plLL();if(!(pl.name||'').trim())return toast('Укажите название');if(!c)return toast('Нажмите на карту или вставьте координаты');
  const numv=v=>{const x=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(x)?x:null};
  const row={active:true,firm:pl.firm||null,name:pl.name.trim(),kind:pl.kind||'client',radius:Math.max(30,Math.min(3000,+pl.radius||200)),lat:c.lat,lng:c.lng,note:(pl.note||'').trim()||null,
   client_name:(pl.client_name||'').trim()||null,phone:(pl.phone||'').trim()||null,address:(pl.address||'').trim()||null,power_kw:numv(pl.power_kw),installed_at:pl.installed_at||null,service_months:numv(pl.service_months)?Math.round(numv(pl.service_months)):null};
  const r=pl.id?await sb.from('places').update(row).eq('id',pl.id):await sb.from('places').insert(row);if(r.error)return toast('Ошибка: '+r.error.message);
  toast(pl.id?'Место сохранено':'Место добавлено: '+row.name);S.form.pl={kind:'client',radius:'200'};S.plOpen=0;await load()},
 navg(d){S.navOpen=S.navOpen||{};S.navOpen[d.v]=!S.navOpen[d.v];LS.set('navOpen',S.navOpen);render(true)},
 plstage(d){S.plStage=d.v===''||d.v==null?null:+d.v;render(true)},
 pashow(){S.paShow=!S.paShow;render(true)},
 async pastage(d){const a=paOf(d.id)||{stage:0,stage_log:[]};const n=Math.max(0,Math.min(7,a.stage+(+d.v)));if(n===a.stage)return;const who=(S.me&&S.me.name)||(S.session&&S.session.user&&S.session.user.email)||'';const log=+d.v>0?(a.stage_log||[]).filter(l=>l.stage<n).concat([{stage:n,at:new Date().toISOString(),by:who}]):(a.stage_log||[]).filter(l=>l.stage<=n);const r=await sb.from('place_admin').upsert({place_id:d.id,stage:n,stage_log:log,updated_at:new Date().toISOString(),updated_by:who});if(r.error)return toast('Ошибка: '+r.error.message);S.pa=S.pa||{};S.pa[d.id]=Object.assign({},a,{place_id:d.id,stage:n,stage_log:log});render(true);toast(n>=7?'Объект завершён':'Стадия: '+PSTG[n][1])},
 async pasave(d){const p=S.form.pa||{};const a=paOf(d.id)||{stage:0,stage_log:[]};const who=(S.session&&S.session.user&&S.session.user.email)||'';const row={place_id:d.id,stage:a.stage,stage_log:a.stage_log||[],price:paNum(p.price),builders_ask:paNum(p.ask),builders_paid:paNum(p.paid),team:(p.team||'').trim()||null,inv_login:(p.login||'').trim()||null,inv_pass:(p.pass||'')||null,updated_at:new Date().toISOString(),updated_by:who};const r=await sb.from('place_admin').upsert(row);if(r.error)return toast('Ошибка: '+r.error.message);S.pa=S.pa||{};S.pa[d.id]=row;S.form.pa=null;render(true);toast('Сохранено')},
 plopen(d){S.plOpen=d.v?1:0;if(!d.v)S.form.pl={kind:'client',radius:'200'};render()},
 async pldel(d){const x=S.places.find(p=>p.id===d.id);if(await confirmBox('Удалить место?',h(x?x.name:'')+'. Стоянки здесь снова будут считаться неизвестными.','Удалить')!=='y')return;const r=await sb.from('places').delete().eq('id',d.id);if(r.error)return toast('Ошибка: '+r.error.message);toast('Удалено');await load()},
 kgo(d){closeSheet(null);const [v,x]=String(d.v).split('|');if(v==='a-shifts'||v==='a-fuel'){if(x){S.per=x;LS.set('per',x)}S.empF=null}if(v==='a-orders'&&x)S.filter=x;if(v==='a-buys'&&x){S.bf=x;S.empF=null}if(v==='a-issues'){S.ilv='bad';S.empF=null}go(v)},
 day(d){S.dayEmp=d.id;S.dayDate=ymd(Date.now());go('a-day')},
 dayopen(d){S.dayEmp=d.id;S.dayDate=d.v;go('a-day')},
 dayshift(d){const t=ymdTs(S.dayDate||ymd(Date.now()))+(+d.v)*864e5+36e5;if(t>Date.now()+864e5)return;S.dayDate=ymd(t);render(true)},
 trip(d){S.tripSel=d.i===''||S.tripSel===+d.i?null:+d.i;render(true)},
 dayfly(d){if(S.map){S.map.setView([+d.lat,+d.lng],17);document.getElementById('daymap').scrollIntoView({behavior:'smooth',block:'center'})}},
 async buyacc(d){const b=S.buys.find(x=>x.id===d.id);if(!b)return;const L=acceptLines(b);
  const v=await sheet('<h2>'+(L.length?'Приёмка на складе':'Подтвердить материал на объекте')+'</h2><p class="small">'+h(b.supplier)+' · '+money(b.amount)+' · '+h((tech(b.masterId)||{}).name||'')+'</p>'+
   (L.length?'<p class="small">Пересчитайте товар и впишите, сколько фактически пришло.</p>'+L.map((l,i)=>'<div class="field"><label for="ba'+i+'">'+h(l.name)+': ожидается '+n1(l.qty)+(l.unit?' '+h(l.unit):'')+'</label><input id="ba'+i+'" class="inp num" inputmode="decimal" value="'+h(l.qty)+'"></div>').join(''):'<p class="small">Проверьте фото материала на объекте и спросите клиента при звонке, что материал установлен.</p>')+
   '<div class="field"><label for="ban">Комментарий</label><input id="ban" class="inp"></div><button class="btn primary block" data-act="baok" data-n="'+L.length+'">'+(L.length?'Принять':'Подтвердить')+'</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(!v||typeof v!=='object')return;const short=L.some((l,i)=>v.got[i]<+l.qty-1e-9);
  await upd('purchases',b.id,{status:'accepted',accepted_at:new Date().toISOString(),accepted_lines:L.map((l,i)=>({name:l.name,unit:l.unit,qty:v.got[i]})),shortage:short,accept_note:v.note||null},short?'Принято с недостачей':'Принято')},
 baok(d){const n=+d.n;const got=[];for(let i=0;i<n;i++){const x=parseFloat(String(document.getElementById('ba'+i).value).replace(',','.'));got.push(isFinite(x)&&x>=0?x:0)}const nt=document.getElementById('ban');closeSheet({got,note:nt?nt.value.trim():''})},
 async buycancel(d){if(await confirmBox('Отменить закупку?','Например, сотрудник внёс её по ошибке или дважды. Отмена видна в истории.','Отменить закупку')!=='y')return;await upd('purchases',d.id,{status:'cancelled',accept_note:'Отменено администратором'},'Закупка отменена')},
 reload(){load().then(()=>toast('Данные обновлены'))},
 async ncstart(){const el=document.getElementById('ncSel'),id=el&&el.value;if(!id)return toast('Выберите сотрудника');const r=await sb.rpc('admin_shift_start',{p_staff:id});if(r.error||(r.data&&r.data.error))return toast(r.data&&r.data.error==='ALREADY_OPEN'?'У сотрудника уже идёт рабочий день':'Ошибка: '+(r.error?r.error.message:r.data.error));await load();render(true);toast('Рабочий день начат')},
 async ncend(d){const r=await sb.rpc('admin_shift_end',{p_shift:d.id});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));await load();render(true);toast('Рабочий день завершён')},
 view(d,el){const src=el.currentSrc||el.src;if(!src)return;const v=document.createElement('div');v.className='viewer';v.innerHTML='<img src="'+h(src)+'" alt="Фото"><button aria-label="Закрыть">×</button>';v.addEventListener('click',()=>v.remove());document.body.appendChild(v)},
 async login(){const f=S.form;const r=await sb.auth.signInWithPassword({email:(f.email||'').trim(),password:f.pw||''});if(r.error)toast(r.error.message==='Invalid login credentials'?'Неверный e-mail или пароль':r.error.message)},
 regmode(d){S.form.reg=!!d.v;render()},
 nmok(){const i=document.getElementById('nm-in');closeSheet(i?i.value.trim():'')},
 async savemyname(){await saveMyName(S.form.myname!=null?S.form.myname:myName())},
 async signup(){const f=S.form;if((f.name||'').trim().length<2)return toast('Впишите ваше имя');if(!(f.email||'').includes('@')||(f.pw||'').length<8)return toast('Укажите e-mail и пароль не короче 8 символов');const r=await sb.auth.signUp({email:f.email.trim(),password:f.pw,options:{data:{name:f.name.trim()}}});if(r.error)return toast(r.error.message);if(!r.data.session)toast('Аккаунт создан. Если в Supabase включено подтверждение почты, подтвердите e-mail и войдите.')},
 async claim(){const r=await sb.rpc('claim_first_admin');if(r.error||(r.data&&r.data.error))return toast(r.data&&r.data.error==='ADMIN_EXISTS'?'Администратор уже есть. Попросите его добавить вас.':'Ошибка: '+((r.error&&r.error.message)||r.data.error));S.isAdmin=true;render();await load();syncMyName()},
 async logout(){await sb.auth.signOut()},
 async approve(d){const m=tech(d.id);await upd('staff',d.id,{status:'approved',approved_at:new Date().toISOString(),norm_approved:m.norm_approved||m.norm_claimed||null},m.name+' принят')},
 async reject(d){const v=await sheet('<h2>Отклонить анкету?</h2><div class="field"><label for="rj">Причина (её увидит сотрудник)</label><input id="rj" class="inp"></div><button class="btn danger block" data-act="rjok">Отклонить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');if(v==null)return;await upd('staff',d.id,{status:'rejected',note:v},'Отклонено')},
 rjok(){const i=document.getElementById('rj');closeSheet((i&&i.value.trim())||'')},
 async block(d){if(S.tickets.some(t=>t.techId===d.id&&['assigned','enroute','onsite'].includes(t.status)))return toast('У сотрудника есть активный заказ. Сначала переназначьте его');if(await confirmBox('Приостановить доступ?','Сотрудник не сможет начинать рабочий день и брать заказы.','Приостановить')!=='y')return;await upd('staff',d.id,{status:'blocked'},'Доступ приостановлен')},
 async restore(d){const r=await sb.functions.invoke('admin-tools',{body:{action:'restore_staff',staff_id:d.id}});if(r.error||(r.data&&r.data.error)){await upd('staff',d.id,{status:'approved',note:null},'Доступ возвращён');return}toast('Доступ возвращён');await load()},
 async staffname(d){const m=tech(d.id);if(!m)return;const v=await sheet('<h2>Имя сотрудника</h2><div class="field"><label for="sn-in">Имя и фамилия</label><input id="sn-in" class="inp" value="'+h(m.name)+'" autocomplete="off"></div><p class="tiny muted">Новое имя появится в приложении сотрудника, в отчётах и в переписке по задачам.</p><button class="btn primary block" data-act="snok">Сохранить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(!v||v===m.name)return;if(v.length<2)return toast('Слишком короткое имя');const r=await sb.functions.invoke('admin-tools',{body:{action:'rename_staff',staff_id:d.id,name:v}});
  if(r.error||(r.data&&r.data.error)){const u=await sb.from('staff').update({name:v}).eq('id',d.id);if(u.error)return toast('Ошибка: '+u.error.message);toast('Имя изменено (в старой переписке останется прежнее — обновите функцию admin-tools)');return load()}
  toast('Имя изменено: '+v);await load()},
 snok(){const i=document.getElementById('sn-in');closeSheet(i?i.value.trim():'')},
 async staffarch(d){const m=tech(d.id);if(!m)return;if(S.tickets.some(t=>t.techId===d.id&&['assigned','enroute','onsite'].includes(t.status)))return toast('У сотрудника есть активный заказ. Сначала переназначьте его');
  if(await confirmBox('Перевести в архив?',h(m.name)+' больше не сможет войти в приложение. Открытый рабочий день закроется. История остаётся в отчётах, вернуть можно кнопкой «Вернуть» в разделе «Сотрудники».','В архив')!=='y')return;
  const r=await sb.functions.invoke('admin-tools',{body:{action:'delete_staff',staff_id:d.id,mode:'archive'}});if(r.error||(r.data&&r.data.error))return toast('Не получилось: '+((r.data&&r.data.error)||'обновите функцию admin-tools в Supabase'));
  toast(m.name+' в архиве');await load();go('a-staff')},
 async staffdel(d){const m=tech(d.id);if(!m)return;const v=await sheet('<h2>Удалить полностью?</h2><p class="small">Будут удалены вход <b>'+h(m.name)+'</b> и вся его история: рабочие дни, маршруты, фото, закупки, заправки, задачи, разговоры. Восстановить нельзя. Если сотрудник просто уволился, лучше «В архив».</p><div class="field"><label for="dl-in">Чтобы подтвердить, напишите УДАЛИТЬ</label><input id="dl-in" class="inp" autocomplete="off"></div><button class="btn danger block" data-act="dlok">Удалить навсегда</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(v!=='УДАЛИТЬ'&&!(window.tr&&v&&v===window.tr('УДАЛИТЬ'))){if(v)toast('Удаление отменено: слово не совпало');return}
  S.busy=true;const r=await sb.functions.invoke('admin-tools',{body:{action:'delete_staff',staff_id:d.id,mode:'full'}});S.busy=false;
  if(r.error||(r.data&&r.data.error))return toast('Не получилось: '+((r.data&&r.data.error)||'обновите функцию admin-tools в Supabase'));
  toast(m.name+' удалён'+(r.data&&r.data.files?', файлов: '+r.data.files:''));await load();go('a-staff')},
 dlok(){const i=document.getElementById('dl-in');closeSheet(i?i.value.trim().toUpperCase():'')},
 cashst(d){S.cashSt=d.v||'';render(true)},
 async ride(d){const r=await sb.rpc('shift_ride',{p_shift:d.id,p_driver:d.v,p_skip:false});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));const z=(S.shifts||[]).find(x=>x.id===d.id);if(z){z.ride_with=d.v;z.ride_skip=false}toast('Отмечено: пробег считается только водителю');render(true)},
 async rideskip(d){for(const id of [d.id,d.v]){const r=await sb.rpc('shift_ride',{p_shift:id,p_driver:null,p_skip:true});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));const z=(S.shifts||[]).find(x=>x.id===id);if(z){z.ride_with=null;z.ride_skip=true}}toast('Отмечено: разные машины');render(true)},
 async rideoff(d){const r=await sb.rpc('shift_ride',{p_shift:d.id,p_driver:null,p_skip:false});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));const z=(S.shifts||[]).find(x=>x.id===d.id);if(z){z.ride_with=null;z.ride_skip=false}toast('Отметка снята');render(true)},
 firmv(d){S.firmV=d.v||'';LS.set('firmV',S.firmV);render(true)},
 firmopen(d){S.firmEd=d.v||null;render(true)},
 async firmset(d){const r=await sb.rpc('firm_set',{p_kind:d.k,p_id:d.id,p_firm:d.v||null});if(r.error||(r.data&&r.data.error))return toast('Ошибка: '+(r.error?r.error.message:r.data.error));S.firmEd=null;if(d.k==='ledger'){const x=(S.cash||[]).find(c=>c.id===d.id);if(x)x.firm=d.v||null}toast(d.v?'Фирма записана':'Фирма снята');render(true);if(d.k!=='ledger')loadExp()},
 cashper(d){S.cashPer=d.v;S.dayOpen=false;render(true);const e=document.querySelector('.dayb');if(e){e.classList.remove('fl');void e.offsetWidth;e.classList.add('fl')}},
 daytog(){S.dayOpen=!S.dayOpen;render(true)},
 flowgo(d){S.rqF=d.v;go('a-req')},
 async cashtop(){S.form.ca='';S.form.cn='';const r=await sheet('<h2>Пополнить кассу</h2><p class="small">Впишите сумму, которую передали кассиру наличными.</p><div class="field"><label for="c-a">Сумма, ֏</label><input id="c-a" class="inp num" inputmode="numeric" data-f="ca" placeholder="100000"></div><div class="field"><label for="c-n">Комментарий (необязательно)</label><input id="c-n" class="inp" data-f="cn" placeholder="Например: от директора"></div><button class="btn primary block" data-act="sheet" data-v="y">Пополнить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(r!=='y')return;const a=parseInt(String(S.form.ca||'').replace(/\D/g,''),10);if(!a)return toast('Введите сумму');
  const x=await sb.rpc('cash_topup',{p_amount:a,p_note:S.form.cn||''});const e=cashErr(x);if(e)return toast(e);toast('Касса пополнена на '+money(a));await load()},
 async cashconf(d){const x0=(S.cash||[]).find(x=>x.id===d.id);if(!x0)return;S.form.cn='';
  const r=await sheet('<h2>Подтвердить получение за сотрудника?</h2><p class="small">'+hu((x0.staff_name||'')+': '+money(x0.amount))+'<br>Используйте, если сотрудник получил деньги, но не подтвердил в приложении. В записи останется пометка, что подтвердил администратор.</p><div class="field"><label for="c-n">Комментарий (необязательно)</label><input id="c-n" class="inp" data-f="cn"></div><button class="btn primary block" data-act="sheet" data-v="y">Подтвердить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(r!=='y')return;const x=await sb.rpc('cash_admin_confirm',{p_id:d.id,p_note:S.form.cn||''});const e=cashErr(x);if(e)return toast(e);toast('Подтверждено');await load()},
 async cashvoid(d){const x0=(S.cash||[]).find(x=>x.id===d.id);if(!x0)return;S.form.cn='';
  const r=await sheet('<h2>Отменить запись?</h2><p class="small">'+hu((x0.kind==='topup'?'Пополнение':(x0.staff_name||'')+' ')+' '+money(x0.amount))+'<br>Запись останется в журнале как отменённая, остаток пересчитается. Получатель получит уведомление.</p><div class="field"><label for="c-n">Причина (обязательно)</label><input id="c-n" class="inp" data-f="cn"></div><button class="btn danger block" data-act="sheet" data-v="y">Отменить запись</button><button class="btn ghost block" data-act="sheet" data-v="">Назад</button>');
  if(r!=='y')return;if(!String(S.form.cn||'').trim())return toast('Впишите причину');const x=await sb.rpc('cash_void',{p_id:d.id,p_reason:S.form.cn});const e=cashErr(x);if(e)return toast(e);toast('Запись отменена');await load()},
 async setflag(d){const m=tech(d.id);if(!m||!['is_cashier','web_access'].includes(d.v))return;const v=!m[d.v];
  await upd('staff',d.id,{[d.v]:v},d.v==='is_cashier'?(m.name+(v?': назначен кассиром':': больше не кассир')):(m.name+(v?': вход с компьютера разрешён':': вход с компьютера отключён')))},
 async setkind(d){const v=d.v==='office'?'office':'field';const m=tech(d.id);if(!m||m.kind===v)return;if(v==='office'&&S.shifts.some(x=>x.masterId===d.id&&!x.endAt)&&!await confirmBox('Сделать сотрудника офисным?','У него сейчас открыт рабочий день. Он закроется отметкой без фото одометра.','Сделать офисным'))return;await upd('staff',d.id,{kind:v},m.name+(v==='office'?': офисный сотрудник':': выездной сотрудник'))},
 async setcard(d){const v=String(S.form.card!=null?S.form.card:'').replace(/\D/g,'');if(v&&v.length<4)return toast('Нужно минимум 4 цифры');await upd('staff',d.id,{card_last4:v||null},'Карта сохранена')},
 async setfuel(d){if(!FUELT.some(x=>x[0]===d.v))return;await upd('staff',d.id,{fuel_type:d.v},'Сохранено')},
 async setrate(d){const v=parseInt(String(S.form.frate!=null?S.form.frate:'').replace(/\D/g,''),10)||0;if(v>100000)return toast('Слишком большая ставка');await upd('staff',d.id,{fuel_rate:v||null},'Сохранено');S.form.frate=null},
 async setnorm(d){const v=+String(S.form.norm!=null?S.form.norm:'').replace(',','.');if(!v||v>40)return toast('Укажите расход, например 7,5');await upd('staff',d.id,{norm_approved:v,norm_claimed:v},'Расход утверждён')},
 async cashtotpreset(d){const m=tech(d.id);if(!m)return;if(await confirmBox('Отвязать Google Authenticator?','Нужно, если кассир потерял или сменил телефон. Касса закроется, кассир подключит приложение заново на странице кассы.','Отвязать')!=='y')return;try{await rpcA('cash_totp_reset',{p_staff:d.id});toast(m.name+': Google Authenticator отвязан')}catch(e){toast('Ошибка: '+e.message)}},
 async cashpinreset(d){const m=tech(d.id);if(!m)return;if(await confirmBox('Сбросить кассовый PIN?','Кассир задаст новый PIN при следующем входе на страницу кассы. Текущий сеанс кассы закроется.','Сбросить')!=='y')return;try{await rpcA('cash_pin_reset',{p_staff:d.id});toast(m.name+': кассовый PIN сброшен')}catch(e){toast('Ошибка: '+e.message)}},
 async resetdev(d){if(await confirmBox('Разрешить вход с нового телефона?','Сотрудник будет привязан к телефону, с которого сделает следующее действие.','Разрешить')!=='y')return;await upd('staff',d.id,{device_id:null},'Привязка сброшена')},
 async resetpin(d){const pin=String(S.form.pin||'');if(!/^\d{6,12}$/.test(pin))return toast('PIN-код — от 6 до 12 цифр');const r=await sb.functions.invoke('admin-tools',{body:{action:'reset_pin',staff_id:d.id,pin}});if(r.error||(r.data&&r.data.error))return toast('Не получилось: '+((r.data&&r.data.error)||r.error.message));S.form.pin='';toast('Новый PIN-код задан. Сообщите его сотруднику');render(true)},
 async cleanup(){try{await sb.rpc('purge_old');const r=await sb.functions.invoke('admin-tools',{body:{action:'cleanup'}});LS.set('clean',ymd(Date.now()));return r.data||null}catch(e){return null}},
 async ai(){S.busy='ai';render(true);try{let total=0;for(let i=0;i<5;i++){const r=await sb.functions.invoke('admin-tools',{body:{action:'ai',limit:15}});if(r.error||(r.data&&r.data.error)){toast('Проверка ИИ: '+((r.data&&r.data.error)||r.error.message));break}total+=r.data.checked||0;if(!r.data.left)break}toast('Проверено фото: '+total);await load()}finally{S.busy=false;render(true)}},
 imppick(){if(typeof XLSX==='undefined')return toast('Не загрузился модуль чтения Excel. Обновите страницу');const i=document.getElementById('fileSheet');i.value='';i.click()},
 impcancel(){S.imp=null;render(true)},
 async impsave(){const im=S.imp;if(!im)return;const rows=im.rows.map(r=>parseTxRow(r,im.map)).filter(Boolean).map(t=>({id:'tx'+strHash(t.card+'|'+t.at+'|'+t.liters+'|'+t.amount),at:new Date(t.at).toISOString(),card:t.card,liters:t.liters,amount:t.amount,station:t.station,product:t.product,file:im.name.slice(0,80)}));
  S.busy='imp';render(true);let n=0;for(let i=0;i<rows.length;i+=200){const r=await sb.from('card_tx').upsert(rows.slice(i,i+200));if(r.error){toast('Ошибка: '+r.error.message);break}n+=Math.min(200,rows.length-i)}
  S.busy=false;S.imp=null;toast('Загружено операций: '+n);await load()},
 async createorder(){const f=S.form;if(!(f.cname||'').trim()||!(f.cphone||'').trim()||!(f.addr||'').trim())return toast('Укажите клиента, телефон и адрес');
  const m=String(f.ll||'').match(/(-?\d+[.,]\d+)\s*[, ]\s*(-?\d+[.,]\d+)/);S.busy=true;
  const r=await sb.from('tickets').insert({client_name:f.cname.trim(),client_phone:f.cphone.trim(),address:f.addr.trim(),lat:m?+m[1].replace(',','.'):null,lng:m?+m[2].replace(',','.'):null,category:f.cat||'other',descr:f.desc||null,err_code:f.err||null,urgent:!!f.urgent,est_min:+f.emin||null,est_max:+f.emax||+f.emin||null}).select().single();
  S.busy=false;if(r.error)return toast('Ошибка: '+r.error.message);toast('Заявка '+r.data.num+' создана, её видят сотрудники, которые сейчас на работе');await load();go('a-order',{id:r.data.id})},
 async assign(d,el){const t=T(S.view.p.id);const v=el.value||null;const patch={staff_id:v};if(v&&t.status==='new'){patch.status='assigned';patch.assigned_at=new Date().toISOString()}if(!v&&t.status==='assigned'){patch.status='new';patch.assigned_at=null}await upd('tickets',t.id,patch,v?'Назначен: '+tech(v).name:'Сотрудник снят')},
 async confirm(){const t=T(S.view.p.id);await upd('tickets',t.id,{status:'closed',closed_at:new Date().toISOString(),confirmed_by:'admin',rating:+S.form.rate||5},'Визит подтверждён')},
 async dispute(){const t=T(S.view.p.id);if(await confirmBox('Клиент говорит, что мастера не было?','Заказ будет отмечен с оценкой 1 и отзывом клиента. Разберитесь с сотрудником.','Отметить')!=='y')return;await upd('tickets',t.id,{rating:1,review:'Клиент сообщил, что мастера не было'},'Отмечено')},
 async cancel(){if(await confirmBox('Отменить заявку?','Сотрудники перестанут её видеть.','Отменить заявку')!=='y')return;await upd('tickets',S.view.p.id,{status:'cancelled'},'Заявка отменена')},
 here(){if(!navigator.geolocation)return toast('Это устройство не определяет местоположение');navigator.geolocation.getCurrentPosition(p=>{S.form.c.ll=p.coords.latitude.toFixed(6)+', '+p.coords.longitude.toFixed(6);render(true);toast('Точка взята (точность ±'+Math.round(p.coords.accuracy)+' м). Нажмите «Сохранить»')},()=>toast('Не удалось определить местоположение'),{enableHighAccuracy:true,timeout:10000})},
 async savecfg(){const c=S.form.c;const m=String(c.ll!=null?c.ll:(c.office_lat!=null?c.office_lat+','+c.office_lng:'')).match(/(-?\d+[.,]\d+)\s*[, ]\s*(-?\d+[.,]\d+)/);
  const num=k=>{const v=parseFloat(String(c[k]).replace(',','.'));return isFinite(v)?v:null};
  const wm=String(c.wll!=null?c.wll:(c.warehouse_lat!=null?c.warehouse_lat+','+c.warehouse_lng:'')).match(/(-?\d+[.,]\d+)\s*[, ]\s*(-?\d+[.,]\d+)/);
  const cp=String(c.cash_txt!=null?c.cash_txt:CPUR().join(',')).split(',').map(x=>x.trim()).filter(Boolean).slice(0,15);
  const pj=String(c.projects_txt!=null?c.projects_txt:PROJ().join(',')).split(',').map(x=>x.trim()).filter(Boolean).slice(0,12);
  const patch={cash_purposes:cp.length?cp:['Закупка материалов','Командировка','Топливо','Зарплата / аванс','Прочее'],cash_confirm_hours:Math.max(1,num('cash_confirm_hours')||24),projects:pj.length?pj:['Arev Energy','Energobuild'],company:c.company||'Arev Service',office_lat:m?+m[1].replace(',','.'):null,office_lng:m?+m[2].replace(',','.'):null,office_wifi:(c.office_wifi||'').trim()||null,office_radius:num('office_radius')||150,client_radius:num('client_radius')||200,
   work_start:c.work_start||'09:30',work_end:c.work_end||'18:30',sat_start:c.sat_start||'10:00',sat_end:c.sat_end||'17:00',grace_min:num('grace_min')??10,max_idle_min:num('max_idle_min')||120,default_norm:num('default_norm')||9,route_k:Math.min(3,Math.max(1,num('route_k')||1.3)),photo_max_age_min:num('photo_max_age_min')||10,
   warehouse_lat:wm?+wm[1].replace(',','.'):null,warehouse_lng:wm?+wm[2].replace(',','.'):null,purchase_max_hours:num('purchase_max_hours')||24,stop_min:num('stop_min')||20,long_stop_min:num('long_stop_min')||30,keep_track_days:Math.max(30,num('keep_track_days')||180),keep_photo_months:Math.max(0,Math.round(num('keep_photo_months')||0)),office_phone:(c.office_phone||'').trim()||null,usd_rate:num('usd_rate')||null,price_petrol:Math.round(num('price_petrol')||0)||null,price_lpg:Math.round(num('price_lpg')||0)||null,price_gas:Math.round(num('price_gas')||0)||null,price_diesel:Math.round(num('price_diesel')||0)||null,updated_at:new Date().toISOString()};
  const r=await sb.from('config').update(patch).eq('id',1);if(r.error)return toast('Ошибка: '+r.error.message);toast('Настройки сохранены');S.form={};await load()}
};
Object.assign(ACT,{
 apf(d){S.apF=(S.apF||'wait')===d.v?'all':d.v;render(true)},
 apk(d){S.apK=d.v||'';render(true)},
 apgo(d){S.apF='wait';S.apOpen=null;go('a-appeals');apActions.apopen(d)},
 async apfile(d){try{const u=await sb.storage.from('photos').createSignedUrl(d.path,3600,{download:d.v||true});if(u.error)throw u.error;window.open(u.data.signedUrl,'_blank')}catch(e){toast('Не удалось открыть файл')}},
 async apopen(d){return apActions.apopen(d)},
 async apdo(d){return apActions.send(d.id,d.v)},
 async apsay(d){return apActions.send(d.id,null)},
 async fuelprice(){const patch={};for(const k of ['petrol','lpg','gas','diesel']){const raw=S.form['fp_'+k]!=null?S.form['fp_'+k]:(S.cfg||{})['price_'+k];const n=parseInt(String(raw==null?'':raw).replace(/\D/g,''),10);patch['price_'+k]=n>0?n:null}
  const r=await sb.from('config').update(patch).eq('id',1);if(r.error)return toast('Ошибка: '+r.error.message);['petrol','lpg','gas','diesel'].forEach(k=>delete S.form['fp_'+k]);toast('Цены топлива сохранены');await load()},
 rqf(d){S.rqF=d.v||'wait';render(true)},
 async rqopen(d){if(S.rqOpen===d.id){S.rqOpen=null;render(true);return}S.rqOpen=d.id;S.rqLog=null;render(true);
  const r=await sb.from('cash_request_log').select('at,actor_role,kind,code,body,path').eq('request_id',d.id).order('at').order('id');const L=r.error?[]:(r.data||[]);S.rqUrls=S.rqUrls||{};
  await Promise.all(L.filter(m=>(m.kind==='voice'||m.kind==='photo')&&m.path&&!S.rqUrls[m.path]).map(async m=>{try{const u=await sb.storage.from('photos').createSignedUrl(m.path,3600);if(u.data)S.rqUrls[m.path]=u.data.signedUrl}catch(e){}}));
  if(S.rqOpen===d.id){S.rqLog=L;render(true)}},
 rqrec(d){rqRecord(d.id||'new')},
 rqrecdel(){rqClear();render(true);rqVoiceUi()},
 rqstep(d){const r=(S.reqs||[]).find(x=>x.id===d.id);if(!r)return;const k='rqa_'+d.id;const cur=parseInt(String(S.form[k]!=null?S.form[k]:(r.amount_approved||r.amount_asked)).replace(/\D/g,''),10)||0;S.form[k]=String(Math.max(0,cur+(+d.v)));render(true)},
 kx(d){S.kx=S.kx===d.v?null:d.v;render(true)},
 kjump(d,el){const g=el.closest('.kgrid')||el;let n=g.nextElementSibling;while(n&&!(n.offsetHeight>40))n=n.nextElementSibling;if(!n)return;n.scrollIntoView({behavior:'smooth',block:'start'});n.classList.remove('jflash');void n.offsetWidth;n.classList.add('jflash')},
 livef(d){S.liveF=S.liveF===d.v?'':d.v;render(true)},
 shf(d){S.shF=S.shF===d.v?'':(d.v||'');render(true)},
 expt(d){S.expOpen=S.expOpen===d.v?null:d.v;render(true)},
 bfstep(d){const x=bfWait().find(y=>y.id===d.id);if(!x)return;const k='bfa_'+d.id;const cur=parseInt(String(S.form[k]!=null?S.form[k]:x.amount).replace(/\D/g,''),10)||0;S.form[k]=String(Math.max(0,cur+(+d.v)));render(true)},
 async bfdo(d){const x=bfWait().find(y=>y.id===d.id);const amt=parseInt(String(S.form['bfa_'+d.id]!=null?S.form['bfa_'+d.id]:(x?x.amount:'')).replace(/\D/g,''),10)||0;if(d.v==='1'&&!amt)return toast('Введите сумму');const r=await sb.rpc('backfill_decide',{p_id:d.id,p_ok:d.v==='1',p_amount:d.v==='1'?amt:null,p_note:String(S.form['bfn_'+d.id]||'').trim()||null});if(r.error||(r.data&&r.data.error))return toast('Не получилось: '+((r.data&&r.data.error)||r.error.message));toast(d.v==='1'?'Запись подтверждена и внесена в кассу':'Запись отклонена');await load()},
 rqextra(d){S.form['rqo_'+d.id]=1;render(true);rqVoiceUi()},
 async rqdo(d){const r=(S.reqs||[]).find(x=>x.id===d.id);if(!r||S.busy)return;const v=d.v;const k='rqa_'+d.id;
  const amt=parseInt(String(S.form[k]!=null?S.form[k]:(r.amount_approved||r.amount_asked)).replace(/\D/g,''),10);
  if(v==='approve'&&!amt)return toast('Введите сумму');
  const xt=String(S.form['rqt_'+d.id]||'').trim()||null,xa=parseInt(String(S.form['rqx_'+d.id]||'').replace(/\D/g,''),10)||0;
  if(v==='approve'&&xa>0&&!xt)return toast('Впишите, что нужно сделать на добавленную сумму');
  if(v==='reject'&&await confirmBox('Отклонить запрос?',hu((r.requester_name||'')+': '+money(r.amount_asked)),'Отклонить')!=='y')return;
  try{const note=String(S.form['rqn_'+d.id]||'').trim()||null;const vp=S.rqVoice&&S.rqVoice.id===d.id?await rqUpload():null;
   const x=await sb.rpc('req_decide',{p_id:d.id,p_decision:v,p_amount:v==='approve'?amt:null,p_note:note,p_extra:v==='approve'&&xa?xa:null,p_task:v==='approve'?xt:null});if(x.error)throw x.error;if(x.data&&x.data.error)throw new Error(x.data.error);
   if(vp){const y=await sb.rpc('req_say',{p_id:d.id,p_body:null,p_voice:vp,p_device:'web'});if(y.error)throw y.error}
   if(S.rqVoice&&S.rqVoice.id===d.id)rqClear();delete S.form[k];delete S.form['rqn_'+d.id];
   toast(v==='approve'?'Одобрено: кассир увидит и выдаст':v==='reject'?'Отклонено':'Отмечено: подождать');await load()}catch(e){toast(rqErr(e))}},
 async rqnew(){const act=S.staff.filter(m=>m.status==='approved'&&!m.is_admin);S.form.rna='';S.form.rnp='';S.form.rnn='';S.form.rns='';rqClear();
  setTimeout(rqVoiceUi,50);const v=await sheet('<h2>Назначить выдачу</h2><p class="small">Запрос уйдёт кассиру уже одобренным. Сотрудник получит уведомление.</p>'+
   '<div class="field"><label for="rn-s">Сотрудник</label><select id="rn-s" class="inp" data-f="rns"><option value="">— выберите —</option><option value="self">Мне (директору)</option>'+act.map(m=>'<option value="'+h(m.id)+'">'+hu(m.name)+'</option>').join('')+'</select></div>'+
   '<div class="field"><label for="rn-a">Сумма, ֏</label><input id="rn-a" class="inp num" inputmode="numeric" data-f="rna"></div>'+
   '<div class="field"><label for="rn-p">На что</label><input id="rn-p" class="inp" data-f="rnp" maxlength="200"></div>'+
   '<div class="field"><label for="rn-n">Комментарий (необязательно)</label><input id="rn-n" class="inp" data-f="rnn" maxlength="500"></div><div id="rq-voice" style="margin-bottom:10px"></div>'+
   '<button class="btn primary block" data-act="sheet" data-v="y">Назначить</button><button class="btn ghost block" data-act="sheet" data-v="">Отмена</button>');
  if(v!=='y'){rqClear();return}
  if(S.rqVoice&&S.rqVoice.id!=='new')rqClear();const amt=parseInt(String(S.form.rna||'').replace(/\D/g,''),10);if(!S.form.rns)return toast('Выберите, кому выдать');if(!amt)return toast('Введите сумму');if(!String(S.form.rnp||'').trim())return toast('Впишите, на что деньги');
  try{const vp=await rqUpload();const x=await sb.rpc('req_admin_create',{p_staff:S.form.rns==='self'?null:S.form.rns,p_amount:amt,p_purpose:String(S.form.rnp).trim(),p_note:String(S.form.rnn||'').trim()||null,p_voice:vp});
   if(x.error)throw x.error;if(x.data&&x.data.error)throw new Error(x.data.error);rqClear();toast('Назначено: кассир увидит запрос');await load()}catch(e){toast(rqErr(e))}}
});

document.addEventListener('click',e=>{if(e.target.closest('a[href]:not([data-act])'))return;   /* ссылка внутри нажимаемой карточки открывается сама, карточка не срабатывает */
 const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;if(['assign','emp','impmap','urg','dayemp','daydate','tdate','logwho','cashpur','empgo','cashday','rpd'].includes(a))return;if(el.tagName==='A')return;const fn=ACT[a];if(fn){e.preventDefault();fn(el.dataset,el)}});
document.addEventListener('change',e=>{const el=e.target;const a=el.dataset.act;if(a==='pqf'){render(true);return}if(a==='assign')ACT.assign(el.dataset,el);if(a==='emp'){S.empF=el.value||null;render(true)}if(a==='cashpur'){S.cashPur=el.value||'';render(true)}if(a==='rpd'){rpState()[el.dataset.k]=el.value;render(true)}if(a==='empgo'&&el.value){S.kx=null;S.empSet=false;S.view={name:'a-emp',p:{id:el.value}};render(true);window.scrollTo(0,0)}if(a==='cashday'){if(el.value&&el.value===ymdL(Date.now())&&Date.now()-(window.__cdF||0)<1500&&S.cashPer!=='day')return;   /* телефон при открытии календаря сам подставляет сегодня — это ещё не выбор */
 if(el.value){S.cashDay=el.value;S.cashPer='day'}else{S.cashPer='today'}clearTimeout(window.__cdT);window.__cdT=setTimeout(()=>render(true),el.value&&+el.value.slice(0,4)<2020?1500:350)}if(a==='impmap'&&S.imp){S.imp.map[el.dataset.k]=+el.value;render(true)}if(a==='urg')S.form.urgent=el.checked;if(a==='dayemp'){S.dayEmp=el.value;render(true)}if(a==='logwho'){S.logWho=el.value;render(true)}if(el.dataset.eq){S.form.eq=S.form.eq||{};S.form.eq[el.dataset.eq]=el.value}if(a==='tdate'&&el.value){S.taskDate=el.value;render(true)}if(el.dataset.tk){S.form.tk=S.form.tk||{};S.form.tk[el.dataset.tk]=el.value}if(a==='daydate'&&el.value){S.dayDate=el.value;render(true)}if(el.dataset.f&&el.tagName==='SELECT')S.form[el.dataset.f]=el.value;if(el.dataset.pl&&el.tagName==='SELECT'){S.form.pl=S.form.pl||{};S.form.pl[el.dataset.pl]=el.value}if((el.dataset.pl==='ll'||el.dataset.pl==='radius'||el.dataset.pl==='kind')&&S.view.name==='a-places')render(true)});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.f)S.form[el.dataset.f]=el.value;if(el.dataset.pl){S.form.pl=S.form.pl||{};S.form.pl[el.dataset.pl]=el.value}if(el.dataset.pa&&S.form.pa){S.form.pa[el.dataset.pa]=el.value}if(el.dataset.eq&&el.tagName!=='SELECT'){S.form.eq=S.form.eq||{};S.form.eq[el.dataset.eq]=el.value}if(el.dataset.tk&&el.tagName!=='SELECT'){S.form.tk=S.form.tk||{};S.form.tk[el.dataset.tk]=el.value}if(el.dataset.c!=null)S.form.c[el.dataset.c]=el.value});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!S.session&&e.target.matches('#l-pw'))(S.form.reg?ACT.signup():ACT.login())});
document.getElementById('fileSheet').addEventListener('change',async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{S.imp=await readSheet(file);render(true)}catch(err){toast('Не удалось прочитать файл. Нужен Excel (.xlsx) или CSV')}});

/* ---------- запуск ---------- */
async function onSession(s){S.boot=false;S.session=s;S.isAdmin=false;S.loaded=false;if(s){S.checking=true;render();let r;try{r=await sb.rpc('is_admin')}catch(e){r={data:false}}S.checking=false;S.isAdmin=!!r.data;if(S.isAdmin){await load();if(window.AREV_PUSH)try{await sb.rpc('save_push_token',{p_token:window.AREV_PUSH})}catch(e){}}}render();if(S.isAdmin)syncMyName()}
const myName=()=>String(((S.session&&S.session.user&&S.session.user.user_metadata)||{}).name||'').trim();
// имя из регистрации → в таблицу админов; нет имени — спросить один раз
let nameSynced=false;
async function syncMyName(){if(nameSynced||!S.isAdmin)return;nameSynced=true;let nm=myName();
 if(!nm){const v=await sheet('<h2>Как вас зовут?</h2><p class="small">Имя увидят сотрудники в переписке по задачам. Его можно поменять в «Настройках».</p><div class="field"><label for="nm-in">Ваше имя</label><input id="nm-in" class="inp" autocomplete="name" placeholder="Роберт Акопян"></div><button class="btn primary block" data-act="nmok">Сохранить</button><button class="btn ghost block" data-act="sheet" data-v="">Позже</button>');
  if(!v)return;nm=v;await saveMyName(nm);return}
 const r=await sb.rpc('set_my_admin_name',{p_name:nm});if(r.error&&/function|does not exist/i.test(r.error.message||''))console.warn('Выполните supabase/migration_admin_name.sql')}
async function saveMyName(nm){nm=String(nm||'').trim();if(nm.length<2)return toast('Впишите имя');const u=await sb.auth.updateUser({data:{name:nm}});if(u.error)return toast('Ошибка: '+u.error.message);if(u.data&&u.data.user)S.session.user=u.data.user;
 const r=await sb.rpc('set_my_admin_name',{p_name:nm});if(r.error)return toast('Имя сохранено в профиле, но не в базе: выполните migration_admin_name.sql в Supabase');toast('Имя сохранено: '+nm);render(true)}
S.boot=true;sb.auth.getSession().then(({data})=>onSession(data.session||null)).catch(()=>{S.boot=false;S.checking=false;render()});
sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_IN'&&s&&S.session&&S.session.user&&S.session.user.id===s.user.id&&(S.loaded||S.checking)){S.session=s;return}if(ev==='SIGNED_IN'||ev==='SIGNED_OUT')onSession(s||null)});
setInterval(()=>{if(S.isAdmin&&!document.hidden&&S.view.name==='a-day'&&S.dayEmp&&S.dayDate===ymd(Date.now()))loadDayPts(S.dayEmp,S.dayDate,true);   // сегодняшний маршрут догружается раз в минуту
 if(S.isAdmin&&!document.hidden&&!S.busy&&S.view.name!=='a-day'&&S.view.name!=='a-places'&&!document.querySelector('#root input:focus,#root textarea:focus,#root select:focus'))load()},60000);
render();
})();

document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-vp]');if(!b)return;const a=b.nextElementSibling;if(!a||a.tagName!=='AUDIO')return;
 const lab=b.querySelector('span');
 if(!a.paused){a.pause();if(lab)lab.textContent='Слушать';return}
 document.querySelectorAll('audio').forEach(x=>{if(x!==a&&!x.paused)x.pause()});
 if(!a.getAttribute('src')){toast('Запись ещё загружается');return}
 a.onended=a.onpause=()=>{if(lab)lab.textContent='Слушать'};a.play().then(()=>{if(lab)lab.textContent='Пауза'}).catch(()=>toast('Не удалось воспроизвести'))});

// Потянуть вниз, чтобы обновить (как в приложениях). Работает на телефоне: в приложении админки и в браузере.
(function(){let y0=null,dy=0,busy=false,el=null;
 const top=()=>(window.scrollY||document.documentElement.scrollTop||0)<=0;
 const pill=()=>{if(!el){el=document.createElement('div');el.id='ptr';el.setAttribute('data-noi18n','');document.body.appendChild(el)}return el};
 const set=(px,spin)=>{const e=pill();e.style.transform='translate(-50%,'+(px-48)+'px)';e.style.opacity=px>8?'1':'0';e.className=spin?'spin':(px>=70?'ready':'');e.textContent=spin?'⟳':'↓'};
 document.addEventListener('touchstart',e=>{if(busy||!S.session||!S.loaded||e.touches.length!==1||document.getElementById('scrim')||!top()){y0=null;return}y0=e.touches[0].clientY;dy=0},{passive:true});
 document.addEventListener('touchmove',e=>{if(y0==null)return;dy=e.touches[0].clientY-y0;if(dy<=0||!top()){if(el)set(0);return}set(Math.min(90,dy*0.5))},{passive:true});
 const end=async()=>{if(y0==null)return;const go=dy*0.5>=70&&top();y0=null;if(!go){if(el)set(0);return}busy=true;set(70,true);try{await load()}catch(e){}busy=false;set(0)};
 document.addEventListener('touchend',end,{passive:true});document.addEventListener('touchcancel',()=>{y0=null;if(el)set(0)},{passive:true});
})();

// 15 минут без действий: админка закрывается. В приложении на телефоне — блокировка отпечатком поверх (старые версии приложения просто закрываются),
// в браузере — выход из аккаунта только на этом устройстве (scope local), другие устройства директора не трогаем.
(function(){const LIM=15*60*1000;let last=Date.now(),done=false;
 const hit=()=>{last=Date.now()};
 ['pointerdown','keydown','touchstart','wheel','scroll'].forEach(ev=>document.addEventListener(ev,hit,{passive:true,capture:true}));
 let mm=0;document.addEventListener('mousemove',()=>{const n=Date.now();if(n-mm>5000){mm=n;last=n}},{passive:true});
 const kick=async()=>{if(done||!S.session)return;done=true;
  if(window.ReactNativeWebView){try{window.ReactNativeWebView.postMessage(window.AREV_LOCKABLE?'lock':'exit')}catch(e){}setTimeout(()=>{done=false;last=Date.now()},3000);return}
  try{await sb.auth.signOut({scope:'local'})}catch(e){}done=false;last=Date.now();try{toast('Вы вышли: 15 минут без действий')}catch(e){}};
 const chk=()=>{if(S.session&&Date.now()-last>=LIM)kick()};
 setInterval(chk,20000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk()});window.addEventListener('focus',chk);
})();
document.addEventListener('focusin',e=>{if(e.target&&e.target.dataset&&e.target.dataset.act==='cashday')window.__cdF=Date.now()});
// приклеенный фильтр: держится под верхней полосой (её высота разная на телефоне и на компьютере)
function fixFtop(){let hh=0;['.mtop','.side','.bar'].forEach(q=>{const t=document.querySelector(q);if(!t)return;const cs=getComputedStyle(t);if(cs.display!=='none'&&(cs.position==='sticky'||cs.position==='fixed')&&t.offsetHeight<200&&t.getBoundingClientRect().top<=1)hh=Math.max(hh,t.offsetHeight)});document.documentElement.style.setProperty('--ftop',(hh+6)+'px')}
window.addEventListener('resize',fixFtop);window.addEventListener('scroll',fixFtop,{passive:true});setInterval(fixFtop,1500);setTimeout(fixFtop,300);

// Подписи для ячеек таблиц (на телефоне строка показывается карточкой «подпись: значение»)
(function(){let t=null;const run=()=>{document.querySelectorAll('table.tbl').forEach(tb=>{const hs=[...tb.querySelectorAll('thead th')].map(th=>(th.textContent||'').trim());if(!hs.length)return;tb.querySelectorAll('tbody tr').forEach(tr=>{let i=0;[...tr.children].forEach(td=>{const sp=td.colSpan||1;if(sp===1&&hs[i]){if(td.getAttribute('data-l')!==hs[i])td.setAttribute('data-l',hs[i])}i+=sp})})})};
 const kick=()=>{clearTimeout(t);t=setTimeout(run,80)};try{new MutationObserver(kick).observe(document.getElementById('root')||document.body,{childList:true,subtree:true,characterData:true})}catch(e){}kick()})();

// Картинка не загрузилась (ссылка устарела или сеть моргнула): берём свежую подписанную ссылку и пробуем ещё раз, до двух попыток
document.addEventListener('error',e=>{const im=e.target;if(!im||im.tagName!=='IMG'||!im.dataset||!im.dataset.path)return;const n=+(im.dataset.retry||0);if(n>=2){im.classList.add('imgbad');im.alt='Фото не загрузилось — нажмите, чтобы повторить';return}im.dataset.retry=n+1;const path=im.dataset.path;delete S.urls[path];
 setTimeout(async()=>{try{const r=await sb.storage.from('photos').createSignedUrl(path,3600);if(r.data&&r.data.signedUrl){S.urls[path]=r.data.signedUrl;im.src=r.data.signedUrl}}catch(_){}} ,600*(n+1))},true);
document.addEventListener('click',e=>{const im=e.target;if(im&&im.tagName==='IMG'&&im.classList.contains('imgbad')){e.stopPropagation();e.preventDefault();im.classList.remove('imgbad');im.dataset.retry=0;const path=im.dataset.path;delete S.urls[path];sb.storage.from('photos').createSignedUrl(path,3600).then(r=>{if(r.data&&r.data.signedUrl){S.urls[path]=r.data.signedUrl;im.src=r.data.signedUrl}})}},true);
