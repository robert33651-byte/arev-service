// Объект у директора: шапка, четыре вкладки, лента-чат с запросами денег.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Linking, BackHandler } from 'react-native';
import { supabase } from '../supabase';
import { C, Tap, Icon, Muted } from '../ui';
import { Icon3 } from '../icons3';
import { NotesFeed } from '../NotesFeed';
import { ObjAvatar, objWho, objSub, stageScope } from '../ObjectsScreen';
import { DirDots, LateName, stageLine, stageWho, useBlink } from './DirStage';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { DirReqCard, money } from './DirReqCard';
import { DirSoon } from './DirSoon';
import { sv } from './sv';
import { SetLoc } from '../SetLoc';
import { isNew17, useStageCard, StageLine, StageSheet17, stageName } from '../Stage17';
import { InfoDrop, InfoChevron } from './InfoDrop';
import { DirHist, loadObjExtra, extraFiles } from './DirHist';
import { StageSheet, Visits, ObjEdit } from './DirObjParts';
import { DirObjMoney } from './DirMoney';
import { Members } from './DirMore2';
import { ChainSheet } from '../Chain';
import { DirTasks, DirFiles, TaskBar, createTask, askMoney, ymd } from './DirTasks';
import { errText } from '../supabase';
import { flash } from '../ui';
import { Alert } from 'react-native';

// История клиента до того, как он стал объектом: заметки и файлы заявки превращаются в строки ленты.
// Они стоят в начале ленты, под отметкой «история клиента», и попадают во вкладку файлов.
const clean = (t) => String(t || '').replace(/^\s*📎\s*[×x]?\s*\d*\s*/u, '').trim();
const isImgName = (f) => /\.(jpe?g|png|webp|heic|gif)$/i.test(String((f && (f.name || f.path)) || ''));
export function leadHistory(leads) {
  const out = [];
  (leads || []).forEach((l) => {
    const L = (Array.isArray(l.log) ? l.log : []).filter((e) => e && e.msg === true && e.at);
    if (!L.length) return;
    out.push({ id: 'L' + l.id + ':h', kind: 'sys', role: 'system', body: tr('История клиента') + (l.client_name ? ' · ' + l.client_name : ''), at: L[0].at, place_id: l.place_id, lead: true });
    L.forEach((e, i) => {
      const base = { place_id: l.place_id, staff_id: null, by_name: e.by || '', role: e.role || 'worker', at: e.at, lead: true };
      const t = clean(e.body || e.text);
      if (t) out.push({ ...base, id: 'L' + l.id + ':' + i, kind: 'text', body: t });
      (Array.isArray(e.files) ? e.files : []).forEach((f, j) => { if (f && f.path) out.push({ ...base, id: 'L' + l.id + ':' + i + ':' + j, kind: f.kind === 'photo' || isImgName(f) || !f.name ? 'photo' : 'file', path: f.path, fname: f.name || null }); });
    });
  });
  return out;
}

// Лента — основной экран объекта, отдельной вкладки у неё нет. Нажатие на открытую вкладку возвращает в ленту.
const TABS = [['tasks', 'Задания', 'tasks'], ['omoney', 'Деньги', 'coins'], ['files', 'Файлы', 'folders'], ['hist', 'История', 'clock']];

