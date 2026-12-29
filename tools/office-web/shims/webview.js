// Встроенные страницы: карта и PDF. Разметка карты целиком наша (в неё подставляются только числа и постоянная подпись), Leaflet лежит рядом.
// Чужой HTML сюда не давать: рамка того же сайта — иначе сервер карт не отдаёт плитки (ему нужен адрес сайта).
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
const BOOT = '<script>window.ReactNativeWebView={postMessage:function(m){parent.postMessage({__wv:String(m)},"*")}};addEventListener("message",function(e){if(e.source===parent&&e.data&&e.data.__js)(0,eval)(e.data.__js)});</script>';
export const WebView = forwardRef(({ source, onMessage, style }, r) => {
  const f = useRef(null), cb = useRef(onMessage); cb.current = onMessage;
  useEffect(() => { const h = (e) => { if (f.current && e.source === f.current.contentWindow && e.data && e.data.__wv != null && cb.current) cb.current({ nativeEvent: { data: e.data.__wv } }); }; window.addEventListener('message', h); return () => window.removeEventListener('message', h); }, []);
  useImperativeHandle(r, () => ({ injectJavaScript: (js) => f.current && f.current.contentWindow.postMessage({ __js: js }, '*') }), []);
  const html = source && source.html, doc = useMemo(() => (html ? html.replace(/https:\/\/unpkg\.com\/leaflet@[\d.]+\/dist\//g, 'a/').replace(/<head[^>]*>/i, (m) => m + BOOT) : null), [html]);
  const st = { border: 0, width: '100%', height: '100%', flex: 1, minHeight: 0, background: doc ? 'transparent' : '#fff' };
  return doc ? <iframe ref={f} title="map" srcDoc={doc} style={st} /> : <iframe ref={f} title="file" src={source && source.uri} style={st} />;
});
export default WebView;
