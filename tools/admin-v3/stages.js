// ---------- новые 17 стадий Solar (запись 828): 1–6 проходит заявка, на 7-й она становится объектом ----------
// Полоса двумя частями: у объекта стадии заявки серые, нажатие на любую открывает справа её историю.
const is17=D=>D.length===17,ev17=(o,i)=>window.ST17?window.ST17(o,i):[];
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
function card17(o,D,cur,done,late,who,chg){const i=R.view.sx,d=D[i];if(!d)return '';const past=done||i<cur,now=!done&&i===cur,E=past||now?ev17(o,i):[],ph=L=>L&&L.length?`<div class="p17">${L.map(x=>`<button data-act="ph17" class="${x[0]==='*'?'f':''}">${i3(x[0]==='*'?'doc':'camera')}<span>${esc(x.replace('*',''))}</span></button>`).join('')}</div>`:'';
 const got=E.reduce((a,e)=>a+(e.n||0),0);
 return `<section class="card c17"><div class="h17"><i class="${past?(i<6&&cur>5?'old':'dn'):now?(late?'lt':'nw1'):''}">${i+1}</i><span class="a"><b>${esc(d.name)}</b><small>${past?'Ավարտված է':now?(late?'Ուշանում է':'Ընթացքում է'):'Դեռ չի սկսվել'}${who(i)?', պատասխանատու՝ '+esc(who(i)):''}</small></span><button class="rn" data-act="st17" data-id="${i}" aria-label="Փակել">${ic('x')}</button></div>
 ${E.map(e=>`<div class="e17"><time>${dt3(e.t)}</time><div>${e.tx}${ph(e.ph)}</div></div>`).join('')}
 ${past?'':`<div class="n17"><b>${now?'Ինչ է մնացել':'Ինչ է պետք լինելու'}</b>${ND17[i].slice(now?got:0).map(x=>`<span>${x}</span>`).join('')}</div>`}
 ${i===10&&now?'<p class="note" style="margin:10px 0 0">Առանց ՏՊ-ի 12-րդ փուլը չի բացվի։ Բացառություն կարող եք թույլ տալ միայն դուք։</p><button class="bt o" data-act="ph17" style="margin-top:8px">Թույլ տալ առանց ՏՊ-ի</button>':''}</section>`+(chg&&(now||past||i===cur+1)?chg(d):'')}
A.ph17=()=>toast('Օրինակ է․ իրական օբյեկտում կբացվի ֆայլը');
