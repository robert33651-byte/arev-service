// «Решения» у директора: всё, что ждёт его слова, одним списком. Перенос экрана «Այսօր» сайта (decisions()).
// Запись в кассу задним числом сюда не перенесена: 24.12 решено, что она больше не нужна.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, RefreshControl, Alert, Linking } from 'react-native';
import { supabase, rpc, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { Icon3 } from '../icons3';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { Thumbs } from '../Thumbs';
import { stageScope } from '../ObjectsScreen';
import { money } from './DirReqCard';
import { Sheet, Pill, dmy, ymd } from './Sheet';
import { sv, who1 } from './sv';
import { hy } from './hyname';

const p2 = (n) => String(n).padStart(2, '0');
const dt = (v) => { if (!v) return ''; const d = new Date(v); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const hm5 = (v) => String(v || '').slice(0, 5);
const card = { backgroundColor: '#fff', borderRadius: 22, padding: 13, gap: 8 };
const one = async (f) => { try { const r = await f(); return r.error ? [] : (r.data || []); } catch (e) { return []; } };

// Всё, что ждёт решения. Ошибка любой части не роняет остальные (таблицы может не быть на старой базе).
export async function loadDecide() {
  const td = ymd(Date.now());
  const [lv, ap, dn, er, hd, due] = await Promise.all([
    one(() => supabase.from('leaves').select('id,staff_id,staff_name,day,t_from,t_to,reason,created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('appeals').select('id,created_at,staff_id,staff_name,kind,body,status,task_id').in('status', ['new', 'seen']).order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('dir_notes').select('id,created_at,by_name,title,note,due,priority,place_id,lead_id,lat,lng,status').in('status', ['new', 'seen']).order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('exp_edit_req').select('id,created_at,exp_id,total_old,left_old,total_new,left_new,note,by_name').eq('status', 'wait').order('created_at', { ascending: true }).limit(100)),
    one(() => supabase.from('place_cash_hand').select('id,place_id,staff_id,staff_name,amount,how,note,at,status').eq('status', 'held').order('at', { ascending: true }).limit(200)),
    one(() => supabase.from('cash_expected').select('id,place_id,source,amount,due,kind,firm').eq('status', 'open').lt('due', td).order('due', { ascending: true }).limit(200)),
  ]);
  // задания на приём и вопросы по заданиям сюда не входят: они уже есть в «Թիմ» → задания (решение пользователя 24.12)
  const D = { lv, ap, dn, er, hd, due, exp: {}, files: {}, at: Date.now() };
  const eids = er.map((x) => x.exp_id).filter(Boolean);
  if (eids.length) (await one(() => supabase.from('cash_expected').select('id,place_id,source,firm').in('id', eids))).forEach((e) => { D.exp[e.id] = e; });
  const aids = ap.map((x) => x.id);
  if (aids.length) (await one(() => supabase.from('appeal_log').select('appeal_id,kind,path,at,actor_name').in('appeal_id', aids).not('path', 'is', null).order('at', { ascending: true }).limit(300)))
    .forEach((l) => { (D.files[l.appeal_id] || (D.files[l.appeal_id] = [])).push({ path: l.path, kind: l.kind === 'photo' ? 'photo' : 'file', name: l.kind === 'voice' ? 'voice.m4a' : '', by: l.actor_name, at: l.at }); });
  return D;
}

// объекты, у которых просрочена стадия
export const lateObjs = (d) => (d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && p.stage != null && !p.dir_own && !p.stage_done).map((p) => ({ p, sc: stageScope(d.defs, p) })).filter((x) => x.sc && x.sc.late);
// сколько всего ждёт решения — число на значке раздела
export const decideCount = (D, d) => (D ? D.lv.length + D.ap.length + D.dn.length + D.er.length + D.hd.length + D.due.length : 0) + ((d && d.reqs) || []).length + (d ? lateObjs(d).length : 0);

function Card({ i3, tone, title, sub, children, amount, amountColor }) {
  return (
    <View style={card}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Icon3 name={i3} size={38} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={{ color: tone === 'bad' ? C.bad : C.ink, fontSize: 14.5, fontWeight: '800' }}>{title}</Text>
          {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sub}</Text> : null}
        </View>
        {amount != null ? <Text style={{ color: amountColor || C.ink, fontSize: 15, fontWeight: '800' }}>{money(amount)} ֏</Text> : null}
      </View>
      {children}
    </View>
  );
}
const Row = ({ children }) => <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
const Head = ({ t, n }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingTop: 6 }}>
    <Text style={{ color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 }}>{String(t).toUpperCase()}</Text>
    <View style={{ minWidth: 24, height: 22, borderRadius: 11, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: C.ink, fontSize: 12, fontWeight: '800' }}>{n}</Text></View>
  </View>
);
const inp = { minHeight: 44, borderRadius: 14, backgroundColor: '#f3f6f5', paddingHorizontal: 12, paddingVertical: 8, fontSize: 14.5, color: C.ink };

// Принять деньги клиента, которые лежат у работника: в счёт ожидаемой оплаты объекта или просто в кассу
export function HandSheet({ h, pname, onClose, onDone }) {
  const [open, setOpen] = useState(null);
  const [ex, setEx] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!h) return undefined;
    let on = true; setOpen(null); setEx(null);
    supabase.from('cash_expected').select('id,source,amount,due').eq('place_id', h.place_id).eq('status', 'open').order('created_at', { ascending: true }).limit(50)
      .then((q) => { if (!on) return; const L = q.error ? [] : (q.data || []); setOpen(L); setEx(L.length ? L[0].id : ''); });
    return () => { on = false; };
  }, [h && h.id]);
  if (!h) return null;
  const opts = (open || []).map((e) => ({ id: e.id, t: sv(e.source) || tr('оплата'), s: money(e.amount) + ' ֏' })).concat(h.how === 'cash' || !(open || []).length ? [{ id: '', t: tr('Без ожидаемой оплаты'), s: tr('просто в кассу') }] : []);
  const go = async () => {
    setBusy(true);
    try { await rpc('cash_hand_accept', { p_id: h.id, p_exp: ex || null, p_device: null }); flash(tr('Деньги приняты')); onDone && onDone(); onClose(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy(false);
  };
  return (
    <Sheet open title={money(h.amount) + ' ֏ · ' + who1(h.staff_name)} sub={[pname, h.how === 'bank' ? tr('клиент перевёл · проверить') : tr('ещё у работника'), dt(h.at)].filter(Boolean).join(' · ')} onClose={onClose}
      foot={<Pill title={tr('Принять в кассу')} kind="ok" disabled={busy || open == null} onPress={go} />}>
      {h.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(h.note)}</Text> : null}
      <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: '700' }}>{tr('В счёт какой оплаты')}</Text>
      {open == null ? <Skeleton rows={2} /> : opts.map((o) => (
        <Tap key={o.id || 'none'} onPress={() => setEx(o.id)} accessibilityRole="radio" accessibilityState={{ selected: ex === o.id }} style={{ minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderColor: ex === o.id ? C.pine : 'transparent', backgroundColor: ex === o.id ? '#e3efe9' : '#f3f6f5', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name={ex === o.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={ex === o.id ? C.pine : C.muted} />
          <Text style={{ flex: 1, color: C.ink, fontSize: 14, fontWeight: '700' }}>{o.t}</Text>
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700' }}>{o.s}</Text>
        </Tap>
      ))}
    </Sheet>
  );
}

export function DirDecide({ ctx, D, reload, shown }) {
  const d = ctx.d;
  const [txt, setTxt] = useState({});      // ответы на обращения
  const [busy, setBusy] = useState('');
  const [hand, setHand] = useState(null);
  const [flt, setFlt] = useState('');      // '' — всё, иначе вид позиции
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { if (shown) reload(); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const pl = (id) => (d.places || []).find((x) => x.id === id);
  const pn = (id) => { const p = pl(id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  const sn = (id, name) => { const m = (d.staff || []).find((x) => x.id === id); return who1((m && m.name) || name || ''); };
  const act = useCallback(async (key, fn, ok) => {
    if (busy) return;
    setBusy(key);
    try { await fn(); flash(ok); await reload(); ctx.load(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy('');
  }, [busy, reload, ctx]);
  const ask = (title, text, yes, fn) => Alert.alert(title, text || '', [{ text: tr('Отмена'), style: 'cancel' }, { text: yes, onPress: fn }]);

  if (!D) return <View style={{ padding: 16 }}><Skeleton rows={5} /></View>;
  const late = lateObjs(d), reqs = d.reqs || [], td = ymd(Date.now());
  const total = reqs.length + D.er.length + D.hd.length + D.due.length + D.lv.length + D.ap.length + D.dn.length + late.length;
  // виды позиций: в фильтре показываются только те, по которым что-то есть
  const KINDS = [['rq', tr('Запросы денег'), reqs.length], ['hd', tr('Деньги у работника'), D.hd.length], ['er', tr('Сумма заказа'), D.er.length], ['du', tr('Просроченные оплаты'), D.due.length], ['lv', tr('Отсутствия'), D.lv.length], ['ap', tr('Обращения'), D.ap.length], ['dn', tr('Напоминания'), D.dn.length], ['lt', tr('Стадии'), late.length]].filter((k) => k[2]);
  const cur = flt && !KINDS.some((k) => k[0] === flt) ? '' : flt;
  const show = (k) => !cur || cur === k;
  const nMoney = (show('rq') ? reqs.length : 0) + (show('hd') ? D.hd.length : 0) + (show('er') ? D.er.length : 0) + (show('du') ? D.due.length : 0);
  const nTeam = (show('lv') ? D.lv.length : 0) + (show('ap') ? D.ap.length : 0) + (show('dn') ? D.dn.length : 0);
  const chip = (k, t, n) => (
    <Tap key={k || 'all'} onPress={() => setFlt(k)} accessibilityRole="button" accessibilityState={{ selected: cur === k }} style={{ minHeight: 38, borderRadius: 19, backgroundColor: cur === k ? C.pine : '#fff', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ color: cur === k ? '#fff' : C.ink, fontWeight: '800', fontSize: 12.5 }}>{t}</Text>
      <Text style={{ color: cur === k ? '#fff' : C.muted, fontWeight: '800', fontSize: 12.5 }}>{n}</Text>
    </Tap>
  );

  const appeal = (r) => {
    const ap = r.kind === 'approve', v = String(txt[r.id] || '').trim(), files = D.files[r.id] || [];
    const dec = (what, ok) => {
      if (what === 'changes' && !v) return Alert.alert(tr('Внимание'), tr('Напишите, что исправить.'));
      return act('ap' + r.id, async () => { await rpc('appeal_decide', { p_id: r.id, p_decision: what, p_note: v || null, p_voice: null }); setTxt((o) => ({ ...o, [r.id]: '' })); }, ok);
    };
    const say = () => (v ? act('ap' + r.id, async () => { await rpc('appeal_say', { p_id: r.id, p_body: v, p_voice: null, p_files: [] }); setTxt((o) => ({ ...o, [r.id]: '' })); }, tr('Ответ отправлен')) : Alert.alert(tr('Внимание'), tr('Напишите ответ.')));
    return (
      <Card key={'ap' + r.id} i3="chat" title={sn(r.staff_id, r.staff_name) + ' · ' + (ap ? tr('просьба одобрить') : tr('обращение'))} sub={dt(r.created_at)}>
        {r.body ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{String(r.body).slice(0, 1200)}</Text> : files.length ? null : <Muted>{tr('голосом или файлом')}</Muted>}
        {files.length ? <Thumbs files={files} size={72} gap={6} /> : null}
        <TextInput value={txt[r.id] || ''} onChangeText={(t) => setTxt((o) => ({ ...o, [r.id]: t }))} placeholder={tr('Ваш ответ (по желанию)')} placeholderTextColor={C.muted} multiline maxLength={1000} style={inp} />
        {ap ? (
          <Row>
            <Pill flex kind="ok" title={tr('Одобрить')} disabled={!!busy} onPress={() => dec('approved', tr('Одобрено'))} />
            <Pill flex kind="plain" title={tr('Исправить')} disabled={!!busy} onPress={() => dec('changes', tr('Отправлено на исправление'))} />
            <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить обращение?'), '', tr('Отклонить'), () => dec('rejected', tr('Отклонено')))} />
          </Row>
        ) : (
          <Row>
            <Pill flex title={tr('Ознакомлен')} disabled={!!busy} onPress={() => dec('noted', tr('Отмечено: вы ознакомлены'))} />
            <Pill flex kind="plain" title={tr('Только ответить')} disabled={!!busy} onPress={say} />
          </Row>
        )}
      </Card>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: 24 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); ctx.load(); setRefreshing(false); }} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 4 }}>
          <Icon3 name="tasks" size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{tr('Решения')}</Text>
            <Text style={{ color: C.muted, fontSize: 12.5 }}>{total ? tr('Ждут вашего решения') + ' · ' + total : tr('Всё в порядке')}</Text>
          </View>
        </View>
        {!total ? <View style={[card, { alignItems: 'center', paddingVertical: 28 }]}><Icon name="checkmark-circle" size={44} color={C.ok} /><Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{tr('Всё в порядке')}</Text><Muted style={{ textAlign: 'center' }}>{tr('Решений, которые ждут вас, сейчас нет.')}</Muted></View> : null}

        {KINDS.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 2 }}>{chip('', tr('Все'), total)}{KINDS.map(([k, t, n]) => chip(k, t, n))}</View> : null}

        {nMoney ? <Head t={tr('Деньги')} n={nMoney} /> : null}
        {show('rq') && reqs.map((r) => (
          <Card key={'rq' + r.id} i3="coins" title={who1(r.requester_name) + ' · ' + tr('запрос денег')} sub={[pn(r.place_id), String(r.purpose || '').split(' · ')[0], dt(r.created_at)].filter(Boolean).join(' · ')} amount={+r.amount_asked || 0}>
            {r.status === 'waiting' ? <Muted>{tr('Вы попросили подождать')}</Muted> : null}
            <Row><Pill flex title={tr('Открыть')} icon="chevron-forward" onPress={() => (r.place_id ? ctx.openObj(r.place_id, r.id, 'omoney') : ctx.goMoney && ctx.goMoney())} /></Row>
          </Card>
        ))}
        {show('hd') && D.hd.map((h) => (
          <Card key={'hd' + h.id} i3="walletin" title={who1(h.staff_name) + ' · ' + tr('деньги клиента у работника')} sub={[pn(h.place_id), h.how === 'bank' ? tr('клиент перевёл · проверить') : tr('ещё у работника'), dt(h.at)].filter(Boolean).join(' · ')} amount={h.amount} amountColor={C.ok}>
            {h.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(h.note)}</Text> : null}
            <Row><Pill flex kind="ok" title={tr('Принять')} onPress={() => setHand(h)} /><Pill flex kind="plain" title={tr('Объект')} onPress={() => ctx.openObj(h.place_id, null, 'omoney')} /></Row>
          </Card>
        ))}
        {show('er') && D.er.map((r) => {
          const e = D.exp[r.exp_id] || {};
          const ch = [r.total_new !== r.total_old ? tr('договор') + ' ' + money(r.total_old) + ' → ' + money(r.total_new) : '', r.left_new !== r.left_old ? tr('осталось получить') + ' ' + money(r.left_old) + ' → ' + money(r.left_new) : ''].filter(Boolean).join('\n');
          return (
            <Card key={'er' + r.id} i3="folders" title={(pn(e.place_id) || sv(e.source) || tr('Заказ')) + ' · ' + tr('изменение суммы заказа')} sub={[tr('просит') + ' ' + who1(r.by_name || tr('касса')), dt(r.created_at)].join(' · ')}>
              <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{ch}</Text>
              {r.note ? <Text style={{ color: C.muted, fontSize: 13.5 }}>«{String(r.note)}»</Text> : null}
              <Row>
                <Pill flex kind="ok" title={tr('Одобрить')} disabled={!!busy} onPress={() => ask(tr('Изменить сумму заказа?'), ch, tr('Одобрить'), () => act('er' + r.id, () => rpc('exp_edit_decide', { p_id: r.id, p_ok: true, p_note: null }), tr('Одобрено · сумма изменена')))} />
                <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить изменение?'), '', tr('Отклонить'), () => act('er' + r.id, () => rpc('exp_edit_decide', { p_id: r.id, p_ok: false, p_note: null }), tr('Отклонено · сумма не изменилась')))} />
              </Row>
            </Card>
          );
        })}
        {show('du') && D.due.map((e) => (
          <Card key={'du' + e.id} i3="calendar" tone="bad" title={(pn(e.place_id) || sv(e.source) || '—') + ' · ' + tr('срок оплаты прошёл')} sub={[tr('срок') + ' ' + dmy(e.due), e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : '', (FIRM[e.firm] || {}).name].filter(Boolean).join(' · ')} amount={e.amount}>
            {e.place_id ? <Row><Pill flex kind="plain" title={tr('Открыть объект')} onPress={() => ctx.openObj(e.place_id, null, 'omoney')} /></Row> : null}
          </Card>
        ))}

        {nTeam ? <Head t={tr('Команда')} n={nTeam} /> : null}
        {show('lv') && D.lv.map((r) => (
          <Card key={'lv' + r.id} i3="calendar" title={sn(r.staff_id, r.staff_name) + ' · ' + tr('отсутствие')} sub={[dmy(r.day), hm5(r.t_from) + '–' + hm5(r.t_to)].join(' · ')}>
            {r.reason ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{String(r.reason)}</Text> : null}
            <Row>
              <Pill flex kind="ok" title={tr('Разрешить')} disabled={!!busy} onPress={() => act('lv' + r.id, () => rpc('leave_decide', { p_id: r.id, p_ok: true, p_note: null }), tr('Разрешено · работник получит уведомление'))} />
              <Pill flex kind="bad" title={tr('Отклонить')} disabled={!!busy} onPress={() => ask(tr('Отклонить отсутствие?'), hy(sn(r.staff_id, r.staff_name), 'dat') + ' · ' + dmy(r.day), tr('Отклонить'), () => act('lv' + r.id, () => rpc('leave_decide', { p_id: r.id, p_ok: false, p_note: null }), tr('Отклонено · работник получит уведомление')))} />
            </Row>
          </Card>
        ))}
        {show('ap') && D.ap.map(appeal)}
        {show('dn') && D.dn.map((r) => {
          const lateN = r.due && r.due < td;
          return (
            <Card key={'dn' + r.id} i3="chat" title={who1(r.by_name || tr('касса')) + ' · ' + tr('напоминание')} sub={[dt(r.created_at), r.due ? (lateN ? tr('срок прошёл') + ' ' : r.due === td ? tr('сегодня') + ' · ' : tr('до') + ' ') + dmy(r.due) : '', r.priority === 'urgent' ? tr('срочно') : '', r.status === 'seen' ? tr('вы видели') : ''].filter(Boolean).join(' · ')} tone={lateN || r.priority === 'urgent' ? 'bad' : null}>
              <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{String(r.title || '')}</Text>
              {r.note ? <Text style={{ color: C.ink, fontSize: 14 }}>{String(r.note)}</Text> : null}
              <Row>
                {r.status === 'new' ? <Pill flex kind="plain" title={tr('Видел')} disabled={!!busy} onPress={() => act('dn' + r.id, () => rpc('dir_note_mark', { p_id: r.id, p_what: 'seen', p_note: null }), tr('Отмечено · касса увидит, что вы прочитали'))} /> : null}
                <Pill flex kind="ok" title={tr('Уже сделано')} disabled={!!busy} onPress={() => act('dn' + r.id, () => rpc('dir_note_mark', { p_id: r.id, p_what: 'done', p_note: null }), tr('Отмечено: сделано'))} />
                {r.place_id && pl(r.place_id) ? <Pill kind="plain" title={tr('Объект')} onPress={() => ctx.openObj(r.place_id)} /> : r.lat != null ? <Pill kind="plain" title={tr('Карта')} onPress={() => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng)} /> : null}
              </Row>
            </Card>
          );
        })}

        {show('lt') && late.length ? <Head t={tr('Объекты')} n={late.length} /> : null}
        {show('lt') && late.map(({ p, sc }) => (
          <Card key={'lt' + p.id} i3="o_solar" tone="bad" title={(String(p.client_name || '').trim() || p.name) + ' · ' + tr('срок стадии прошёл')} sub={[String(sc.cur.name || ''), sc.daysIn + ' ' + tr('дн.') + (sc.lim ? ' / ' + sc.lim : ''), (FIRM[p.firm] || {}).name].filter(Boolean).join(' · ')}>
            <Row><Pill flex kind="plain" title={tr('Открыть объект')} onPress={() => ctx.openObj(p.id)} /></Row>
          </Card>
        ))}
      </ScrollView>
      <HandSheet h={hand} pname={hand ? pn(hand.place_id) : ''} onClose={() => setHand(null)} onDone={() => { reload(); ctx.load(); }} />
    </View>
  );
}
