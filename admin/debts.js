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
function err(r){if(r&&r.error)return r.error.message||String(r.error);var d=r&&r.data;if(d&&d.error){return {FORBIDDEN:'Нет доступа',BAD_DATE:'Неверная дата',EMPTY:'Файл пустой',NOT_FOUND:'Не найдено'}[d.error]||d.error}return ''}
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
'.dx-t td.n{text-align:right;white-space:nowrap}.dx-t tr.gone td{opacity:.75}'+
'.dx-nm{font-weight:700;overflow-wrap:anywhere}.dx-sub{font-size:12px;opacity:.65}'+
'.dx-chip{display:inline-block;font-size:11px;font-weight:800;border-radius:9px;padding:2px 7px;margin-right:6px;background:rgba(127,140,135,.18);vertical-align:1px}.dx-chip.dx-ae{background:#fdf1d8;color:#6b4300}.dx-chip.dx-so{background:#dbe9f7;color:#1d4d7a}'+
'.dx-up{color:#b3261e;font-weight:800}.dx-dn{color:#22703f;font-weight:800}.dx-new{color:#8a5200;font-weight:800}.dx-mut{opacity:.6}'+
'.dx-note{font-size:12px;opacity:.7;margin:10px 0 0}.dx-warn{color:#8a5200}.dx-bad{color:#b3261e;font-weight:700}.dx-ok{color:#22703f;font-weight:700}'+
'select.dx-in{width:auto;max-width:100%}.dx-t td.w{white-space:normal;text-align:right}.dx-cm{display:none;font-size:13px;margin-top:2px}'+
'[data-theme=dark] .dx-card{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.1);box-shadow:none;color:#e4ebe8}'+
'[data-theme=dark] .dx-in{background:rgba(255,255,255,.08);color:#e4ebe8;border-color:rgba(255,255,255,.18)}[data-theme=dark] .dx-in option{color:#10302a}'+
'[data-theme=dark] .dx-seg button.on{background:#e9a11b;color:#2e1f00}[data-theme=dark] .dx-btn{background:#e9a11b;border-color:#e9a11b;color:#2e1f00}[data-theme=dark] .dx-btn.ghost{background:transparent;color:inherit;border-color:rgba(255,255,255,.3)}'+
'[data-theme=dark] .dx-up{color:#ff8a80}[data-theme=dark] .dx-dn,[data-theme=dark] .dx-ok{color:#7fd8a0}[data-theme=dark] .dx-new,[data-theme=dark] .dx-warn{color:#f5c26b}'+
'@media (max-width:640px){.dx-t td.c{display:none}.dx-cm{display:block}.dx-t{font-size:14px}}';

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
  D.ups=ups;D.rows=rows;D.err=null;D.loading=0;
  if(!D.sel||!ups.some(function(x){return x.id===D.sel}))D.sel=ups[0]?ups[0].id:null;
  rr()}

// строки выбранного файла, сведённые по партнёру
function list(up){var m={};(D.rows[up.id]||[]).forEach(function(r){var k=key(r),x=m[k];
  if(!x)x=m[k]={k:k,firm:r.firm,code:r.code,name:String(r.name||'').trim(),amount:0,prev:null,gone:true};
  x.amount+=+r.amount||0;if(r.prev!=null)x.prev=(x.prev||0)+(+r.prev);if(!r.gone)x.gone=false});
  return Object.keys(m).map(function(k){var x=m[k];x.d=x.prev==null?null:Math.round(x.amount-x.prev);return x})}
function chg(x,first){
  if(x.gone)return '<span class="dx-dn">закрыт</span><div class="dx-sub">было <span data-noi18n>'+money(x.prev)+'</span></div>';
  if(x.prev==null)return first?'':'<span class="dx-new">новый</span>';
  if(!x.d)return '<span class="dx-mut">—</span>';
  return '<span class="'+(x.d>0?'dx-up':'dx-dn')+'" data-noi18n>'+(x.d>0?'+ ':'− ')+money(Math.abs(x.d))+'</span>'}
