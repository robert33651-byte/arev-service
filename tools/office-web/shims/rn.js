// react-native для браузера: react-native-web + то, чего в нём нет (окна вопросов, «назад», поле ввода, ширина столбца).
import React, { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as RNW from 'react-native-web';
import { memUrl } from './expo-file-system';
export * from 'react-native-web';
export { Alert } from './alert';

// Экран приложения — столбец, а не всё окно: расчёты ширины в коде телефона берут ширину столбца.
export const COL = 860;
export function useWindowDimensions() {
  const get = () => ({ width: Math.min(window.innerWidth, window.innerWidth >= 1000 ? COL : 700), height: window.innerHeight, scale: 1, fontScale: 1 });
  const [d, setD] = useState(get);
  useEffect(() => { const f = () => setD(get()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return d;
}

// Кнопка «назад» браузера = кнопка «назад» телефона
const backs = [];
export const BackHandler = {
  addEventListener: (_n, f) => { backs.push(f); return { remove: () => { const i = backs.indexOf(f); if (i >= 0) backs.splice(i, 1); } }; },
  removeEventListener: () => {}, exitApp: () => {},
};
const modals = [];
export const goBack = () => {
  if (modals.length) { const m = modals[modals.length - 1]; if (m.current) m.current(); return true; }
  for (let i = backs.length - 1; i >= 0; i--) { try { if (backs[i]()) return true; } catch (e) {} }
  return false;
};
export function initBack() {
  history.pushState({ a: 1 }, '');
  window.addEventListener('popstate', () => { goBack(); history.pushState({ a: 1 }, ''); });
}

export function Modal({ visible, onRequestClose, children, transparent, ...p }) {
  const cl = useRef(onRequestClose); cl.current = onRequestClose;
  useEffect(() => { if (!visible) return undefined; modals.push(cl); return () => { const i = modals.indexOf(cl); if (i >= 0) modals.splice(i, 1); }; }, [visible]);
  const box = useRef(null);
  return (
    <RNW.Modal {...p} transparent visible={visible} animationType={p.animationType === 'none' ? 'none' : 'fade'} onRequestClose={onRequestClose}>
      <RNW.View ref={box} dataSet={{ m: transparent ? 'sheet' : 'page' }} style={{ flex: 1 }}>{children}</RNW.View>
    </RNW.Modal>
  );
}

const srcOf = (s) => {
  if (!s) return s;
  if (typeof s === 'string') return { uri: s };
  if (s.default) return { uri: s.default };
  if (s.uri) return { ...s, uri: memUrl(s.uri) };
  return s;
};
export const Image = forwardRef((p, r) => <RNW.Image ref={r} {...p} source={srcOf(p.source)} />);
Image.getSize = RNW.Image.getSize; Image.prefetch = RNW.Image.prefetch;

// Поле ввода: многострочное растёт само; onWebEnter — отправка по Enter (новая строка — Shift+Enter)
export const TextInput = forwardRef(({ onWebEnter, multiline, onKeyPress, style, ...p }, r) => {
  const el = useRef(null);
  const set = (n) => { el.current = n; if (typeof r === 'function') r(n); else if (r) r.current = n; };
  const fit = () => { const n = el.current; if (!multiline || !n || !n.style) return; n.style.height = 'auto'; n.style.height = n.scrollHeight + 'px'; };
  useLayoutEffect(fit, [p.value, multiline]);
  const key = (e) => {
    const k = e.nativeEvent;
    if (onWebEnter && k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); onWebEnter(); }
    if (onKeyPress) onKeyPress(e);
  };
  return <RNW.TextInput ref={set} {...p} {...(multiline ? { rows: 1 } : null)} multiline={multiline} onKeyPress={onWebEnter || onKeyPress ? key : undefined} style={[{ outlineStyle: 'none' }, style]} />;
});

export const Vibration = { vibrate() {}, cancel() {} };
export const NativeModules = {};
export const PermissionsAndroid = { request: async () => 'granted', PERMISSIONS: {}, RESULTS: {} };
// лента прокрутки приходит внутрь RefreshControl — его дело только показать её (данные обновляются сами)
export const RefreshControl = ({ children }) => children || null;
