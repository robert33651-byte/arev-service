import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet, Animated, Easing, Vibration } from 'react-native';

import { tr } from './i18n';
import { Icon3 } from './icons3';
// Стиль «стекло»: светлый серо-зелёный фон, полупрозрачные белые карточки, тёмно-зелёные кнопки, жёлтый — только главное действие.
// bg прозрачный: под всеми экранами лежит общий фон <Bg/>.
export const C = {
  bg: 'transparent', surface: 'rgba(255,255,255,0.58)', surface2: 'rgba(255,255,255,0.78)', ink: '#10302a', muted: '#3d5550', line: 'rgba(18,58,51,0.14)',
  glassLine: 'rgba(255,255,255,0.9)', solid: '#ffffff',
  pine: '#123a33', pineInk: '#e8f1ed', sun: '#e9a11b', sunInk: '#2e1f00', sunSoft: '#fdf1d8',
  ok: '#2c8a57', okSoft: '#e1f2e8', warn: '#b86d06', warnSoft: '#fbeedb', bad: '#c23d2c', badSoft: '#fbe4e0', info: '#2c67a6', infoSoft: '#e2ecf7',
};

// Короткая вибрация при нажатии: работник чувствует, что нажал
export const buzz = (ms = 12) => { try { Vibration.vibrate(ms); } catch (e) {} };

// Нажимаемая область: слегка сжимается под пальцем
const APressable = Animated.createAnimatedComponent(Pressable);
export function Tap({ onPress, disabled, style, children, quiet, scale = 0.97, ...p }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <APressable {...p} disabled={disabled} onPressIn={() => to(scale)} onPressOut={() => to(1)}
      onPress={onPress ? (e) => { if (!quiet) buzz(); onPress(e); } : undefined}
      style={[style, { opacity: disabled ? 0.45 : 1, transform: [{ scale: v }] }]}>
      {children}
    </APressable>
  );
}

// Общий фон: плавный переход от светлого к серо-зелёному (полосами — без дополнительных библиотек)
const mix = (a, b, t) => 'rgb(' + [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)).join(',') + ')';
const G0 = [231, 238, 234], G1 = [194, 210, 202], G2 = [150, 174, 163];
const BANDS = Array.from({ length: 40 }, (_, i) => { const t = i / 39; return t < 0.5 ? mix(G0, G1, t * 2) : mix(G1, G2, (t - 0.5) * 2); });
export function Bg() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{BANDS.map((c, i) => <View key={i} style={{ flex: 1, backgroundColor: c }} />)}</View>;
}

// Появление экрана: лёгкий сдвиг и проявление
export function Fade({ k, children, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { v.setValue(0); Animated.timing(v, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [k]);
  return <Animated.View style={[{ flex: 1, opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }, style]}>{children}</Animated.View>;
}

// Круг из 60 штрихов: закрашенная часть = прошедшая доля рабочего дня
export function Ring({ size = 140, part = 0, children, color = C.sun }) {
  const n = Math.max(0, Math.min(60, Math.round(part * 60)));
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  const len = size * 0.115, w = Math.max(2, size * 0.018);
  return (
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
      {Array.from({ length: 60 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: (size - w) / 2, top: 0, width: w, height: size, alignItems: 'center', transform: [{ rotate: i * 6 + 'deg' }] }}>
          <View style={{ width: w, height: len, borderRadius: w / 2, backgroundColor: i < n ? color : 'rgba(18,58,51,0.26)' }} />
        </View>
      ))}
      {children}
    </Animated.View>
  );
}

