// Фильтр по работнику: одна кнопка с человечком; по нажатию — список снизу. Выбранный виден на кнопке, повторный выбор «Все» снимает фильтр.
import React, { useState } from 'react';
import { View, Text, ScrollView, Modal, Pressable } from 'react-native';
import { C, Tap, Icon } from '../ui';
import { tr } from '../i18n';

const first = (n) => String(n || '').split(' ')[0];

// wide — кнопка во всю ширину с именем (для списков денег); иначе — круглая, рядом с переключателем фирм
export function StaffPick({ staff, value, onPick, wide, allLabel }) {
  const [open, setOpen] = useState(false);
  const cur = value ? (staff || []).find((x) => x.id === value) : null;
  const pick = (id) => { setOpen(false); onPick(id); };
  const row = (id, name, on) => (
    <Tap key={id || 'all'} onPress={() => pick(id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 6, borderRadius: 16, backgroundColor: on ? '#eef4f1' : 'transparent' }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? C.pine : '#eef2f0', alignItems: 'center', justifyContent: 'center' }}>
        {id ? <Text style={{ color: on ? '#fff' : C.pine, fontWeight: '800', fontSize: 15 }}>{String(name).trim().slice(0, 1)}</Text> : <Icon name="people-outline" size={19} color={on ? '#fff' : C.pine} />}
      </View>
      <Text style={{ flex: 1, color: C.ink, fontSize: 15.5, fontWeight: on ? '800' : '600' }}>{name}</Text>
      {on ? <Icon name="checkmark" size={20} color={C.pine} /> : null}
    </Tap>
  );
  return (
    <>
      {wide ? (
        <Tap onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={tr('Работник')} style={{ minHeight: 44, borderRadius: 22, backgroundColor: cur ? C.pine : '#fff', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
          <Icon name="person-outline" size={18} color={cur ? '#fff' : C.pine} />
          <Text numberOfLines={1} style={{ flex: 1, color: cur ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{cur ? first(cur.name) : allLabel || tr('Все работники')}</Text>
          {cur ? <Tap onPress={() => onPick('')} hitSlop={10} accessibilityLabel={tr('Снять фильтр')}><Icon name="close-circle" size={20} color="#fff" /></Tap> : <Icon name="chevron-down" size={17} color={C.pine} />}
        </Tap>
      ) : (
        <Tap onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={cur ? tr('Работник') + ': ' + first(cur.name) : tr('Работник')} style={{ width: 54, height: 54, borderRadius: 24, backgroundColor: cur ? C.pine : 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}>
          {cur ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>{String(cur.name).trim().slice(0, 1)}</Text> : <Icon name="person-outline" size={22} color={C.pine} />}
        </Tap>
      )}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <View onStartShouldSetResponder={() => true} style={{ maxHeight: '75%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 }}>
            <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d5ddd9', marginBottom: 6 }} />
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800', paddingHorizontal: 16, paddingBottom: 6 }}>{tr('Работник')}</Text>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 18, gap: 2 }}>
              {allLabel ? null : row('', tr('Все работники'), !value)}
              {(staff || []).map((m) => row(m.id, first(m.name), value === m.id))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
