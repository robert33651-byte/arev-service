// «Թիմ» у директора: кто где сейчас, карта, работа за месяц; экран работника — день (маршрут и остановки), задания, табель и км.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { usePrefs, tileName, TileMenu } from './tiles';
import { tr } from '../i18n';
import { loadTeam, loadTrack, daySum, tripsOf, statOf, whereIs, monthRows, lateMin, durT, ymd, hm, monOf, d0 } from './team';
import { TaskSheet, TaskGroups } from './DirTasks';
import { money } from './DirReqCard';
import { Leaves } from './DirMore';
import { Regular } from './DirMore2';
import { FuelPeriod } from './DirMore3';
import { useMoney } from './DirMoney';
import { RecSheet, recCash, recOut } from './DirRec';

const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12 };
const first = (n) => String(n || '').split(' ')[0];
const p2 = (n) => String(n).padStart(2, '0');
const dmOf = (day) => day.slice(8, 10) + '.' + day.slice(5, 7);
const RU_MON = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const monLabel = (m) => tr(RU_MON[+m.slice(5) - 1]) + ' ' + m.slice(0, 4);
const shiftMon = (m, k) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + k, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
const shiftDay = (day, k) => ymd(new Date(day + 'T12:00:00').getTime() + k * 864e5);
const dur = (v) => durT(v, tr);
const kmT = (v) => (v == null ? '—' : String(Math.round(v * 10) / 10).replace('.', ',') + ' ' + tr('км'));
const distT = (d) => (d >= 1000 ? String(Math.round(d / 100) / 10).replace('.', ',') + ' ' + tr('км') : Math.round(d / 10) * 10 + ' ' + tr('м'));
const ST = { work: C.ok, done: C.info, none: '#a9b5b0' };

// общий кэш раздела и точек дня: перечитываем раз в минуту, пока раздел на экране
let CACHE = null, BUSY = null; const TRK = {};
export function useTeam(live = true) {
  const [T, setT] = useState(CACHE);
  const reload = useCallback(async () => {
    if (!BUSY) BUSY = loadTeam().then((x) => { CACHE = x; BUSY = null; return x; }, () => { BUSY = null; return CACHE; });
    const x = await BUSY; if (x) setT(x); return x;
  }, []);
  useEffect(() => {
    if (!live) return undefined;
    if (!CACHE || Date.now() - CACHE.at > 45000) reload(); else setT(CACHE);
    const t = setInterval(reload, 60000); return () => clearInterval(t);
  }, [live, reload]);
  return [T, reload];
}
// точки дня: прошедший день читается один раз, сегодняшний — не чаще раза в полторы минуты
function useTrack(id, day, live = true) {
  const k = id + '|' + day, [v, setV] = useState(TRK[k] || null);
  useEffect(() => {
    let on = true; setV(TRK[k] || null);
    if (!id || !live) return undefined;
    const go = async () => { const c = TRK[k], today = day === ymd(Date.now()); if (c && (!today || Date.now() - c.at < 90000)) return; const r = await loadTrack(id, day); TRK[k] = { ...r, at: Date.now() }; if (on) setV(TRK[k]); };
    go(); const t = setInterval(go, 95000); return () => { on = false; clearInterval(t); };
  }, [k, live]);
  return v;
}

const Seg = ({ on, onPick, items }) => (
  <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)' }}>
    {items.map(([k, t]) => (
      <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: on === k ? C.pine : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 12.5 }}>{t}</Text>
      </Tap>
    ))}
  </View>
);
const Cell = ({ v, l, color = C.ink, onPress, on }) => (
  <Tap disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} style={{ flex: 1, backgroundColor: on ? '#e3efe9' : '#fff', borderRadius: 16, borderWidth: on ? 1.5 : 0, borderColor: C.pine, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', minHeight: onPress ? 48 : 0, justifyContent: 'center' }}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color, fontSize: 15.5, fontWeight: '800' }}>{v}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: C.muted, fontSize: 11 }}>{l}</Text>
  </Tap>
);
const Ava = ({ name, color = '#eef2f0', fg = C.pine, size = 42 }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: fg, fontWeight: '800', fontSize: size * 0.4 }}>{String(name || '?').trim().slice(0, 1)}</Text></View>
);
const Step = ({ label, onPrev, onNext, canNext }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 22, minHeight: 44 }}>
    <Tap onPress={onPrev} accessibilityLabel={tr('Назад')} style={{ width: 48, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={20} color={C.pine} /></Tap>
    <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: C.ink, fontWeight: '800', fontSize: 14 }}>{label}</Text>
    <Tap disabled={!canNext} onPress={onNext} accessibilityLabel={tr('Вперёд')} style={{ width: 48, height: 44, alignItems: 'center', justifyContent: 'center', opacity: canNext ? 1 : 0.25 }}><Icon name="chevron-forward" size={20} color={C.pine} /></Tap>
  </View>
);

// где сейчас — одной строкой
function whereText(T, pos) {
  if (!pos) return { t: tr('точек за два дня нет'), c: C.muted };
  const w = whereIs(T, pos);
  if (w.on) return { t: w.office ? tr('Офис') : w.lead ? tr('У клиента') + ' · ' + w.t : w.t, c: C.ink, id: w.id };
  return { t: tr('Вне объектов') + (w.near ? ' · ' + w.near + ', ' + distT(w.d) : ''), c: C.warn };
}
const openTasks = (T, id) => (T.tasks || []).filter((t) => t.staff_id === id && t.status === 'new');

