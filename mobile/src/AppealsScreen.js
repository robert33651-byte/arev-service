// «Директору»: работник сообщает о проблеме или присылает чертёж/решение на согласование.
// Видит только директор. Можно приложить фото с камеры, файлы с телефона (фото, PDF) и голосовое.
// Ответы и решение директора приходят уведомлением и видны здесь в переписке.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, Alert, Image, Linking, BackHandler } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip } from './ui';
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

// вложения: фото с камеры и файлы с телефона
function Attach({ items, setItems, onCamera, disabled }) {
  const pick = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf', '*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      const big = r.assets.filter((a) => a.size && a.size > MAX_MB * 1024 * 1024);
      if (big.length) Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ'));
      const ok = r.assets.filter((a) => !(a.size && a.size > MAX_MB * 1024 * 1024)).map((a) => ({ type: 'file', uri: a.uri, name: a.name, mime: a.mimeType, size: a.size }));
      setItems([...items, ...ok].slice(0, 10));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); }
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn title={'📷 ' + tr('Сфотографировать')} kind="ghost" onPress={onCamera} disabled={disabled} />
        <Btn title={'📎 ' + tr('Файл с телефона')} kind="ghost" onPress={pick} disabled={disabled} />
      </View>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {it.type === 'photo' || /^image\//.test(it.mime || '') ? <Image source={{ uri: it.uri }} style={{ width: 54, height: 54, borderRadius: 8 }} /> : <Text style={{ fontSize: 26 }}>📄</Text>}
          <Text style={{ flex: 1, color: C.ink }} numberOfLines={1}>{it.type === 'photo' ? tr('Фото') : it.name}</Text>
          <Pressable onPress={() => setItems(items.filter((_, j) => j !== i))} hitSlop={10}><Text style={{ color: C.bad || '#b3261e', fontWeight: '700' }}>{tr('Удалить')}</Text></Pressable>
        </View>
      ))}
    </View>
  );
}

function Thread({ id, uid, status, onChanged }) {
  const [log, setLog] = useState(null);
  const [urls, setUrls] = useState({});
  const [say, setSay] = useState('');
  const [items, setItems] = useState([]);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(null);
  const load = useCallback(async () => {
    const r = await supabase.from('appeal_log').select('at,actor_role,kind,code,body,path').eq('appeal_id', id).order('at').order('id');
    const L = r.error ? [] : r.data || [];
    setLog(L);
    try { setUrls(await signedUrls(L.map((m) => m.path).filter(Boolean))); } catch (e) {}
  }, [id]);
  useEffect(() => { load(); }, [load]);
  const send = async () => {
    if (!say.trim() && !items.length) return;
    setBusy(true);
    try {
      const files = await uploadAll(items, uid);
      await rpc('appeal_say', { p_id: id, p_body: say.trim() || null, p_voice: null, p_files: files });
      setSay(''); setItems([]); await load(); onChanged && onChanged();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  const play = async (path) => {
    if (playing) { try { playing.stop(); } catch (e) {} setPlaying(null); return; }
    if (!urls[path]) return;
    try { const stop = await playVoice(urls[path], () => setPlaying(null)); setPlaying({ stop }); } catch (e) { Alert.alert(tr('Не удалось воспроизвести')); }
  };
  return (
    <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, gap: 8 }}>
      {log === null ? <Muted>{tr('Загрузка…')}</Muted> : log.filter((m) => !(m.kind === 'event' && EV[m.code] === null)).map((m, i) => (
        <View key={i} style={{ gap: 4 }}>
          <Muted style={{ fontSize: 11 }}>{fmt(m.at)} · {m.actor_role === 'admin' ? tr('Директор') : m.actor_role === 'worker' ? tr('Вы') : tr('Система')}</Muted>
          {m.kind === 'text' ? <T>{m.body}</T>
            : m.kind === 'photo' && urls[m.path] ? <Pressable onPress={() => Linking.openURL(urls[m.path])}><Image source={{ uri: urls[m.path] }} style={{ width: '100%', height: 200, borderRadius: 12 }} resizeMode="cover" /></Pressable>
            : m.kind === 'file' ? <Btn title={'📄 ' + (m.code || tr('Файл'))} kind="ghost" onPress={() => urls[m.path] && Linking.openURL(urls[m.path])} />
            : m.kind === 'voice' ? <Btn title={(playing ? '⏸ ' : '▶ ') + tr('Слушать')} kind="ghost" onPress={() => play(m.path)} />
            : <T style={{ color: C.muted }}>{tr(EV[m.code] || m.code || '')}</T>}
        </View>
      ))}
      <Field label={status === 'changes' ? tr('Что исправили (и приложите новый файл)') : tr('Ваше сообщение')} value={say} onChangeText={setSay} maxLength={1000} multiline />
      <Attach items={items} setItems={setItems} onCamera={() => setCam(true)} disabled={busy} />
      <Btn title={tr('Отправить')} onPress={send} busy={busy} />
      <CameraSheet visible={cam} title={tr('Фото')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setItems([...items, { type: 'photo', uri }].slice(0, 10)); }} />
    </View>
  );
}

