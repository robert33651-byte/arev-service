// «Директору»: работник сообщает о проблеме или присылает чертёж/решение на согласование.
// Экран устроен как чат («Նշումներ»): мои обращения справа, ответы директора слева, внизу строка ввода.
// Видит только директор. Можно приложить фото с камеры, файлы с телефона (фото, PDF) и голосовое.
// Ответы и решение директора приходят уведомлением и видны здесь в переписке.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, TextInput, Alert, Image, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase, rpc, errText } from './supabase';
import { C, Tap, Icon } from './ui';
import { openFile, openGallery, fileKind } from './FileView';
import { tr, loc } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { startVoice, stopVoice, uploadVoice, signedUrls, playVoice } from './tasks';

const ERR = {
  EMPTY: 'Впишите текст, запишите голос или приложите файл', FILE_NOT_FOUND: 'Файл не загрузился, попробуйте ещё раз',
  FILE_TOO_OLD: 'Файл не загрузился, попробуйте ещё раз', TOO_MANY_FILES: 'Не больше 10 файлов за раз', NOT_FOUND: 'Обращение не найдено',
};
const eText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]); return errText(e); };
const fmt = (iso) => { const d = new Date(iso); return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const KIND = { problem: 'Проблема', approve: 'На согласование' };
const ST = {
  new: ['Отправлено директору', 'info'], seen: ['Директор посмотрел', 'info'], approved: ['Одобрено', 'ok'], rejected: ['Отклонено', 'bad'],
  changes: ['Нужны правки', 'warn'], noted: ['Директор принял к сведению', 'ok'],
};
const EV = { created: 'Отправлено', seen: 'Директор открыл', approved: 'Директор одобрил', rejected: 'Директор отклонил', changes: 'Директор просит правки', noted: 'Директор принял к сведению', resubmitted: 'Исправленное отправлено', reminder: null };
const MAX_MB = 25;

// загрузить вложения: [{type:'photo', uri} | {type:'file', uri, name, mime, size}] → [{path, name, kind}]
async function uploadAll(items, uid) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.type === 'photo') {
      const r = await uploadPhoto(it.uri, uid, 'appeal');
      out.push({ path: r.path, name: tr('Фото'), kind: 'photo' });
    } else {
      const ext = (String(it.name || '').match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0].toLowerCase();
      const path = uid + '/appeal-' + Date.now() + '-' + i + ext;
      const b64 = await FileSystem.readAsStringAsync(it.uri, { encoding: FileSystem.EncodingType.Base64 });
      const { error } = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: it.mime || 'application/octet-stream', upsert: false });
      if (error) throw error;
      out.push({ path, name: it.name || tr('Файл'), kind: /^image\//.test(it.mime || '') ? 'photo' : 'file' });
    }
  }
  return out;
}

