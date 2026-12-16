// Выбор места объекта: полноэкранная карта OpenStreetMap. Булавка ставится касанием карты или перетаскивается;
// сверху два шага, над булавкой подпись, внизу одна кнопка подтверждения. MiniMap — маленькая карта с уже выбранной точкой.
import React, { useMemo, useRef, useState } from 'react';
import { Modal, View, Text, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { C, Btn, Tap, Icon, Muted } from './ui';
import { tr } from './i18n';

const YEREVAN = { lat: 40.1811, lng: 44.5136 };
const esc = (s) => String(s).replace(/[<>&"']/g, '');

const page = (lat, lng, zoom, label, fixed) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}#e{display:none;position:absolute;inset:0;background:#f4f8f6;color:#123a33;font:16px sans-serif;align-items:center;justify-content:center;text-align:center;padding:24px;z-index:9999}
.pin{width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#d4372c;border:3px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.45)}
.lb.leaflet-tooltip{background:#123a33;color:#fff;border:0;border-radius:999px;font:700 13px sans-serif;padding:6px 12px;box-shadow:0 6px 12px rgba(0,0,0,.35)}.lb.leaflet-tooltip:before{display:none}</style></head>
<body><div id="m"></div><div id="e">Map</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
function send(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
if(!window.L){document.getElementById('e').style.display='flex';send({err:'load'})}
else{
  var fixed=${fixed ? 'true' : 'false'};
  var m=L.map('m',{zoomControl:!fixed,dragging:!fixed,touchZoom:!fixed,doubleClickZoom:!fixed,scrollWheelZoom:!fixed,boxZoom:!fixed,keyboard:!fixed,attributionControl:!fixed}).setView([${lat},${lng}],${zoom});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
  var ic=L.divIcon({className:'',html:'<div class="pin"></div>',iconSize:[30,30],iconAnchor:[15,30]});
  var k=L.marker([${lat},${lng}],{draggable:!fixed,icon:ic}).addTo(m);
  ${label ? `k.bindTooltip('${esc(label)}',{permanent:true,direction:'top',offset:[0,-34],className:'lb'});` : ''}
  function out(){var p=k.getLatLng();send({lat:+p.lat.toFixed(6),lng:+p.lng.toFixed(6)})}
  if(!fixed){k.on('dragend',out);m.on('click',function(e){k.setLatLng(e.latlng);out()})}
  out();
}
</script></body></html>`;

// маленькая неподвижная карта с выбранной точкой
export function MiniMap({ point, height = 150 }) {
  const html = useMemo(() => (point ? page(point.lat, point.lng, 16, '', true) : ''), [point && point.lat, point && point.lng]);
  if (!point) return null;
  return (
    <View pointerEvents="none" style={{ height, borderRadius: 18, overflow: 'hidden', backgroundColor: '#e6ece9' }}>
      <WebView source={{ html }} originWhitelist={['*']} javaScriptEnabled scrollEnabled={false} style={{ flex: 1 }} />
    </View>
  );
}

// gps: карта открыта на текущем месте телефона (кнопка «Я сейчас на объекте») — текст первого шага другой
export function MapPicker({ open, start, gps, onClose, onPick }) {
  const s = start && start.lat != null ? start : YEREVAN;
  const html = useMemo(() => page(s.lat, s.lng, start && start.lat != null ? 17 : 12, tr('Объект здесь'), false), [open, s.lat, s.lng]);
  const [pt, setPt] = useState(null);
  const [fail, setFail] = useState(false);
  const [ready, setReady] = useState(false);
  const got = useRef(false);
  const onMsg = (e) => {
    try {
      const d = JSON.parse(e.nativeEvent.data);
      if (d.err) { setFail(true); return; }
      if (typeof d.lat === 'number') { setPt({ lat: d.lat, lng: d.lng }); if (!got.current) { got.current = true; setReady(true); } }
    } catch (x) {}
  };
  const close = () => { got.current = false; setPt(null); setFail(false); setReady(false); onClose(); };
  const step = (n, t) => (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{n}</Text></View>
      <Text style={{ flex: 1, color: C.ink, fontSize: 14, lineHeight: 19 }}>{t}</Text>
    </View>);
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#eef3f0' }}>
        <View style={{ paddingTop: 36, paddingHorizontal: 12, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Tap onPress={close} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={24} color={C.pine} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr('Где находится объект?')}</Text>
        </View>
        <View style={{ marginHorizontal: 12, marginBottom: 8, backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 8 }}>
          {step(1, gps ? tr('Карта открыта на вашем текущем месте. Проверьте: булавка стоит на нужном доме? Если нет — коснитесь правильного места.') : tr('Двигайте карту и коснитесь нужного места — красная булавка встанет туда. Булавку можно перетащить.'))}
          {step(2, tr('Нажмите «Подтвердить это место».'))}
        </View>
        <View style={{ flex: 1 }}>
          {open ? <WebView source={{ html }} onMessage={onMsg} originWhitelist={['*']} javaScriptEnabled domStorageEnabled style={{ flex: 1 }} /> : null}
          {!ready && !fail ? <View pointerEvents="none" style={{ position: 'absolute', top: 12, alignSelf: 'center' }}><ActivityIndicator color={C.pine} /></View> : null}
        </View>
        <View style={{ padding: 14, gap: 8, backgroundColor: '#fff' }}>
          {fail ? <Muted style={{ textAlign: 'center' }}>{tr('Карта не загрузилась. Проверьте интернет и откройте снова.')}</Muted> : null}
          <Btn big icon="checkmark" title={tr('Подтвердить это место')} disabled={!pt} onPress={() => { const p = pt; close(); onPick(p); }} />
        </View>
      </View>
    </Modal>
  );
}
