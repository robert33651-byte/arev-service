// Долги партнёрам — общий раздел для кассы и админки (08.12.2026).
// Просто: сколько кому должны по выбранному файлу и что изменилось по сравнению с тем,
// что было в программе на момент загрузки этого файла. Фильтры: файл (дата), фирма, изменение, поиск.
// Подключение: ArevDebts.init({sb, render, toast}); в разделе — ArevDebts.view().
(function(){
var C=null,D={};
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function money(n){return n==null||isNaN(n)?'—':Math.round(n).toLocaleString('ru-RU')+' ֏'}
function ddate(s){var a=String(s||'').slice(0,10).split('-');return a.length===3?a[2]+'/'+a[1]+'/'+a[0].slice(2):''}
function dtime(s){var d=new Date(s);if(isNaN(d))return '';return ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)}
function key(r){return r.firm+'|'+String(r.name||'').trim()}
function err(r){if(r&&r.error)return r.error.message||String(r.error);var d=r&&r.data;if(d&&d.error){return {FORBIDDEN:'Нет доступа',BAD_DATE:'Неверная дата',EMPTY:'Файл пустой',NOT_FOUND:'Не найдено',BAD_AMOUNT:'Неверная сумма'}[d.error]||d.error}return ''}
var FC={'Արեվ':'dx-ae','Սոլար':'dx-so'};
function chip(f){return '<span class="dx-chip '+(FC[f]||'')+'" data-noi18n>'+h(f)+'</span>'}

var CSS='.dx-card{background:var(--glass,rgba(255,255,255,.55));border:1px solid var(--glass-line,rgba(255,255,255,.88));border-radius:24px;box-shadow:0 6px 18px rgba(18,58,51,.08);padding:16px;margin:0 0 14px}'+
'.dx-top{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between}'+
'.dx-tot{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline}.dx-tot b.big{font-size:26px;font-weight:800;letter-spacing:-.01em}'+
'.dx-flt{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 10px}'+
'.dx-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border-radius:22px;background:rgba(127,140,135,.13)}'+
'.dx-seg button{border:0;background:transparent;color:inherit;border-radius:18px;padding:7px 13px;min-height:36px;font:inherit;font-size:14px;font-weight:600;cursor:pointer}'+
'.dx-seg button.on{background:#123a33;color:#fff;box-shadow:0 4px 10px rgba(18,58,51,.22)}'+
'.dx-in{min-height:40px;border-radius:20px;border:1px solid rgba(127,140,135,.3);background:rgba(255,255,255,.75);padding:8px 14px;font:inherit;font-size:14px;color:#10302a}'+
'.dx-btn{border-radius:22px;min-height:42px;padding:9px 18px;font:inherit;font-weight:800;cursor:pointer;border:1.5px solid #123a33;background:#123a33;color:#fff}'+
'.dx-btn.ghost{background:transparent;color:inherit;border-color:rgba(127,140,135,.45);font-weight:600}.dx-btn.bad{background:#b3261e;border-color:#b3261e}.dx-btn.sm{min-height:34px;padding:6px 14px;font-size:13px}'+
'.dx-t{width:100%;border-collapse:collapse;font-size:15px}.dx-t td{padding:10px 6px;border-bottom:1px solid rgba(127,140,135,.2);vertical-align:middle}'+
'.dx-t th{text-align:left;font-size:12px;font-weight:700;opacity:.6;padding:6px;border-bottom:1px solid rgba(127,140,135,.3)}.dx-t th.n,.dx-t td.n{text-align:right;white-space:nowrap}'+
'.dx-nm{font-weight:700;overflow-wrap:anywhere}.dx-sub{font-size:12px;opacity:.65}'+
'.dx-chip{display:inline-block;font-size:11px;font-weight:800;border-radius:9px;padding:2px 7px;margin-right:6px;background:rgba(127,140,135,.18);vertical-align:1px}.dx-chip.dx-ae{background:#fdf1d8;color:#6b4300}.dx-chip.dx-so{background:#dbe9f7;color:#1d4d7a}'+
'.dx-up{color:#b3261e;font-weight:800}.dx-dn{color:#22703f;font-weight:800}.dx-new{color:#8a5200;font-weight:800}.dx-mut{opacity:.6}'+
'.dx-note{font-size:12px;opacity:.7;margin:10px 0 0}.dx-warn{color:#8a5200}.dx-bad{color:#b3261e;font-weight:700}.dx-ok{color:#22703f;font-weight:700}'+
'select.dx-in{width:auto;max-width:100%}.dx-flt input.dx-in[type=date]{width:150px;flex:0 0 150px;min-width:0}.dx-t td.w{white-space:normal;text-align:right}.dx-cm{display:none;font-size:13px;margin-top:2px}'+
'[data-theme=dark] .dx-card{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.1);box-shadow:none;color:#e4ebe8}'+
'[data-theme=dark] .dx-in{background:rgba(255,255,255,.08);color:#e4ebe8;border-color:rgba(255,255,255,.18)}[data-theme=dark] .dx-in option{color:#10302a}'+
'[data-theme=dark] .dx-seg button.on{background:#e9a11b;color:#2e1f00}[data-theme=dark] .dx-btn{background:#e9a11b;border-color:#e9a11b;color:#2e1f00}[data-theme=dark] .dx-btn.ghost{background:transparent;color:inherit;border-color:rgba(255,255,255,.3)}'+
'[data-theme=dark] .dx-up{color:#ff8a80}[data-theme=dark] .dx-dn,[data-theme=dark] .dx-ok{color:#7fd8a0}[data-theme=dark] .dx-new,[data-theme=dark] .dx-warn{color:#f5c26b}'+
'.dx-lnk{background:none;border:0;padding:0;margin:0;font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:0}.dx-lnk:hover .dx-nm{text-decoration:underline}'+
'.dx-open{background:rgba(127,140,135,.08);border-radius:14px;padding:10px 12px!important}.dx-pay{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center;padding:6px 0;border-top:1px solid rgba(127,140,135,.18)}'+
'@media (max-width:640px){.dx-t td.c,.dx-t th.c{display:none}.dx-cm{display:block}.dx-t{font-size:14px}}';

function init(ctx){C=ctx;if(!document.getElementById('dx-css')){var s=document.createElement('style');s.id='dx-css';s.textContent=CSS;document.head.appendChild(s)}}
function rr(){C&&C.render&&C.render()}
function toast(t){C&&C.toast&&C.toast(t)}

async function load(){
  D.loading=1;
  var u=await C.sb.from('debt_uploads').select('*').order('uploaded_at',{ascending:false}).limit(300);
  if(u.error){D.err=u.error.message;D.loading=0;rr();return}
  var ups=u.data||[],rows={};
  if(ups.length){var r=await C.sb.from('debt_rows').select('*').in('upload_id',ups.map(function(x){return x.id})).order('id').range(0,29999);
    if(r.error){D.err=r.error.message;D.loading=0;rr();return}
    (r.data||[]).forEach(function(x){(rows[x.upload_id]=rows[x.upload_id]||[]).push(x)})}
  var p=await C.sb.from('debt_pays').select('*').order('paid_on',{ascending:false}).order('id',{ascending:false}).range(0,19999);
  if(p.error){D.err=p.error.message;D.loading=0;rr();return}
  D.ups=ups;D.rows=rows;D.pays=p.data||[];D.err=null;D.loading=0;rr()}

function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function month1(){return today().slice(0,8)+'01'}
function sgn(d){d=Math.round(d||0);return d?(d>0?'+':'−')+' '+money(Math.abs(d)):''}
function pkey(p){return p.firm+'|'+String(p.name||'').trim()}
function amt(v){return parseInt(String(v==null?'':v).replace(/[^\d]/g,''),10)||0}
// расчёт: долг на конец периода и +/− за период (изменения из файлов и погашения)
function calc(from,to){
  var U=D.ups.slice().sort(function(a,b){return a.as_of<b.as_of?-1:a.as_of>b.as_of?1:(a.uploaded_at<b.uploaded_at?-1:1)});
  var first=D.ups.slice().sort(function(a,b){return a.uploaded_at<b.uploaded_at?-1:1})[0];
  var M={},get=function(k,r){return M[k]||(M[k]={k:k,firm:r.firm,name:String(r.name||'').trim(),code:r.code||null,debt:0,d:0,pays:[]})};
  var last=null;U.forEach(function(u){if(u.as_of<=to)last=u});
  U.forEach(function(u){(D.rows[u.id]||[]).forEach(function(r){var x=get(key(r),r);if(r.code)x.code=r.code;
    if(u===last)x.debt+=r.gone?0:+r.amount;
    if(u!==first&&u.as_of>=from&&u.as_of<=to)x.d+=r.gone?-(+r.prev||0):(+r.amount-(r.prev==null?0:+r.prev))})});
  D.pays.forEach(function(p){var x=get(pkey(p),p);x.pays.push(p);
    if(p.paid_on<=to&&(!last||p.created_at>last.uploaded_at))x.debt-=+p.amount;
    if(p.paid_on>=from&&p.paid_on<=to)x.d-=+p.amount});
  return {list:Object.keys(M).map(function(k){return M[k]}),last:last}}
function debtNow(k){var c=calc('9999',today());var x=c.list.filter(function(y){return y.k===k})[0];return x?x.debt:0}

function seg(items,cur,act){return '<div class="dx-seg">'+items.map(function(i){return '<button class="'+(String(cur)===String(i[0])?'on':'')+'" data-dx="'+act+'" data-v="'+h(i[0])+'">'+i[1]+'</button>'}).join('')+'</div>'}
function firmSeg(){return seg([['','Все фирмы'],['Արեվ','<span data-noi18n>Արեվ</span>'],['Սոլար','<span data-noi18n>Սոլար</span>']],D.firm||'','firm')}
function qIn(){return '<input class="dx-in" data-dxs="q" placeholder="поиск партнёра" value="'+h(D.q||'')+'" style="flex:1 1 180px;max-width:280px">'}
function qOk(x){var q=String(D.q||'').trim().toLowerCase();return (!D.firm||x.firm===D.firm)&&(!q||(String(x.name||'')+' '+(x.code||'')).toLowerCase().indexOf(q)>=0)}
function view(){
  if(!C)return '';
  if(D.err)return '<div class="dx-card"><b class="dx-bad">Раздел не готов: нужно обновление базы.</b> <span class="dx-sub" data-noi18n>'+h(D.err)+'</span></div>';
  if(!D.ups){if(!D.loading)setTimeout(load,0);return '<div class="dx-card dx-mut">Загрузка…</div>'}
  if(D.chk)return check();
  if(D.hist)return history();
  if(!D.ups.length)return '<div class="dx-card"><div class="dx-top"><b>Долгов пока нет</b>'+head()+'</div><p class="dx-note">Загрузите файл «Գործընկերների մնացորդներ».</p></div>';
  var c=calc('9999',today()),L=c.list.filter(function(x){return x.debt>0.5&&(!D.firm||x.firm===D.firm)});
  var tot=L.reduce(function(a,x){return a+x.debt},0);
  L=L.filter(qOk).sort(function(a,b){return b.debt-a.debt||a.name.localeCompare(b.name)});
  var s='<div class="dx-card"><div class="dx-top"><div class="dx-tot"><span>Всего должны</span><b class="big" data-noi18n>'+money(tot)+'</b></div><div class="dx-flt" style="margin:0"><button class="dx-btn ghost" data-dx="hist" data-v="1">История</button>'+head()+'</div></div>';
  s+='<div class="dx-flt">'+firmSeg()+qIn()+'</div>';
  s+='<table class="dx-t"><thead><tr><th>Партнёр</th><th class="n">Долг</th></tr></thead><tbody>'+
   (L.length?L.map(function(x){var op=D.open===x.k;
     return '<tr><td><button class="dx-lnk" data-dx="open" data-v="'+h(x.k)+'">'+chip(x.firm)+'<span class="dx-nm" data-noi18n>'+h(x.name)+'</span>'+(x.code?' <span class="dx-sub" data-noi18n>'+h(x.code)+'</span>':'')+'</button></td><td class="n"><b data-noi18n>'+money(x.debt)+'</b></td></tr>'+
       (op?'<tr><td colspan="2" class="dx-open">'+openRow(x)+'</td></tr>':'')}).join(''):'<tr><td colspan="2" class="dx-mut">Ничего не найдено</td></tr>')+'</tbody></table>';
  s+='<p class="dx-note">'+(c.last?'Файл на <span data-noi18n>'+ddate(c.last.as_of)+'</span>. ':'')+(C.canPay?'Нажмите на партнёра, чтобы погасить долг.':'Нажмите на партнёра, чтобы увидеть погашения.')+'</p></div>';
  return s}
function payRow(p,withName){
  if(D.edit===p.id){var e=D.e||{};return '<div class="dx-flt" style="margin:4px 0"><input class="dx-in" data-dxe="a" inputmode="numeric" value="'+h(e.a!=null?e.a:Math.round(p.amount))+'" style="width:150px"><input class="dx-in" type="date" data-dxe="dt" value="'+h(e.dt||p.paid_on)+'"><input class="dx-in" data-dxe="n" placeholder="примечание" value="'+h(e.n!=null?e.n:(p.note||''))+'" style="flex:1 1 160px"><button class="dx-btn sm" data-dx="esave" data-v="'+p.id+'">Сохранить</button><button class="dx-btn bad sm" data-dx="edel" data-v="'+p.id+'">Удалить</button><button class="dx-btn ghost sm" data-dx="edit" data-v="">Отмена</button></div>'}
  return '<div class="dx-pay"><span data-noi18n>'+ddate(p.paid_on)+'</span>'+(withName?'<span>'+chip(p.firm)+'<span class="dx-nm" data-noi18n>'+h(p.name)+'</span></span>':'')+'<b data-noi18n>'+money(p.amount)+'</b><span class="dx-sub" data-noi18n>'+h(p.by_name||'')+(p.note?' · '+h(p.note):'')+'</span>'+(p.edited_at?'<span class="dx-sub">исправлено</span>':'')+(C.canPay?'<button class="dx-btn ghost sm" data-dx="edit" data-v="'+p.id+'">✏️ Исправить</button>':'')+'</div>'}
function openRow(x){var s='',f=D.f||{};
  if(C.canPay)s+='<div class="dx-flt" style="margin:4px 0 8px"><input class="dx-in" data-dxf="a" inputmode="numeric" placeholder="сумма, ֏" value="'+h(f.a||'')+'" style="width:150px"><input class="dx-in" type="date" data-dxf="dt" value="'+h(f.dt||today())+'"><input class="dx-in" data-dxf="n" placeholder="примечание (не обязательно)" value="'+h(f.n||'')+'" style="flex:1 1 160px"><button class="dx-btn" data-dx="pay" data-v="'+h(x.k)+'"'+(D.busy?' disabled':'')+'>Погасить</button></div>';
  if(!x.pays.length)return s+'<div class="dx-sub">Погашений пока нет.</div>';
  return s+'<div class="dx-sub" style="margin-bottom:4px">Погашения</div>'+x.pays.map(function(p){return payRow(p,false)}).join('')}
function history(){
  var from=D.from||month1(),to=D.to||today();
  var P=D.pays.filter(function(p){return p.paid_on>=from&&p.paid_on<=to&&qOk(p)}),tot=P.reduce(function(a,p){return a+(+p.amount)},0);
  var s='<div class="dx-card"><div class="dx-top"><div class="dx-tot"><span>Погашено за период</span><b class="big" data-noi18n>'+money(tot)+'</b></div><button class="dx-btn ghost" data-dx="hist" data-v="">← К долгам</button></div>'+
   '<div class="dx-flt"><span class="dx-sub">Период</span><input class="dx-in" type="date" data-dxs="from" value="'+h(from)+'"><span>—</span><input class="dx-in" type="date" data-dxs="to" value="'+h(to)+'">'+firmSeg()+qIn()+'</div>'+
   (P.length?P.map(function(p){return payRow(p,true)}).join(''):'<div class="dx-mut" style="padding:10px 0">За этот период погашений нет.</div>')+'</div>';
  s+='<div class="dx-card"><b>Загруженные файлы</b>'+D.ups.map(function(u){return '<div class="dx-pay"><span data-noi18n>'+ddate(u.as_of)+'</span><span class="dx-sub" data-noi18n>'+h(u.by_name||'')+' · '+dtime(u.uploaded_at)+'</span>'+(D.del===u.id?'<button class="dx-btn bad sm" data-dx="delok" data-v="'+h(u.id)+'">Удалить</button><button class="dx-btn ghost sm" data-dx="del" data-v="">Нет</button>':'<button class="dx-btn ghost sm" data-dx="del" data-v="'+h(u.id)+'">Удалить файл</button>')+'</div>'}).join('')+'</div>';
  return s}
function head(){return '<input id="dx-file" type="file" accept=".xlsx,.xls" style="display:none"><button class="dx-btn ghost" data-dx="pick"'+(D.busy?' disabled':'')+'>⬆ Загрузить новый файл</button>'}

// ---- чтение файла ----
function lib(){return window.XLSX?Promise.resolve():new Promise(function(ok,no){var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';s.onload=ok;s.onerror=function(){no(new Error('Не удалось загрузить модуль чтения Excel. Проверьте интернет.'))};document.head.appendChild(s)})}
function num(v){if(v==null||v==='')return 0;if(typeof v==='number')return v;var n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isNaN(n)?0:n}
function pdate(t){var m=String(t||'').match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);if(!m)return '';var y=+m[3];if(y<100)y+=2000;return y+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2)}
async function read(file){
  await lib();var wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
  var out={file:file.name,as_of:'',sheets:[],rows:[]};
  wb.SheetNames.forEach(function(sn){var A=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:null});
    var hi=-1;for(var i=0;i<Math.min(A.length,15);i++){var r=A[i]||[];if(!out.as_of)r.forEach(function(c){var d=pdate(c);if(d&&!out.as_of)out.as_of=d});if(r.some(function(c){return String(c||'').trim()==='Անվանում'})){hi=i;break}}
    if(hi<0)return;var H=A[hi].map(function(c){return String(c||'').trim()});
    var ci=function(re,def){var j=H.findIndex(function(c){return re.test(c)});return j>=0?j:def};
    var cC=ci(/^Գործընկեր$/,0),cN=ci(/Անվանում/,1),cA=ci(/Կրեդիտ|դրամով/,2);
    var sh={name:String(sn).trim(),n:0,sum:0,fileTotal:null};
    for(var j=hi+1;j<A.length;j++){var r=A[j]||[];var a0=String(r[cC]==null?'':r[cC]).trim(),nm=String(r[cN]==null?'':r[cN]).trim();
      if(/^Ընդամենը/.test(a0)||/^Ընդամենը/.test(nm)){var t=r[cA];sh.fileTotal=typeof t==='number'?t:null;break}
      if(!nm)continue;var am=num(r[cA]);out.rows.push({firm:sh.name,code:a0||null,name:nm,amount:am});sh.n++;sh.sum+=am}
    out.sheets.push(sh)});
  if(!out.rows.length)throw new Error('В файле не нашлось таблицы партнёров: нужна строка заголовков с колонкой «Անվանում».');
  return out}
