// Главная директора: объекты и клиенты раздельно, свои фильтры, фирмы с логотипами, поиск.
// Объекты, по которым ждут решения директора, стоят первыми и не прячутся фильтром по фирме.
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, FlatList, Image, Alert, RefreshControl } from 'react-native';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { ObjAvatar, objWho, objSub, stageScope } from '../ObjectsScreen';
import { DirDots, LateName, stageLine, stageWho, useBlink } from './DirStage';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { supabase } from '../supabase';
import { useToTop } from './ToTop';
import { StaffPick } from './StaffPick';
import { money } from './DirReqCard';
import { useMoney } from './DirMoney';
import { ObjEdit } from './DirObjParts';
import { HomeTiles, TileMenu } from './tiles';
import { LeadSum } from './DirMore2';

const FIRM_LOGO = { ae: require('../../assets/firm-ae.png'), eb: require('../../assets/firm-eb.png') };
const low = (v) => String(v || '').toLowerCase();

const Chip = ({ t, bg = '#eef2f0', fg = C.muted }) => (
  <View style={{ backgroundColor: bg, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4, maxWidth: '100%' }}>
    <Text style={{ color: fg, fontWeight: '800', fontSize: 12 }}>{t}</Text>
  </View>
);
const Badge = ({ n }) => (n ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{n}</Text></View> : null);

function Seg({ items, on, onPick, small }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)' }}>
      {items.map(([k, t]) => (
        <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: on === k ? C.pine : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on === k ? '#fff' : C.pine, fontWeight: '800', fontSize: small ? 12 : 13, alignSelf: 'stretch', textAlign: 'center' }}>{t}</Text>
        </Tap>
      ))}
    </View>
  );
}

