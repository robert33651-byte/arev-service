#!/usr/bin/env python3
# Одна самостоятельная страница новой админки на выдуманных данных (для показа, без базы)
import os,re,base64,sys
H=os.path.dirname(os.path.abspath(__file__)); A=os.path.abspath(H+'/../../../admin'); rd=lambda p:open(p,encoding='utf-8').read()
b=lambda p,t:f'data:image/{t};base64,'+base64.b64encode(open(p,'rb').read()).decode()
s=rd(A+'/v3/index.html')
s=re.sub(r'<script src="[^"]*supabase\.js"></script>',lambda m:'<script>window.confirm=()=>true;window.prompt=()=>"";\n'+(rd(H+'/stages17.js') if len(sys.argv)>2 else '')+rd(H+'/fake.js')+'</script>',s,1)
s=s.replace('<script src="../config.js"></script>','').replace('<script src="../datefmt.js"></script>','<script>'+rd(A+'/datefmt.js')+'</script>')
ic={f[:-5]:b(A+'/v3/i3/'+f,'webp') for f in os.listdir(A+'/v3/i3')}
s=s.replace('url(i3/${n}.webp)','url(${I3D[n]})').replace("const I3={cash:","const I3D="+repr(ic)+";\nconst I3={cash:",1)
a='A.dxo=()=>{';assert s.count(a)==1;s=s.replace(a,a+"return toast('Ցուցադրական տվյալներ․ այս էջը կբացվի իրական կայքում');").replace('href="../v2/"','href="#" onclick="return false"').replace('href="debts.html"','href="#" onclick="return false"')
for f in ('firm-ae','firm-eb','arev-energy'): s=s.replace(f'../icons/{f}.png',b(A+f'/icons/{f}.png','png'))
s=s.replace('<link rel="icon" href="../icons/icon-192.png">','').replace('(function(){if(location.protocol===\'file:\')return;let base','(function(){return;let base')
assert '../' not in re.sub(r'data:[^)"\']+','',s) or print('остались пути:',set(re.findall(r'\.\./[\w./-]+',s)))
a="${ic('check')}Որոշումներն ուղարկվում են</button>"; assert s.count(a)==1; s=s.replace(a,"${ic('eye')}Ցուցադրական էջ, ոչինչ չի ուղարկվում</button>") # чтобы не приняли за рабочую
if len(sys.argv)>2: s=s.replace('</body>','<script>(function f(n){try{if(R.d&&R.d.places){go({n:"obj",id:"p0",ot:"stg",sx:2});return}}catch(e){}if(n)setTimeout(()=>f(n-1),150)})(60)</script></body>',1)
open(sys.argv[1],'w',encoding='utf-8').write(s); print(len(s)//1024,'КБ')
