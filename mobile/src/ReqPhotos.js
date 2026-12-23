// Фото к запросу денег из галереи телефона: при создании запроса и вдогонку к уже созданному.
// На сервере это req_attach: прикрепить может автор запроса, кассир или директор; до 20 фото на запрос.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, Alert, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, rpc, errText } from './supabase';
import { uploadPhoto, CameraSheet } from './photo';
import { Icon3 } from './icons3';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';
import { openGallery } from './FileView';
import { deviceId } from './device';

const MAX = 6;

// выбрать картинки из галереи или файлов телефона
export async function pickImages(max = MAX) {
  const d = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: true, copyToCacheDirectory: true });
  if (d.canceled || !d.assets) return [];
  return d.assets.slice(0, max).map((a) => ({ uri: a.uri, name: a.name || 'photo.jpg' }));
}

// загрузить выбранные картинки и прикрепить к запросу; возвращает, сколько прикреплено
export async function attachToReq(reqId, items) {
  if (!reqId || !items || !items.length) return 0;
  const s = await supabase.auth.getSession();
  const uid = s && s.data && s.data.session && s.data.session.user.id;
  if (!uid) throw new Error('NO_SESSION');
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const up = await uploadPhoto(items[i].uri, uid, 'reqchk' + i);
    await rpc('req_attach', { p_id: reqId, p_path: up.path, p_name: null, p_device: deviceId() });
    n++;
  }
  return n;
}

const box = { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(18,58,51,0.1)', alignItems: 'center', justifyContent: 'center' };
const addBtn = { minHeight: 46, paddingHorizontal: 14, borderRadius: 23, borderWidth: 1.5, borderColor: C.pine, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' };

// в форме нового запроса: две равные плитки — камера и галерея; выбранные фото видны миниатюрами
const tile = { flex: 1, minHeight: 86, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 };
export function PhotoPick({ items, setItems, busy }) {
  const [cam, setCam] = useState(false);
  const add = async () => {
    try { const got = await pickImages(MAX - items.length); if (got.length) setItems(items.concat(got).slice(0, MAX)); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: '700' }}>{tr('Фото к запросу (не обязательно)')}</Text>
      {items.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {items.map((it, i) => (
            <View key={it.uri + i} style={box}>
              <Image source={{ uri: it.uri }} style={{ width: 64, height: 64 }} resizeMode="cover" />
              <Tap onPress={() => setItems(items.filter((_, j) => j !== i))} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Убрать фото')} hitSlop={8} style={{ position: 'absolute', top: 2, right: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(16,48,42,0.7)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close" size={15} color="#fff" />
              </Tap>
            </View>))}
        </View>
      ) : null}
      {items.length < MAX ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tap onPress={() => setCam(true)} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Сфотографировать')} style={tile}>
            <Icon3 name="camera" size={38} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{tr('Сфотографировать')}</Text>
          </Tap>
          <Tap onPress={add} disabled={busy} accessibilityRole="button" accessibilityLabel={tr('Из галереи')} style={tile}>
            <Icon3 name="folders" size={38} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{tr('Из галереи')}</Text>
          </Tap>
        </View>
      ) : null}
      <CameraSheet visible={cam} title={tr('Фото')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setItems(items.concat([{ uri, name: 'photo.jpg' }]).slice(0, MAX)); }} />
    </View>
  );
}

// у созданного запроса: уже прикреплённые фото и кнопка «добавить вдогонку»
export function ReqPhotos({ reqId, canAdd, ownerId, onChanged }) {
  const [me, setMe] = useState(null);
  useEffect(() => { let on = true; supabase.auth.getSession().then((s) => { if (on) setMe(s && s.data && s.data.session ? s.data.session.user.id : null); }, () => {}); return () => { on = false; }; }, []);
  const [list, setList] = useState(null);
  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!reqId) return;
    const r = await supabase.from('cash_request_log').select('id,at,path').eq('request_id', reqId).eq('kind', 'photo').order('at');
    const L = r.error ? [] : (r.data || []).filter((m) => m.path);
    setList(L);
    const u = {};
    await Promise.all(L.map(async (m) => { try { const x = await supabase.storage.from('photos').createSignedUrl(m.path, 3600); if (x.data) u[m.path] = x.data.signedUrl; } catch (e) {} }));
    setUrls(u);
  }, [reqId]);
  useEffect(() => { setList(null); setUrls({}); load(); }, [load]);
  const add = async () => {
    if (busy) return;
    try {
      const got = await pickImages(MAX);
      if (!got.length) return;
      setBusy(true);
      await attachToReq(reqId, got);
      await load(); if (onChanged) onChanged();
    } catch (e) {
      const t = errText(e);
      Alert.alert(tr('Не получилось'), /TOO_MANY/.test(t) ? tr('К запросу уже прикреплено 20 фото.') : /REQ_CLOSED/.test(t) ? tr('Запрос закрыт, фото добавить нельзя.') : t);
    } finally { setBusy(false); }
  };
  if (!reqId) return null;
  return (
    <View style={{ gap: 8 }}>
      {list && list.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {list.map((m) => (
            <Tap key={m.id} onPress={() => { const L = list.filter((x) => urls[x.path]).map((x) => ({ url: urls[x.path], at: x.at, path: x.path })); const i = L.findIndex((x) => x.path === m.path); if (i >= 0) openGallery(L, i); }} accessibilityRole="imagebutton" accessibilityLabel={tr('Фото')} style={box}>
              {urls[m.path] ? <Image source={{ uri: urls[m.path] }} style={{ width: 64, height: 64 }} resizeMode="cover" /> : <Icon name="image-outline" size={24} color={C.muted} />}
            </Tap>))}
        </View>
      ) : null}
      {canAdd && (!ownerId || ownerId === me) ? (
        <Tap onPress={add} disabled={busy} accessibilityRole="button" style={addBtn}>
          {busy ? <ActivityIndicator color={C.pine} /> : <Icon name="images" size={19} color={C.pine} />}
          <Text style={{ color: C.pine, fontWeight: '700', fontSize: 14.5 }}>{busy ? tr('Загружаю…') : tr('Прикрепить фото')}</Text>
        </Tap>
      ) : null}
    </View>
  );
}
