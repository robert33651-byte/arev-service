// «Замер»: работник отправляет замер объекта (клиент, место, фото, оборудование, цена) → кассир → банк →
// работник подтверждает цену и оборудование → заявка становится объектом и ожидаемой суммой.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, Text, TextInput, RefreshControl, Alert, Image, Linking, Modal, Pressable } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';
import { decode } from 'base64-arraybuffer';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip, Tap, Icon, flash, s as US } from './ui';
import { Icon3 } from './icons3';
import { openFile as openDoc } from './FileView';
import { Thumbs } from './Thumbs';
const I3MAP = { camera: 'camera', 'camera-outline': 'camera', attach: 'doc', 'document-attach': 'doc', 'document-text': 'doc', mic: 'mic', 'mic-outline': 'mic', location: 'pin' };
import { logPhrase } from './dir/hyname';
import { tr, loc } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFix } from './device';
import { SetLoc } from './SetLoc';
import { SwipeReply } from './NotesFeed';
import { mkQuote, splitQuote, QuoteBox, ReplyStrip } from './quote';
import { MapPicker, MiniMap } from './MapPicker';
import { startTalk, stopTalk } from './talk';

const money = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏';
const fmt = (iso) => { const d = new Date(iso); return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const ST = {
  new: ['у кассира', 'info'], fix: ['кассир исправляет', 'warn'], bank: ['в банке', 'info'], confirm: ['подтвердите цену и оборудование', 'warn'],
  object: ['стала объектом', 'ok'], closed: ['не состоялась', 'note'],
};
const ERR = { NEED_STAFF: 'Выберите работника', FORBIDDEN: 'Этот клиент сейчас не у вас', CLOSED: 'Заявка уже закрыта', NEED_CLIENT: 'Впишите клиента', BAD_AMOUNT: 'Проверьте цену', NEED_NOTE: 'Напишите, что не совпадает', BAD_STAGE: 'Заявка уже на другой стадии', NEED_PRICE: 'В заявке нет цены' };
const eText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]); return errText(e); };

// подтверждение: что предлагал работник и что стоит в заявке сейчас
function ConfirmBox({ r, onDone }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const pDiff = r.price0 != null && r.price0 !== r.price, eDiff = (r.equipment0 || '') !== (r.equipment || '');
  const go = async (ok) => {
    if (!ok && !note.trim()) return Alert.alert(tr('Не совпадает'), tr('Напишите, что не совпадает'));
    setBusy(true);
    try { await rpc('lead_confirm', { p_id: r.id, p_ok: ok, p_note: note.trim() || null }); await onDone(); if (ok) Alert.alert(tr('Готово'), tr('Заявка стала объектом. Сумма появилась в ожидаемых.')); }
    catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ backgroundColor: C.sunSoft, borderRadius: 12, padding: 12, gap: 8 }}>
      <T style={{ fontWeight: '700' }}>{tr('Проверьте: это то, что вы предлагали клиенту?')}</T>
      <T>{tr('Цена')}: <Text style={{ fontWeight: '700' }}>{money(r.price)}</Text></T>
      {pDiff ? <T style={{ color: C.warn }}>{tr('Вы предлагали')}: {money(r.price0)}</T> : null}
      {r.credit && r.bank_amount ? <Muted>{tr('Банк одобрил')}: {money(r.bank_amount)}{r.bank_amount < r.price ? ' · ' + tr('остаток клиент доплатит сам') + ': ' + money(r.price - r.bank_amount) : ''}</Muted> : null}
      <T>{tr('Оборудование')}:</T>
      <T>{r.equipment || '—'}</T>
      {eDiff ? <View><T style={{ color: C.warn }}>{tr('Вы предлагали')}:</T><T style={{ color: C.warn }}>{r.equipment0 || '—'}</T></View> : null}
      <Btn title={tr('Подтверждаю')} onPress={() => go(true)} busy={busy} big />
      <Field label={tr('Если не совпадает — напишите, что именно')} value={note} onChangeText={setNote} maxLength={500} multiline />
      <Btn title={tr('Не совпадает')} kind="danger" onPress={() => go(false)} busy={busy} />
    </View>
  );
}

// передать клиента другому работнику (или вернуть в кассу): только тот, у кого клиент сейчас на руках
function PassSheet({ lead, uid, onClose, onDone }) {
  const [people, setPeople] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!lead) return;
    setPeople(null);
    supabase.rpc('place_people').then((r) => setPeople(Array.isArray(r.data) ? r.data.filter((x) => x.id !== uid) : []), () => setPeople([]));
  }, [lead && lead.id, uid]);
  const go = (to) => Alert.alert(to ? tr('Передать другому') + '?' : tr('Вернуть в кассу') + '?', (lead.client_name || '') + (to ? ' → ' + to.name : ''), [
    { text: tr('Отмена'), style: 'cancel' },
    { text: tr('Передать'), onPress: async () => {
      setBusy(true);
      try { await rpc('lead_assign', { p_id: lead.id, p_staff: to ? to.id : null }); onClose(); flash(tr('Передано')); await onDone(); }
      catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
    } },
  ]);
  return (
    <Modal visible={!!lead} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 8, maxHeight: '80%' }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Кому передать')}</Text>
          {lead ? <Muted>{lead.client_name}</Muted> : null}
          <ScrollView contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
            {people === null ? <Muted>{tr('Загрузка…')}</Muted> : people.map((x) => (
              <Tap key={x.id} disabled={busy} onPress={() => go(x)} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 16, justifyContent: 'center' }}>
                <Text style={{ color: C.ink, fontWeight: '700', fontSize: 16 }}>{x.name}</Text>
              </Tap>
            ))}
            {lead && !lead.need_meas ? <Btn kind="ghost" title={tr('Вернуть в кассу')} disabled={busy} onPress={() => go(null)} /> : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// вид работы: выбирается кнопкой, обязательное поле
export const LEAD_TYPES = ['Солнечная станция', 'Водонагреватель', 'Электроработы', 'Другое'];
const MAX_ATT = 12, MAX_MB = 25, MAX_REC_MS = 5 * 60 * 1000;
const dur = (ms) => { const x = Math.max(0, Math.round(ms / 1000)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
const fsize = (z) => (z >= 1048576 ? (z / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round((z || 0) / 1024)) + ' KB');
const extOf = (name, def) => { const m = /\.([a-z0-9]{1,5})$/i.exec(name || ''); return m ? m[1].toLowerCase() : def; };
async function upFile(uri, uid, tag, ext, mime) {
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const path = uid + '/lead-' + Date.now() + '-' + tag + '.' + ext;
  const { error } = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: mime || 'application/octet-stream', upsert: false });
  if (error) throw error;
  return path;
}
const WAVE = [6, 11, 16, 9, 14, 20, 12, 7, 15, 18, 10, 6, 13, 17, 9, 7, 12, 8, 14, 10, 6, 16, 11, 8, 13, 9];

// поле формы: подпись, красная звёздочка у обязательных, красная рамка, если не заполнено
function F({ label, req, bad, children, hint }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[US.flabel, bad && { color: C.bad }]}>{label}{req ? <Text style={{ color: C.bad, fontWeight: '800' }}> *</Text> : hint ? <Text style={{ color: C.muted, fontWeight: '400', fontSize: 12 }}>{'  ' + hint}</Text> : null}</Text>
      {children}
    </View>
  );
}
const inp = (bad, multi) => [US.inp, bad && { borderColor: C.bad, borderWidth: 2 }, multi && { minHeight: 92, textAlignVertical: 'top' }];

// обязательные данные замера — только Arev Energy; p — фото документа, t — текст
export const DOCS = [['pass', 'p', 'Паспорт или ID-карта заёмщика'], ['cert', 'p', 'Свидетельство'], ['email', 't', 'Адрес электронной почты'], ['phone1', 't', 'Телефон 1'],
  ['phone2', 't', 'Телефон 2'], ['copass', 'p', 'Паспорт или ID-карта созаёмщика'], ['hec', 't', 'Абонентский код ՀԷՑ']];
const docDone = (d) => !!(d && (d.uri || d.path || (d.v && String(d.v).trim()) || d.na || (d.no && String(d.no).trim())));

