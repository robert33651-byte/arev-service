// Прослойка «react-native → DOM» только для проверки экранов в песочнице. В приложение НЕ попадает.
import React, { createContext, useContext, useRef, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
const InText = createContext(false);
const UNITLESS = { flex: 1, flexGrow: 1, flexShrink: 1, opacity: 1, zIndex: 1, fontWeight: 1, aspectRatio: 1, lineHeight: 0 };
function val(v) { return v && typeof v === 'object' && typeof v.__get === 'function' ? v.__get() : v; }
export function flat(s) { if (!s) return {}; if (Array.isArray(s)) return s.reduce((a, x) => Object.assign(a, flat(x)), {}); return s; }
function css(style, isText) {
  const s = flat(style), o = {};
  const px = (k, v) => (typeof v === 'number' && !UNITLESS[k] ? v + 'px' : v);
  for (const k of Object.keys(s)) {
    let v = val(s[k]); if (v === undefined || v === null) continue;
    if (v && typeof v === 'object' && v.__interp) v = v.__interp();
    switch (k) {
      case 'paddingHorizontal': o.paddingLeft = o.paddingRight = px(k, v); break;
      case 'paddingVertical': o.paddingTop = o.paddingBottom = px(k, v); break;
      case 'marginHorizontal': o.marginLeft = o.marginRight = px(k, v); break;
      case 'marginVertical': o.marginTop = o.marginBottom = px(k, v); break;
      case 'borderWidth': o.borderWidth = px(k, v); o.borderStyle = 'solid'; break;
      case 'borderTopWidth': case 'borderBottomWidth': case 'borderLeftWidth': case 'borderRightWidth': o[k] = px(k, v); o.borderStyle = 'solid'; break;
      case 'shadowColor': case 'shadowOffset': case 'shadowOpacity': case 'shadowRadius': case 'elevation': case 'includeFontPadding': case 'textAlignVertical': case 'resizeMode': break;
      case 'transform': o.transform = (Array.isArray(v) ? v : [v]).map((t) => Object.keys(t).map((n) => { const x = val(t[n]); const u = /rotate|skew/.test(n) ? (typeof x === 'number' ? 'deg' : '') : (/scale/.test(n) ? '' : 'px'); return n + '(' + x + (typeof x === 'number' ? u : '') + ')'; }).join(' ')).join(' '); break;
      case 'flex': if (v > 0) { o.flexGrow = v; o.flexShrink = 1; o.flexBasis = '0%'; } else { o.flexGrow = 0; o.flexShrink = 0; } break;
      case 'fontFamily': o.fontFamily = v; break;
      case 'fontWeight': o.fontWeight = v; break;
      case 'letterSpacing': o.letterSpacing = px(k, v); break;
      default: o[k] = px(k, v);
    }
  }
  return o;
}
const base = { borderWidth: 0, borderStyle: 'solid', borderColor: 'transparent', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'relative', minWidth: 0, minHeight: 0, flexShrink: 0, alignItems: 'stretch', alignContent: 'flex-start' };
export const StyleSheet = { create: (o) => o, flatten: flat, absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, hairlineWidth: 1 };
export const View = forwardRef(function View({ style, children, pointerEvents, onLayout, testID, ...r }, ref) {
  const st = Object.assign({}, base, css(style)); if (pointerEvents === 'none') st.pointerEvents = 'none';
  return <div ref={ref} data-rn="View" data-testid={testID} style={st}>{children}</div>;
});
export function Text({ style, children, numberOfLines, onPress, selectable, allowFontScaling, adjustsFontSizeToFit, ...r }) {
  const inside = useContext(InText);
  const st = Object.assign({ boxSizing: 'border-box', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'Roboto, system-ui, sans-serif', fontSize: '14px', color: '#000', margin: 0 }, inside ? { display: 'inline' } : { display: 'block' }, css(style, true));
  if (numberOfLines) { st.display = '-webkit-box'; st.WebkitLineClamp = numberOfLines; st.WebkitBoxOrient = 'vertical'; st.overflow = 'hidden'; }
  const Tag = inside ? 'span' : 'div';
  return <InText.Provider value={true}><Tag data-rn="Text" style={st} onClick={onPress}>{children}</Tag></InText.Provider>;
}
export const Pressable = forwardRef(function Pressable({ style, children, onPress, onLongPress, disabled, hitSlop, android_ripple, accessibilityLabel, testID, onPressIn, onPressOut, ...r }, ref) {
  const [pressed, setP] = useState(false);
  const st = Object.assign({}, base, { cursor: disabled ? 'default' : 'pointer', userSelect: 'none' }, css(typeof style === 'function' ? style({ pressed }) : style));
  return <div ref={ref} role="button" aria-label={accessibilityLabel} aria-disabled={!!disabled} data-rn="Pressable" data-testid={testID} style={st}
    onClick={(e) => { if (onPress) { e.stopPropagation(); if (!disabled) onPress(e); } }} onMouseDown={() => setP(true)} onMouseUp={() => setP(false)} onMouseLeave={() => setP(false)}>{typeof children === 'function' ? children({ pressed }) : children}</div>;
});
export const ScrollView = forwardRef(function ScrollView({ style, contentContainerStyle, children, horizontal, refreshControl, showsVerticalScrollIndicator, showsHorizontalScrollIndicator, keyboardShouldPersistTaps, onScroll, scrollEventThrottle, onContentSizeChange, ...r }, ref) {
  const el = useRef(null);
  useImperativeHandle(ref, () => ({ scrollTo: (o) => { if (el.current) el.current.scrollTop = (o && o.y) || 0; }, scrollToEnd: () => { if (el.current) el.current.scrollTop = 1e9; } }));
  const st = Object.assign({}, base, { flexShrink: 1, overflowY: horizontal ? 'hidden' : 'auto', overflowX: horizontal ? 'auto' : 'hidden', flexDirection: horizontal ? 'row' : 'column' }, css(style));
  const cs = Object.assign({}, base, { flexDirection: horizontal ? 'row' : 'column', flexGrow: 1 }, css(contentContainerStyle));
  return <div ref={el} data-rn="ScrollView" style={st} onScroll={(e) => onScroll && onScroll({ nativeEvent: { contentOffset: { x: e.target.scrollLeft, y: e.target.scrollTop }, contentSize: { height: e.target.scrollHeight }, layoutMeasurement: { height: e.target.clientHeight } } })}><div style={cs}>{children}</div></div>;
});
export const TextInput = forwardRef(function TextInput({ style, value, defaultValue, onChangeText, onChange, placeholder, placeholderTextColor, keyboardType, secureTextEntry, multiline, editable, maxLength, autoFocus, onSubmitEditing, onFocus, onBlur, numberOfLines, returnKeyType, autoCapitalize, autoCorrect, selectTextOnFocus, ...r }, ref) {
  const st = Object.assign({ boxSizing: 'border-box', fontFamily: 'Roboto, system-ui, sans-serif', fontSize: '14px', border: 'none', outline: 'none', background: 'transparent', padding: 0, margin: 0, minWidth: 0, resize: 'none', flexShrink: 0 }, css(style));
  const common = { 'data-rn': 'TextInput', 'aria-label': r.accessibilityLabel, placeholder, disabled: editable === false, maxLength, autoFocus, style: st, onFocus, onBlur,
    onChange: (e) => { onChangeText && onChangeText(e.target.value); onChange && onChange(e); }, value: value === undefined ? undefined : value, defaultValue };
  const im = keyboardType === 'numeric' || keyboardType === 'number-pad' ? 'numeric' : keyboardType === 'phone-pad' ? 'tel' : undefined;
  if (multiline) return <textarea ref={ref} rows={numberOfLines || 3} {...common} />;
  return <input ref={ref} type={secureTextEntry ? 'password' : 'text'} inputMode={im} {...common} onKeyDown={(e) => { if (e.key === 'Enter' && onSubmitEditing) onSubmitEditing(); }} />;
});
export function Image({ source, style, resizeMode }) {
  const st = Object.assign({ display: 'block', boxSizing: 'border-box' }, css(style), { objectFit: resizeMode === 'contain' ? 'contain' : resizeMode === 'stretch' ? 'fill' : 'cover' });
  const uri = source && typeof source === 'object' ? source.uri : typeof source === 'string' ? source : 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  return <img data-rn="Image" src={uri} style={st} alt="" />;
}
export function Modal({ visible, children, onRequestClose, transparent, animationType }) {
  if (!visible) return null;
  return <div data-rn="Modal" style={{ position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000, display: 'flex', flexDirection: 'column', background: transparent ? 'rgba(0,0,0,0)' : '#fff' }}>{children}</div>;
}
export function ActivityIndicator({ size, color }) { return <div data-rn="Spinner" style={{ width: size === 'large' ? 36 : 20, height: size === 'large' ? 36 : 20, border: '3px solid ' + (color || '#888'), borderTopColor: 'transparent', borderRadius: '50%', boxSizing: 'border-box' }} />; }
export const RefreshControl = () => null;
export const SafeAreaView = View;
export const StatusBar = { currentHeight: 0 };
export const Vibration = { vibrate() {} };
export const Platform = { OS: 'android', Version: 34, select: (o) => (o.android !== undefined ? o.android : o.default) };
export const Dimensions = { get: () => ({ width: window.innerWidth, height: window.innerHeight, scale: 1, fontScale: 1 }) };
export const Keyboard = { dismiss() {}, addListener: () => ({ remove() {} }) };
export const Linking = { openURL: async (u) => { (window.__LINKS = window.__LINKS || []).push(u); }, openSettings: async () => { (window.__LINKS = window.__LINKS || []).push('settings:'); }, canOpenURL: async () => true, getInitialURL: async () => null };
export const AppState = { currentState: 'active', addEventListener: (t, f) => { (window.__APPSTATE = window.__APPSTATE || []).push(f); return { remove() {} }; } };
export const BackHandler = { addEventListener: (t, f) => { (window.__BACK = window.__BACK || []).push(f); return { remove() { window.__BACK = (window.__BACK || []).filter((x) => x !== f); } }; }, exitApp() {} };
export function useWindowDimensions() { return { width: window.innerWidth, height: window.innerHeight, scale: 1, fontScale: 1 }; }
// Alert — настоящее окошко на странице, чтобы видеть его на снимках; нажатия: window.__alertPress(i)
export const Alert = { alert(title, msg, buttons) { const b = buttons && buttons.length ? buttons : [{ text: 'OK' }]; window.__ALERT = { title, msg, buttons: b }; (window.__ALERTS = window.__ALERTS || []).push({ title, msg, buttons: b.map((x) => x.text) }); window.__alertRender && window.__alertRender(); } };
window.__alertPress = (i) => { const a = window.__ALERT; window.__ALERT = null; window.__alertRender && window.__alertRender(); const b = a && a.buttons[i]; if (b && b.onPress) b.onPress(); };
export function AlertHost() { const [, f] = useState(0); useEffect(() => { window.__alertRender = () => f((x) => x + 1); return () => { window.__alertRender = null; }; }, []);
  const a = window.__ALERT; if (!a) return null;
  return <div id="rn-alert" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 5000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}><div style={{ background: '#fff', borderRadius: 14, padding: 20, maxWidth: 320, width: '100%', fontFamily: 'Roboto,sans-serif' }}><div style={{ fontWeight: 700, fontSize: 17 }}>{a.title}</div>{a.msg ? <div style={{ marginTop: 8, fontSize: 14 }}>{a.msg}</div> : null}<div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 16 }}>{a.buttons.map((b, i) => <div key={i} role="button" data-alert-btn={i} onClick={() => window.__alertPress(i)} style={{ padding: '8px 10px', fontWeight: 600, cursor: 'pointer', color: b.style === 'destructive' ? '#c23d2c' : '#123a33' }}>{b.text}</div>)}</div></div></div>; }