function check(){var c=D.chk,asof=D.asof||c.as_of,U=D.ups,same=U.filter(function(u){return u.as_of===asof})[0];
  var tot=c.rows.reduce(function(a,r){return a+r.amount},0);
  return '<div class="dx-card"><b style="font-size:18px">Проверка нового файла</b><div class="dx-sub" style="margin:2px 0 12px"><span data-noi18n>'+h(c.file)+'</span> · сохранится только после подтверждения</div>'+
   '<div class="dx-flt" style="margin-top:0"><span>Остатки на дату</span><input class="dx-in" type="date" data-dxs="asof" value="'+h(asof)+'"></div>'+
   (c.as_of?'':'<p class="dx-note dx-warn">В файле дата не нашлась — укажите её.</p>')+
   '<table class="dx-t"><tbody>'+c.sheets.map(function(sh){var ok=sh.fileTotal==null||Math.abs(sh.fileTotal-sh.sum)<1;return '<tr><td>'+chip(sh.name)+'<span class="dx-sub">партнёров: <span data-noi18n>'+sh.n+'</span></span></td><td class="n"><b data-noi18n>'+money(sh.sum)+'</b></td><td class="n w">'+(sh.fileTotal==null?'':ok?'<span class="dx-ok">✓ сходится с «Итого»</span>':'<span class="dx-bad">не сходится с «Итого»: <span data-noi18n>'+money(sh.fileTotal)+'</span></span>')+'</td></tr>'}).join('')+
   '<tr><td><b>Всего</b></td><td class="n"><b data-noi18n>'+money(tot)+'</b></td><td></td></tr></tbody></table>'+
   (same?'<p class="dx-note dx-warn">Файл на эту дату уже загружен — он будет заменён этим.</p>':'')+
   (U.length?'<p class="dx-note">Изменения посчитаются от цифр, которые сейчас в программе.</p>':'')+
   '<div class="dx-flt"><button class="dx-btn" data-dx="save"'+(D.busy?' disabled':'')+'>✓ Подтвердить и сохранить</button><button class="dx-btn ghost" data-dx="cancel">Отмена</button></div></div>'}

