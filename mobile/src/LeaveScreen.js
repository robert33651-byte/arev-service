// «Отпроситься»: сотрудник просит отлучиться на несколько часов — день, с какого и до какого часа, причина.
// Директор отвечает в админке (разрешить / отказать); ответ приходит уведомлением и виден здесь.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, Alert } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip, Flag, flash } from './ui';
import { tr } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFixSoft, deviceId } from './device';

const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const dmy = (s) => String(s).split('-').reverse().map((x, i) => (i === 2 ? x.slice(2) : x)).join('/');
const ST = { pending: ['ждёт ответа директора', 'warn'], approved: ['разрешено', 'ok'], refused: ['отказано', 'bad'], cancelled: ['отменено', 'note'] };
const ERR = { OVERLAP: 'На это время уже есть просьба', BAD_DAY: 'Проверьте день', BAD_TIME: 'Время «до» должно быть позже времени «с»', EMPTY: 'Укажите время: с какого и до какого часа',
  NO_OPEN_SHIFT: 'Сначала начните рабочий день', NOT_YET: 'Отметить уход можно за 30 минут до начала и до конца разрешённого времени', ALREADY_OUT: 'Уход уже отмечен', ALREADY_BACK: 'Возвращение уже отмечено', NOT_APPROVED: 'Директор ещё не разрешил', ODO_LESS_THAN_START: 'Одометр меньше, чем утром', ODO_LESS_THAN_OUT: 'Одометр меньше, чем при уходе', PHOTO_USED: 'Это фото уже использовано, сфотографируйте заново' };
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
      flash(tr('Просьба отправлена директору'));
      await load();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  const cancel = (x) => Alert.alert(tr('Отменить эту просьбу?'), dmy(x.day) + ', ' + String(x.t_from).slice(0, 5) + '–' + String(x.t_to).slice(0, 5), [
    { text: tr('Нет'), style: 'cancel' },
    { text: tr('Да, отменить'), style: 'destructive', onPress: async () => { try { await rpc('leave_cancel', { p_id: x.id }); await load(); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } } },
  ]);
  const today = ymd(new Date());
  const isOff = ctx.st && ctx.st.staff && ctx.st.staff.kind === 'office';
  // отметка ухода / возвращения: фото одометра + показания (офисным — только время и место)
  const [trip, setTrip] = useState(null); // {x, back, shot, odo}
  const [cam, setCam] = useState(false);
  const hm = (t) => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const begin = (x, back) => { setTrip({ x, back, shot: null, odo: '' }); if (!isOff) setCam(true); };
  const onShot = async (uri) => {
    try { const up = await uploadPhoto(uri, uid, trip.back ? 'odo-back' : 'odo-out'); setTrip((t) => ({ ...t, shot: up })); setCam(false); }
    catch (e) { setCam(false); Alert.alert(tr('Не получилось'), eText(e)); }
  };
  const mark = async () => {
    const v = parseInt(String(trip.odo).replace(/\D/g, ''), 10);
    if (!isOff) { if (!trip.shot) return Alert.alert(tr('Фото'), tr('Сфотографируйте одометр')); if (!v) return Alert.alert(tr('Одометр'), tr('Введите показания одометра')); }
    setBusy(true);
    try {
      const fix = await getFixSoft();
      if (fix.mocked) return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и повторите.'));
      const r = await rpc(trip.back ? 'leave_back' : 'leave_out', { p_id: trip.x.id, p_odo: isOff ? null : v, p_photo: isOff ? null : trip.shot.path, p_lat: fix.lat, p_lng: fix.lng, p_mocked: fix.mocked, p_device: deviceId() });
      setTrip(null); flash(trip.back ? tr('Возвращение отмечено') : tr('Уход отмечен')); await load();
      if (trip.back && r && r.late_min > 5) Alert.alert(tr('Вы вернулись позже разрешённого'), tr('Директор получил уведомление.'));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {trip ? (
        <Card>
          <H2>{trip.back ? tr('Вернулся') : tr('Ухожу')}</H2>
          <Muted>{dmy(trip.x.day)}, {String(trip.x.t_from).slice(0, 5)}–{String(trip.x.t_to).slice(0, 5)}</Muted>
          {isOff ? <Muted>{tr('Время и место запишутся в момент нажатия кнопки.')}</Muted> : (
            <>
              {trip.shot ? <Chip kind="ok">{tr('Фото одометра есть')}</Chip> : <Btn kind="ghost" title={tr('Сфотографировать одометр')} onPress={() => setCam(true)} />}
              <Field label={tr('Показания одометра')} value={trip.odo} onChangeText={(v) => setTrip((t) => ({ ...t, odo: v }))} keyboardType="number-pad" maxLength={7} placeholder="123456" />
            </>
          )}
          <Btn title={trip.back ? tr('Подтвердить возвращение') : tr('Подтвердить уход')} onPress={mark} busy={busy} big />
          <Btn kind="ghost" title={tr('Отмена')} onPress={() => setTrip(null)} />
        </Card>
      ) : null}
      <CameraSheet visible={cam} title={tr('Одометр')} onClose={() => { setCam(false); if (trip && !trip.shot) setTrip(null); }} onShot={onShot} />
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <T style={{ fontWeight: '700', flexShrink: 1 }}>{dmy(x.day)}, {String(x.t_from).slice(0, 5)}–{String(x.t_to).slice(0, 5)}</T>
              <Chip kind={s[1]}>{tr(s[0])}</Chip>
            </View>
            {x.reason ? <Muted>{x.reason}</Muted> : null}
            {x.decide_note ? <T>{tr('Ответ директора:')} {x.decide_note}</T> : null}
            {x.status === 'approved' && x.day === today && !x.out_at ? <Btn title={tr('Ухожу')} onPress={() => begin(x, false)} /> : null}
            {x.out_at && !x.back_at ? (<><Flag kind="warn">{tr('Ушли в')} {hm(x.out_at)}{x.out_odo ? ' · ' + x.out_odo + ' ' + tr('км') : ''}</Flag><Btn title={tr('Вернулся')} onPress={() => begin(x, true)} /></>) : null}
            {x.back_at ? <Flag kind={x.late_min > 5 ? 'bad' : 'ok'}>{hm(x.out_at)}–{hm(x.back_at)}{x.back_odo != null && x.out_odo != null ? ' · ' + (x.back_odo - x.out_odo) + ' ' + tr('км вне работы') : ''}{x.late_min > 5 ? ' · ' + tr('позже на') + ' ' + x.late_min + ' ' + tr('мин') : ''}</Flag> : null}
            {(x.status === 'pending' || x.status === 'approved') && x.day >= today && !x.out_at ? <Btn kind="ghost" title={tr('Отменить')} onPress={() => cancel(x)} /> : null}
          </View>); })}
      </Card>
    </ScrollView>
  );
}