// ---- Animated: без анимации, значения сразу конечные ----
class Value { constructor(v) { this.v = v; this.l = []; } setValue(v) { this.v = v; this.l.forEach((f) => f({ value: v })); } __get() { return this.v; } addListener(f) { this.l.push(f); return String(this.l.length); } removeListener() {} removeAllListeners() { this.l = []; } stopAnimation(cb) { cb && cb(this.v); } setOffset() {} flattenOffset() {}
  interpolate(c) { const me = this; return { __src: me, __get() { return this.__interp(); }, __interp() { const x = me.v, i = c.inputRange, o = c.outputRange; let k = 0; while (k < i.length - 2 && x > i[k + 1]) k++; const t = Math.max(0, Math.min(1, (x - i[k]) / (i[k + 1] - i[k] || 1))); const a = o[k], b = o[k + 1]; if (typeof a === 'number') return a + (b - a) * t; return t < 0.5 ? a : b; }, interpolate: me.interpolate.bind(me) }; } }
const anim = (v, c) => ({ start(cb) { v.setValue(c.toValue); cb && cb({ finished: true }); }, stop() {}, reset() {} });
const grp = (arr) => ({ start(cb) { arr.forEach((a) => a.start()); cb && cb({ finished: true }); }, stop() {}, reset() {} });
function collectVals(style, out) { const f = flat(style); Object.keys(f).forEach((k) => { const v = f[k]; if (v instanceof Value) out.push(v); else if (v && v.__src) out.push(v.__src); else if (k === 'transform' && Array.isArray(v)) v.forEach((t) => Object.keys(t).forEach((n) => { const x = t[n]; if (x instanceof Value) out.push(x); else if (x && x.__src) out.push(x.__src); })); }); return out; }
function wrapAnim(C) { return function AnimW(props) { const [, f] = useState(0); const vals = collectVals(props.style, []); useEffect(() => { const hs = vals.map((v) => { const fn = () => f((x) => x + 1); v.l.push(fn); return [v, fn]; }); return () => hs.forEach(([v, fn]) => { v.l = v.l.filter((x) => x !== fn); }); }, [vals.length]); return <C {...props} />; }; }
const AView = wrapAnim(View), AText = wrapAnim(Text), AImage = wrapAnim(Image);
export const Animated = { Value, ValueXY: Value, View: AView, Text: AText, Image: AImage, ScrollView,
  timing: anim, spring: anim, decay: anim, sequence: grp, parallel: grp, stagger: (d, a) => grp(a), loop: (a) => ({ start() {}, stop() {}, reset() {} }), delay: () => ({ start(cb) { cb && cb({ finished: true }); } }),
  createAnimatedComponent: (C) => wrapAnim(C), event: () => () => {}, add: (a, b) => new Value((val(a) || 0) + (val(b) || 0)), multiply: (a, b) => new Value((val(a) || 0) * (val(b) || 0)) };