function Tabs({ tab, onTab, badges }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, backgroundColor: '#fff', paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
      {TABS.map(([k, l, ic]) => {
        const on = tab === k, b = badges && badges[k];
        return (
          <Tap key={k} onPress={() => onTab(on ? 'notes' : k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 60, borderRadius: 16, backgroundColor: on ? C.pine : 'rgba(18,58,51,0.06)', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <Icon3 name={ic} size={26} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on ? '#fff' : C.pine, fontWeight: '700', fontSize: 11.5, alignSelf: 'stretch', textAlign: 'center', paddingHorizontal: 2 }}>{tr(l)}</Text>
            {b ? <View style={{ position: 'absolute', top: 4, right: 6, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text style={{ color: C.sunInk, fontSize: 11, fontWeight: '800' }}>{b}</Text></View> : null}
          </Tap>
        );
      })}
    </View>
  );
}

// Полоска над полем ввода: «за доплату — что сделать?». Как ответ на сообщение в мессенджере.
function ReplyBar({ plus, onClose }) {
  return (
    <View style={{ backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: C.sun }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#8a5a00', fontWeight: '800', fontSize: 13 }}>+ {money(plus.amount - plus.asked)} ֏ · {tr('что сделать за это?')}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{plus.task ? tr('Задание записано. Одобрите запрос в карточке.') : tr('Напишите задание и отправьте.')}</Text>
      </View>
      <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Отмена')}><Icon name="close" size={22} color={C.muted} /></Tap>
    </View>
  );
}

export function DirObject({ ctx, id, focus, tab0, onBack, top = true }) {
  const p = (ctx.d.places || []).find((x) => x.id === id);
  const [tab, setTab] = useState(tab0 || 'notes');
  const [info, setInfo] = useState(false);     // сведения об объекте под шапкой
  const [hh, setHh] = useState(60);            // высота шапки: от неё выезжают сведения
  const [stg, setStg] = useState(false);       // лист смены стадии
  const [chain, setChain] = useState(false);   // история «из рук в руки»
  const [mem, setMem] = useState(false);       // участники ленты
  const [edit, setEdit] = useState(false);     // правка данных объекта
  const [full, setFull] = useState(null);      // все поля объекта из базы (подгружаются при первом открытии)
  useEffect(() => { if (!info || full) return; supabase.from('places').select('*').eq('id', id).maybeSingle().then((r) => { if (r.data) setFull(r.data); }); }, [info, full, id]);
  const [msgs, setMsgs] = useState(null);
  const [reads, setReads] = useState([]);
  const [reqs, setReqs] = useState({});
  const [stk, setStk] = useState({});
  const [hist, setHist] = useState([]);
  const [plus, setPlus] = useState(null);     // { id, asked, amount, task }
  const [ver, setVer] = useState(0);          // сбросить суммы в карточках после отмены
  const [draft, setDraft] = useState(null);   // новое задание: { staff, when, photos }
  const [tsig, setTsig] = useState(0);
  const [H, setH] = useState(null);            // история из других таблиц: стадии, задания, фото работников, покупки, файлы
  const nReq = Object.keys(reqs || {}).length;
  useEffect(() => {
    let on = true;
    const lids = (ctx.d.leads || []).filter((l) => l.place_id === id).map((l) => l.id);
    loadObjExtra(id, lids, Object.keys(reqs || {})).then((x) => { if (on) setH(x); });
    return () => { on = false; };
  }, [id, nReq, tsig]); // eslint-disable-line react-hooks/exhaustive-deps
  const [treport, setTreport] = useState(0);

  const reload = useCallback(async () => {
    supabase.rpc('place_stickers', { p_place: id }).then((x) => { if (Array.isArray(x.data)) { const o = {}; x.data.forEach((z) => { o[z.msg] = { st: z.st, cat: z.cat }; }); setStk(o); } }, () => {});
    supabase.from('leads').select('id,client_name,place_id,log').eq('place_id', id).limit(5).then((x) => { if (!x.error) setHist(leadHistory(x.data)); }, () => {});
    const [m, r, q] = await Promise.all([
      supabase.from('place_msgs').select('*').eq('place_id', id).order('at', { ascending: true }).limit(300),
      supabase.from('place_reads').select('staff_id,seen_at').eq('place_id', id),
      supabase.from('cash_requests').select('id,requester_id,requester_name,amount_asked,amount_approved,status,purpose,cat,created_at').eq('place_id', id).order('created_at', { ascending: false }).limit(100),
    ]);
    if (!m.error) setMsgs(m.data || []);
    if (!r.error) setReads(r.data || []);
    if (!q.error) {
      const o = {}; (q.data || []).forEach((x) => { o[x.id] = { ...x, requester_name: sv(x.requester_name), purpose: sv(x.purpose), notes: [], photos: [], voice: 0 }; });
      // комментарий, фото и голосовое работника лежат в журнале запроса, а не в самом запросе
      const ids = Object.keys(o);
      if (ids.length) {
        const lg = await supabase.from('cash_request_log').select('request_id,kind,body,path,actor_role,actor_name,at').in('request_id', ids).in('kind', ['text', 'photo', 'voice']).order('at', { ascending: true }).limit(500);
        (lg.data || []).forEach((e) => {
          const r = o[e.request_id]; if (!r) return;
          if (e.kind === 'text' && e.body) r.notes.push({ t: String(e.body), by: e.actor_name || '', role: e.actor_role });
          else if (e.kind === 'photo' && e.path) r.photos.push({ path: e.path, kind: 'photo', by: e.actor_name, at: e.at });
          else if (e.kind === 'voice' && e.path) r.voice += 1;
        });
      }
      setReqs(o);
    }
  }, [id]);
  useEffect(() => { reload(); const t = setInterval(reload, 12000); return () => clearInterval(t); }, [reload]);
  // «назад» из вкладки сначала возвращает в ленту
  useEffect(() => {
    if (tab === 'notes' || !top) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setTab('notes'); return true; });
    return () => sub.remove();
  }, [tab, top]);
  const blink = useBlink(true);

  if (!p) return <View style={{ padding: 16, gap: 12 }}><Muted>{tr('Объект не найден.')}</Muted><Tap onPress={onBack}><Text style={{ color: C.pine, fontWeight: '800' }}>{tr('Назад')}</Text></Tap></View>;

  const changed = () => { reload(); ctx.load(); };
  // запросы, у которых в ленте нет стикера (их создаёт касса или директор), всё равно должны быть в ленте объекта
  const stuck = new Set((msgs || []).filter((m) => m.kind === 'sticker' && m.ref_kind === 'req').map((m) => m.ref_id));
  const loose = Object.values(reqs || {}).filter((r) => !stuck.has(r.id) && r.status !== 'cancelled').map((r) => ({ id: 'vr' + r.id, kind: 'sticker', ref_kind: 'req', ref_id: r.id, at: r.created_at, place_id: id, staff_id: null, by_name: r.requester_name, nop: !r.requester_id, role: 'system', qtext: [tr('Запрос денег'), money(+r.amount_approved || +r.amount_asked || 0) + ' ֏', String(r.purpose || '').trim()].filter(Boolean).join(' · ') }));
  const feed = msgs == null ? null : hist.concat(msgs, loose).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const cancelPlus = () => { setPlus(null); setVer((n) => n + 1); };
  const renderSticker = (m) => {
    if (m.ref_kind !== 'req') return null;       // остальные стикеры рисуются как у работников
    const r = reqs[m.ref_id];
    if (!r) return null;
    return <DirReqCard key={m.id + ':' + ver} r={r} plus={plus} onPlus={setPlus} onChanged={changed} hi={focus === r.id} />;
  };
  const newTask = () => { setPlus(null); setDraft({ staff: p.holder_id || null, due: ymd(Date.now()), photos: [] }); setTab('notes'); };
  const sendTask = async (title) => {
    try {
      if (!(await askMoney(draft, ctx.d.staff, title, p))) return;
      const r = await createTask({ uid: ctx.uid, p, draft, title });
      setDraft(null); setTsig((n) => n + 1);
      if (r.sum) reload();
      if (r.warn) Alert.alert(tr('Внимание'), r.warn); else flash(r.bad ? tr('Задание дано, но не все фото загрузились.') : r.sum ? tr('Задание дано, выдача отправлена кассиру') : tr('Задание дано'));
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const call = () => Linking.openURL('tel:' + String(p.phone).replace(/[^\d+]/g, ''));
  const map = () => Linking.openURL(p.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.address || p.name));
  const [card17, load17] = useStageCard(null, isNew17(p) && !p.dir_own ? p.id : null, p.stage + '|' + p.stage_done + '|' + p.holder_id);
  const [work, setWork] = useState(false);
  const sc = p.stage == null || p.dir_own ? null : stageScope(ctx.d.defs, p);   // у «нашего объекта» стадий нет

  const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  const P = { ...p, ...(full || {}) };
  const dmy = (v) => { const t = String(v || ''); return t.length >= 10 ? t.slice(8, 10) + '.' + t.slice(5, 7) + '.' + t.slice(0, 4) : ''; };
  const infoRows = [
    { icon: 'person-outline', label: tr('Клиент'), value: P.client_name },
    P.name && P.name !== P.client_name ? { icon: 'home-outline', label: tr('Объект'), value: P.name } : null,
    { icon: 'call-outline', label: tr('Телефон'), value: P.phone, onPress: P.phone ? () => { setInfo(false); call(); } : null },
    { icon: 'location-outline', label: tr('Адрес'), value: P.address, onPress: () => { setInfo(false); map(); } },
    P.lat == null ? { icon: 'alert-circle-outline', label: tr('Карта'), value: tr('Место не указано'), tone: 'bad' } : null,
    { icon: 'business-outline', label: tr('Фирма'), value: (FIRM[P.firm] || {}).name },
    P.dir_own ? { icon: 'star-outline', label: tr('Вид'), value: tr('Наш объект') } : null,
    P.hh ? { icon: 'document-text-outline', label: tr('Вид'), value: 'ՀՀ' } : null,
    sc ? { icon: 'flag-outline', label: tr('Стадия'), value: stageLine(sc), tone: sc.late ? 'bad' : null } : null,
    { icon: 'hand-left-outline', label: tr('На руках у'), value: P.holder_name },
    { icon: 'flash-outline', label: tr('Мощность'), value: P.power_kw ? P.power_kw + ' ' + tr('кВт') : '' },
    { icon: 'construct-outline', label: tr('Установлено'), value: dmy(P.installed_at) },
    { icon: 'calendar-outline', label: tr('Создан'), value: dmy(P.created_at) },
    { icon: 'chatbox-ellipses-outline', label: tr('Примечание'), value: P.note },
    { icon: 'swap-horizontal-outline', label: tr('История передач'), value: tr('кто кому передал объект — по стадиям'), onPress: () => { setInfo(false); setChain(true); } },
    { icon: 'people-outline', label: tr('Участники ленты'), value: tr('кто участвует и кто прочитал'), onPress: () => { setInfo(false); setMem(true); } },
    full ? { icon: 'create-outline', label: tr('Изменить данные'), value: tr('название, фирма, адрес, место'), onPress: () => { setInfo(false); setEdit(true); } } : null,
  ];

  return (
    <View style={{ flex: 1 }}>
      <View onLayout={(e) => setHh(Math.round(e.nativeEvent.layout.height))} style={{ backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, gap: 2 }}>
        <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
        <ObjAvatar p={p} size={42} />
        <Tap onPress={() => setInfo(!info)} accessibilityRole="button" accessibilityLabel={tr('Сведения')} accessibilityState={{ expanded: info }} style={{ flex: 1, minWidth: 0, marginLeft: 8, minHeight: 44, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text numberOfLines={1} style={{ color: C.ink, fontSize: 16.5, fontWeight: '800', flexShrink: 1 }}>{objWho(p)}</Text>
            <InfoChevron open={info} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5, flexShrink: 1 }}>{(FIRM[p.firm] || {}).name || objSub(p)}</Text>
            {p.holder_name ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>· {String(p.holder_name).split(' ')[0]}</Text> : null}
          </View>
        </Tap>
        {p.phone ? <Tap onPress={call} accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call-outline" size={23} color={C.pine} /></Tap> : null}
        <Tap onPress={map} accessibilityLabel={tr('Карта')} style={ib}><Icon name="location-outline" size={24} color={C.pine} /></Tap>
      </View>
      {p.lat == null ? <SetLoc fn="place_set_location" args={(pt) => ({ p_id: p.id, p_lat: pt.lat, p_lng: pt.lng })} onDone={() => { setFull(null); ctx.load(); }} /> : null}
      {card17 && sc ? <StageLine card={card17} name={sc.name} uid={ctx.uid} onOpen={() => setWork(true)} /> : null}
      {card17 && sc ? <StageSheet17 open={work} onClose={() => { setWork(false); reload(); }} title={objWho(p)} ctx={ctx} lead={card17.lead_id} place={p.id} card={card17} reload={load17} name={sc.name} onMoved={() => { ctx.load(); reload(); }} onManual={() => { setWork(false); setTimeout(() => setStg(true), 300); }} /> : null}
      {card17 && sc ? null : sc ? (
        <Tap onPress={() => setStg(true)} accessibilityRole="button" accessibilityLabel={tr('Стадия объекта')} style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingBottom: 8, gap: 4 }}>
          <DirDots sc={sc} blink={blink} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ flex: 1, color: sc.late ? C.bad : C.muted, fontSize: 12.5, fontWeight: sc.late ? '800' : '500' }}>{stageLine(sc)}</Text>
            <Text style={{ color: C.pine, fontSize: 12, fontWeight: '800' }}>{tr('изменить')} ›</Text>
          </View>
          {stageWho(sc, p, ctx.d) ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Сейчас в поле')}</Text><LateName name={stageWho(sc, p, ctx.d)} late={!!sc.late} blink={blink} /></View> : null}
        </Tap>
      ) : !p.dir_own ? (
        <Tap onPress={() => setStg(true)} accessibilityRole="button" style={{ backgroundColor: '#fff', minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="flag-outline" size={20} color={C.warn} />
          <Text style={{ flex: 1, color: C.warn, fontWeight: '800', fontSize: 13.5 }}>{tr('Стадия не указана')} · {tr('указать')}</Text>
          <Icon name="chevron-forward" size={17} color={C.warn} />
        </Tap>
      ) : null}
      <Visits p={p} onChanged={() => ctx.load()} />
      <Tabs tab={tab} onTab={setTab} badges={{ tasks: treport }} />
      {tab === 'notes' ? (
        <NotesFeed ctx={ctx} place={p} canWrite free msgs={feed} reads={reads} reload={reload} onSeen={() => {}} stk={stk}
          renderSticker={renderSticker}
          onLead={(d) => { if (d.place_id && (ctx.d.places || []).some((x) => x.id === d.place_id)) return ctx.openObj(d.place_id); return ctx.openLead((ctx.d.leads || []).find((l) => l.id === d.lead_id) || { id: d.lead_id, client_name: d.client_name, phone: d.phone, address: d.address, firm: d.firm }); }}
          extra={[{ i3: 'tasks', title: tr('Задание'), onPress: newTask }]}
          replyBar={draft ? <TaskBar p={p} ctx={ctx} draft={draft} setDraft={setDraft} onClose={() => setDraft(null)} /> : plus ? <ReplyBar plus={plus} onClose={cancelPlus} /> : null}
          onReplyText={draft ? sendTask : plus && !plus.task ? (t) => setPlus((x) => (x ? { ...x, task: t } : x)) : null} />
      ) : tab === 'tasks' ? <DirTasks ctx={ctx} p={p} sig={tsig} onCount={setTreport} />
        : tab === 'files' ? <DirFiles msgs={(feed || []).concat(extraFiles(H))} />
        : tab === 'hist' ? <DirHist ctx={ctx} p={p} H={H} />
        : tab === 'omoney' ? <DirObjMoney ctx={ctx} p={p} reqs={reqs} plus={plus} onPlus={(v) => { setPlus(v); if (v) setTab('notes'); }} onChanged={changed} focus={focus} />
        : <DirSoon tab={tab} />}
      <StageSheet open={stg} p={p} defs={ctx.d.defs} onClose={() => setStg(false)} onDone={() => ctx.load()} />
      <ObjEdit open={edit} p={P} onClose={() => setEdit(false)} onDone={() => { setFull(null); ctx.load(); }} />
      <InfoDrop open={info} onClose={() => setInfo(false)} title={objWho(p)} rows={infoRows} top={hh} />
      <Members open={mem} p={p} onClose={() => setMem(false)} />
      <ChainSheet open={chain} p={p} stageName={(i) => stageName(ctx.d.defs, p, i)} onClose={() => setChain(false)} />
    </View>
  );
}
