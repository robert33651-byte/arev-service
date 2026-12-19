// Просмотр файлов внутри приложения (3.2): фото, видео и PDF открываются поверх экрана, без браузера.
// Остальные форматы (Word, Excel, чертежи) скачиваются и открываются программой телефона через «открыть с помощью».
import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Image, Pressable, ActivityIndicator, Alert, Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { Video, ResizeMode } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { C, Icon, Tap } from './ui';
import { tr } from './i18n';

const IMG = /\.(jpe?g|png|webp|gif|heic)$/i, VID = /\.(mp4|mov|m4v|3gp|webm|mkv)$/i, PDF = /\.pdf$/i;
const MIME = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', csv: 'text/csv', zip: 'application/zip', dwg: 'application/acad', dxf: 'application/dxf' };
export const fileKind = (name, mime) => {
  const n = String(name || '');
  if (IMG.test(n) || /^image\//.test(mime || '')) return 'image';
  if (VID.test(n) || /^video\//.test(mime || '')) return 'video';
  if (PDF.test(n) || mime === 'application/pdf') return 'pdf';
  return 'other';
};

let setter = null;
// открыть файл: { url, name, mime, title }
export function openFile(f) {
  if (!f || !f.url) return;
  const kind = fileKind(f.name || f.url.split('?')[0], f.mime);
  if (kind === 'other') return openOutside(f);
  if (setter) setter({ ...f, kind }); else Linking.openURL(f.url).catch(() => {});
}

// форматы, которые телефон не покажет внутри приложения: скачать и отдать программе телефона
async function openOutside(f) {
  try {
    if (setter) setter({ kind: 'wait', name: f.name });
    const clean = String(f.name || 'file').replace(/[^\w.\-\u0400-\u058F ]+/g, '_').slice(-80) || 'file';
    const ext = (/\.([a-z0-9]{1,5})$/i.exec(clean) || [])[1];
    const dest = FileSystem.cacheDirectory + 'open-' + Date.now() + '-' + clean;
    const r = await FileSystem.downloadAsync(f.url, dest);
    const uri = await FileSystem.getContentUriAsync(r.uri);
    if (setter) setter(null);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, flags: 1, type: f.mime || MIME[String(ext || '').toLowerCase()] || '*/*' });
  } catch (e) {
    if (setter) setter(null);
    Alert.alert(tr('Не получилось'), tr('На телефоне нет программы для этого файла.'));
  }
}

// страница для PDF: pdf.js рисует страницы на холсте; сам файл берётся по подписанной ссылке
const pdfHtml = (url) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4,user-scalable=yes">
<style>html,body{margin:0;background:#2b3a36}canvas{display:block;width:100%;height:auto;margin:0 0 8px;background:#fff}#m{color:#fff;font:15px sans-serif;padding:24px;text-align:center}</style></head><body><div id="m">…</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script>(function(){var m=document.getElementById('m');function fail(e){m.textContent='PDF';window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('fail')}
try{pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
pdfjsLib.getDocument(${JSON.stringify(url)}).promise.then(function(d){m.remove();window.ReactNativeWebView&&window.ReactNativeWebView.postMessage('pages:'+d.numPages);var i=1;(function next(){if(i>d.numPages||i>60)return;d.getPage(i).then(function(p){var v=p.getViewport({scale:2}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;document.body.appendChild(c);p.render({canvasContext:c.getContext('2d'),viewport:v}).promise.then(function(){i++;next()})})})()},fail)}catch(e){fail(e)}})();</script></body></html>`;

export function FileViewHost() {
  const [f, setF] = useState(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { setter = (x) => { setBad(false); setF(x); }; return () => { setter = null; }; }, []);
  const close = () => setF(null);
  const outside = () => { const x = f; setF(null); if (x) openOutside({ ...x, kind: undefined }); };
  return (
    <Modal visible={!!f} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(8,20,17,0.96)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 6 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: '#fff', fontWeight: '700', fontSize: 15, paddingLeft: 8 }}>{f ? f.title || f.name || '' : ''}</Text>
          {f && (f.kind === 'pdf' || f.kind === 'video') ? <Tap onPress={outside} accessibilityRole="button" accessibilityLabel={tr('Открыть в другой программе')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name="open-outline" size={22} color="#fff" /></Tap> : null}
          <Tap onPress={close} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color="#fff" /></Tap>
        </View>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {!f ? null : f.kind === 'wait' ? <View style={{ alignItems: 'center', gap: 10 }}><ActivityIndicator color="#fff" size="large" /><Text style={{ color: '#fff' }}>{tr('Скачиваю файл…')}</Text></View>
            : f.kind === 'image' ? <Pressable style={{ flex: 1, justifyContent: 'center' }} onPress={close}><Image source={{ uri: f.url }} style={{ width: '100%', height: '92%' }} resizeMode="contain" /></Pressable>
            : f.kind === 'video' ? <Video source={{ uri: f.url }} style={{ width: '100%', height: '92%' }} useNativeControls shouldPlay resizeMode={ResizeMode.CONTAIN} onError={() => setBad(true)} />
            : bad ? null : <WebView source={{ html: pdfHtml(f.url), baseUrl: 'https://localhost/' }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled mixedContentMode="always" setBuiltInZoomControls setDisplayZoomControls={false} style={{ flex: 1, backgroundColor: '#2b3a36' }} onMessage={(e) => { if (e.nativeEvent.data === 'fail') setBad(true); }} onError={() => setBad(true)} />}
          {f && bad ? (
            <View style={{ alignItems: 'center', gap: 12, padding: 24 }}>
              <Text style={{ color: '#fff', textAlign: 'center', fontSize: 15 }}>{tr('Не удалось показать файл здесь.')}</Text>
              <Tap onPress={outside} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 20, borderRadius: 18, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.sunInk, fontWeight: '800' }}>{tr('Открыть в другой программе')}</Text></Tap>
            </View>) : null}
        </View>
      </View>
    </Modal>
  );
}
