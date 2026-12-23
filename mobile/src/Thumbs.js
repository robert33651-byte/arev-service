// Вложения миниатюрами, как в мессенджерах: картинки — маленькими превью, по нажатию открывается галерея
// (листать и увеличивать); остальные файлы — значком с коротким названием.
import React, { useEffect, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { supabase } from './supabase';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';
import { openFile, openGallery, fileKind } from './FileView';

export const isImgFile = (f) => !!f && (fileKind(f.name || '', f.mime) === 'image' || fileKind(f.path || '') === 'image' || f.kind === 'photo');

// files: [{ path, name?, by?, at? }]
export function Thumbs({ files, size = 92, gap = 8 }) {
  const F = (files || []).filter((f) => f && f.path);
  const [urls, setUrls] = useState(null);
  const key = F.map((f) => f.path).join('|');
  useEffect(() => {
    if (!F.length) return undefined;
    let on = true;
    (async () => {
      try {
        const u = await supabase.storage.from('photos').createSignedUrls(F.map((f) => f.path), 3600);
        const m = {}; (u.data || []).forEach((x) => { if (x && x.signedUrl && !x.error) m[x.path] = x.signedUrl; });
        if (on) setUrls(m);
      } catch (e) { if (on) setUrls({}); }
    })();
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!F.length) return null;
  const imgs = F.filter(isImgFile), docs = F.filter((f) => !isImgFile(f));
  const u = urls || {};
  const openImg = (f) => { const list = imgs.filter((x) => u[x.path]).map((x) => ({ url: u[x.path], by: x.by || '', at: x.at || null, path: x.path })); const i = list.findIndex((x) => x.path === f.path); if (i >= 0) openGallery(list, i); };
  return (
    <View style={{ gap }}>
      {imgs.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {imgs.map((f, i) => (
            <Tap key={f.path} onPress={() => openImg(f)} accessibilityRole="imagebutton" accessibilityLabel={tr('Открыть фото') + ' ' + (i + 1)} style={{ width: size, height: size, borderRadius: Math.round(size / 6), overflow: 'hidden', backgroundColor: 'rgba(18,58,51,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              {u[f.path] ? <Image source={{ uri: u[f.path] }} style={{ width: size, height: size }} resizeMode="cover" /> : <Icon name="image-outline" size={Math.round(size / 3.4)} color={C.muted} />}
            </Tap>))}
        </View>) : null}
      {docs.map((f, i) => (
        <Tap key={f.path} onPress={() => u[f.path] && openFile({ url: u[f.path], name: f.name || f.path, title: f.name })} accessibilityRole="button" accessibilityLabel={f.name || tr('Файл')} style={{ minHeight: 44, borderRadius: 14, backgroundColor: 'rgba(18,58,51,0.07)', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="document-text" size={20} color={C.info} />
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 13.5 }}>{f.name || tr('Файл') + ' ' + (i + 1)}</Text>
        </Tap>))}
    </View>
  );
}
