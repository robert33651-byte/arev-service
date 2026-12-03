// «Взял заказ»: работник договорился с клиентом о цене → сумма сразу попадает кассиру и директору в ожидаемые приходы.
// Работник видит только свои заказы: сумму, сколько уже получено и статус.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, Alert } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip } from './ui';
import { tr, loc } from './i18n';

const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');
const ERR = { BAD_AMOUNT: 'Неверная сумма', NEED_NOTE: 'Впишите клиента и работу', NO_RATE: 'Курс доллара не задан. Впишите сумму в драмах.', DUPLICATE: 'Такой заказ вы только что уже отправили', NOT_FOUND: 'Заказ не найден', HAS_PAYMENTS: 'По заказу уже получены деньги — убрать его может только кассир или директор' };
const eText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]); return errText(e); };
const fmt = (iso) => new Date(iso).toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
const ST = { open: ['Ожидается оплата', 'warn'], received: ['Оплачено полностью', 'ok'], cancelled: ['Отменён', 'note'] };

function Seg({ value, onChange, items }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {items.map(([k, t]) => {
        const on = value === k;
        return (
          <Pressable key={k} onPress={() => onChange(k)} style={{ flex: 1, paddingVertical: 12, borderRadius: 14, borderWidth: 1, alignItems: 'center', borderColor: on ? C.pine : C.line, backgroundColor: on ? C.pine : C.surface }}>
            <Text style={{ color: on ? C.pineInk : C.ink, fontWeight: '700' }}>{t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function OrdersScreen({ ctx }) {
  const rate = +((ctx.st.cfg || {}).usd_rate) || 0;
  const [rows, setRows] = useState(null);
  const [amount, setAmount] = useState('');
  const [cur, setCur] = useState('AMD');
  const [kind, setKind] = useState('cash');
  const [what, setWhat] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    const r = await supabase.rpc('exp_my');
    setRows(r.error ? [] : r.data || []);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const sum = parseFloat(String(amount).replace(/\s/g, '').replace(',', '.')) || 0;
  const amd = cur === 'USD' ? Math.round(sum * rate) : Math.round(sum);
  const send = () => {
    if (!(sum > 0)) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    if (!what.trim()) return Alert.alert(tr('Клиент и работа'), tr('Впишите клиента и работу'));
    Alert.alert(tr('Отправить заказ?'), (cur === 'USD' ? sum + ' $ = ' : '') + money(amd) + '\n' + what.trim(), [
      { text: tr('Нет'), style: 'cancel' },
      { text: tr('Отправить'), onPress: async () => {
        setBusy(true);
        try {
          await rpc('exp_worker_add', { p_amount: sum, p_cur: cur, p_what: what.trim(), p_kind: kind, p_due: null });
          setAmount(''); setWhat(''); await refresh();
          Alert.alert(tr('Заказ отправлен'), tr('Кассир и директор уже видят его в ожидаемых приходах.'));
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  const cancel = (r) => Alert.alert(tr('Убрать заказ?'), money(r.amount_total) + ' · ' + r.source, [
    { text: tr('Нет'), style: 'cancel' },
    { text: tr('Убрать'), style: 'destructive', onPress: async () => { try { await rpc('exp_worker_cancel', { p_id: r.id }); await refresh(); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } } },
  ]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <Card>
        <H2>{tr('Новый заказ')}</H2>
        {rate > 0 ? <Seg value={cur} onChange={setCur} items={[['AMD', tr('Драмы') + ' ֏'], ['USD', tr('Доллары') + ' $']]} /> : null}
        <Field label={tr('Цена, о которой договорились') + (cur === 'USD' ? ', $' : ', ֏')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={cur === 'USD' ? '200' : '80000'} />
        {cur === 'USD' && sum > 0 ? <Muted>{sum} $ × {rate} = {money(amd)}</Muted> : null}
        <Field label={tr('Клиент и работа')} value={what} onChangeText={setWhat} maxLength={170} placeholder={tr('Например: Армен, Аван — мойка панелей')} />
        <Label>{tr('Как клиент заплатит')}</Label>
        <Seg value={kind} onChange={setKind} items={[['cash', tr('Наличными')], ['bank', tr('Переводом')]]} />
        <Btn title={tr('Отправить заказ')} onPress={send} busy={busy} big />
        <Muted>{tr('Заказ сразу увидят кассир и директор. Когда клиент заплатит, кассир отметит оплату, и здесь изменится статус.')}</Muted>
      </Card>
      <H2>{tr('Мои заказы')}</H2>
      {rows === null ? <Muted>{tr('Загрузка…')}</Muted> : rows.length === 0 ? <Muted>{tr('Заказов пока нет.')}</Muted> : rows.map((r) => {
        const s = ST[r.status] || [r.status, 'note'];
        const got = r.status === 'received' ? r.amount_total : r.amount_total - r.amount;
        return (
          <Card key={r.id}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: C.ink }}>{money(r.amount_total)}</Text>
            <T>{r.source}</T>
            <Muted>{fmt(r.created_at)} · {r.kind === 'cash' ? tr('Наличными') : tr('Переводом')}</Muted>
            <Chip kind={got > 0 && r.status === 'open' ? 'info' : s[1]}>{got > 0 && r.status === 'open' ? tr('Получено') + ' ' + money(got) + ' · ' + tr('осталось') + ' ' + money(r.amount) : tr(s[0])}</Chip>
            {r.status === 'open' && got === 0 ? <Btn title={tr('Убрать заказ')} kind="ghost" onPress={() => cancel(r)} /> : null}
          </Card>
        );
      })}
    </ScrollView>
  );
}
