// Стикеры ленты объекта: крупные карточки «Запрос денег» и «Доп. работа». В ленте — без сумм; суммы и поля — в окне по нажатию.
// Суммы отдаёт сервер (sticker_detail) только директору, кассиру, ответственному за объект и автору записи.
import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Tap, Icon, Muted, Btn, flash } from './ui';
import { tr } from './i18n';

const p2 = (n) => String(n).padStart(2, '0');
const hm = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');

// вид стикера: цвет, значок, заголовок
const KIND = {
  req: { icon: 'm:cash-multiple', tint: '#e4f3e8', dark: '#2f8f4e', title: 'Запрос денег' },
  extra: { icon: 'm:hammer-wrench', tint: '#fdeedd', dark: '#d9822b', title: 'Доп. работа' },
};
// состояния: [подпись, цвет точки]
const ST_REQ = {
  new: ['У кассира', C.info], forwarded: ['У директора', C.warn], waiting: ['Директор просит подождать', C.warn], approved: ['Одобрено', C.ok],
  rejected: ['Отклонено', C.bad], paid: ['Деньги выданы', C.ok], cancelled: ['Отменено', C.muted], noted: ['Записано в план объекта', C.info],
};
const ST_EXTRA = { request: ['Заявка', C.warn], doing: ['Выполняется', C.info], done: ['Сдано', C.ok] };
const stOf = (kind, st) => (kind === 'req' ? ST_REQ : ST_EXTRA)[st] || [st || '', C.muted];

export function StickerCard({ m, st, onOpen }) {
  const k = KIND[m.ref_kind] || KIND.req;
  const [lbl, dot] = stOf(m.ref_kind, st);
  return (
    <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={tr(k.title) + '. ' + (m.body || '') + '. ' + tr(lbl)}
      style={{ alignSelf: 'stretch', minHeight: 112, borderRadius: 24, backgroundColor: k.tint, borderWidth: 1.5, borderColor: k.dark, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: k.dark, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={k.icon} size={34} color="#fff" />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: k.dark, fontWeight: '800', fontSize: 13, letterSpacing: 0.3 }}>{tr(k.title).toUpperCase()}</Text>
        <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{m.body || ''}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: dot }} />
          <Text style={{ flexShrink: 1, color: C.ink, fontWeight: '700', fontSize: 14 }}>{tr(lbl)}</Text>
        </View>
        <Text style={{ color: C.muted, fontSize: 12 }}>{m.by_name}{' · '}{hm(m.at)}</Text>
      </View>
      <Icon name="chevron-forward" size={22} color={k.dark} />
    </Tap>
  );
}

const digits = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;
const XERR = { FORBIDDEN: 'Изменить может ответственный, кассир или директор', BAD_STATE: 'Неверное состояние', BAD_COST: 'Проверьте сумму', NOT_FOUND: 'Запись не найдена' };
const xText = (e) => { const t = (e && (e.error || e.message)) || ''; for (const k of Object.keys(XERR)) if (t.includes(k)) return tr(XERR[k]); return errText(e); };