export const Easing = new Proxy({}, { get: () => (() => (x) => x) });
export const PixelRatio = { get: () => 1, getFontScale: () => 1 };
export const NativeModules = {}; export const useColorScheme = () => 'light';
export default { View, Text, Pressable, ScrollView, TextInput, Image, Modal, StyleSheet, Platform, Alert, Animated };
export const KeyboardAvoidingView = View;
export const TouchableOpacity = Pressable; export const TouchableWithoutFeedback = Pressable;
export const Switch = ({ value, onValueChange }) => <Pressable onPress={() => onValueChange && onValueChange(!value)} style={{ width: 40, height: 22, borderRadius: 11, backgroundColor: value ? '#2c8a57' : '#999' }} />;
export function FlatList({ data, renderItem, keyExtractor, ListEmptyComponent, ListHeaderComponent, ListFooterComponent, style, contentContainerStyle }) { return <ScrollView style={style} contentContainerStyle={contentContainerStyle}>{ListHeaderComponent ? (typeof ListHeaderComponent === 'function' ? <ListHeaderComponent /> : ListHeaderComponent) : null}{(data || []).map((it, i) => <React.Fragment key={keyExtractor ? keyExtractor(it, i) : i}>{renderItem({ item: it, index: i })}</React.Fragment>)}{!(data || []).length && ListEmptyComponent ? (typeof ListEmptyComponent === 'function' ? <ListEmptyComponent /> : ListEmptyComponent) : null}{ListFooterComponent ? (typeof ListFooterComponent === 'function' ? <ListFooterComponent /> : ListFooterComponent) : null}</ScrollView>; }
export const Share = { share: async () => ({}) }; export const LayoutAnimation = { configureNext() {}, Presets: {} }; export const UIManager = { setLayoutAnimationEnabledExperimental() {} };
export const I18nManager = { isRTL: false }; export const PanResponder = { create: () => ({ panHandlers: {} }) };
