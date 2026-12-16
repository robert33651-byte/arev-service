// Элементы версии 3.0: цвета фирм, точки стадий, нижняя панель с кнопкой «+» и меню «+».
import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';

export const FIRM = {
  ae: { name: 'Arev Energy', bg: '#e2ecf7', fg: '#1d4f8a' },
  eb: { name: 'EnergoBuild', bg: '#fbe9dc', fg: '#a4470d' },
};
export const GREEN = '#4f9d1a';

export function FirmChip({ firm }) {
  const f = FIRM[firm];
  if (!f) return null;
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: f.bg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
      <Text style={{ color: f.fg, fontWeight: '700', fontSize: 13 }}>{f.name}</Text>
    </View>
  );
}

// Линия стадий: пройденные — заливка, текущая — кольцо, будущие — пустые. at: номер текущей (с нуля), total: сколько всего.
export function StageDots({ total, at, late, done }) {
  const col = late ? C.sun : GREEN;
  const out = [];
  for (let i = 0; i < total; i++) {
    const past = done || i < at;
    const cur = !done && i === at;
    out.push(
      <View key={'d' + i} style={cur ? { width: 22, height: 22, borderRadius: 11, backgroundColor: late ? 'rgba(233,161,27,0.22)' : 'rgba(79,157,26,0.2)', alignItems: 'center', justifyContent: 'center' } : { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
        <View style={cur ? { width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff', borderWidth: 4, borderColor: col } : { width: 12, height: 12, borderRadius: 6, backgroundColor: past ? col : '#fff', borderWidth: 2, borderColor: past ? col : 'rgba(18,58,51,0.28)' }} />
      </View>
    );
    if (i < total - 1) out.push(<View key={'l' + i} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 2, height: 3, borderRadius: 2, backgroundColor: past ? col : 'rgba(18,58,51,0.16)' }} />);
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center' }}>{out}</View>;
}

// Нижняя панель: слева «Сегодня», «Объекты», по центру «+», справа «Задачи», «Я»
const SLOTS_L = [['home', 'Сегодня', 'm:home-variant'], ['objects', 'Объекты', 'm:home-city']];
const SLOTS_R = [['tasks', 'Дела', 'm:clipboard-check'], ['profile', 'Я', 'm:account']];
export function BottomBar({ tab, onTab, onPlus, badges }) {
  const w = useWindowDimensions().width;
  const small = w < 380, narrow = w < 360;
  const item = ([k, l, ic]) => {
    const on = tab === k;
    const b = badges && badges[k];
    return (
      <Tap key={k} onPress={() => onTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tr(l)} style={u.item}>
        <View>
          <Icon name={on ? ic : ic + '-outline'} size={25} color={on ? '#fff' : 'rgba(232,241,237,0.72)'} />
          {b ? <View style={u.badge}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{b}</Text></View> : null}
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ fontSize: small ? 10 : 11.5, fontWeight: on ? '700' : '600', color: on ? '#fff' : 'rgba(232,241,237,0.72)' }}>{tr(l)}</Text>
      </Tap>
    );
  };
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12 }}>
      <View style={u.bar}>
        {SLOTS_L.map(item)}
        <View style={{ width: narrow ? 54 : 66 }} />
        {SLOTS_R.map(item)}
        <View style={u.plusWrap} pointerEvents="box-none">
          <Tap onPress={onPlus} accessibilityLabel={tr('Новое')} style={u.plus}>
            <Icon name="add" size={34} color={C.sunInk} />
          </Tap>
        </View>
      </View>
    </View>
  );
}

// Меню «+»: нижний лист со списком действий
export function PlusSheet({ open, onClose, items }) {
  const useH = useWindowDimensions().height;
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24, gap: 6 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(18,58,51,0.2)', marginBottom: 6 }} />
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18, paddingHorizontal: 4, paddingBottom: 4 }}>{tr('Что нужно сделать?')}</Text>
          <ScrollView style={{ maxHeight: Math.round(useH * 0.62) }} contentContainerStyle={{ gap: 6 }} showsVerticalScrollIndicator={false}>
          {items.map((it) => (
            <Tap key={it.title} onPress={() => { onClose(); it.onPress(); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 10, borderRadius: 18, backgroundColor: '#fff' }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: it.soft || C.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={it.icon} size={21} color={it.color || C.warn} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15.5 }}>{tr(it.title)}</Text>
                {it.sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr(it.sub)}</Text> : null}
              </View>
              <Icon name="chevron-forward" size={18} color={C.muted} />
            </Tap>
          ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const u = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: 66, borderRadius: 33, backgroundColor: C.pine, paddingHorizontal: 6 },
  item: { flexGrow: 1, flexShrink: 1, flexBasis: 0, height: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  badge: { position: 'absolute', top: -5, right: -11, backgroundColor: C.bad, borderRadius: 9, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  plusWrap: { position: 'absolute', left: 0, right: 0, top: -24, alignItems: 'center' },
  plus: { width: 62, height: 62, borderRadius: 24, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: C.pine },
});
