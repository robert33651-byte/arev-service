// «Взял заказ»: работник договорился с клиентом о цене → сумма сразу попадает кассиру и директору в ожидаемые приходы.
// Работник видит только свои заказы: сумму, сколько уже получено и статус.
// По желанию — фото и место: сразу при создании или позже, из списка «Мои заказы».
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, Alert } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip } from './ui';
import { tr, loc } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFix } from './device';
import { signedUrls, startVoice, stopVoice, uploadVoice } from './tasks';
import { Image, Linking } from 'react-native';

const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');
const ERR = { FILE_NOT_FOUND: 'Фото не загрузилось, попробуйте ещё раз', BAD_AMOUNT: 'Неверная сумма', NEED_NOTE: 'Впишите клиента и работу', NO_RATE: 'Курс доллара не задан. Впишите сумму в драмах.', DUPLICATE: 'Такой заказ вы только что уже отправили', NOT_FOUND: 'Заказ не найден', HAS_PAYMENTS: 'По заказу уже получены деньги — убрать его может только кассир или директор' };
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

// Заказ записал кассир на этого работника: подтвердить или оспорить (текстом или голосом)
function AckBox({ r, uid, onDone }) {
  const [note, setNote] = useState('');
  const [rec, setRec] = useState(false);
  const [voice, setVoice] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async (ok) => {
    if (!ok && !note.trim() && !voice) return Alert.alert(tr('Оспорить'), tr('Напишите, что не так, или запишите голосовое'));
    setBusy(true);
    try {
      const vp = !ok && voice ? await uploadVoice(voice, uid) : null;
      await rpc('exp_ack', { p_id: r.id, p_ok: ok, p_note: note.trim() || null, p_voice: vp });
      await onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  const mic = async () => {
    try {
      if (rec) { const v = await stopVoice(); setRec(false); if (v && v.uri) setVoice(v.uri); }
      else { await startVoice(); setVoice(null); setRec(true); }
    } catch (e) { setRec(false); Alert.alert(tr('Не получилось'), eText(e)); }
  };
  return (
    <View style={{ backgroundColor: C.sunSoft, borderRadius: 12, padding: 12, gap: 8 }}>
      <T style={{ fontWeight: '700' }}>{(r.by_name || tr('Кассир')) + ' ' + tr('записал(а) этот заказ на вас. Всё верно?')}</T>
      <Btn title={tr('Подтверждаю')} onPress={() => send(true)} busy={busy} />
      <Field label={tr('Если не так — напишите, что именно')} value={note} onChangeText={setNote} maxLength={500} multiline />
      <Btn title={rec ? '⏹ ' + tr('Остановить запись') : voice ? '🎤 ' + tr('Голосовое записано — перезаписать') : '🎤 ' + tr('Записать голосовое')} kind="ghost" onPress={mic} />
      <Btn title={tr('Оспорить')} kind="danger" onPress={() => send(false)} busy={busy} />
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
  const [photoUri, setPhotoUri] = useState(null);   // снимок к новому заказу (ещё не загружен)
  const [fix, setFix] = useState(null);             // место нового заказа
  const [cam, setCam] = useState(null);             // 'new' или id заказа, к которому снимаем фото
  const [geoBusy, setGeoBusy] = useState(null);     // 'new' или id заказа
  const [urls, setUrls] = useState({});
  const uid = ctx.uid;
  const refresh = useCallback(async () => {
    let r = await supabase.rpc('exp_my2');
    if (r.error) r = await supabase.rpc('exp_my');
    const list = (r.error ? [] : r.data || []).slice().sort((a, b) => (b.ack_status === 'wait') - (a.ack_status === 'wait'));
    setRows(list);
    const ph = list.map((x) => x.photo).filter(Boolean);
    if (ph.length) { try { setUrls(await signedUrls(ph)); } catch (e) {} }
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
          const ph = photoUri ? (await uploadPhoto(photoUri, uid, 'order')).path : null;
          await rpc('exp_worker_add', { p_amount: sum, p_cur: cur, p_what: what.trim(), p_kind: kind, p_due: null, p_photo: ph, p_lat: fix ? fix.lat : null, p_lng: fix ? fix.lng : null });
          setAmount(''); setWhat(''); setPhotoUri(null); setFix(null); await refresh();
          Alert.alert(tr('Заказ отправлен'), tr('Кассир и директор уже видят его в ожидаемых приходах.'));
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  // место: сейчас, где стоит работник
  const takeGeo = async (target) => {
    setGeoBusy(target);
    try {
      const f = await getFix();
      if (target === 'new') setFix(f);
      else { await rpc('exp_worker_update', { p_id: target, p_photo: null, p_lat: f.lat, p_lng: f.lng }); await refresh(); Alert.alert(tr('Место добавлено')); }
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setGeoBusy(null); }
  };
  const onShot = async (uri) => {
    const target = cam; setCam(null);
    if (target === 'new') { setPhotoUri(uri); return; }
    try { const ph = (await uploadPhoto(uri, uid, 'order')).path; await rpc('exp_worker_update', { p_id: target, p_photo: ph, p_lat: null, p_lng: null }); await refresh(); Alert.alert(tr('Фото добавлено')); }
    catch (e) { Alert.alert(tr('Не получилось'), eText(e)); }
  };
  const openMap = (r) => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng).catch(() => {});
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
        <Label>{tr('По желанию')}</Label>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn title={(photoUri ? '✓ ' : '📷 ') + (photoUri ? tr('Фото добавлено') : tr('Добавить фото'))} kind="ghost" onPress={() => setCam('new')} />
          <Btn title={(fix ? '✓ ' : '📍 ') + (fix ? tr('Место добавлено') : tr('Добавить место'))} kind="ghost" busy={geoBusy === 'new'} onPress={() => takeGeo('new')} />
        </View>
        {photoUri ? <Image source={{ uri: photoUri }} style={{ width: '100%', height: 180, borderRadius: 12 }} resizeMode="cover" /> : null}
        <Muted>{tr('Фото и место можно добавить и позже — в списке «Мои заказы».')}</Muted>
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
            {r.ack_status === 'wait' ? <AckBox r={r} uid={uid} onDone={refresh} /> : r.ack_status === 'ok' ? <Chip kind="ok">{tr('Вы подтвердили')}</Chip> : r.ack_status === 'dispute' ? <Chip kind="warn">{tr('Вы оспорили') + (r.ack_note ? ': ' + r.ack_note : '')}</Chip> : null}
            <T>{r.source}</T>
            <Muted>{fmt(r.created_at)} · {r.kind === 'cash' ? tr('Наличными') : r.kind === 'bank' ? tr('Переводом') : tr('Наличными или переводом')}</Muted>
            <Chip kind={got > 0 && r.status === 'open' ? 'info' : s[1]}>{got > 0 && r.status === 'open' ? tr('Получено') + ' ' + money(got) + ' · ' + tr('осталось') + ' ' + money(r.amount) : tr(s[0])}</Chip>
            {r.photo && urls[r.photo] ? <Image source={{ uri: urls[r.photo] }} style={{ width: '100%', height: 160, borderRadius: 12 }} resizeMode="cover" /> : null}
            {r.status !== 'cancelled' ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {r.photo ? null : <Btn title={'📷 ' + tr('Добавить фото')} kind="ghost" onPress={() => setCam(r.id)} />}
                {r.lat != null ? <Btn title={'📍 ' + tr('Место на карте')} kind="ghost" onPress={() => openMap(r)} /> : <Btn title={'📍 ' + tr('Добавить место')} kind="ghost" busy={geoBusy === r.id} onPress={() => takeGeo(r.id)} />}
              </View>
            ) : null}
            {r.status === 'open' && got === 0 && (!r.origin || r.origin === 'worker') ? <Btn title={tr('Убрать заказ')} kind="ghost" onPress={() => cancel(r)} /> : null}
          </Card>
        );
      })}
      <CameraSheet visible={!!cam} title={tr('Фото к заказу')} onClose={() => setCam(null)} onShot={onShot} />
    </ScrollView>
  );
}
