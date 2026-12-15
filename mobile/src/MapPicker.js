// Выбор места на карте: полноэкранная карта OpenStreetMap, булавку можно перетащить или поставить касанием.
import React, { useMemo, useRef, useState } from 'react';
import { Modal, View, Text, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { C, Btn, Tap, Icon, Muted } from './ui';
import { tr } from './i18n';

const YEREVAN = { lat: 40.1811, lng: 44.5136 };

const page = (lat, lng) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>html,body,#m{height:100%;margin:0}#e{display:none;position:absolute;inset:0;background:#f4f8f6;color:#123a33;font:16px sans-serif;align-items:center;justify-content:center;text-align:center;padding:24px;z-index:9999}</style></head>
<body><div id="m"></div><div id="e">Map</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
function send(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
if(!window.L){document.getElementById('e').style.display='flex';send({err:'load'})}
else{
  var m=L.map('m',{zoomControl:true}).setView([${lat},${lng}],17);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
  var k=L.marker([${lat},${lng}],{draggable:true}).addTo(m);
  function out(){var p=k.getLatLng();send({lat:+p.lat.toFixed(6),lng:+p.lng.toFixed(6)})}
  k.on('dragend',out);
  m.on('click',function(e){k.setLatLng(e.latlng);out()});
  out();
}
</script></body></html>`;

export function MapPicker({ open, start, onClose, onPick }) {
  const s = start && start.lat != null ? start : YEREVAN;
  const html = useMemo(() => page(s.lat, s.lng), [open, s.lat, s.lng]);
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
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ paddingTop: 36, paddingHorizontal: 12, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Tap onPress={close} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={24} color={C.pine} /></Tap>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Укажите место на карте')}</Text>
            <Muted>{tr('Коснитесь карты или перетащите булавку')}</Muted>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          {open ? <WebView source={{ html }} onMessage={onMsg} originWhitelist={['*']} javaScriptEnabled domStorageEnabled style={{ flex: 1 }} /> : null}
          {!ready && !fail ? <View pointerEvents="none" style={{ position: 'absolute', top: 12, alignSelf: 'center' }}><ActivityIndicator color={C.pine} /></View> : null}
        </View>
        <View style={{ padding: 14, gap: 8, backgroundColor: '#fff' }}>
          {fail ? <Muted style={{ textAlign: 'center' }}>{tr('Карта не загрузилась. Проверьте интернет и откройте снова.')}</Muted> : null}
          <Btn big title={tr('Готово')} disabled={!pt} onPress={() => { const p = pt; close(); onPick(p); }} />
        </View>
      </View>
    </Modal>
  );
}
