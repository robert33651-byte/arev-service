// Запрос денег у директора: компактная карточка в ленте объекта.
// Стикер слева; справа кто и когда, сумма с «−» и «+» (и ручным вводом по нажатию на цифру), «Отклонить» / «Одобрить».
// Больше запрошенного можно одобрить только с заданием: его пишут в поле ввода ленты (полоска ответа у родителя).
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Image, Alert } from 'react-native';
import { supabase, errText } from '../supabase';
import { C, Tap, flash, banner } from '../ui';
import { IMG, stickerKey } from '../Stickers';
import { Icon3 } from '../icons3';
import { Thumbs } from '../Thumbs';
import { Icon } from '../ui';
import { tr } from '../i18n';
import { sv } from './sv';
import { hy } from './hyname';

export const STEP = 1000;
export const money = (n) => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Окно сверху после любого одобрения или выдачи от директора: что останется в кассе. Возвращает false, если база не ответила.
export async function cashBanner(title) {
  let k = null;
  try { const c = await supabase.rpc('cash_state'); k = c && c.data && !c.data.error ? c.data : null; } catch (e) {}
  if (!k) return false;
  banner(title, [
    tr('В кассе останется') + '՝ ' + money(k.left) + ' ֏',
    tr('Ждут выдачи кассиром') + '՝ ' + k.appr_n + ' · ' + money(k.appr_sum) + ' ֏',
    k.pend_n && k.disp_n != null ? tr('Выдано, получение не подтверждено') + '՝ ' + k.pend_n + ' · ' + money(k.pend_sum) + ' ֏' : '',
  ]);
  return true;
}
export const isWait = (r) => !!r && ['new', 'forwarded', 'waiting'].includes(r.status);
const p2 = (n) => String(n).padStart(2, '0');
const when = (at) => { const d = new Date(at), n = new Date(); return d.toDateString() === n.toDateString() ? p2(d.getHours()) + ':' + p2(d.getMinutes()) : p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const STATE = {
  approved: ['Одобрено', C.ok], paid: ['Выдано', C.ok], rejected: ['Отклонено', C.bad], cancelled: ['Отменено', C.muted],
  noted: ['Записано в план объекта', C.info],
};

const Round = ({ t, on, onPress, label }) => (
  <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: on ? C.pine : '#f3f6f5', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: on ? '#fff' : C.pine, fontSize: 22, fontWeight: '700', lineHeight: 26 }}>{t}</Text>
  </Tap>
);

