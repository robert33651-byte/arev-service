// Клиент у директора: экран-переписка, как лента объекта. Заметки и файлы по клиенту, можно писать и прикладывать фото.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, ScrollView, Linking, Alert, Modal, Pressable, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, errText } from '../supabase';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { CameraSheet, uploadPhoto } from '../photo';
import { Thumbs } from '../Thumbs';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { flash } from '../ui';
import { DirTasks, TaskBar, createTask, ymd } from './DirTasks';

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
  const [act, setAct] = useState(null);       // 'hold' | 'reject': окно с пояснением
  const [why, setWhy] = useState('');
  const [days, setDays] = useState(14);
  const sc = useRef(null);
  const W = useWindowDimensions().width;
  const load = useCallback(async () => {
    const r = await supabase.rpc('lead_view', { p_id: lead.id });
    if (r.data && !r.data.error) setV(r.data);
  }, [lead.id]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const row = (ctx.d.leads || []).find((l) => l.id === lead.id) || lead;   // причины отказа и отсрочки приходят в общем списке
  const x = { ...row, ...(v || {}) };
  const who = String(((ctx.d.staff || []).find((s) => s.id === (x.holder_id || x.staff_id)) || {}).name || '').split(' ')[0];
  const closed = x.stage === 'object' || x.stage === 'closed';
  const dmy = (s) => String(s || '').slice(8, 10) + '.' + String(s || '').slice(5, 7) + '.' + String(s || '').slice(0, 4);
  const lead_rpc = async (name, args, okText) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await supabase.rpc(name, args);
      if (r.error) throw r.error;
      if (r.data && r.data.error) throw new Error(r.data.error === 'NEED_NOTE' ? tr('Напишите пояснение.') : r.data.error === 'BAD_DATE' ? tr('Дата должна быть позже сегодняшней.') : r.data.error);
      flash(okText); await Promise.all([load(), ctx.load()]); return true;
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); return false; } finally { setBusy(false); }
  };
  const doAct = async () => {
    const t = why.trim();
    if (!t) return flash(tr('Напишите пояснение.'));
    const ok = act === 'reject'
      ? await lead_rpc('lead_reject', { p_id: lead.id, p_reason: t }, tr('Клиент отклонён'))
      : await lead_rpc('lead_hold', { p_id: lead.id, p_until: ymd(Date.now() + days * 864e5), p_reason: t }, tr('Клиент отложен'));
    if (ok) { setAct(null); setWhy(''); }
  };
  const unhold = () => Alert.alert(tr('Снять отсрочку?'), '', [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Снять'), onPress: () => lead_rpc('lead_hold', { p_id: lead.id, p_until: null, p_reason: null }, tr('Отсрочка снята')) }]);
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
      setBusy(true);
      try { const r = await createTask({ uid: ctx.uid, lead: x, draft, title: t }); setText(''); setDraft(null); setTsig((n) => n + 1); flash(r.bad ? tr('Задание дано, но не все фото загрузились.') : tr('Задание дано')); }
      catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
      return;
    }
    if (await note({ p_id: lead.id, p_text: t, p_photos: null })) setText('');
  };
  const sendImgs = async (uris) => {
    try { const up = []; for (const u of uris) up.push({ path: (await uploadPhoto(u, ctx.uid, 'lead')).path }); if (up.length) await note({ p_id: lead.id, p_text: null, p_photos: up }); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const gallery = async () => {
    try { const r = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: true, copyToCacheDirectory: true }); if (!r.canceled && r.assets) await sendImgs(r.assets.slice(0, 6).map((a) => a.uri)); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };

  const notes = ((v && v.log) || []).map((e) => ({ ...e, t: clean(e.body || e.text) })).filter((e) => e.t || (e.files && e.files.length));
  const files = (v && v.photos) || [];
  const cell = Math.floor((W - 28 - 16) / 3), inb = Math.floor((W * 0.82 - 24 - 8) / 3);
  const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  const seg = (k, t) => (
    <Tap key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: tab === k ? C.pine : 'rgba(18,58,51,0.06)', alignItems: 'center', justifyContent: 'center' }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: tab === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13 }}>{t}</Text>
    </Tap>
  );
  let last = '';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6, paddingBottom: 8, gap: 2 }}>
        <Tap onPress={onBack} accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.pine} /></Tap>
        <Icon3 name={x.stage === 'new' ? 'o_newclient' : 'o_meas'} size={42} />
        <View style={{ flex: 1, minWidth: 0, marginLeft: 8 }}>
          <Text numberOfLines={1} style={{ color: C.ink, fontSize: 16.5, fontWeight: '800' }}>{String(x.client_name || '—')}</Text>
          <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{[(FIRM[x.firm] || {}).name, x.stage === 'closed' ? tr('Отклонён') : x.stage === 'new' || x.stage === 'fix' ? tr('Новая заявка') : tr('Замер'), who || tr('Не назначен')].filter(Boolean).join(' · ')}</Text>
        </View>
        {x.phone ? <Tap onPress={() => Linking.openURL('tel:' + String(x.phone).replace(/[^\d+]/g, ''))} accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call-outline" size={23} color={C.pine} /></Tap> : null}
        {x.address ? <Tap onPress={() => Linking.openURL(x.lat != null ? 'https://www.google.com/maps/dir/?api=1&destination=' + x.lat + ',' + x.lng : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.address))} accessibilityLabel={tr('Карта')} style={ib}><Icon name="location-outline" size={24} color={C.pine} /></Tap> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, backgroundColor: '#fff', paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
        {seg('notes', tr('Заметки') + ' · ' + notes.length)}{seg('tasks', tr('Задания') + (treport ? ' · ' + treport : ''))}{seg('files', tr('Файлы') + ' · ' + files.length)}
      </View>
      {x.stage === 'closed' ? (
        <View style={{ backgroundColor: C.badSoft, paddingHorizontal: 14, paddingVertical: 9 }}>
          <Text style={{ color: C.bad, fontWeight: '800', fontSize: 13.5 }}>{tr('Отклонён')}</Text>
          {x.closed_reason ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{String(x.closed_reason)}</Text> : null}
        </View>
      ) : x.hold_until ? (
        <View style={{ backgroundColor: C.infoSoft, paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.info, fontWeight: '800', fontSize: 13.5 }}>{tr('Отложен до') + ' ' + dmy(x.hold_until)}</Text>
            {x.hold_reason ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{String(x.hold_reason)}</Text> : null}
          </View>
          <Tap disabled={busy} onPress={unhold} accessibilityRole="button" style={{ minHeight: 38, borderRadius: 19, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ color: C.info, fontWeight: '800', fontSize: 13 }}>{tr('Снять')}</Text></Tap>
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
            return (
              <View key={i} style={{ gap: 8 }}>
                {showDay ? <View style={{ alignSelf: 'center', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ color: C.muted, fontSize: 12 }}>{d}</Text></View> : null}
                <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: me ? '#dcefd0' : '#fff', borderRadius: 18, padding: 10, gap: 6 }}>
                  {me ? null : <Text style={{ color: C.info, fontSize: 12.5, fontWeight: '800' }}>{String(e.by || '')}</Text>}
                  {e.t ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{e.t}</Text> : null}
                  {e.files && e.files.length ? <Thumbs files={e.files} size={inb} gap={4} /> : null}
                  <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{hm(e.at)}</Text>
                </View>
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
      {closed || tab !== 'notes' || !draft ? null : <TaskBar ctx={ctx} draft={draft} setDraft={setDraft} onClose={() => setDraft(null)} />}
      {closed || tab !== 'notes' ? null : (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <Tap disabled={busy} onPress={() => (draft ? null : setAct('menu'))} accessibilityLabel={tr('Добавить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', opacity: draft ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={26} color={C.pine} /></Tap>
          <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
            <TextInput value={text} onChangeText={setText} multiline placeholder={draft ? tr('Что нужно сделать') : tr('Написать заметку…')} placeholderTextColor={C.muted} style={{ color: C.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
          </View>
          {text.trim()
            ? <Tap disabled={busy} onPress={send} accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
            : <Tap disabled={busy} onPress={() => setCam(true)} accessibilityLabel={tr('Сфотографировать')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={22} color="#fff" /></Tap>}
        </View>
      )}
      <Modal visible={!!act} transparent animationType="slide" onRequestClose={() => setAct(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setAct(null)}>
          <View onStartShouldSetResponder={() => true} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, gap: 10 }}>
            {act === 'menu' ? (
              <>
                <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{tr('Что сделать')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[['tasks', 'Задание', () => { setAct(null); newTask(); }], ['folders', 'Фото из галереи', () => { setAct(null); setTimeout(gallery, 250); }], ['calendar', 'Отложить на время', () => setAct('hold')], ['warn', 'Отклонить', () => setAct('reject')]].map(([ic, t, fn]) => (
                    <Tap key={t} onPress={fn} accessibilityRole="button" style={{ width: '48.5%', minHeight: 88, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <Icon3 name={ic} size={38} /><Text style={{ color: C.pine, fontWeight: '800', fontSize: 13 }}>{tr(t)}</Text>
                    </Tap>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{act === 'reject' ? tr('Отклонить клиента') : tr('Отложить клиента')}</Text>
                <Muted>{act === 'reject' ? tr('Клиент уйдёт в «Отклонены». Работник, который его ведёт, получит уведомление с вашим пояснением.') : tr('Клиент уйдёт в «Отложены». В выбранный день работник и касса получат напоминание, что срок вышел.')}</Muted>
                {act === 'hold' ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[[7, '1 неделя'], [14, '2 недели'], [30, '1 месяц'], [90, '3 месяца']].map(([n, t]) => (
                      <Tap key={n} onPress={() => setDays(n)} accessibilityRole="button" accessibilityState={{ selected: days === n }} style={{ flex: 1, minHeight: 44, borderRadius: 16, backgroundColor: days === n ? C.pine : '#f3f6f5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
                        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: days === n ? '#fff' : C.ink, fontWeight: '800', fontSize: 12.5 }}>{tr(t)}</Text>
                      </Tap>
                    ))}
                  </View>
                ) : null}
                {act === 'hold' ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('До') + ' ' + dmy(ymd(Date.now() + days * 864e5))}</Text> : null}
                <TextInput value={why} onChangeText={setWhy} multiline autoFocus placeholder={tr('Пояснение (обязательно)')} placeholderTextColor={C.muted} style={{ minHeight: 84, borderRadius: 16, backgroundColor: '#f3f6f5', paddingHorizontal: 14, paddingVertical: 10, color: C.ink, fontSize: 15, textAlignVertical: 'top' }} />
                <Tap disabled={busy} onPress={doAct} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, backgroundColor: act === 'reject' ? C.bad : C.pine, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{act === 'reject' ? tr('Отклонить') : tr('Отложить на время')}</Text>
                </Tap>
              </>
            )}
          </View>
        </Pressable>
      </Modal>
      <CameraSheet visible={cam} title={tr('Фото к заметке')} onClose={() => setCam(false)} onShot={async (uri) => { setCam(false); await sendImgs([uri]); }} />
    </View>
  );
}
