// «Взял заказ»: работник договорился с клиентом о цене → сумма сразу попадает кассиру и директору в ожидаемые приходы.
// Работник видит только свои заказы: сумму, сколько уже получено и статус.
// По желанию — фото и место: сразу при создании или позже, из списка «Мои заказы».
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, Alert } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip, Tap, flash } from './ui';
import { tr, loc } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFix } from './device';
import { Icon3 } from './icons3';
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
          <Pressable key={k} onPress={() => onChange(k)} style={{ flex: 1, minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, alignItems: 'center', borderColor: on ? C.pine : C.glassLine, backgroundColor: on ? C.pine : C.surface }}>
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
    <View style={{ backgroundColor: C.sunSoft, borderRadius: 18, padding: 12, gap: 8 }}>
      <T style={{ fontWeight: '700' }}>{(r.by_name || tr('Кассир')) + ' ' + tr('записал(а) этот заказ на вас. Всё верно?')}</T>
      <Btn title={tr('Подтверждаю')} onPress={() => send(true)} busy={busy} />
      <Field label={tr('Если не так — напишите, что именно')} value={note} onChangeText={setNote} maxLength={500} multiline />
      <Btn title={rec ? '⏹ ' + tr('Остановить запись') : voice ? '🎤 ' + tr('Голосовое записано — перезаписать') : '🎤 ' + tr('Записать голосовое')} kind="ghost" onPress={mic} />
      <Btn title={tr('Оспорить')} kind="danger" onPress={() => send(false)} busy={busy} />
    </View>
  );
}

// Полоска оплаты: сколько клиент уже заплатил из общей суммы
function PayBar({ total, left, dark }) {
  const part = total > 0 ? Math.max(0, Math.min(1, (total - left) / total)) : 0;
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: dark ? 'rgba(255,255,255,0.25)' : 'rgba(18,58,51,0.18)' }}>
      <View style={{ width: (part * 100) + '%', height: 6, borderRadius: 3, backgroundColor: dark ? C.sun : C.ok }} />
    </View>
  );
}

