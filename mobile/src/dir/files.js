// Вложения у директора: плитки «+» с иконками и загрузка произвольного файла.
import React from 'react';
import { View, Text } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../supabase';
import { C, Tap } from '../ui';
import { Icon3 } from '../icons3';
import { tr } from '../i18n';

export const isImg = (a) => /^image\//.test(a.mimeType || '') || /\.(jpe?g|png|webp|heic|gif)$/i.test(a.name || '');
// выбрать файлы любого типа (до шести за раз)
export async function pickFiles() {
  const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
  return r.canceled || !r.assets ? [] : r.assets.slice(0, 6);
}
// загрузить документ как есть; возвращает путь в хранилище и имя
export async function uploadRaw(a, uid, prefix) {
  if (a.size && a.size > 25 * 1024 * 1024) throw new Error(tr('Файл слишком большой') + ': ' + tr('Можно до 25 МБ'));
  const m = /\.([a-z0-9]{1,5})$/i.exec(a.name || ''), ext = m ? m[1].toLowerCase() : 'bin';
  const b64 = await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 });
  const path = uid + '/' + prefix + '-' + Date.now() + '-' + Math.floor(Math.random() * 1000) + '.' + ext;
  const up = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: a.mimeType || 'application/octet-stream', upsert: false });
  if (up.error) throw up.error;
  return { path, name: a.name || 'file.' + ext };
}
// плитки под «+»: items = [[иконка, подпись, действие], …]
export const PlusTiles = ({ items }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {items.map(([ic, t, fn]) => (
      <Tap key={t} onPress={fn} accessibilityRole="button" accessibilityLabel={t} style={{ flex: 1, minHeight: 86, borderRadius: 20, backgroundColor: '#f3f6f5', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 }}>
        <Icon3 name={ic} size={38} />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5, textAlign: 'center', alignSelf: 'stretch' }}>{t}</Text>
      </Tap>
    ))}
  </View>
);
