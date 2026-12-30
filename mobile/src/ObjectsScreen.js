// Объекты работника: данные, карточка, список и страница объекта. С версии 3.2 объект открывается как чат:
// сверху клиент и закреплённая полоска стадии, ниже лента; «Дела» и «Данные» открываются поверх.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, ScrollView, RefreshControl, Linking, Modal, Pressable, Alert, TextInput, useWindowDimensions } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { deviceId, getFix } from './device';
import { useFileDrop } from './platform';
import { MapPicker } from './MapPicker';
import { NotesFeed, FileRow, isImgMsg } from './NotesFeed';
import { Thumbs } from './Thumbs';
import { ObjMoney, QcCard, ExtraSheet, HandSheet } from './ObjMoney';
import { StickerPanel, StickerForm } from './Stickers';
import { isOffice } from './office';
import * as DocumentPicker from 'expo-document-picker';
import { CameraSheet, preparePhoto, uploadPhoto } from './photo';
import { pqAdd, pqFlush } from './placeq';
import { C, Card, Tap, Icon, Ring, Muted, T, Row, Skeleton, Btn, Flag, flash } from './ui';
import { DocFillSheet } from './LeadsScreen';
import { MeasRow } from './MeasForm';
import { FirmChip, FirmLogo, StageDots, GREEN, FIRM } from './ui3';
import { isEarly, nextStage } from './early';
import { tr, loc } from './i18n';
import { Icon3 } from './icons3';
import { ChainLink } from './Chain';
import { isNew17, no17, S_OBJ, stageName, useStageCard, StageLine, StageSheet17 } from './Stage17';

const p2 = (n) => String(n).padStart(2, '0');
const hmOf = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };

/* ---------- данные ---------- */

// Загрузка того, что нужно для объектов: справочник стадий, непрочитанное, объекты, где я участвовал
export async function loadObjData(uid) {
  const [defsR, unR, msgR, phR, lastR, roleR] = await Promise.all([
    supabase.from('stage_defs').select('firm,idx,name,grp,lim_days,role,kind').order('idx'),
    supabase.rpc('place_unread'),
    supabase.from('place_msgs').select('place_id').eq('staff_id', uid).limit(500),
    supabase.from('work_photos').select('place_id').eq('staff_id', uid).not('place_id', 'is', null).limit(500),
    supabase.from('place_msgs').select('place_id,by_name,staff_id,kind,body,fname,at').order('at', { ascending: false }).limit(300),
    supabase.from('stage_role_staff').select('firm,role').eq('staff_id', uid),
  ]);
  const roles = {};   // за какие отделы стадий я отвечаю: { ae: { meas: 1 } }
  ((roleR && roleR.data) || []).forEach((x) => { (roles[x.firm] || (roles[x.firm] = {}))[x.role] = 1; });
  const defs = { ae: [], ae0: [], eb: [], hh: [] };   // ae0 — прежние стадии Solar, их названия нужны истории; hh — дорожка «Հեղինակային հսկողություն» (EnergoBuild)
  (defsR.data || []).forEach((d) => { if (defs[d.firm]) defs[d.firm].push(d); });
  const unread = {};
  (Array.isArray(unR.data) ? unR.data : []).forEach((x) => { unread[x.place_id] = x.n; });
  const involved = {};
  (msgR.data || []).forEach((x) => { involved[x.place_id] = 1; });
  (phR.data || []).forEach((x) => { involved[x.place_id] = 1; });
  const last = {};   // последнее сообщение по каждому объекту — для списка-чата
  (lastR.data || []).forEach((x) => { if (!last[x.place_id]) last[x.place_id] = x; });
  return { defs, unread, involved, last, roles, ok: !defsR.error };
}

// Где объект по стадиям: текущая, номер внутри группы, сколько дней и не просрочено ли
export function stageScope(defsAll, p) {
  const defs = ((defsAll && defsAll[p.hh || p.stage >= 100 ? 'hh' : p.firm]) || []).slice().sort((a, b) => a.idx - b.idx);
  if (!defs.length) return null;
  const cur = defs.find((d) => d.idx === p.stage) || defs[0];
  const grp = cur.grp || null;
  const s17 = p.firm === 'ae' && cur.idx >= S_OBJ;   // новые стадии Solar: у объекта своя часть 7–17, номера общие
  const list = s17 ? defs.filter((d) => d.idx >= S_OBJ) : grp ? defs.filter((d) => d.grp === grp) : defs;
  const done = !!p.stage_done;
  const at = done ? list.length : Math.max(0, list.findIndex((d) => d.idx === cur.idx));
  const groups = grp ? defs.map((d) => d.grp).filter((g, i, a) => a.indexOf(g) === i) : null;
  const daysIn = p.stage_at ? Math.max(0, Math.floor((Date.now() - new Date(p.stage_at).getTime()) / 86400000)) : 0;
  const lim = cur.lim_days || 0;
  return { defs, list, at, total: list.length, cur, groups, gi: groups ? groups.indexOf(grp) : 0, daysIn, lim, late: lim > 0 && daysIn > lim && !done, done, er: list.map((d) => isEarly(p, d.idx)), s17, no: s17 ? no17(cur.idx) : at + 1, of: s17 ? 17 : list.length, name: (i) => stageName(defsAll, p, i) };
}

// Придёт ли объект ко мне по моей роли: 'now' — стадия уже моего отдела, но объект у другого; 'next' — моя стадия следующая
export function soonMine(defs, roles, p, uid) {
  if (!roles || isNew17(p) || p.holder_id === uid || p.stage_done || p.dir_own || p.stage == null) return '';
  const r = roles[p.hh || p.stage >= 100 ? 'hh' : p.firm]; if (!r) return '';
  const sc = stageScope(defs, p); if (!sc) return '';
  if (sc.cur.role && r[sc.cur.role]) return 'now';
  const next = nextStage(sc.defs, p, sc.cur.idx);
  return next && next.role && r[next.role] ? 'next' : '';
}
// Важность объекта для работника: мои просроченные → мои с непрочитанным → мои → скоро мои → чужие просроченные → остальные
export function objRank(defs, roles, unread, p, uid) {
  const sc = p.stage == null || p.dir_own ? null : stageScope(defs, p), late = !!(sc && sc.late);
  if (p.holder_id === uid) return late ? 0 : unread[p.id] ? 1 : 2;
  const s = soonMine(defs, roles, p, uid);
  return s === 'now' ? 3 : s === 'next' ? 4 : late ? 5 : 6;
}

// Объекты работника: мои (я ответственный), где участвовал
export function deriveObjects(st, uid) {
  const od = st.obj || { defs: { ae: [], eb: [] }, unread: {}, involved: {} };
  const all = (st.places || []).filter((p) => (p.firm === 'ae' || p.firm === 'eb' || p.dir_own) && (p.stage != null || p.dir_own || p.kind === 'client' || !p.kind) && !p.client_at);
  const mine = all.filter((p) => p.holder_id === uid && !p.stage_done);
  const other = all.filter((p) => p.holder_id !== uid && od.involved[p.id]);
  const byName = (a, b) => String(a.name).localeCompare(String(b.name));
  const rk = (p) => objRank(od.defs, od.roles, od.unread, p, uid);
  mine.sort((a, b) => rk(a) - rk(b) || byName(a, b));
  other.sort(byName);
  const live = all.filter((p) => !p.stage_done).sort((a, b) => rk(a) - rk(b) || byName(a, b)), fin = all.filter((p) => p.stage_done).sort(byName);
  return { mine, other, live, fin, defs: od.defs, unread: od.unread, last: od.last || {}, roles: od.roles || {} };
}

