// Явный выбор объекта: пока не выбран — жёлтая пунктирная рамка «Ընտրել օբյեկտ»,
// после выбора — зелёная рамка с названием и кнопкой «Փոխել». Список выезжает снизу, с поиском.
import React, { useState } from 'react';
import { View, Text, TextInput, Modal, Pressable, ScrollView } from 'react-native';
import { C, Tap, Icon } from './ui';
import { Icon3 } from './icons3';
import { tr } from './i18n';
import { FIRM } from './ui3';
import { objWho, objSub } from './ObjectsScreen';

const firmName = (p) => (p.firm === 'eb' ? 'EnergoBuild' : p.firm === 'ae' ? FIRM.ae.name : p.firm === 'common' ? tr('Общее') : '');
const subOf = (p) => [objSub(p), firmName(p)].filter(Boolean).join(' · ');
const norm = (s) => String(s || '').toLowerCase();

export function ObjectSelect({ places, value, onChange, uid, note }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = places || [];
  const sel = list.find((p) => p.id === value) || null;
  const qq = norm(q.trim());
  const ok = (p) => !qq || [p.name, p.client_name, p.address].some((x) => norm(x).includes(qq));
  const mine = list.filter((p) => p.holder_id === uid && ok(p)), rest = list.filter((p) => p.holder_id !== uid && ok(p));
  const pick = (p) => { onChange(p.id); setOpen(false); setQ(''); };
  const row = (p) => { const on = p.id === value; return (
    <Tap key={p.id} onPress={() => pick(p)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={objWho(p)} style={{ minHeight: 56, borderRadius: 16, backgroundColor: on ? C.okSoft : '#f3f6f5', borderWidth: 2, borderColor: on ? C.ok : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden' }}><Icon3 name={p.firm === 'eb' ? 'o_electro' : 'o_solar'} size={36} /></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{objWho(p)}</Text>
        {subOf(p) ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12 }}>{subOf(p)}</Text> : null}
      </View>
      {on ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" size={16} color="#fff" /></View> : null}
    </Tap>); };
  const cap = (t) => <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700', marginTop: 4 }}>{t}</Text>;
  return (
    <>
      {sel ? (
        <View style={{ minHeight: 68, borderRadius: 20, borderWidth: 2, borderColor: C.ok, backgroundColor: C.okSoft, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden' }}><Icon3 name={sel.firm === 'eb' ? 'o_electro' : 'o_solar'} size={40} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ok, fontSize: 10.5, fontWeight: '800' }}>{'✓ '}{tr('ВЫБРАНО')}</Text>
            <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 15.5 }}>{objWho(sel)}</Text>
            {note || subOf(sel) ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12 }}>{note || subOf(sel)}</Text> : null}
          </View>
          <Tap onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={tr('Изменить объект')} style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.pine, justifyContent: 'center' }}>
            <Text style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('Изменить')}</Text>
          </Tap>
        </View>
      ) : (
        <Tap onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={tr('Выбрать объект')} style={{ minHeight: 62, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: C.sun, backgroundColor: '#fffaf0', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }}>
          <Icon3 name="house" size={36} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }}>{tr('Выбрать объект')}</Text>
            <Text style={{ color: C.muted, fontSize: 12 }}>{tr('обязательно')}</Text>
          </View>
          <Icon name="chevron-down" size={20} color={C.pine} />
        </Tap>
      )}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 18, gap: 8, maxHeight: '82%' }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)' }} />
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{tr('Выберите объект')}</Text>
            <View style={{ minHeight: 46, borderRadius: 23, backgroundColor: '#f3f6f5', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
              <Icon name="search" size={18} color={C.muted} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr('Имя или адрес')} placeholderTextColor={C.muted} accessibilityLabel={tr('Поиск')} style={{ flex: 1, color: C.ink, fontSize: 15, paddingVertical: 8 }} />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
              {mine.length ? cap(tr('МОИ ОБЪЕКТЫ')) : null}
              {mine.map(row)}
              {rest.length && mine.length ? cap(tr('ОСТАЛЬНЫЕ')) : null}
              {rest.map(row)}
              {!mine.length && !rest.length ? <Text style={{ color: C.muted, fontSize: 14, paddingVertical: 12 }}>{tr('Ничего не найдено')}</Text> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