// mode: 'meas' — замер сразу; 'new' — «Նոր հայտ» (замера ещё не было); 'done' — замер по заявке lead
export const NEEDS = [['offer', 'Дать ценовое предложение'], ['meas', 'ЧПГ'], ['project', 'НХГЦ']];
export const needName = (k) => { const n = NEEDS.find((x) => x[0] === k); return n ? tr(n[1]) : ''; };
// from — объект, из ленты которого открыта новая заявка: данные клиента подставлены, их можно исправить
export default function LeadsScreen({ ctx, mode = 'meas', lead = null, from = null }) {
  const { uid } = ctx;
  const isNew = mode === 'new', isDone = mode === 'done';
  const [rows, setRows] = useState(null);
  const [firm, setFirm] = useState(isDone && lead ? lead.firm || '' : from && ['ae', 'eb'].includes(from.firm) ? from.firm : '');
  const [kind, setKind] = useState(isDone && lead ? lead.kind || 'std' : 'std');
  const [need, setNeed] = useState(null);   // что нужно по заявке: գնառաջարկ / ՉՓԳ / ՆԽԳԾ
  const [docs, setDocs] = useState({});
  const [docCam, setDocCam] = useState(null);
  const setDoc = (k, v) => setDocs((d) => ({ ...d, [k]: v }));
  const needDocs = !isNew && firm === 'ae';
  const [client, setClient] = useState(from ? String(from.client_name || from.name || '') : '');
  const [phone, setPhone] = useState(from ? String(from.phone || '') : '');
  const [address, setAddress] = useState(from ? String(from.address || '') : '');
  const [same, setSame] = useState(true);     // заявка из объекта: работа по тому же адресу или по другому
  const [type, setType] = useState('');
  const [equip, setEquip] = useState('');
  const [other, setOther] = useState('');
  const [price, setPrice] = useState('');
  const [photos, setPhotos] = useState([]);   // uri снимков (ещё не загружены)
  const [files, setFiles] = useState([]);     // {uri, name, mime, size}
  const [voices, setVoices] = useState([]);   // {uri, ms}
  const [rec, setRec] = useState(null);       // идёт запись: {ms}
  const [playing, setPlaying] = useState(-1);
  const [bad, setBad] = useState({});
  const fix0 = from && from.lat != null ? { lat: from.lat, lng: from.lng } : null;
  const [fix, setFix] = useState(fix0);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [map, setMap] = useState(null);       // null | 'gps' | 'manual'
  const [refreshing, setRefreshing] = useState(false);
  const [pass, setPass] = useState(null);     // клиент, которого передаю другому
  const snd = useRef(null);
  const refresh = useCallback(async () => {
    // свои замеры и клиенты, которых кассир или коллега передал мне
    const [r, h] = await Promise.all([
      supabase.from('leads').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(60),
      supabase.from('leads').select('*').eq('holder_id', uid).order('created_at', { ascending: false }).limit(60),
    ]);
    const seen = {};
    const list = [...(r.error ? [] : r.data || []), ...(h.error ? [] : h.data || [])].filter((x) => !seen[x.id] && (seen[x.id] = 1)).sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)));
    setRows(list.slice().sort((a, b) => (b.stage === 'confirm') - (a.stage === 'confirm')));
  }, [uid]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => () => { stopTalk().catch(() => {}); if (snd.current) snd.current.unloadAsync().catch(() => {}); }, []);
  const nAtt = photos.length + files.length + voices.length;
  const full = () => { if (nAtt >= MAX_ATT) { Alert.alert(tr('Слишком много вложений'), tr('Можно прикрепить до 12 фото, файлов и голосовых.')); return true; } return false; };
  // место само не подставляется: работник либо говорит «я сейчас на объекте», либо выбирает точку на карте — и в обоих случаях подтверждает её
  const here = async () => { setGeoBusy(true); try { const p = await getFix(); setMap({ mode: 'gps', start: p }); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setGeoBusy(false); } };
  const pickFile = async () => {
    if (full()) return;
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      const add = [];
      for (const a of r.assets.slice(0, MAX_ATT - nAtt)) {
        if (a.size && a.size > MAX_MB * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); continue; }
        add.push({ uri: a.uri, name: a.name || 'file', mime: a.mimeType, size: a.size || 0 });
      }
      if (add.length) setFiles((x) => x.concat(add));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); }
  };
  const finishRec = async (keep) => {
    const r = await stopTalk().catch(() => null);
    setRec(null);
    if (!keep || !r) return;
    if (r.ms < 1000) return Alert.alert(tr('Запись слишком короткая.'));
    setVoices((x) => x.concat([{ uri: r.uri, ms: r.ms }]));
  };
  const startRec = async () => {
    if (full()) return;
    try { setRec({ ms: 0 }); await startTalk((ms) => { setRec({ ms }); if (ms >= MAX_REC_MS) finishRec(true); }); }
    catch (e) { setRec(null); Alert.alert(tr('Не получилось'), String((e && e.message) || e).includes('MIC_DENIED') ? tr('Разрешите приложению доступ к микрофону.') : eText(e)); }
  };
  const play = async (i) => {
    try {
      if (snd.current) { await snd.current.unloadAsync().catch(() => {}); snd.current = null; }
      if (playing === i) { setPlaying(-1); return; }
      const { sound } = await Audio.Sound.createAsync({ uri: voices[i].uri }, { shouldPlay: true });
      snd.current = sound; setPlaying(i);
      sound.setOnPlaybackStatusUpdate((s) => { if (s && s.didJustFinish) { setPlaying(-1); sound.unloadAsync().catch(() => {}); if (snd.current === sound) snd.current = null; } });
    } catch (e) { setPlaying(-1); }
  };
  const pr = parseInt(String(price).replace(/\D/g, ''), 10) || 0;
  const send = () => {
    if (rec) return Alert.alert(tr('Голосовое'), tr('Сначала закончите запись голосового.'));
    const b = {};
    if (!isDone) {
      if (!firm) b.firm = 1;
      if (!client.trim()) b.client = 1;
      if (phone.replace(/\D/g, '').length < 8) b.phone = 1;
      if (!address.trim()) b.address = 1;
    }
    if (from && !other.trim()) b.work = 1;
    if (!isNew) {
      if (!(pr > 0)) b.price = 1;
    }
    setBad(b);
    const N = { firm: 'фирма', client: 'имя', phone: 'номер телефона', address: 'адрес', type: 'вид', price: 'стоимость', work: 'какая работа' };
    if (Object.keys(b).length) return Alert.alert(tr('Заполните обязательные поля'), Object.keys(b).map((k) => tr(N[k])).join(', '));
    // документы клиента при замере не обязательны (решение 24.12): что не приложено, остаётся «не хватает» в карточке клиента
    const cname = isDone ? lead.client_name : client.trim();
    if (isNew) return Alert.alert(tr('Сохранить заявку?'), cname + '\n' + (firm === 'eb' ? 'EnergoBuild' : 'Solar Technologies') + (kind === 'hh' ? ' · ' + tr('Авторский надзор') : ''), [
      { text: tr('Нет'), style: 'cancel' },
      { text: tr('Сохранить'), onPress: async () => {
        setBusy(true);
        try {
          const up = [];
          for (const u of photos) up.push({ path: (await uploadPhoto(u, uid, 'lead')).path });
          let n = 0;
          for (const f of files) up.push({ path: await upFile(f.uri, uid, 'f' + (n++), extOf(f.name, 'bin'), f.mime), name: f.name });
          for (const v of voices) up.push({ path: await upFile(v.uri, uid, 'v' + (n++), 'm4a', 'audio/mp4'), name: tr('Голосовое') + ' ' + dur(v.ms) + '.m4a' });
          const r = await rpc(from ? 'lead_from_place' : 'lead_new_worker', { ...(from ? { p_place: from.id } : {}), p_client: cname, p_phone: phone.trim() || null, p_address: address.trim() || null, p_lat: fix ? fix.lat : null, p_lng: fix ? fix.lng : null,
            p_note: other.trim() || null, p_firm: firm, p_kind: kind, p_need: need });
          if (up.length && r && r.id) await rpc('lead_note', { p_id: r.id, p_text: null, p_photos: up });
          flash(tr('Заявка сохранена'));
          if (from) ctx.nav('obj', { id: from.id }); else ctx.nav('clients');
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
    Alert.alert(tr('Отправить замер кассиру?'), cname + '\n' + money(pr), [
      { text: tr('Нет'), style: 'cancel' },
      { text: tr('Отправить'), onPress: async () => {
        setBusy(true);
        try {
          const up = [];
          for (const u of photos) up.push({ path: (await uploadPhoto(u, uid, 'lead')).path });
          let n = 0;
          for (const f of files) up.push({ path: await upFile(f.uri, uid, 'f' + (n++), extOf(f.name, 'bin'), f.mime), name: f.name });
          for (const v of voices) up.push({ path: await upFile(v.uri, uid, 'v' + (n++), 'm4a', 'audio/mp4'), name: tr('Голосовое') + ' ' + dur(v.ms) + '.m4a' });
          const note = [other.trim() ? tr('Другие работы') + ': ' + other.trim() : ''].filter(Boolean).join('\n') || null;
          // обязательные данные: фото загружаются, текст и «сейчас нет» идут как есть
          let dj = null;
          if (needDocs) {
            dj = {};
            for (const [k, typ] of DOCS) {
              const d = docs[k] || {};
              if (d.na) dj[k] = { na: true };
              else if (typ === 'p' && d.uri) dj[k] = { path: (await uploadPhoto(d.uri, uid, 'doc-' + k)).path };
              else if (typ === 't' && d.v && String(d.v).trim()) dj[k] = { v: String(d.v).trim() };
              else if (d.no && String(d.no).trim()) dj[k] = { no: String(d.no).trim() };
            }
          }
          if (isDone) {
            await rpc('lead_meas_worker', { p_id: lead.id, p_equipment: equip.trim() || tr('Без описания'), p_price: pr || null, p_note: note, p_photos: up.length ? up : null, p_docs: dj });
            flash(tr('Замер отправлен'));
            ctx.nav('clients');
            return;
          }
          await rpc('lead_add', { p_client: client.trim(), p_phone: phone.trim() || null, p_address: address.trim() || null, p_lat: fix ? fix.lat : null, p_lng: fix ? fix.lng : null,
            p_note: note, p_equipment: equip.trim() || null, p_price: pr || null, p_photos: up.length ? up : null, p_firm: firm, p_kind: kind, p_docs: dj });
          setClient(''); setPhone(''); setAddress(''); setType(''); setEquip(''); setOther(''); setPrice(''); setPhotos([]); setFiles([]); setVoices([]); setFix(null); setBad({}); setDocs({}); setFirm(''); setKind('std'); setNeed(null);
          await refresh();
          Alert.alert(tr('Замер отправлен'), tr('Кассир и директор уже видят его. Когда всё будет готово, вам придёт просьба подтвердить цену и оборудование.'));
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  const clr = (k) => { if (bad[k]) setBad({ ...bad, [k]: 0 }); };
  const tile = (icon, title, onPress) => (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={{ flex: 1, minHeight: 78, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(18,58,51,0.28)', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 }}>
      {I3MAP[icon] ? <Icon3 name={I3MAP[icon]} size={34} /> : <Icon name={icon} size={26} color={C.pine} />}
      <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>{title}</Text>
    </Tap>);
  const xBtn = (onPress, label, light) => (
    <Tap onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: light ? '#fff' : 'rgba(16,48,42,0.14)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="trash-outline" size={17} color={light ? C.bad : C.ink} />
    </Tap>);
  return (
    <View style={{ flex: 1 }}>
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <Card style={{ gap: 14 }}>
        <H2>{isNew ? tr('Новая заявка') : isDone ? tr('Замер сделан') : tr('Новый замер')}</H2>
        {isNew && !from ? <Muted>{tr('Клиент найден, замера ещё не было. Заявка останется у вас, пока вы не отметите замер.')}</Muted> : null}
        {from ? (
          <View style={{ gap: 8, backgroundColor: 'rgba(18,58,51,0.06)', borderRadius: 18, padding: 12 }}>
            <Text style={{ color: C.ink, fontWeight: '700', fontSize: 14 }}>{tr('Данные взяты из объекта')}{': '}{String(from.client_name || from.name || '')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[[true, 'Тот же адрес'], [false, 'Другой адрес']].map(([k, l]) => { const on = same === k; return (
                <Tap key={l} onPress={() => { if (same === k) return; setSame(k); setAddress(k ? String(from.address || '') : ''); setFix(k ? fix0 : null); clr('address'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? C.pine : '#fff', borderWidth: 1, borderColor: on ? C.pine : C.glassLine }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 14 }}>{tr(l)}</Text>
                </Tap>); })}
            </View>
          </View>) : null}
        <Muted><Text style={{ color: C.bad, fontWeight: '800' }}>* </Text>{tr('поля со звёздочкой обязательны')}</Muted>
        {isDone ? (
          <View style={{ gap: 4, backgroundColor: '#fff', borderRadius: 18, padding: 14 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{lead.client_name}</Text>
            {lead.phone || lead.address ? <Muted>{[lead.phone, lead.address].filter(Boolean).join(' · ')}</Muted> : null}
            <Muted>{lead.firm === 'eb' ? 'EnergoBuild' : lead.firm === 'ae' ? 'Solar Technologies' : tr('фирму укажет офис')}{lead.kind === 'hh' ? ' · ' + tr('Авторский надзор') : ''}</Muted>
          </View>
        ) : (
          <F label={tr('Фирма')} req bad={bad.firm}>
            <View style={[{ flexDirection: 'row', gap: 8 }, bad.firm && { borderWidth: 2, borderColor: C.bad, borderRadius: 20, padding: 6 }]}>
              {[['ae', 'Solar Technologies'], ['eb', 'EnergoBuild']].map(([k, l]) => { const on = firm === k; return (
                <Tap key={k} onPress={() => { setFirm(k); if (k !== 'eb') setKind('std'); clr('firm'); }} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.pine : '#fff', borderWidth: 1, borderColor: on ? C.pine : C.glassLine, paddingHorizontal: 6 }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: on ? '#fff' : C.ink, fontWeight: '800', fontSize: 15 }}>{l}</Text>
                </Tap>); })}
            </View>
            {firm === 'eb' ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {[['std', 'Обычный объект'], ['hh', 'Авторский надзор']].map(([k, l]) => { const on = kind === k; return (
                  <Tap key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.sun : '#fff', borderWidth: 1, borderColor: on ? C.sun : C.glassLine, paddingHorizontal: 6 }}>
                    <Text numberOfLines={2} style={{ color: on ? C.sunInk : C.ink, fontWeight: '700', fontSize: 13.5, textAlign: 'center' }}>{tr(l)}</Text>
                  </Tap>); })}
              </View>) : null}
          </F>
        )}
        {isDone ? null : (<>
        <F label={tr('Имя')} req bad={bad.client}><TextInput placeholderTextColor="#7b8d87" style={inp(bad.client)} value={client} onChangeText={(v) => { setClient(v); clr('client'); }} maxLength={120} placeholder={tr('Имя и фамилия клиента')} /></F>
        <F label={tr('Номер телефона')} req bad={bad.phone}><TextInput placeholderTextColor="#7b8d87" style={inp(bad.phone)} value={phone} onChangeText={(v) => { setPhone(v); clr('phone'); }} keyboardType="phone-pad" maxLength={40} placeholder="0xx xx xx xx" /></F>
        <F label={tr('Адрес')} req bad={bad.address}><TextInput placeholderTextColor="#7b8d87" style={inp(bad.address)} value={address} onChangeText={(v) => { setAddress(v); clr('address'); }} maxLength={300} placeholder={tr('город / село, улица, дом')} /></F>
        </>)}
        {isNew ? (
          <F label={tr('Что нужно сделать')} hint={tr('по желанию')}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {NEEDS.map(([k, l]) => { const on = need === k; return (
                <Tap key={k} onPress={() => setNeed(on ? null : k)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 48, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? C.pine : '#fff', borderWidth: 1, borderColor: on ? C.pine : C.line }}>
                  <Text numberOfLines={2} style={{ color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 13.5, textAlign: 'center' }}>{tr(l)}</Text>
                </Tap>); })}
            </View>
          </F>) : null}
        {isNew ? <F label={from ? tr('Какая работа нужна') : tr('Что хочет клиент')} req={!!from} bad={bad.work} hint={tr('по желанию')}><TextInput placeholderTextColor="#7b8d87" style={inp(bad.work, true)} value={other} onChangeText={(v) => { setOther(v); clr('work'); }} maxLength={1500} multiline /></F> : null}
        {isNew ? null : (<>
        <F label={tr('Стоимость, ֏')} req bad={bad.price}><TextInput placeholderTextColor="#7b8d87" style={[inp(bad.price), { fontSize: 21, fontWeight: '800' }]} value={price} onChangeText={(v) => { setPrice(v); clr('price'); }} keyboardType="number-pad" placeholder="0" /></F>
        {pr > 0 ? <Muted>{money(pr)}</Muted> : null}
        <F label={tr('Описание станции')} hint={tr('по желанию')}><TextInput placeholderTextColor="#7b8d87" style={inp(false, true)} value={equip} onChangeText={setEquip} maxLength={2000} multiline placeholder={tr('мощность, панели, инвертор, крыша…')} /></F>
        <F label={tr('Другие работы')} hint={tr('по желанию')}><TextInput placeholderTextColor="#7b8d87" style={inp(false, true)} value={other} onChangeText={setOther} maxLength={1500} multiline placeholder={tr('например: прокладка кабеля, замена щитка')} /></F>
        </>)}
        {isDone ? null : (
        <F label={tr('Место на карте')} hint={tr('по желанию')}>
          {fix ? (
            <View style={{ gap: 10 }}>
              <View>
                <MiniMap point={fix} />
                <View style={{ position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.ok, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 5 }}><Icon name="checkmark" size={14} color="#fff" /><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{tr('Место указано')}</Text></View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn style={{ flex: 1 }} kind="ghost" icon="location" title={tr('Изменить место')} onPress={() => setMap({ mode: 'manual', start: fix })} />
                <Btn kind="ghost" icon="trash-outline" title={tr('Убрать')} onPress={() => setFix(null)} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, opacity: geoBusy ? 0.5 : 1 }}>
                {tile('location', tr('Я сейчас на объекте'), geoBusy ? () => {} : here)}
                {tile('map', tr('Выбрать место на карте'), () => setMap({ mode: 'manual', start: null }))}
              </View>
              <Muted style={{ textAlign: 'center' }}>{tr('В обоих случаях откроется карта, и вы подтвердите место.')}</Muted>
            </View>
          )}
        </F>
        )}
        {needDocs ? <DocsBlock docs={docs} setDoc={setDoc} onCam={setDocCam} /> : null}
        {(
        <F label={isNew ? tr('Файлы: PDF, фото, голосовое') : tr('Фото, файл, голосовое')} hint={tr('по желанию')}>
          <View style={{ gap: 8 }}>
            {rec ? (
              <View style={{ gap: 6 }}>
                <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.pine, borderRadius: 26, padding: 8 }}>
                  <Tap onPress={() => finishRec(false)} accessibilityRole="button" accessibilityLabel={tr('Удалить запись')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={21} color="#fff" /></Tap>
                  <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: '#ff4d3d' }} />
                  <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{dur(rec.ms)}</Text>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24, overflow: 'hidden' }}>{WAVE.slice(0, 14).map((h, k) => <View key={k} style={{ width: 3, borderRadius: 2, height: 4 + ((h + Math.floor(rec.ms / 250) * (k % 5 + 1)) % 18), backgroundColor: '#9ee6c3' }} />)}</View>
                  <Tap onPress={() => finishRec(true)} accessibilityRole="button" accessibilityLabel={tr('Закончить и прикрепить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" size={24} color="#fff" /></Tap>
                </View>
                <Muted style={{ textAlign: 'center' }}>{tr('Идёт запись… говорите, потом нажмите зелёную кнопку.')}</Muted>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {tile('camera', tr('Сфотографировать'), () => { if (!full()) setCam(true); })}
                {tile('attach', tr('Файл'), pickFile)}
                {tile('mic', tr('Голос'), startRec)}
              </View>
            )}
            {photos.length ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {photos.map((u, i) => (
                  <View key={u}>
                    <Image source={{ uri: u }} style={{ width: 92, height: 92, borderRadius: 16 }} accessibilityLabel={tr('Фото') + ' ' + (i + 1)} />
                    <Tap onPress={() => setPhotos(photos.filter((_, j) => j !== i))} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('Убрать фото')} style={{ position: 'absolute', right: 5, top: 5, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(16,48,42,0.74)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={16} color="#fff" /></Tap>
                  </View>))}
              </View>) : null}
            {voices.map((v, i) => (
              <View key={v.uri} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#dcf5e6', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 10 }}>
                <Tap onPress={() => play(i)} accessibilityRole="button" accessibilityLabel={playing === i ? tr('Пауза') : tr('Прослушать')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name={playing === i ? 'pause' : 'play'} size={20} color="#fff" /></Tap>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 26, overflow: 'hidden' }}>{WAVE.slice(0, 18).map((h, k) => <View key={k} style={{ width: 3, borderRadius: 2, height: h, backgroundColor: '#2f8f63' }} />)}</View>
                <Text style={{ color: '#1c5a3e', fontWeight: '800', fontSize: 12.5 }}>{dur(v.ms)}</Text>
                {xBtn(() => { if (playing === i) play(i); setVoices(voices.filter((_, j) => j !== i)); }, tr('Удалить голосовое'))}
              </View>))}
            {files.map((f, i) => (
              <View key={f.uri + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(18,58,51,0.06)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 }}>
                <Icon name="document-text" size={22} color={C.info} />
                <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: C.ink, fontWeight: '700', fontSize: 14 }}>{f.name}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{fsize(f.size)}</Text></View>
                {xBtn(() => setFiles(files.filter((_, j) => j !== i)), tr('Убрать файл'), true)}
              </View>))}
          </View>
        </F>
        )}
        <MapPicker open={!!map} gps={map && map.mode === 'gps'} start={map ? map.start : null} onClose={() => setMap(null)} onPick={(p) => setFix({ lat: p.lat, lng: p.lng, manual: true })} />
        {isNew ? null : <Muted>{tr('Замер получит кассир. После банка вам придёт просьба подтвердить цену и оборудование — только после этого заявка станет объектом.')}</Muted>}
      </Card>
      <Btn kind="ghost" icon="people" title={tr('Мои клиенты и заявки')} onPress={() => ctx.nav('clients')} />
      <PassSheet lead={pass} uid={uid} onClose={() => setPass(null)} onDone={refresh} />
      <CameraSheet visible={cam} title={tr('Фото замера')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setPhotos((x) => x.concat([uri]).slice(0, MAX_ATT)); }} />
      <CameraSheet visible={!!docCam} title={tr('Фото документа')} onClose={() => setDocCam(null)} onShot={(uri) => { const k = docCam; setDocCam(null); setDoc(k, { uri }); }} />
    </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
        <Btn title={isNew ? tr('Сохранить заявку') : tr('Отправить замер')} onPress={send} busy={busy} big />
      </View>
    </View>
  );
}

