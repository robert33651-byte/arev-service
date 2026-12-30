// «Նոր հայտ»: новая заявка по шагам-вопросам. Два входа:
//  — из клиентов: данные вписывает работник;
//  — стикером из ленты объекта (from): данные клиента уже стоят, форма спрашивает, что за работа, где она
//    и что взять из прежних документов и фото. Само ничего не переносится.
// Выбранные файлы копируются в папку автора (carryFile): удаление исходного фото в объекте заявку не портит,
// а права проверяет хранилище — скопировать можно только то, что человек и так может открыть.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View, Text, TextInput, Alert, Image, Modal, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';
import { supabase, rpc } from './supabase';
import { C, Btn, Muted, Tap, Icon, flash, s as US } from './ui';
import { Icon3 } from './icons3';
import { FirmLogo, FIRM } from './ui3';
import { tr } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFix, deviceId } from './device';
import { MapPicker, MiniMap } from './MapPicker';
import { startTalk, stopTalk } from './talk';
import { isImgFile } from './Thumbs';
import { BLOCKS, WhoSheet, isNewOn } from './Stage17';
import { DOCS, NEEDS, MAX_ATT, MAX_MB, MAX_REC_MS, dur, fsize, extOf, upFile, eText } from './LeadsScreen';

const isVoice = (f) => /\.(m4a|aac|mp3|ogg|wav)$/i.test(f.path || '') || /\.(m4a|aac|mp3|ogg|wav)$/i.test(f.name || '');
const inp = (bad, multi) => [US.inp, { backgroundColor: '#f3f7f5' }, bad && { borderColor: C.bad, borderWidth: 2 }, multi && { minHeight: 84, textAlignVertical: 'top' }];

// копия файла в свою папку: сначала силами хранилища, если не вышло — скачать и загрузить
async function carryFile(f, uid, tag) {
  const ext = extOf(f.path, extOf(f.name, 'jpg')), to = uid + '/lead-' + Date.now() + '-c' + tag + '.' + ext;
  try { const r = await supabase.storage.from('photos').copy(f.path, to); if (!r.error) return to; } catch (e) {}
  const u = await supabase.storage.from('photos').createSignedUrl(f.path, 600);
  if (u.error || !u.data) throw u.error || new Error('NO_FILE');
  const loc = FileSystem.cacheDirectory + 'carry-' + Date.now() + '-' + tag + '.' + ext;
  const d = await FileSystem.downloadAsync(u.data.signedUrl, loc);
  if (d.status && d.status >= 400) throw new Error('NO_FILE');
  return upFile(d.uri || loc, uid, 'c' + tag, ext, isImgFile(f) ? 'image/jpeg' : undefined);
}

/* ---------- блок-вопрос ---------- */
function Step({ n, title, done, bad, opt, children, onLayout }) {
  return (
    <View onLayout={onLayout} style={{ backgroundColor: '#fff', borderRadius: 24, padding: 14, gap: 12, borderWidth: 2, borderColor: bad ? C.bad : 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? C.ok : bad ? C.bad : C.pine }}>
          {done ? <Icon name="checkmark" size={18} color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{n}</Text>}
        </View>
        <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 17 }}>{title}</Text>
        {opt ? <Text style={{ color: C.muted, fontSize: 12 }}>{tr('по желанию')}</Text> : null}
      </View>
      {children}
    </View>
  );
}
const Lbl = ({ t, bad }) => <Text style={{ color: bad ? C.bad : C.muted, fontSize: 13, fontWeight: '600', marginBottom: -6 }}>{t}</Text>;
// большой выбор: картинка, подпись, пояснение
const Pick = ({ on, i3, title, sub, onPress }) => (
  <Tap onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: !!on }} accessibilityLabel={title} style={{ flex: 1, minWidth: 0, minHeight: 104, borderRadius: 20, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? '#e6f3ec' : '#f3f7f5', borderWidth: 2, borderColor: on ? C.ok : 'transparent' }}>
    <Icon3 name={i3} size={38} />
    <Text style={{ color: C.ink, fontWeight: '800', fontSize: 14.5, textAlign: 'center' }}>{title}</Text>
    {sub ? <Text numberOfLines={2} style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>{sub}</Text> : null}
  </Tap>
);
const Tile = ({ i3, title, onPress }) => (
  <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={{ flex: 1, minWidth: 0, minHeight: 78, borderRadius: 18, backgroundColor: '#f3f7f5', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 }}>
    <Icon3 name={i3} size={32} />
    <Text style={{ color: C.ink, fontWeight: '700', fontSize: 12.5, textAlign: 'center' }}>{title}</Text>
  </Tap>
);