export function StickerSheet({ m, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [bad, setBad] = useState(false);
  const [state, setState] = useState(null);
  const [cost, setCost] = useState('');
  const [fact, setFact] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!m) return undefined;
    let on = true; setD(null); setBad(false);
    supabase.rpc('sticker_detail', { p_msg: m.id }).then((r) => {
      if (!on) return;
      if (r.error || !r.data || r.data.error) { setBad(true); return; }
      setD(r.data); setState(r.data.st); setCost(r.data.cost ? String(r.data.cost) : ''); setFact(r.data.fact ? String(r.data.fact) : '');
    }, () => { if (on) setBad(true); });
    return () => { on = false; };
  }, [m && m.id]);
  const k = KIND[(d && d.kind) || (m && m.ref_kind)] || KIND.req;
  const save = async () => {
    if (!d || busy) return;
    const a = { p_id: m.ref_id };
    if (state !== d.st) a.p_state = state;
    if (digits(cost) !== (d.cost || 0)) a.p_cost = digits(cost);
    if (digits(fact) !== (d.fact || 0)) a.p_fact = digits(fact);
    if (Object.keys(a).length === 1) return onClose();
    setBusy(true);
    try { await rpc('extra_update', a); flash(tr('Сохранено')); onChanged && onChanged(); onClose(); }
    catch (e) { Alert.alert(tr('Не получилось'), xText(e)); } finally { setBusy(false); }
  };
  const line = (label, val) => (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', minHeight: 36, gap: 10 }}>
      <Text style={{ flex: 1, color: C.muted, fontSize: 14 }}>{label}</Text>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{val}</Text>
    </View>
  );
  const field = (label, val, set) => (
    <View style={{ gap: 4 }}>
      <Text style={{ color: C.muted, fontSize: 13 }}>{label}</Text>
      <View style={{ minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput value={val} onChangeText={set} keyboardType="numeric" placeholder="0" placeholderTextColor={C.muted} accessibilityLabel={label} style={{ flex: 1, color: C.ink, fontSize: 19, fontWeight: '800', paddingVertical: 8 }} />
        <Text style={{ color: C.muted, fontWeight: '800', fontSize: 17 }}>{'֏'}</Text>
      </View>
    </View>
  );
  return (
    <Modal visible={!!m} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '92%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: k.dark, alignItems: 'center', justifyContent: 'center' }}><Icon name={k.icon} size={28} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: k.dark, fontWeight: '800', fontSize: 13 }}>{tr(k.title).toUpperCase()}</Text>
                <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{m ? m.body : ''}</Text>
              </View>
            </View>
            {bad ? <Muted>{tr('Не удалось открыть. Проверьте связь и попробуйте ещё раз.')}</Muted> : !d ? <ActivityIndicator color={C.pine} style={{ paddingVertical: 24 }} /> : (
              <>
                <Muted>{d.by}{' · '}{new Date(d.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}{', '}{hm(d.at)}</Muted>
                {d.kind === 'extra' && d.can_edit ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {Object.keys(ST_EXTRA).map((s) => (
                      <Tap key={s} onPress={() => setState(s)} accessibilityRole="button" accessibilityState={{ selected: state === s }} style={{ flex: 1, minHeight: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: state === s ? C.pine : '#fff' }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: state === s ? '#fff' : C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr(ST_EXTRA[s][0])}</Text>
                      </Tap>
                    ))}
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: stOf(d.kind, d.st)[1] }} />
                    <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr(stOf(d.kind, d.st)[0])}</Text>
                  </View>
                )}
                {!d.can_money ? <Muted>{tr('Суммы видны только ответственному за объект, кассиру и директору.')}</Muted> : d.kind === 'req' ? (
                  <View style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6 }}>
                    {line(tr('Запрошено'), money(d.asked))}
                    {d.approved != null ? line(tr('Одобрено'), money(d.approved)) : null}
                    {d.fact != null ? line(tr('Выдано'), money(d.fact)) : null}
                    {d.how === 'transfer' ? line(tr('Способ'), tr('Переводом')) : null}
                  </View>
                ) : (
                  <>
                    <View style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6 }}>{line(tr('Цена для клиента'), money(d.price))}</View>
                    {d.can_edit ? field(tr('Ожидаемые затраты'), cost, setCost) : line(tr('Ожидаемые затраты'), money(d.cost))}
                    {d.can_edit ? field(tr('Фактические затраты'), fact, setFact) : line(tr('Фактические затраты'), money(d.fact))}
                  </>
                )}
                {d.kind === 'extra' && d.can_edit ? <Btn big title={tr('Сохранить')} onPress={save} busy={busy} /> : <Btn big kind="ghost" title={tr('Закрыть')} onPress={onClose} />}
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
