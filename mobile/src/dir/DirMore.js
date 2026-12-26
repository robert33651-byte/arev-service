// Экраны, перенесённые с сайта 24.12 по списку пользователя: «откуда это число», «потрачено за месяц»,
// ожидаемые поступления без объекта, «без фирмы», список отсутствий. Каждый открывается своей плиткой.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { supabase, rpc, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton, flash } from '../ui';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { money } from './DirReqCard';
import { sum } from './money';
import { sv, who1 } from './sv';
import { ExpSheet } from './DirObjParts';
import { RecSheet, recCash } from './DirRec';
import { dmy } from './Sheet';

const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const dm = (t) => { const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const sg = (n) => (n < 0 ? '− ' : '') + money(Math.abs(n));
export const Back = ({ title, sub, onBack }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>{title}</Text>
      {sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sub}</Text> : null}
    </View>
  </View>
);
const Row = ({ title, sub, value, color = C.ink, onPress, last }) => {
  const inner = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderBottomColor: '#edf1ef' }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{title}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text> : null}
      </View>
      <Text style={{ color, fontSize: 14.5, fontWeight: '800' }}>{value}</Text>
      {onPress ? <Icon name="chevron-forward" size={16} color="#8a9893" /> : null}
    </View>
  );
  return onPress ? <Tap onPress={onPress} accessibilityRole="button">{inner}</Tap> : inner;
};

// «Откуда это число»: из чего складывается общий бюджет (как «Որտեղից է այս թիվը» на сайте)
export function Why({ m, onBack, onWin }) {
  const L = [['+', 1, 'В кассе останется', m.cash], ['+', 2, 'В банке', m.bank], ['+', 3, 'Ожидаемая оплата', m.s3], ['+', 4, 'Ожидаемый перевод', m.s4], ['−', 5, 'Остатки партнёров', m.part], ['−', 6, 'Расход по объектам', m.fore], ['−', 7, 'Ежемесячные постоянные', m.fixed], ['−', 8, 'Непредвиденные', m.unpl]];
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
      <Back title={tr('Откуда это число')} sub={tr('Вся компания')} onBack={onBack} />
      <View style={[card, { paddingVertical: 4 }]}>
        {L.map(([s, n, t, v]) => (
          <Tap key={n} onPress={() => onWin(n)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#edf1ef' }}>
            <Text style={{ width: 18, color: s === '+' ? C.ok : C.bad, fontSize: 18, fontWeight: '800' }}>{s}</Text>
            <Text style={{ flex: 1, color: C.ink, fontSize: 14.5, fontWeight: '700' }}>{n + '. ' + tr(t)}</Text>
            <Text style={{ color: s === '+' ? C.ok : C.bad, fontSize: 14.5, fontWeight: '800' }}>{money(v)}</Text>
            <Icon name="chevron-forward" size={16} color="#8a9893" />
          </Tap>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 }}>
          <Text style={{ width: 18, color: C.ink, fontSize: 18, fontWeight: '800' }}>=</Text>
          <Text style={{ flex: 1, color: C.ink, fontSize: 15, fontWeight: '800' }}>{tr('Всего останется')}</Text>
          <Text style={{ color: m.left < 0 ? C.bad : C.ink, fontSize: 17, fontWeight: '800' }}>{sg(m.left)} ֏</Text>
        </View>
      </View>
      {m.ea && m.ea.length ? <View style={[card, { backgroundColor: C.sunSoft }]}><Text style={{ color: C.warn, fontWeight: '700', fontSize: 13 }}>{tr('Не входит в расчёт: ожидаемые поступления без указанного способа оплаты')} · {money(sum(m.ea))} ֏ · {m.ea.length}</Text></View> : null}
    </ScrollView>
  );
}

// «Потрачено за месяц»: выдачи из кассы с начала месяца
export function SpentMonth({ D, ctx, onBack }) {
  const [rec, setRec] = useState(null);
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const L = D.cash.filter((x) => x.kind === 'issue' && x.t >= m0.getTime());
  const pn = (id) => { const p = (D.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
      <RecSheet rec={rec} onClose={() => setRec(null)} onObj={(id) => ctx.openObj(id, null, 'omoney')} />
      <Back title={tr('Потрачено за месяц')} sub={tr('выдано из кассы с начала месяца')} onBack={onBack} />
      <View style={[card, { flexDirection: 'row', alignItems: 'baseline', gap: 8 }]}>
        <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{tr('Всего')} · {L.length}</Text>
        <Text style={{ color: C.bad, fontSize: 22, fontWeight: '800' }}>{money(sum(L))} ֏</Text>
      </View>
      <View style={[card, { paddingVertical: 4 }]}>
        {L.length ? L.slice(0, 300).map((x, i) => <Row key={x.id} last={i === Math.min(L.length, 300) - 1} title={String(x.purpose || who1(x.staff_name) || tr('Выдача'))} sub={[dm(x.t), who1(x.staff_name), pn(x.place_id)].filter(Boolean).join(' · ')} value={'− ' + money(x.amount)} color={C.bad} onPress={() => setRec(recCash(x, pn))} />)
          : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('В этом месяце выдач не было.')}</Muted>}
      </View>
    </ScrollView>
  );
}

// Ожидаемые поступления, записанные без объекта: в списке объектов их не видно
export const noObjList = (D) => (D.exp || []).filter((e) => e.status === 'open' && !e.place_id);
export function NoObj({ D, onBack }) {
  const [open, setOpen] = useState(null);
  const L = noObjList(D).slice().sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const td = new Date().toISOString().slice(0, 10);
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
      <ExpSheet e={open} D={D} pname="" onClose={() => setOpen(null)} />
      <Back title={tr('Поступления без объекта')} sub={tr('записаны без объекта, поэтому в объектах их нет')} onBack={onBack} />
      <View style={[card, { flexDirection: 'row', alignItems: 'baseline', gap: 8 }]}>
        <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }}>{tr('Всего')} · {L.length}</Text>
        <Text style={{ color: C.ok, fontSize: 22, fontWeight: '800' }}>{money(sum(L))} ֏</Text>
      </View>
      <View style={[card, { paddingVertical: 4 }]}>
        {L.length ? L.map((e, i) => <Row key={e.id} last={i === L.length - 1} title={String(e.partner || e.source || '—')} sub={[e.partner && e.source && e.partner !== e.source ? e.source : '', e.due ? tr('до') + ' ' + dmy(e.due) : '', e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : tr('способ не указан'), (FIRM[e.firm] || {}).name, who1(e.by_name)].filter(Boolean).join(' · ')} value={money(e.amount)} color={e.due && e.due < td ? C.bad : C.ink} onPress={() => setOpen(e)} />)
          : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Таких поступлений нет.')}</Muted>}
      </View>
    </ScrollView>
  );
}