/* ---------- что взять из старого объекта ---------- */
function CarrySheet({ open, docs, files, urls, same, sel, onClose, onDone, max }) {
  const W = useWindowDimensions().width;
  const [d, setD] = useState({});
  const [f, setF] = useState({});
  useEffect(() => { if (open) { setD({ ...sel.docs }); setF({ ...sel.files }); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const nD = Object.keys(d).filter((k) => d[k]).length, nF = Object.keys(f).filter((k) => f[k]).length;
  const cell = Math.floor((W - 32 - 16) / 3);
  const flip = (k) => { if (!f[k] && nF >= max) return Alert.alert(tr('Слишком много вложений'), tr('Можно прикрепить до 12 фото, файлов и голосовых.')); setF({ ...f, [k]: !f[k] }); };
  const Mark = ({ on }) => <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: on ? C.ok : '#b9c7c1', backgroundColor: on ? C.ok : '#fff', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="checkmark" size={16} color="#fff" /> : null}</View>;
  const imgs = files.filter(isImgFile), rest = files.filter((x) => !isImgFile(x));
  const allD = docs.length > 0 && nD === docs.length;
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#eef4f1' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff' }}>
          <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color={C.ink} /></Tap>
          <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Что перенести в новую заявку')}</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}>
          {docs.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Документы')}</Text>
              <Tap onPress={() => setD(allD ? {} : docs.reduce((o, x) => ({ ...o, [x.k]: true }), {}))} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 14 }}>{allD ? tr('Снять все') : tr('Выбрать все')}</Text></Tap>
            </View>) : null}
          {docs.map((x) => (
            <Tap key={x.k} onPress={() => setD({ ...d, [x.k]: !d[x.k] })} accessibilityRole="checkbox" accessibilityState={{ checked: !!d[x.k] }} accessibilityLabel={tr(x.label)} style={{ minHeight: 60, borderRadius: 18, backgroundColor: '#fff', padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: d[x.k] ? C.ok : 'transparent' }}>
              <Mark on={!!d[x.k]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr(x.label)}</Text>
                {x.v ? <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13 }}>{x.v}</Text> : null}
                {x.k === 'hec' && !same ? <Text style={{ color: C.warn, fontSize: 12.5 }}>{tr('у другого адреса код может быть другим')}</Text> : null}
              </View>
              {x.path && urls[x.path] ? <Image source={{ uri: urls[x.path] }} style={{ width: 56, height: 44, borderRadius: 10 }} /> : null}
            </Tap>))}
          {imgs.length ? <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, marginTop: docs.length ? 8 : 0 }}>{tr('Фото')}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {imgs.map((x) => { const on = !!f[x.path]; return (
              <Tap key={x.path} onPress={() => flip(x.path)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={tr('Фото')} style={{ width: cell, height: cell, borderRadius: 16, overflow: 'hidden', backgroundColor: '#dbe5e0', borderWidth: 3, borderColor: on ? C.ok : 'transparent' }}>
                {urls[x.path] ? <Image source={{ uri: urls[x.path] }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
                <View style={{ position: 'absolute', right: 5, top: 5 }}><Mark on={on} /></View>
              </Tap>); })}
          </View>
          {rest.length ? <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16, marginTop: 8 }}>{tr('Файлы')}</Text> : null}
          {rest.map((x) => (
            <Tap key={x.path} onPress={() => flip(x.path)} accessibilityRole="checkbox" accessibilityState={{ checked: !!f[x.path] }} accessibilityLabel={x.name || tr('Файл')} style={{ minHeight: 54, borderRadius: 18, backgroundColor: '#fff', padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: f[x.path] ? C.ok : 'transparent' }}>
              <Mark on={!!f[x.path]} /><Icon name="document-text" size={22} color={C.info} /><Text numberOfLines={2} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14 }}>{x.name || tr('Файл')}</Text>
            </Tap>))}
        </ScrollView>
        <View style={{ padding: 14, backgroundColor: '#fff' }}><Btn big title={nD + nF ? tr('Перенести') + ' · ' + (nD + nF) : tr('Ничего не переносить')} onPress={() => onDone({ docs: d, files: f })} /></View>
      </View>
    </Modal>
  );
}