// ---------- карта (Leaflet в WebView, как на сайте) ----------
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"'\\]/g, '');
const mapPage = (o) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0;background:#e6ece9}#e{display:none;position:absolute;inset:0;background:#f4f8f6;color:#123a33;font:15px sans-serif;align-items:center;justify-content:center;text-align:center;padding:24px;z-index:9999}
.pp{width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center}
.pp b{transform:rotate(45deg);color:#fff;font:800 13px sans-serif}
.ob{width:12px;height:12px;border-radius:4px;background:#123a33;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.hit{width:34px;height:34px;display:flex;align-items:center;justify-content:center}
.cl{width:11px;height:11px;border-radius:50%;background:#e9a11b;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.sp{position:absolute;left:11px;top:11px;transform:translate(-50%,-50%);min-width:22px;height:22px;padding:0 4px;box-sizing:border-box;border-radius:11px;background:#fff;border:3px solid #123a33;color:#123a33;font:800 11px sans-serif;display:flex;align-items:center;justify-content:center;white-space:nowrap}
.ar{width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:11px solid #123a33}
.se{position:absolute;left:12px;padding:2px 7px;border-radius:9px;color:#fff;font:800 11px sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.car{width:18px;height:18px;border-radius:50%;background:#c23d2c;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5)}
#ck{display:none;position:absolute;right:10px;top:10px;z-index:999;background:#123a33;color:#fff;font:800 15px sans-serif;border-radius:12px;padding:5px 11px}</style></head>
<body><div id="m"></div><div id="ck"></div><div id="e">${esc(o.fail)}</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
function send(x){try{window.ReactNativeWebView.postMessage(JSON.stringify(x))}catch(e){}}
if(!window.L){document.getElementById('e').style.display='flex'}
else{
  var D=${JSON.stringify(o.data)},B=[];
  var m=L.map('m',{zoomControl:true,attributionControl:true,zoomSnap:.5,bounceAtZoomLimits:false}).setView([40.1811,44.5136],11);
  var base=L.layerGroup().addTo(m);   // весь день: линия, стрелки, остановки, начало и конец
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
  // объекты и клиенты: метка с запасом вокруг, чтобы попадать пальцем; нажатие сообщает приложению, что открыть
  (D.objs||[]).forEach(function(p){var k=L.marker([p[0],p[1]],{interactive:!!p[2],icon:L.divIcon({className:'',html:'<div class="hit"><div class="ob"></div></div>',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(m);if(p[2])k.on('click',function(){send({obj:p[2]})})});
  (D.leads||[]).forEach(function(p){var k=L.marker([p[0],p[1]],{interactive:!!p[2],icon:L.divIcon({className:'',html:'<div class="hit"><div class="cl"></div></div>',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(m);if(p[2])k.on('click',function(){send({lead:p[2]})})});
  function dm(a,b){var t=Math.PI/180,x=(b[1]-a[1])*t*Math.cos(a[0]*t),y=(b[0]-a[0])*t;return Math.sqrt(x*x+y*y)*6371000}
  var R=D.route||[];
  if(R.length>1){
    L.polyline(R.map(function(p){return [p[0],p[1]]}),{color:'#2c67a6',weight:5,opacity:.9}).addTo(base);R.forEach(function(p){B.push([p[0],p[1]])});
    // стрелки по ходу движения
    var cum=[0];for(var j=1;j<R.length;j++)cum.push(cum[j-1]+dm(R[j-1],R[j]));var tot=cum[cum.length-1];
    if(tot>300){var n=Math.max(3,Math.min(9,Math.round(tot/2500)));for(var k=0;k<n;k++){var at=tot*(k+.5)/n,j2=1;while(j2<R.length-1&&cum[j2]<at)j2++;var a=R[j2-1],b=R[j2];
      var dx=(b[1]-a[1])*Math.cos(a[0]*Math.PI/180),dy=b[0]-a[0];if(!dx&&!dy)continue;var deg=Math.atan2(dx,dy)*180/Math.PI,f=cum[j2]>cum[j2-1]?(at-cum[j2-1])/(cum[j2]-cum[j2-1]):0;
      L.marker([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],{interactive:false,icon:L.divIcon({className:'',html:'<div class="ar" style="transform:rotate('+deg+'deg)"></div>',iconSize:[12,11],iconAnchor:[6,5]})}).addTo(base)}}
    L.marker([R[0][0],R[0][1]],{interactive:false,zIndexOffset:500,icon:L.divIcon({className:'',html:'<div class="se" style="background:#2c8a57;top:-24px">'+D.tStart+'</div>',iconSize:[2,2],iconAnchor:[1,1]})}).addTo(base);
    L.marker([R[R.length-1][0],R[R.length-1][1]],{interactive:false,zIndexOffset:500,icon:L.divIcon({className:'',html:'<div class="se" style="background:#c23d2c;top:8px">'+D.tEnd+'</div>',iconSize:[2,2],iconAnchor:[1,1]})}).addTo(base);
  }
  // остановки в одном месте — одной меткой с номерами через запятую
  var G=[];(D.stops||[]).forEach(function(s,i){var g=null;for(var q=0;q<G.length;q++)if(dm(G[q].p,s)<=120){g=G[q];break}if(g)g.n.push(i+1);else G.push({p:s,n:[i+1]})});
  G.forEach(function(g){L.marker([g.p[0],g.p[1]],{interactive:false,zIndexOffset:300,icon:L.divIcon({className:'',html:'<div class="sp">'+g.n.join(',')+'</div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(base);B.push([g.p[0],g.p[1]])});
  // проиграть день: красная точка едет по маршруту, сверху слева время
  var car=null,tm=null;
  var P0=0,P1=0,PI=0,PN=0,PJ=0,hl=null;
  function tick(){var t=P0+(P1-P0)*PI/PN;while(PJ<R.length-2&&R[PJ+1][2]<t)PJ++;var a=R[PJ],b=R[PJ+1],f=b[2]>a[2]?Math.min(1,Math.max(0,(t-a[2])/(b[2]-a[2]))):1,q=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
    car.setLatLng(q);if(PI%8===0&&!m.getBounds().pad(-0.12).contains(q))m.panTo(q,{animate:true,duration:.4});var d=new Date(t);document.getElementById('ck').textContent=('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
    if(++PI>PN){clearInterval(tm);tm=null;send({play:'end'})}}
  // t0,t1 — проиграть только этот отрезок (поездку); без них — весь день
  window.play=function(t0,t1){if(R.length<2)return;if(tm){clearInterval(tm);tm=null}document.getElementById('ck').style.display='block';
    if(!car)car=L.marker([R[0][0],R[0][1]],{interactive:false,zIndexOffset:900,icon:L.divIcon({className:'',html:'<div class="car"></div>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(m);
    P0=t0||R[0][2];P1=t1||R[R.length-1][2];PI=0;PJ=0;PN=t0?170:420;
    if(hl){m.removeLayer(hl);hl=null}
    var S=R.filter(function(p){return p[2]>=P0&&p[2]<=P1}).map(function(p){return [p[0],p[1]]});
    if(t0&&S.length>1){
      // одна поездка: остальной день с карты убирается, остаётся только этот путь с началом и концом
      if(m.hasLayer(base))m.removeLayer(base);
      hl=L.layerGroup().addTo(m);L.polyline(S,{color:'#2c67a6',weight:6,opacity:.95}).addTo(hl);
      var hh=function(t){var d=new Date(t);return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)};
      L.marker(S[0],{interactive:false,icon:L.divIcon({className:'',html:'<div class="se" style="background:#2c8a57;top:-24px">'+hh(P0)+'</div>',iconSize:[2,2],iconAnchor:[1,1]})}).addTo(hl);
      L.marker(S[S.length-1],{interactive:false,icon:L.divIcon({className:'',html:'<div class="se" style="background:#c23d2c;top:8px">'+hh(P1)+'</div>',iconSize:[2,2],iconAnchor:[1,1]})}).addTo(hl);
      m.fitBounds(S,{padding:[36,36],maxZoom:16,animate:false});
    }else{if(!m.hasLayer(base))m.addLayer(base);if(B.length>1)m.fitBounds(B,{padding:[34,34],maxZoom:16,animate:false})}
    tm=setInterval(tick,45);send({play:'run'})};
  // найти работника: карта переезжает к его метке
  var PM={};
  window.focusP=function(id){var p=PM[id];if(p)m.setView(p,Math.max(m.getZoom(),15),{animate:true})};
  window.showAll=function(){if(tm){clearInterval(tm);tm=null}if(hl){m.removeLayer(hl);hl=null}if(car){m.removeLayer(car);car=null}document.getElementById('ck').style.display='none';if(!m.hasLayer(base))m.addLayer(base);if(B.length>1)m.fitBounds(B,{padding:[34,34],maxZoom:16});send({play:'all'})};
  window.pause=function(){if(tm){clearInterval(tm);tm=null;send({play:'pause'})}};
  window.resume=function(){if(!tm&&car&&PI<=PN){tm=setInterval(tick,45);send({play:'run'})}};
  (D.people||[]).forEach(function(p){var k=L.marker([p.lat,p.lng],{icon:L.divIcon({className:'',html:'<div class="pp" style="background:'+p.c+'"><b>'+p.l+'</b></div>',iconSize:[30,30],iconAnchor:[15,30]})}).addTo(m);k.on('click',function(){send({id:p.id})});B.push([p.lat,p.lng])});
  (D.people||[]).forEach(function(p){PM[p.id]=[p.lat,p.lng]});
  if(B.length>1)m.fitBounds(B,{padding:[34,34],maxZoom:16});else if(B.length===1)m.setView(B[0],15);
}
</script></body></html>`;
function MapBox({ data, onPick, height, webRef, onMsg, onTouch, onOpen }) {
  const html = useMemo(() => mapPage({ data, fail: tr('Карта не загрузилась. Проверьте интернет.') }), [JSON.stringify(data)]);
  return (
    <View onTouchStart={() => onTouch && onTouch(true)} onTouchEnd={() => onTouch && onTouch(false)} onTouchCancel={() => onTouch && onTouch(false)} style={{ height, flex: height ? undefined : 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#e6ece9' }}>
      <WebView ref={webRef} nestedScrollEnabled overScrollMode="never" source={{ html }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled style={{ flex: 1 }} onMessage={(e) => { try { const x = JSON.parse(e.nativeEvent.data); if (x && x.id && onPick) onPick(x.id); if (x && x.play && onMsg) onMsg(x.play); if (x && onOpen && (x.obj || x.lead)) onOpen(x.obj ? 'obj' : 'lead', x.obj || x.lead); } catch (er) { /* не наше сообщение */ } }} />
    </View>
  );
}

// ---------- раздел «Թիմ» ----------
export function DirTeam({ ctx, shown = true, mapSig = 0, nav, reset = 0 }) {
  const prefs = usePrefs();
  const [menu, setMenu] = useState(null);   // меню плитки по долгому нажатию
  const [T, reload] = useTeam(shown);
  const [tab, setTab] = useState('now');       // now — главная раздела; map | tasks | stats | fuel — открываются плитками
  const [pick, setPick] = useState(null);      // выбранный на карте работник
  const [mk, setMk] = useState(null);          // выбранный на карте объект или клиент: { k, id }
  const mapWeb = useRef(null);
  const [mon, setMon] = useState(monOf(Date.now()));
  useEffect(() => { if (mapSig) { setTab('map'); setPick(null); setMk(null); } }, [mapSig]);
  useEffect(() => { if (nav && nav.to === 'team') { setTaskF(null); setTab(nav.k); } }, [nav && nav.n]); // eslint-disable-line react-hooks/exhaustive-deps   // «кто где сейчас» с главного экрана
  // кнопка «Команда» нижней панели: всегда главная раздела
  useEffect(() => { if (reset) { setTaskF(null); setTab('now'); setPick(null); setMk(null); setMenu(null); } }, [reset]); // eslint-disable-line react-hooks/exhaustive-deps
  const [onlyLate, setOnlyLate] = useState(false);   // анализ: только те, у кого есть опоздания
  const [taskF, setTaskF] = useState(null);          // задания, открытые из анализа: 'over' | 'report' | null
  const [busy, setBusy] = useState(false);
  const now = Date.now(), curMon = monOf(now);
  // «назад» из открытой плитки возвращает на главную раздела
  useEffect(() => {
    if (!shown || !ctx.inner) return undefined;
    ctx.inner.current = () => { if (tab === 'now') return false; if (tab === 'tasks' && taskF) { setTaskF(null); setTab('stats'); return true; } setTab('now'); return true; };
    return () => { ctx.inner.current = null; };
  }, [tab, shown, taskF]);
  const TITLE = { map: 'Карта', tasks: 'Задания', stats: 'Анализ', fuel: 'Топливо', leaves: 'Отсутствия', regular: 'Регулярные' };
  const head = tab !== 'now' ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Tap onPress={() => setTab('now')} accessibilityLabel={tr('Назад')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
      <Text style={{ flex: 1, color: C.ink, fontSize: 18, fontWeight: '800' }}>{tr(TITLE[tab])}</Text>
    </View>
  ) : (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon3 name="helmet" size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{tr('Команда')}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{T ? T.staff.filter((m) => statOf(T, m.id, now).k === 'work').length + ' / ' + T.staff.length + ' ' + tr('сейчас работают') : ' '}</Text>
        </View>
      </View>
      {T ? (() => {
        const td = ymd(now), rep = T.tasks.filter((t) => t.status === 'report').length, over = T.tasks.filter((t) => t.status === 'new' && t.due && String(t.due) < td).length;
        const lateM = T.staff.reduce((a, m) => a + monthRows(T, m.id, curMon, now).late, 0), need = T.staff.filter((m) => { const b = (T.fuel || {})[m.id]; return b && b.from && (+b.left || 0) < 0; }).length;
        return (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[['map', 'pin', 'Карта', '', C.ink], ['tasks', 'tasks', 'Задания', rep + over ? String(rep + over) : '', C.bad], ['stats', 'clock', 'Анализ', lateM ? String(lateM) : '', C.bad], ['fuel', 'fuel', 'Топливо', need ? String(need) : '', C.bad], ['leaves', 'calendar', 'Отсутствия', '', C.bad], ['regular', 'tasks', 'Регулярные', '', C.bad]].map(([k, ic, t, n, c]) => (
              <Tap key={k} onPress={() => { setTaskF(null); setTab(k); }} onLongPress={() => setMenu({ key: 'team:' + k, def: tr(t) })} delayLongPress={350} accessibilityRole="button" accessibilityLabel={tileName(prefs, 'team:' + k, tr(t))} style={{ flexBasis: '30%', flexGrow: 1, minHeight: 84, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 3, paddingVertical: 8 }}>
                <Icon3 name={ic} size={34} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.pine, fontWeight: '800', fontSize: 12, alignSelf: 'stretch', textAlign: 'center' }}>{tileName(prefs, 'team:' + k, tr(t))}</Text>
                {n ? <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{n}</Text></View> : null}
              </Tap>
            ))}
          </View>
        );
      })() : null}
      <TileMenu m={menu} onClose={() => setMenu(null)} />
    </View>
  );
  if (!T) return <View style={{ padding: 14, gap: 10 }}>{head}<Skeleton rows={4} /></View>;
  const people = T.staff.map((m) => ({ m, s: statOf(T, m.id, now), p: T.pos.find((x) => x.staff_id === m.id) }));
  const ord = { work: 0, done: 1, none: 2 };
  people.sort((a, b) => ord[a.s.k] - ord[b.s.k] || String(a.m.name).localeCompare(String(b.m.name)));

  if (tab === 'map') {
    // фильтр отсеивает: выбран работник — на карте только он
    const pts = people.filter((x) => x.p && isFinite(x.p.lat) && (!pick || x.m.id === pick)).map((x) => ({ id: x.m.id, lat: x.p.lat, lng: x.p.lng, l: esc(String(x.m.name).trim().slice(0, 1)), c: ST[x.s.k] }));
    const sel = pick ? people.find((x) => x.m.id === pick) : null, w = sel ? whereText(T, sel.p) : null;
    const mo = mk && mk.k === 'obj' ? (ctx.d.places || []).find((x) => x.id === mk.id) || T.places.find((x) => x.id === mk.id) : null, ml = mk && mk.k === 'lead' ? (ctx.d.leads || []).find((x) => x.id === mk.id) : null;
    const mkCard = mo || ml ? (
      <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <View style={mo ? { width: 16, height: 16, borderRadius: 5, backgroundColor: C.pine } : { width: 16, height: 16, borderRadius: 8, backgroundColor: C.sun }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{mo ? String(mo.client_name || '').trim() || mo.name : String(ml.client_name || '')}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{mo ? tr('объект') : tr('клиент')}</Text>
        </View>
        <Tap onPress={() => (mo ? ctx.openObj(mo.id) : ctx.openLead(ml))} accessibilityRole="button" style={{ minHeight: 40, borderRadius: 20, backgroundColor: C.pine, paddingHorizontal: 16, justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{tr('Открыть')}</Text></Tap>
      </View>
    ) : null;
    return (
      <View style={{ flex: 1, padding: 14, gap: 8 }}>
        {head}
        {/* выбор работника — ровная сетка по четыре: кружок с буквой в цвет состояния и имя под ним */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[{ all: true }].concat(people).map((x) => {
            const all = !!x.all, has = all || (x.p && isFinite(x.p.lat)), on = all ? !pick : pick === x.m.id;
            return (
              <Tap key={all ? 'all' : x.m.id} disabled={!has} onPress={() => { setMk(null); setPick(all || on ? null : x.m.id); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={all ? tr('Все') : String(x.m.name)}
                style={{ width: '23.4%', minHeight: 62, borderRadius: 16, backgroundColor: on ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 2, paddingVertical: 6, opacity: has ? 1 : 0.45 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: all ? (on ? 'rgba(255,255,255,0.2)' : '#eef2f0') : ST[x.s.k], alignItems: 'center', justifyContent: 'center', borderWidth: on && !all ? 2 : 0, borderColor: '#fff' }}>
                  {all ? <Icon name="people" size={15} color={on ? '#fff' : C.pine} /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{String(x.m.name).trim().slice(0, 1)}</Text>}
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on ? '#fff' : C.ink, fontWeight: '800', fontSize: 12, alignSelf: 'stretch', textAlign: 'center' }}>{all ? tr('Все') : String(x.m.name).split(' ')[0]}</Text>
              </Tap>
            );
          })}
        </View>
        <MapBox webRef={mapWeb} data={{ people: pts, objs: T.places.filter((p) => !p.stage_done).map((p) => [+p.lat, +p.lng, p.id]), leads: (T.leads || []).map((l) => [l.lat, l.lng, l.id]) }} onPick={(id) => { setMk(null); setPick(pick === id ? null : id); }} onOpen={(k, id) => { setPick(null); setMk({ k, id }); }} />
        {mkCard}
        {mk ? null : sel ? (
          <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Ava name={sel.m.name} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800' }}>{first(sel.m.name)}</Text>
              <Text style={{ color: w.c, fontSize: 12.5 }}>{w.t}{sel.p ? ' · ' + hm(sel.p.t) : ''}</Text>
            </View>
            <Tap onPress={() => ctx.openPerson(sel.m.id)} accessibilityRole="button" style={{ minHeight: 40, borderRadius: 20, backgroundColor: C.infoSoft, paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ color: C.info, fontWeight: '800', fontSize: 13 }}>{tr('Маршрут')}</Text></Tap>
          </View>
        ) : <Muted style={{ textAlign: 'center', fontSize: 12 }}>{pts.length ? tr('Квадраты — объекты, жёлтые точки — клиенты. Нажмите на любую метку.') : tr('Точек за последние два дня нет.')}</Muted>}
      </View>
    );
  }

  if (tab === 'tasks') {
    const pn = (t) => { const p = t.place_id ? (ctx.d.places || []).find((x) => x.id === t.place_id) : null, l = !p && t.lead_id ? (ctx.d.leads || []).find((x) => x.id === t.lead_id) : null; return p ? String(p.client_name || '').trim() || p.name : l ? String(l.client_name || '') : ''; };
    const td0 = ymd(now), TL = taskF === 'over' ? T.tasks.filter((t) => t.status === 'new' && t.due && String(t.due) < td0) : taskF === 'report' ? T.tasks.filter((t) => t.status === 'report') : T.tasks;
    const head2 = !taskF ? head : (<View style={{ gap: 8 }}>{head}
      <Tap onPress={() => setTaskF(null)} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 36, borderRadius: 18, backgroundColor: C.pine, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{tr(taskF === 'over' ? 'Только просроченные' : 'Только ждущие проверки')}</Text><Icon name="close" size={16} color="#fff" />
      </Tap></View>);
    return <TaskGroups ctx={ctx} list={TL} onChanged={reload} empty={tr(taskF ? 'Таких заданий нет.' : 'Заданий за последние месяцы нет.')} pn={pn} head={head2} />;
  }
  const refresh = <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await reload(); setBusy(false); }} />;
  if (tab === 'regular') return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 8 }}>{head}<Regular ctx={ctx} /></ScrollView>;
  if (tab === 'leaves') return <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>{head}<Leaves ctx={ctx} /></ScrollView>;
  if (tab === 'fuel') {
    const F = T.staff.filter((m) => m.kind !== 'office').map((m) => ({ m, b: (T.fuel || {})[m.id] || null })).sort((a, b) => (a.b && a.b.from ? +a.b.left || 0 : 1e12) - (b.b && b.b.from ? +b.b.left || 0 : 1e12));
    const need = F.filter((x) => x.b && x.b.from && (+x.b.left || 0) < 0), sg = (n) => (n < 0 ? '− ' : '+ ') + money(Math.abs(n));
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }} refreshControl={refresh}>
        {head}
        <FuelPeriod ctx={ctx} />
        <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12, paddingHorizontal: 4, paddingTop: 8 }}>{tr('Запас сейчас — с последней выдачи').toUpperCase()}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Cell v={String(need.length)} l={tr('нужно дать')} color={need.length ? C.bad : C.ink} /><Cell v={need.length ? money(need.reduce((a, x) => a - (+x.b.left || 0), 0)) + ' ֏' : '—'} l={tr('на сумму')} color={need.length ? C.bad : C.ink} />
        </View>
        {F.map(({ m, b }) => {
          const has = b && b.from, l = has ? +b.left || 0 : 0;
          return (
            <Tap key={m.id} onPress={() => ctx.openPerson(m.id, 'sheet')} accessibilityRole="button" style={[card, { flexDirection: 'row', alignItems: 'center', gap: 11 }]}>
              <Ava name={m.name} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ color: C.ink, fontSize: 15.5, fontWeight: '800' }}>{first(m.name)}</Text>
                {has ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{dmOf(ymd(b.from)) + '-' + tr('с этого дня') + ': ' + tr('получил') + ' ' + money(+b.got || 0) + ' · ' + tr('израсходовал') + ' ' + money(+b.due || 0) + ' (' + (Math.round((+b.km || 0) * 10) / 10) + ' ' + tr('км') + ')'}</Text> : <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Деньги на топливо ещё не выдавались')}</Text>}
              </View>
              {has ? <View style={{ alignItems: 'flex-end' }}><Text style={{ color: C.muted, fontSize: 11 }}>{tr('запас сейчас')}</Text><Text style={{ color: l < 0 ? C.bad : C.ok, fontSize: 15.5, fontWeight: '800' }}>{sg(l)}</Text></View> : null}
            </Tap>
          );
        })}
        {!F.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Выездных работников нет.')}</Muted> : null}
        <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Запас считается от последней выдачи денег на топливо до этой минуты: выдано минус пробег по одометру по ставке машины. То же число работник видит у себя.')}</Muted>
      </ScrollView>
    );
  }
  if (tab === 'stats') {
    const rows = T.staff.map((m) => ({ m, r: monthRows(T, m.id, mon, now), tk: T.tasks.filter((t) => t.staff_id === m.id && monOf(t.created_at) === mon) }));
    const td = ymd(now), overAll = T.tasks.filter((t) => t.status === 'new' && t.due && t.due < td).length, repAll = T.tasks.filter((t) => t.status === 'report').length;
    const hmMin = (v) => p2(Math.floor(v / 60)) + ':' + p2(Math.round(v % 60));
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }} refreshControl={refresh}>
        {head}
        <Step label={monLabel(mon)} onPrev={() => setMon(shiftMon(mon, -1))} onNext={() => setMon(shiftMon(mon, 1))} canNext={mon < curMon} />
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Cell v={String(overAll)} l={tr('заданий просрочено')} color={overAll ? C.bad : C.ink} onPress={() => { setTaskF('over'); setTab('tasks'); }} /><Cell v={String(repAll)} l={tr('ждут проверки')} color={repAll ? C.warn : C.ink} onPress={() => { setTaskF('report'); setTab('tasks'); }} /><Cell v={String(rows.reduce((a, x) => a + x.r.late, 0))} l={tr('опозданий')} color={C.bad} on={onlyLate} onPress={() => setOnlyLate(!onlyLate)} />
        </View>
        {onlyLate ? <Text style={{ color: C.muted, fontSize: 12.5, paddingHorizontal: 4 }}>{tr('Только с опозданиями, сначала у кого больше')}</Text> : null}
        {(onlyLate ? rows.filter((x) => x.r.late > 0).sort((a, b) => b.r.late - a.r.late) : rows).map(({ m, r, tk }) => {
          const done = tk.filter((t) => t.status === 'done').length, over = tk.filter((t) => t.status === 'new' && t.due && t.due < td).length;
          return (
            <Tap key={m.id} onPress={() => ctx.openPerson(m.id, 'sheet')} accessibilityRole="button" style={[card, { gap: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ava name={m.name} size={36} />
                <Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '800' }}>{first(m.name)}</Text>
                <Icon name="chevron-forward" size={16} color="#8a9893" />
              </View>
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {[[String(r.days), tr('дней'), C.ink], [r.days ? hmMin(r.avgStart) : '—', tr('приходит в среднем'), C.ink], [r.days ? dur(r.ms / r.days) : '—', tr('в день'), C.ink], [r.days ? r.late + ' / ' + r.days : '—', tr('опозданий'), r.late ? C.bad : C.ink]].map(([v, l, c]) => (
                  <View key={l} style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 12, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center' }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: c, fontSize: 13, fontWeight: '800' }}>{v}</Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.muted, fontSize: 10 }}>{l}</Text>
                  </View>
                ))}
              </View>
              {r.kmDays ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('По одометру') + ': ' + kmT(r.km) + ' · ' + tr('в день') + ' ' + kmT(r.km / r.kmDays)}</Text> : null}
              <Text style={{ color: over ? C.bad : C.muted, fontSize: 12.5, fontWeight: over ? '800' : '500' }}>{tr('Задания') + ': ' + tr('дано') + ' ' + tk.length + ' · ' + tr('сделано') + ' ' + done + (over ? ' · ' + tr('просрочено') + ' ' + over : '')}</Text>
            </Tap>
          );
        })}
        <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Опоздание — день начат позже положенного времени с допуском. Нажмите на работника, чтобы увидеть дни.')}</Muted>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }} refreshControl={refresh}>
      {head}
      {T.err ? <Text style={{ color: C.bad, fontWeight: '700' }}>{T.err}</Text> : null}
      {people.map(({ m, s, p }) => <NowCard key={m.id} T={T} m={m} s={s} p={p} now={now} onOpen={() => ctx.openPerson(m.id)} />)}
    </ScrollView>
  );
}

function NowCard({ T, m, s, p, now, onOpen }) {
  // километры за сегодня считаем по точкам только у тех, кто сегодня вышел
  const trk = useTrack(s.k === 'none' ? null : m.id, ymd(now)), km = trk && trk.pts ? daySum(T, trk.pts, ymd(now), m.id, now).km : null;
  const w = whereText(T, p), ot = openTasks(T, m.id), late = s.first ? lateMin(T, s.first) : 0;
  if (s.k === 'none') {
    return (
      <Tap onPress={onOpen} accessibilityRole="button" style={[card, { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: 'rgba(255,255,255,0.7)' }]}>
        <Ava name={m.name} fg="#8a9893" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#6f7d78', fontSize: 16, fontWeight: '800' }}>{first(m.name)}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('сегодня не начал')}</Text>
        </View>
      </Tap>
    );
  }
  return (
    <Tap onPress={onOpen} accessibilityRole="button" style={[card, { flexDirection: 'row', gap: 11, alignItems: 'flex-start' }]}>
      <Ava name={m.name} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{first(m.name)}</Text>
          {late ? <View style={{ backgroundColor: C.badSoft, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 }}><Text style={{ color: C.bad, fontWeight: '800', fontSize: 11.5 }}>{tr('опоздал') + ' ' + dur(late * 60000)}</Text></View> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: ST[s.k] }} />
          <Text style={{ flex: 1, color: w.c, fontSize: 13.5, fontWeight: '700' }}>{w.t}</Text>
        </View>
        <Text style={{ color: C.muted, fontSize: 12.5 }}>{(s.k === 'work' ? tr('с') + ' ' + hm(s.first.s) : hm(s.first.s) + ' – ' + hm(s.sh.e)) + (ot.length ? ' · ' + String(ot[0].title || '').split('\n')[0] + (ot.length > 1 ? ' +' + (ot.length - 1) : '') : '')}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800' }}>{dur(s.ms)}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{km == null ? '…' : kmT(km)}</Text>
      </View>
    </Tap>
  );
}

// ---------- работник ----------
export function DirPerson({ ctx, id, tab0, day0, onBack, top = true }) {
  const [T, reload] = useTeam(top);
  const [tab, setTab] = useState(tab0 || 'day');   // day | tasks | sheet
  const [day, setDay] = useState(day0 || ymd(Date.now()));
  const [mon, setMon] = useState(monOf(day0 ? new Date(day0 + 'T12:00:00').getTime() : Date.now()));
  const now = Date.now(), today = ymd(now);
  const trk = useTrack(tab === 'day' ? id : null, day, top);
  const web = useRef(null), scr = useRef(null);
  const [play, setPlay] = useState('');        // '' | run | pause | end | all
  const [part, setPart] = useState(false);     // на карте одна поездка, а не весь день
  const [lock, setLock] = useState(false);     // палец на карте: страница не прокручивается, чтобы работали сдвиг и масштаб
  const [openT, setOpenT] = useState(null);     // открытое задание
  const [M] = useMoney();                        // деньги: что работнику выдано и что он просил
  const [rec, setRec] = useState(null);         // открытая запись денег
  useEffect(() => { setPlay(''); setPart(false); }, [day, tab]);
  const js = (code) => web.current && web.current.injectJavaScript(code + ';true;');
  const m = T ? T.staff.find((x) => x.id === id) : null;
  const ib = { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' };
  const s = T && m ? statOf(T, id, now) : null, pos = T ? T.pos.find((x) => x.staff_id === id) : null, w = T ? whereText(T, pos) : null;
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
      <Ava name={m ? m.name : ''} color="#fff" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>{m ? first(m.name) : ' '}</Text>
        <Text numberOfLines={2} style={{ color: C.muted, fontSize: 12.5 }}>{s ? (s.k === 'none' ? tr('сегодня не начал') : s.k === 'work' ? w.t : tr('закончил в') + ' ' + hm(s.sh.e)) : ' '}</Text>
      </View>
      {m && m.phone ? <Tap onPress={() => Linking.openURL('tel:' + String(m.phone).replace(/[^+\d]/g, ''))} accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call-outline" size={21} color={C.pine} /></Tap> : null}
    </View>
  );
  if (!T) return <View style={{ padding: 14, gap: 10 }}>{head}<Skeleton rows={4} /></View>;
  if (!m) return <View style={{ padding: 14, gap: 10 }}>{head}<Muted>{tr('Работник не найден.')}</Muted></View>;
  // пять плиток вместо полоски вкладок
  const tabs = (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {[['day', 'pin', tr('День')], ['tasks', 'tasks', tr('Задания')], ['sheet', 'calendar', tr('Табель')], ['cash', 'coins', tr('Выдано')], ['reqs', 'walletin', tr('Запросы')]].map(([k, ic, t]) => (
        <Tap key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} accessibilityLabel={t} style={{ flex: 1, minHeight: 66, borderRadius: 16, backgroundColor: tab === k ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2, paddingVertical: 6 }}>
          <Icon3 name={ic} size={26} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: tab === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 11, alignSelf: 'stretch', textAlign: 'center' }}>{t}</Text>
        </Tap>
      ))}
    </View>
  );

  if (tab === 'cash' || tab === 'reqs') {
    const pn = (pid) => { const p = pid ? (ctx.d.places || []).find((x) => x.id === pid) : null; return p ? String(p.client_name || '').trim() || p.name : ''; };
    const dm2 = (t) => { const d = new Date(t), q = (n) => String(n).padStart(2, '0'); return q(d.getDate()) + '.' + q(d.getMonth() + 1); };
    const line = (key, title, sub, value, color, note, noteColor, onPress, last) => (
      <Tap key={key} onPress={onPress} accessibilityRole="button">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: '#edf1ef' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{title}</Text>
            {sub ? <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text> : null}
            {note ? <Text style={{ color: noteColor, fontSize: 12, fontWeight: '800' }}>{note}</Text> : null}
          </View>
          <Text style={{ color, fontSize: 14.5, fontWeight: '800' }}>{value}</Text>
          <Icon name="chevron-forward" size={16} color="#8a9893" />
        </View>
      </Tap>
    );
    let body;
    if (!M || !M.cash) body = <Skeleton rows={4} />;
    else if (tab === 'cash') {
      const L = M.cash.filter((x) => x.kind === 'issue' && x.staff_id === id), m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
      const mon = L.filter((x) => x.t >= m0.getTime()).reduce((a, x) => a + (+x.amount || 0), 0), wait = L.filter((x) => x.status === 'pending' || x.status === 'disputed');
      body = (
        <>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={[card, { flex: 1, paddingVertical: 10 }]}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('Выдано в этом месяце')}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>{money(mon)} ֏</Text></View>
            <View style={[card, { flex: 1, paddingVertical: 10 }]}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('Не подтвердил')}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: wait.length ? C.bad : C.ok, fontSize: 18, fontWeight: '800' }}>{wait.length ? money(wait.reduce((a, x) => a + (+x.amount || 0), 0)) + ' ֏' : '—'}</Text></View>
          </View>
          <View style={[card, { paddingVertical: 4 }]}>
            {L.length ? L.slice(0, 150).map((x, i) => line(x.id, String(x.purpose || tr('Выдача')), [dm2(x.t), pn(x.place_id), first(x.by_name)].filter(Boolean).join(' · '), '− ' + money(x.amount), C.bad, x.status === 'disputed' ? tr('оспорил выдачу') + (x.dispute_note ? ' · «' + x.dispute_note + '»' : '') : x.status === 'pending' ? tr('не подтвердил получение') : '', C.bad, () => setRec(recCash(x, pn)), i === Math.min(L.length, 150) - 1))
              : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Выдач за последний год нет.')}</Muted>}
          </View>
        </>
      );
    } else {
      const L = M.reqs.filter((r) => r.requester_id === id && r.status !== 'cancelled');
      const ST2 = { new: [tr('ждёт решения'), C.warn], forwarded: [tr('ждёт решения'), C.warn], waiting: [tr('вы попросили подождать'), C.warn], approved: [tr('одобрен · ещё не выдан'), C.info], paid: [tr('выдан'), C.ok], rejected: [tr('отклонён'), C.bad], noted: [tr('отмечен в плане · перевод'), C.muted] };
      const open = L.filter((r) => ['new', 'forwarded', 'waiting', 'approved'].includes(r.status));
      body = (
        <>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <View style={[card, { flex: 1, paddingVertical: 10 }]}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('В работе')}</Text><Text style={{ color: open.length ? C.warn : C.ink, fontSize: 18, fontWeight: '800' }}>{open.length}</Text></View>
            <View style={[card, { flex: 1, paddingVertical: 10 }]}><Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{tr('Всего запросов')}</Text><Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>{L.length}</Text></View>
          </View>
          <View style={[card, { paddingVertical: 4 }]}>
            {L.length ? L.slice(0, 150).map((r, i) => { const st = ST2[r.status] || [String(r.status), C.muted]; return line(r.id, String(r.purpose || '').split(' · ')[0] || tr('Запрос денег'), [dm2(r.t), pn(r.place_id)].filter(Boolean).join(' · '), money(+r.amount_approved || +r.amount_asked || 0), C.ink, st[0], st[1], () => (r.status === 'paid' ? setRec(recOut(r, pn)) : r.place_id ? ctx.openObj(r.place_id, r.id, 'omoney') : setRec(recOut(r, pn))), i === Math.min(L.length, 150) - 1); })
              : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Запросов денег не было.')}</Muted>}
          </View>
        </>
      );
    }
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
        {head}{tabs}
        {body}
        <RecSheet rec={rec} onClose={() => setRec(null)} onObj={(pid) => ctx.openObj(pid, null, 'omoney')} />
      </ScrollView>
    );
  }


  if (tab === 'tasks') {
    const L = T.tasks.filter((t) => t.staff_id === id), open = L.filter((t) => t.status === 'new'), rep = L.filter((t) => t.status === 'report'), done = L.filter((t) => t.status === 'done').slice(0, 30);
    const pn = (t) => { const p = t.place_id ? (ctx.d.places || []).find((x) => x.id === t.place_id) : null, l = !p && t.lead_id ? (ctx.d.leads || []).find((x) => x.id === t.lead_id) : null; return p ? String(p.client_name || '').trim() || p.name : l ? String(l.client_name || '') : ''; };
    const go = (t) => { if (t.place_id) return ctx.openObj(t.place_id, null, 'tasks'); const l = t.lead_id ? (ctx.d.leads || []).find((x) => x.id === t.lead_id) : null; if (l) ctx.openLead(l); return null; };
    const row = (t, last) => {
      const late = t.status === 'new' && t.due && t.due < today, can = !!t.place_id || !!(t.lead_id && (ctx.d.leads || []).some((x) => x.id === t.lead_id));
      const inner = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: '#edf1ef' }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{String(t.title || '').split('\n')[0]}</Text>
            <Text style={{ color: late ? C.bad : C.muted, fontSize: 12, fontWeight: late ? '800' : '500' }}>{[pn(t), t.status === 'done' && t.done_at ? tr('сделано') + ' ' + dmOf(ymd(t.done_at)) : t.due ? (late ? tr('просрочено') + ' · ' : tr('до') + ' ') + dmOf(String(t.due)) : tr('без срока')].filter(Boolean).join(' · ')}</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#8a9893" />
        </View>
      );
      return <Tap key={t.id} onPress={() => setOpenT(t)} accessibilityRole="button">{inner}</Tap>;
    };
    const block = (title, A, color) => (A.length ? (
      <View key={title} style={{ gap: 6 }}>
        <Text style={{ color: color || C.muted, fontWeight: '800', fontSize: 12, paddingHorizontal: 4 }}>{(title + ' · ' + A.length).toUpperCase()}</Text>
        <View style={[card, { paddingVertical: 4 }]}>{A.map((t, i) => row(t, i === A.length - 1))}</View>
      </View>
    ) : null);
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
        {head}{tabs}
        {block(tr('Ждут вашей проверки'), rep, C.warn)}{block(tr('В работе'), open)}{block(tr('Сделаны'), done)}
        {!L.length ? <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Заданий за последние месяцы нет.')}</Muted> : null}
        <TaskSheet ctx={ctx} t={openT} name={first(m.name)} onClose={() => setOpenT(null)} onChanged={reload} />
      </ScrollView>
    );
  }

  if (tab === 'sheet') {
    const r = monthRows(T, id, mon, now), curMon = monOf(now);
    const col = { color: C.muted, fontSize: 11, fontWeight: '700' };
    return (
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
        {head}{tabs}
        <Step label={monLabel(mon)} onPrev={() => setMon(shiftMon(mon, -1))} onNext={() => setMon(shiftMon(mon, 1))} canNext={mon < curMon} />
        <View style={{ flexDirection: 'row', gap: 6 }}><Cell v={String(r.days)} l={tr('рабочих дней')} /><Cell v={dur(r.ms)} l={tr('всего')} /><Cell v={kmT(r.km)} l={tr('по одометру')} /></View>
        <View style={[card, { paddingVertical: 6 }]}>
          <View style={{ flexDirection: 'row', paddingVertical: 5 }}>
            <Text style={[col, { width: 50 }]}>{tr('День')}</Text><Text style={[col, { flex: 1 }]}>{tr('Пришёл – ушёл')}</Text><Text style={[col, { width: 78, textAlign: 'right' }]}>{tr('Часы')}</Text><Text style={[col, { width: 46, textAlign: 'right' }]}>{tr('км')}</Text>
          </View>
          {r.rows.length ? r.rows.map((x, i) => (
            <Tap key={x.day} onPress={() => { setDay(x.day); setTab('day'); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#edf1ef' }}>
              <Text style={{ width: 50, color: C.ink, fontSize: 13.5, fontWeight: '800' }}>{dmOf(x.day)}</Text>
              <Text style={{ flex: 1, color: x.late ? C.bad : C.ink, fontSize: 13.5, fontWeight: x.late ? '800' : '500' }}>{hm(x.s) + ' – ' + (x.open ? '…' : hm(x.e))}</Text>
              <Text style={{ width: 78, textAlign: 'right', color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{dur(x.ms)}</Text>
              <Text style={{ width: 46, textAlign: 'right', color: C.muted, fontSize: 13 }}>{x.km == null ? '—' : String(x.km)}</Text>
            </Tap>
          )) : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('В этом месяце рабочих дней нет.')}</Muted>}
        </View>
        <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Красным — опоздание. Нажмите на день, чтобы увидеть маршрут.')}</Muted>
      </ScrollView>
    );
  }

  // день: часы, километры по точкам, остановки и маршрут
  const ds = trk && trk.pts ? daySum(T, trk.pts, day, id, now) : null;
  const sh = T.shifts.filter((x) => x.staff_id === id && ymd(x.s) === day), dayMs = sh.reduce((a, x) => a + ((x.e || (day === today ? now : x.s)) - x.s), 0);
  const objs = ds ? new Set(ds.st.filter((x) => x.place.id).map((x) => x.place.id)).size : 0;
  const trips = ds ? tripsOf(trk.pts, ds.st) : [];
  // на карте дня — только те объекты и клиенты, где он был: остальные только мешают
  const seenO = new Set((ds ? ds.st : []).map((x) => x.place.id).filter(Boolean)), seenL = new Set((ds ? ds.st : []).map((x) => x.place.lead).filter(Boolean));
  const dayObjs = T ? T.places.filter((p) => seenO.has(p.id)).map((p) => [+p.lat, +p.lng, p.id]) : [], dayLeads = T ? (T.leads || []).filter((l) => seenL.has(l.id)).map((l) => [l.lat, l.lng, l.id]) : [];
  const plName = (pl, edge) => (!pl ? edge : pl.office ? tr('Офис') : pl.known ? pl.t : tr('Неизвестное место'));
  // поездка между остановками: откуда → куда, время и километры; нажатие проигрывает только её
  const tripRow = (tp) => (
    <Tap key={'t' + tp.t0} onPress={() => { if (scr.current) scr.current.scrollTo({ y: 0, animated: true }); setPart(true); js('window.play&&window.play(' + tp.t0 + ',' + tp.t1 + ')'); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 4, borderBottomWidth: 1, borderBottomColor: '#edf1ef' }}>
      <View style={{ width: 20, alignItems: 'center' }}><Icon name="car-outline" size={18} color={C.info} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.info, fontSize: 13, fontWeight: '700' }}>{plName(tp.from, tr('Начало дня')) + ' → ' + plName(tp.to, tr('Последняя точка'))}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{hm(tp.t0) + ' – ' + hm(tp.t1) + ' · ' + tr('в пути') + ' ' + dur(tp.t1 - tp.t0) + ' · ' + kmT(tp.km)}</Text>
      </View>
      <Icon name="play-circle-outline" size={22} color={C.info} />
    </Tap>
  );
  const dLabel = (day === today ? tr('Сегодня') + ' · ' : '') + day.slice(8, 10) + '.' + day.slice(5, 7) + '.' + day.slice(0, 4);
  return (
    <ScrollView ref={scr} scrollEnabled={!lock} contentContainerStyle={{ padding: 14, gap: 8 }}>
      {head}{tabs}
      <Step label={dLabel} onPrev={() => setDay(shiftDay(day, -1))} onNext={() => setDay(shiftDay(day, 1))} canNext={day < today} />
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Cell v={sh.length ? dur(dayMs) : '—'} l={tr('отработал')} /><Cell v={ds ? kmT(ds.km) : '…'} l={tr('по точкам')} /><Cell v={ds ? String(objs) : '…'} l={tr('объектов')} />
      </View>
      {trk && trk.mocked ? <View style={[card, { backgroundColor: C.badSoft }]}><Text style={{ color: C.bad, fontWeight: '800', fontSize: 13 }}>{tr('В этот день была подмена GPS.')}</Text></View> : null}
      {!trk ? <Skeleton rows={3} /> : trk.err ? <Text style={{ color: C.bad, fontWeight: '700' }}>{trk.err}</Text> : !trk.pts.length ? (
        <View style={card}><Muted style={{ textAlign: 'center', padding: 10 }}>{sh.length ? tr('Точек маршрута за этот день нет.') : tr('В этот день не работал.')}</Muted></View>
      ) : (
        <>
          <MapBox webRef={web} onMsg={(x) => { setPlay(x === 'all' ? '' : x); if (x === 'all') setPart(false); }} onTouch={setLock} height={340} data={{ tStart: hm(trk.pts[0].t), tEnd: hm(trk.pts[trk.pts.length - 1].t), route: trk.pts.filter((_, i) => i === trk.pts.length - 1 || i % Math.max(1, Math.ceil(trk.pts.length / 600)) === 0).map((p) => [p.lat, p.lng, p.t]), stops: ds.st.map((x) => [x.lat, x.lng]), objs: dayObjs, leads: dayLeads }} onOpen={(k, id) => { if (k === 'obj') ctx.openObj(id); else { const l = (ctx.d.leads || []).find((x) => x.id === id); if (l) ctx.openLead(l); } }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Tap onPress={() => js(play === 'run' ? 'window.pause&&window.pause()' : play === 'pause' ? 'window.resume&&window.resume()' : 'window.play&&window.play()')} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: C.pine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icon name={play === 'run' ? 'pause' : 'play'} size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{play === 'run' ? tr('Пауза') : play === 'pause' ? tr('Продолжить') : part ? tr('Проиграть поездку') : tr('Проиграть маршрут')}</Text>
            </Tap>
            {part ? <Tap onPress={() => js('window.showAll&&window.showAll()')} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 23, backgroundColor: '#fff', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Весь день')}</Text></Tap> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 4 }}>
            {[[{ width: 13, height: 13, borderRadius: 7, borderWidth: 2.5, borderColor: C.pine }, tr('остановка по номеру')], [{ width: 11, height: 11, borderRadius: 3, backgroundColor: C.pine }, tr('объект')], [{ width: 11, height: 11, borderRadius: 6, backgroundColor: C.sun }, tr('клиент')]].map(([st, t]) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={st} /><Text style={{ color: C.muted, fontSize: 11.5 }}>{t}</Text></View>
            ))}
          </View>
          <View style={[card, { paddingVertical: 4 }]}>
            {trips.filter((tp) => tp.before === 0).map((tp) => tripRow(tp))}
            {ds.st.length ? ds.st.map((x, i) => {
              const inner = (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: i === ds.st.length - 1 ? 0 : 1, borderBottomColor: '#edf1ef' }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 11 }}>{i + 1}</Text></View>
                  <Text style={{ width: 44, color: C.ink, fontSize: 13.5, fontWeight: '800' }}>{hm(x.t)}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: x.place.known ? C.ink : C.bad, fontSize: 14.5, fontWeight: '700' }}>{x.place.office ? tr('Офис') : x.place.lead ? tr('У клиента') + ' · ' + x.place.t : x.place.known ? x.place.t : tr('Неизвестное место')}</Text>
                    <Text style={{ color: C.muted, fontSize: 12 }}>{tr('стоял') + ' ' + dur(x.dur) + ' · ' + tr('до') + ' ' + hm(x.end)}</Text>
                  </View>
                  {x.place.id || x.place.lead ? <Icon name="chevron-forward" size={16} color="#8a9893" /> : null}
                </View>
              );
              const ld = x.place.lead ? (ctx.d.leads || []).find((l) => l.id === x.place.lead) : null;
              const row = x.place.id ? <Tap key={x.t} onPress={() => ctx.openObj(x.place.id)} accessibilityRole="button">{inner}</Tap> : ld ? <Tap key={x.t} onPress={() => ctx.openLead(ld)} accessibilityRole="button">{inner}</Tap> : <View key={x.t}>{inner}</View>;
              return <React.Fragment key={'s' + x.t}>{row}{trips.filter((tp) => tp.before === i + 1).map((tp) => tripRow(tp))}</React.Fragment>;
            }) : (trips.length ? null : <Muted style={{ textAlign: 'center', padding: 14 }}>{tr('Остановок дольше положенного нет.')}</Muted>)}
          </View>
          <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Остановка — стоял на одном месте не меньше') + ' ' + (+T.cfg.stop_min || 20) + ' ' + tr('мин') + '. ' + tr('Красным — место, где нет ни объекта, ни клиента, ни офиса.') + ' ' + tr('Нажмите на поездку, чтобы проиграть только её.')}</Muted>
        </>
      )}
    </ScrollView>
  );
}
