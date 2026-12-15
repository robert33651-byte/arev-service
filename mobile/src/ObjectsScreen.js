// Объекты работника: данные, карточка, список и страница объекта (вкладки «Дела», «Данные», «Заметки», «Ход»).
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, Linking, useWindowDimensions } from 'react-native';
import { supabase } from './supabase';
import { C, Card, Tap, Icon, Ring, Muted, T, Row, Skeleton } from './ui';
import { FirmChip, StageDots, GREEN, FIRM } from './ui3';
import { tr, loc } from './i18n';

const p2 = (n) => String(n).padStart(2, '0');
const hmOf = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };

/* ---------- данные ---------- */

// Загрузка того, что нужно для объектов: справочник стадий, непрочитанное, объекты, где я участвовал
export async function loadObjData(uid) {
  const [defsR, unR, msgR, phR] = await Promise.all([
    supabase.from('stage_defs').select('firm,idx,name,grp,lim_days').order('idx'),
    supabase.rpc('place_unread'),
    supabase.from('place_msgs').select('place_id').eq('staff_id', uid).limit(500),
    supabase.from('work_photos').select('place_id').eq('staff_id', uid).not('place_id', 'is', null).limit(500),
  ]);
  const defs = { ae: [], eb: [] };
  (defsR.data || []).forEach((d) => { if (defs[d.firm]) defs[d.firm].push(d); });
  const unread = {};
  (Array.isArray(unR.data) ? unR.data : []).forEach((x) => { unread[x.place_id] = x.n; });
  const involved = {};
  (msgR.data || []).forEach((x) => { involved[x.place_id] = 1; });
  (phR.data || []).forEach((x) => { involved[x.place_id] = 1; });
  return { defs, unread, involved, ok: !defsR.error };
}

// Где объект по стадиям: текущая, номер внутри группы, сколько дней и не просрочено ли
export function stageScope(defsAll, p) {
  const defs = ((defsAll && defsAll[p.firm]) || []).slice().sort((a, b) => a.idx - b.idx);
  if (!defs.length) return null;
  const cur = defs.find((d) => d.idx === p.stage) || defs[0];
  const grp = cur.grp || null;
  const list = grp ? defs.filter((d) => d.grp === grp) : defs;
  const done = !!p.stage_done;
  const at = done ? list.length : Math.max(0, list.findIndex((d) => d.idx === cur.idx));
  const groups = grp ? defs.map((d) => d.grp).filter((g, i, a) => a.indexOf(g) === i) : null;
  const daysIn = p.stage_at ? Math.max(0, Math.floor((Date.now() - new Date(p.stage_at).getTime()) / 86400000)) : 0;
  const lim = cur.lim_days || 0;
  return { defs, list, at, total: list.length, cur, groups, gi: groups ? groups.indexOf(grp) : 0, daysIn, lim, late: lim > 0 && daysIn > lim && !done, done };
}

// Объекты работника: мои (я ответственный), где участвовал
export function deriveObjects(st, uid) {
  const od = st.obj || { defs: { ae: [], eb: [] }, unread: {}, involved: {} };
  const all = (st.places || []).filter((p) => (p.firm === 'ae' || p.firm === 'eb') && p.stage != null && !p.client_at);
  const mine = all.filter((p) => p.holder_id === uid && !p.stage_done);
  const other = all.filter((p) => p.holder_id !== uid && od.involved[p.id]);
  const byName = (a, b) => String(a.name).localeCompare(String(b.name));
  mine.sort((a, b) => (od.unread[b.id] ? 1 : 0) - (od.unread[a.id] ? 1 : 0) || byName(a, b));
  other.sort(byName);
  return { mine, other, defs: od.defs, unread: od.unread };
}

const kw = (p) => (p.power_kw ? ' · ' + String(p.power_kw).replace('.', ',') + tr('кВт') : '');
export const placeTitle = (p) => String(p.name || '') + kw(p);

/* ---------- карточка объекта ---------- */