function seg(items,cur,act){return '<div class="dx-seg">'+items.map(function(i){return '<button class="'+(String(cur)===String(i[0])?'on':'')+'" data-dx="'+act+'" data-v="'+h(i[0])+'">'+i[1]+'</button>'}).join('')+'</div>'}
function head(){return '<input id="dx-file" type="file" accept=".xlsx,.xls" style="display:none"><button class="dx-btn" data-dx="pick"'+(D.busy?' disabled':'')+'>⬆ Загрузить новый файл</button>'}

function view(){
  if(!C)return '';
  if(D.err)return '<div class="dx-card"><b class="dx-bad">Раздел не готов: нужно обновление базы.</b> <span class="dx-sub" data-noi18n>'+h(D.err)+'</span></div>';
  if(!D.ups){if(!D.loading)setTimeout(load,0);return '<div class="dx-card dx-mut">Загрузка…</div>'}
  if(D.chk)return check();
  var U=D.ups;
  if(!U.length)return '<div class="dx-card"><div class="dx-top"><b>Долгов пока нет</b>'+head()+'</div><p class="dx-note">Загрузите файл «Գործընկերների մնացորդներ». При каждом следующем файле здесь будет видно, у кого долг вырос, а у кого уменьшился.</p></div>';
  var up=U.filter(function(x){return x.id===D.sel})[0]||U[0],ix=U.indexOf(up),first=ix===U.length-1;
  var all=list(up),live=all.filter(function(x){return !x.gone&&x.amount>0.5});
  var F=function(x){return !D.firm||x.firm===D.firm};
  var inF=all.filter(F),q=String(D.q||'').trim().toLowerCase();
  var tot=live.filter(F).reduce(function(a,x){return a+x.amount},0);
  var dtot=inF.reduce(function(a,x){return a+(x.prev==null?(first?0:x.amount):x.amount-x.prev)},0);
  var byF=function(f){return live.filter(function(x){return x.firm===f}).reduce(function(a,x){return a+x.amount},0)};
  var nUp=inF.filter(function(x){return !x.gone&&(x.d>0||(x.prev==null&&!first&&x.amount>0.5))}).length,nDn=inF.filter(function(x){return x.gone||x.d<0}).length;
  var c=D.chg||'';
  var L=inF.filter(function(x){
    if(q&&(x.name+' '+(x.code||'')).toLowerCase().indexOf(q)<0)return false;
    if(c==='up')return !x.gone&&(x.d>0||(x.prev==null&&!first&&x.amount>0.5));
    if(c==='dn')return x.gone||x.d<0;
    return !x.gone&&x.amount>0.5});
  L.sort(c?function(a,b){return Math.abs(b.gone?b.prev:(b.d==null?b.amount:b.d))-Math.abs(a.gone?a.prev:(a.d==null?a.amount:a.d))}:function(a,b){return b.amount-a.amount});
  var s='<div class="dx-card"><div class="dx-top"><div class="dx-tot"><span>Всего должны'+(D.firm?' · '+chip(D.firm):'')+'</span><b class="big" data-noi18n>'+money(tot)+'</b>'+
    (first?'':'<span class="'+(Math.round(dtot)>0?'dx-up':Math.round(dtot)<0?'dx-dn':'dx-mut')+'" data-noi18n>'+(Math.round(dtot)>0?'+ ':Math.round(dtot)<0?'− ':'')+money(Math.abs(dtot))+'</span>')+
    (D.firm?'':'<span class="dx-sub">'+chip('Արեվ')+'<span data-noi18n>'+money(byF('Արեվ'))+'</span> &nbsp; '+chip('Սոլար')+'<span data-noi18n>'+money(byF('Սոլար'))+'</span></span>')+'</div>'+head()+'</div>';
  s+='<div class="dx-flt"><select class="dx-in" data-dxs="sel">'+U.map(function(u,i){return '<option value="'+h(u.id)+'"'+(u.id===up.id?' selected':'')+' data-noi18n>'+ddate(u.as_of)+(i===0?' ✓':'')+'</option>'}).join('')+'</select>'+
    seg([['','Все фирмы'],['Արեվ','<span data-noi18n>Արեվ</span>'],['Սոլար','<span data-noi18n>Սոլար</span>']],D.firm||'','firm')+
    (first?'':seg([['','Все'],['up','▲ Выросли · <span data-noi18n>'+nUp+'</span>'],['dn','▼ Уменьшились · <span data-noi18n>'+nDn+'</span>']],c,'chg'))+
    '<input class="dx-in" data-dxs="q" placeholder="поиск партнёра" value="'+h(D.q||'')+'" style="flex:1 1 180px;max-width:260px"></div>';
  s+='<table class="dx-t"><tbody>'+(L.length?L.map(function(x){return '<tr class="'+(x.gone?'gone':'')+'"><td>'+chip(x.firm)+'<span class="dx-nm" data-noi18n>'+h(x.name)+'</span>'+(x.code?' <span class="dx-sub" data-noi18n>'+h(x.code)+'</span>':'')+'</td><td class="n"><b data-noi18n>'+(x.gone?'0 ֏':money(x.amount))+'</b><div class="dx-cm">'+chg(x,first)+'</div></td><td class="n c">'+chg(x,first)+'</td></tr>'}).join(''):'<tr><td class="dx-mut">Ничего не найдено</td></tr>')+'</tbody></table>';
  var prevUp=U[ix+1];
  s+='<p class="dx-note">Остатки на <span data-noi18n>'+ddate(up.as_of)+'</span> · загрузил(а) <span data-noi18n>'+h(up.by_name||'')+' '+dtime(up.uploaded_at)+'</span>'+
    (prevUp?' · изменения — по сравнению с тем, что было в программе при загрузке (файл на <span data-noi18n>'+ddate(prevUp.as_of)+'</span>)':' · это первый файл, сравнивать не с чем')+
    ' · '+(D.del===up.id?'<span class="dx-bad">Удалить этот файл?</span> <button class="dx-btn bad sm" data-dx="delok" data-v="'+h(up.id)+'">Удалить</button> <button class="dx-btn ghost sm" data-dx="del" data-v="">Нет</button>':'<button class="dx-btn ghost sm" data-dx="del" data-v="'+h(up.id)+'">Удалить файл</button>')+'</p></div>';
  return s}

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

