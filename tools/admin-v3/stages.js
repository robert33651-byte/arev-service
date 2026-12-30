// ---------- новые 17 стадий Solar (запись 828): 1–6 проходит заявка, на 7-й она становится объектом ----------
// Полоса двумя частями: у объекта стадии заявки серые, нажатие на любую открывает справа её историю.
const is17=D=>D.length===17;
// живые данные стадий: stage_card (32v) по открытому объекту или заявке; перечитывается вместе с остальными данными
const SC17={};let SCB17='';
const isL17=o=>!!o&&'need_meas'in o;
function sc17(o){const c=SC17[o.id];if((!c||c.at<(R.at||0))&&SCB17!==o.id&&!window.ST17){SCB17=o.id;setTimeout(async()=>{let r;try{r=await sb.rpc('stage_card',{p_lead:isL17(o)?o.id:null,p_place:isL17(o)?null:o.id})}catch(e){r={}}SCB17='';SC17[o.id]={at:Date.now(),d:r&&r.data&&!r.data.error?r.data:null};if(R.view.id===o.id||R.view.lead===o.id)render()},0)}return c&&c.d}
function ev17(o,i){if(window.ST17)return window.ST17(o,i);const c=sc17(o);if(!c)return [];const st=i+20;
 return (c.steps||[]).filter(s=>s.stage===st).map(s=>s.val&&s.val.path?{t:ms(s.at),tx:esc(hyN(n1(s.by),'nom'))+' ավելացրել է ֆայլ՝ '+esc(s.val.name||''),fl:[{path:s.val.path,name:s.val.name||'Ֆայլ'}]}:{t:ms(s.at),tx:esc(S17.stepT(s))+(s.key==='_done'||s.key==='tp_ok'?'':' <small class="mu">'+esc(n1(s.by))+'</small>')})
  .concat((c.pics||[]).filter(x=>x.stage===st).map(x=>({t:ms(x.at),tx:esc(hyN(n1(x.by),'nom'))+' լուսանկար է ուղարկել',fl:[{path:x.path,name:x.name||'Լուսանկար.jpg',kind:x.kind}]}))).sort((a,b)=>a.t-b.t)}