const kw = (p) => (p.power_kw ? ' · ' + String(p.power_kw).replace('.', ',') + tr('кВт') : '');
export const placeTitle = (p) => String(p.name || '') + kw(p);

/* ---------- карточка объекта ---------- */

// значок объекта: солнце — Arev Energy, электричество — EnergoBuild
export function ObjAvatar({ p, size = 48 }) {
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#eef3f0' }}>
      <Icon3 name={p.firm === 'eb' ? 'o_electro' : 'o_solar'} size={size} />
    </View>
  );
}
// клиент — на первом месте; если клиента нет, название объекта
// «Մեր օբյեկտ» (свой объект компании): на первом месте название объекта, имя — второй строкой
export const objWho = (p) => (p.dir_own ? placeTitle(p) : String(p.client_name || '').trim() || placeTitle(p));
export const objSub = (p) => (p.dir_own ? (String(p.client_name || '').trim() && String(p.client_name).trim() !== placeTitle(p) ? String(p.client_name).trim() : (p.address || '')) : (String(p.client_name || '').trim() ? placeTitle(p) : (p.address || '')));
export const OwnChip = () => <View style={{ backgroundColor: '#ece8ff', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: '#5b43d6', fontWeight: '800', fontSize: 11.5 }}>{tr('Наш объект')}</Text></View>;
const lastLine = (m, uid) => {
  if (!m) return '';
  const what = m.kind === 'photo' ? tr('Фото') : m.kind === 'voice' ? tr('Голосовое') : m.kind === 'file' ? (m.fname || tr('Файл')) : String(m.body || '');
  if (m.kind === 'sys') return what;
  return (m.staff_id === uid ? tr('Вы') : String(m.by_name || '').split(' ')[0]) + '՝ ' + what;
};
const lastWhen = (m) => {
  if (!m) return '';
  const d = new Date(m.at), n = new Date();
  return d.toDateString() === n.toDateString() ? hmOf(m.at) : p2(d.getDate()) + '.' + p2(d.getMonth() + 1);
};

export function ObjectCard({ p, defs, mine, unread, last, uid, onOpen, soon }) {
  const sc = p.stage == null || p.dir_own ? null : stageScope(defs, p);   // у «нашего объекта» стадий нет
  const noSt = !sc && !p.dir_own;   // стадию ещё не указали: объект всё равно виден всем
  const num = !sc ? '' : sc.done ? sc.of + '/' + sc.of : sc.no + '/' + sc.of;
  const sub = objSub(p);
  return (
    <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={objWho(p)} style={{ borderRadius: 24, backgroundColor: '#fff', borderWidth: 1.5, borderColor: mine ? C.sun : C.glassLine, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <ObjAvatar p={p} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 17 }}>{objWho(p)}</Text>
            {last ? <Text style={{ color: C.muted, fontSize: 12 }}>{lastWhen(last)}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ backgroundColor: FIRM[p.firm] ? FIRM[p.firm].bg : '#eee', borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1 }}><Text style={{ color: FIRM[p.firm] ? FIRM[p.firm].fg : C.ink, fontWeight: '700', fontSize: 11.5 }}>{p.firm === 'eb' ? 'Energo' : FIRM.ae.short}</Text></View>
            {sub ? <Text numberOfLines={1} style={{ flex: 1, color: C.muted, fontSize: 13 }}>{sub}</Text> : null}
          </View>
          {p.lat == null ? <View style={{ alignSelf: 'flex-start', backgroundColor: C.badSoft, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: C.bad, fontWeight: '800', fontSize: 12 }}>{tr('Место не указано')}</Text></View> : null}
          {soon ? <View style={{ alignSelf: 'flex-start', backgroundColor: C.sunSoft, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: C.warn, fontWeight: '800', fontSize: 12 }}>{tr(soon === 'now' ? 'Стадия вашего отдела' : 'Скоро придёт к вам')}</Text></View> : null}
        </View>
      </View>
      {last || unread ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontSize: 13.5 }}>{lastLine(last, uid)}</Text>
          {unread ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.sunInk, fontSize: 12, fontWeight: '800' }}>{unread}</Text></View> : null}
        </View>
      ) : null}
      {sc && sc.groups ? <GroupChips sc={sc} /> : null}
      {sc ? <StageDots total={sc.total} at={sc.at} late={sc.late} done={sc.done} er={sc.er} /> : null}
      {!sc ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{noSt ? <View style={{ backgroundColor: C.sunSoft, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: C.warn, fontWeight: '800', fontSize: 11.5 }}>{tr('Стадия не указана')}</Text></View> : <OwnChip />}<View style={{ flex: 1 }} />{mine ? <View style={{ backgroundColor: C.sun, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 11.5 }}>{tr('у вас')}</Text></View> : null}</View> : null}
      {!sc ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {p.dir_own ? <OwnChip /> : null}
        <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 13 }}>{num}{' · '}{sc.done ? tr('Работа завершена') : sc.cur.name}{!sc.done && p.stage_at ? ' · ' + sc.daysIn + tr(' дн.') + (sc.lim ? ' / ' + sc.lim : '') : ''}</Text>
        {mine ? <View style={{ backgroundColor: C.sun, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 11.5 }}>{tr('у вас')}</Text></View>
          : <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12, maxWidth: '40%' }}>{String(p.holder_name || '—').split(' ')[0]}</Text>}
      </View>}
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
      {list.map((p) => <ObjectCard key={p.id} p={p} defs={d.defs} mine unread={d.unread[p.id]} last={d.last[p.id]} uid={ctx.uid} onOpen={() => ctx.nav('obj', { id: p.id })} />)}
      {limit && d.mine.length > limit ? (
        <Tap onPress={() => ctx.goTab('objects')} style={{ borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}>
          <Text style={{ color: C.ink, fontWeight: '800' }}>{tr('Все')} · {d.mine.length}</Text>
        </Tap>
      ) : null}
    </>
  );
}

// карточка «не объекта» в общем списке: новый клиент, замер или заказ на обслуживание
function MiniCard({ icon, who, sub, line, chip, chipKind, when, mine, onOpen }) {
  const ck = chipKind === 'bad' ? [C.badSoft, C.bad] : chipKind === 'info' ? [C.infoSoft, C.info] : [C.sunSoft, C.warn];
  return (
    <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={who} style={{ borderRadius: 24, backgroundColor: '#fff', borderWidth: 1.5, borderColor: mine ? C.sun : C.glassLine, padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessible={false} style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: '#eef3f0' }}><Icon3 name={icon} size={48} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 17 }}>{who}</Text>
            {when ? <Text style={{ color: C.muted, fontSize: 12 }}>{when}</Text> : null}
          </View>
          {sub ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13 }}>{sub}</Text> : null}
        </View>
      </View>
      {line ? <Text numberOfLines={1} style={{ color: C.ink, fontSize: 13.5 }}>{line}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ backgroundColor: ck[0], borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: ck[1], fontWeight: '800', fontSize: 12 }}>{chip}</Text></View>
        <View style={{ flex: 1 }} />
        {mine ? <View style={{ backgroundColor: C.sun, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 11.5 }}>{tr('у вас')}</Text></View> : null}
      </View>
    </Tap>
  );
}
const dm2 = (ts) => { const d = new Date(ts); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const daysAgo = (ts) => Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 864e5));
const FILTERS = [['mine', 'Мои'], ['oth', 'Где участвовал(а)'], ['all', 'Все'], ['lead', 'Новые клиенты'], ['meas', 'Замеры'], ['srv', 'Обслуживание'], ['fin', 'Завершённые']];
const LIM = 40;
const norm = (t) => String(t || '').toLowerCase();
const digitsOf = (t) => String(t || '').replace(/\D/g, '');

