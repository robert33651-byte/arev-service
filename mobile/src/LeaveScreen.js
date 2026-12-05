// «Отпроситься»: сотрудник просит отлучиться на несколько часов — день, с какого и до какого часа, причина.
// Директор отвечает в админке (разрешить / отказать); ответ приходит уведомлением и виден здесь.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, Alert } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip } from './ui';
import { tr } from './i18n';

const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const dmy = (s) => String(s).split('-').reverse().map((x, i) => (i === 2 ? x.slice(2) : x)).join('/');
const ST = { pending: ['ждёт ответа директора', 'warn'], approved: ['разрешено', 'ok'], refused: ['отказано', 'bad'], cancelled: ['отменено', 'note'] };
const ERR = { OVERLAP: 'На это время уже есть просьба', BAD_DAY: 'Проверьте день', BAD_TIME: 'Время «до» должно быть позже времени «с»', EMPTY: 'Укажите время: с какого и до какого часа' };
const eText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]); return errText(e); };
// «14», «14:30», «1430», «14.30» → «14:30»
const parseT = (v) => {
  const d = String(v || '').replace(/\D/g, '');
  if (!d) return null;
  const h = d.length <= 2 ? +d : +d.slice(0, d.length - 2), m = d.length <= 2 ? 0 : +d.slice(-2);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59 ? p2(h) + ':' + p2(m) : null;
};

export default function LeaveScreen({ ctx }) {
  const { uid } = ctx;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
  const [day, setDay] = useState(ymd(days[0]));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(null);
  const load = useCallback(async () => {
    const r = await supabase.from('leaves').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(30);
    setList(r.error ? [] : r.data || []);
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    const a = parseT(from), b = parseT(to);
    if (!a || !b) return Alert.alert(tr('Время'), tr('Укажите время: с какого и до какого часа'));
    if (b <= a) return Alert.alert(tr('Время'), tr('Время «до» должно быть позже времени «с»'));
    setBusy(true);
    try {
      await rpc('leave_add', { p_day: day, p_from: a, p_to: b, p_reason: reason.trim() || null });
      setFrom(''); setTo(''); setReason('');
      Alert.alert(tr('Отправлено'), tr('Просьба отправлена директору'));
      await load();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  const cancel = (x) => Alert.alert(tr('Отменить эту просьбу?'), dmy(x.day) + ', ' + String(x.t_from).slice(0, 5) + '–' + String(x.t_to).slice(0, 5), [
    { text: tr('Нет'), style: 'cancel' },
    { text: tr('Да, отменить'), style: 'destructive', onPress: async () => { try { await rpc('leave_cancel', { p_id: x.id }); await load(); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } } },
  ]);
  const today = ymd(new Date());

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Card>
        <H2>{tr('Отпроситься')}</H2>
        <Muted>{tr('Директор получит уведомление и ответит: разрешить или нет.')}</Muted>
        <Label>{tr('День')}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {days.map((d, i) => { const v = ymd(d), on = v === day; return (
            <Pressable key={v} onPress={() => setDay(v)} accessibilityRole="button" style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 999, backgroundColor: on ? C.pine : C.surface2, borderWidth: 1, borderColor: on ? C.pine : C.line }}>
              <Text style={{ color: on ? C.pineInk : C.ink, fontWeight: '600' }}>{i === 0 ? tr('Сегодня') : i === 1 ? tr('Завтра') : p2(d.getDate()) + '/' + p2(d.getMonth() + 1)}</Text>
            </Pressable>); })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label={tr('С какого часа')} value={from} onChangeText={setFrom} keyboardType="number-pad" placeholder="14:00" maxLength={5} /></View>
          <View style={{ flex: 1 }}><Field label={tr('До какого часа')} value={to} onChangeText={setTo} keyboardType="number-pad" placeholder="16:00" maxLength={5} /></View>
        </View>
        <Field label={tr('Причина')} value={reason} onChangeText={setReason} placeholder={tr('например: к врачу')} maxLength={300} />
        <Btn title={tr('Отправить директору')} onPress={send} busy={busy} big />
      </Card>
      <Card>
        <H2>{tr('Мои просьбы')}</H2>
        {list == null ? <Muted>{tr('Загрузка…')}</Muted> : !list.length ? <Muted>{tr('Просьб пока нет.')}</Muted> : list.map((x) => { const s = ST[x.status] || ST.pending; return (
          <View key={x.id} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <T style={{ fontWeight: '700' }}>{dmy(x.day)}, {String(x.t_from).slice(0, 5)}–{String(x.t_to).slice(0, 5)}</T>
              <Chip kind={s[1]}>{tr(s[0])}</Chip>
            </View>
            {x.reason ? <Muted>{x.reason}</Muted> : null}
            {x.decide_note ? <T>{tr('Ответ директора:')} {x.decide_note}</T> : null}
            {(x.status === 'pending' || x.status === 'approved') && x.day >= today ? <Btn kind="ghost" title={tr('Отменить')} onPress={() => cancel(x)} /> : null}
          </View>); })}
      </Card>
    </ScrollView>
  );
}