// Клиент заплатил по заказу работника: подтвердить или оспорить (текстом или голосом).
// Деньги уже приняты кассой; спор только ставит отметку у кассира и директора.
function PayAck({ r, l, uid, onDone }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [rec, setRec] = useState(false);
  const [voice, setVoice] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async (ok) => {
    if (!ok && !note.trim() && !voice) return Alert.alert(tr('Оспорить'), tr('Напишите, что не так, или запишите голосовое'));
    setBusy(true);
    try {
      const vp = !ok && voice ? await uploadVoice(voice, uid) : null;
      await rpc('pay_ack', { p_id: l.id, p_ok: ok, p_note: note.trim() || null, p_voice: vp });
      flash(ok ? tr('Платёж подтверждён') : tr('Кассир и директор увидят ваше замечание'));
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
    <View style={{ backgroundColor: C.pine, borderRadius: 28, padding: 16, gap: 10 }}>
      <Text style={{ color: C.pineInk, opacity: 0.8, fontSize: 12.5 }}>{tr('Клиент заплатил')} · {fmt(l.at)} · {l.how === 'bank' ? tr('Переводом') : tr('Наличными')}{l.by_name ? ' · ' + tr('принял(а)') + ' ' + l.by_name : ''}</Text>
      <Text style={{ color: C.pineInk, fontSize: 15.5, fontWeight: '700' }}>{r.source}</Text>
      <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{money(l.amount)}</Text>
      <PayBar total={r.amount_total} left={r.status === 'received' ? 0 : r.amount} dark />
      <Text style={{ color: C.pineInk, opacity: 0.8, fontSize: 12.5 }}>{tr('из')} {money(r.amount_total)} · {r.status === 'received' ? tr('Оплачено полностью') : tr('осталось') + ' ' + money(r.amount)}</Text>
      {open ? (
        <View style={{ gap: 8 }}>
          <Field value={note} onChangeText={setNote} maxLength={500} multiline placeholder={tr('Напишите, что не так')} />
          <Btn title={rec ? '⏹ ' + tr('Остановить запись') : voice ? '🎤 ' + tr('Голосовое записано — перезаписать') : '🎤 ' + tr('Записать голосовое')} kind="plain" onPress={mic} style={{ backgroundColor: '#fff' }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn title={tr('Отмена')} kind="plain" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: '#fff' }} />
            <Btn title={tr('Оспорить')} kind="danger" onPress={() => send(false)} busy={busy} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title={tr('Подтверждаю')} onPress={() => send(true)} busy={busy} style={{ flex: 1 }} />
          <Btn title={tr('Оспорить')} kind="plain" onPress={() => setOpen(true)} style={{ flex: 1, backgroundColor: '#fff' }} />
        </View>
      )}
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
    if (ctx.load) ctx.load();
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
          flash(tr('Заказ отправлен'));
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  useEffect(() => { let on = true; getFix().then((f) => { if (on && f && !f.mocked) setFix((x) => x || f); }).catch(() => {}); return () => { on = false; }; }, []);
  // место: сейчас, где стоит работник
  const takeGeo = async (target) => {
    setGeoBusy(target);
    try {
      const f = await getFix();
      if (target === 'new') setFix(f);
      else { await rpc('exp_worker_update', { p_id: target, p_photo: null, p_lat: f.lat, p_lng: f.lng }); await refresh(); flash(tr('Место добавлено')); }
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setGeoBusy(null); }
  };
  const onShot = async (uri) => {
    const target = cam; setCam(null);
    if (target === 'new') { setPhotoUri(uri); return; }
    try { const ph = (await uploadPhoto(uri, uid, 'order')).path; await rpc('exp_worker_update', { p_id: target, p_photo: ph, p_lat: null, p_lng: null }); await refresh(); flash(tr('Фото добавлено')); }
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
      {(rows || []).map((r) => (r.pays || []).filter((l) => l.ack_status === 'wait').map((l) => <PayAck key={'p' + l.id} r={r} l={l} uid={uid} onDone={refresh} />))}
      <Card>
        <H2>{tr('Новый заказ')}</H2>
        <Field label={tr('Клиент и работа')} value={what} onChangeText={setWhat} maxLength={170} placeholder={tr('Например: Армен, Аван — мойка панелей')} />
        {rate > 0 ? <Seg value={cur} onChange={setCur} items={[['AMD', tr('Драмы') + ' ֏'], ['USD', tr('Доллары') + ' $']]} /> : null}
        <Field label={tr('Цена, о которой договорились') + (cur === 'USD' ? ', $' : ', ֏')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={cur === 'USD' ? '200' : '80000'} />
        {cur === 'USD' && sum > 0 ? <Muted>{sum} $ × {rate} = {money(amd)}</Muted> : null}
        <Label>{tr('Как клиент заплатит')}</Label>
        <Seg value={kind} onChange={setKind} items={[['cash', tr('Наличными')], ['bank', tr('Переводом')]]} />
        <Tap onPress={() => takeGeo('new')} accessibilityRole="button" accessibilityLabel={tr('Место работы')} style={{ minHeight: 64, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1.5, borderColor: fix ? '#9fd8b6' : C.glassLine, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 }}>
          <Icon3 name="pin" size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15.5 }}>{tr('Место работы')}</Text>
            <Text style={{ color: fix ? C.ok : C.muted, fontSize: 13 }}>{geoBusy === 'new' ? tr('Определяю…') : fix ? tr('отмечено — вы сейчас здесь') : tr('нажмите, чтобы отметить, где вы сейчас')}</Text>
          </View>
        </Tap>
        <Btn title={(photoUri ? '✓ ' : '') + (photoUri ? tr('Фото добавлено') : tr('Добавить фото'))} icon="camera" kind="ghost" onPress={() => setCam('new')} />
        {photoUri ? <Image source={{ uri: photoUri }} style={{ width: '100%', height: 180, borderRadius: 12 }} resizeMode="cover" /> : null}
        <Btn title={tr('Отправить заказ')} onPress={send} busy={busy} big />
        <Muted>{tr('Запись сразу увидят кассир и директор.')}</Muted>
      </Card>
      <H2>{tr('Мои обслуживания')}</H2>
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
            {got > 0 ? <PayBar total={r.amount_total} left={r.status === 'received' ? 0 : r.amount} /> : null}
            {(r.pays || []).map((l) => (
              <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Muted style={{ flex: 1 }}>{fmt(l.at)} · +{money(l.amount)} · {l.how === 'bank' ? tr('Переводом') : tr('Наличными')}</Muted>
                {l.ack_status === 'wait' ? <Chip kind="warn">{tr('ждёт вас')}</Chip> : l.ack_status === 'ok' ? <Chip kind="ok">{tr('Вы подтвердили')}</Chip> : l.ack_status === 'dispute' ? <Chip kind="bad">{tr('Вы оспорили')}</Chip> : null}
              </View>
            ))}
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