// Общий список-чат: все объекты и все новые клиенты видны всем; по умолчанию — «Мои»
export function ObjectsList({ ctx }) {
  const { uid, st } = ctx;
  const d = deriveObjects(st, uid);
  const [flt, setFlt] = useState('all');     // all | own | fin; свои объекты всегда вверху любого списка
  const [side, setSide] = useState('obj');   // obj — объекты, cl — клиенты: списки раздельные
  const [clf, setClf] = useState('new');     // группы клиентов не пересекаются: new | meas | hold | closed
  const [q, setQ] = useState('');
  const [qFocus, setQFocus] = useState(false);
  const [firm, setFirm] = useState('');
  const [more, setMore] = useState(LIM);
  const [lead, setLead] = useState(null);
  const [leads, setLeads] = useState([]);
  const loadLeads = useCallback(async () => {
    try {
      // полный список вместе с отклонёнными и пояснениями (32c); если базы с ним ещё нет — прежний список
      const b2 = await supabase.rpc('leads_board2');
      if (!b2.error && Array.isArray(b2.data)) { setLeads(b2.data); return; }
      const b = await supabase.rpc('leads_board');
      if (!b.error && Array.isArray(b.data)) { setLeads(b.data); return; }
      // база ещё без общего списка: показываем только свои заявки
      const q2 = (col) => supabase.from('leads').select('id,client_name,address,phone,firm,stage,need_meas,need,holder_id,staff_id,found_by,created_at,touched_at,hold_until').eq(col, uid).order('created_at', { ascending: false }).limit(60);
      const rs = await Promise.all([q2('staff_id'), q2('holder_id'), q2('found_by')]); const seen = {};
      setLeads(rs.reduce((a, r) => a.concat(r.error ? [] : r.data || []), []).filter((x) => !seen[x.id] && (seen[x.id] = 1) && x.stage !== 'object' && x.stage !== 'closed'));
    } catch (e) {}
  }, [uid]);
  useEffect(() => { loadLeads(); const t = setInterval(loadLeads, 30000); return () => clearInterval(t); }, [loadLeads]);
  useEffect(() => { setMore(LIM); }, [flt, q, firm, side, clf]);
  const tickets = (st.mine || []).filter((t) => ['assigned', 'enroute', 'onsite'].includes(t.status));
  // поиск по названию, клиенту, адресу и телефону; фирма
  const qq = norm(q.trim()), qd = digitsOf(q);
  const okTxt = (a) => !qq || a.some((x) => norm(x).includes(qq)) || (qd.length >= 3 && digitsOf(a[a.length - 1]).includes(qd));
  const okP = (p) => (!firm || p.firm === firm) && okTxt([p.name, p.client_name, p.address, p.phone]);
  const okL = (l) => (!firm || l.firm === firm) && okTxt([l.client_name, l.address, l.phone, l.num ? '№' + l.num : '']);
  const myL = (l) => l.holder_id === uid || l.staff_id === uid || l.found_by === uid;
  const sortL = (a, b) => (myL(b) ? 1 : 0) - (myL(a) ? 1 : 0);
  // фирма — жёсткий фильтр: по ней считаются и списки, и все числа
  const inFirm = (x) => !firm || x.firm === firm;
  const leadsF = leads.filter(inFirm);
  const isClosed = (l) => l.stage === 'closed', isHold = (l) => !isClosed(l) && !!l.hold_until, isOpen = (l) => !isClosed(l) && !l.hold_until;
  const meas = leads.filter((l) => isOpen(l) && l.need_meas && okL(l)).sort(sortL), fresh = leads.filter((l) => isOpen(l) && !l.need_meas && okL(l)).sort(sortL);
  const heldL = leads.filter((l) => isHold(l) && okL(l)).sort(sortL), closedL = leads.filter((l) => isClosed(l) && okL(l)).sort(sortL);
  const mineP = d.mine.filter(okP), othP = d.other.filter(okP), liveP = d.live.filter(okP), finP = d.fin.filter(okP).sort((a, b) => (a.holder_id === uid ? 0 : 1) - (b.holder_id === uid ? 0 : 1));
  const liveN = d.live.filter(inFirm).length, ownN = d.live.filter((p) => inFirm(p) && p.dir_own).length;
  const cnt = { mine: d.mine.filter(inFirm).length, oth: d.other.length, all: liveN, lead: leadsF.filter((l) => isOpen(l) && !l.need_meas).length, meas: leadsF.filter((l) => isOpen(l) && l.need_meas).length, hold: leadsF.filter(isHold).length, closed: leadsF.filter(isClosed).length, srv: tickets.length, fin: d.fin.filter(inFirm).length };
  // «наши объекты» — отдельным списком: по ним нет стадий, только траты
  const ownP = liveP.filter((p) => p.dir_own), workP = liveP.filter((p) => !p.dir_own);
  const searching = !!q.trim();
  const isObj = side === 'obj';
  // при поиске показываем всё найденное; иначе объекты и клиенты — отдельными списками
  const show = (k) => searching || (k === 'srv' ? isObj && flt === 'all' : k === 'meas' ? !isObj && clf === 'meas' : k === 'lead' ? !isObj && clf === 'new' : k === 'hold' ? !isObj && clf === 'hold' : k === 'closed' ? !isObj && clf === 'closed' : false);
  const leadCard = (l) => {
    const lg = Array.isArray(l.log) && l.log.length ? l.log[l.log.length - 1] : null;
    const wait = daysAgo(l.touched_at || l.created_at);
    return <MiniCard key={'l' + l.id} icon={l.need_meas ? 'o_meas' : l.need === 'project' ? 'o_project' : 'o_newclient'} who={l.client_name || '—'} sub={l.address || (l.firm === 'eb' ? 'EnergoBuild' : l.firm === 'ae' ? FIRM.ae.name : '')}
      line={l.stage === 'closed' && l.closed_reason ? String(l.closed_reason) : l.hold_until && l.hold_reason ? String(l.hold_reason) : lg ? String(lg.by || '').split(' ')[0] + '՝ ' + String(lg.body || lg.text || '') : (!myL(l) && l.holder_name ? tr('Ответственный') + ': ' + String(l.holder_name).split(' ')[0] : '')} when={dm2(l.created_at)} mine={l.holder_id === uid}
      chip={l.stage === 'closed' ? tr('Отклонён') : l.hold_until ? tr('Отложена до') + ' ' + String(l.hold_until).slice(8, 10) + '.' + String(l.hold_until).slice(5, 7) : l.firm === 'ae' && l.work_stage >= 20 ? no17(l.work_stage) + '/17 · ' + stageName(d.defs, l, l.work_stage) : (l.need_meas ? tr('Замер') : tr('Новый клиент')) + (wait ? ' · ' + wait + tr(' дн.') : '')}
      chipKind={l.stage === 'closed' ? 'bad' : l.hold_until ? 'info' : wait >= 3 ? 'bad' : 'warn'} onOpen={() => ctx.nav('leadchat', { id: l.id })} />;
  };
  const TS = { assigned: 'Назначен', enroute: 'В пути', onsite: 'На месте' };
  const card = (p) => (ctx.sel === p.id ? <View key={p.id} style={{ borderRadius: 28, borderWidth: 2.5, borderColor: C.pine, margin: -2.5 }}>{card0(p)}</View> : card0(p));
  const card0 = (p) => <ObjectCard key={p.id} p={p} defs={d.defs} mine={p.holder_id === uid} soon={soonMine(d.defs, d.roles, p, uid)} unread={d.unread[p.id]} last={d.last[p.id]} uid={uid} onOpen={() => ctx.nav('obj', { id: p.id })} />;
  const cap = (arr) => arr.slice(0, more);
  const moreBtn = (n) => (n > more ? <Tap onPress={() => setMore((x) => x + LIM)} accessibilityRole="button" style={{ borderRadius: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}><Text style={{ color: C.ink, fontWeight: '800' }}>{tr('Показать ещё')} · {n - more}</Text></Tap> : null);
  const total = searching ? liveP.length + finP.length + fresh.length + meas.length + heldL.length + closedL.length + tickets.length : !isObj ? (clf === 'meas' ? meas.length : clf === 'hold' ? heldL.length : clf === 'closed' ? closedL.length : fresh.length) : flt === 'mine' ? mineP.length : flt === 'fin' ? finP.length : flt === 'own' ? ownP.length : workP.length + tickets.length;
  const chip = (on, label, onPress) => (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: on ? C.pine : '#fff', borderWidth: 1, borderColor: on ? C.pine : C.glassLine }}>
      <Text style={{ color: on ? '#fff' : C.pine, fontWeight: '700', fontSize: 13.5 }}>{label}</Text>
    </Tap>
  );
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={!!ctx.refreshing} onRefresh={() => { ctx.refresh(); loadLeads(); }} colors={[C.pine]} />}>
      <View style={{ minHeight: 48, borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
        <Icon name="search" size={20} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Имя, адрес или телефон')} placeholderTextColor={C.muted} accessibilityLabel={tr('Поиск')} onFocus={() => setQFocus(true)} onBlur={() => setQFocus(false)} returnKeyType="search" style={{ flex: 1, color: C.ink, fontSize: 15.5, paddingVertical: 8 }} />
        {q ? <Tap onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel={tr('Очистить')} style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center' }}><Icon name="close-circle" size={20} color={C.muted} /></Tap> : null}
      </View>
      {searching || qFocus ? null : (<>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[['obj', 'house', tr('Объекты'), liveN - ownN], ['cl', 'client', tr('Клиенты'), leadsF.length - cnt.closed]].map(([k, ic3, l, n]) => { const on = side === k; return (
          <Tap key={k} onPress={() => { setSide(k); if (k === 'obj' && flt !== 'mine' && flt !== 'fin' && flt !== 'own') setFlt('all'); }} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l + ' ' + n} style={{ flex: 1, minHeight: 96, borderRadius: 22, backgroundColor: on ? C.pine : '#fff', borderWidth: 1, borderColor: on ? C.pine : C.glassLine, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 6, paddingVertical: 8 }}>
            <Icon3 name={ic3} size={38} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: on ? '#fff' : C.pine, fontWeight: '800', fontSize: 14.5, textAlign: 'center', alignSelf: 'stretch' }}>{l}</Text>
            <Text style={{ color: on ? '#fff' : C.muted, fontWeight: '700', fontSize: 12.5 }}>{n}</Text>
          </Tap>); })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {(isObj ? [['all', tr('Текущие'), liveN - ownN], ['own', tr('Наши'), ownN], ['fin', tr('Завершённые'), cnt.fin]] : [['new', tr('Новые'), cnt.lead], ['meas', tr('Замеры'), cnt.meas], ['hold', tr('Отложены'), cnt.hold], ['closed', tr('Отклонены'), cnt.closed]]).map(([k, l, n]) => { const on = (isObj ? (flt === 'mine' || flt === 'fin' || flt === 'own' ? flt : 'all') : clf) === k; return (
          <Tap key={k} onPress={() => (isObj ? setFlt(k) : setClf(k))} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={l + ' ' + n} style={{ flex: 1, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? C.sun : 'rgba(18,58,51,0.08)' }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ color: on ? C.sunInk : C.pine, fontWeight: '800', fontSize: 12.5, alignSelf: 'stretch', textAlign: 'center' }}>{l}{' · '}{n}</Text>
          </Tap>); })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 24, backgroundColor: 'rgba(18,58,51,0.09)' }}>
        {[['', tr('Все')], ['ae', FIRM.ae.name], ['eb', FIRM.eb.name]].map(([k, l]) => { const on = firm === k; return (
          <Tap key={k || 'all'} onPress={() => setFirm(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={l} style={{ flex: k === 'ae' ? 1.3 : k ? 1 : 0.8, height: 44, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: on ? C.sun : 'transparent', opacity: on ? 1 : 0.75 }}>
            {k ? <FirmLogo firm={k} /> : <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{l}</Text>}
          </Tap>); })}
      </View>
      </>)}
      {show('srv') ? tickets.map((t) => <MiniCard key={'t' + t.id} icon="o_service" who={t.client_name || t.num} sub={t.address} line={t.descr || ''} mine chip={tr('Обслуживание') + ' · ' + tr(TS[t.status] || t.status)} chipKind={t.urgent ? 'bad' : 'warn'} when={dm2(t.created_at)} onOpen={() => ctx.nav('ticket', { id: t.id })} />) : null}
      {show('meas') ? meas.map(leadCard) : null}
      {show('lead') ? fresh.map(leadCard) : null}
      {show('hold') ? heldL.map(leadCard) : null}
      {show('closed') ? closedL.map(leadCard) : null}
      {!searching && isObj && flt === 'mine' ? (mineP.length ? <><Title n={mineP.length}>{tr('В моих руках')}</Title>{cap(mineP).map(card)}{moreBtn(mineP.length)}</> : null) : null}
      {false && othP.length ? (
        <>
          <View style={{ gap: 2 }}>
            <Title n={othP.length}>{tr('Где участвовал(а)')}</Title>
            <Muted>{tr('Видно состояние, даже когда работа уже не у вас.')}</Muted>
          </View>
          {cap(othP).map(card)}{moreBtn(othP.length)}
        </>
      ) : null}
      {searching ? <>{cap(liveP).map(card)}{moreBtn(liveP.length)}</> : isObj && flt === 'own' ? <>{cap(ownP).map(card)}{moreBtn(ownP.length)}</> : isObj && flt !== 'mine' && flt !== 'fin' ? <>{cap(workP).map(card)}{moreBtn(workP.length)}</> : null}
      {(!searching && isObj && flt === 'fin') || (searching && finP.length) ? <>{searching ? <Title n={finP.length}>{tr('Завершённые')}</Title> : null}{cap(finP).map(card)}{moreBtn(finP.length)}</> : null}
      {!total ? <Card><T style={{ fontWeight: '700' }}>{q || firm ? tr('Ничего не найдено') : isObj && flt === 'mine' ? tr('Сейчас объектов в ваших руках нет') : tr('Здесь пока пусто')}</T></Card> : null}
      <LeadInfo l={lead} onClose={() => setLead(null)} />
    </ScrollView>
  );
}

