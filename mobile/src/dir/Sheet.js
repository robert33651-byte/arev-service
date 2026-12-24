// Лист снизу для приложения директора. Подложка — сосед листа, а не родитель:
// так лист не забирает касание, и жесты внутри (сдвиг, прокрутка) работают.
import React from 'react';
import { View, Text, Modal, Pressable, ScrollView } from 'react-native';
import { C, Tap, Icon } from '../ui';
import { tr } from '../i18n';

export function Sheet({ open, title, sub, onClose, children, foot, max = '88%' }) {
  if (!open) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} accessibilityLabel={tr('Закрыть')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        <View style={{ maxHeight: max, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d5ddd9', marginBottom: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16, paddingBottom: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{title}</Text>
              {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sub}</Text> : null}
            </View>
            <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Закрыть')}><Icon name="close" size={24} color={C.muted} /></Tap>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: foot ? 8 : 18, gap: 10 }}>{children}</ScrollView>
          {foot ? <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 16, gap: 8 }}>{foot}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

// кнопка-пилюля: kind = 'dark' | 'ok' | 'bad' | 'plain'
export function Pill({ title, onPress, kind = 'dark', disabled, flex, icon }) {
  const bg = kind === 'ok' ? C.ok : kind === 'bad' ? C.badSoft : kind === 'plain' ? '#f3f6f5' : C.pine;
  const fg = kind === 'bad' ? C.bad : kind === 'plain' ? C.pine : '#fff';
  return (
    <Tap onPress={onPress} disabled={!!disabled} accessibilityRole="button" style={{ flex: flex ? 1 : undefined, minHeight: 44, borderRadius: 22, backgroundColor: bg, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: disabled ? 0.5 : 1 }}>
      {icon ? <Icon name={icon} size={17} color={fg} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: fg, fontWeight: '800', fontSize: 13.5 }}>{title}</Text>
    </Tap>
  );
}

// сетка дней для выбора даты: сегодня и следующие n дней; v — 'ГГГГ-ММ-ДД'
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
export const dmy = (v) => { const t = String(v || ''); return t.length >= 10 ? t.slice(8, 10) + '.' + t.slice(5, 7) + '.' + t.slice(0, 4) : ''; };
const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export function DayGrid({ value, onPick, n = 30 }) {
  const out = [];
  for (let i = 0; i < n; i++) { const t = Date.now() + i * 864e5, d = new Date(t); out.push({ v: ymd(t), t: i === 0 ? tr('Сегодня') : i === 1 ? tr('Завтра') : p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' · ' + tr(WD[d.getDay()]) }); }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {out.map((x) => {
        const on = value === x.v;
        return (
          <Tap key={x.v} onPress={() => onPick(x.v)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ width: '31.5%', minHeight: 48, borderRadius: 16, backgroundColor: on ? C.pine : '#f3f6f5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? '#fff' : C.ink, fontSize: 13.5, fontWeight: '800' }}>{x.t}</Text>
          </Tap>
        );
      })}
    </View>
  );
}