// Короткое «готово» с галочкой поверх экрана: flash('Запрос отправлен')
let flashFn = null;
export const flash = (text) => { if (flashFn) flashFn(String(text || '')); };
export function FlashHost() {
  const [text, setText] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef(null);
  useEffect(() => {
    flashFn = (x) => {
      clearTimeout(t.current); setText(x); buzz(25); v.setValue(0);
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 10 }).start();
      t.current = setTimeout(() => Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setText(null)), 1500);
    };
    return () => { flashFn = null; clearTimeout(t.current); };
  }, []);
  if (text == null) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.View style={{ backgroundColor: C.pine, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 26, alignItems: 'center', gap: 10, maxWidth: '80%', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={34} color="#fff" /></View>
        {text ? <Text style={{ color: C.pineInk, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{text}</Text> : null}
      </Animated.View>
    </View>
  );
}

// Окно сверху экрана: выезжает, держится несколько секунд, закрывается нажатием. banner('Одобрено · 3 000 ֏', ['В кассе останется՝ …'])
let bannerFn = null;
export const banner = (title, lines) => { if (bannerFn) bannerFn({ title: String(title || ''), lines: (lines || []).filter(Boolean).map(String) }); };
export function BannerHost() {
  const [b, setB] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const t = useRef(null);
  const hide = () => { clearTimeout(t.current); Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setB(null)); };
  useEffect(() => {
    bannerFn = (x) => {
      clearTimeout(t.current); setB(x); buzz(25); v.setValue(0);
      Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
      t.current = setTimeout(hide, 7000);
    };
    return () => { bannerFn = null; clearTimeout(t.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingTop: 34, paddingHorizontal: 10, zIndex: 50, elevation: 50 }}>
      <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) }] }}>
        <Pressable onPress={hide} accessibilityRole="button" style={{ backgroundColor: C.pine, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 12, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={25} color="#fff" /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {b.title ? <Text style={{ color: C.pineInk, fontSize: 15.5, fontWeight: '800' }}>{b.title}</Text> : null}
            {b.lines.map((l, i) => <Text key={i} style={{ color: C.pineInk, fontSize: i === 0 ? 15 : 13.5, fontWeight: i === 0 ? '800' : '600', opacity: i === 0 ? 1 : 0.85 }}>{l}</Text>)}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

// Заглушка на время загрузки: мигающие контуры карточек
export function Skeleton({ rows = 4 }) {
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => { const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(v, { toValue: 0.45, duration: 700, useNativeDriver: true })])); a.start(); return () => a.stop(); }, []);
  return (
    <View style={{ flex: 1, padding: 16, gap: 14 }}>
      {Array.from({ length: rows }, (_, i) => <Animated.View key={i} style={{ height: i === 0 ? 150 : 76, borderRadius: 24, backgroundColor: C.surface, borderWidth: 1, borderColor: C.glassLine, opacity: v }} />)}
    </View>
  );
}

// Круглая стеклянная кнопка с иконкой (назад, звонок)
export function RoundBtn({ icon, onPress, label, dark }) {
  return (
    <Tap onPress={onPress} hitSlop={8} accessibilityLabel={label} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: dark ? C.pine : C.surface, borderWidth: dark ? 0 : 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={22} color={dark ? C.pineInk : C.pine} />
    </Tap>
  );
}

// Эмодзи в начале подписи кнопки заменяется настоящим значком: старые экраны писали «📷 Добавить фото»
const EMO = { '📷': 'camera', '📍': 'location', '🗺': 'navigate', '🎤': 'mic', '⏹': 'stop', '📎': 'attach', '📄': 'document-text', '🛒': 'cart', '✅': 'checkmark', '✓': 'checkmark', '⚠️': 'm:alert', '📐': 'm:ruler', '💬': 'm:message-text', '⏳': 'hourglass', '🔥': 'm:fire' };
export function emoIcon(title) {
  const t = String(title == null ? '' : title);
  for (const k of Object.keys(EMO)) if (t.startsWith(k)) return { icon: EMO[k], title: t.slice(k.length).replace(/^\uFE0F?\s*/, '') };
  return { icon: null, title: t };
}
export function Btn({ title: title0, onPress, kind = 'primary', disabled, busy, big, style, icon: icon0, i3 }) {
  const e = icon0 ? { icon: icon0, title: title0 } : emoIcon(title0), icon = e.icon, title = e.title;
  const bg = kind === 'primary' ? C.sun : kind === 'dark' ? C.pine : kind === 'danger' ? C.badSoft : C.surface;
  const fg = kind === 'primary' ? C.sunInk : kind === 'dark' ? C.pineInk : kind === 'danger' ? C.bad : C.pine;
  const line = kind === 'ghost' || kind === 'plain' || kind === 'line';
  return (
    <Tap onPress={onPress} disabled={disabled || busy}
      style={[s.btn, { backgroundColor: bg, minHeight: big ? 56 : 48, borderRadius: big ? 28 : 24 }, line && { borderWidth: 1.5, borderColor: C.pine }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          {i3 ? <Icon3 name={i3} size={28} /> : icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <Text style={[s.btnT, { color: fg, fontSize: big ? 16.5 : 15, textAlign: 'center', flexShrink: 1 }]}>{title}</Text>
        </View>
      )}
    </Tap>
  );
}

export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
export const H1 = ({ children }) => <Text style={s.h1}>{children}</Text>;
export const H2 = ({ children }) => <Text style={s.h2}>{children}</Text>;
export const Label = ({ children }) => <Text style={s.label}>{children}</Text>;
export const Muted = ({ children, style }) => <Text style={[s.muted, style]}>{children}</Text>;
export const T = ({ children, style }) => <Text style={[s.t, style]}>{children}</Text>;

export function Field({ label, ...p }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={s.flabel}>{label}</Text> : null}
      <TextInput placeholderTextColor="#7b8d87" style={s.inp} {...p} />
    </View>
  );
}