const wh17=(o,i)=>{if(window.WH17)return window.WH17(i);const c=sc17(o);if(!c)return '';const d=(c.steps||[]).filter(s=>s.stage===i+20&&s.key==='_done').pop();return d?n1(d.by):!c.done&&c.stage===i+20?n1(c.holder||''):''};
// номер заявки и откуда пришёл клиент: у объекта — от заявки, из которой он вырос
const ld17=o=>isL17(o)?o:R.d.leads.find(l=>l.place_id===o.id&&l.firm==='ae')||{};
const num17=o=>{const l=ld17(o);return l.num&&on17((R.d.sdef||{}).ae||[])?'№'+l.num+' № '+l.num:''};
const src17=o=>{const l=ld17(o),s=o.src||l.src,n=num17(o)?'Հայտ № '+l.num:'';return s||n?`<small class="src17">${[n,s?'որտեղից՝ '+esc(s):''].filter(Boolean).join(', ')}</small>`:''};
A.s17=id=>{const o=R.d.leads.find(l=>l.id===id)||R.d.places.find(p=>p.id===id);if(o)s17go(isL17(o)?'l':'p',o)};
const ND17=[['Որտեղից է եկել հաճախորդը','Հաճախորդի տվյալները և հասցեն'],['Չափագրման ձևաթուղթը','Տանիքի և հաշվիչի լուսանկարները'],['Նշել՝ 3D պետք է, թե ոչ','Գնառաջարկը'],['Պայմանագիրը կամ վարկի փաստաթուղթը'],['Նշել՝ ՏՊ-ն արդեն կա, թե դիմում ենք մենք'],['Կանխավճարը կամ վարկի հաստատումը'],['Հաստատել, որ հայտը դառնում է օբյեկտ'],['Նշել՝ շին. խմբի հետ, թե առանց','Լուսանկարներ այցից'],['3D ֆայլը կամ նշում, որ պետք չէ'],['Նյութերի ցանկը'],['ՀԷՑ-ի տեխնիկական պայմանը'],['Արևային պանելի պիտակի լուսանկարը','Ապրանքի լուսանկարը'],['Աշխատանքի լուսանկարները'],['Շին. խմբի աշխատանքի ընդունումը','Ստուգման լուսանկարները'],['ՀԷՑ-ի փաստաթղթերը','Բանկի փաստաթղթերը'],['Ինվերտորի լուսանկարը','MPPT string-ի լուսանկարը','Ինվերտորի մուտքանունը և գաղտնաբառը','Ավարտական լուսանկարները'],['Ամբողջ գումարը ստացված է']];
// подпись заявки Solar — её стадия, а не прежнее «обрабатывается в офисе»
function lds17(l){const o=LDS[l.stage]||LDS.new,D=sdefs(l),i=is17(D)&&!['object','closed'].includes(l.stage)?D.findIndex(d=>d.idx===l.work_stage):-1;return i<0?o:[(i+1)+'. '+D[i].name,o[1]]}window.lds17=lds17;
A.st17=v=>{const on=R.view.ot==='stg'&&R.view.sx===+v;STP3=null;R.view={...R.view,ot:on?undefined:'stg',sx:+v};render()};
// короткие подписи под кружками; полное название — в карточке стадии и при наведении
const SN17=['Նոր հայտ','Չափագրում','Գնառաջարկ և 3D','Պայմանագիր / վարկ','ՀԷՑ ՏՊ դիմում','Ֆինանսական մուտք','Ձևավորում','Այց','3D','Նյութածախս','ՀԷՑ ՏՊ','Առաքում','Շին. փուլ','Որակ','Փաստաթղթ.','Միացում','Արխիվ'],OP17={};
A.op17=id=>{OP17[id]=!OP17[id];if(!OP17[id]&&R.view.ot==='stg'&&R.view.sx<6)R.view={...R.view,ot:undefined};render()};
// у объекта видны только его стадии 7–17; стадии заявки открываются стрелкой (запись 832). У клиента — только шесть стадий заявки
const strip17=(D,cur,done,late,obj,id)=>{const sx=R.view.ot==='stg'?R.view.sx:-1,b=(d,i)=>{const c=done||i<cur?(obj&&i<6?'old':'dn'):i===cur?(late?'lt':'nw1'):'';
  return `<button class="${c}${i===sx?' sx':''}" data-act="st17" data-id="${i}" title="${i+1}. ${esc(d.name)}" aria-label="${i+1}. ${esc(d.name)}" aria-pressed="${i===sx}"><i>${done||i<cur?ic('check'):i+1}</i><span>${SN17[i]}</span></button>`},six=D.slice(0,6).map(b).join('');
 if(!obj)return `<div class="s17"><div class="g17 six">${six}<div class="end17"><i>${ic('home')}</i><span>Օբյեկտ</span></div></div></div>`;
 const op=!!OP17[id]||(sx>=0&&sx<6);
 return `<div class="s17 ob"><button class="ar17${op?' on':''}" data-act="op17" data-id="${id}" aria-expanded="${op}" title="${op?'Փակել':'Բացել'} հայտի փուլերը">${ic('chev')}<span>Հայտի փուլեր</span></button><div class="g17">${D.slice(6).map((d,i)=>b(d,i+6)).join('')}</div>${op?`<div class="g17 six old17">${six}</div>`:''}</div>`};
function card17(o,D,cur,done,late,who,chg){const i=R.view.sx,d=D[i];if(!d)return '';const past=done||i<cur,now=!done&&i===cur,E=past||now?ev17(o,i):[],fl=L=>L&&L.length?`<div class="ldf">${L.map(x=>pcTile(x)).join('')}</div>`:'',ph=L=>L&&L.length?`<div class="p17">${L.map(x=>`<button data-act="ph17" class="${x[0]==='*'?'f':''}">${i3(x[0]==='*'?'doc':'camera')}<span>${esc(x.replace('*',''))}</span></button>`).join('')}</div>`:'';
 const got=E.reduce((a,e)=>a+(e.n||0),0),C=window.ST17?null:sc17(o),ND=C?(now?(C.miss||[]).map(k=>((S17.blocks[i+20]||[]).find(b=>b.k===k)||{l:k})):(S17.blocks[i+20]||[]).filter(b=>!b.opt&&!b.i)).map(b=>(b.m||b.s||b.l).replace(/՞/g,'')):ND17[i].slice(now?got:0);
 return `<section class="card c17"><div class="h17"><i class="${past?(i<6&&cur>5?'old':'dn'):now?(late?'lt':'nw1'):''}">${i+1}</i><span class="a"><b>${esc(d.name)}</b><small>${past?'Ավարտված է':now?(late?'Ուշանում է':'Ընթացքում է'):'Դեռ չի սկսվել'}${who(i)?', պատասխանատու՝ '+esc(who(i)):''}</small></span><button class="rn" data-act="st17" data-id="${i}" aria-label="Փակել">${ic('x')}</button></div>
 ${E.map(e=>`<div class="e17"><time>${dt3(e.t)}</time><div>${e.tx}${ph(e.ph)}${fl(e.fl)}</div></div>`).join('')}
 ${past||!ND.length?'':`<div class="n17"><b>${now?'Ինչ է մնացել':'Ինչ է պետք լինելու'}</b>${ND.map(x=>`<span>${x}</span>`).join('')}</div>`}${past&&!E.length&&C?'<p class="note" style="margin:8px 0 0">Այս փուլի գրառումներ չկան։</p>':''}${now?`<button class="bt" data-act="${window.ST17&&!window.SB17?'ph17':'s17'}" data-id="${o.id}" style="margin-top:12px">Բացել փուլը</button>`:''}
 ${i===10&&now&&(!C||(C.miss||[]).length)?`<p class="note" style="margin:10px 0 0">Առանց ՏՊ-ի 12-րդ փուլը չի բացվի։ Բացառություն կարող եք թույլ տալ միայն դուք՝ փուլի պատուհանում։</p>`:''}</section>`+(i===1?measOf(o):'')+(chg&&(now||past||i===cur+1)?chg(d):'')}
