// Вложения миниатюрами, как в мессенджерах: картинки — маленькими превью, по нажатию открывается галерея
// (листать и увеличивать); остальные файлы — значком с коротким названием.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { supabase } from './supabase';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';
import { Video, Audio, ResizeMode } from 'expo-av';
import { openFile, openGallery, fileKind } from './FileView';

export const isImgFile = (f) => !!f && (fileKind(f.name || '', f.mime) === 'image' || fileKind(f.path || '') === 'image' || f.kind === 'photo');

const AUD = /\.(m4a|mp3|aac|ogg|oga|opus|wav|amr)$/i;
const isVid = (f) => !isImgFile(f) && (fileKind(f.name || '', f.mime) === 'video' || fileKind(f.path || '') === 'video');
const isAud = (f) => !isImgFile(f) && !isVid(f) && (AUD.test(f.name || '') || AUD.test(f.path || '') || /^audio\//.test(f.mime || ''));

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
  // голосовые: играет одно, повторное нажатие останавливает
  const [playing, setPlaying] = useState(null);
  const snd = useRef(null);
  const stop = () => { const x = snd.current; snd.current = null; if (x) x.unloadAsync().catch(() => {}); };
  useEffect(() => stop, []);
  if (!F.length) return null;
  const imgs = F.filter(isImgFile), vids = F.filter(isVid), auds = F.filter(isAud), docs = F.filter((f) => !isImgFile(f) && !isVid(f) && !isAud(f));
  const play = async (f) => {
    stop();
    if (playing === f.path) return setPlaying(null);
    const url = (urls || {})[f.path]; if (!url) return;
    try {
      setPlaying(f.path);
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true });
      snd.current = sound;
      sound.setOnPlaybackStatusUpdate((st) => { if (st.didJustFinish) { stop(); setPlaying(null); } });
    } catch (e) { setPlaying(null); }
  };
  const audName = (f) => String(f.name || '').replace(AUD, '') || tr('Голосовое');
  const u = urls || {};
  const openImg = (f) => { const list = imgs.filter((x) => u[x.path]).map((x) => ({ url: u[x.path], by: x.by || '', at: x.at || null, path: x.path })); const i = list.findIndex((x) => x.path === f.path); if (i >= 0) openGallery(list, i); };
  return (
    <View style={{ gap }}>
      {imgs.length || vids.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {imgs.map((f, i) => (
            <Tap key={f.path} onPress={() => openImg(f)} accessibilityRole="imagebutton" accessibilityLabel={tr('Открыть фото') + ' ' + (i + 1)} style={{ width: size, height: size, borderRadius: Math.round(size / 6), overflow: 'hidden', backgroundColor: 'rgba(18,58,51,0.08)', alignItems: 'center', justifyContent: 'center' }}>
              {u[f.path] ? <Image source={{ uri: u[f.path] }} style={{ width: size, height: size }} resizeMode="cover" /> : <Icon name="image-outline" size={Math.round(size / 3.4)} color={C.muted} />}
            </Tap>))}
          {vids.map((f, i) => (
            <Tap key={f.path} onPress={() => u[f.path] && openFile({ url: u[f.path], name: f.name || f.path, title: f.name })} accessibilityRole="imagebutton" accessibilityLabel={tr('Открыть видео') + ' ' + (i + 1)} style={{ width: size, height: size, borderRadius: Math.round(size / 6), overflow: 'hidden', backgroundColor: '#1d2b28', alignItems: 'center', justifyContent: 'center' }}>
              {u[f.path] ? <Video source={{ uri: u[f.path] }} style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }} resizeMode={ResizeMode.COVER} shouldPlay={false} isMuted pointerEvents="none" /> : null}
              <View style={{ width: Math.round(size / 2.6), height: Math.round(size / 2.6), borderRadius: size, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}><Icon name="play" size={Math.round(size / 5)} color="#fff" /></View>
            </Tap>))}
        </View>) : null}
      {auds.map((f) => (
        <Tap key={f.path} onPress={() => play(f)} accessibilityRole="button" accessibilityLabel={tr('Голосовое')} style={{ minHeight: 44, minWidth: 180, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)', paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name={playing === f.path ? 'stop' : 'play'} size={17} color="#fff" /></View>
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontSize: 13.5, fontWeight: '700', paddingRight: 8 }}>{audName(f)}</Text>
        </Tap>))}
      {docs.map((f, i) => (
        <Tap key={f.path} onPress={() => u[f.path] && openFile({ url: u[f.path], name: f.name || f.path, title: f.name })} accessibilityRole="button" accessibilityLabel={f.name || tr('Файл')} style={{ minHeight: 44, borderRadius: 14, backgroundColor: 'rgba(18,58,51,0.07)', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="document-text" size={20} color={C.info} />
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 13.5 }}>{f.name || tr('Файл') + ' ' + (i + 1)}</Text>
        </Tap>))}
    </View>
  );
}