// r — строка cash_requests; plus — { id, task } если по этой карточке ждём или уже получили задание; onPlus(v) — сообщить родителю
export function DirReqCard({ r, plus, onPlus, onChanged, hi , onOpen}) {
  const asked = +r.amount_asked || 0;
  const [amt, setAmt] = useState(plus && plus.id === r.id && plus.amount > asked ? plus.amount : asked);
  const [edit, setEdit] = useState(null);   // строка ручного ввода
  const [busy, setBusy] = useState(false);
  useEffect(() => { setAmt(plus && plus.id === r.id && plus.amount > asked ? plus.amount : asked); }, [asked, r.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const wait = isWait(r);
  const more = amt > asked;
  const task = plus && plus.id === r.id ? plus.task : '';

  const set = (v) => {
    const n = Math.max(STEP, Math.min(100000000, Math.round(v) || 0));
    setAmt(n);
    if (n > asked) onPlus && onPlus({ id: r.id, asked, amount: n, task: (plus && plus.id === r.id && plus.task) || '' });
    else if (plus && plus.id === r.id) onPlus && onPlus(null);
  };
  const endEdit = () => { if (edit != null) { const n = parseInt(String(edit).replace(/\D/g, ''), 10); if (n) set(n); setEdit(null); } };

  const decide = async (decision) => {
    if (busy) return;
    const args = decision === 'reject' || decision === 'wait'
      ? { p_id: r.id, p_decision: decision, p_amount: null, p_note: null, p_extra: null, p_task: null }
      : more
        ? { p_id: r.id, p_decision: 'approve', p_amount: asked, p_note: null, p_extra: amt - asked, p_task: task }
        : { p_id: r.id, p_decision: 'approve', p_amount: amt, p_note: null, p_extra: null, p_task: null };
    setBusy(true);
    try {
      const x = await supabase.rpc('req_decide', args);
      if (x.error) throw x.error;
      if (x.data && x.data.error) throw new Error(x.data.error === 'NOT_FOUND' ? tr('Запрос уже решён. Обновите экран.') : x.data.error === 'NEED_TASK' ? tr('Напишите задание за доплату.') : x.data.error);
      // после одобрения — окно сверху: сколько останется в кассе и сколько ждёт кассира (записи 690, 705)
      if (decision === 'approve') { if (!(await cashBanner(tr('Одобрено') + ' · ' + money(amt) + ' ֏'))) flash(tr('Одобрено') + ' · ' + money(amt) + ' ֏'); }
      else flash(decision === 'reject' ? tr('Отклонено') : tr('Попросили подождать'));
      onPlus && onPlus(null);
      onChanged && onChanged();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  // имя в нужном падеже: «одобрить 3 000 ֏ Արսենին», служебное «кому» (бригада, офис) не склоняем
  const person = !!r.requester_id, nm1 = String(sv(r.requester_name) || '').split(' ')[0];
  const ask = (decision) => {
    if (decision === 'approve' && more && !String(task || '').trim()) return flash(tr('Напишите задание в поле внизу.'));
    const whoT = person ? hy(nm1, 'dat') : String(sv(r.requester_name) || '');
    const title = decision === 'reject' ? tr('Отклонить запрос?') : decision === 'wait' ? tr('Попросить подождать?') : tr('Одобрить') + ' ' + money(amt) + ' ֏' + (person ? ' ' + whoT : '') + '՞';
    const sub = [person && decision === 'approve' ? '' : (person ? hy(nm1, 'abl') + ' · ' + money(asked) + ' ֏' : whoT), String(sv(r.purpose) || '').trim(), decision === 'wait' ? tr('Запрос останется ждать, автор получит уведомление.') : ''].filter(Boolean).join('\n');
    Alert.alert(title, sub, [{ text: tr('Отмена'), style: 'cancel' }, { text: decision === 'reject' ? tr('Отклонить') : decision === 'wait' ? tr('Подождать') : tr('Одобрить'), onPress: () => decide(decision) }]);
  };

  const key = stickerKey('req', r.cat);
  const st = STATE[r.status];
  const shown = wait ? amt : (+r.amount_approved || asked);
  const was = wait ? (amt !== asked ? asked : 0) : (+r.amount_approved && +r.amount_approved !== asked ? asked : 0);
  const sum = (
    <View style={{ flex: 1, minWidth: 0, alignItems: wait ? 'center' : 'flex-start' }}>
      {edit != null ? (
        <TextInput autoFocus value={edit} onChangeText={setEdit} onBlur={endEdit} onSubmitEditing={endEdit} keyboardType="number-pad" maxLength={9}
          style={{ minWidth: 96, textAlign: 'center', color: C.ink, fontSize: 20, fontWeight: '800', paddingVertical: 0, borderBottomWidth: 2, borderBottomColor: C.sun }} />
      ) : (
        <Tap quiet disabled={!wait} onPress={() => setEdit(String(amt))} accessibilityLabel={tr('Изменить сумму')}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.ink, fontSize: 20, fontWeight: '800', borderBottomWidth: wait ? 1 : 0, borderBottomColor: 'rgba(18,58,51,0.25)' }}>{money(shown)} ֏</Text>
        </Tap>
      )}
      {was ? <Text style={{ color: C.muted, fontSize: 12.5, textDecorationLine: 'line-through' }}>{money(was)}</Text> : null}
    </View>
  );
  return (
    <View style={{ alignSelf: 'flex-start', width: '92%', maxWidth: 330, borderRadius: 22, padding: hi ? 5 : 0, backgroundColor: hi ? 'rgba(233,161,27,0.28)' : 'transparent' }}>
      <View style={{ backgroundColor: '#fff', borderRadius: 20, padding: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Tap quiet disabled={!onOpen} onPress={onOpen} accessibilityRole={onOpen ? 'button' : undefined} accessibilityLabel={onOpen ? tr('Открыть объект') : undefined}>{r.cat ? <Image source={IMG[key]} style={{ width: 70, height: 70 }} resizeMode="contain" /> : <View style={{ width: 70, height: 70, alignItems: 'center', justifyContent: 'center' }}><Icon3 name="coins" size={54} /></View>}</Tap>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <Text numberOfLines={1} onPress={onOpen || undefined} style={{ color: C.info, fontSize: 12.5, fontWeight: '800' }}>{String(sv(r.requester_name) || '—')} · {when(r.created_at)}{onOpen ? '  ›' : ''}</Text>
          {/* на что деньги — словами того, кто создал запрос (работник или касса) */}
          {String(r.purpose || '').trim() ? <Text onPress={onOpen || undefined} style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{String(sv(r.purpose)).trim()}</Text> : null}
          {(r.notes || []).map((n, i) => (
            <Text key={i} style={{ color: C.ink, fontSize: 14 }}>{n.role === 'worker' ? '' : String(n.by || '').split(' ')[0] + '՝ '}{n.t}</Text>
          ))}
          {r.photos && r.photos.length ? <Thumbs files={r.photos} size={54} gap={6} /> : null}
          {r.voice ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="mic" size={15} color={C.muted} /><Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Голосовое')}{r.voice > 1 ? ' · ' + r.voice : ''}</Text></View> : null}
          {wait ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Round t="−" on={amt < asked} label={tr('Меньше')} onPress={() => set(amt - STEP)} />
              {sum}
              <Round t="+" on={more} label={tr('Больше')} onPress={() => set(amt + STEP)} />
            </View>
          ) : (
            <View style={{ gap: 2 }}>
              {sum}
              {st ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: st[1] }} /><Text style={{ color: C.ink, fontSize: 12.5, fontWeight: '800' }}>{tr(st[0])}</Text></View> : null}
            </View>
          )}
          {r.status === 'waiting' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.warn }} /><Text style={{ color: C.warn, fontSize: 12.5, fontWeight: '800' }}>{tr('Вы попросили подождать')}</Text></View> : null}
          {wait && more ? (
            <Text style={{ color: task ? C.ink : C.warn, fontSize: 12.5, fontWeight: task ? '600' : '800' }}>{task ? tr('Задание') + '՝ ' + task : tr('Напишите задание в поле внизу.')}</Text>
          ) : null}
          {wait ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Tap disabled={busy} onPress={() => ask('reject')} accessibilityRole="button" accessibilityLabel={tr('Отклонить')} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: '#f0c4bf', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close" size={24} color={C.bad} />
              </Tap>
              {r.status === 'waiting' ? <View style={{ flex: 1 }} /> : (
                <Tap disabled={busy} onPress={() => ask('wait')} accessibilityRole="button" style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: C.sunSoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: C.warn, fontWeight: '800', fontSize: 13.5 }}>{tr('Подождать')}</Text>
                </Tap>
              )}
              <Tap disabled={busy} onPress={() => ask('approve')} accessibilityRole="button" accessibilityLabel={tr('Одобрить')} style={{ width: 52, height: 44, borderRadius: 22, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center', opacity: more && !task ? 0.5 : 1 }}>
                <Icon name="checkmark" size={26} color="#fff" />
              </Tap>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