// бланк замера (запись 836): leads.meas_form, те же поля, что mobile/src/MeasForm.js
const MC3=[['dc','DC կաբել','Վահանակներից դեպի փոխակերպիչ'],['ac','AC կաբել','Փոխակերպիչից դեպի ցանցին միացման վայր'],['ge','Փոխակերպչի հողանցում','Փոխակերպիչից դեպի հողանցման շղթա միացման վայր'],['le','Շանթարգելի հողանցում','Շանթարգելից դեպի հողանցման շղթա միացման վայր']];
const mm3=v=>v?String(v).replace('.',',')+' մ':'—';
function meas3(l){const f=l&&l.meas_form;if(!f)return '';const R1=f.roofs||[],O=f.obst||[],ar=R1.reduce((s,r)=>s+(r.l||0)*(r.w||0),0),hec=((l.docs||{}).hec||{}).v,kv=(k,v)=>`<span class="k">${k}</span><span class="v">${v}</span>`;
 const tb=(h,rows)=>`<table class="mt17"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 return `<section class="card m17"><h2 class="h3">Չափագրման ձևաթուղթ${f.by?`<small>${esc(f.by)}${f.at?', '+dm(ms(f.at)):''}</small>`:''}</h2>
 <div class="lkv">${kv('ՀԷՑ ID',hec?esc(hec):'—')}${kv('Ֆազ',f.ph||'—')}${l.lat!=null?kv('GPS',`<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${l.lat},${l.lng}">${(+l.lat).toFixed(5)}, ${(+l.lng).toFixed(5)}</a>`):''}</div>
 ${R1.length?`<h3>Տանիք${ar?`<b>${String(Math.round(ar*10)/10).replace('.',',')} մ²</b>`:''}</h3>${tb(['Չափեր','Բարձրություն','Թեքում'],R1.map(r=>[mm3(r.l)+' × '+mm3(r.w),mm3(r.h),r.a!=null?r.a+'°':'—']))}`:''}
 ${O.length?`<h3>Խոչընդոտներ</h3>${tb(['Չափեր','Բարձրություն','Տեղադիրք'],O.map(o=>[mm3(o.l)+' × '+mm3(o.w),mm3(o.h),esc(o.pos||'—')]))}`:f.obst_no?'<h3>Խոչընդոտներ</h3><p class="note" style="margin:0">Խոչընդոտ չկա</p>':''}
 ${f.cab?`<h3>Հաղորդալարերի երկարություն</h3><div class="cb17">${MC3.map(([k,t,s])=>`<span title="${s}">${t}<b>${f.cab[k]==='no'?'չկա':mm3(f.cab[k])}</b></span>`).join('')}</div>`:''}
 ${f.note?`<h3>Նշումներ</h3><p class="mn17">${esc(f.note)}</p>`:''}
 ${f.sketch?`<h3>Գծագիր</h3>${f.sketch.startsWith('data:')?`<img class="sk17" alt="Գծագիր" src="${f.sketch}">`:`<div class="ldf">${pcTile({path:f.sketch,name:'Գծագիր.png'})}</div>`}`:''}</section>`}
const measOf=o=>meas3(o&&'client_name'in o&&'need_meas'in o?o:R.d.leads.find(l=>l.place_id===o.id&&l.meas_form));
A.ph17=()=>toast('Օրինակ է․ իրական օբյեկտում կբացվի ֆայլը');
