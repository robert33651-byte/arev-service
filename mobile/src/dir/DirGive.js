// Директор сам выдаёт деньги из кассы — себе или работнику. Запрос сразу одобрен (его создал тот, кто одобряет),
// кассир получает его «к выдаче». Объект или фирма записываются сразу, чтобы расход не остался «ничьим».
import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, Modal, Pressable, Alert } from 'react-native';
import { supabase, errText } from '../supabase';
import { C, Tap, Icon, flash } from '../ui';
import { FIRM } from '../ui3';
import { ObjectSelect } from '../ObjectSelect';
import { tr } from '../i18n';
import { hy } from './hyname';
import { money, cashBanner } from './DirReqCard';
import { StaffPick } from './StaffPick';

const ERR = { BAD_RECIPIENT: 'Этому работнику выдать нельзя.', BAD_AMOUNT: 'Проверьте сумму.', NEED_PURPOSE: 'Напишите, на что деньги.', FORBIDDEN: 'Нет прав.' };

// place0 — объект задан заранее (из ленты объекта): это «задание с деньгами» работнику по этому объекту
export function DirGive({ ctx, visible, onClose, onDone, place0, who0 }) {
  const task = !!place0;
  const [who, setWho] = useState(who0 || '');     // '' — себе
  const [sum, setSum] = useState('');
  const [why, setWhy] = useState('');
  const [place, setPlace] = useState(place0 || null);
  const [firm, setFirm] = useState('');   // если объект не выбран
  const [busy, setBusy] = useState(false);
  if (!visible) return null;
  const amt = parseInt(String(sum).replace(/\D/g, ''), 10) || 0;
  // кассиру выдать нельзя: он сам выдаёт деньги
  const staff = (ctx.d.staff || []).filter((s) => !s.is_cashier);
  const places = (ctx.d.places || []).filter((p) => p.kind === 'client' || !p.kind);
  const whoName = who ? String(((ctx.d.staff || []).find((s) => s.id === who) || {}).name || '').split(' ')[0] : tr('себе');
  const reset = () => { setWho(who0 || ''); setSum(''); setWhy(''); setPlace(place0 || null); setFirm(''); };
  const go = async () => {
    setBusy(true);
    try {
      const r = await supabase.rpc('req_admin_create', { p_staff: who || null, p_amount: amt, p_purpose: why.trim(), p_note: null, p_voice: null });
      if (r.error) throw r.error;
      if (r.data && r.data.error) throw new Error(tr(ERR[r.data.error] || r.data.error));
      const id = r.data && r.data.id; let warn = '';
      if (id && place) { const q = await supabase.rpc('req_set_place', { p_id: id, p_place: place, p_device: 'app' }); if (q.error || (q.data && q.data.error)) warn = tr('Запрос создан, но объект не записался.'); }
      // задание, которое база ставит работнику вместе с выдачей, тоже привязываем к объекту
      if (place && r.data && r.data.task_id) await supabase.from('tasks').update({ place_id: place }).eq('id', r.data.task_id);
      if (id && !place && firm) { const q = await supabase.rpc('firm_set', { p_kind: 'req', p_id: id, p_firm: firm }); if (q.error || (q.data && q.data.error)) warn = tr('Запрос создан, но фирма не записалась.'); }
      if (warn) Alert.alert(tr('Внимание'), warn); else if (!(await cashBanner(tr('Отправлено кассиру') + ' · ' + money(amt) + ' ֏'))) flash(tr('Отправлено кассиру'));
      reset(); onClose(); onDone && onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const ask = () => {
    if (task && !who) return flash(tr('Выберите, кому дать задание.'));
    if (!amt) return flash(tr('Проверьте сумму.'));
    if (!why.trim()) return flash(tr('Напишите, на что деньги.'));
    if (!place && !firm) return flash(tr('Выберите объект или фирму.'));
    return Alert.alert(tr('Выдать') + ' ' + money(amt) + ' ֏ ' + (who ? hy(whoName, 'dat') : whoName) + '՞', why.trim(), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Выдать'), onPress: go }]);
  };
  const lab = (t) => <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '700', paddingHorizontal: 4 }}>{t}</Text>;
  const inp = { minHeight: 48, borderRadius: 16, backgroundColor: '#f3f6f5', paddingHorizontal: 14, color: C.ink, fontSize: 16 };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <View onStartShouldSetResponder={() => true} style={{ maxHeight: '92%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d5ddd9', marginBottom: 6 }} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 18, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '800' }}>{task ? tr('Задание с деньгами') : tr('Выдать из кассы')}</Text>
              <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Закрыть')}><Icon name="close" size={24} color={C.muted} /></Tap>
            </View>
            {lab(tr('Кому'))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {task ? null : <Tap onPress={() => setWho('')} accessibilityRole="button" accessibilityState={{ selected: !who }} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: !who ? C.pine : '#f3f6f5' }}><Text style={{ color: !who ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Себе')}</Text></Tap>}
              <View style={{ flex: 1, borderRadius: 22, backgroundColor: who ? 'transparent' : '#f3f6f5' }}><StaffPick wide staff={staff} value={who} onPick={setWho} allLabel={tr('Работнику')} /></View>
            </View>
            {lab(tr('Сумма, ֏'))}
            <TextInput value={sum ? money(amt) : ''} onChangeText={setSum} keyboardType="number-pad" placeholder="0" placeholderTextColor={C.muted} style={[inp, { fontSize: 22, fontWeight: '800' }]} />
            {lab(task ? tr('Что сделать') : tr('На что'))}
            <TextInput value={why} onChangeText={setWhy} multiline placeholder={tr('Например: материалы, топливо')} placeholderTextColor={C.muted} style={[inp, { paddingVertical: 10, minHeight: 64, textAlignVertical: 'top' }]} />
            {task ? null : lab(tr('Объект'))}
            {task ? null : <ObjectSelect places={places} value={place} onChange={(id) => { setPlace(id); if (id) setFirm(''); }} uid={ctx.uid} />}
            {place ? null : (
              <>
                {lab(tr('Если без объекта — фирма'))}
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[['ae', FIRM.ae.name], ['eb', FIRM.eb.name], ['common', tr('Общее')]].map(([k, t]) => (
                    <Tap key={k} onPress={() => setFirm(firm === k ? '' : k)} accessibilityRole="button" accessibilityState={{ selected: firm === k }} style={{ flex: 1, minHeight: 44, borderRadius: 16, backgroundColor: firm === k ? C.pine : '#f3f6f5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: firm === k ? '#fff' : C.ink, fontWeight: '800', fontSize: 12.5 }}>{t}</Text>
                    </Tap>
                  ))}
                </View>
              </>
            )}
            <Text style={{ color: C.muted, fontSize: 12 }}>{task ? tr('Работник получит задание по этому объекту, а кассир — уже одобренную выдачу на эту сумму.') : who ? tr('Запрос сразу одобрен и придёт кассиру. Работнику поставится задание с этой суммой: по нему видно, на что выделены деньги.') : tr('Запрос сразу одобрен и придёт кассиру к выдаче.')}</Text>
            <Tap disabled={busy} onPress={ask} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 26, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15.5 }}>{tr('Выдать') + (amt ? ' ' + money(amt) + ' ֏' : '')}</Text>
            </Tap>
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}