/* ---------- обязательные данные клиента (Arev Energy): по каждому пункту — данные или «сейчас нет» с причиной ---------- */
export function DocsBlock({ docs, setDoc, onCam, only }) {
  const list = DOCS.filter(([k]) => !only || only.includes(k));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon3 name="doc" size={34} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Документы клиента')}</Text>
          <Muted>{only ? tr('Если чего-то нет под рукой, отметьте «Сейчас нет» — догрузите позже.') : tr('Можно не прикладывать сейчас — догрузите позже в карточке клиента.')}</Muted>
        </View>
      </View>
      {list.map(([k, typ, label]) => {
        const d = docs[k] || {};
        const ok = !!(d.uri || d.path || (d.v && String(d.v).trim()) || d.na);
        const no = d.no !== undefined && !ok;
        return (
          <View key={k} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 8, borderWidth: 1.5, borderColor: ok ? '#9fd8b6' : no ? '#f2c96b' : C.glassLine }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name={ok ? 'checkmark-circle' : no ? 'time-outline' : 'ellipse-outline'} size={20} color={ok ? C.ok : no ? C.warn : C.muted} />
              <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr(label)}</Text>
            </View>
            {d.na ? <Muted>{tr('Созаёмщика нет')}</Muted> : no ? (
              <TextInput placeholderTextColor="#7b8d87" style={inp(false)} value={d.no} onChangeText={(v) => setDoc(k, { no: v })} maxLength={200} placeholder={tr('Почему нет, когда будет')} accessibilityLabel={tr('Почему нет, когда будет') + ': ' + tr(label)} />
            ) : typ === 't' ? (
              <TextInput placeholderTextColor="#7b8d87" style={inp(false)} value={d.v || ''} onChangeText={(v) => setDoc(k, { v })} maxLength={120} autoCapitalize="none"
                keyboardType={k === 'email' ? 'email-address' : k === 'hec' || k.startsWith('phone') ? 'phone-pad' : 'default'} placeholder={tr(label)} accessibilityLabel={tr(label)} />
            ) : d.uri ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Image source={{ uri: d.uri }} style={{ width: 72, height: 72, borderRadius: 14 }} accessibilityLabel={tr(label)} />
                <Btn style={{ flex: 1 }} kind="ghost" icon="camera" title={tr('Переснять')} onPress={() => onCam(k)} />
              </View>
            ) : <Btn kind="dark" icon="camera" title={tr('Сфотографировать')} onPress={() => onCam(k)} />}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ok || no ? <Tap onPress={() => setDoc(k, {})} accessibilityRole="button" style={DS.sm}><Text style={DS.smT}>{tr('Сбросить')}</Text></Tap>
                : <Tap onPress={() => setDoc(k, { no: '' })} accessibilityRole="button" style={DS.sm}><Text style={DS.smT}>{tr('Сейчас нет')}</Text></Tap>}
              {k === 'copass' && !ok && !no ? <Tap onPress={() => setDoc(k, { na: true })} accessibilityRole="button" style={DS.sm}><Text style={DS.smT}>{tr('Созаёмщика нет')}</Text></Tap> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
const DS = { sm: { minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: 'rgba(18,58,51,0.08)' }, smT: { color: C.ink, fontWeight: '700', fontSize: 13.5 } };

// чего не хватает по заявке (та же логика, что в базе)
export const docsMissing = (r) => (r && r.firm === 'ae' && !r.need_meas && r.touched_at ? DOCS.filter(([k]) => { const d = (r.docs || {})[k] || {}; return !(d.path || d.v || d.na); }) : []);

// догрузить недостающее
function DocFillSheet({ lead, uid, onClose, onDone }) {
  const [docs, setDocs] = useState({});
  const [cam, setCam] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDocs({}); }, [lead && lead.id]);
  const miss = lead ? docsMissing(lead).map((m) => m[0]) : [];
  const save = async () => {
    const todo = DOCS.filter(([k]) => miss.includes(k) && docDone(docs[k]));
    if (!todo.length) return Alert.alert(tr('Документы клиента'), tr('Заполните хотя бы один пункт'));
    setBusy(true);
    try {
      for (const [k, typ] of todo) {
        const d = docs[k];
        const a = { p_id: lead.id, p_key: k };
        if (d.na) a.p_na = true;
        else if (typ === 'p' && d.uri) a.p_path = (await uploadPhoto(d.uri, uid, 'doc-' + k)).path;
        else if (typ === 't' && d.v && String(d.v).trim()) a.p_value = String(d.v).trim();
        else if (d.no && String(d.no).trim()) a.p_no = String(d.no).trim();
        else continue;
        await rpc('lead_doc_set', a);
      }
      onClose(); flash(tr('Сохранено')); await onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!lead} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, maxHeight: '92%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            {lead ? <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{lead.client_name}</Text> : null}
            <DocsBlock docs={docs} setDoc={(k, v) => setDocs((x) => ({ ...x, [k]: v }))} onCam={setCam} only={miss} />
            <Btn big title={tr('Сохранить')} onPress={save} busy={busy} />
          </ScrollView>
        </Pressable>
      </Pressable>
      <CameraSheet visible={!!cam} title={tr('Фото документа')} onClose={() => setCam(null)} onShot={(uri) => { const k = cam; setCam(null); setDocs((x) => ({ ...x, [k]: { uri } })); }} />
    </Modal>
  );
}