// чужая заявка: контакты и состояние, без денег и без переписки
function LeadInfo({ l, onClose }) {
  const row = (k, v) => (v ? <View style={{ gap: 2 }}><Text style={{ color: C.muted, fontSize: 13 }}>{k}</Text><Text style={{ color: C.ink, fontWeight: '700', fontSize: 16 }}>{v}</Text></View> : null);
  return (
    <Modal visible={!!l} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, gap: 12 }}>
          {l ? (
            <>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 21 }}>{l.client_name || '—'}</Text>
              {row(tr('Телефон'), l.phone)}
              {row(tr('Адрес'), l.address)}
              {row(tr('Фирма'), l.firm === 'eb' ? 'EnergoBuild' : l.firm === 'ae' ? FIRM.ae.name : '')}
              {row(tr('Что нужно'), l.need_meas ? tr('Замер') : l.need === 'project' ? tr('Проект') : tr('Новый клиент'))}
              {row(tr('Ответственный'), l.holder_name || l.staff_name)}
              {row(tr('Привёл'), l.found_name || l.staff_name)}
              {l.phone ? <Btn big title={tr('Позвонить')} onPress={() => Linking.openURL('tel:' + String(l.phone).replace(/[^\d+]/g, ''))} /> : null}
              <Btn big kind="ghost" title={tr('Закрыть')} onPress={onClose} />
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- страница объекта ---------- */