export function Flag({ kind = 'note', children }) {
  const m = { bad: [C.badSoft, C.bad], warn: [C.warnSoft, C.warn], ok: [C.okSoft, C.ok], note: [C.surface, C.muted] }[kind];
  return (
    <View style={[s.flag, { backgroundColor: m[0] }]}>
      <Text style={{ color: m[1], fontSize: 14, lineHeight: 19 }}>{children}</Text>
    </View>
  );
}

export function Chip({ kind = 'note', children }) {
  const m = { bad: [C.badSoft, C.bad], warn: [C.warnSoft, C.warn], ok: [C.okSoft, C.ok], info: [C.infoSoft, C.info], note: [C.surface2, C.muted] }[kind];
  return (
    <View style={{ backgroundColor: m[0], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: m[1], fontSize: 12, fontWeight: '700' }}>{children}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  btnT: { fontWeight: '800' },
  card: { backgroundColor: C.surface, borderRadius: 24, borderWidth: 1, borderColor: C.glassLine, padding: 16, gap: 10 },
  h1: { fontSize: 22, fontWeight: '700', color: C.ink },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink },
  label: { fontSize: 12.5, fontWeight: '700', color: C.muted },
  muted: { fontSize: 14, color: C.muted, lineHeight: 19 },
  t: { fontSize: 15, color: C.ink, lineHeight: 21 },
  flabel: { fontSize: 13, fontWeight: '600', color: C.muted },
  inp: { borderWidth: 1, borderColor: C.glassLine, backgroundColor: C.surface2, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  flag: { borderRadius: 16, padding: 12 },
});

/* ---------- иконки, плитки, нижнее меню ---------- */
// Значки — залитые Material Design Icons, тот же набор, что в прототипе. Старые имена (Ionicons) переводятся таблицей;
// «m:имя» — значок Material напрямую. Чего нет в таблице — рисуется прежним набором.
const MDI = {
  'chevron-forward': 'chevron-right', 'chevron-back': 'chevron-left', 'arrow-back': 'arrow-left', 'arrow-forward': 'arrow-right',
  checkmark: 'check-bold', 'checkmark-circle': 'check-circle', 'checkmark-done': 'check-all', 'ellipse-outline': 'circle-outline',
  checkbox: 'checkbox-marked', 'square-outline': 'checkbox-blank-outline', close: 'close', add: 'plus-thick', send: 'send',
  call: 'phone', 'trash-outline': 'trash-can-outline', time: 'clock', 'time-outline': 'clock-outline', hourglass: 'timer-sand',
  calendar: 'calendar', 'shield-checkmark': 'shield-check', 'shield-checkmark-outline': 'shield-check-outline',
  mic: 'microphone', 'mic-outline': 'microphone-outline', stop: 'stop', play: 'play', pause: 'pause',
  camera: 'camera', 'camera-outline': 'camera-outline', 'image-outline': 'image-outline', attach: 'paperclip',
  'document-text': 'file-document', 'eye-outline': 'eye-outline', 'cloud-offline': 'cloud-off-outline', language: 'translate',
  home: 'home-variant', 'home-outline': 'home-variant-outline', business: 'home-city', 'business-outline': 'home-city-outline',
  person: 'account', 'person-outline': 'account-outline', people: 'account-group', 'people-outline': 'account-group-outline',
  'person-circle-outline': 'account-circle-outline', sunny: 'white-balance-sunny',
  water: 'gas-station', 'water-outline': 'gas-station', cart: 'cart', 'receipt-outline': 'cart', wallet: 'wallet',
  'cash-outline': 'cash-multiple', location: 'map-marker', navigate: 'navigation-variant',
  construct: 'wrench', 'construct-outline': 'wrench', hammer: 'hammer', 'clipboard-outline': 'ruler',
  briefcase: 'briefcase', 'briefcase-outline': 'briefcase-outline', 'help-circle': 'help-circle',
  'chatbubble-ellipses-outline': 'message-text', cube: 'package-variant-closed', bus: 'truck', 'ellipsis-horizontal': 'dots-horizontal',
};
export const Icon = ({ name, size = 22, color = C.ink, style }) => {
  const n = String(name || '');
  const m = n.startsWith('m:') ? n.slice(2) : MDI[n];
  return m ? <MaterialCommunityIcons name={m} size={size} color={color} style={style} /> : <Ionicons name={n} size={size} color={color} style={style} />;
};