export default function NewLead({ ctx, from = null }) {
  const { uid } = ctx;
  const okFirm = (f) => (['ae', 'eb'].includes(f) ? f : '');
  const [work, setWork] = useState('');
  const [need, setNeed] = useState(null);
  const [same, setSame] = useState(from ? (from.address ? true : false) : false);
  const [address, setAddress] = useState('');
  const [fix, setFix] = useState(null);
  const [firm, setFirm] = useState(from ? okFirm(from.firm) : '');
  const [src, setSrc] = useState('');          // откуда пришёл клиент (Solar, 1-я стадия)
  const [srcOwn, setSrcOwn] = useState(false);
  const [who, setWho] = useState(null);        // заявка сохранена — кто сделает замер
  const [kind, setKind] = useState('std');
  const [client, setClient] = useState(from ? String(from.client_name || from.name || '') : '');
  const [phone, setPhone] = useState(from ? String(from.phone || '') : '');
  const okClient = !!client.trim() && phone.replace(/\D/g, '').length >= 8 && !!firm;
  const [edit, setEdit] = useState(!from || !okClient);   // данные клиента развёрнуты для правки
  const [photos, setPhotos] = useState([]);
  const [files, setFiles] = useState([]);
  const [voices, setVoices] = useState([]);
  const [rec, setRec] = useState(null);
  const [playing, setPlaying] = useState(-1);
  const [cam, setCam] = useState(false);
  const [map, setMap] = useState(null);
  const [geo, setGeo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);     // нажали «сохранить» с пробелами — подсвечиваем
  const [old, setOld] = useState(from ? null : { docs: [], files: [] });
  const [urls, setUrls] = useState({});
  const [sheet, setSheet] = useState(false);
  const [carry, setCarry] = useState(null);    // null — ещё не ответил; { docs: {ключ}, files: {путь} }
  const snd = useRef(null), sc = useRef(null), pos = useRef({});

  // прежние документы и файлы: заявка, из которой вырос объект, и лента объекта; у всех работников одинаково
  useEffect(() => {
    if (!from) return undefined;
    let on = true;
    (async () => {
      const [l, m] = await Promise.all([
        supabase.rpc('place_carry', { p_place: from.id }),
        supabase.from('place_msgs').select('path,fname,kind,at').eq('place_id', from.id).in('kind', ['photo', 'file']).order('at', { ascending: false }).limit(60),
      ]).catch(() => [{}, {}]);
      const D = [], F = [], seen = {}, L = l && Array.isArray(l.data) ? l.data : [];
      DOCS.forEach(([k, typ, label]) => { const x = L.map((r) => (r.docs || {})[k]).find((v) => v && (typ === 'p' ? v.path : String(v.v || '').trim())); if (x) D.push({ k, typ, label, path: x.path || null, v: x.v ? String(x.v) : '' }); });
      const docPaths = {}; L.forEach((r) => { Object.values(r.docs || {}).forEach((v) => { if (v && v.path) docPaths[v.path] = 1; }); });
      L.forEach((r) => (Array.isArray(r.photos) ? r.photos : []).forEach((p) => { if (p && p.path && !p.doc && !docPaths[p.path]) F.push({ path: p.path, name: p.name || '' }); }));
      ((m && m.data) || []).forEach((p) => { if (p.path) F.push({ path: p.path, name: p.fname || '', kind: p.kind === 'photo' ? 'photo' : undefined }); });
      const G = F.filter((x) => !isVoice(x) && !seen[x.path] && (seen[x.path] = 1));
      if (!on) return;
      setOld({ docs: D, files: G });
      const P = D.filter((x) => x.path).map((x) => x.path).concat(G.filter(isImgFile).map((x) => x.path));
      if (P.length) { try { const u = await supabase.storage.from('photos').createSignedUrls(P, 3600); const o = {}; (u.data || []).forEach((x) => { if (x && x.signedUrl && !x.error) o[x.path] = x.signedUrl; }); if (on) setUrls(o); } catch (e) {} }
    })();
    return () => { on = false; };
  }, [from && from.id]);
  useEffect(() => () => { stopTalk().catch(() => {}); if (snd.current) snd.current.unloadAsync().catch(() => {}); }, []);

  // документы клиента нужны только у Solar; у другой компании их и не предлагаем
  const oldDocs = firm === 'ae' && old ? old.docs : [], oldFiles = old ? old.files : [];
  const hasOld = oldDocs.length + oldFiles.length > 0;
  const cD = carry ? oldDocs.filter((x) => carry.docs[x.k]) : [], cF = carry ? oldFiles.filter((x) => carry.files[x.path]) : [];
  const nNew = photos.length + files.length + voices.length, full = () => { if (nNew + cF.length >= MAX_ATT) { Alert.alert(tr('Слишком много вложений'), tr('Можно прикрепить до 12 фото, файлов и голосовых.')); return true; } return false; };

  const needSrc = firm === 'ae' && isNewOn((ctx.st || {}).obj);
  const addr = same ? String(from.address || '') : address;
  const point = same ? (from.lat != null ? { lat: from.lat, lng: from.lng } : null) : fix;
  const ok = { work: !from || !!work.trim(), where: !!addr.trim(), client: okClient, src: !needSrc || !!src.trim(), carry: !hasOld || !!carry };
  const NAME = { work: 'какая работа', where: 'адрес', client: 'данные клиента', src: 'откуда пришёл клиент', carry: 'что перенести' };
  const order = from ? ['work', 'where', 'client', 'src', 'carry'] : ['client', 'src', 'where'];
  const miss = order.filter((k) => !ok[k]);
  const at = (k) => (e) => { pos.current[k] = e.nativeEvent.layout.y; };

  const here = async () => { if (geo) return; setGeo(true); try { setMap({ gps: true, start: await getFix() }); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setGeo(false); } };
  const pickFile = async () => {
    if (full()) return;
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      const add = [];
      for (const a of r.assets.slice(0, MAX_ATT - nNew - cF.length)) {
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

  const save = async () => {
    if (rec) return Alert.alert(tr('Голосовое'), tr('Сначала закончите запись голосового.'));
    if (miss.length) {
      setShow(true);
      if (miss.includes('client')) setEdit(true);
      if (sc.current) sc.current.scrollTo({ y: Math.max(0, (pos.current[miss[0]] || 0) - 10), animated: true });
      return;
    }
    setBusy(true);
    const lost = [];
    try {
      const up = [];
      for (const u of photos) up.push({ path: (await uploadPhoto(u, uid, 'lead')).path });
      let n = 0;
      for (const f of files) up.push({ path: await upFile(f.uri, uid, 'f' + (n++), extOf(f.name, 'bin'), f.mime), name: f.name });
      for (const v of voices) up.push({ path: await upFile(v.uri, uid, 'v' + (n++), 'm4a', 'audio/mp4'), name: tr('Голосовое') + ' ' + dur(v.ms) + '.m4a' });
      // прежние файлы: что не скопировалось — назовём, но заявку из-за этого не теряем
      for (const f of cF) { try { up.push({ path: await carryFile(f, uid, n++), ...(f.name ? { name: f.name } : {}) }); } catch (e) { lost.push(f.name || tr('Фото')); } }
      const D = [];
      for (const d of cD) { try { D.push({ k: d.k, label: d.label, path: d.path ? await carryFile(d, uid, n++) : null, v: d.v }); } catch (e) { lost.push(tr(d.label)); } }
      const r = await rpc(from ? 'lead_from_place' : 'lead_new_worker', { ...(from ? { p_place: from.id } : {}), p_client: client.trim(), p_phone: phone.trim() || null, p_address: addr.trim() || null,
        p_lat: point ? point.lat : null, p_lng: point ? point.lng : null, p_note: work.trim() || null, p_firm: firm, p_kind: kind, p_need: need });
      if (r && r.id) {
        if (up.length) { try { await rpc('lead_note', { p_id: r.id, p_text: null, p_photos: up }); } catch (e) { lost.push(tr('Фото и файлы')); } }
        for (const d of D) { try { await rpc('lead_doc_set', { p_id: r.id, p_key: d.k, p_value: d.path ? null : d.v, p_path: d.path, p_no: null, p_na: false }); } catch (e) { lost.push(tr(d.label)); } }
      }
      if (r && r.id && needSrc) { try { await rpc('step_set', { p_lead: r.id, p_place: null, p_stage: 20, p_key: 'src', p_val: { v: src.trim() } }); setWho(r.id); } catch (e) { lost.push(tr('Откуда пришёл клиент')); } }
      flash(tr('Заявка сохранена'));
      if (r && r.id && needSrc && !lost.length) return;
      if (from) ctx.nav('obj', { id: from.id }); else ctx.nav('clients');
      if (lost.length) Alert.alert(tr('Заявка сохранена, но перенеслось не всё'), lost.join(', ') + '\n' + tr('Добавьте это в самой заявке.'));
    } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };

  const num = useMemo(() => { const o = {}; (from ? ['work', 'where', 'client', ...(needSrc ? ['src'] : []), ...(hasOld ? ['carry'] : []), 'files'] : ['client', ...(needSrc ? ['src'] : []), 'where', 'work', 'files']).forEach((k, i) => { o[k] = i + 1; }); return o; }, [!!from, hasOld, needSrc]);
  const B = (k) => show && !ok[k];
  const chip = (on, title, onPress, h = 48) => <Tap key={title} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: !!on }} accessibilityLabel={title} style={{ flex: 1, minWidth: 0, minHeight: h, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: on ? C.pine : '#f3f7f5' }}><Text numberOfLines={2} style={{ color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 13.5, textAlign: 'center' }}>{title}</Text></Tap>;
  const drop = (onPress, label) => <Tap onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={17} color={C.bad} /></Tap>;

  const sWork = (
    <Step key="work" n={num.work} title={tr('Какая работа нужна?')} done={!!work.trim()} bad={B('work')} opt={!from} onLayout={at('work')}>
      <TextInput value={work} onChangeText={setWork} maxLength={1500} multiline accessibilityLabel={tr('Какая работа нужна?')} placeholder={tr('например: новая станция в соседнем доме')} placeholderTextColor="#7b8d87" style={inp(B('work'), true)} />
      <Lbl t={tr('Что подготовить') + ' · ' + tr('по желанию')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>{NEEDS.map(([k, l]) => chip(need === k, tr(l), () => setNeed(need === k ? null : k)))}</View>
    </Step>);
  const sWhere = (
    <Step key="where" n={num.where} title={tr('Где работа?')} done={ok.where} bad={B('where')} onLayout={at('where')}>
      {from && from.address ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pick on={same} i3="house" title={tr('Тот же адрес')} sub={String(from.address)} onPress={() => setSame(true)} />
          <Pick on={!same} i3="pin" title={tr('Другой адрес')} sub={tr('например, соседний дом')} onPress={() => setSame(false)} />
        </View>) : null}
      {same ? null : (
        <>
          <Lbl t={tr('Адрес')} bad={B('where')} />
          <TextInput value={address} onChangeText={setAddress} maxLength={300} accessibilityLabel={tr('Адрес')} placeholder={tr('город / село, улица, дом')} placeholderTextColor="#7b8d87" style={inp(B('where'))} />
          <Lbl t={tr('Место на карте') + ' · ' + tr('по желанию')} />
          {fix ? (
            <View style={{ gap: 8 }}>
              <MiniMap point={fix} height={120} />
              <View style={{ flexDirection: 'row', gap: 8 }}><Btn style={{ flex: 1 }} kind="ghost" icon="location" title={tr('Изменить место')} onPress={() => setMap({ start: fix })} /><Btn kind="ghost" icon="trash-outline" title={tr('Убрать')} onPress={() => setFix(null)} /></View>
            </View>
          ) : <View style={{ flexDirection: 'row', gap: 8, opacity: geo ? 0.5 : 1 }}><Tile i3="pin" title={tr('Я сейчас на месте')} onPress={here} /><Tile i3="blueprint" title={tr('Выбрать на карте')} onPress={() => setMap({ start: null })} /></View>}
        </>)}
    </Step>);
  const sClient = (
    <Step key="client" n={num.client} title={tr('Кто клиент?')} done={okClient} bad={B('client')} onLayout={at('client')}>
      {!edit ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{client}</Text>
            <Text style={{ color: C.muted, fontSize: 14 }}>{phone}</Text>
          </View>
          <View style={{ width: 84 }}><FirmLogo firm={firm} /></View>
          <Tap onPress={() => setEdit(true)} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 16, backgroundColor: '#f3f7f5', paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ color: C.pine, fontWeight: '800', fontSize: 14 }}>{tr('Изменить')}</Text></Tap>
        </View>
      ) : (
        <>
          <Lbl t={tr('Имя')} bad={B('client') && !client.trim()} />
          <TextInput value={client} onChangeText={setClient} maxLength={120} accessibilityLabel={tr('Имя')} placeholder={tr('Имя и фамилия клиента')} placeholderTextColor="#7b8d87" style={inp(B('client') && !client.trim())} />
          <Lbl t={tr('Номер телефона')} bad={B('client') && phone.replace(/\D/g, '').length < 8} />
          <TextInput value={phone} onChangeText={setPhone} maxLength={40} keyboardType="phone-pad" accessibilityLabel={tr('Номер телефона')} placeholder="0xx xx xx xx" placeholderTextColor="#7b8d87" style={inp(B('client') && phone.replace(/\D/g, '').length < 8)} />
          <Lbl t={tr('Какая компания делает')} bad={B('client') && !firm} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {['ae', 'eb'].map((k) => <Tap key={k} onPress={() => { setFirm(k); if (k !== 'eb') setKind('std'); }} accessibilityRole="radio" accessibilityState={{ selected: firm === k }} accessibilityLabel={k === 'ae' ? FIRM.ae.name : 'EnergoBuild'} style={{ flex: 1, minWidth: 0, minHeight: 58, borderRadius: 18, justifyContent: 'center', backgroundColor: firm === k ? '#e6f3ec' : '#f3f7f5', borderWidth: 2, borderColor: firm === k ? C.ok : B('client') && !firm ? C.bad : 'transparent' }}><FirmLogo firm={k} /></Tap>)}
          </View>
          {firm === 'eb' ? <View style={{ flexDirection: 'row', gap: 8 }}>{[['std', 'Обычный объект'], ['hh', 'Авторский надзор']].map(([k, l]) => chip(kind === k, tr(l), () => setKind(k)))}</View> : null}
        </>)}
    </Step>);
  const CH = BLOCKS[20][0].chips;
  const sSrc = needSrc ? (
    <Step key="src" n={num.src} title={tr('Откуда пришёл клиент?')} done={ok.src} bad={B('src')} onLayout={at('src')}>
      <View style={{ flexDirection: 'row', gap: 8 }}>{CH.slice(0, 2).map((c) => chip(!srcOwn && src === tr(c), tr(c), () => { setSrcOwn(false); setSrc(tr(c)); }))}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{CH.slice(2).map((c) => chip(!srcOwn && src === tr(c), tr(c), () => { setSrcOwn(false); setSrc(tr(c)); }))}</View>
      <TextInput value={srcOwn ? src : ''} onChangeText={(t) => { setSrcOwn(!!t); setSrc(t); }} maxLength={300} accessibilityLabel={tr('Откуда пришёл клиент?')} placeholder={tr('или напишите сами')} placeholderTextColor="#7b8d87" style={inp(B('src'))} />
    </Step>) : null;
  const sCarry = from && hasOld ? (
    <Step key="carry" n={num.carry} title={tr('Перенести прежние документы и фото?')} done={!!carry} bad={B('carry')} onLayout={at('carry')}>
      <Muted>{tr('В этом объекте есть')}{': '}{[oldDocs.length ? tr('документов') + ' ' + oldDocs.length : '', oldFiles.length ? tr('фото и файлов') + ' ' + oldFiles.length : ''].filter(Boolean).join(', ')}</Muted>
      {cD.length + cF.length ? (
        <View style={{ gap: 6 }}>
          {cD.map((x) => <View key={x.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="checkmark-circle" size={18} color={C.ok} /><Text style={{ flex: 1, color: C.ink, fontSize: 14 }}>{tr(x.label)}</Text></View>)}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{cF.map((x) => (isImgFile(x) && urls[x.path] ? <Image key={x.path} source={{ uri: urls[x.path] }} style={{ width: 54, height: 54, borderRadius: 12 }} /> : <View key={x.path} style={{ height: 54, maxWidth: 150, borderRadius: 12, backgroundColor: '#f3f7f5', paddingHorizontal: 10, justifyContent: 'center' }}><Text numberOfLines={1} style={{ color: C.ink, fontSize: 12.5 }}>{x.name || tr('Файл')}</Text></View>))}</View>
        </View>) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {chip(cD.length + cF.length > 0, cD.length + cF.length ? tr('Изменить выбор') : tr('Выбрать, что взять'), () => setSheet(true), 52)}
        {chip(carry && !(cD.length + cF.length), tr('Ничего не нужно'), () => setCarry({ docs: {}, files: {} }), 52)}
      </View>
    </Step>) : null;
  const sFiles = (
    <Step key="files" n={num.files} title={tr('Новое фото, файл или голосовое')} done={nNew > 0} opt onLayout={at('files')}>
      {rec ? (
        <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.pine, borderRadius: 26, padding: 8 }}>
          <Tap onPress={() => finishRec(false)} accessibilityRole="button" accessibilityLabel={tr('Удалить запись')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}><Icon name="trash-outline" size={21} color="#fff" /></Tap>
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: '#ff4d3d' }} />
          <Text style={{ flex: 1, color: '#fff', fontSize: 18, fontWeight: '800' }}>{dur(rec.ms)}</Text>
          <Tap onPress={() => finishRec(true)} accessibilityRole="button" accessibilityLabel={tr('Закончить и прикрепить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name="checkmark" size={24} color="#fff" /></Tap>
        </View>
      ) : <View style={{ flexDirection: 'row', gap: 8 }}><Tile i3="camera" title={tr('Сфотографировать')} onPress={() => { if (!full()) setCam(true); }} /><Tile i3="doc" title={tr('Файл')} onPress={pickFile} /><Tile i3="mic" title={tr('Голос')} onPress={startRec} /></View>}
      {photos.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{photos.map((u, i) => <View key={u}><Image source={{ uri: u }} style={{ width: 84, height: 84, borderRadius: 16 }} accessibilityLabel={tr('Фото') + ' ' + (i + 1)} /><View style={{ position: 'absolute', right: 3, top: 3 }}>{drop(() => setPhotos(photos.filter((_, j) => j !== i)), tr('Убрать фото'))}</View></View>)}</View> : null}
      {voices.map((v, i) => <View key={v.uri} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#dcf5e6', borderRadius: 20, padding: 8 }}><Tap onPress={() => play(i)} accessibilityRole="button" accessibilityLabel={playing === i ? tr('Пауза') : tr('Прослушать')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}><Icon name={playing === i ? 'pause' : 'play'} size={19} color="#fff" /></Tap><Text style={{ flex: 1, color: '#1c5a3e', fontWeight: '800', fontSize: 13.5 }}>{tr('Голосовое')} {dur(v.ms)}</Text>{drop(() => { if (playing === i) play(i); setVoices(voices.filter((_, j) => j !== i)); }, tr('Удалить голосовое'))}</View>)}
      {files.map((f, i) => <View key={f.uri + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f3f7f5', borderRadius: 16, padding: 10 }}><Icon name="document-text" size={22} color={C.info} /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: C.ink, fontWeight: '700', fontSize: 14 }}>{f.name}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{fsize(f.size)}</Text></View>{drop(() => setFiles(files.filter((_, j) => j !== i)), tr('Убрать файл'))}</View>)}
    </Step>);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={sc} style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {from ? [sWork, sWhere, sClient, sSrc, sCarry, sFiles] : [sClient, sSrc, sWhere, sWork, sFiles]}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 6, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
        {miss.length ? <Text style={{ color: show ? C.bad : C.muted, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{tr('Осталось указать')}{': '}{miss.map((k) => tr(NAME[k])).join(', ')}</Text> : null}
        <Btn title={tr('Сохранить заявку')} kind={miss.length ? 'dark' : 'primary'} onPress={save} busy={busy || (!!from && !old)} big />
      </View>
      <WhoSheet open={!!who} uid={uid} title={tr('Кто сделает замер?')} btn={tr('Передать на замер')} onClose={() => { const x = who; setWho(null); ctx.nav('leadchat', { id: x }); }}
        onGo={async (to, note) => { const x = who; try { await rpc('stage_pass', { p_lead: x, p_place: null, p_to: to, p_note: note, p_device: deviceId() }); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } setWho(null); ctx.nav('leadchat', { id: x }); }} />
      <CarrySheet open={sheet} docs={oldDocs} files={oldFiles} urls={urls} same={same} sel={carry || { docs: {}, files: {} }} max={Math.max(0, MAX_ATT - nNew)} onClose={() => setSheet(false)} onDone={(x) => { setCarry(x); setSheet(false); }} />
      <MapPicker open={!!map} gps={!!(map && map.gps)} start={map ? map.start : null} onClose={() => setMap(null)} onPick={(p) => setFix({ lat: p.lat, lng: p.lng, manual: true })} />
      <CameraSheet visible={cam} title={tr('Фото к заявке')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setPhotos((x) => x.concat([uri]).slice(0, MAX_ATT)); }} />
    </View>
  );
}