export function ObjectCard({ p, defs, mine, unread, onOpen }) {
  const sc = stageScope(defs, p);
  if (!sc) return null;
  const col = sc.late ? C.sun : GREEN;
  const num = sc.done ? sc.total + '/' + sc.total : (sc.at + 1) + '/' + sc.total;
  return (
    <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={placeTitle(p)} style={{ borderRadius: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ring size={64} part={sc.done ? 1 : (sc.at + 1) / sc.total} color={col}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }}>{num}</Text>
        </Ring>
        <View style={{ flex: 1, gap: 5 }}>
          <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{placeTitle(p)}</Text>
          <FirmChip firm={p.firm} />
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <View accessible={false} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#eef3f0', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={mine ? 'arrow-forward' : 'eye-outline'} size={20} color={C.ink} />
          </View>
          {unread ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{unread}</Text></View> : null}
        </View>
      </View>
      {sc.groups ? <GroupChips sc={sc} /> : null}
      {mine ? null : <Muted>{tr('Ответственный')}{': '}<Text style={{ fontWeight: '700', color: C.ink }}>{p.holder_name || '—'}</Text></Muted>}
      <StageDots total={sc.total} at={sc.at} late={sc.late} done={sc.done} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ backgroundColor: sc.done ? C.pine : col, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 5, flexShrink: 1 }}>
          <Text numberOfLines={2} style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>{sc.done ? tr('Работа завершена') : sc.cur.name}</Text>
        </View>
        {!sc.done && p.stage_at ? <Muted>{sc.daysIn}{tr(' дн.')}{sc.lim ? ' / ' + sc.lim : ''}</Muted> : null}
      </View>
    </Tap>
  );
}

// Группы стадий EnergoBuild: пройденная — с галочкой, текущая — тёмная, будущая — светлая
function GroupChips({ sc }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {sc.groups.map((g, i) => {
        const now = i === sc.gi, past = i < sc.gi || (sc.done && i <= sc.gi);
        return (
          <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4, backgroundColor: now && !sc.done ? C.pine : '#eaf0ed' }}>
            {past ? <Icon name="checkmark" size={15} color={C.ink} /> : null}
            <Text style={{ fontSize: 13, fontWeight: now ? '800' : '600', color: now && !sc.done ? '#fff' : past ? C.ink : C.muted }}>{g}</Text>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- список ---------- */

const Title = ({ children, n }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 }}>
    <Text style={{ color: C.ink, fontWeight: '800', fontSize: 20 }}>{children}</Text>
    {n ? <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: '#e2eae6', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.ink, fontWeight: '800', fontSize: 13 }}>{n}</Text></View> : null}
  </View>
);

export function MyObjects({ ctx, limit }) {
  const d = deriveObjects(ctx.st, ctx.uid);
  const list = limit ? d.mine.slice(0, limit) : d.mine;
  if (!d.mine.length) return null;
  return (
    <>
      <Title n={d.mine.length}>{tr('В моих руках')}</Title>
      {list.map((p) => <ObjectCard key={p.id} p={p} defs={d.defs} mine unread={d.unread[p.id]} onOpen={() => ctx.nav('obj', { id: p.id })} />)}
      {limit && d.mine.length > limit ? (
        <Tap onPress={() => ctx.goTab('objects')} style={{ borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>{tr('Все')} · {d.mine.length}</Text>
        </Tap>
      ) : null}
    </>
  );
}

export function ObjectsList({ ctx }) {
  const d = deriveObjects(ctx.st, ctx.uid);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={!!ctx.refreshing} onRefresh={ctx.refresh} colors={[C.pine]} />}>
      <MyObjects ctx={ctx} />
      {!d.mine.length ? (
        <Card><T style={{ fontWeight: '700' }}>{tr('Сейчас объектов в ваших руках нет')}</T><Muted>{tr('Когда кассир или коллега передаст вам объект, он появится здесь, и придёт уведомление.')}</Muted></Card>
      ) : null}
      {d.other.length ? (
        <>
          <View style={{ gap: 2 }}>
            <Title n={d.other.length}>{tr('Где участвовал(а)')}</Title>
            <Muted>{tr('Видно состояние, даже когда работа уже не у вас.')}</Muted>
          </View>
          {d.other.map((p) => <ObjectCard key={p.id} p={p} defs={d.defs} unread={d.unread[p.id]} onOpen={() => ctx.nav('obj', { id: p.id })} />)}
        </>
      ) : null}
    </ScrollView>
  );
}