const MAXF = 10;
const OPEN_ST = ['new', 'seen', 'changes'];
const dm = (iso) => { const d = new Date(iso); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
const hm = (iso) => { const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const bub = (mine) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: mine ? '#dcefd0' : '#fff', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, gap: 4 });
const pill = { alignSelf: 'center', color: C.muted, fontSize: 12.5, backgroundColor: 'rgba(18,58,51,0.09)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12, overflow: 'hidden', textAlign: 'center' };
const round = { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' };
const ST_COL = { info: C.warn, ok: C.ok, bad: C.bad, warn: C.warn };

export default function AppealsScreen({ ctx }) {
  const { uid } = ctx;
  const [rows, setRows] = useState(null);     // обращения, старые сверху
  const [logs, setLogs] = useState({});       // id обращения → строки переписки
  const [urls, setUrls] = useState({});
  const [kind, setKind] = useState('problem');
  const [reply, setReply] = useState(null);   // обращение, в которое отвечаем; null — новое обращение
  const [text, setText] = useState('');
  const [items, setItems] = useState([]);
  const [rec, setRec] = useState(false);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(null);
  const feed = useRef(null);
  const refresh = useCallback(async () => {
    const r = await supabase.from('appeals').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(40);
    const A = (r.error ? [] : r.data || []).slice().reverse();
    setRows(A);
    if (!A.length) { setLogs({}); return; }
    const l = await supabase.from('appeal_log').select('id,appeal_id,at,actor_role,kind,code,body,path').in('appeal_id', A.map((x) => x.id)).order('at').order('id');
    const by = {};
    (l.error ? [] : l.data || []).forEach((m) => { (by[m.appeal_id] = by[m.appeal_id] || []).push(m); });
    setLogs(by);
    try { setUrls(await signedUrls((l.data || []).map((m) => m.path).filter(Boolean))); } catch (e) {}
  }, [uid]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 20000); return () => clearInterval(t); }, [refresh]);
  const fail = (e) => Alert.alert(tr('Не получилось'), eText(e));
  const submit = async (voicePath) => {
    const body = text.trim();
    if (!body && !items.length && !voicePath) return;
    setBusy(true);
    try {
      const files = await uploadAll(items, uid);
      if (reply) await rpc('appeal_say', { p_id: reply.id, p_body: body || null, p_voice: voicePath || null, p_files: files });
      else await rpc('appeal_create', { p_kind: kind, p_body: body || null, p_files: files, p_voice: voicePath || null, p_task: null });
      setText(''); setItems([]); setReply(null); await refresh();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const toggleRec = async () => {
    if (busy) return;
    try {
      if (!rec) { await startVoice(); setRec(true); return; }
      setRec(false); const r = await stopVoice(); if (!r || !r.uri) return;
      setBusy(true); const vp = await uploadVoice(r.uri, uid); setBusy(false);
      await submit(vp);
    } catch (e) { setRec(false); setBusy(false); Alert.alert(tr('Не получилось'), String(e && e.message) === 'MIC_DENIED' ? tr('Нет доступа к микрофону. Разрешите его в настройках телефона.') : eText(e)); }
  };
  const pick = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf', '*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      if (r.assets.some((a) => a.size && a.size > MAX_MB * 1024 * 1024)) Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ'));
      const ok = r.assets.filter((a) => !(a.size && a.size > MAX_MB * 1024 * 1024)).map((a) => ({ type: 'file', uri: a.uri, name: a.name, mime: a.mimeType, size: a.size }));
      setItems((cur) => cur.concat(ok).slice(0, MAXF));
    } catch (e) { fail(e); }
  };
  const play = async (path) => {
    if (playing) { try { playing.stop(); } catch (e) {} setPlaying(null); return; }
    if (!urls[path]) return;
    try { const stop = await playVoice(urls[path], () => setPlaying(null)); setPlaying({ stop }); } catch (e) { Alert.alert(tr('Не удалось воспроизвести')); }
  };
  // все картинки переписки одной галереей: листать и увеличивать
  const openPics = (path) => {
    const all = [];
    (rows || []).forEach((r) => (logs[r.id] || []).forEach((m) => { if (m.path && urls[m.path] && (m.kind === 'photo' || (m.kind === 'file' && fileKind(m.code || m.path) === 'image'))) all.push({ url: urls[m.path], path: m.path, by: m.actor_role === 'admin' ? tr('Директор') : '', at: m.at }); }));
    const i = all.findIndex((x) => x.path === path);
    if (i >= 0) openGallery(all, i);
  };
  const part = (m) => {
    const mine = m.actor_role === 'worker';
    if (m.kind === 'event') { const t = EV[m.code]; return t && m.code !== 'created' && m.code !== 'seen' ? <Text key={m.id} style={pill}>{tr(t)}{' · '}{hm(m.at)}</Text> : null; }
    return (
      <View key={m.id} style={bub(mine)}>
        {mine ? null : <Text style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('Директор')}</Text>}
        {m.kind === 'text' ? <Text style={{ color: C.ink, fontSize: 15 }}>{m.body}</Text>
          : m.kind === 'photo' || (m.kind === 'file' && fileKind(m.code || m.path) === 'image') ? (
            <Tap onPress={() => urls[m.path] && openPics(m.path)} accessibilityRole="imagebutton" accessibilityLabel={tr('Фото')} style={{ width: 190, height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(18,58,51,0.1)', alignItems: 'center', justifyContent: 'center' }}>
              {urls[m.path] ? <Image source={{ uri: urls[m.path] }} style={{ width: 190, height: 150 }} resizeMode="cover" /> : <Icon name="image-outline" size={26} color={C.muted} />}
            </Tap>)
          : m.kind === 'file' ? (
            <Tap onPress={() => urls[m.path] && openFile({ url: urls[m.path], name: m.code || 'file', title: m.code || tr('Файл') })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
              <Icon name="document-attach" size={20} color={C.pine} /><Text numberOfLines={1} style={{ color: C.ink, fontWeight: '700', fontSize: 14.5, flexShrink: 1 }}>{m.code || tr('Файл')}</Text>
            </Tap>)
          : m.kind === 'voice' ? (
            <Tap onPress={() => play(m.path)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
              <Icon name={playing ? 'pause-circle' : 'play-circle'} size={30} color={C.pine} /><Text style={{ color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr('Слушать')}</Text>
            </Tap>) : null}
        <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{hm(m.at)}</Text>
      </View>
    );
  };
  let lastDay = '';
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={feed} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => { try { feed.current && feed.current.scrollToEnd({ animated: false }); } catch (e) {} }}>
        {rows === null ? <ActivityIndicator color={C.pine} /> : rows.length === 0 ? <Text style={pill}>{tr('Напишите директору: о проблеме или то, что нужно согласовать. Обращение видит только директор.')}</Text> : rows.map((r) => {
          const s = ST[r.status] || [r.status, 'info'];
          const L = logs[r.id] || [];
          let skipped = false;
          const day = dm(r.created_at) === dm(new Date().toISOString()) ? tr('Сегодня') : dm(r.created_at);
          const showDay = day !== lastDay; lastDay = day;
          return (
            <View key={r.id} style={{ gap: 8 }}>
              {showDay ? <Text style={pill}>{day}</Text> : null}
              <View style={bub(true)}>
                <Text style={{ alignSelf: 'flex-start', fontSize: 11.5, fontWeight: '800', color: r.kind === 'approve' ? C.sunInk : C.pine, backgroundColor: r.kind === 'approve' ? C.sunSoft : 'rgba(18,58,51,0.1)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, overflow: 'hidden' }}>{tr(KIND[r.kind])}</Text>
                {r.body ? <Text style={{ color: C.ink, fontSize: 15 }}>{r.body}</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                  <Text style={{ color: ST_COL[s[1]] || C.muted, fontSize: 11.5, fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>{tr(s[0])}</Text>
                  <Text style={{ color: C.muted, fontSize: 11 }}>{hm(r.created_at)}</Text>
                </View>
              </View>
              {L.map((m) => { if (!skipped && m.kind === 'text' && m.actor_role === 'worker' && m.body === r.body) { skipped = true; return null; } return part(m); })}
              {OPEN_ST.includes(r.status) && L.some((m) => m.actor_role === 'admin' && m.kind !== 'event') ? (
                <Tap onPress={() => setReply(r)} accessibilityRole="button" style={{ alignSelf: 'flex-end', minHeight: 36, paddingHorizontal: 12, justifyContent: 'center' }}>
                  <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13, textDecorationLine: 'underline' }}>{tr('Ответить')}</Text>
                </Tap>) : null}
            </View>
          );
        })}
        {busy ? <ActivityIndicator color={C.pine} /> : null}
      </ScrollView>
      {items.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}>
          {items.map((it, i) => (
            <View key={i} style={{ width: 64, height: 64, borderRadius: 14, overflow: 'hidden', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              {it.type === 'photo' || /^image\//.test(it.mime || '') ? <Image source={{ uri: it.uri }} style={{ width: 64, height: 64 }} resizeMode="cover" /> : <Icon name="document-attach" size={24} color={C.pine} />}
              <Tap onPress={() => setItems(items.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={tr('Удалить')} hitSlop={8} style={{ position: 'absolute', top: 2, right: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(16,48,42,0.7)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={15} color="#fff" /></Tap>
            </View>))}
        </ScrollView>) : null}
      {reply ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 6, paddingHorizontal: 12, minHeight: 40, borderRadius: 20, backgroundColor: '#fff' }}>
          <Icon name="return-up-back" size={18} color={C.pine} />
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontSize: 13.5 }}>{tr('Ответ на')}{': '}{reply.body || tr(KIND[reply.kind])}</Text>
          <Tap onPress={() => setReply(null)} accessibilityRole="button" accessibilityLabel={tr('Отмена')} hitSlop={8}><Icon name="close-circle" size={20} color={C.muted} /></Tap>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}>
          {[['problem', tr('Проблема')], ['approve', tr('Согласование')]].map(([k, t]) => { const on = kind === k; return (
            <Tap key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.pine : '#fff' }}>
              <Text numberOfLines={1} style={{ color: on ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{t}</Text>
            </Tap>); })}
        </View>
      )}
      <View style={{ paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        {rec ? (
          <>
            <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }} accessibilityLiveRegion="polite">
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: C.bad }} />
              <Text style={{ color: C.bad, fontWeight: '800', fontSize: 15.5 }}>{tr('Идёт запись…')}</Text>
            </View>
            <Tap onPress={toggleRec} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={[round, { backgroundColor: C.pine }]}><Icon name="send" size={20} color="#fff" /></Tap>
          </>
        ) : (
          <>
            <Tap onPress={pick} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Файл с телефона')} style={[round, { backgroundColor: 'rgba(18,58,51,0.09)' }]}><Icon name="add" size={27} color={C.pine} /></Tap>
            <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
              <TextInput value={text} onChangeText={setText} onWebEnter={() => { if (!busy && text.trim()) submit(null); }} multiline maxLength={2000} placeholder={tr('Написать директору…')} placeholderTextColor={C.muted} accessibilityLabel={tr('Написать директору…')} style={{ color: C.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
            </View>
            {text.trim() || items.length ? (
              <Tap onPress={() => submit(null)} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={[round, { backgroundColor: C.pine }]}><Icon name="send" size={20} color="#fff" /></Tap>
            ) : (
              <>
                <Tap onPress={() => setCam(true)} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={{ width: 44, height: 46, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={24} color={C.pine} /></Tap>
                <Tap onPress={toggleRec} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Записать голосовое')} style={[round, { backgroundColor: C.pine }]}><Icon name="mic" size={22} color="#fff" /></Tap>
              </>
            )}
          </>
        )}
      </View>
      <CameraSheet visible={cam} title={tr('Фото')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setItems((cur) => cur.concat([{ type: 'photo', uri }]).slice(0, MAXF)); }} />
    </View>
  );
}
