// Бланк замера Solar («Ընդհանուր տեղեկություն», запись 836) — тот же, что на бумаге, по полям.
// MeasForm — сами поля; MeasSheet — окно просмотра и правки готового бланка; MeasRow — строка, которая его открывает.
// Хранится в leads.meas_form, пишет lead_form_set, читает lead_form_get (32u). Незаконченный бланк лежит на телефоне (measDraft).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Modal, Image, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { WebView } from 'react-native-webview';
import { supabase, rpc } from './supabase';
import { C, Btn, Muted, Tap, Icon, flash } from './ui';
import { Icon3 } from './icons3';
import { tr } from './i18n';
import { CameraSheet } from './photo';
import { openGallery } from './FileView';

export const CABLES = [['dc', 'DC кабель', 'От панелей до инвертора'], ['ac', 'AC кабель', 'От инвертора до подключения к сети'],
  ['ge', 'Заземление инвертора', 'От инвертора до контура заземления'], ['le', 'Заземление молниеотвода', 'От молниеотвода до контура заземления']];
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
const hy = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const digits = (v) => String(v).replace(/[^0-9.,]/g, '').replace(/([.,].*)[.,]/g, '$1').slice(0, 7);
export const measEmpty = () => ({ ph: 0, roofs: [{}], obst: [], obst_no: false, cab: {}, note: '', sketch: null });
export const measOpen = (f) => ({ ...measEmpty(), ...(f || {}), roofs: f && f.roofs && f.roofs.length ? f.roofs : [{}], obst: (f && f.obst) || [], cab: { ...((f && f.cab) || {}) }, note: (f && f.note) || '', sketch: f && f.sketch ? { path: f.sketch } : null });
// чего не хватает — подсказкой, отправке не мешает; чертёж и примечания — по желанию (запись 837)
export function measMiss(f, hec) {
  const m = [];
  if (!String(hec || '').trim()) m.push('код ՀԷՑ');
  if (!f.ph) m.push('фазы');
  if (!f.roofs.some((r) => num(r.l) && num(r.w))) m.push('размеры крыши');
  if (!f.obst_no && !f.obst.some((o) => num(o.l) || num(o.w) || num(o.h) || String(o.pos || '').trim())) m.push('препятствия');
  CABLES.forEach(([k, l]) => { if (f.cab[k] !== 'no' && !num(f.cab[k])) m.push(l); });
  return m;
}
export const measHas = (f) => !!(f && (f.ph || f.roofs.some((r) => num(r.l) || num(r.w) || num(r.h) || String(r.a || '')) || f.obst.length || f.obst_no || Object.keys(f.cab).some((k) => f.cab[k]) || String(f.note || '').trim() || f.sketch));
// то, что уходит в базу; чертёж уже загружен (path)
export const measOut = (f, sketch) => ({ ph: f.ph || null, roofs: f.roofs.map((r) => ({ l: r.l, w: r.w, h: r.h, a: r.a })), obst: f.obst.map((o) => ({ l: o.l, w: o.w, h: o.h, pos: o.pos })), obst_no: !!f.obst_no, cab: f.cab, note: f.note, sketch: sketch || null });
export async function measSave(leadId, f, uid) {
  let path = f.sketch && f.sketch.path;
  if (f.sketch && !path) { const { upFile } = require('./LeadsScreen'); const png = /\.png$/i.test(f.sketch.uri); path = await upFile(f.sketch.uri, uid, 'sk', png ? 'png' : 'jpg', png ? 'image/png' : 'image/jpeg'); }
  await rpc('lead_form_set', { p_id: leadId, p_form: measOut(f, path) });
}
const dk = (id) => 'meas_draft_v1:' + id;
export const measDraft = {
  get: async (id) => { try { const s = await AsyncStorage.getItem(dk(id)); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  set: (id, v) => { AsyncStorage.setItem(dk(id), JSON.stringify(v)).catch(() => {}); },
  del: (id) => { AsyncStorage.removeItem(dk(id)).catch(() => {}); },
};

/* ---------- рисование пальцем: лист в клетку, отмена, очистить ----------
   «По клеткам» (запись 838): после отрыва пальца линия сама становится ровной — углы садятся на узлы сетки, почти прямые
   отрезки делаются строго прямыми, почти замкнутая фигура замыкается, круглая остаётся кругом. «Свободно» — для цифр и подписей. */
const PAD = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>html,body{margin:0;height:100%;overflow:hidden;background:#fff;touch-action:none}canvas{display:block;touch-action:none}</style></head><body><canvas id="c"></canvas><script>
var c=document.getElementById('c'),x=c.getContext('2d'),d=Math.min(2,window.devicePixelRatio||1),S=[],cur=null,W=0,H=0,G=20,snap=true;
function send(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
function size(){W=innerWidth;H=innerHeight;c.width=W*d;c.height=H*d;c.style.width=W+'px';c.style.height=H+'px';draw()}
function draw(){x.setTransform(d,0,0,d,0,0);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.strokeStyle='#dde6e2';x.lineWidth=1;x.beginPath();for(var i=20;i<W;i+=20){x.moveTo(i,0);x.lineTo(i,H)}for(i=20;i<H;i+=20){x.moveTo(0,i);x.lineTo(W,i)}x.stroke();x.strokeStyle='#14211d';x.lineWidth=3;x.lineCap=x.lineJoin='round';S.concat(cur?[cur]:[]).forEach(function(p){x.beginPath();if(p.el){x.ellipse(p.el[0],p.el[1],p.el[2],p.el[3],0,0,7);x.stroke();return}x.moveTo(p[0][0],p[0][1]);if(p.length<2)x.lineTo(p[0][0]+.1,p[0][1]);for(var i=1;i<p.length;i++)x.lineTo(p[i][0],p[i][1]);x.stroke()})}
function pt(e){var t=e.touches?e.touches[0]:e;return[t.clientX,t.clientY]}
function dl(p,a,b){var X=b[0]-a[0],Y=b[1]-a[1],L=Math.sqrt(X*X+Y*Y);return L<1?Math.sqrt((p[0]-a[0])*(p[0]-a[0])+(p[1]-a[1])*(p[1]-a[1])):Math.abs(X*(a[1]-p[1])-(a[0]-p[0])*Y)/L}
function rdp(P,e){if(P.length<3)return P;var m=0,k=0,a=P[0],b=P[P.length-1];for(var i=1;i<P.length-1;i++){var q=dl(P[i],a,b);if(q>m){m=q;k=i}}return m>e?rdp(P.slice(0,k+1),e).slice(0,-1).concat(rdp(P.slice(k),e)):[a,b]}
function nd(v,M){return Math.max(0,Math.min(Math.floor(M/G)*G,Math.round(v/G)*G))}
function fix(p){var x0=1e9,y0=1e9,x1=-1,y1=-1,len=0;p.forEach(function(q,i){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1]);if(i)len+=Math.sqrt(Math.pow(q[0]-p[i-1][0],2)+Math.pow(q[1]-p[i-1][1],2))});
var a=p[0],b=p[p.length-1],big=Math.max(x1-x0,y1-y0),cl=big>G&&Math.sqrt(Math.pow(a[0]-b[0],2)+Math.pow(a[1]-b[1],2))<Math.max(G*1.2,big*.18);
if(cl){var w=(x1-x0)/2,h=(y1-y0)/2,cx=x0+w,cy=y0+h,dev=0;if(Math.min(w,h)>8){p.forEach(function(q){dev=Math.max(dev,Math.abs(Math.sqrt(Math.pow((q[0]-cx)/w,2)+Math.pow((q[1]-cy)/h,2))-1))});if(dev<.2){if(Math.max(w,h)/Math.min(w,h)<1.35){var z=Math.max(G/2,Math.round((w+h)/G)*G/2),q=z%G?G/2:0;return{el:[Math.round((cx-q)/G)*G+q,Math.round((cy-q)/G)*G+q,z,z]}}var l=nd(x0,W),r=Math.max(l+G,nd(x1,W)),t=nd(y0,H),o=Math.max(t+G,nd(y1,H));return{el:[(l+r)/2,(t+o)/2,(r-l)/2,(o-t)/2]}}}
var far=0,k=0;p.forEach(function(q,i){var z=Math.pow(q[0]-a[0],2)+Math.pow(q[1]-a[1],2);if(z>far){far=z;k=i}});p=rdp(p.slice(0,k+1),G*.6).slice(0,-1).concat(rdp(p.slice(k),G*.6))}else p=rdp(p,G*.6);
p=p.map(function(q){return[nd(q[0],W),nd(q[1],H)]});if(cl)p[p.length-1]=p[0].slice();
function al(u,v){var X=Math.abs(u[0]-v[0]),Y=Math.abs(u[1]-v[1]);if(Y&&Y<=G&&X>=G*3)v[1]=u[1];else if(X&&X<=G&&Y>=G*3)v[0]=u[0]}
var n=p.length;for(var i=1;i<n-(cl?1:0);i++)al(p[i-1],p[i]);if(cl)for(i=n-2;i>0;i--)al(p[i+1],p[i]);
var R=[p[0]];p.slice(1).forEach(function(q){var z=R[R.length-1];if(q[0]===z[0]&&q[1]===z[1])return;var y=R[R.length-2];if(y&&(z[0]-y[0])*(q[1]-z[1])===(z[1]-y[1])*(q[0]-z[0])&&(z[0]-y[0])*(q[0]-z[0])+(z[1]-y[1])*(q[1]-z[1])>0)R[R.length-1]=q;else R.push(q)});if(!cl&&R.length>1){hook(R[0],R[1]);hook(R[R.length-1],R[R.length-2])}return R}
// конец линии рядом со стеной дотягивается до неё (или не вылезает за неё)
function hook(e,f){var h=e[1]===f[1],v=e[0]===f[0],a=h?0:1,o=h?1:0,b=null;if(!h&&!v)return;S.forEach(function(P){if(P.el)return;for(var i=1;i<P.length;i++){var u=P[i-1],w=P[i];if(u[a]!==w[a]||e[o]<Math.min(u[o],w[o])||e[o]>Math.max(u[o],w[o]))continue;var d=Math.abs(u[a]-e[a]);if(d<=G&&u[a]!==f[a]&&(b===null||d<Math.abs(b-e[a])))b=u[a]}});if(b!==null)e[a]=b}
function dn(e){e.preventDefault();cur=[pt(e)];draw()}function mv(e){if(!cur)return;e.preventDefault();cur.push(pt(e));draw()}function up(){if(!cur)return;S.push(snap?fix(cur):cur);cur=null;draw();send({n:S.length})}
if('ontouchstart' in window){c.addEventListener('touchstart',dn,{passive:false});c.addEventListener('touchmove',mv,{passive:false});c.addEventListener('touchend',up);c.addEventListener('touchcancel',up)}else{c.addEventListener('mousedown',dn);addEventListener('mousemove',mv);addEventListener('mouseup',up)}
window.shapes=function(){return S};window.setSnap=function(v){snap=!!v};window.undo=function(){S.pop();draw();send({n:S.length})};window.wipe=function(){S=[];draw();send({n:0})};window.save=function(){draw();send({png:c.toDataURL('image/png')})};
addEventListener('resize',size);size();<\/script></body></html>`;
function SketchPad({ open, onClose, onDone }) {
  const ref = useRef(null);
  const [n, setN] = useState(0);
  const [snap, setSnap] = useState(true);
  useEffect(() => { if (open) { setN(0); setSnap(true); } }, [open]);
  const run = (js) => { if (ref.current && ref.current.injectJavaScript) ref.current.injectJavaScript(js + ';true;'); };
  const onMsg = async (e) => {
    let m = null; try { m = JSON.parse(e.nativeEvent.data); } catch (er) { return; }
    if (m.n !== undefined) setN(m.n);
    if (m.png) {
      try {
        const uri = FileSystem.cacheDirectory + 'sketch-' + Date.now() + '.png';
        await FileSystem.writeAsStringAsync(uri, String(m.png).split(',')[1], { encoding: FileSystem.EncodingType.Base64 });
        onDone(uri);
      } catch (er) { Alert.alert(tr('Не получилось'), String((er && er.message) || er)); }
    }
  };
  const close = () => (n ? Alert.alert(tr('Закрыть без сохранения?'), tr('Чертёж не сохранится.'), [{ text: tr('Нет'), style: 'cancel' }, { text: tr('Закрыть'), style: 'destructive', onPress: onClose }]) : onClose());
  const b = (icon, label, onPress) => <Tap onPress={onPress} disabled={!n} accessibilityRole="button" accessibilityLabel={label} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#e8efeb', alignItems: 'center', justifyContent: 'center', opacity: n ? 1 : 0.4 }}><Icon name={icon} size={22} color={C.pine} /></Tap>;
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#fff' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8 }}>
          <Tap onPress={close} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color={C.ink} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Чертёж')}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
          <Pill on={snap} t={tr('По клеткам')} onPress={() => { setSnap(true); run('setSnap(1)'); }} />
          <Pill on={!snap} t={tr('Свободно, для цифр')} onPress={() => { setSnap(false); run('setSnap(0)'); }} />
        </View>
        <View style={{ flex: 1, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
          {open ? <WebView ref={ref} source={{ html: PAD }} originWhitelist={['*']} javaScriptEnabled scrollEnabled={false} overScrollMode="never" onMessage={onMsg} style={{ flex: 1 }} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 }}>
          {b('arrow-undo', tr('Отменить линию'), () => run('undo()'))}
          {b('trash-outline', tr('Очистить лист'), () => run('wipe()'))}
          <Btn style={{ flex: 1 }} title={tr('Готово')} disabled={!n} onPress={() => run('save()')} />
        </View>
      </View>
    </Modal>
  );
}

/* ---------- поля ---------- */
const Box = ({ i3, title, right, children }) => (
  <View style={{ backgroundColor: '#fff', borderRadius: 22, padding: 13, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Icon3 name={i3} size={30} />
      <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 16.5 }}>{title}</Text>
      {right}
    </View>
    {children}
  </View>
);
const Num = ({ label, unit, v, on, a11y }) => (
  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
    <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5, fontWeight: '600' }}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f3', borderRadius: 14, paddingRight: 9 }}>
      <TextInput value={v == null ? '' : String(v).replace('.', ',')} onChangeText={(t) => on(digits(t))} keyboardType="decimal-pad" accessibilityLabel={a11y || label} style={{ flex: 1, minWidth: 0, minHeight: 48, paddingLeft: 12, paddingRight: 4, paddingVertical: 0, color: C.ink, fontSize: 18, fontWeight: '800' }} />
      <Text style={{ color: C.muted, fontSize: 13 }}>{unit}</Text>
    </View>
  </View>
);
const Add = ({ t, onPress }) => <Tap onPress={onPress} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 16, backgroundColor: '#e8efeb', flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={19} color={C.pine} /><Text style={{ color: C.pine, fontWeight: '800', fontSize: 14 }}>{t}</Text></Tap>;
const Del = ({ onPress, label }) => <Tap onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={18} color={C.bad} /></Tap>;
const Pill = ({ on, t, onPress, role = 'radio' }) => <Tap onPress={onPress} accessibilityRole={role} accessibilityState={role === 'radio' ? { selected: !!on } : { checked: !!on }} style={{ flex: 1, minHeight: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: on ? C.pine : '#f1f5f3' }}><Text style={{ color: on ? '#fff' : C.ink, fontWeight: '800', fontSize: 14.5, textAlign: 'center' }}>{t}</Text></Tap>;

export function MeasForm({ f, set, hec, setHec, url }) {
  const [pad, setPad] = useState(false);
  const [cam, setCam] = useState(false);
  const up = (k, i, o) => set({ ...f, [k]: f[k].map((x, j) => (j === i ? { ...x, ...o } : x)) });
  const rm = (k, i) => set({ ...f, [k]: f[k].filter((x, j) => j !== i) });
  const area = f.roofs.reduce((s, r) => s + num(r.l) * num(r.w), 0), sk = f.sketch && (f.sketch.uri || url);
  const miss = measMiss(f, hec);
  return (
    <View style={{ gap: 10 }}>
      <Box i3="doc" title={tr('Подключение')}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: '600' }}>{tr('Абонентский код ՀԷՑ')}</Text>
          <TextInput value={hec || ''} onChangeText={setHec} keyboardType="phone-pad" maxLength={40} accessibilityLabel={tr('Абонентский код ՀԷՑ')} style={{ minHeight: 48, borderRadius: 14, backgroundColor: '#f1f5f3', paddingHorizontal: 12, paddingVertical: 0, color: C.ink, fontSize: 17, fontWeight: '700' }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}><Pill on={f.ph === 1} t={tr('1 фаза')} onPress={() => set({ ...f, ph: 1 })} /><Pill on={f.ph === 3} t={tr('3 фазы')} onPress={() => set({ ...f, ph: 3 })} /></View>
      </Box>
      <Box i3="house" title={tr('Крыша')} right={area > 0 ? <Text style={{ color: C.ok, fontWeight: '800', fontSize: 15 }}>{hy(area)} {tr('м²')}</Text> : null}>
        {f.roofs.map((r, i) => (
          <View key={i} style={{ gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 10 : 0 }}>
            {f.roofs.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14 }}>{tr('Крыша')} {i + 1}</Text><Del label={tr('Убрать крышу')} onPress={() => rm('roofs', i)} /></View> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}><Num label={tr('Длина')} unit={tr('м')} v={r.l} on={(v) => up('roofs', i, { l: v })} /><Num label={tr('Ширина')} unit={tr('м')} v={r.w} on={(v) => up('roofs', i, { w: v })} /></View>
            <View style={{ flexDirection: 'row', gap: 8 }}><Num label={tr('Высота')} unit={tr('м')} v={r.h} on={(v) => up('roofs', i, { h: v })} /><Num label={tr('Угол наклона')} unit="°" v={r.a} on={(v) => up('roofs', i, { a: v })} /></View>
          </View>))}
        {f.roofs.length < 12 ? <Add t={tr('Ещё одна крыша')} onPress={() => set({ ...f, roofs: f.roofs.concat([{}]) })} /> : null}
      </Box>
      <Box i3="warn" title={tr('Препятствия')}>
        {f.obst.map((o, i) => (
          <View key={i} style={{ gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingTop: i ? 10 : 0 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <Num label={tr('Длина')} unit={tr('м')} v={o.l} on={(v) => up('obst', i, { l: v })} a11y={tr('Препятствие') + ' ' + (i + 1) + ', ' + tr('Длина')} /><Num label={tr('Ширина')} unit={tr('м')} v={o.w} on={(v) => up('obst', i, { w: v })} a11y={tr('Препятствие') + ' ' + (i + 1) + ', ' + tr('Ширина')} /><Num label={tr('Высота')} unit={tr('м')} v={o.h} on={(v) => up('obst', i, { h: v })} a11y={tr('Препятствие') + ' ' + (i + 1) + ', ' + tr('Высота')} />
            </View>
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <TextInput value={o.pos || ''} onChangeText={(v) => up('obst', i, { pos: v })} maxLength={200} placeholder={tr('Где находится: дымоход, север…')} placeholderTextColor="#7b8d87" accessibilityLabel={tr('Где находится')} style={{ flex: 1, minWidth: 0, minHeight: 46, borderRadius: 14, backgroundColor: '#f1f5f3', paddingHorizontal: 12, paddingVertical: 0, color: C.ink, fontSize: 15 }} />
              <Del label={tr('Убрать препятствие')} onPress={() => rm('obst', i)} />
            </View>
          </View>))}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {f.obst.length ? null : <Pill role="checkbox" on={f.obst_no} t={tr('Препятствий нет')} onPress={() => set({ ...f, obst_no: !f.obst_no })} />}
          {f.obst.length < 12 ? <View style={{ flex: 1 }}><Add t={f.obst.length ? tr('Ещё одно') : tr('Добавить')} onPress={() => set({ ...f, obst_no: false, obst: f.obst.concat([{}]) })} /></View> : null}
        </View>
      </Box>
      <Box i3="tape" title={tr('Длина кабелей')}>
        {CABLES.map(([k, l, s]) => { const no = f.cab[k] === 'no'; return (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: C.ink, fontWeight: '800', fontSize: 14 }}>{tr(l)}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{tr(s)}</Text></View>
            {no ? null : <View style={{ width: 84, flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f3', borderRadius: 14, paddingRight: 8 }}>
              <TextInput value={f.cab[k] == null ? '' : String(f.cab[k]).replace('.', ',')} onChangeText={(v) => set({ ...f, cab: { ...f.cab, [k]: digits(v) } })} keyboardType="decimal-pad" accessibilityLabel={tr(l)} style={{ flex: 1, minWidth: 0, minHeight: 46, paddingLeft: 10, paddingRight: 2, paddingVertical: 0, color: C.ink, fontSize: 17, fontWeight: '800' }} /><Text style={{ color: C.muted, fontSize: 13 }}>{tr('м')}</Text></View>}
            <Tap onPress={() => set({ ...f, cab: { ...f.cab, [k]: no ? '' : 'no' } })} accessibilityRole="checkbox" accessibilityState={{ checked: no }} accessibilityLabel={tr(l) + ': ' + tr('нет')} style={{ minWidth: 52, minHeight: 46, borderRadius: 14, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: no ? C.pine : '#f1f5f3' }}><Text style={{ color: no ? '#fff' : C.muted, fontWeight: '800', fontSize: 13 }}>{tr('нет')}</Text></Tap>
          </View>); })}
      </Box>
      <Box i3="chat" title={tr('Примечания')}>
        <TextInput value={f.note} onChangeText={(v) => set({ ...f, note: v })} multiline maxLength={2000} placeholder={tr('Что ещё важно знать')} placeholderTextColor="#7b8d87" accessibilityLabel={tr('Примечания')} style={{ minHeight: 84, borderRadius: 14, backgroundColor: '#f1f5f3', padding: 12, color: C.ink, fontSize: 15.5, textAlignVertical: 'top' }} />
      </Box>
      <Box i3="blueprint" title={tr('Чертёж')} right={f.sketch ? <Del label={tr('Убрать чертёж')} onPress={() => set({ ...f, sketch: null })} /> : <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('по желанию')}</Text>}>
        {sk ? <Image source={{ uri: sk }} resizeMode="contain" accessibilityLabel={tr('Чертёж')} style={{ width: '100%', height: 220, borderRadius: 14, backgroundColor: '#f1f5f3' }} /> : f.sketch ? <Muted>{tr('Чертёж приложен')}</Muted> : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[['pencil', 'Нарисовать пальцем', () => setPad(true)], ['camera', 'Сфотографировать лист', () => setCam(true)]].map(([ic, l, on]) => (
            <Tap key={ic} onPress={on} accessibilityRole="button" accessibilityLabel={tr(l)} style={{ flex: 1, minHeight: 72, borderRadius: 18, backgroundColor: '#f1f5f3', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 6 }}><Icon name={ic} size={23} color={C.pine} /><Text style={{ color: C.ink, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>{tr(l)}</Text></Tap>))}
        </View>
      </Box>
      {miss.length ? <View style={{ backgroundColor: C.sunSoft, borderRadius: 18, padding: 12 }}><Text style={{ color: C.ink, fontSize: 13.5, lineHeight: 19 }}><Text style={{ fontWeight: '800' }}>{tr('Осталось заполнить')}{'՝ '}</Text>{miss.map((x) => tr(x)).join(', ')}</Text></View>
        : <View style={{ backgroundColor: '#dcf5e6', borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="checkmark-circle" size={20} color={C.ok} /><Text style={{ color: C.ink, fontWeight: '800', fontSize: 14 }}>{tr('Бланк заполнен')}</Text></View>}
      <SketchPad open={pad} onClose={() => setPad(false)} onDone={(uri) => { setPad(false); set({ ...f, sketch: { uri } }); }} />
      <CameraSheet visible={cam} title={tr('Чертёж')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); set({ ...f, sketch: { uri } }); }} />
    </View>
  );
}

/* ---------- готовый бланк: просмотр, правка ---------- */
const m = (v) => (num(v) ? hy(num(v)) + ' ' + tr('м') : '—');
function MeasView({ d, url }) {
  const f = d.form, line = (k, v, i) => <View key={i == null ? k : 'n' + i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line }}><Text style={{ flex: 1, color: C.muted, fontSize: 14 }}>{k}</Text><Text style={{ color: C.ink, fontWeight: '800', fontSize: 14.5, textAlign: 'right', maxWidth: '58%' }}>{v}</Text></View>;
  const area = (f.roofs || []).reduce((s, r) => s + num(r.l) * num(r.w), 0);
  return (
    <View style={{ gap: 10 }}>
      <Box i3="doc" title={tr('Подключение')}>
        <View>{line(tr('Клиент'), d.client_name || '—')}{d.phone ? line(tr('Телефон'), d.phone) : null}{d.address ? line(tr('Адрес'), d.address) : null}{line(tr('Абонентский код ՀԷՑ'), d.hec || '—')}{line(tr('Фазы'), f.ph ? String(f.ph) : '—')}{line('GPS', d.lat != null ? Number(d.lat).toFixed(5) + ', ' + Number(d.lng).toFixed(5) : '—')}</View>
      </Box>
      {(f.roofs || []).length ? <Box i3="house" title={tr('Крыша')} right={area > 0 ? <Text style={{ color: C.ok, fontWeight: '800', fontSize: 15 }}>{hy(area)} {tr('м²')}</Text> : null}>
        <View>{f.roofs.map((r, i) => line(m(r.l) + ' × ' + m(r.w), tr('высота') + ' ' + m(r.h) + ', ' + tr('угол') + ' ' + (r.a != null ? hy(num(r.a)) + '°' : '—'), i))}</View></Box> : null}
      {(f.obst || []).length || f.obst_no ? <Box i3="warn" title={tr('Препятствия')}>{f.obst_no ? <Muted>{tr('Препятствий нет')}</Muted> : <View>{f.obst.map((o, i) => line([o.l, o.w, o.h].map(m).join(' × '), o.pos || '—', i))}</View>}</Box> : null}
      {f.cab ? <Box i3="tape" title={tr('Длина кабелей')}><View>{CABLES.map(([k, l]) => line(tr(l), f.cab[k] === 'no' ? tr('нет') : m(f.cab[k])))}</View></Box> : null}
      {f.note ? <Box i3="chat" title={tr('Примечания')}><Text style={{ color: C.ink, fontSize: 15.5 }}>{f.note}</Text></Box> : null}
      {f.sketch ? <Box i3="blueprint" title={tr('Чертёж')}>{url ? <Tap onPress={() => openGallery([{ path: f.sketch, name: tr('Чертёж'), url }], 0)} accessibilityRole="button" accessibilityLabel={tr('Открыть чертёж')}><Image source={{ uri: url }} resizeMode="contain" style={{ width: '100%', height: 240, borderRadius: 14, backgroundColor: '#f1f5f3' }} /></Tap> : <Muted>{tr('Чертёж приложен')}</Muted>}</Box> : null}
      {f.by ? <Muted style={{ textAlign: 'center' }}>{tr('Заполнил')}{'՝ '}{f.by}{f.at ? ', ' + String(f.at).slice(8, 10) + '.' + String(f.at).slice(5, 7) + '.' + String(f.at).slice(2, 4) : ''}</Muted> : null}
    </View>
  );
}
function MeasSheet({ d, uid, onClose, onDone }) {
  const [ed, setEd] = useState(null);
  const [hec, setHec] = useState('');
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const sk = d && d.form && d.form.sketch;
  useEffect(() => { let on = true; setUrl(null); setEd(d && !d.form ? measEmpty() : null); setHec((d && d.hec) || ''); if (sk) supabase.storage.from('photos').createSignedUrl(sk, 3600).then((r) => { if (on && r && r.data) setUrl(r.data.signedUrl); }, () => {}); return () => { on = false; }; }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => (ed && measHas(ed) ? Alert.alert(tr('Закрыть без сохранения?'), tr('Изменения в бланке не сохранятся.'), [{ text: tr('Нет'), style: 'cancel' }, { text: tr('Закрыть'), style: 'destructive', onPress: onClose }]) : onClose());
  const save = async () => {
    if (!measHas(ed)) return Alert.alert(tr('Бланк замера'), tr('Заполните хотя бы один пункт'));
    setBusy(true);
    try {
      await measSave(d.lead_id, ed, uid);
      if (hec.trim() && hec.trim() !== (d.hec || '')) await rpc('lead_doc_set', { p_id: d.lead_id, p_key: 'hec', p_value: hec.trim() });
      flash(tr('Сохранено')); onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), tr(String((e && e.message) || e))); } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!d} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#eef4f1' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff' }}>
          <Tap onPress={close} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color={C.ink} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Бланк замера')}</Text>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, paddingBottom: 24 }}>
          {!d ? null : ed ? <MeasForm f={ed} set={setEd} hec={hec} setHec={setHec} url={url} /> : <MeasView d={d} url={url} />}
        </ScrollView>
        <View style={{ padding: 14, backgroundColor: '#fff' }}>{ed ? <Btn big title={tr('Сохранить бланк')} onPress={save} busy={busy} /> : <Btn big kind="ghost" icon="create-outline" title={tr('Исправить')} onPress={() => setEd(measOpen(d.form))} />}</View>
      </View>
    </Modal>
  );
}
// строка «Бланк замера» на странице клиента и в сведениях объекта; без 32u или без заявки её просто нет
export function MeasRow({ lead, place, uid, canFill = true, style }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => { try { const r = await supabase.rpc('lead_form_get', { p_lead: lead || null, p_place: place || null }); setD(r && r.data && !r.data.error ? r.data : null); } catch (e) {} }, [lead, place]);
  useEffect(() => { load(); }, [load]);
  if (!d || (!d.form && !canFill)) return null;
  const miss = d.form ? measMiss(measOpen(d.form), d.hec) : null;
  return (
    <>
      <Tap onPress={() => setOpen(d)} accessibilityRole="button" accessibilityLabel={tr('Бланк замера')} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 12 }, style]}>
        <Icon3 name="tape" size={34} />
        <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }}>{tr('Бланк замера')}</Text>
          <Text numberOfLines={1} style={{ color: !miss ? C.muted : miss.length ? C.warn : C.ok, fontSize: 12.5, fontWeight: '600' }}>{!miss ? tr('ещё не заполнен') : miss.length ? tr('Осталось заполнить') + '՝ ' + miss.length : tr('заполнен')}</Text></View>
        <Icon name="chevron-forward" size={19} color={C.muted} />
      </Tap>
      <MeasSheet d={open} uid={uid} onClose={() => setOpen(null)} onDone={() => { setOpen(null); load(); }} />
    </>
  );
}