// закреплённая полоска стадии над чатом: где объект, чего не хватает, и кнопка «Завершить»
const proofOk = (sc, p, msgs) => {
  const fileOk = sc.cur.role === 'design' || sc.cur.role === 'office';
  return (msgs || []).some((m) => m.tag === 'stage' && m.stage === p.stage && (m.kind === 'photo' || (fileOk && m.kind === 'file')));
};
function StageBar({ p, sc, isMine, msgs, onMain, onOpen }) {
  if (!sc) return null;
  const visits = sc.cur.kind === 'visit', fileOk = sc.cur.role === 'design' || sc.cur.role === 'office';
  const ok = visits || proofOk(sc, p, msgs);
  const need = fileOk ? tr('нужен документ или фото') : tr('нужно фото этапа');
  const have = fileOk ? tr('файл или фото этапа есть') : tr('фото этапа есть');
  return (
    <View style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <StageDots total={sc.total} at={sc.at} late={sc.late} done={sc.done} er={sc.er} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={tr('Дела по этапу')} style={{ flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{sc.done ? tr('Работа завершена') : (sc.at + 1) + '/' + sc.total + ' · ' + sc.cur.name}</Text>
          {sc.done ? null : isMine ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {visits ? null : <Icon name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={ok ? C.ok : C.warn} />}
              <Text numberOfLines={1} style={{ flex: 1, color: ok ? C.muted : C.warn, fontSize: 12.5, fontWeight: ok ? '500' : '700' }}>{visits ? tr('Обходы') : ok ? have : need}{p.stage_at ? ' · ' + sc.daysIn + tr(' дн.') + (sc.lim ? ' / ' + sc.lim : '') : ''}</Text>
            </View>
          ) : <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{tr('Ответственный')}{': '}{p.holder_name || '—'}</Text>}
        </Tap>
        {isMine && !sc.done ? (
          <Tap onPress={onMain} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 16, backgroundColor: ok ? C.sun : C.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 14 }}>{tr('Завершить')}</Text>
          </Tap>
        ) : null}
      </View>
    </View>
  );
}

