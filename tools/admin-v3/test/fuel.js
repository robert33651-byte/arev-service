// Топливо только по одометру: GPS не участвует, открытый день — 0, без машины — 0. Проверяются v2 и v3.
const {readFileSync:rd}=require('fs'),R=__dirname+'/../../../';let bad=0;
const eq=(n,a,b)=>{const o=JSON.stringify(a)===JSON.stringify(b);if(!o)bad++;console.log(o?'ок   ':'ПЛОХО',n,a)};
for(const f of ['admin/v2/index.html','admin/v3/index.html','admin/v2t/index.html']){const s=rd(R+f,'utf8'),a=s.indexOf('const FUEL_RE='),b=s.indexOf('const fuelFrom=');
 const T=Date.now(),D=864e5,z=(i,x)=>({staff_id:'a',s:T-i*D,e:T-i*D+3e7,...x});
 const X={cfg:{},veh:[],staff:[],cash:[{kind:'issue',staff_id:'a',t:T-3*D,amount:10000,purpose:'Топливо'}],shifts:[z(1,{start_odo:100,end_odo:200,gps_km:40}),z(2,{start_odo:200,end_odo:201,gps_km:80}),z(3,{start_odo:300,end_odo:null,gps_km:55}),z(4,{no_car:true,gps_km:9}),{staff_id:'a',s:T-1e6,e:null,start_odo:400,gps_km:null}]};
 const r=new Function('R','sum','ymd','distM',s.slice(a,b)+';return fuelOf({id:"a",fuel_rate:5000},0)')({d:X,trk:{},fbal:{}},(L,g=x=>+x.amount||0)=>L.reduce((q,x)=>q+(+g(x)||0),0),t=>new Date(t).toISOString().slice(0,10),()=>1);
 eq(f+' км, положено, разница, без одометра, открыт',[r.base,r.due,r.diff,r.miss,r.open],[101,5050,4950,1,1])}
process.exit(bad?1:0)
