
// ================= ПЕРЕХОДЫ (запись 835) =================
// Одно правило на все разделы:
// 1) отбор, вкладка или компания всегда показывают список и общую картину, открытый объект закрывается;
// 2) «назад» ведёт туда, откуда пришли (Այսօր, Որոշումներ, деньги объекта…), а если открыли из списка — к общей картине раздела;
// 3) открытый объект всегда виден и отмечен в списке слева.
const crd3=v=>['obj','person','task','exp','objed'].includes(v.n)||(v.n==='objs'&&!!v.lead);
const vk3=v=>v.lead?'l:'+v.lead:v.n+':'+(v.id||'');
// где открытая карточка живёт в своём разделе
const up3=v=>{if(v.n==='obj')return{n:'objs'};if(v.n==='objed')return v.id?{n:'obj',id:v.id}:{n:'objs'};if(v.lead)return{n:'objs',id:'leads'};
 if(v.n==='person')return{n:'team',id:P2T[ptab3()]||'m'};if(v.n==='task'){const t=(R.d.tasks||[]).find(x=>x.id===v.id);return t&&t.staff_id&&stf(t.staff_id)?{n:'person',id:t.staff_id,tab:'work'}:{n:'team',id:'w'}}
 if(v.n==='exp'){const e=R.d.exp.find(x=>x.id===v.id),k=e?EK3[e.kind]||'ea':'ec';return{n:'money',id:k}}return null};
const vnm3=v=>{const D=R.d;if(v.n==='obj'||v.n==='objed'){const p=D.places.find(x=>x.id===v.id);return p?pcl(p)||p.name:'Օբյեկտներ'}if(v.lead){const l=D.leads.find(x=>x.id===v.lead);return l&&l.client_name||'Հաճախորդներ'}
 if(v.n==='person'){const m=stf(v.id);return m?n1(m.name):'Թիմ'}if(v.n==='task')return 'Առաջադրանք';if(v.n==='exp')return 'Վճարում';if(v.n==='objs')return v.id==='leads'?'Հաճախորդներ':'Օբյեկտներ';if(v.n==='appeals')return 'Դիմումներ';
 const s=NAV3.find(x=>x[0]===(SEC3[v.n]||'money'));return s?s[1]:'Այսօր'};
const bkb3=()=>{const b=R.view.bk||up3(R.view);if(!b)return '';const t=esc(vnm3(b));return `<button class="bkb" data-act="back3" title="Հետ՝ ${t}" aria-label="Հետ՝ ${t}">${ic('left')}<span>${t}</span></button>`};
A.back3=()=>{const b=R.view.bk||up3(R.view);if(!b)return;R.back=null;go({...b},true)};
// нажатие в самом списке — шаг в сторону, а не вглубь: «назад» после него ведёт к общей картине
let NVL=false;document.addEventListener('click',e=>{NVL=!!e.target.closest('.lst3,.sd5,.rail,.tabs')},true);
const list0=()=>R.view.n==='obj'||R.view.lead?go(up3(R.view)):render();
// список слева подстраивается под открытый объект: компания, работник, поиск и отбор
function syn3(v){const D=R.d;if(!D)return;const F=x=>{if(R.firm&&x.firm&&x.firm!=='common'&&x.firm!==R.firm){R.firm='';LSS('firm','')}};
 if(v.n==='obj'){const p=D.places.find(x=>x.id===v.id);if(!p)return;F(p);if(pick3o().some(x=>x.p.id===p.id)||!objBase().some(x=>x.p.id===p.id))return;LS3.who='';R.form.q='';LS3.of=p.dir_own?'own':p.stage_done?'fin':'cur'}
 else if(v.lead){const l=D.leads.find(x=>x.id===v.lead);if(!l)return;F(l);if(pick3l().some(x=>x.id===l.id)||!LL3().some(x=>x.id===l.id))return;LS3.who='';R.form.q='';LS3.lf=['closed','hold','meas'].find(k=>LF3[k][1](l))||'new'}}
{const g1=go;go=function(v,back){const c=R.view;
 if(!back&&crd3(v)){
  // сосед из списка открывается на той же вкладке и на том же дне
  if(NVL&&v.n==='obj'&&c.n==='obj'&&!v.ot&&OT3.some(t=>t[0]===c.ot))v.ot=c.ot;
  if(NVL&&v.n==='person'&&c.n==='person'&&v.tab==='route'&&c.day)v.day=c.day;
  let b=NVL&&!(v.n==='objed')?null:c.n==='objed'?c.bk||null:c;
  for(let x=b;x;x=x.bk)if(vk3(x)===vk3(v)){b=x.bk||null;break} // уже были здесь: круги не копим
  if(b&&!(!crd3(b)&&vk3(b)===vk3(up3(v)||{}))){let d=0;const cut=x=>{const o={...x};if(o.bk){if(++d>5)delete o.bk;else o.bk=cut(o.bk)}return o};v.bk=cut(b)}}
 NVL=false;syn3(v);return g1(v)}}
window.addEventListener('popstate',()=>{if(!R.d)return;const k=[R.firm,LS3.of,LS3.lf,LS3.who].join();syn3(R.view);if([R.firm,LS3.of,LS3.lf,LS3.who].join()!==k)render()});
function firm3(k,el){R.firm=k;LSS('firm',k);R.form.q='';const v=R.view;if(el&&el.classList.contains('oth')&&!['today','dec'].includes(v.n))return go({n:'today'}); // «Ցույց տալ բոլորը» — туда, где эти решения видны
 if(v.n==='obj'||v.lead||v.n==='exp'){R.back=null;return go(up3(v),true)}render()}
// Esc — на шаг назад, если ничего не пишут и поверх ничего не открыто
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||!R.d||R.view.n==='objed'||!crd3(R.view)||ADD3||R.form.v3q||R.rp3||document.getElementById('dxw')||(LBX.els&&LBX.els.style.display!=='none')||/^(INPUT|TEXTAREA|SELECT)$/.test((e.target||{}).tagName||''))return;
 if(STP3){STP3=null;return render()}A.back3()},true);
