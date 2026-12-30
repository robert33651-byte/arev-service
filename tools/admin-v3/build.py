#!/usr/bin/env python3
# Собирает admin/v3 из admin/v2: движок (загрузка, расчёты, действия, экраны) берётся как есть, меняется оболочка.
# Правки движка делаются в admin/v2, потом запускается этот файл. Каждая замена обязана найтись ровно нужное число раз.
import os,re,io
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(os.path.dirname(H)); A=ROOT+'/admin'; OUT=A+'/v3'
rd=lambda p:open(p,encoding='utf-8').read()
s=rd(A+'/v2/index.html')
def rep(a,b,n=1):
    global s
    c=s.count(a)
    if c!=n: raise SystemExit(f'замена: ожидалось {n}, найдено {c}: {a[:90]}')
    s=s.replace(a,b)
rep('<title>Arev Service · ադմին</title>','<title>Arev Service · նոր ադմին</title>')
i=s.index('</style>')+8; s=s[:i]+'\n<style id="v3css">\n'+rd(H+'/shell.css')+'</style>'+s[i:]
k='<script>\nconst DAY=864e5'
assert s.count(k)==1; j=s.index(k)
s=s[:j]+'<script>\n'+rd(H+'/guard.js')+'</script>\n'+s[j:]
# незагрузившиеся деньги не равны нулю
rep(' const bad=q.slice(0,6).find(','V3.begin();V3.all(q);\n const bad=q.slice(0,6).find(')
rep('D.visits=vv.data||[];','vv.data=V3.one("place_visits",vv).data;hh.data=V3.one("place_cash_hand",hh).data;D.visits=vv.data||[];')
rep('const r=await q;if(r.error)return out;out=out.concat','const r=await q;if(r.error){V3.part(table);return out}out=out.concat')
rep(" R.d=D;R.at=now;render();"," V3.end();R.d=D;R.at=now;render();")
rep("const r=await sb.from('debt_rows').select('*').eq('upload_id',last.id).order('id').range(0,9999);","const r=V3.one('debt_rows',await pages(()=>sb.from('debt_rows').select('*').eq('upload_id',last.id).order('id')));")
rep("sb.from('debt_pays').select('*').order('paid_on',{ascending:false}).range(0,19999)","pages(()=>sb.from('debt_pays').select('*').order('paid_on',{ascending:false}).order('id'))")
rep("const fm=n=>","const fm=n=>n!==n?'—':")
rep("const sg=n=>(","const sg=n=>n!==n?'—':(")
rep("delete R.form.ldnt;tact(()=>sb.rpc('lead_note',{p_id:id,p_text:v||null,p_photos:[{path,name:f.name}]}),'Ուղարկված է')","tact(()=>sb.rpc('lead_note',{p_id:id,p_text:v||null,p_photos:[{path,name:f.name}]}),'Ուղարկված է').then(k=>{if(k)clr3('ldnt')})")
rep('const ico=(','let ico=(')
# карта объектов показывает то же, что список слева
rep("p.lat!=null&&(fok(p)||!p.firm)&&((R.mapf||'all')==='all'","p.lat!=null&&(fok(p)||!p.firm||R.view.n==='person')&&((R.mapf||'all')==='all'")
rep("((R.mapf||'all')==='all'||((R.mapf==='fin')===!!p.stage_done))","((R.mapf||'all')==='all'||((R.mapf==='fin')===!!p.stage_done))&&(!R.mapOk||R.mapOk(p))")
rep('const V={today:vToday,','const V={dec:vDec,more:vMore,today:vToday,')
# идущие объекты на карте пульсируют, законченные спокойные и лежат под ними (запись 834)
rep("{icon:pin(c,fin?'✓':'●'),title:pfull(p)}","{icon:pin(c+(fin||p.dir_own?'':' lv33'),fin?'✓':'●'),title:pfull(p),zIndexOffset:fin?-900:0}")
# касса: ещё и последние 30 дней (раньше был отдельный список на главной денег)
rep("from=per==='today'?d0(Date.now()):per==='month'?m0():d0(Date.now())-6*864e5;\n const all=D.cash.concat","from=per==='today'?d0(Date.now()):per==='month'?m0():per==='d30'?Date.now()-30*864e5:d0(Date.now())-6*864e5;\n const all=D.cash.concat")
rep("[['today','Այսօր'],['week','7 օր'],['month','Այս ամիս']].map(([k,t])=>`<button class=\"${per===k?'on':''}\" data-act=\"dper\"","[['today','Այսօր'],['week','7 օր'],['month','Այս ամիս'],['d30','30 օր']].map(([k,t])=>`<button class=\"${per===k?'on':''}\" data-act=\"dper\"")
# имена в вопросах — в падеже, а не через дефис («Վիգենին», не «Վիգեն-ին»)
rep("'Նշանակե՞լ '+m.name+'-ին գանձապահ","'Նշանակե՞լ '+hyN(m.name,'dat')+' գանձապահ")
rep("'Հանե՞լ '+m.name+'-ից գանձապահի","'Հանե՞լ '+hyN(m.name,'abl')+' գանձապահի")
rep("'Տեղափոխե՞լ '+m.name+'-ին արխիվ","'Տեղափոխե՞լ '+hyN(m.name,'dat')+' արխիվ")
rep("'ԱՄԲՈՂՋՈՒԹՅԱՄԲ ՋՆՋԵԼ '+m.name+'-ին։","'ԱՄԲՈՂՋՈՒԹՅԱՄԲ ՋՆՋԵԼ '+hyN(m.name,'dat')+'։")
rep("`Մերժե՞լ հայտը · ${r.requester_name||''} · ${fm(r.amount_asked)}`","`Մերժե՞լ ${whoR3(r,'gen')} հայտը՝ ${fm(r.amount_asked)}`")
rep("'Ընդունե՞լ '+fm(h.amount)+' · '+(h.staff_name||'')","'Ընդունե՞լ '+(h.staff_name?hyN(n1(h.staff_name),'abl')+' ':'')+fm(h.amount)")
# настройки: сохраняется только открытый раздел, после сохранения остаёмся на месте
rep("sb.from('config').update(p).eq('id',1),'Կարգավորումները պահպանված են'))go({n:'today'})}","sb.from('config').update(cfp3(p)).eq('id',1),'Կարգավորումները պահպանված են'))CFOK3=true}")
# оболочка ставится до запуска движка: иначе вход может успеть отработать на старых экранах
rep('render();sb.auth.getSession().then(',rd(H+'/shell.js')+rd(H+'/stages.js')+rd(H+'/screens.js')+rd(H+'/plan.js')+rd(H+'/feed.js')+rd(H+'/team.js')+rd(H+'/money.js')+rd(H+'/more.js')+'render();sb.auth.getSession().then(')
os.makedirs(OUT+'/i3',exist_ok=True)
open(OUT+'/index.html','w',encoding='utf-8').write(s)
# страница файлов партнёров — та же, с режимом просмотра
s=rd(A+'/v2/debts.html')
rep('<script src="../hy.js"></script>','<script>\n'+rd(H+'/guard.js')+'</script>\n<script src="../hy.js"></script>')
rep("window.ArevDebts.init({sb:sb,","if(!V3.live){var n=document.createElement('p');n.textContent='Միայն դիտում․ ֆայլ բեռնել և գումար փոխել հնարավոր չէ։';n.style.cssText='margin:0 0 12px;padding:12px 18px;border-radius:18px;background:#fdf1d8;color:#6b4300;font-weight:700';box.parentNode.insertBefore(n,box)}\n window.ArevDebts.init({sb:sb,")
# открыта внутри админки (?in=1): без своей шапки, действия продлевают вход админки, Esc закрывает окно
rep("(function(){\nvar CFG=","var DXIN=/[?&]in=1/.test(location.search)&&window.parent!==window;\nif(DXIN){document.documentElement.className='in';var dxp=function(m){window.parent.postMessage('arev-dx:'+m,location.protocol==='file:'?'*':location.origin)};['pointerdown','keydown','wheel'].forEach(function(n){addEventListener(n,function(e){dxp(e.key==='Escape'&&!/^(INPUT|SELECT)$/.test(e.target.tagName)?'close':'act')},{passive:true})})}\n(function(){\nvar CFG=")
rep("if(ev==='SIGNED_OUT')location.href='./'","if(ev==='SIGNED_OUT'){if(DXIN)dxp('out');else location.href='./'}")
rep("</style>",".in body{background:none}.in main{max-width:none;padding:4px 16px 24px}.in main>header{display:none}\n</style>")
rep('<a href="./">','<a href="./" target="_top">',2)
open(OUT+'/debts.html','w',encoding='utf-8').write(s)
src=ROOT+'/mobile/assets/i3'
for f in sorted(os.listdir(src)):
    o=OUT+'/i3/'+f[:-4]+'.webp'
    if f.endswith('.png') and not os.path.exists(o):
        im=Image.open(src+'/'+f).convert('RGBA'); im.thumbnail((128,128)); im.save(o,'WEBP',quality=84)
# стикеры ленты объекта — те же картинки, что в приложении
src=ROOT+'/mobile/assets/stickers'
for f in sorted(os.listdir(src)):
    o=OUT+'/i3/st_'+f[:-4]+'.webp'
    if f.endswith('.png') and not os.path.exists(o):
        im=Image.open(src+'/'+f).convert('RGBA'); im.thumbnail((260,260)); im.save(o,'WEBP',quality=86)
print('admin/v3 собрана:',os.path.getsize(OUT+'/index.html')//1024,'КБ')