// лист поверх чата: «Дела» или «Данные»
function Over({ open, title, onClose, children, plain }) {
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#eef4f1' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingTop: 10, paddingBottom: 6 }}>
          <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('Назад')} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="chevron-back" size={26} color={C.ink} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 18 }}>{title}</Text>
        </View>
        {plain ? (open ? children : null) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
            {open ? children : null}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

export function ObjectPage({ ctx, id, onBack, form0 }) {
  const { st, uid } = ctx;
  const p = (st.places || []).find((x) => x.id === id);
  const [locMap, setLocMap] = useState(null);   // указать место объекта на карте: { gps, start }
  const [locBusy, setLocBusy] = useState(false);
  // место объекта ещё не указано: работник ставит точку сам (менять уже указанное — офис)
  const locOpen = async () => {
    if (locBusy) return;
    setLocBusy(true);
    try { const f = await getFix(); setLocMap({ gps: true, start: f }); } catch (e) { setLocMap({ gps: false, start: null }); } finally { setLocBusy(false); }
  };
  const locSave = async (pt) => {
    try {
      await rpc('place_set_location_w', { p_id: id, p_lat: pt.lat, p_lng: pt.lng, p_device: deviceId() });
      flash(tr('Место объекта указано'));
      ctx.load && ctx.load();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const [todo, setTodo] = useState(false);
  const [sheet, setSheet] = useState(null);   // 'hand' | 'extra': окна стикеров «Получил деньги» и «Доп. работа»
  const [panel, setPanel] = useState(false);  // панель стикеров
  const [form, setForm] = useState(form0 || null);     // 'crew' | 'mech' | 'mat': окно нового стикера
  const [info, setInfo] = useState(false);
  const [camSig, setCamSig] = useState(0);
  const [msgs, setMsgs] = useState(null);
  const [reads, setReads] = useState([]);
  const [stk, setStk] = useState({});
  const [tab, setTab] = useState('notes');   // notes | tasks | money | files
  const reload = useCallback(async () => {
    supabase.rpc('place_stickers', { p_place: id }).then((x) => { if (Array.isArray(x.data)) { const o = {}; x.data.forEach((z) => { o[z.msg] = { st: z.st, cat: z.cat }; }); setStk(o); } }, () => {});
    const [m, r] = await Promise.all([
      supabase.from('place_msgs').select('*').eq('place_id', id).order('at', { ascending: true }).limit(300),
      supabase.from('place_reads').select('staff_id,seen_at').eq('place_id', id),
    ]);
    if (!m.error) setMsgs(m.data || []);
    if (!r.error) setReads(r.data || []);
  }, [id]);
  useEffect(() => { reload(); const t = setInterval(reload, 12000); return () => clearInterval(t); }, [reload]);
  const onSeen = useCallback(async () => {
    try { await rpc('place_seen', { p_place: id }); const r = await supabase.from('place_reads').select('staff_id,seen_at').eq('place_id', id); if (!r.error) setReads(r.data || []); ctx.load(); } catch (e) {}
  }, [id]);
  const [card17, load17] = useStageCard(null, isNew17(p) && !p.dir_own ? id : null, p ? p.stage + '|' + p.holder_id : '');
  const [work, setWork] = useState(false);
  if (!p) return <View style={{ padding: 16 }}><Muted>{tr('Объект не найден.')}</Muted></View>;
  const sc = p.stage == null || p.dir_own ? null : stageScope((st.obj || {}).defs, p);   // у объекта без этапа (например, «наш объект») этапных дел нет
  const isMine = p.holder_id === uid;
  const call = () => Linking.openURL('tel:' + String(p.phone).replace(/[^\d+]/g, ''));
  const map = () => Linking.openURL(p.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.address || p.name));
  // «Завершить»: если на выездной стадии ещё нет фото — сразу камера; иначе лист «Дела» (там передача, проверка, обходы)
  const onMain = () => {
    if (sc && sc.cur.kind !== 'visit' && !proofOk(sc, p, msgs) && !(sc.cur.role === 'design' || sc.cur.role === 'office')) return setCamSig((n) => n + 1);
    setTodo('stage');
  };
  const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  // под «+» три равные плитки: файл (в самой ленте), задача и покупка — объект уже выбран
  const newTask = () => { ctx.setNewTaskPlace(p.id); ctx.goTab('tasks'); };
  const extra = [
    { i3: 'tasks', title: tr('Задача'), onPress: newTask },
    { i3: 'cart', title: tr('Купил сам'), onPress: () => ctx.nav('purchase', { place: p.id }) },
  ];
  const myTasks = (st.tasks || []).filter((t) => t.place_id === p.id);
  const openN = myTasks.filter((t) => t.status === 'new').length;
  const files = (msgs || []).filter((m) => (m.kind === 'photo' || m.kind === 'file') && m.path).slice().reverse();
  const fImgs = files.filter(isImgMsg), fDocs = files.filter((m) => !isImgMsg(m));
  const TABS = [['notes', 'chatbubbles', tr('Заметки'), 0], ['tasks', 'clipboard', tr('Задачи'), openN], ['money', 'wallet', tr('Деньги'), 0], ['files', 'folder', tr('Файлы'), 0]];
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#fff', paddingHorizontal: 4, paddingTop: 10, paddingBottom: 6 }}>
        <Tap onPress={onBack || (() => ctx.nav('home'))} accessibilityRole="button" accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.ink} /></Tap>
        <Tap onPress={() => setInfo(true)} accessibilityRole="button" accessibilityLabel={tr('Данные')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
          <ObjAvatar p={p} size={42} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 16.5 }}>{objWho(p)}</Text>
            <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{objSub(p) || (FIRM[p.firm] ? FIRM[p.firm].name : '')}</Text>
          </View>
        </Tap>
        {p.phone ? <Tap onPress={call} accessibilityRole="button" accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call" size={22} color={C.pine} /></Tap> : null}
        <Tap onPress={map} accessibilityRole="button" accessibilityLabel={tr('Построить маршрут')} style={ib}><Icon name="location" size={22} color={C.pine} /></Tap>
      </View>
      {p.lat == null ? (
        <Tap onPress={locOpen} disabled={locBusy} accessibilityRole="button" style={{ backgroundColor: C.badSoft, minHeight: 46, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="location" size={20} color={C.bad} />
          <Text style={{ flex: 1, color: C.bad, fontWeight: '800', fontSize: 13.5 }}>{tr('Место не указано')} · {tr('указать на карте')}</Text>
          <Icon name="chevron-forward" size={17} color={C.bad} />
        </Tap>
      ) : null}
      <MapPicker open={!!locMap} gps={!!(locMap && locMap.gps)} start={locMap ? locMap.start : null} onClose={() => setLocMap(null)} onPick={locSave} />
      {card17 ? <StageLine card={card17} name={sc.name} uid={uid} onOpen={() => setWork(true)} />
        : isNew17(p) ? <StageBar p={p} sc={sc} isMine={false} msgs={msgs} onOpen={() => {}} />
          : <StageBar p={p} sc={sc} isMine={isMine} msgs={msgs} onMain={onMain} onOpen={() => setTodo('stage')} />}
      {card17 ? <StageSheet17 open={work} onClose={() => { setWork(false); reload(); }} title={objWho(p)} ctx={ctx} lead={card17.lead_id} place={p.id} card={card17} reload={load17} name={sc.name} onMoved={(r, to) => { ctx.load(); reload(); if (r.done || to !== uid) setWork(false); }} /> : null}
      <View style={{ flexDirection: 'row', gap: 6, backgroundColor: '#fff', paddingHorizontal: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
        {TABS.map(([k, ic, l, n]) => { const on = tab === k; return (
          <Tap key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l} style={{ flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: on ? C.pine : 'rgba(18,58,51,0.06)', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 }}>
            <Icon name={ic} size={18} color={on ? '#fff' : C.pine} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: on ? '#fff' : C.pine, fontWeight: '700', fontSize: 11.5, alignSelf: 'stretch', textAlign: 'center' }}>{l}</Text>
            {n ? <View style={{ position: 'absolute', top: 4, right: 8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ color: C.sunInk, fontSize: 11, fontWeight: '800' }}>{n}</Text></View> : null}
          </Tap>); })}
      </View>
      {tab === 'notes' ? (
        <NotesFeed ctx={ctx} place={p} canWrite msgs={msgs} reads={reads} reload={reload} onSeen={onSeen} extra={extra} camSig={camSig} stk={stk} onStickers={() => setPanel(true)}
          onLead={(d) => (d.place_id && (st.places || []).some((x) => x.id === d.place_id) ? ctx.nav('obj', { id: d.place_id }) : ctx.nav('leadchat', { id: d.lead_id, from: id }))} />
      ) : tab === 'tasks' ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }}>
          {myTasks.length ? myTasks.map((t) => (
            <Tap key={t.id} onPress={() => { ctx.setOpenTask(t.id); ctx.goTab('tasks'); }} accessibilityRole="button" accessibilityLabel={t.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, paddingHorizontal: 14, paddingVertical: 10, borderLeftWidth: 5, borderLeftColor: t.status === 'new' ? C.sun : GREEN }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{t.title}</Text>
                <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{t.status === 'new' ? (t.due ? tr('до') + ' ' + String(t.due).slice(8, 10) + '.' + String(t.due).slice(5, 7) : tr('Без срока')) : t.status === 'report' ? tr('Ждёт проверки') : tr('Выполнено')}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={C.muted} />
            </Tap>
          )) : <Card><T style={{ fontWeight: '700' }}>{tr('По этому объекту у вас задач нет')}</T></Card>}
          <Btn kind="dark" icon="add" title={tr('Задача')} onPress={newTask} />
        </ScrollView>
      ) : tab === 'money' ? (
        !sc ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}><ObjMoney p={p} isMine={isMine} /></ScrollView>
          : <View style={{ flex: 1 }}><TodoTab part="money" ctx={ctx} p={p} sc={sc} msgs={msgs} isMine={isMine} reload={reload} onNotes={() => setTab('notes')} /></View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }}>
          {files.length ? (
            <View style={{ gap: 10 }}>
              <Thumbs files={fImgs.map((m) => ({ path: m.path, name: m.fname, kind: 'photo', by: m.by_name, at: m.at }))} size={100} />
              {fDocs.map((m) => <View key={m.id} style={{ borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 10 }}><FileRow m={m} /><Text style={{ color: C.muted, fontSize: 11.5 }}>{m.by_name}</Text></View>)}
            </View>
          ) : <Card><T style={{ fontWeight: '700' }}>{msgs ? tr('Файлов и фото пока нет') : tr('Загрузка…')}</T></Card>}
        </ScrollView>
      )}
      <StickerPanel fuel={isOffice(p)} own={!!p.dir_own} open={panel} onClose={() => setPanel(false)} onPick={(k) => { setPanel(false); if (k === 'cash') setSheet('hand'); else if (k === 'extra') setSheet('extra'); else if (k === 'lead') ctx.nav('leadnew', { from: id }); else setTimeout(() => setForm(k), 250); }} />
      <StickerForm kind={form} p={p} onClose={() => setForm(null)} onDone={reload} />
      <HandSheet open={sheet === 'hand'} onClose={() => setSheet(null)} p={p} onDone={reload} />
      <ExtraSheet open={sheet === 'extra'} onClose={() => setSheet(null)} p={p} onDone={reload} />
      <Over open={!!todo} plain title={todo === 'money' ? tr('Деньги и новая работа') : tr('Дела по этапу')} onClose={() => { setTodo(false); reload(); }}>
        {!sc && todo === 'money' ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}><ObjMoney p={p} isMine={isMine} /></ScrollView>
          : <TodoTab part={todo === 'money' ? 'money' : 'stage'} ctx={ctx} p={p} sc={sc} msgs={msgs} isMine={isMine} reload={reload} onNotes={() => { setTodo(false); if (isMine) setCamSig((n) => n + 1); }} />}
      </Over>
      <Over open={info} title={tr('Данные')} onClose={() => setInfo(false)}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <ObjAvatar p={p} size={76} />
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 21, textAlign: 'center' }}>{objWho(p)}</Text>
          {objSub(p) ? <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center' }}>{objSub(p)}</Text> : null}
          <View style={{ alignSelf: 'center', flexDirection: 'row', gap: 6 }}><FirmChip firm={p.firm} />{p.dir_own ? <OwnChip /> : null}</View>
        </View>
        <DataTab p={p} equip={(st.equip || []).filter((e) => e.place_id === p.id)} />
        {p.firm === 'ae' && !p.dir_own ? <MeasRow place={p.id} uid={ctx.uid} /> : null}
        <InfoExtra p={p} money={!!(st.staff && st.staff.is_cashier)} />
        {card17 ? <Btn kind="dark" icon="git-commit" title={tr('Стадии и история')} onPress={() => { setInfo(false); setTimeout(() => setWork(true), 250); }} /> : <FlowTab sc={sc} p={p} />}
      </Over>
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
      <StageDots total={sc.total} at={sc.at} late={sc.late} done={sc.done} er={sc.er} />
    </View>
  );
}