// «Без фирмы»: пока фирма не указана, запись не попадает в цифры Arev и Energo. Три кнопки — и готово (firm_set, как на сайте)
export const noFirmCount = (D, d) => (d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && !p.firm).length + (D.exp || []).filter((e) => e.status === 'open' && !e.firm).length;
export function NoFirm({ D, ctx, reload, onBack }) {
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState(null);     // лист оплаты: за что, кто записал, фото, история
  const P = (ctx.d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && !p.firm), E = (D.exp || []).filter((e) => e.status === 'open' && !e.firm);
  const pn = (id) => { const p = (ctx.d.places || []).find((x) => x.id === id); return p ? String(p.client_name || '').trim() || p.name : ''; };
  const set = async (kind, id, firm) => {
    if (busy) return;
    setBusy(id);
    try { await rpc('firm_set', { p_kind: kind, p_id: id, p_firm: firm }); flash(tr('Фирма указана')); await Promise.all([reload(), ctx.load()]); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
    setBusy('');
  };
  const btns = (kind, id) => (
    <View style={{ flexDirection: 'row', gap: 6, paddingTop: 6 }}>
      {[['ae', FIRM.ae.name, '#0f55a8'], ['eb', FIRM.eb.name, '#f26a1b'], ['common', tr('Общее'), C.pine]].map(([f, t, c]) => (
        <Tap key={f} disabled={busy === id} onPress={() => set(kind, id, f)} accessibilityRole="button" style={{ flex: 1, minHeight: 40, borderRadius: 20, backgroundColor: c, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{t}</Text>
        </Tap>
      ))}
    </View>
  );
  const sec = (t, L, row) => (L.length ? (
    <View style={{ gap: 6 }}>
      <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12, paddingHorizontal: 4 }}>{(t + ' · ' + L.length).toUpperCase()}</Text>
      {L.slice(0, 100).map(row)}
    </View>
  ) : null);
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      <ExpSheet e={open} D={D} pname={open ? pn(open.place_id) : ''} onClose={() => setOpen(null)} onObj={(id) => ctx.openObj(id, null, 'omoney')} />
      <Back title={tr('Без фирмы')} sub={tr('пока фирма не указана, запись не входит в цифры по фирмам')} onBack={onBack} />
      {!P.length && !E.length ? <View style={[card, { alignItems: 'center', paddingVertical: 28 }]}><Icon name="checkmark-circle" size={44} color={C.ok} /><Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{tr('У всех фирма указана')}</Text></View> : null}
      {sec(tr('Объекты'), P, (p) => <View key={p.id} style={card}><Tap onPress={() => ctx.openObj(p.id)} accessibilityRole="button"><Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{String(p.client_name || '').trim() || p.name} ›</Text>{p.address ? <Text style={{ color: C.muted, fontSize: 12 }}>{String(p.address)}</Text> : null}</Tap>{btns('place', p.id)}</View>)}
      {sec(tr('Ожидаемые поступления'), E, (e) => <View key={e.id} style={card}><Tap onPress={() => setOpen(e)} accessibilityRole="button" accessibilityHint={tr('Откуда эта сумма')} style={{ gap: 3 }}><View style={{ flexDirection: 'row', gap: 8 }}><Text style={{ flex: 1, color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{pn(e.place_id) || sv(e.source) || '—'}</Text><Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{money(e.amount)} ֏</Text></View>{pn(e.place_id) && e.source ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{String(sv(e.source)).slice(0, 300)}</Text> : null}<Text style={{ color: C.muted, fontSize: 12 }}>{[tr('записал') + ' ' + who1(e.by_name), e.created_at ? dmy(String(e.created_at).slice(0, 10)) : '', e.kind === 'bank' ? tr('перевод') : e.kind === 'cash' ? tr('оплата') : tr('способ не указан')].filter(Boolean).join(' · ')}</Text><Text style={{ color: C.pine, fontSize: 12.5, fontWeight: '800' }}>{tr('Откуда эта сумма')} ›</Text></Tap>{btns('exp', e.id)}</View>)}
      <Muted style={{ fontSize: 12, paddingHorizontal: 4 }}>{tr('Фирма, указанная объекту, переходит и на его ожидаемые оплаты.')}</Muted>
    </ScrollView>
  );
}

// Отсутствия работников за последние 60 дней и на будущее: кто, когда, почему и чем закончилось
export function Leaves({ ctx }) {
  const [L, setL] = useState(null);
  const load = useCallback(async () => {
    const from = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    const q = await supabase.from('leaves').select('id,staff_id,staff_name,day,t_from,t_to,reason,status,decided_by,decide_note').gte('day', from).order('day', { ascending: false }).limit(300);
    setL(q.error ? [] : (q.data || []));
  }, []);
  useEffect(() => { load(); }, [load]);
  const ST = { pending: [tr('ждёт решения'), C.warn], approved: [tr('разрешено'), C.ok], refused: [tr('отклонено'), C.bad], rejected: [tr('отклонено'), C.bad], cancelled: [tr('отменено'), C.muted] };
  if (L == null) return <Skeleton rows={4} />;
  if (!L.length) return <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('За последние два месяца отсутствий не было.')}</Muted>;
  return (
    <View style={[card, { paddingVertical: 4 }]}>
      {L.map((x, i) => { const st = ST[x.status] || [String(x.status), C.muted]; return (
        <Tap key={x.id} onPress={() => ctx.openPerson(x.staff_id)} accessibilityRole="button" style={{ paddingVertical: 9, borderBottomWidth: i === L.length - 1 ? 0 : 1, borderBottomColor: '#edf1ef', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ flex: 1, color: C.ink, fontSize: 14.5, fontWeight: '800' }}>{who1(x.staff_name)} · {dmy(x.day)}</Text>
            <Text style={{ color: st[1], fontSize: 12, fontWeight: '800' }}>{st[0]}</Text>
          </View>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{[String(x.t_from || '').slice(0, 5) + '–' + String(x.t_to || '').slice(0, 5), x.reason, x.decided_by ? who1(x.decided_by) : '', x.decide_note].filter(Boolean).join(' · ')}</Text>
        </Tap>
      ); })}
    </View>
  );
}
