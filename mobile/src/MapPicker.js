// Выбор места объекта: полноэкранная карта OpenStreetMap. Булавка ставится касанием карты или перетаскивается;
// сверху два шага, над булавкой подпись, внизу одна кнопка подтверждения. MiniMap — маленькая карта с уже выбранной точкой.
import React, { useMemo, useRef, useState } from 'react';
import { Modal, View, Text, TextInput, ActivityIndicator, Alert, Keyboard } from 'react-native';
import { WebView } from 'react-native-webview';
import { C, Btn, Tap, Icon, Muted } from './ui';
import { getFix } from './device';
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
  window.goTo=function(a,b){k.setLatLng([a,b]);m.setView([a,b],17);out()};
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
// Координаты, вставленные текстом: 40°13'36.4"N 44°35'33.5"E, 40.2268, 44.5926 или ссылка Google Maps.
export function parseCoords(v) {
  const t = String(v || '').trim().replace(/[′’‘`]/g, "'").replace(/[″“”]/g, '"').replace(/''/g, '"');
  if (!t) return null;
  const ok = (la, ln) => (isFinite(la) && isFinite(ln) && la >= 38 && la <= 42 && ln >= 43 && ln <= 47.5 ? { lat: la, lng: ln } : null);
  const dms = /(\d{1,3})\s*°\s*(\d{1,2})\s*'\s*(\d{1,2}(?:[.,]\d+)?)\s*"?\s*([NSEWnsew])?/g;
  const P = []; let m;
  while ((m = dms.exec(t))) P.push({ v: (+m[1] + +m[2] / 60 + parseFloat(String(m[3]).replace(',', '.')) / 3600) * (/[SWsw]/.test(m[4] || '') ? -1 : 1), h: (m[4] || '').toUpperCase() });
  if (P.length >= 2) { const a = P[0], b = P[1]; return a.h === 'E' || a.h === 'W' ? ok(b.v, a.v) : ok(a.v, b.v); }
  const g = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || t.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) || t.match(/^(-?\d{1,2}[.,]\d{3,})\s*[,; ]\s*(-?\d{1,3}[.,]\d{3,})$/);
  if (g) return ok(parseFloat(String(g[1]).replace(',', '.')), parseFloat(String(g[2]).replace(',', '.')));
  return null;
}

export function MapPicker({ open, start, gps, onClose, onPick }) {
  const s = start && start.lat != null ? start : YEREVAN;
  const html = useMemo(() => page(s.lat, s.lng, start && start.lat != null ? 17 : 12, tr('Объект здесь'), false), [open, s.lat, s.lng]);
  const [pt, setPt] = useState(null);
  const [fail, setFail] = useState(false);
  const [ready, setReady] = useState(false);
  const got = useRef(false);
  const web = useRef(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState(null);   // null — не искали, [] — ничего не нашли
  const [sBusy, setSBusy] = useState(false);
  // поиск по адресу: вместо того чтобы двигать карту пальцами
  const find = async () => {
    const t = q.trim(); if (t.length < 3 || sBusy) return;
    const c = parseCoords(t);
    if (c) { Keyboard.dismiss(); go(c); return; }   // вставили координаты — сразу ставим булавку
    Keyboard.dismiss(); setSBusy(true);
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=am&accept-language=hy&q=' + encodeURIComponent(t), { headers: { 'User-Agent': 'ArevService/3.1 (worker app)' } });
      const j = await r.json();
      const L = (Array.isArray(j) ? j : []).map((x) => ({ lat: +x.lat, lng: +x.lon, name: String(x.display_name || '').replace(/, Հայաստան$|, Armenia$/, '') })).filter((x) => isFinite(x.lat) && isFinite(x.lng));
      setHits(L);
      if (L.length === 1) go(L[0]);
    } catch (e) { setHits([]); } finally { setSBusy(false); }
  };
  const go = (h) => { if (web.current) web.current.injectJavaScript('window.goTo&&window.goTo(' + h.lat + ',' + h.lng + ');true;'); setHits(null); };
  const onMsg = (e) => {
    try {
      const d = JSON.parse(e.nativeEvent.data);
      if (d.err) { setFail(true); return; }
      if (typeof d.lat === 'number') { setPt({ lat: d.lat, lng: d.lng }); if (!got.current) { got.current = true; setReady(true); } }
    } catch (x) {}
  };
  const close = () => { got.current = false; setPt(null); setFail(false); setReady(false); setQ(''); setHits(null); onClose(); };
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
        <View style={{ marginHorizontal: 12, marginBottom: 8, backgroundColor: '#fff', borderRadius: 18, padding: 10, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput value={q} onChangeText={(v) => { setQ(v); if (hits) setHits(null); }} onSubmitEditing={find} returnKeyType="search" placeholder={tr('Адрес или координаты')} placeholderTextColor="#7b8d87"
              accessibilityLabel={tr('Адрес для поиска')} style={{ flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: '#f1f5f3', paddingHorizontal: 14, color: C.ink, fontSize: 16 }} />
            <Btn title={tr('Найти')} icon="search" busy={sBusy} disabled={q.trim().length < 3} onPress={find} />
          </View>
          {hits && !hits.length ? <Muted>{tr('Адрес не найден. Напишите иначе или отметьте место на карте пальцем.')}</Muted> : null}
          {hits && hits.length > 1 ? hits.slice(0, 4).map((h, i) => (
            <Tap key={i} onPress={() => go(h)} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 14, backgroundColor: '#f1f5f3', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="location" size={18} color={C.pine} /><Text numberOfLines={2} style={{ flex: 1, color: C.ink, fontSize: 14 }}>{h.name}</Text>
            </Tap>)) : null}
          {hits ? null : <Muted>{gps ? tr('Карта открыта на вашем месте. Если булавка стоит не там — впишите адрес или коснитесь нужного места.') : tr('Впишите адрес или коснитесь нужного места на карте, затем подтвердите.')}</Muted>}
        </View>
        <View style={{ flex: 1 }}>
          {open ? <WebView ref={web} source={{ html }} onMessage={onMsg} originWhitelist={['*']} javaScriptEnabled domStorageEnabled style={{ flex: 1 }} /> : null}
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

// Блок выбора места для любой формы: «Я сейчас на месте» или «Выбрать на карте» (с поиском по адресу); после выбора — мини-карта
export function PlacePick({ value, onChange }) {
  const [map, setMap] = useState(null);
  const [busy, setBusy] = useState(false);
  const here = async () => {
    setBusy(true);
    try { const f = await getFix(); setMap({ gps: true, start: { lat: f.lat, lng: f.lng } }); }
    catch (e) { Alert.alert(tr('Место'), tr('Не удалось определить место. Выберите его на карте.')); setMap({ gps: false, start: null }); }
    finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      {value ? (
        <>
          <View>
            <MiniMap point={value} />
            <View style={{ position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.ok, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5 }}><Icon name="checkmark" size={15} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{tr('Место отмечено')}</Text></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn style={{ flex: 1 }} kind="ghost" icon="location" title={tr('Изменить место')} onPress={() => setMap({ gps: false, start: value })} />
            <Btn kind="ghost" icon="trash-outline" title={tr('Убрать')} onPress={() => onChange(null)} />
          </View>
        </>
      ) : (
        <>
          <Btn kind="dark" icon="location" title={tr('Я сейчас на месте')} busy={busy} onPress={here} />
          <Btn kind="ghost" icon="map-outline" title={tr('Выбрать место на карте')} onPress={() => setMap({ gps: false, start: null })} />
        </>
      )}
      <MapPicker open={!!map} gps={map && map.gps} start={map ? map.start : null} onClose={() => setMap(null)} onPick={(p) => { onChange({ lat: p.lat, lng: p.lng }); }} />
    </View>
  );
}