// Кому передать объект: список коллег, потом подтверждение
function PassSheet({ open, onClose, p, sc, ctx, onDone }) {
  const [people, setPeople] = useState(null);
  const [pick, setPick] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPick(null); setNote(''); setPeople(null);
    supabase.rpc('place_people').then((r) => setPeople(Array.isArray(r.data) ? r.data.filter((x) => x.id !== ctx.uid) : []), () => setPeople([]));
  }, [open]);
  const go = async () => {
    if (!pick || busy) return;
    setBusy(true);
    try { await rpc('place_pass', { p_place: p.id, p_to: pick.id, p_note: note.trim() || null, p_device: deviceId() }); onClose(); flash(tr('Передано')); onDone(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  const next = nextStage(sc.defs, p, sc.cur.idx);
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '86%' }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr('Кому передать объект?')}</Text>
          {next ? <Muted>{tr('Следующий этап')}{': '}{next.name}</Muted> : null}
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
            {people == null ? <Skeleton rows={2} /> : !people.length ? <Muted>{tr('Некому передать: других сотрудников нет.')}</Muted> : people.map((x) => (
              <Tap key={x.id} onPress={() => setPick(x)} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 18, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pick && pick.id === x.id ? C.pine : '#fff' }}>
                <Icon name={pick && pick.id === x.id ? 'checkmark-circle' : 'person-circle-outline'} size={24} color={pick && pick.id === x.id ? '#fff' : C.pine} />
                <Text style={{ flex: 1, color: pick && pick.id === x.id ? '#fff' : C.ink, fontWeight: '700', fontSize: 16 }}>{x.name}</Text>
              </Tap>
            ))}
          </ScrollView>
          <View style={{ minHeight: 46, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}>
            <TextInput value={note} onChangeText={setNote} placeholder={tr('Комментарий')} placeholderTextColor={C.muted} style={{ color: C.ink, fontSize: 15, paddingVertical: 8 }} />
          </View>
          <Btn title={tr('Передать дальше')} onPress={go} busy={busy} disabled={!pick} big />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Три обхода «Հեղինակային հսկողություն»: дату назначает офис, работник отмечает по порядку; после третьего объект уходит дальше сам
const dmOf = (d) => { const x = String(d).slice(0, 10).split('-'); return x.length === 3 ? x[2] + '.' + x[1] : ''; };
function VisitsCard({ ctx, p, isMine, reload, onMoved }) {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(0);
  const [cam, setCam] = useState(0);
  const load = useCallback(async () => { const r = await supabase.from('place_visits').select('n,plan_on,done_at,done_name,note').eq('place_id', p.id); setRows(r.data || []); }, [p.id]);
  useEffect(() => { load(); }, [load]);
  const today = new Date().toISOString().slice(0, 10);
  const mark = async (n, uri) => {
    setBusy(n);
    try {
      let path = null;
      if (uri) { const img = await preparePhoto(uri); path = (await uploadPhoto(img.uri, ctx.uid, 'visit')).path; }
      const r = await rpc('place_visit_done', { p_place: p.id, p_n: n, p_path: path, p_note: null, p_device: deviceId() });
      flash(tr('Обход отмечен'));
      if (r && r.next) { ctx.load(); onMoved && onMoved(); return; }
      await load(); reload && reload();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(0); }
  };
  const ask = (n) => Alert.alert(tr('Обход') + ' ' + n, tr('Отметить, что обход сделан?'), [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('С фото'), onPress: () => setCam(n) },
    { text: tr('Сделан'), onPress: () => mark(n, null) },
  ]);
  const by = (n) => (rows || []).find((x) => x.n === n) || {};
  const nextN = [1, 2, 3].find((n) => !by(n).done_at);
  return (
    <Card style={{ gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 }}><Icon3 name="inspect" size={32} /><Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{tr('Обходы')}</Text></View>
      {rows == null ? <Skeleton rows={2} /> : [1, 2, 3].map((n) => { const v = by(n), done = !!v.done_at, late = !done && v.plan_on && v.plan_on < today; return (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: n > 1 ? 1 : 0, borderTopColor: 'rgba(18,58,51,0.1)' }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: done ? C.okSoft : late ? '#fde7e4' : C.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
            {done ? <Icon name="checkmark" size={22} color={C.ok} /> : <Text style={{ color: late ? '#b3261e' : C.warn, fontWeight: '800', fontSize: 17 }}>{n}</Text>}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15.5 }}>{tr('Обход')}{' '}{n}</Text>
            <Text style={{ color: late ? '#b3261e' : C.muted, fontSize: 13 }}>{done ? tr('сделан') + ' ' + dmOf(v.done_at) + (v.done_name ? ' · ' + v.done_name : '') : v.plan_on ? (late ? tr('опаздывает, был назначен на') : tr('назначен на')) + ' ' + dmOf(v.plan_on) : tr('дата ещё не назначена')}</Text>
          </View>
          {isMine && !done && n === nextN ? <Btn title={tr('Сделан')} busy={busy === n} onPress={() => ask(n)} /> : null}
        </View>); })}
      {isMine ? null : <Muted>{tr('Обходы отмечает ответственный по объекту.')}</Muted>}
      <CameraSheet visible={!!cam} title={tr('Фото обхода')} onClose={() => setCam(0)} onShot={(uri) => { const n = cam; setCam(0); mark(n, uri); }} />
    </Card>
  );
}