/* ---------- «Հաճախորդներ»: клиенты, которых передали мне, мои заявки и то, что ждёт офис ---------- */
// Клиент не становится объектом: «Մերժում» (причина) или «Երկարաձգել» (срок и причина)
const HOLD_FOR = [[7, '1 неделя'], [14, '2 недели'], [30, '1 месяц'], [90, '3 месяца']];
function EndSheet({ end, onClose, onDone }) {
  const [days, setDays] = useState(14);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const lead = end && end.lead, hold = end && end.mode === 'hold';
  useEffect(() => { if (end) { setDays(14); setWhy(hold && lead.hold_reason ? lead.hold_reason : ''); } }, [end]);
  if (!end) return null;
  const until = new Date(Date.now() + days * 864e5), iso = until.getFullYear() + '-' + String(until.getMonth() + 1).padStart(2, '0') + '-' + String(until.getDate()).padStart(2, '0');
  const go = async (clear) => {
    if (busy) return;
    if (!clear && !why.trim()) return Alert.alert(tr('Причина'), tr('Напишите причину'));
    setBusy(true);
    try {
      if (hold) await rpc('lead_hold', { p_id: lead.id, p_until: clear ? null : iso, p_reason: clear ? null : why.trim() });
      else await rpc('lead_reject', { p_id: lead.id, p_reason: why.trim() });
      onClose(); flash(tr(clear ? 'Отсрочка снята' : hold ? 'Заявка отложена' : 'Заявка отклонена')); onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10 }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{hold ? tr('Отложить заявку') : tr('Отказ по заявке')}</Text>
          <Muted>{lead.client_name}</Muted>
          {hold ? (<>
            <Muted>{tr('На сколько')}</Muted>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {HOLD_FOR.map(([d, l]) => (
                <Tap key={d} onPress={() => setDays(d)} accessibilityRole="button" accessibilityState={{ selected: days === d }} style={{ flexGrow: 1, minHeight: 46, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: days === d ? C.pine : '#fff' }}>
                  <Text style={{ color: days === d ? '#fff' : C.ink, fontWeight: '700', fontSize: 14 }}>{tr(l)}</Text>
                </Tap>))}
            </View>
            <Muted>{tr('Отложена до')}{' '}{String(until.getDate()).padStart(2, '0') + '.' + String(until.getMonth() + 1).padStart(2, '0') + '.' + until.getFullYear()}{'. '}{tr('До этого дня напоминаний не будет.')}</Muted>
          </>) : <Muted>{tr('Заявка закроется. Причину увидят директор и кассир.')}</Muted>}
          <View style={{ minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}>
            <TextInput value={why} onChangeText={setWhy} placeholder={tr('Причина')} placeholderTextColor={C.muted} maxLength={280} multiline accessibilityLabel={tr('Причина')} style={{ color: C.ink, fontSize: 16, paddingVertical: 10 }} />
          </View>
          <Btn big kind={hold ? 'primary' : 'danger'} title={hold ? tr('Отложить') : tr('Отказ')} onPress={() => go(false)} busy={busy} disabled={!why.trim()} />
          {hold && lead.hold_until ? <Btn kind="ghost" title={tr('Снять отсрочку')} onPress={() => go(true)} /> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Файлы заявки (от работника, кассира, директора): фото открываются на весь экран, остальные — во внешней программе
const IMG_RE = /\.(jpe?g|png|webp|gif|heic)$/i;
function LeadFiles({ r, startOpen }) {
  const F = (Array.isArray(r.photos) ? r.photos : []).filter((f) => f && f.path);
  const [open, setOpen] = useState(!!startOpen);
  if (!F.length) return null;
  if (startOpen) return <Thumbs files={F} size={100} />;   // вкладка «Ֆայլեր»: сразу сетка миниатюр
  return (
    <View style={{ gap: 8 }}>
      <Tap onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ minHeight: 46, borderRadius: 18, backgroundColor: 'rgba(18,58,51,0.06)', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="attach" size={20} color={C.pine} />
        <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr('Прикреплено файлов')}</Text>
        <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{F.length}</Text></View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
      </Tap>
      {open ? <Thumbs files={F} /> : null}
    </View>
  );
}

// Чат заявки: сообщения директора, кассира и работника вперемежку с событиями (кто передал, отложил, отказал)
function LeadChat({ r, uid, open, onToggle, msg, setMsg, busy, onSend, page, onReply }) {
  const L = (Array.isArray(r.log) ? r.log : []).slice().sort((a, b) => new Date(a.at) - new Date(b.at));
  const n = L.filter((e) => e.msg).length, live = r.stage !== 'closed' && r.stage !== 'object';
  const tm = (v) => { const d = new Date(v); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  if (page) {
    return (
      <View style={{ gap: 6 }}>
        {L.length ? L.slice(-80).map((e, i) => {
          if (!e.msg) return <View key={i} style={{ alignSelf: 'center', maxWidth: '94%', backgroundColor: 'rgba(18,58,51,0.09)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 }}><Text style={{ textAlign: 'center', color: C.ink, fontSize: 12.5, fontWeight: '600' }}>{logPhrase(e.text, e.by) || (e.text + ' · ' + e.by)}{' · '}{tm(e.at)}</Text></View>;
          const me = e.uid === uid, nf = Array.isArray(e.files) ? e.files.length : 0;
          const raw = String(e.body || e.text || '').replace(/^\s*📎\s*[×x]?\s*\d*\s*/u, ''), tq = splitQuote(raw);
          return (
            <SwipeReply key={i} onReply={onReply && live ? () => onReply({ by: me ? tr('Вы') : e.by, text: tq.text || (nf ? tr('Файл') : '') }) : null}>
            <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: me ? '#dcefd0' : '#fff', borderRadius: 18, padding: 10, gap: 3 }}>
              {me ? null : <Text style={{ color: C.info, fontWeight: '800', fontSize: 12.5 }}>{e.by}</Text>}
              {tq.q ? <QuoteBox q={tq.q} /> : null}
              {tq.text ? <Text style={{ color: C.ink, fontSize: 15 }}>{tq.text}</Text> : null}
              {nf ? (e.files[0] && e.files[0].path ? <Thumbs files={e.files.map((f) => ({ ...f, by: e.by, at: e.at }))} size={76} gap={6} /> : <Text style={{ color: C.pine, fontWeight: '700', fontSize: 13.5 }}>{tr('Файлов')}{': '}{nf}</Text>) : null}
              <Text style={{ color: C.muted, fontSize: 11, alignSelf: 'flex-end' }}>{tm(e.at)}</Text>
            </View>
            </SwipeReply>);
        }) : <Muted style={{ textAlign: 'center' }}>{tr('Записей пока нет.')}</Muted>}
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Tap onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ minHeight: 46, borderRadius: 18, backgroundColor: 'rgba(18,58,51,0.06)', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="chatbubbles-outline" size={20} color={C.pine} />
        <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr('Заметки и история')}</Text>
        {n ? <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12.5 }}>{n}</Text></View> : null}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
      </Tap>
      {open ? (
        <View style={{ gap: 6 }}>
          {L.length ? L.slice(-20).map((e, i) => {
            if (!e.msg) return <Text key={i} style={{ alignSelf: 'center', textAlign: 'center', color: C.muted, fontSize: 12.5, maxWidth: '94%' }}>{logPhrase(e.text, e.by) || (e.text + ' · ' + e.by)}{' · '}{tm(e.at)}</Text>;
            const me = e.uid === uid, nf = Array.isArray(e.files) ? e.files.length : 0;
            return (
              <View key={i} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: me ? '#dcf5e6' : '#fff', borderRadius: 18, borderBottomRightRadius: me ? 6 : 18, borderBottomLeftRadius: me ? 18 : 6, paddingHorizontal: 12, paddingVertical: 8, borderWidth: me ? 0 : 1, borderColor: C.line }}>
                <Text style={{ color: C.muted, fontSize: 12 }}>{e.by}</Text>
                {e.body ? <Text style={{ color: C.ink, fontSize: 15 }}>{e.body}</Text> : null}
                {nf ? (e.files[0] && e.files[0].path ? <Thumbs files={e.files.map((f) => ({ ...f, by: e.by, at: e.at }))} size={76} gap={6} /> : <Text style={{ color: C.pine, fontWeight: '700', fontSize: 13.5 }}>{tr('Файлов')}{': '}{nf}</Text>) : null}
                <Text style={{ color: C.muted, fontSize: 11.5, alignSelf: 'flex-end' }}>{tm(e.at)}</Text>
              </View>);
          }) : <Muted>{tr('Записей пока нет.')}</Muted>}
          {live ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
              <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, justifyContent: 'center' }}>
                <TextInput value={msg} onChangeText={setMsg} placeholder={tr('Написать заметку…')} placeholderTextColor={C.muted} maxLength={1000} multiline accessibilityLabel={tr('Заметка')} style={{ color: C.ink, fontSize: 15, paddingVertical: 8 }} />
              </View>
              <Tap onPress={onSend} disabled={busy || !msg.trim()} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: msg.trim() ? C.pine : 'rgba(18,58,51,0.15)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="arrow-up" size={22} color="#fff" />
              </Tap>
            </View>) : null}
        </View>) : null}
    </View>
  );
}