async function call(fn,args,ok){if(D.busy)return;D.busy=1;rr();try{var r=await C.sb.rpc(fn,args);var e=err(r);if(e){toast(e);return}if(ok)ok(r.data);await load()}catch(x){toast('Ошибка: '+(x&&x.message||x))}finally{D.busy=0;rr()}}
var ACT={
  pick:function(){var f=document.getElementById('dx-file');if(f)f.click()},
  cancel:function(){D.chk=null;D.asof='';rr()},
  hist:function(v){D.hist=!!v;D.edit=null;D.del=null;rr();window.scrollTo(0,0)},
  firm:function(v){D.firm=v;rr()},
  del:function(v){D.del=v||null;rr()},
  delok:function(v){call('debt_upload_delete',{p_id:v},function(){D.del=null;toast('Файл удалён')})},
  open:function(v){D.open=D.open===v?null:v;D.f={};D.edit=null;rr()},
  edit:function(v){D.edit=v?+v:null;D.e={};rr()},
  pay:function(k){var f=D.f||{},a=amt(f.a);if(!a){toast('Впишите сумму');return}
    var dn=debtNow(k);if(a>dn+0.5){toast('Сумма больше долга: '+money(dn));return}
    var p=k.split('|');call('debt_pay',{p_firm:p[0],p_name:p.slice(1).join('|'),p_amount:a,p_date:f.dt||today(),p_note:f.n||null},function(){D.f={};toast('Погашение сохранено')})},
  esave:function(id){var o=D.pays.filter(function(p){return p.id===+id})[0];if(!o)return;var e=D.e||{},a=e.a!=null?amt(e.a):Math.round(o.amount);
    if(!a){toast('Впишите сумму');return}var dn=debtNow(pkey(o))+(+o.amount);if(a>dn+0.5){toast('Сумма больше долга: '+money(dn));return}
    call('debt_pay_edit',{p_id:+id,p_amount:a,p_date:e.dt||o.paid_on,p_note:e.n!=null?e.n:(o.note||null)},function(){D.edit=null;D.e={};toast('Исправлено')})},
  edel:function(id){if(D.delp!==id){D.delp=id;toast('Нажмите «Удалить» ещё раз');return}D.delp=null;call('debt_pay_edit',{p_id:+id,p_amount:0,p_date:null,p_note:null},function(){D.edit=null;toast('Запись удалена')})},
  save:async function(){var c=D.chk,asof=D.asof||c.as_of;if(!asof){toast('Укажите дату остатков');return}
    call('debt_upload',{p_as_of:asof,p_file:c.file,p_rows:c.rows},function(){D.chk=null;D.asof='';toast('Файл сохранён')})}
};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dx]');if(!b)return;e.preventDefault();var f=ACT[b.dataset.dx];if(f)f(b.dataset.v)});
function keep(t){D.f=D.f||{};D.e=D.e||{};if(t.dataset.dxf)D.f[t.dataset.dxf]=t.value;if(t.dataset.dxe)D.e[t.dataset.dxe]=t.value}
document.addEventListener('change',async function(e){var t=e.target;if(!t||!t.dataset)return;
  if(t.id==='dx-file'){var fl=t.files&&t.files[0];t.value='';if(!fl)return;try{toast('Читаю файл…');D.chk=await read(fl);D.asof='';rr();window.scrollTo(0,0)}catch(x){toast((x&&x.message)||String(x))}return}
  keep(t);var k=t.dataset.dxs;if(k==='from'||k==='to'){D[k]=t.value;rr()}else if(k==='asof'){D.asof=t.value;rr()}});
document.addEventListener('input',function(e){var t=e.target;if(!t||!t.dataset)return;keep(t);if(t.dataset.dxs==='q'){D.q=t.value;var p=t.selectionStart;rr();var n=document.querySelector('[data-dxs="q"]');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(_){}}}});
window.ArevDebts={init:init,view:view,load:load,reset:function(){D={}}};
})();
