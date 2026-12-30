(function(){
const now=Date.now(),H=3600e3,D=864e5,iso=t=>new Date(t).toISOString(),day=t=>iso(t).slice(0,10);
const N=['Արմեն','Վիգեն','Սարգիս','Հայկ','Նարեկ','Գոռ','Տիգրան','Լևոն','Անի'];
const staff=N.map((n,i)=>({id:'s'+i,name:n+' Փորձյան',status:i===8?'pending':'approved',kind:i>5?'office':'field',created_at:iso(now-200*D)}));
const PL=['Սևան','Աբովյան','Մասիս','Գյումրի','Վանաձոր','Արտաշատ','Հրազդան','Էջմիածին','Կապան','Դիլիջան','Արմավիր','Գավառ','Աշտարակ','Իջևան','Ծաղկաձոր','Նոր Նորք','Եղվարդ','Բյուրեղավան'];
const places=PL.map((n,i)=>({id:'p'+i,name:'Արևային կայան '+(10+i*5)+'կՎտ',client_name:n+'ի հաճախորդ',address:n,firm:i%4===3?'eb':'ae',kind:'client',lat:40.1+i/50,lng:44.5+i/40,active:true,holder_id:'s'+(i%6),stage:i%7,stage_at:iso(now-(i*3)*D),power_kw:10+i*5,forecast:i%3?null:900000+i*10000,created_at:iso(now-90*D)}));
const sdef=[];['ae','eb','hh'].forEach(f=>['Չափագրում','Նախագծում','Փաստաթղթեր','Մատակարարում','Մոնտաժ','Ստուգում','Հանձնում'].forEach((n,i)=>sdef.push({firm:f,idx:i,name:n,lim_days:5})));
const leads=Array.from({length:14},(_,i)=>({id:'l'+i,name:'Հաճախորդ '+(i+1),phone:'0'+(91000000+i*1111),address:PL[i],firm:i%3?'ae':'eb',stage:['new','new','confirm','bank','fix','object','new'][i%7],need_meas:i%4===0,staff_id:'s'+(i%6),created_at:iso(now-i*2*D),note:'Տան տանիքին կայան է պետք'}));
const reqs=Array.from({length:30},(_,i)=>({id:'r'+i,status:['forwarded','forwarded','waiting','approved','paid','paid','rejected','new'][i%8],kind:['purchase','object','fuel','personal'][i%4],amount_asked:5000+i*3500,amount_approved:i%8===3||i%8>3?5000+i*3500:null,requester_id:'s'+(i%7),requester_name:N[i%7]+' Փորձյան',purpose:['Մալուխ և ամրակներ գնելու համար','Բանվորի օրավարձ','Բենզին Սևան գնալու համար','Կանխավճար'][i%4],place_id:i%2?'p'+(i%18):null,firm:i%5===0?null:(i%3?'ae':'eb'),created_at:iso(now-i*7*H)}));
const cash=Array.from({length:40},(_,i)=>({id:'c'+i,kind:i%6===0?'topup':'issue',amount:i%6===0?600000:8000+i*900,at:iso(now-i*11*H),staff_id:'s'+(i%7),staff_name:N[i%7]+' Փորձյան',purpose:'Նյութեր',note:'',firm:i%6===0?([6,12,18,30].includes(i)?'ae':'eb'):i%3?'ae':'eb',status:i===3?'pending':i===5?'disputed':'confirmed',place_id:i%2?'p'+(i%18):null}));
const exp=Array.from({length:20},(_,i)=>({id:'e'+i,place_id:'p'+(i%18),amount:200000+i*40000,paid:i%3?0:50000,status:'open',kind:['cash','bank','any'][i%3],due:day(now+(i-6)*2*D),firm:i%6===0?null:(i%4===3?'eb':'ae'),source:'Պայմանագիր',created_at:iso(now-i*D)}));
const tasks=Array.from({length:16},(_,i)=>({id:'t'+i,title:['Զանգել հաճախորդին','Տանել վահանակները','Չափագրել տանիքը','Ներկայացնել փաստաթղթերը'][i%4]+' '+(i+1),staff_id:'s'+(i%6),status:i%5===0?'report':'new',due:day(now+(i%5-2)*D),created_at:iso(now-i*5*H),place_id:i%2?'p'+i:null}));
const shifts=Array.from({length:30},(_,i)=>({id:'h'+i,staff_id:'s'+(i%6),start_at:iso(now-Math.floor(i/6)*D-3*H),end_at:i<6?null:iso(now-Math.floor(i/6)*D),start_odo:1000+i,end_odo:1040+i}));
const leaves=[{id:'v1',staff_id:'s2',status:'pending',from_at:iso(now+D),to_at:iso(now+D+3*H),reason:'Բժշկի մոտ',created_at:iso(now-H)}];
const appeals=[{id:'a1',staff_id:'s3',status:'new',kind:'idea',body:'Նոր աստիճան է պետք մեքենայի համար',created_at:iso(now-5*H)}];
const bank=[{id:'b1',name:'Ամերիաբանկ',balance:3400000,grp:'arev',updated_at:iso(now-2*D),active:true},{id:'b2',name:'Ինեկոբանկ',balance:800000,grp:'solar',updated_at:iso(now-9*D),active:true}];
if(typeof window!=='undefined'&&window.DEMOMAP)places.forEach((p,i)=>{const r=.035*Math.sqrt(i+1);p.lat=40.2+r*Math.sin(i*2.4);p.lng=44.52+r*1.6*Math.cos(i*2.4)});
const T={staff,places,stage_defs:sdef,leads,cash_requests:reqs,cash_ledger:cash,cash_expected:exp,tasks,shifts,leaves,appeals,bank_accounts:bank,config:{id:1,work_start:'09:00',grace_min:10,stop_min:20,office_lat:40.18,office_lng:44.51}};

const NM=i=>N[i%7]+' Փորձյան';
staff.forEach((s,i)=>{s.name=N[i]+' Փորձյան';s.phone='0'+(93100000+i*1234);if(i<5){s.car_model=['Lada Largus','Changan','VW Caddy','Lada Niva','Ford Transit'][i];s.car_plate='35 AB '+(100+i*7);s.fuel_type=['petrol','propane','diesel','methane','petrol'][i];s.fuel_rate=8+i;s.fuel_ok=true}s.is_cashier=i===7});
reqs.forEach((r,i)=>{r.amount_asked=8000+(i%7)*6500;if(r.amount_approved!=null)r.amount_approved=r.amount_asked;if(r.status==='paid'){r.paid_at=iso(now-i*6*H);r.decided_at=iso(now-i*7*H);r.decided_by='Տնօրեն'}if(r.status==='approved'||r.status==='rejected'){r.decided_at=iso(now-i*3*H);r.decided_by='Տնօրեն'}});
cash.forEach((c,i)=>{c.who=c.staff_name;c.by_name='Թամարա'});
exp.forEach((e,i)=>{e.added_by='Թամարա';e.partner='Հաճախորդ '+(i+1);e.amount_total=e.amount+(e.paid||0);if(i===4)e.place_id=null;if(i===7)e.place_id=null});
tasks.forEach((t,i)=>{t.by_name='Տնօրեն';t.priority=i%6===0?2:i%4===0?1:0;t.seen_at=i%3?iso(now-H):null;t.note=i%3?'':'Հաճախորդը սպասում է առավոտյան'});
tasks[0].status='report';tasks[0].reported_at=iso(now-2*H);tasks[1].disc_status='open';
const pos=[];
leads.forEach((l,i)=>{l.client_name='Հաճախորդ '+(i+1)});
T.cash_expected_log=Array.from({length:14},(_,i)=>({id:'lg'+i,exp_id:'e'+i,place_id:'p'+(i%18),firm:i%6===0?null:(i%4===3?'eb':'ae'),how:i%3===1?'bank':'cash',amount:60000+i*15000,at:iso(now-(i*4+1)*D),by_name:'Թամարա',source:'Պայմանագիր'}));
T.debt_uploads=[{id:'u1',as_of:day(now-10*D),uploaded_at:iso(now-10*D),file_name:'partners.xlsx'}];
T.debt_rows=['Սոլար Մարկետ','Էլեկտրո Տրեյդ','Կաբել Պլյուս','Ինվերտ Սնաբ','Մետաղ Գրուպ','Պանել Իմպորտ'].map((n,i)=>({id:i,upload_id:'u1',firm:i%2?'Solar':'Arev',name:n,amount:1200000-i*150000,plan:i%3?0:200000}));
T.debt_pays=[{id:'dp1',firm:'Արեվ',name:'Սոլար Մարկետ',amount:200000,paid_on:day(now-2*D),created_at:iso(now-2*D)}];
T.partners=['Սոլար Մարկետ','Էլեկտրո Տրեյդ','Կաբել Պլյուս','Հաճախորդ Գրուպ'].map((n,i)=>({id:'pr'+i,name:n,phone:'0'+(10500000+i*999),tin:'0123456'+i,note:'',created_by_name:'Թամարա',created_at:iso(now-40*D)}));
cash.filter(c=>c.kind==='topup').forEach((c,i)=>{c.partner_id='pr'+(i%4);c.partner=T.partners[i%4].name});
T.fixed_costs=[['Գրասենյակի վարձ',350000],['Աշխատավարձ',1800000],['Ինտերնետ և կապ',60000],['Հաշվապահ',120000]].map((x,i)=>({id:'f'+i,name:x[0],amount:x[1],active:true,firm:i%2?'ae':null,created_at:iso(now-90*D)}));
T.unplanned_costs=[{id:'u1',name:'Մեքենայի վերանորոգում',amount:180000,state:'open',firm:'ae',created_at:iso(now-3*D),by_name:'Թամարա'}];
T.dir_notes=[{id:'n1',status:'new',body:'Բանկի վճարումը պետք է անել մինչև ուրբաթ',text:'Բանկի վճարումը պետք է անել մինչև ուրբաթ',by_name:'Թամարա',created_at:iso(now-3*H),due:day(now+D)}];
T.exp_edit_req=[{id:'x1',exp_id:'e1',status:'wait',new_amount:260000,old_amount:240000,by_name:'Թամարա',note:'Լրացուցիչ մալուխ',created_at:iso(now-4*H)}];
T.place_cash_hand=[{id:'h1',place_id:'p1',staff_id:'s1',staff_name:NM(1),amount:150000,status:'held',at:iso(now-5*H)}];
T.purchases=Array.from({length:6},(_,i)=>({id:'pu'+i,staff_id:'s'+i,supplier:['Էլեկտրո Տրեյդ','Կաբել Պլյուս','Մետաղ Գրուպ'][i%3],amount:25000+i*14000,status:['bought','partial','delivered','accepted'][i%4],site:'Աբովյան',lines:[{name:'Մալուխ',qty:100+i,unit:'մ'},{name:'Ամրակ',qty:20,unit:'հատ'}],created_at:iso(now-i*2*D)}));
T.place_stage_log=[0,1,2].map(i=>({id:'sl'+i,place_id:'p1',from_stage:i,to_stage:i+1,by_name:['Թամարա','Տնօրեն','Վիգեն Փորձյան'][i],note:i===1?'Փաստաթղթերը հանձնված են':'',at:iso(now-(12-i*4)*D)}));
T.place_msgs=[{id:'m1',place_id:'p1',kind:'text',body:'Վահանակները տեղում են, վաղը սկսում ենք մոնտաժը',by_name:NM(1),role:'staff',at:iso(now-26*H)},{id:'m2',place_id:'p1',kind:'sys',body:'Օբյեկտը փոխանցվել է՝ Վիգեն Փորձյան',by_name:'Թամարա',role:'cashier',at:iso(now-20*H)},{id:'m3',place_id:'p1',kind:'text',body:'Ինվերտորը կբերեն երկուշաբթի',by_name:'Թամարա',role:'cashier',at:iso(now-3*H)}];
T.place_msgs.push({id:'m4',place_id:'p1',kind:'sticker',ref_kind:'req',ref_id:'r1',body:'Այլ',by_name:NM(1),role:'worker',at:iso(now-7*H)},{id:'m5',place_id:'p1',kind:'sticker',ref_kind:'extra',ref_id:'xw1',body:'Մալուխուղի տանիքով',by_name:NM(1),role:'worker',at:iso(now-6*H)},{id:'m6',place_id:'p1',kind:'sticker',ref_kind:'hand',ref_id:'h1',body:'Հաճախորդից ստացվել է',by_name:NM(1),role:'worker',at:iso(now-5*H)},{id:'m7',place_id:'p1',kind:'text',body:'Լավ, հաստատում եմ վաղը',by_name:'Տնօրեն',role:'admin',reply_to:'m4',at:iso(now-2*H)});
T.cash_expected.push({id:'xw1',kind:'cash',amount:0,amount_total:85000,source:'Օբյեկտ · Լրացուցիչ աշխատանք՝ Մալուխուղի տանիքով',by_name:NM(1),staff_id:'s1',place_id:'p9',origin:'worker',firm:'ae',status:'closed',work_state:'doing',created_at:iso(now-6*H)});
T.place_reads=[{staff_name:NM(1),seen_at:iso(now-H),place_id:'p1'}];
T.place_files=[{id:'pf1',place_id:'p1',path:'a/plan.pdf',name:'Նախագիծ.pdf',by_name:'Թամարա',created_at:iso(now-9*D)}];
T.task_log=[{id:1,task_id:'t0',kind:'event',code:'created',actor_role:'admin',actor_name:'Տնօրեն',at:iso(now-9*H)},{id:2,task_id:'t0',kind:'event',code:'seen',actor_role:'staff',actor_name:NM(0),at:iso(now-8*H)},{id:3,task_id:'t0',kind:'text',body:'Հասա տեղ, տանիքը չափում եմ',actor_role:'staff',actor_name:NM(0),at:iso(now-5*H)},{id:4,task_id:'t0',kind:'text',body:'Լուսանկարիր նաև վահանակների տեղը',actor_role:'admin',actor_name:'Տնօրեն',at:iso(now-4*H)},{id:5,task_id:'t0',kind:'event',code:'report',actor_role:'staff',actor_name:NM(0),at:iso(now-2*H)}];
T.task_templates=[{id:'tp1',staff_id:'s2',title:'Ներկայացնել ամսական հաշվետվությունը',days:[1],lead_days:3,active:true},{id:'tp2',staff_id:'s0',title:'Ստուգել գործիքները',days:[1,15],lead_days:2,active:true}];
T.alerts=[{id:'al1',staff_id:'s3',kind:'mock',body:'GPS-ի կեղծում',at:iso(now-26*H)}];
shifts.forEach((s,i)=>{if(i%7===0)s.end_odo=s.start_odo+190});
T.admin_log=Array.from({length:10},(_,i)=>({id:i+1,actor:i%2?'Տնօրեն':'Թամարա',action:['insert','update','delete','rename'][i%4],tbl:['staff','places','tasks','config'][i%4],title:['Արմեն Փորձյան','Արևային կայան 15կՎտ','Զանգել հաճախորդին','Աշխ. ժամեր'][i%4],at:iso(now-i*9*H)}));
T.place_visits=[{place_id:'p4',n:1,planned:day(now-20*D),done_at:iso(now-19*D),result:'Ամեն ինչ կարգին է'}];
T.cash_request_log=[{request_id:'r0',at:iso(now-H),actor_name:'Թամարա',actor_role:'cashier',kind:'text',body:'Դրամարկղում կա'}];


{const P=[];let k=0;const seg=(t0,t1,a,b,n)=>{for(let i=0;i<n;i++){const f=i/(n-1||1);P.push({id:++k,staff_id:'s1',at:iso(now-t0*H+(t0-t1)*H*f),lat:a[0]+(b[0]-a[0])*f+(a===b?Math.sin(i)*2e-4:0),lng:a[1]+(b[1]-a[1])*f,acc:12})}};
const O=[40.180,44.510],A=[40.274,44.626],S=[40.10,44.46];seg(4.6,3.8,O,O,8);seg(3.8,3.3,O,A,20);seg(3.3,1.6,A,A,20);seg(1.6,1.0,A,S,20);seg(1.0,0.05,S,S,12);T.track_points=P;}

const mk=(t)=>{let rows=T[t]||[],one=false,a=0,b=1e9;const p=new Proxy(function(){},{get(_,k){if(k==='then')return res=>Promise.resolve({data:one?(Array.isArray(rows)?rows[0]||null:rows):(Array.isArray(rows)?rows.slice(a,b+1):rows),error:null,count:rows.length||0}).then(res);
 if(k==='range')return (x,y)=>{a=x;b=y;return p};if(k==='maybeSingle'||k==='single')return()=>{one=true;return p};
 if(k==='eq')return (c,v)=>{if(Array.isArray(rows))rows=rows.filter(r=>!(c in r)||r[c]===v);return p};
 if(k==='in')return (c,v)=>{if(Array.isArray(rows))rows=rows.filter(r=>v.includes(r[c]));return p};
 return ()=>p}});return p};
const rpc={place_members:[{name:'Վիգեն Փորձյան',holder:true},{name:'Արմեն Փորձյան'}],is_admin:true,cash_balance:1319000,last_positions:staff.slice(0,6).map((s,i)=>({staff_id:s.id,lat:40.18+i/100,lng:44.5+i/100,at:iso(now-i*600e3)})),fuel_bal_all:[],fixed_state:()=>{try{return JSON.parse(localStorage.getItem('fst'))}catch(e){return null}},place_chain:q=>{const n=+String(q.p_place||'').slice(1),x=i=>NM(i);if(n!==1)return{created_at:iso(now-90*D),hands:[],stages:[]};return{created_at:iso(now-31*D),hands:[{at:iso(now-28*D),from:null,to:x(2),by:'Թամարա Փորձյան',role:'cashier'},{at:iso(now-19*D),from:x(2),to:x(0),by:'Տնօրեն',role:'admin',note:'Սարգիսն այլ օբյեկտում է'},{at:iso(now-3*D),from:x(0),to:x(1),by:x(0),role:'worker',note:'Չափերը ճշտված են'}],stages:[{at:iso(now-3*D),from:0,to:1,done:false,by:x(0),note:'Չափագրումն ավարտված է'}]}}};
const client={auth:{getSession:()=>Promise.resolve({data:{session:{user:{id:'a',email:'a@x'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:()=>Promise.resolve({})},
 rpc:(n,q)=>Promise.resolve({data:n in rpc?(typeof rpc[n]==='function'?rpc[n](q||{}):rpc[n]):[],error:null}),from:mk,channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){},
 storage:{from:()=>({createSignedUrl:()=>Promise.resolve({data:null}),createSignedUrls:()=>Promise.resolve({data:[]})})}};
if(window.__st17)window.__st17(T);
window.supabase={createClient:()=>client};
})();