/* ---------- страница объекта ---------- */

const TABS = [['todo', 'Дела'], ['data', 'Данные'], ['notes', 'Заметки'], ['flow', 'Ход']];

export function ObjectPage({ ctx, id }) {
  const { st, uid } = ctx;
  const p = (st.places || []).find((x) => x.id === id);
  const [tab, setTab] = useState('todo');
  const narrow = useWindowDimensions().width < 360;
  const [msgs, setMsgs] = useState(null);
  const loadMsgs = useCallback(async () => {
    const r = await supabase.from('place_msgs').select('*').eq('place_id', id).order('at', { ascending: true }).limit(200);
    if (!r.error) setMsgs(r.data || []);
    supabase.rpc('place_seen', { p_place: id }).then(() => {}, () => {});
  }, [id]);
  useEffect(() => { loadMsgs(); const t = setInterval(loadMsgs, 15000); return () => clearInterval(t); }, [loadMsgs]);
  if (!p) return <View style={{ padding: 16 }}><Muted>{tr('Объект не найден.')}</Muted></View>;
  const sc = stageScope((st.obj || {}).defs, p);
  const isMine = p.holder_id === uid;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 24, padding: 5, marginHorizontal: 16, gap: 2 }}>
        {TABS.map(([k, l]) => (
          <Tap key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? '#fff' : 'transparent' }}>
            <Text numberOfLines={1} style={{ fontSize: narrow ? 12.5 : 14, fontWeight: tab === k ? '800' : '600', color: tab === k ? C.ink : C.muted }}>{tr(l)}</Text>
          </Tap>
        ))}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={!!ctx.refreshing} onRefresh={() => { ctx.refresh(); loadMsgs(); }} colors={[C.pine]} />}>
        {!isMine ? (
          <View style={{ backgroundColor: C.infoSoft, borderRadius: 18, padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name="eye-outline" size={20} color={C.info} />
            <Text style={{ flex: 1, color: C.ink, fontSize: 14 }}>{tr('Вы только смотрите. Ответственный')}{': '}<Text style={{ fontWeight: '800' }}>{p.holder_name || '—'}</Text></Text>
          </View>
        ) : null}
        {tab === 'todo' ? <TodoTab p={p} sc={sc} msgs={msgs} isMine={isMine} onNotes={() => setTab('notes')} /> : null}
        {tab === 'data' ? <DataTab p={p} equip={(st.equip || []).filter((e) => e.place_id === p.id)} /> : null}
        {tab === 'notes' ? <NotesTab msgs={msgs} uid={uid} /> : null}
        {tab === 'flow' ? <FlowTab sc={sc} p={p} /> : null}
      </ScrollView>
    </View>
  );
}

function StageCard({ sc }) {
  const col = sc.late ? C.sun : GREEN;
  return (
    <View style={{ borderRadius: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: sc.late ? C.sunSoft : C.okSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={sc.done ? 'checkmark-circle' : 'construct'} size={26} color={col} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>{sc.done ? tr('Готово') : tr('Этап') + ' ' + (sc.at + 1) + '/' + sc.total}</Text>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 20 }}>{sc.done ? tr('Работа завершена') : sc.cur.name}</Text>
        </View>
        {!sc.done ? <View style={{ backgroundColor: sc.late ? C.sunSoft : '#eef3f0', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 }}><Text style={{ color: sc.late ? C.warn : C.ink, fontWeight: '800', fontSize: 13 }}>{sc.daysIn}{tr(' дн.')}{sc.lim ? ' / ' + sc.lim : ''}</Text></View> : null}
      </View>
      <StageDots total={sc.total} at={sc.at} late={sc.late} done={sc.done} />
    </View>
  );
}