// Ряд плиток вместо полоски-фильтра: число крупно, подпись под ним. items: [ключ, подпись, число, красное ли число]
function Tiles({ items, on, onPick }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {items.map(([k, t, n, hot]) => {
        const sel = on === k;
        return (
          <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={t + ' ' + n} style={{ flex: 1, minHeight: 66, borderRadius: 18, backgroundColor: sel ? C.pine : '#fff', alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: 3, paddingVertical: 7 }}>
            <Text style={{ color: sel ? '#fff' : hot && n ? C.bad : C.ink, fontWeight: '800', fontSize: 19 }}>{n}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: sel ? 'rgba(255,255,255,0.85)' : C.muted, fontWeight: '700', fontSize: 11.5, alignSelf: 'stretch', textAlign: 'center' }}>{t}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

function FirmSwitch({ on, onPick }) {
  const b = (k, inner) => (
    <Tap key={k || 'all'} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} accessibilityLabel={k ? FIRM[k].name : tr('Все')}
      style={{ flex: 1, height: 44, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: on === k ? C.sun : 'transparent', opacity: on === k ? 1 : 0.75 }}>{inner}</Tap>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 24, backgroundColor: 'rgba(18,58,51,0.09)' }}>
      {b('', <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Все')}</Text>)}
      {b('ae', <Image source={FIRM_LOGO.ae} style={{ height: 26, width: 78 }} resizeMode="contain" />)}
      {b('eb', <Image source={FIRM_LOGO.eb} style={{ height: 26, width: 78 }} resizeMode="contain" />)}
    </View>
  );
}

function Big({ on, onPick, nObj, nCl }) {
  const f = (k, ic, t, n) => (
    <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} style={{ flex: 1, minHeight: 72, borderRadius: 20, backgroundColor: on === k ? C.pine : '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 }}>
      <Icon3 name={ic} size={32} />
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{t}</Text>
        <Text style={{ color: on === k ? 'rgba(255,255,255,0.75)' : C.muted, fontWeight: '700', fontSize: 12 }}>{n}</Text>
      </View>
    </Tap>
  );
  return <View style={{ flexDirection: 'row', gap: 8 }}>{f('obj', 'house', tr('Объекты'), nObj)}{f('cl', 'handshake', tr('Клиенты'), nCl)}</View>;
}

// как придёт ожидаемая сумма: «Վճար» или «Փոխանցում»; если и так и так — у каждого своя сумма
const PAY_KIND = [['cash', 'Наличными', C.okSoft, C.ok], ['bank', 'Перевод', C.infoSoft, C.info], ['any', 'способ не указан', '#e6ebe8', C.muted]];
function PayKinds({ k }) {
  const L = k ? PAY_KIND.filter((x) => k[x[0]] > 0) : [];
  if (!L.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
      {L.map(([id, t, bg, fg]) => (
        <View key={id} style={{ backgroundColor: bg, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1, maxWidth: '100%' }}>
          <Text style={{ color: fg, fontSize: 11.5, fontWeight: '800' }}>{tr(t)}{L.length > 1 ? ' ' + money(k[id]).replace(/ /g, '\u00a0') : ''}</Text>
        </View>
      ))}
    </View>
  );
}

export function DirObjects({ ctx, loading, onSignOut, reset = 0 }) {
  const { d } = ctx;
  const [side, setSide] = useState('obj');
  const [flt, setFlt] = useState('cur');     // cur | wait | done | own
  const [clf, setClf] = useState('new');     // new | meas | hold | closed
  const [firm, setFirm] = useState('');
  const [lsum, setLsum] = useState(false);    // сводка клиентов по работникам
  const [who, setWho] = useState('');         // фильтр по работнику: у кого объект на руках, кто ведёт клиента
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState(false);       // новый объект
  const [menu, setMenu] = useState(null);      // меню объекта по долгому нажатию: вынести на главный экран
  const tt = useToTop();
  // кнопка «Объекты» нижней панели: всегда начало — объекты, текущие, без поиска и отбора по работнику
  useEffect(() => { if (reset) { setSide('obj'); setFlt('cur'); setClf('new'); setLsum(false); setWho(''); setQ(''); setAdd(false); setMenu(null); if (tt.up) tt.up(); } }, [reset]); // eslint-disable-line react-hooks/exhaustive-deps
  // «ожидается / получено» по объекту — из общего кэша денег (как на карточке объекта на сайте)
  const [M] = useMoney();
  const pay = useMemo(() => {
    const o = {};
    if (!M || !M.exp) return o;
    M.exp.forEach((e) => { if (e.place_id && e.status === 'open') { const x = o[e.place_id] || (o[e.place_id] = { w: 0, g: 0 }), a = +e.amount || 0; x.w += a; const k = e.kind === 'cash' || e.kind === 'bank' ? e.kind : 'any'; (x.k || (x.k = {}))[k] = (x.k[k] || 0) + a; } });
    (M.log || []).forEach((l) => { if (l.place_id) { (o[l.place_id] || (o[l.place_id] = { w: 0, g: 0 })).g += +l.amount || 0; } });
    return o;
  }, [M]);

  const byPlace = useMemo(() => {
    const o = {};
    (d.reqs || []).forEach((r) => { if (r.place_id) { const x = o[r.place_id] || (o[r.place_id] = { n: 0, sum: 0 }); x.n += 1; x.sum += +r.amount_asked || 0; } });
    return o;
  }, [d.reqs]);
  // у «нашего объекта» стадий нет: это объект фирмы, по нему только траты
  const scOf = (p) => (p.stage == null || p.dir_own ? null : stageScope(d.defs, p));
  const lateTasks = useMemo(() => { const o = {}; (d.late || []).forEach((t) => { o[t.place_id] = (o[t.place_id] || 0) + 1; }); return o; }, [d.late]);
  const blink = useBlink(true);
  const staffName = (id) => { const s = (d.staff || []).find((x) => x.id === id); return s ? String(s.name || '').split(' ')[0] : ''; };

  // Числа считаются так же, как на сайте: «все объекты» = текущие + завершённые + выключенные
  // active=false ставится при создании объекта из клиента без точки на карте (и снимается, когда точку указали):
  // это не архив, а рабочие объекты, у которых ещё не указано место
  // фирма — жёсткий фильтр: и списки, и все числа считаются только по выбранной фирме
  const inFirm = (x) => (!firm || x.firm === firm) && (!who || x.holder_id === who || (x.holder_id == null && x.staff_id === who));
  const allP0 = (d.places || []).filter((p) => (p.kind === 'client' || !p.kind) && (p.active !== false || p.lat == null));
  const allP = allP0.filter(inFirm);
  // то, что ждёт решения директора в другой фирме, не прячется: о нём говорит строка над списком
  const otherWait = firm ? allP0.filter((p) => !p.stage_done && p.firm !== firm && byPlace[p.id]).reduce((n, p) => n + byPlace[p.id].n, 0) : 0;
  const live = allP;   // объекты без точки на карте — тоже в работе: идут в общие списки с красной меткой
  // «наши объекты» — отдельной группой; ждущий запрос денег по ним всё равно виден в «Ждут»
  const ownL = live.filter((p) => p.dir_own), work = live.filter((p) => !p.dir_own);
  const cur = work.filter((p) => !p.stage_done), done = work.filter((p) => p.stage_done);
  const waitL = live.filter((p) => !p.stage_done && byPlace[p.id]);
  const leadsAll = (d.leads || []).filter(inFirm);
  // четыре непересекающиеся группы: новые, на замере, отложенные, отклонённые
  // как у работников: «замер» — заявка с отметкой «нужен замер», остальные открытые — новые (стадия у всех 'new')
  const isNew = (l) => !l.need_meas;
  const closedL = leadsAll.filter((l) => l.stage === 'closed');
  const holdL = leadsAll.filter((l) => l.stage !== 'closed' && l.hold_until);
  const live2 = leadsAll.filter((l) => l.stage !== 'closed' && !l.hold_until);
  const newL = live2.filter(isNew), measL = live2.filter((l) => !isNew(l));
  const dm = (v) => (v ? String(v).slice(8, 10) + '.' + String(v).slice(5, 7) : '');
  const s = low(q.trim());
  const hit = (...a) => !s || a.some((v) => low(v).includes(s));

  let rows;
  if (side === 'obj') {
    const base = flt === 'done' ? done : flt === 'own' ? ownL : flt === 'wait' ? waitL : cur;
    const byReq = (a, b) => (byPlace[b.id] ? 1 : 0) - (byPlace[a.id] ? 1 : 0) || String(objWho(a)).localeCompare(String(objWho(b)));
    const found = base.filter((p) => hit(p.name, p.client_name, p.address, p.phone, p.holder_name));
    if (flt === 'cur') {
      // по важности: сначала просроченные (кто дольше — выше), дальше группами по стадиям в порядке стадий
      const X = found.map((p) => ({ p, sc: scOf(p) }));
      const late = X.filter((x) => x.sc && x.sc.late).sort((a, b) => (b.sc.daysIn - b.sc.lim) - (a.sc.daysIn - a.sc.lim));
      const rest = X.filter((x) => !(x.sc && x.sc.late)), G = {};
      rest.forEach((x) => { const k = x.sc ? (x.p.hh || x.p.stage >= 100 ? 'hh' : x.p.firm) + '|' + String(1000 + x.sc.cur.idx) : 'zz'; (G[k] || (G[k] = { k, sc: x.sc, firm: x.p.firm, L: [] })).L.push(x.p); });
      rows = [];
      if (late.length) { rows.push({ k: 'h-late', h: { t: tr('Просрочено'), n: late.length, tone: 'bad' } }); late.forEach((x) => rows.push({ k: 'p' + x.p.id, p: x.p })); }
      Object.values(G).sort((a, b) => String(a.k).localeCompare(String(b.k))).forEach((g) => {
        rows.push({ k: 'h-' + g.k, h: { t: g.sc ? g.sc.cur.name : tr('Стадия не указана'), n: g.L.length, firm: g.sc ? g.firm : '', num: g.sc && !g.sc.groups ? (g.sc.at + 1) + '/' + g.sc.total : '' } });
        g.L.sort(byReq).forEach((p) => rows.push({ k: 'p' + p.id, p }));
      });
    } else rows = found.sort(byReq).map((p) => ({ k: 'p' + p.id, p }));
  } else {
    rows = (clf === 'closed' ? closedL : clf === 'hold' ? holdL : clf === 'meas' ? measL : newL)
      .filter((l) => hit(l.client_name, l.address, l.phone))
      .map((l) => ({ k: 'l' + l.id, l }));
  }

  // «Завершить вход у всех» — как на сайте (admin_logout_all): два подтверждения, вход на этом телефоне остаётся
  const kickAll = () => Alert.alert(tr('Завершить вход у всех?'), tr('Работники в поле потеряют вход и запись маршрута, пока не войдут снова. Касса закроется. Вход на этом телефоне останется.'), [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Продолжить'), style: 'destructive', onPress: () => Alert.alert(tr('Последнее подтверждение'), tr('Завершить вход у всех прямо сейчас?'), [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Завершить'), style: 'destructive', onPress: async () => {
        try {
          const { data, error } = await supabase.rpc('admin_logout_all');
          if (error || !data || data.error) throw new Error((error && error.message) || (data && data.error) || 'ERR');
          Alert.alert(tr('Готово'), tr('Закрыто входов') + ': ' + (data.sessions || 0));
        } catch (e) { Alert.alert(tr('Не получилось'), String((e && e.message) || e)); }
      } }]) }]);
  const profile = () => Alert.alert(tr('Профиль'), '', [
    { text: tr('Завершить вход у всех'), onPress: kickAll },
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Выйти'), style: 'destructive', onPress: () => Alert.alert(tr('Выйти из приложения?'), '', [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Выйти'), style: 'destructive', onPress: onSignOut }]) }]);
  const refresh = async () => { setBusy(true); await ctx.load(); setBusy(false); };

  const head = (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon3 name="o_solar" size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{tr('Объекты')}</Text>
          <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{tr('Директор')}</Text>
        </View>
        {ctx.openMap ? (
          <Tap onPress={ctx.openMap} accessibilityRole="button" accessibilityLabel={tr('Кто где сейчас')} style={{ minHeight: 42, borderRadius: 21, backgroundColor: C.pine, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="navigate" size={16} color="#fff" />
            <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{tr('Кто где')}</Text>
          </Tap>
        ) : null}
        <Tap onPress={profile} accessibilityLabel={tr('Профиль')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="person-outline" size={21} color={C.pine} /></Tap>
      </View>
      <HomeTiles go={ctx.go} count={(k) => (k === 'money:reqs' ? (d.reqs || []).length : k.startsWith('obj:') ? (byPlace[k.slice(4)] || {}).n || 0 : (ctx.decCounts || {})[k] || 0)} objName={(id) => { const x = (d.places || []).find((y) => y.id === id); return x ? objWho(x) : ''; }} />
      <View style={{ minHeight: 46, borderRadius: 24, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
        <Icon name="search" size={19} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Имя, адрес или телефон')} placeholderTextColor={C.muted} style={{ flex: 1, color: C.ink, fontSize: 15, paddingVertical: 8 }} />
        {q ? <Tap onPress={() => setQ('')} hitSlop={10} accessibilityLabel={tr('Очистить')}><Icon name="close-circle" size={20} color={C.muted} /></Tap> : null}
        {side === 'obj' ? <Tap onPress={() => ctx.go('scr:omap')} onLongPress={() => setMenu({ key: 'scr:omap', def: tr('Карта объектов'), noRename: false })} delayLongPress={350} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr('Карта объектов')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#e3efe9', alignItems: 'center', justifyContent: 'center' }}><Icon name="map-outline" size={19} color={C.pine} /></Tap> : null}
        {side === 'obj' ? <Tap onPress={() => setAdd(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Новый объект')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={22} color="#fff" /></Tap> : null}
      </View>
      <Big on={side} onPick={setSide} nObj={allP.length} nCl={leadsAll.length} />
      {side === 'obj'
        ? <Tiles on={flt} onPick={setFlt} items={[['cur', tr('Текущие'), cur.length], ['wait', tr('Запросы'), waitL.length, true], ['done', tr('Готовые'), done.length], ['own', tr('Наши'), ownL.length]]} />
        : <Tiles on={clf} onPick={setClf} items={[['new', tr('Новые'), newL.length], ['meas', tr('Замер'), measL.length], ['hold', tr('Отложены'), holdL.length], ['closed', tr('Отклонены'), closedL.length]]} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flex: 1 }}><FirmSwitch on={firm} onPick={setFirm} /></View>
        <StaffPick staff={d.staff} value={who} onPick={setWho} />
      </View>
      {side === 'obj' ? null : <Tap onPress={() => setLsum(true)} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 22, backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="people-outline" size={18} color={C.pine} /><Text style={{ flex: 1, color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Клиенты по работникам')}</Text><Icon name="chevron-forward" size={16} color="#8a9893" /></Tap>}
      <LeadSum open={lsum} onClose={() => setLsum(false)} onPick={setWho} />
      {who ? <Text style={{ color: C.muted, fontSize: 12.5, paddingHorizontal: 4 }}>{(side === 'obj' ? tr('На руках у') : tr('Ведёт')) + ': ' + staffName(who)}</Text> : null}
      {otherWait ? <Tap onPress={() => { setFirm(''); setSide('obj'); setFlt('wait'); }} accessibilityRole="button" style={{ minHeight: 40, borderRadius: 20, backgroundColor: C.badSoft, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ flex: 1, color: C.bad, fontWeight: '800', fontSize: 13 }}>{tr('В другой фирме ждут запросы') + ' · ' + otherWait}</Text><Icon name="chevron-forward" size={17} color={C.bad} /></Tap> : null}
      {d.err ? <Text style={{ color: C.bad, fontWeight: '700' }}>{d.err}</Text> : null}
    </View>
  );

  const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12, gap: 7 };
  const item = ({ item: it }) => {
    if (it.h) {
      const h = it.h, bad = h.tone === 'bad';
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38, borderRadius: 14, paddingHorizontal: 12, marginTop: 6, backgroundColor: bad ? C.badSoft : '#e3efe9' }}>
          {bad ? <Icon name="alert-circle" size={17} color={C.bad} /> : null}
          {h.firm && FIRM[h.firm] && !firm ? <View style={{ backgroundColor: FIRM[h.firm].bg, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1 }}><Text style={{ color: FIRM[h.firm].fg, fontWeight: '800', fontSize: 11 }}>{h.firm === 'eb' ? 'Energo' : 'Arev'}</Text></View> : null}
          <Text numberOfLines={1} style={{ flex: 1, color: bad ? C.bad : C.pine, fontWeight: '800', fontSize: 13.5 }}>{(h.num ? h.num + ' · ' : '') + h.t}</Text>
          <Text style={{ color: bad ? C.bad : C.pine, fontWeight: '800', fontSize: 13.5 }}>{h.n}</Text>
        </View>
      );
    }
    if (it.p) {
      const p = it.p, w = byPlace[p.id], sc = scOf(p), lt = lateTasks[p.id] || 0, role = stageWho(sc, p, d), pm = pay[p.id], noSt = p.stage == null && !p.dir_own;
      return (
        <Tap onPress={() => ctx.openObj(p.id)} onLongPress={() => setMenu({ key: 'obj:' + p.id, def: objWho(p) })} delayLongPress={400} accessibilityRole="button" accessibilityHint={tr('Удерживайте, чтобы вынести на главный экран')} style={card}>
          <View style={{ flexDirection: 'row', gap: 11, alignItems: 'flex-start' }}>
            <ObjAvatar p={p} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{objWho(p)}</Text>
              {objSub(p) ? <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '600' }}>{objSub(p)}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                <Text style={{ color: C.muted, fontSize: 12.5 }}>{(FIRM[p.firm] || {}).name || ''}</Text>
                {p.holder_name ? <Text style={{ color: C.muted, fontSize: 12.5 }}>· {String(p.holder_name).split(' ')[0]}</Text> : null}
                {p.dir_own ? <View style={{ backgroundColor: '#ece8ff', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 1 }}><Text style={{ color: '#5b43d6', fontWeight: '800', fontSize: 11.5 }}>{tr('Наш объект')}</Text></View> : null}
              </View>
            </View>
            <Badge n={w ? w.n : 0} />
          </View>
          {sc ? (
            <View style={{ gap: 4 }}>
              <DirDots sc={sc} blink={blink} />
              <Text style={{ color: sc.late ? C.bad : C.muted, fontSize: 12.5, fontWeight: sc.late ? '800' : '500' }}>{stageLine(sc)}</Text>
              {role ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Сейчас в поле')}</Text><LateName name={role} late={!!sc.late} blink={blink} /></View> : null}
            </View>
          ) : null}
          {pm && (pm.w || pm.g) ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 8 }}><Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{tr('Ожидается')}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: pm.w ? C.warn : C.muted, fontSize: 13.5, fontWeight: '800' }}>{pm.w ? money(pm.w) + ' ֏' : '—'}</Text><PayKinds k={pm.w ? pm.k : null} /></View>
              <View style={{ flex: 1, backgroundColor: '#f3f6f5', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 8 }}><Text style={{ color: C.muted, fontSize: 10.5, fontWeight: '700' }}>{tr('Получено')}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: pm.g ? C.ok : C.muted, fontSize: 13.5, fontWeight: '800' }}>{pm.g ? money(pm.g) + ' ֏' : '—'}</Text></View>
            </View>
          ) : null}
          {w || lt || p.lat == null || noSt ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {w ? <Chip t={tr('Запрос денег') + ' · ' + money(w.sum) + ' ֏'} bg={C.badSoft} fg={C.bad} /> : null}
              {lt ? <Chip t={tr('Просрочено заданий') + ' · ' + lt} bg={C.badSoft} fg={C.bad} /> : null}
              {p.lat == null ? <Chip t={tr('Место не указано')} bg={C.badSoft} fg={C.bad} /> : null}
              {noSt ? <Chip t={tr('Стадия не указана')} bg={C.sunSoft} fg={C.warn} /> : null}
            </View>
          ) : null}
        </Tap>
      );
    }
    const l = it.l, who = staffName(l.holder_id || l.staff_id);
    return (
      <Tap onPress={() => ctx.openLead(l)} accessibilityRole="button" style={card}>
        <View style={{ flexDirection: 'row', gap: 11, alignItems: 'flex-start' }}>
          <Icon3 name={isNew(l) ? 'o_newclient' : 'o_meas'} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{String(l.client_name || '—')}</Text>
            {l.address ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{String(l.address)}</Text> : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {l.stage === 'closed' ? <Chip t={tr('Отклонён')} bg={C.badSoft} fg={C.bad} /> : l.hold_until ? <Chip t={tr('Отложен до') + ' ' + String(l.hold_until).slice(8, 10) + '.' + String(l.hold_until).slice(5, 7)} bg={C.infoSoft} fg={C.info} /> : <Chip t={isNew(l) ? tr('Новая заявка') : tr('Замер')} bg={C.sunSoft} fg={C.warn} />}
          <Chip t={who || tr('Не назначен')} />
        </View>
        {(l.stage === 'closed' || l.hold_until) ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{[String((l.stage === 'closed' ? l.closed_by : l.hold_by) || '').split(' ')[0], dm(l.stage === 'closed' ? l.closed_at : l.hold_at), String((l.stage === 'closed' ? l.closed_reason : l.hold_reason) || '')].filter(Boolean).join(' · ')}</Text> : null}
      </Tap>
    );
  };

  return (
    <View style={{ flex: 1 }}>
    <FlatList {...tt.props}
      data={loading ? [] : rows} keyExtractor={(x) => x.k} renderItem={item}
      ListHeaderComponent={head}
      ListEmptyComponent={loading ? <Skeleton rows={4} /> : <Muted style={{ textAlign: 'center', padding: 24 }}>{s ? tr('Ничего не найдено.') : tr('Здесь пока пусто.')}</Muted>}
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 16, gap: 8 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
    />
    {tt.btn}
    <TileMenu m={menu} onClose={() => setMenu(null)} />
    <ObjEdit open={add} p={null} firm0={firm} onClose={() => setAdd(false)} onDone={() => ctx.load()} />
    </View>
  );
}