var ACT={
  firm:function(v){D.firm=v;rr()},
  chg:function(v){D.chg=v;rr()},
  pick:function(){var f=document.getElementById('dx-file');if(f)f.click()},
  cancel:function(){D.chk=null;D.asof='';rr()},
  del:function(v){D.del=v||null;rr()},
  delok:async function(v){if(D.busy)return;D.busy=1;try{var r=await C.sb.rpc('debt_upload_delete',{p_id:v});var e=err(r);if(e){toast(e);return}D.del=null;D.sel=null;toast('Файл удалён');await load()}finally{D.busy=0;rr()}},
  save:async function(){if(D.busy)return;var c=D.chk,asof=D.asof||c.as_of;if(!asof){toast('Укажите дату остатков');return}
    D.busy=1;rr();try{var r=await C.sb.rpc('debt_upload',{p_as_of:asof,p_file:c.file,p_rows:c.rows});var e=err(r);if(e){toast(e);return}
      D.chk=null;D.asof='';D.sel=null;D.chg='';toast('Файл сохранён');await load()}catch(x){toast('Ошибка: '+(x&&x.message||x))}finally{D.busy=0;rr()}}
};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dx]');if(!b)return;e.preventDefault();var f=ACT[b.dataset.dx];if(f)f(b.dataset.v)});
document.addEventListener('change',async function(e){var t=e.target;if(!t)return;
  if(t.id==='dx-file'){var fl=t.files&&t.files[0];t.value='';if(!fl)return;try{toast('Читаю файл…');D.chk=await read(fl);D.asof='';rr();window.scrollTo(0,0)}catch(x){toast((x&&x.message)||String(x))}return}
  var k=t.dataset&&t.dataset.dxs;if(k==='sel'){D.sel=t.value;D.del=null;rr()}else if(k==='asof'){D.asof=t.value;rr()}});
document.addEventListener('input',function(e){var t=e.target;if(t&&t.dataset&&t.dataset.dxs==='q'){D.q=t.value;var p=t.selectionStart;rr();var n=document.querySelector('[data-dxs="q"]');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(_){}}}});
window.ArevDebts={init:init,view:view,load:load,reset:function(){D={}}};
})();
