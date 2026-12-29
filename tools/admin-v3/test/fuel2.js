// Экран «Վառելիք»: справа счёт на сейчас (fuel_bal_all), период только мелкой строкой; порядок — кому должны, сверху.
const T=require('./t.js'),z=ms=>new Promise(r=>setTimeout(r,ms));let BAD=0;const ok=(n,c,x='')=>{if(!c)BAD++;console.log(c?'ок ':'ПЛОХО',n,x)};
(async()=>{const b=await T.launch();for(const v of ['v2','v3'])for(const w of [1568,1000,390]){const p=await T.open(b,v,w,800,{'arev.v3.live':'1'});
 const r=await p.evaluate(async()=>{const F=R.d.staff.filter(m=>m.status==='approved'&&m.kind!=='office');F.forEach((m,i)=>{m.fuel_rate=5000});const f=new Date(Date.now()-20*864e5).toISOString();
  R.d.fbal={[F[0].id]:{from:f,got:22000,km:297,due:13400,left:8600,rate:4500},[F[1].id]:{from:f,got:10000,km:861,due:53400,left:-43400,rate:6200},[F[2].id]:{from:null},[F[3].id]:{from:f,got:5000,km:40,due:0,left:5000,rate:0}};
  go({n:'team',id:'f'});await new Promise(r=>setTimeout(r,600));const L=()=>[...document.querySelectorAll('.li[data-go=person]')].filter(e=>e.querySelector('.fnow,.chip')).map(e=>e.innerText.replace(/\s+/g,' '));const a=L(),k=[...document.querySelectorAll('.kpi b.v')].map(e=>e.innerText);
  document.querySelector('[data-act=fper][data-id=month]').click();await new Promise(r=>setTimeout(r,300));const m=L();document.querySelector('[data-act=fper][data-id=week]').click();await new Promise(r=>setTimeout(r,200));
  return{names:F.map(m=>m.name),a,k,m,ov:document.documentElement.scrollWidth-innerWidth,r1:a.map(x=>x.match(/(պետք է տալ հիմա|պաշար ունի) [\d ]+/)?.[0]),r2:m.map(x=>x.match(/(պետք է տալ հիմա|պաշար ունի) [\d ]+/)?.[0])}});
 ok(`${v} ${w}: первый — кому должны, 43 400`,/43.400/.test(r.a[0])&&r.a[0].includes(r.names[1]),r.a[0]);ok('  сверху 43 400 и 8 600',/43.400/.test(r.k.join())&&/8.600/.test(r.k.join()),r.k.join(' | '));
 ok('  период не меняет счёт справа',JSON.stringify(r.r1)===JSON.stringify(r.r2)&&JSON.stringify(r.a)!==JSON.stringify(r.m));ok('  без ставки и без выдач — словами',r.a.some(x=>/դրույք նշված չէ/.test(x))&&r.a.some(x=>/հաշիվ դեռ չկա/.test(x)));
 ok('  без сдвига и ошибок',r.ov<=0&&!p.errs.length,r.ov+p.errs.join());await p.screenshot({path:T.OUT+`fuel_${v}_${w}.png`});await p.close()}
 await b.close();process.exit(BAD?1:0)})()