export function ClientsScreen({ ctx, only, onBack }) {
  const { uid, nav } = ctx;
  const [plus, setPlus] = useState(false);
  const feed = useRef(null);
  const [rows, setRows] = useState(null);
  const [pass, setPass] = useState(null);
  const [fill, setFill] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [arch, setArch] = useState(false);
  const [end, setEnd] = useState(null);           // { lead, mode: 'hold' | 'reject' }
  const [chat, setChat] = useState(null);         // заявка с открытым чатом
  const [guest, setGuest] = useState(null);       // чужой клиент: карточка без цен (lead_view)
  const [ltab, setLtab] = useState('notes');      // notes | tasks | files
  const [msg, setMsg] = useState('');
  const [msgBusy, setMsgBusy] = useState(false);
  const [rq, setRq] = useState(null);             // сообщение, на которое отвечаем: { by, text }
  const qp = () => (rq ? mkQuote(rq.by, rq.text) : '');
  const sendMsg = async (r) => {
    const t = msg.trim(); if (!t || msgBusy) return;
    setMsgBusy(true);
    try { await rpc('lead_note', { p_id: r.id, p_text: qp() + t, p_photos: null }); setMsg(''); setRq(null); await refresh(); }
    catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setMsgBusy(false); }
  };
  const [addCam, setAddCam] = useState(null);     // заявка, к которой сейчас добавляют фото
  const [addBusy, setAddBusy] = useState(null);
  // добавить фото или файлы к уже сохранённой заявке (автор или тот, у кого она сейчас)
  const addFiles = async (r, items) => {
    if (!items.length) return;
    setAddBusy(r.id);
    try {
      const up = []; let n = 0;
      for (const it of items) up.push(it.photo ? { path: (await uploadPhoto(it.uri, uid, 'lead')).path } : { path: await upFile(it.uri, uid, 'f' + (n++), extOf(it.name, 'bin'), it.mime), name: it.name });
      await rpc('lead_note', { p_id: r.id, p_text: qp() || null, p_photos: up }); setRq(null);
      flash(tr('Добавлено к заявке') + ': ' + up.length); await refresh();
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setAddBusy(null); }
  };
  const addPick = async (r) => {
    try {
      const d = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (d.canceled || !d.assets) return;
      const ok = d.assets.slice(0, 8).filter((a) => !(a.size && a.size > 25 * 1024 * 1024));
      if (ok.length < d.assets.length) Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ'));
      await addFiles(r, ok.map((a) => (/^image\//.test(a.mimeType || '') ? { photo: true, uri: a.uri } : { uri: a.uri, name: a.name, mime: a.mimeType })));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); }
  };
  const refresh = useCallback(async () => {
    const q = (col) => supabase.from('leads').select('*').eq(col, uid).order('created_at', { ascending: false }).limit(80);
    const rs = await Promise.all([q('staff_id'), q('holder_id'), q('found_by')]);
    const seen = {};
    setRows(rs.reduce((a, r) => a.concat(r.error ? [] : r.data || []), []).filter((x) => !seen[x.id] && (seen[x.id] = 1)).sort((x, y) => String(y.created_at).localeCompare(String(x.created_at))));
  }, [uid]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 30000); return () => clearInterval(t); }, [refresh]);
  const isOwn = !!only && (rows || []).some((x) => x.id === only);
  useEffect(() => {
    if (!only || rows == null || isOwn) { setGuest(null); return undefined; }
    let on = true;
    const get = () => supabase.rpc('lead_view', { p_id: only }).then((x) => { if (on && x.data && !x.data.error) setGuest(x.data); }, () => {});
    get(); const t = setInterval(get, 15000);
    return () => { on = false; clearInterval(t); };
  }, [only, rows == null, isOwn, msgBusy, addBusy]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = (rows || []).filter((r) => r.stage !== 'object' && r.stage !== 'closed');
  const given = live.filter((r) => r.holder_id === uid && r.found_by !== uid);
  const mine = live.filter((r) => r.holder_id === uid && r.found_by === uid);
  const wait = live.filter((r) => r.holder_id !== uid);
  const done = (rows || []).filter((r) => r.stage === 'object' || r.stage === 'closed');
  const card = (r) => {
    const s = ST[r.stage] || ST.new;
    const mineNow = r.holder_id === uid;
    const miss = docsMissing(r);
    return (
      <Card key={r.id}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink, flex: 1 }}>{r.client_name}</Text>
          <Chip kind={mineNow && r.need_meas ? 'warn' : s[1]}>{mineNow && r.need_meas ? tr('нужен замер') : tr(s[0])}</Chip>
        </View>
        <Muted>{r.firm === 'eb' ? 'EnergoBuild' : r.firm === 'ae' ? 'Solar Technologies' : tr('фирму укажет офис')}{r.kind === 'hh' ? ' · ' + tr('Авторский надзор') : ''}{r.need ? ' · ' + needName(r.need) : ''}{' · '}{fmt(r.created_at)}{r.price ? ' · ' + money(r.price) : ''}</Muted>
        {r.phone || r.address ? <T>{[r.phone, r.address].filter(Boolean).join(' · ')}</T> : null}
        {r.stage === 'confirm' ? <ConfirmBox r={r} onDone={refresh} /> : r.equipment ? <T>{r.equipment}</T> : r.note ? <T>{r.note}</T> : null}
        {r.added_by && mineNow ? <Muted>{tr('Передал(а)')}: {r.added_by}</Muted> : null}
        {r.stage === 'closed' && r.closed_reason ? <Muted>{r.closed_reason}</Muted> : null}
        {r.stage === 'fix' && r.fix_note ? <Muted>{tr('Вы написали')}: {r.fix_note}</Muted> : null}
        {!mineNow && r.holder_id && r.holder_name ? <Muted>{tr('Сейчас у')} {r.holder_name}</Muted> : null}
        {r.hold_until && r.stage !== 'closed' && r.stage !== 'object' ? (
          <View style={{ backgroundColor: C.sunSoft, borderRadius: 16, padding: 12, gap: 2 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 14 }}>{tr('Отложена до')}{' '}{String(r.hold_until).slice(8, 10) + '.' + String(r.hold_until).slice(5, 7) + '.' + String(r.hold_until).slice(0, 4)}</Text>
            {r.hold_reason ? <Text style={{ color: C.ink, fontSize: 13.5 }}>{r.hold_reason}</Text> : null}
          </View>) : null}
        {miss.length && r.stage !== 'closed' ? (
          <Tap onPress={() => setFill(r)} accessibilityRole="button" style={{ backgroundColor: '#fdeceb', borderRadius: 16, padding: 12, gap: 4, borderWidth: 1.5, borderColor: '#f2b8b5' }}>
            <Text style={{ color: C.bad, fontWeight: '800', fontSize: 14 }}>{tr('Не хватает')}{': '}{miss.length}</Text>
            <Text style={{ color: C.ink, fontSize: 13.5 }}>{miss.map((m) => tr(m[2])).join(', ')}</Text>
            <Text style={{ color: C.pine, fontWeight: '700', fontSize: 13.5 }}>{tr('Нажмите, чтобы добавить')}</Text>
          </Tap>
        ) : null}
        {(mineNow || r.staff_id === uid) && r.stage !== 'closed' && r.stage !== 'object' ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn style={{ flex: 1 }} kind="ghost" icon="camera" title={tr('Добавить фото')} busy={addBusy === r.id} onPress={() => setAddCam(r)} />
              <Btn style={{ flex: 1 }} kind="ghost" icon="attach" title={tr('Добавить файл')} busy={addBusy === r.id} onPress={() => addPick(r)} />
            </View>
          </View>) : null}
        <LeadFiles r={r} />
        <LeadChat r={r} uid={uid} open={chat === r.id} onToggle={() => { setChat(chat === r.id ? null : r.id); setMsg(''); }} msg={msg} setMsg={setMsg} busy={msgBusy} onSend={() => sendMsg(r)} />
        {mineNow && r.need_meas ? <Btn kind="dark" icon="checkmark-circle" title={tr('Замер сделан')} onPress={() => nav('leaddone', { lead: r })} /> : null}
        {mineNow ? <Btn icon="m:account-arrow-right" title={tr('Передать другому')} kind="ghost" onPress={() => setPass(r)} /> : null}
        {(mineNow || r.staff_id === uid) && r.stage !== 'closed' && r.stage !== 'object' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn style={{ flex: 1 }} kind="ghost" icon="time-outline" title={tr('Отложить')} onPress={() => setEnd({ lead: r, mode: 'hold' })} />
            <Btn style={{ flex: 1 }} kind="danger" icon="close-circle-outline" title={tr('Отказ')} onPress={() => setEnd({ lead: r, mode: 'reject' })} />
          </View>) : null}
        {r.lat != null ? <Btn icon="location" title={tr('Место на карте')} kind="ghost" onPress={() => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng).catch(() => {})} /> : null}
      </Card>
    );
  };
  // ---- 3.2: одна заявка (новый клиент или замер) как чат ----
  if (only) {
    const r = (rows || []).find((x) => x.id === only) || (guest && guest.id === only ? guest : null);
    const sheets = (
      <>
        <PassSheet lead={pass} uid={uid} onClose={() => setPass(null)} onDone={refresh} />
        <DocFillSheet lead={fill} uid={uid} onClose={() => setFill(null)} onDone={refresh} />
        <EndSheet end={end} onClose={() => setEnd(null)} onDone={refresh} />
        <CameraSheet visible={!!addCam} title={tr('Фото к заявке')} onClose={() => setAddCam(null)} onShot={(uri) => { const x = addCam; setAddCam(null); addFiles(x, [{ photo: true, uri }]); }} />
      </>
    );
    const ib = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
    const back = <Tap onPress={() => (onBack ? onBack() : nav('home'))} accessibilityRole="button" accessibilityLabel={tr('Назад')} style={ib}><Icon name="chevron-back" size={26} color={C.ink} /></Tap>;
    if (!r) return <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingTop: 10, paddingBottom: 6, paddingHorizontal: 4 }}>{back}<Text style={{ color: C.ink, fontWeight: '800', fontSize: 16.5 }}>{tr('Клиенты')}</Text></View><View style={{ padding: 16 }}><Muted>{rows === null ? tr('Загрузка…') : tr('Заявка не найдена.')}</Muted></View></View>;
    const mineNow = r.holder_id === uid, canEdit = (mineNow || r.staff_id === uid) && r.stage !== 'closed' && r.stage !== 'object';
    const miss = r.guest ? [] : docsMissing(r), s0 = ST[r.stage] || ST.new;
    const wait = Math.max(0, Math.floor((Date.now() - new Date(r.touched_at || r.created_at).getTime()) / 864e5));
    const kindT = r.need_meas ? tr('Замер') : r.stage === 'new' ? tr('Новый клиент') : tr(s0[0]);
    const liveL = r.stage !== 'closed' && r.stage !== 'object';
    // под «+»: файл или фото и задача — всем; передать, отложить и отказ — только у кого клиент на руках или кто его завёл
    const acts = !liveL ? [] : [
      { i3: 'folders', title: tr('Файл, фото'), onPress: () => addPick(r) },
      { i3: 'tasks', title: tr('Задача'), onPress: () => { ctx.setNewTaskLead({ id: r.id, client_name: r.client_name }); ctx.goTab('tasks'); } },
    ];
    const acts2 = !canEdit ? [] : (mineNow ? [{ icon: 'person-add', color: C.pine, title: tr('Передать другому'), sub: '', onPress: () => setPass(r) }] : [])
      .concat([{ icon: 'time', color: C.warn, title: tr('Отложить'), sub: tr('срок и причина'), onPress: () => setEnd({ lead: r, mode: 'hold' }) },
        { icon: 'close-circle', color: C.bad, title: tr('Отказ'), sub: tr('клиент не стал объектом'), onPress: () => setEnd({ lead: r, mode: 'reject' }) }]);
    const lTasks = (ctx.st.tasks || []).filter((t) => t.lead_id === r.id);
    const fromP = r.from_place ? (ctx.st.places || []).find((x) => x.id === r.from_place) : null;
    const lFiles = (Array.isArray(r.photos) ? r.photos : []).filter((f) => f && f.path);
    return (
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#fff', paddingHorizontal: 4, paddingTop: 10, paddingBottom: 6 }}>
          {back}
          <View accessible={false} style={{ width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#eef3f0', marginRight: 8 }}><Icon3 name={r.need_meas ? 'o_meas' : r.need === 'project' ? 'o_project' : 'o_newclient'} size={42} /></View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 16.5 }}>{r.client_name}</Text>
            <Text numberOfLines={1} style={{ color: C.muted, fontSize: 12.5 }}>{r.address || (r.firm === 'eb' ? 'EnergoBuild' : r.firm === 'ae' ? 'Solar Technologies' : tr('фирму укажет офис'))}</Text>
          </View>
          {r.phone ? <Tap onPress={() => Linking.openURL('tel:' + String(r.phone).replace(/[^\d+]/g, '')).catch(() => {})} accessibilityRole="button" accessibilityLabel={tr('Позвонить')} style={ib}><Icon name="call" size={22} color={C.pine} /></Tap> : null}
          {r.lat != null ? <Tap onPress={() => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng).catch(() => {})} accessibilityRole="button" accessibilityLabel={tr('Место на карте')} style={ib}><Icon name="location" size={22} color={C.pine} /></Tap> : null}
        </View>
        {canEdit && r.lat == null && r.stage !== 'object' && r.stage !== 'closed' ? <SetLoc fn="lead_set_location" args={(pt) => ({ p_id: r.id, p_lat: pt.lat, p_lng: pt.lng })} onDone={refresh} /> : null}
        <View style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{kindT}{r.need ? ' · ' + needName(r.need) : ''}{r.price ? ' · ' + money(r.price) : ''}</Text>
            <Text numberOfLines={1} style={{ color: r.hold_until ? C.info : wait >= 3 && canEdit ? C.bad : C.muted, fontSize: 12.5, fontWeight: '600' }}>
              {r.hold_until && canEdit ? tr('Отложена до') + ' ' + String(r.hold_until).slice(8, 10) + '.' + String(r.hold_until).slice(5, 7) : [liveL ? tr('ждёт') + ' ' + wait + tr(' дн.') : tr(s0[0]), mineNow ? tr('у вас') : r.holder_name || r.staff_name || '', r.found_name && r.found_name !== (r.holder_name || r.staff_name) ? tr('Привёл') + ' ' + r.found_name : ''].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {mineNow && r.need_meas ? (
            <Tap onPress={() => nav('leaddone', { lead: r })} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.sun, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 14 }}>{tr('Замер сделан')}</Text>
            </Tap>) : null}
        </View>
        <View style={{ flexDirection: 'row', gap: 6, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
          {[['notes', 'chatbubbles', tr('Заметки'), 0], ['tasks', 'clipboard', tr('Задачи'), lTasks.filter((t) => t.status === 'new').length], ['files', 'folder', tr('Файлы'), lFiles.length]].map(([k, ic, l, n]) => { const on = ltab === k; return (
            <Tap key={k} onPress={() => setLtab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l} style={{ flex: 1, minHeight: 46, borderRadius: 16, backgroundColor: on ? C.pine : 'rgba(18,58,51,0.06)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4 }}>
              <Icon name={ic} size={17} color={on ? '#fff' : C.pine} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: on ? '#fff' : C.pine, fontWeight: '700', fontSize: 12.5, flexShrink: 1 }}>{l}{n ? ' · ' + n : ''}</Text>
            </Tap>); })}
        </View>
        {ltab === 'tasks' ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }}>
            {lTasks.length ? lTasks.map((t) => (
              <Tap key={t.id} onPress={() => { ctx.setOpenTask(t.id); ctx.goTab('tasks'); }} accessibilityRole="button" accessibilityLabel={t.title} style={{ minHeight: 56, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 10, borderLeftWidth: 5, borderLeftColor: t.status === 'new' ? C.sun : C.ok, justifyContent: 'center' }}>
                <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{t.title}</Text>
              </Tap>)) : <Muted>{tr('По этому клиенту у вас задач нет')}</Muted>}
            {liveL ? <Btn kind="dark" icon="add" title={tr('Задача')} onPress={acts[1].onPress} /> : null}
          </ScrollView>
        ) : ltab === 'files' ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }}>
            {lFiles.length ? <LeadFiles r={r} startOpen /> : <Muted>{tr('Файлов и фото пока нет')}</Muted>}
            {liveL ? <Btn kind="dark" icon="add" title={tr('Файл или фото из телефона')} busy={addBusy === r.id} onPress={() => addPick(r)} /> : null}
          </ScrollView>
        ) : (<>
        <ScrollView ref={feed} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 12, flexGrow: 1, justifyContent: 'flex-end' }}
          onContentSizeChange={() => feed.current && feed.current.scrollToEnd({ animated: false })}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
          {r.stage === 'confirm' ? <ConfirmBox r={r} onDone={refresh} /> : null}
          {fromP ? (
            <Tap onPress={() => nav('obj', { id: fromP.id })} accessibilityRole="button" style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name="home" size={19} color={C.pine} />
              <Text style={{ flex: 1, color: C.ink, fontSize: 14 }}>{tr('Заявка из объекта')}{': '}<Text style={{ fontWeight: '800' }}>{String(fromP.client_name || fromP.name || '')}</Text></Text>
              <Icon name="chevron-forward" size={17} color={C.muted} />
            </Tap>) : null}
          {r.equipment || r.note ? <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 12 }}><Text style={{ color: C.ink, fontSize: 14.5 }}>{r.equipment || r.note}</Text></View> : null}
          {r.hold_until && canEdit && r.hold_reason ? <View style={{ backgroundColor: C.sunSoft, borderRadius: 16, padding: 12 }}><Text style={{ color: C.ink, fontSize: 13.5 }}>{r.hold_reason}</Text></View> : null}
          {miss.length && r.stage !== 'closed' ? (
            <Tap onPress={() => setFill(r)} accessibilityRole="button" style={{ backgroundColor: '#fdeceb', borderRadius: 16, padding: 12, gap: 4, borderWidth: 1.5, borderColor: '#f2b8b5' }}>
              <Text style={{ color: C.bad, fontWeight: '800', fontSize: 14 }}>{tr('Не хватает')}{': '}{miss.length}</Text>
              <Text style={{ color: C.ink, fontSize: 13.5 }}>{miss.map((m) => tr(m[2])).join(', ')}</Text>
              <Text style={{ color: C.pine, fontWeight: '700', fontSize: 13.5 }}>{tr('Нажмите, чтобы добавить')}</Text>
            </Tap>) : null}
          <LeadChat page r={r} uid={uid} onReply={setRq} />
        </ScrollView>
        {rq && r.stage !== 'closed' && r.stage !== 'object' ? <ReplyStrip by={rq.by} text={rq.text} onClose={() => setRq(null)} /> : null}
        {r.stage !== 'closed' && r.stage !== 'object' ? (
          <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10, backgroundColor: 'rgba(255,255,255,0.7)', flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            {acts.length ? <Tap onPress={() => setPlus(true)} accessibilityRole="button" accessibilityLabel={tr('Добавить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(18,58,51,0.09)', alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={27} color={C.pine} /></Tap> : null}
            <View style={{ flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 14 }}>
              <TextInput value={msg} onChangeText={setMsg} placeholder={tr('Написать заметку…')} placeholderTextColor={C.muted} maxLength={1000} multiline accessibilityLabel={tr('Заметка')} style={{ color: C.ink, fontSize: 15.5, maxHeight: 110, paddingVertical: 8 }} />
            </View>
            <Tap onPress={() => sendMsg(r)} disabled={msgBusy || !msg.trim()} accessibilityRole="button" accessibilityLabel={tr('Отправить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: msg.trim() ? C.pine : 'rgba(18,58,51,0.15)', alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={20} color="#fff" /></Tap>
          </View>) : null}
        </>)}
        <Modal visible={plus} transparent animationType="slide" onRequestClose={() => setPlus(false)}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={() => setPlus(false)}>
            <Pressable onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, gap: 4 }}>
              <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)', marginBottom: 6 }} />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: acts2.length ? 8 : 0 }}>
                {acts.map((a, i) => (
                  <Tap key={i} onPress={() => { setPlus(false); setTimeout(a.onPress, 250); }} accessibilityRole="button" accessibilityLabel={a.title} style={{ flex: 1, minHeight: 100, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 5, padding: 6 }}>
                    <Icon3 name={a.i3} size={42} />
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{a.title}</Text>
                  </Tap>))}
              </View>
              {acts2.map((a, i) => (
                <Tap key={i} onPress={() => { setPlus(false); setTimeout(a.onPress, 250); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: a.color, alignItems: 'center', justifyContent: 'center' }}><Icon name={a.icon} size={22} color="#fff" /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15.5 }}>{a.title}</Text>
                    {a.sub ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{a.sub}</Text> : null}
                  </View>
                </Tap>
              ))}
            </Pressable>
          </Pressable>
        </Modal>
        {sheets}
      </View>
    );
  }
  const group = (title, list, empty) => (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <H2>{title}</H2>
        {list.length ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{list.length}</Text></View> : null}
      </View>
      {list.length ? list.map(card) : <Muted>{empty}</Muted>}
    </View>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tap onPress={() => nav('leadnew')} accessibilityRole="button" style={CS.tile}><Icon3 name="client" size={44} /><Text style={CS.tileT}>{tr('Новая заявка')}</Text></Tap>
        <Tap onPress={() => nav('lead')} accessibilityRole="button" style={CS.tile}><Icon3 name="tape" size={44} /><Text style={CS.tileT}>{tr('Новый замер')}</Text></Tap>
      </View>
      {rows === null ? <Muted>{tr('Загрузка…')}</Muted> : (<>
        {group(tr('От Тамары'), given, tr('Клиентов, переданных вам, сейчас нет.'))}
        {group(tr('Мои заявки'), mine, tr('Своих заявок без замера нет.'))}
        {group(tr('Ждёт офис'), wait, tr('Здесь будут замеры, которые обрабатывает офис.'))}
        {done.length ? (
          <View style={{ gap: 10 }}>
            <Btn kind="ghost" title={(arch ? tr('Скрыть завершённые') : tr('Завершённые')) + ' · ' + done.length} onPress={() => setArch(!arch)} />
            {arch ? done.slice(0, 30).map(card) : null}
          </View>
        ) : null}
      </>)}
      <PassSheet lead={pass} uid={uid} onClose={() => setPass(null)} onDone={refresh} />
      <DocFillSheet lead={fill} uid={uid} onClose={() => setFill(null)} onDone={refresh} />
      <EndSheet end={end} onClose={() => setEnd(null)} onDone={refresh} />
      <CameraSheet visible={!!addCam} title={tr('Фото к заявке')} onClose={() => setAddCam(null)} onShot={(uri) => { const r = addCam; setAddCam(null); addFiles(r, [{ photo: true, uri }]); }} />
    </ScrollView>
  );
}
const CS = { tile: { flex: 1, minHeight: 104, borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10 },
  tileT: { color: C.ink, fontWeight: '700', fontSize: 14, textAlign: 'center' } };