export default function AppealsScreen({ ctx }) {
  const { uid, st } = ctx;
  const [rows, setRows] = useState(null);
  const [kind, setKind] = useState('problem');
  const [body, setBody] = useState('');
  const [items, setItems] = useState([]);
  const [task, setTask] = useState(null);
  const [rec, setRec] = useState(false);
  const [voiceUri, setVoiceUri] = useState(null);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { if (open) { setOpen(null); return true; } return false; });
    return () => h.remove();
  }, [open]);
  const refresh = useCallback(async () => {
    const r = await supabase.from('appeals').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(50);
    setRows(r.error ? [] : r.data || []);
  }, [uid]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 30000); return () => clearInterval(t); }, [refresh]);
  const myTasks = (st.tasks || []).filter((t) => t.status === 'new').slice(0, 6);
  const toggleRec = async () => {
    try {
      if (!rec) { await startVoice(); setVoiceUri(null); setRec(true); return; }
      setRec(false); const r = await stopVoice(); if (r && r.uri) setVoiceUri(r.uri);
    } catch (e) { setRec(false); Alert.alert(tr('Не получилось'), String(e && e.message) === 'MIC_DENIED' ? tr('Нет доступа к микрофону. Разрешите его в настройках телефона.') : eText(e)); }
  };
  const send = async () => {
    if (rec) return Alert.alert(tr('Идёт запись…'), tr('Сначала остановите запись'));
    if (!body.trim() && !items.length && !voiceUri) return Alert.alert(tr('Пусто'), tr(ERR.EMPTY));
    setBusy(true);
    try {
      const files = await uploadAll(items, uid);
      const vp = voiceUri ? await uploadVoice(voiceUri, uid) : null;
      await rpc('appeal_create', { p_kind: kind, p_body: body.trim() || null, p_files: files, p_voice: vp, p_task: task });
      setBody(''); setItems([]); setVoiceUri(null); setTask(null); await refresh();
      Alert.alert(tr('Отправлено директору'), tr('Ответ придёт уведомлением.'));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  const seg = (v, t) => {
    const on = kind === v;
    return (
      <Pressable key={v} onPress={() => setKind(v)} style={{ flex: 1, minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, alignItems: 'center', borderColor: on ? C.pine : C.glassLine, backgroundColor: on ? C.pine : C.surface }}>
        <Text style={{ color: on ? C.pineInk : C.ink, fontWeight: '700' }}>{t}</Text>
      </Pressable>
    );
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <Card>
        <H2>{tr('Новое обращение')}</H2>
        <View style={{ flexDirection: 'row', gap: 8 }}>{seg('problem', '⚠️ ' + tr('Проблема'))}{seg('approve', '📐 ' + tr('На согласование'))}</View>
        <Muted>{kind === 'approve' ? tr('Чертёж или решение, которое директор должен одобрить. Приложите фото или файл.') : tr('Расскажите, что случилось. Директор увидит и ответит.')}</Muted>
        <Field label={tr('Текст')} value={body} onChangeText={setBody} maxLength={2000} multiline />
        <Btn title={rec ? '⏹ ' + tr('Остановить запись') : voiceUri ? '🎤 ' + tr('Записать заново') : '🎤 ' + tr('Записать голосовое')} kind={rec ? 'danger' : 'ghost'} onPress={toggleRec} disabled={busy} />
        {voiceUri && !rec ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: C.ok || '#2c8a57', fontWeight: '700' }}>✓ {tr('Голосовое записано')}</Text>
            <Pressable onPress={() => setVoiceUri(null)} hitSlop={10}><Text style={{ color: C.bad || '#b3261e', fontWeight: '700' }}>{tr('Удалить')}</Text></Pressable>
          </View>
        ) : null}
        <Attach items={items} setItems={setItems} onCamera={() => setCam(true)} disabled={busy} />
        {myTasks.length ? (
          <>
            <Label>{tr('К задаче (по желанию)')}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {myTasks.map((t) => {
                const on = task === t.id;
                return (
                  <Pressable key={t.id} onPress={() => setTask(on ? null : t.id)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: on ? C.pine : C.line, backgroundColor: on ? C.pine : C.surface, maxWidth: '100%' }}>
                    <Text numberOfLines={1} style={{ color: on ? C.pineInk : C.ink, fontWeight: '600' }}>{t.title}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        <Btn title={tr('Отправить директору')} onPress={send} busy={busy} big />
        <Muted>{tr('Обращение видит только директор.')}</Muted>
      </Card>
      <H2>{tr('Мои обращения')}</H2>
      {rows === null ? <Muted>{tr('Загрузка…')}</Muted> : rows.length === 0 ? <Muted>{tr('Обращений пока нет.')}</Muted> : rows.map((r) => {
        const s = ST[r.status] || [r.status, 'note'];
        return (
          <Card key={r.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: C.ink }}>{tr(KIND[r.kind])}</Text>
              <Chip kind={s[1]}>{tr(s[0])}</Chip>
            </View>
            {r.body ? <T numberOfLines={open === r.id ? undefined : 3}>{r.body}</T> : null}
            <Muted>{fmt(r.created_at)}</Muted>
            <Btn title={open === r.id ? tr('Скрыть') : tr('Открыть переписку')} kind="ghost" onPress={() => setOpen(open === r.id ? null : r.id)} />
            {open === r.id ? <Thread id={r.id} uid={uid} status={r.status} onChanged={refresh} /> : null}
          </Card>
        );
      })}
      <CameraSheet visible={cam} title={tr('Фото')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setItems([...items, { type: 'photo', uri }].slice(0, 10)); }} />
    </ScrollView>
  );
}