function TodoTab({ part, ctx, p, sc, msgs, isMine, reload, onNotes }) {
  const [pass, setPass] = useState(false);
  const [busy, setBusy] = useState(false);
  // обязательные данные клиента, которых ещё не хватает: добавить может любой работник прямо здесь (запись 812)
  const [ldocs, setLdocs] = useState([]);
  const [fill, setFill] = useState(null);
  const loadDocs = useCallback(async () => { try { const r = await supabase.rpc('place_docs', { p_place: p.id }); if (Array.isArray(r.data)) setLdocs(r.data); } catch (e) {} }, [p.id]);
  useEffect(() => { loadDocs(); }, [loadDocs]);
  const miss = ldocs.reduce((a, x) => a + (Array.isArray(x.missing) ? x.missing.length : 0), 0);
  const askDocs = () => { const x = ldocs.find((d) => Array.isArray(d.missing) && d.missing.length); if (x) setFill({ id: x.lead_id, client_name: p.client_name || p.name, firm: x.firm, docs: x.docs || {}, need_meas: false, touched_at: 1 }); };
  // на компьютере чертёж можно перетащить прямо в это окно (только проектные и офисные стадии, только ответственный)
  const canDrop = part !== 'money' && !!sc && isMine && !sc.done && sc.cur.kind !== 'visit' && ['design', 'office'].includes(sc.cur.role);
  useFileDrop(canDrop ? (x) => addStageFiles(x) : null);
  if (!sc) return <Muted>{tr('Для этого объекта ещё не выбрана фирма.')}</Muted>;
  const isProj = sc.cur.role === 'design';        // проектная стадия
  const isDesign = isProj || sc.cur.role === 'office';   // проектная или офисная стадия: подтверждением может быть загруженный файл / фото из телефона, не только камера
  const isVisits = sc.cur.kind === 'visit';       // «Շրջայց 1, 2, 3»: три галочки вместо фото и передачи
  const hasPhoto = (msgs || []).some((m) => m.tag === 'stage' && m.stage === p.stage && (m.kind === 'photo' || (isDesign && m.kind === 'file')));
  const addProject = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      await addStageFiles(r.assets);
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const addStageFiles = async (assets) => {
    try {
      for (const a of assets.slice(0, 5)) {
        if (a.size && a.size > 25 * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); continue; }
        await pqAdd({ place: p.id, tag: 'stage', kind: 'file', uri: a.uri, fname: a.name, mime: a.mimeType, size: a.size });
      }
      try { await pqFlush(ctx.uid); } catch (e) {}
      await reload(); flash(isProj ? tr('Файл проекта добавлен') : tr('Файл добавлен'));
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const last = !!sc.defs.length && !nextStage(sc.defs, p, sc.cur.idx);
  const done = () => { ctx.load(); ctx.goTab('objects'); };
  const finish = () => {
    Alert.alert(tr('Завершить работу по объекту?'), '', [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Завершить работу'), onPress: async () => {
        setBusy(true);
        try { await rpc('place_pass', { p_place: p.id, p_to: null, p_note: null, p_device: deviceId() }); flash(tr('Передано')); done(); }
        catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  const step = (n, t, need) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{n}</Text></View>
      <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 16 }}>{t}</Text>
      {need ? <View style={{ backgroundColor: C.sunSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ color: C.warn, fontWeight: '800', fontSize: 11.5 }}>{tr('обязательно')}</Text></View> : null}
    </View>
  );
  const stagePart = part !== 'money';
  const canPass = stagePart && isMine && !sc.done && !isVisits;
  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }}
      refreshControl={<RefreshControl refreshing={!!ctx.refreshing} onRefresh={() => { ctx.refresh(); reload(); }} colors={[C.pine]} />}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: C.muted, fontSize: 13 }}>{sc.done ? tr('Готово') : tr('Этап') + ' ' + (sc.at + 1) + '/' + sc.total + (p.stage_at ? ' · ' + sc.daysIn + tr(' дн.') + (sc.lim ? ' / ' + sc.lim : '') : '')}</Text>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 21 }}>{sc.done ? tr('Работа завершена') : sc.cur.name}</Text>
        {!isMine && !sc.done ? <Muted>{tr('Ответственный')}{': '}{p.holder_name || '—'}</Muted> : null}
      </View>
      {stagePart ? <ChainLink p={p} stageName={sc.name} /> : null}
      {miss && stagePart ? <Tap onPress={askDocs} accessibilityRole="button"><Flag kind="bad">{tr('Не хватает данных клиента')}{': '}{miss}{'. '}{tr('Нажмите, чтобы добавить.')}</Flag></Tap> : null}
      <DocFillSheet lead={fill} uid={ctx.uid} onClose={() => setFill(null)} onDone={loadDocs} />
      {stagePart && isVisits && !sc.done ? <VisitsCard ctx={ctx} p={p} isMine={isMine} reload={reload} onMoved={done} /> : null}
      {stagePart && isMine && !sc.done && !isVisits ? (
        <>
          {step(1, isDesign ? tr('Документ или фото этапа') : tr('Фото этапа'), true)}
          {isDesign ? <Btn kind={hasPhoto ? 'ghost' : 'dark'} i3="blueprint" title={isProj ? tr('Прикрепить файл проекта') : tr('Прикрепить фото или документ')} onPress={addProject} /> : null}
          <Tap onPress={onNotes} accessibilityRole="button" style={{ borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: hasPhoto ? C.okSoft : C.sunSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={hasPhoto ? 'checkmark' : 'camera'} size={22} color={hasPhoto ? C.ok : C.warn} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Сфотографировать работу')}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{hasPhoto ? (isDesign ? tr('файл или фото этапа есть') : tr('фото этапа есть')) : isProj ? tr('нужен файл проекта или фото') : isDesign ? tr('нужен документ или фото') : tr('обязательно перед передачей дальше')}</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={C.muted} />
          </Tap>
          {step(2, tr('Проверка'), false)}
          <QcCard ctx={ctx} p={p} msgs={msgs} reload={reload} />
          <PassSheet open={pass} onClose={() => setPass(false)} p={p} sc={sc} ctx={ctx} onDone={done} />
        </>
      ) : null}
      {stagePart ? <View style={{ height: 1, backgroundColor: C.line }} /> : null}
      {stagePart ? null : <ObjMoney p={p} isMine={isMine} />}
    </ScrollView>
      {canPass ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 6, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
          {step(3, last ? tr('Завершение') : tr('Передача'), false)}
          <Btn big title={last ? tr('Завершить работу') : tr('Передать дальше') + ' →'} disabled={!hasPhoto} busy={busy} onPress={last ? finish : () => setPass(true)} />
          {!hasPhoto ? <Muted style={{ textAlign: 'center' }}>{isDesign ? tr('Кнопка включится, когда прикрепите файл проекта.') : tr('Кнопка включится после фото работы на этом этапе.')}</Muted> : null}
        </View>
      ) : null}
    </View>
  );
}

// «Данные»: участники объекта (всем участникам) и цена всего объекта (только кассиру, 32r)
const fmtM = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏';
function InfoExtra({ p, money }) {
  const [mem, setMem] = useState([]);
  const [mon, setMon] = useState(null);
  useEffect(() => {
    let on = true;
    supabase.rpc('place_members', { p_place: p.id }).then((r) => { if (on && Array.isArray(r.data)) setMem(r.data); }, () => {});
    if (money) supabase.rpc('place_money', { p_place: p.id }).then((r) => { if (on && r.data && r.data.n) setMon(r.data); }, () => {});
    return () => { on = false; };
  }, [p.id, money]);
  const row = (k, v, bad) => <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, minHeight: 30 }}><Text style={{ width: 110, color: C.muted, fontSize: 13.5 }}>{k}</Text><Text style={{ flex: 1, color: bad ? C.bad : C.ink, fontWeight: '700', fontSize: 15 }}>{v}</Text></View>;
  return (
    <>
      {money && mon ? (
        <Card>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Деньги по объекту')}</Text>
          {row(tr('Цена'), fmtM(mon.total))}
          {row(tr('Получено'), fmtM(mon.total - mon.left))}
          {row(tr('Осталось'), fmtM(mon.left), mon.left > 0)}
        </Card>) : null}
      {mem.length ? (
        <Card>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Участники')}{' · '}{mem.length}</Text>
          {mem.map((m) => (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{String(m.name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('')}</Text></View>
              <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 15 }}>{m.name}</Text>
              {m.holder ? <View style={{ backgroundColor: C.sun, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2 }}><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 11.5 }}>{tr('сейчас у него')}</Text></View> : null}
            </View>
          ))}
        </Card>) : null}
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
