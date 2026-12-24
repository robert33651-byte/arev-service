// Голосовые в приложении директора: те же правила, что в src/tasks.js у работников,
// но без его зависимостей (уведомления, устройство) — в сборке директора они не настроены.
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../supabase';

let recording = null;
export async function startVoice() {
  const perm = await Audio.requestPermissionsAsync();
  if (!perm.granted) throw new Error('MIC_DENIED');
  await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
  const r = new Audio.Recording();
  await r.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
  await r.startAsync();
  recording = r;
}
export async function stopVoice() {
  if (!recording) return null;
  const r = recording; recording = null;
  try { await r.stopAndUnloadAsync(); } catch (e) { /* уже остановлена */ }
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
  const uri = r.getURI();
  return uri ? { uri } : null;
}
export async function uploadVoice(uri, userId) {
  const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  const path = userId + '/task-voice-' + Date.now() + '.m4a';
  const { error } = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: 'audio/mp4', upsert: false });
  if (error) throw error;
  return path;
}
export async function signedUrls(paths) {
  const list = (paths || []).filter(Boolean);
  if (!list.length) return {};
  const { data } = await supabase.storage.from('photos').createSignedUrls(list, 3600);
  const out = {};
  (data || []).forEach((x) => { if (x.signedUrl) out[x.path] = x.signedUrl; });
  return out;
}
export async function playVoice(url, onDone) {
  await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
  const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true });
  sound.setOnPlaybackStatusUpdate((s) => { if (s.didJustFinish) { sound.unloadAsync(); if (onDone) onDone(); } });
  return () => sound.unloadAsync();
}