// Плитка с цифрой: «Фото работ 3»
// подписи показателей всегда с заглавной буквы
export const cap = (s) => (typeof s === 'string' && s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export function Tile({ icon, value, label, tone = 'note', onPress }) {
  const fg = { ok: C.ok, warn: C.warn, bad: C.bad, info: C.info, note: C.ink }[tone];
  return (
    <Tap onPress={onPress} disabled={!onPress} style={[u.tile, { backgroundColor: C.surface }]}>
      <Icon name={icon} size={20} color={fg} />
      <Text style={{ fontSize: 22, fontWeight: '800', color: fg, marginTop: 6 }} numberOfLines={1}>{value}</Text>
      <Text style={{ fontSize: 12.5, color: C.muted }} numberOfLines={2}>{cap(label)}</Text>
    </Tap>
  );
}

// Главное действие: большая жёлтая кнопка во всю ширину
export function Action({ icon, title, sub, onPress, kind = 'plain' }) {
  const primary = kind === 'primary';
  return (
    <Tap onPress={onPress} style={[u.action, primary ? { backgroundColor: C.sun } : { backgroundColor: C.surface, borderWidth: 1, borderColor: C.glassLine }]}>
      <View style={[u.actIc, { backgroundColor: primary ? 'rgba(255,255,255,0.45)' : 'rgba(18,58,51,0.1)' }]}>
        <Icon name={icon} size={24} color={primary ? C.sunInk : C.pine} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, fontWeight: '800', color: primary ? C.sunInk : C.ink }}>{title}</Text>
        {sub ? <Text style={{ fontSize: 12.5, color: primary ? C.sunInk : C.muted }} numberOfLines={2}>{sub}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={22} color={primary ? C.sunInk : C.muted} />
    </Tap>
  );
}

// Плитка действия в сетке 3×N, с необязательным счётчиком
export function GridTile({ icon, title, onPress, badge, hot }) {
  return (
    <Tap onPress={onPress} style={[u.gtile, hot && { backgroundColor: C.sunSoft, borderColor: C.sun }]}>
      <Icon name={icon} size={20} color={C.pine} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: C.ink, textAlign: 'center' }} numberOfLines={2}>{title}</Text>
      {badge ? <View style={u.gbadge}><Text style={{ color: C.sunInk, fontSize: 11.5, fontWeight: '800' }}>{badge}</Text></View> : null}
    </Tap>
  );
}

// Строка списка с иконкой слева
export function Row({ icon, iconColor = C.pine, title, sub, right, onPress, last }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [u.row, !last && { borderBottomWidth: 1, borderBottomColor: C.line }, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[u.rowIc, { backgroundColor: 'rgba(18,58,51,0.1)' }]}><Icon name={icon} size={18} color={iconColor} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, color: C.ink, fontWeight: '600' }}>{title}</Text>
        {sub ? <Text style={{ fontSize: 13, color: C.muted }}>{sub}</Text> : null}
      </View>
      {right}
      {onPress && !right ? <Icon name="chevron-forward" size={18} color={C.muted} /> : null}
    </Pressable>
  );
}

// Пункт чек-листа
export function Check({ done, text, sub }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 4 }}>
      <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={done ? C.ok : C.muted} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, color: done ? C.muted : C.ink, textDecorationLine: done ? 'line-through' : 'none' }}>{text}</Text>
        {sub ? <Text style={{ fontSize: 12.5, color: C.muted }}>{sub}</Text> : null}
      </View>
    </View>
  );
}

export const TABS = [['home', 'Главная', 'home'], ['tasks', 'Задачи', 'checkbox'], ['profile', 'Профиль', 'person']];
export function TabBar({ tab, onTab, badges }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14 }}>
      <View style={u.tabs}>
        {TABS.map(([k, l, ic]) => {
          const on = tab === k;
          const b = badges && badges[k];
          return (
            <Tap key={k} onPress={() => onTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tr(l)}
              style={on ? u.tabOn : u.tab}>
              <View>
                <Icon name={on ? ic : ic + '-outline'} size={22} color={on ? C.pineInk : C.pine} />
                {b ? <View style={u.badge}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{b}</Text></View> : null}
              </View>
              {on ? <Text style={{ fontSize: 13, color: C.pineInk, fontWeight: '700' }} numberOfLines={1}>{tr(l)}</Text> : null}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const u = StyleSheet.create({
  tile: { flex: 1, minWidth: '46%', borderRadius: 20, borderWidth: 1, borderColor: C.glassLine, padding: 14 },
  action: { minHeight: 72, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  actIc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  gtile: { flexGrow: 1, flexBasis: '30%', minHeight: 64, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 4 },
  gbadge: { position: 'absolute', top: 6, right: 10, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  rowIc: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 64, borderRadius: 32, backgroundColor: C.solid, borderWidth: 2, borderColor: C.pine, paddingHorizontal: 6 },
  tab: { width: 72, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: C.pine, alignItems: 'center', justifyContent: 'center' },
  tabOn: { flex: 1, height: 48, borderRadius: 24, backgroundColor: C.pine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  badge: { position: 'absolute', top: -4, right: -10, backgroundColor: C.bad, borderRadius: 9, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
