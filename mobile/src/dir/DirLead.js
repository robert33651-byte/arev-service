// Клиент у директора: экран-переписка, как лента объекта. Заметки и файлы по клиенту, можно писать и прикладывать фото.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Linking, Alert, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { CameraSheet, uploadPhoto } from '../photo';
import { Thumbs } from '../Thumbs';
import { FIRM } from '../ui3';
import { useStageCard, StageLine, StageSheet17, stageName } from '../Stage17';
import { tr } from '../i18n';
import { PlusTiles, pickFiles, uploadRaw, isImg } from './files';
import { flash } from '../ui';
import { DirTasks, TaskBar, createTask, askMoney, moneyPlace, ymd } from './DirTasks';
import { startVoice, stopVoice, uploadVoice } from './voice';
import { InfoDrop, InfoChevron } from './InfoDrop';
import { SetLoc } from '../SetLoc';
import { logPhrase } from './hyname';
import { LeadDocs, docsOn, docsMiss, LDOC } from './DirMore2';
import { SwipeReply } from '../NotesFeed';
import { mkQuote, splitQuote, QuoteBox, ReplyStrip } from '../quote';

const p2 = (n) => String(n).padStart(2, '0');
const hm = (at) => { const d = new Date(at); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const dayOf = (at) => { const d = new Date(at); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
const clean = (t) => String(t || '').replace(/^\s*📎\s*[×x]?\s*\d*\s*/u, '').trim();   // служебная пометка вместо текста

export function DirLead({ ctx, lead, onBack }) {
  const [v, setV] = useState(null);
  const [tab, setTab] = useState('notes');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState(false);
  const [draft, setDraft] = useState(null);   // новое задание по клиенту
  const [tsig, setTsig] = useState(0);
  const [treport, setTreport] = useState(0);
  const [plus, setPlus] = useState(false);      // открыты плитки под «+»
  const [docs, setDocs] = useState(false);      // лист документов клиента
  const [info, setInfo] = useState(false);      // сведения о клиенте под шапкой
  const [rq, setRq] = useState(null);           // сообщение, на которое отвечаем: { by, text }
  const qp = () => (rq ? mkQuote(rq.by, rq.text) : '');
  const [hh, setHh] = useState(60);            // высота шапки: от неё выезжают сведения
  const [raw, setRaw] = useState(null);         // строка клиента из базы: заметка при создании, вся история
  const [rec, setRec] = useState(0);            // идёт запись голосового: время начала
  const [sec, setSec] = useState(0);
  useEffect(() => { if (!rec) return undefined; const h = setInterval(() => setSec(Math.floor((Date.now() - rec) / 1000)), 500); return () => clearInterval(h); }, [rec]);
  useEffect(() => () => { stopVoice().catch(() => {}); }, []);
  const sc = useRef(null);
  const W = useWindowDimensions().width;
  const load = useCallback(async () => {
    const r = await supabase.rpc('lead_view', { p_id: lead.id });
    if (r.data && !r.data.error) setV(r.data);
    // директору видно всё, что есть в админке: заметку при создании и служебные строки истории (lead_view их не отдаёт)
    const q = await supabase.from('leads').select('id,note,fix_note,log,created_at,staff_name,price,equipment,docs,firm,need_meas,touched_at,stage').eq('id', lead.id).maybeSingle();
    if (q.data) setRaw(q.data);
  }, [lead.id]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const [card17, load17] = useStageCard(lead.id, null, raw ? raw.touched_at : '');
  const [work, setWork] = useState(false);
  const nm17 = (i) => stageName(ctx.d.defs, { firm: 'ae' }, i);
  const row = (ctx.d.leads || []).find((l) => l.id === lead.id) || lead;   // кто, когда и почему отложил или отклонил — из общего списка
  const x = { ...row, ...(v || {}) };
  const dmy = (s) => String(s || '').slice(8, 10) + '.' + String(s || '').slice(5, 7) + '.' + String(s || '').slice(0, 4);
  const byLine = (who, at) => [who ? String(who).split(' ')[0] : '', at ? dmy(at) : ''].filter(Boolean).join(' · ');
  const who = String(((ctx.d.staff || []).find((s) => s.id === (x.holder_id || x.staff_id)) || {}).name || '').split(' ')[0];
  const closed = x.stage === 'object' || x.stage === 'closed';
  const note = async (args) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await supabase.rpc('lead_note', args);
      if (r.error) throw r.error;
      if (r.data && r.data.error) throw new Error(r.data.error);
      await load(); return true;
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); return false; } finally { setBusy(false); }
  };
  const newTask = () => { setDraft({ staff: x.holder_id || x.staff_id || null, due: ymd(Date.now()), photos: [] }); setTab('notes'); };
  const send = async () => {
    const t = text.trim(); if (!t) return;
    if (draft) {
      if (busy) return;
      if (!(await askMoney(draft, ctx.d.staff, t, moneyPlace(null, x, ctx.d.places)))) return;
      setBusy(true);
      try { const r = await createTask({ uid: ctx.uid, lead: x, draft, title: t, places: ctx.d.places }); setText(''); setDraft(null); setTsig((n) => n + 1); if (r.warn) Alert.alert(tr('Внимание'), r.warn); else flash(r.bad ? tr('Задание дано, но не все фото загрузились.') : r.sum ? tr('Задание дано, выдача отправлена кассиру') : tr('Задание дано')); }
      catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
      return;
    }
    if (await note({ p_id: lead.id, p_text: qp() + t, p_photos: null })) { setText(''); setRq(null); }
  };
  const sendImgs = async (uris) => {
    try { const up = []; for (const u of uris) up.push({ path: (await uploadPhoto(u, ctx.uid, 'lead')).path }); if (up.length && (await note({ p_id: lead.id, p_text: qp() || null, p_photos: up }))) setRq(null); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // голосовое: уходит в заметку клиента файлом, как у работников («Голосовое 0:07.m4a»)
  const mmss = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  const recStart = async () => {
    try { setPlus(false); await startVoice(); setSec(0); setRec(Date.now()); }
    catch (e) { Alert.alert(tr('Не получилось'), String(e && e.message) === 'MIC_DENIED' ? tr('Разрешите приложению доступ к микрофону.') : errText(e)); }
  };
  const recCancel = async () => { setRec(0); try { await stopVoice(); } catch (e) {} };
  const recSend = async () => {
    const n = Math.max(1, Math.floor((Date.now() - rec) / 1000));
    setRec(0);
    try {
      const vv = await stopVoice(); if (!vv) return;
      const path = await uploadVoice(vv.uri, ctx.uid);
      if (await note({ p_id: lead.id, p_text: qp() || null, p_photos: [{ path, name: tr('Голосовое') + ' ' + mmss(n) + '.m4a' }] })) setRq(null);
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  // «Файл»: картинки и документы из памяти телефона — в заметку клиента
  const gallery = async () => {
    try {
      const A = await pickFiles(), up = [];
      for (const a of A) up.push(isImg(a) ? { path: (await uploadPhoto(a.uri, ctx.uid, 'lead')).path } : await uploadRaw(a, ctx.uid, 'lead'));
      if (up.length && (await note({ p_id: lead.id, p_text: qp() || null, p_photos: up }))) setRq(null);
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };

  const msgs = ((v && v.log) || []).map((e) => ({ ...e, t: clean(e.body || e.text) })).filter((e) => e.t || (e.files && e.files.length));
  const first = raw && String(raw.note || '').trim() ? [{ at: raw.created_at, by: raw.staff_name, t: String(raw.note).trim() }] : [];
  const sysL = ((raw && raw.log) || []).filter((e) => e && e.msg !== true && String(e.text || '').trim()).map((e) => ({ sys: true, at: e.at, by: e.by, t: String(e.text).trim() }));
  const notes = first.concat(msgs, sysL).sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const nNotes = first.length + msgs.length;
  const files = (v && v.photos) || [];
  const cell = Math.floor((W - 28 - 16) / 3), inb = Math.floor((W * 0.82 - 24 - 8) / 3);
  const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  const seg = (k, t) => (
    <Tap key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: tab === k ? C.pine : 'rgba(18,58,51,0.06)', alignItems: 'center', justifyContent: 'center' }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: tab === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13 }}>{t}</Text>
    </Tap>
  );
  const nm1 = (id, name) => String(name || ((ctx.d.staff || []).find((z) => z.id === id) || {}).name || '');
  const stageT = x.stage === 'closed' ? tr('Отклонён') : x.stage === 'object' ? tr('Стал объектом') : card17 ? (card17.stage - 19) + '/17 · ' + nm17(card17.stage) : x.need_meas ? tr('Замер') : tr('Новая заявка');
  const infoRows = [
    { icon: 'call-outline', label: tr('Телефон'), value: x.phone, onPress: x.phone ? () => { setInfo(false); Linking.openURL('tel:' + String(x.phone).replace(/[^\d+]/g, '')); } : null },
    { icon: 'location-outline', label: tr('Адрес'), value: x.address },
    x.address && x.lat == null ? { icon: 'alert-circle-outline', label: tr('Карта'), value: tr('Место не указано'), tone: 'bad' } : null,
    { icon: 'business-outline', label: tr('Фирма'), value: (FIRM[x.firm] || {}).name },
    x.from_place && x.from_name ? { icon: 'home-outline', label: tr('Заявка из объекта'), value: String(x.from_name), onPress: () => { setInfo(false); ctx.openObj(x.from_place); } } : null,
    { icon: 'flag-outline', label: tr('Стадия'), value: stageT, tone: x.stage === 'closed' ? 'bad' : null },
    card17 && card17.num ? { icon: 'pricetag-outline', label: tr('Номер заявки'), value: '№ ' + card17.num } : null,
    card17 && card17.src ? { icon: 'enter-outline', label: tr('Откуда пришёл клиент'), value: card17.src } : null,
    { icon: 'chatbox-ellipses-outline', label: tr('Примечание'), value: raw && raw.note },
    { icon: 'build-outline', label: tr('Что исправить'), value: raw && raw.fix_note },
    { icon: 'clipboard-outline', label: tr('Что нужно'), value: x.need ? tr({ offer: 'Дать ценовое предложение', meas: 'ЧПГ', project: 'НХГЦ' }[x.need] || x.need) : '' },
    { icon: 'hand-left-outline', label: tr('На руках у'), value: nm1(x.holder_id, x.holder_name) },
    { icon: 'person-outline', label: tr('Ведёт'), value: nm1(x.staff_id, x.staff_name) },
    { icon: 'search-outline', label: tr('Нашёл'), value: nm1(x.found_by, x.found_name) },
    docsOn(raw) ? { icon: 'document-text-outline', label: tr('Документы клиента'), value: docsMiss(raw).length ? tr('не хватает') + ' · ' + docsMiss(raw).length + ' / ' + LDOC.length : tr('все на месте'), tone: docsMiss(raw).length ? 'bad' : null, onPress: () => { setInfo(false); setDocs(true); } } : null,
    { icon: 'cash-outline', label: tr('Цена заявки'), value: raw && raw.price ? String(Math.round(+raw.price)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏' : '' },
    { icon: 'hardware-chip-outline', label: tr('Оборудование'), value: raw && raw.equipment ? String(raw.equipment) : '' },
    { icon: 'calendar-outline', label: tr('Создан'), value: x.created_at ? dmy(x.created_at) : '' },
    { icon: 'time-outline', label: tr('Последнее действие'), value: x.touched_at ? dmy(x.touched_at) : '' },
    x.hold_until ? { icon: 'pause-circle-outline', label: tr('Отложен до'), value: [dmy(x.hold_until), x.hold_reason].filter(Boolean).join(' · ') } : null,
    x.stage === 'closed' ? { icon: 'close-circle-outline', label: tr('Причина отказа'), value: [x.closed_reason, byLine(x.closed_by, x.closed_at)].filter(Boolean).join(' · '), tone: 'bad' } : null,
  ];
  let last = '';
  return (
    <View style={{ flex: 1 }}>
      <View onLayout={(e) => setHh(Math.round(e.nativeEvent.layout.height))} style={{ backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, gap: 2 }}>
        <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
        <Icon3 name={x.need_meas ? 'o_meas' : 'o_newclient'} size={42} />
        <Tap onPress={() => setInfo(!info)} accessibilityRole="button" accessibilityLabel={tr('Сведения')} accessibilityState={{ expanded: info }} style={{ flex: 1, minWidth: 0, marginLeft: 8, minHeight: 44, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text numberOfLines={1} style={{ color: C.ink, fontSize: 16.5, fontWeight: '800', flexShrink: 1 }}>{String(x.client_name || '—')}</Text>
            <InfoChevron open={info} />
          </View>
          <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{[(FIRM[x.firm] || {}).name, x.stage === 'closed' ? tr('Отклонён') : x.need_meas ? tr('Замер') : tr('Новая заявка'), who || tr('Не назначен')].filter(Boolean).join(' · ')}</Text>
        </Tap>
        {x.phone ? <Tap onPress={() => Linking.openURL('tel:' + String(x.phone).replace(/[^\d+]/g, ''))} accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call-outline" size={23} color={C.pine} /></Tap> : null}
        {x.address ? <Tap onPress={() => Linking.openURL(x.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + x.lat + ',' + x.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.address))} accessibilityLabel={tr('Карта')} style={ib}><Icon name="location-outline" size={24} color={C.pine} /></Tap> : null}
      </View>
      {card17 && !closed ? <StageLine card={card17} name={nm17} uid={ctx.uid} onOpen={() => setWork(true)} /> : null}
      {card17 ? <StageSheet17 open={work} onClose={() => { setWork(false); load(); }} title={String(x.client_name || '')} ctx={ctx} lead={lead.id} card={card17} reload={load17} name={nm17}
        onMoved={async (z) => { await ctx.load(); if (z.place_id) { setWork(false); ctx.openObj(z.place_id); } else load(); }} /> : null}
      <View style={{ flexDirection: 'row', gap: 8, backgroundColor: '#fff', paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        {seg('notes', tr('Заметки') + ' · ' + nNotes)}{seg('tasks', tr('Задания') + (treport ? ' · ' + treport : ''))}{seg('files', tr('Файлы') + ' · ' + files.length)}
      </View>
      {!closed && v && x.lat == null ? <SetLoc fn="lead_set_location" args={(pt) => ({ p_id: lead.id, p_lat: pt.lat, p_lng: pt.lng })} onDone={() => { load(); ctx.load(); }} /> : null}
      {x.stage === 'closed' ? (
        <View style={{ backgroundColor: C.badSoft, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={{ color: C.bad, fontWeight: '800', fontSize: 13.5 }}>{[tr('Отклонён'), byLine(x.closed_by, x.closed_at)].filter(Boolean).join(' · ')}</Text>
          {x.closed_reason ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{String(x.closed_reason)}</Text> : null}
        </View>
      ) : x.hold_until ? (
        <View style={{ backgroundColor: C.infoSoft, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={{ color: C.info, fontWeight: '800', fontSize: 13.5 }}>{tr('Отложен до') + ' ' + dmy(x.hold_until)}</Text>
          {byLine(x.hold_by, x.hold_at) ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{byLine(x.hold_by, x.hold_at)}</Text> : null}
          {x.hold_reason ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{String(x.hold_reason)}</Text> : null}
        </View>
      ) : null}
      {tab === 'tasks' ? <DirTasks ctx={ctx} lead={x} sig={tsig} onCount={setTreport} /> : tab === 'files' ? (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {!v ? <Skeleton rows={2} /> : files.length ? <Thumbs files={files} size={cell} gap={8} /> : <Muted style={{ textAlign: 'center', padding: 24 }}>{tr('Файлов пока нет.')}</Muted>}
        </ScrollView>
      ) : (
        <ScrollView ref={sc} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 8, flexGrow: 1, justifyContent: notes.length ? 'flex-end' : 'center' }} onContentSizeChange={() => sc.current && sc.current.scrollToEnd({ animated: false })}>
          {!v ? <Skeleton rows={3} /> : !notes.length ? <Muted style={{ textAlign: 'center' }}>{tr('Заметок пока нет')}</Muted> : notes.map((e, i) => {
            const me = e.uid === ctx.uid, d = dayOf(e.at), showDay = d !== last; last = d;
            const tq = e.sys ? { q: null, text: e.t } : splitQuote(e.t);
            const what = tq.text || (e.files && e.files.length ? tr('Файл') : '');
            return (
              <View key={i} style={{ gap: 8 }}>
                {showDay ? <View style={{ alignSelf: 'center', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ color: C.muted, fontSize: 12 }}>{d}</Text></View> : null}
                {e.sys ? (
                  <View style={{ alignSelf: 'center', maxWidth: '92%', backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 }}>
                    <Text style={{ color: C.muted, fontSize: 12.5, textAlign: 'center' }}>{logPhrase(e.t, e.by) || e.t}</Text>
                    <Text style={{ color: '#8a9893', fontSize: 10.5, textAlign: 'center' }}>{[logPhrase(e.t, e.by) ? '' : String(e.by || '').split(' ')[0], hm(e.at)].filter(Boolean).join(' · ')}</Text>
                  </View>
                ) : (
                <SwipeReply onReply={closed ? null : () => setRq({ by: me ? tr('Вы') : e.by, text: what })}>
                <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: me ? '#dcefd0' : '#fff', borderRadius: 18, padding: 10, gap: 6 }}>
                  {me ? null : <Text style={{ color: C.info, fontSize: 12.5, fontWeight: '800' }}>{String(e.by || '')}</Text>}
                  {tq.q ? <QuoteBox q={tq.q} /> : null}
                  {tq.text ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{tq.text}</Text> : null}
                  {e.files && e.files.length ? <Thumbs files={e.files} size={inb} gap={4} /> : null}
                  <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{hm(e.at)}</Text>
                </View>
                </SwipeReply>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
      {x.place_id ? (
        <Tap onPress={() => ctx.openObj(x.place_id)} accessibilityRole="button" style={{ marginHorizontal: 12, marginBottom: 8, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
          <Icon3 name="house" size={26} /><Text style={{ flex: 1, color: C.pine, fontWeight: '800', fontSize: 14 }}>{tr('Открыть объект')}</Text><Icon name="chevron-forward" size={18} color="#8a9893" />
        </Tap>
      ) : null}
      {closed || tab !== 'notes' || !draft ? null : <TaskBar lead={x} ctx={ctx} draft={draft} setDraft={setDraft} onClose={() => setDraft(null)} />}
      {closed || tab !== 'notes' || draft || !plus ? null : (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, backgroundColor: 'rgba(255,255,255,0.7)' }}>
          <PlusTiles items={[['tasks', tr('Задание'), () => { setPlus(false); newTask(); }], ['folders', tr('Файл'), () => { setPlus(false); gallery(); }]]} />
        </View>
      )}
      {closed || tab !== 'notes' || draft || !rq ? null : <ReplyStrip by={rq.by} text={rq.text} onClose={() => setRq(null)} />}
      {closed || tab !== 'notes' ? null : rec ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Tap onPress={recCancel} accessibilityRole="button" accessibilityLabel={tr('Отмена')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={21} color={C.bad} /></Tap>
          <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fde8e6', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.bad }} />
            <Text numberOfLines={1} style={{ flex: 1, color: C.bad, fontSize: 14.5, fontWeight: '800' }}>{tr('Идёт запись') + ' · ' + mmss(sec)}</Text>
          </View>
          <Tap onPress={recSend} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
        </View>
      ) : (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <Tap disabled={busy} onPress={() => (draft ? null : setPlus(!plus))} accessibilityLabel={tr('Добавить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', opacity: draft ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}><Icon name={plus ? 'close' : 'add'} size={26} color={C.pine} /></Tap>
          <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
            <TextInput value={text} onChangeText={setText} multiline placeholder={draft ? tr('Что нужно сделать') : tr('Написать заметку…')} placeholderTextColor={C.muted} style={{ color: C.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
          </View>
          <Tap disabled={busy || !!draft} onPress={() => { setPlus(false); setCam(true); }} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', opacity: draft ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={22} color={C.pine} /></Tap>
          {text.trim()
            ? <Tap disabled={busy} onPress={send} accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
            : <Tap disabled={busy} onPress={recStart} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={22} color="#fff" /></Tap>}
        </View>
      )}
      <CameraSheet visible={cam} title={tr('Фото к заметке')} onClose={() => setCam(false)} onShot={async (uri) => { setCam(false); await sendImgs([uri]); }} />
      <InfoDrop open={info} onClose={() => setInfo(false)} title={String(x.client_name || '')} rows={infoRows} top={hh} />
      <LeadDocs open={docs} x={raw} uid={ctx.uid} onClose={() => setDocs(false)} onChanged={load} />
    </View>
  );
}