function TodoTab({ p, sc, msgs, isMine, onNotes }) {
  if (!sc) return <Muted>{tr('Для этого объекта ещё не выбрана фирма.')}</Muted>;
  const hasPhoto = (msgs || []).some((m) => m.kind === 'photo' && m.tag === 'stage' && m.stage === p.stage);
  const qc = sc.cur && /qc/.test(String(sc.cur.kind || '')) ? true : false;
  return (
    <>
      <StageCard sc={sc} />
      {isMine && !sc.done ? (
        <>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Что делать на этом этапе')}</Text>
          <Tap onPress={onNotes} accessibilityRole="button" style={{ borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: hasPhoto ? C.okSoft : C.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={hasPhoto ? 'checkmark' : 'camera'} size={22} color={hasPhoto ? C.ok : C.warn} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Сфотографировать работу')}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{hasPhoto ? tr('фото этапа есть') : tr('обязательно перед передачей дальше')}</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={C.muted} />
          </Tap>
        </>
      ) : null}
    </>
  );
}

function DataTab({ p, equip }) {
  const call = () => Linking.openURL('tel:' + String(p.phone).replace(/[^\d+]/g, ''));
  const map = () => Linking.openURL(p.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.address || p.name));
  return (
    <>
      <Card style={{ paddingVertical: 4 }}>
        <Row icon="business" title={p.name} sub={(FIRM[p.firm] ? FIRM[p.firm].name : '') + kw(p)} />
        {p.client_name ? <Row icon="person" title={p.client_name} sub={tr('Клиент')} /> : null}
        {p.phone ? <Row icon="call" title={p.phone} sub={tr('Позвонить')} onPress={call} /> : null}
        <Row icon="location" title={p.address || tr('Адрес не указан')} sub={tr('Построить маршрут')} onPress={map} last />
      </Card>
      {p.note ? <Card><Muted>{tr('Заметка')}</Muted><T>{p.note}</T></Card> : null}
      {equip.length ? (
        <Card>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Оборудование')}</Text>
          {equip.map((e) => <Muted key={e.id}>{e.qty || 1} × {e.kind}{e.model ? ' · ' + e.model : ''}</Muted>)}
        </Card>
      ) : null}
    </>
  );
}

function NotesTab({ msgs, uid }) {
  if (msgs == null) return <Skeleton rows={3} />;
  if (!msgs.length) return <Card><T style={{ fontWeight: '700' }}>{tr('Заметок пока нет')}</T><Muted>{tr('Здесь будут фото, файлы и сообщения по объекту.')}</Muted></Card>;
  return (
    <View style={{ gap: 8 }}>
      {msgs.map((m) => {
        if (m.kind === 'sys') return <Text key={m.id} style={{ textAlign: 'center', color: C.muted, fontSize: 12.5, paddingHorizontal: 12 }}>{m.body}</Text>;
        const me = m.staff_id === uid;
        return (
          <View key={m.id} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: me ? '#dcefd0' : '#fff', borderRadius: 18, padding: 10, gap: 2 }}>
            {!me ? <Text style={{ color: C.info, fontWeight: '800', fontSize: 12.5 }}>{m.by_name}</Text> : null}
            <Text style={{ color: C.ink, fontSize: 15 }}>{m.kind === 'text' ? m.body : m.kind === 'photo' ? tr('Фото') : m.kind === 'voice' ? tr('Голосовое') : (m.fname || tr('Файл'))}</Text>
            <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{hmOf(m.at)}</Text>
          </View>
        );
      })}
    </View>
  );
}

function FlowTab({ sc, p }) {
  if (!sc) return null;
  const rows = sc.defs;
  return (
    <Card style={{ paddingVertical: 6 }}>
      {rows.map((d, i) => {
        const past = sc.done || d.idx < sc.cur.idx, now = !sc.done && d.idx === sc.cur.idx;
        const head = d.grp && (i === 0 || rows[i - 1].grp !== d.grp);
        return (
          <View key={d.idx}>
            {head ? <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12.5, paddingTop: 10 }}>{d.grp}</Text> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: past ? GREEN : now ? (sc.late ? C.sun : GREEN) : '#fff', borderWidth: 2, borderColor: past || now ? (now && sc.late ? C.sun : GREEN) : 'rgba(18,58,51,0.28)' }}>
                {past ? <Icon name="checkmark" size={14} color="#fff" /> : now ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} /> : null}
              </View>
              <Text style={{ flex: 1, color: past || now ? C.ink : C.muted, fontWeight: now ? '800' : '600', fontSize: 15 }}>{d.name}</Text>
              {now && p.stage_at ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{sc.daysIn}{tr(' дн.')}{sc.lim ? ' / ' + sc.lim : ''}</Text> : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}
