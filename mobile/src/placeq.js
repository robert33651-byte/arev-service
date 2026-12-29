// Лента объекта: сообщения, фото, файлы и голос уходят через очередь. Без связи всё лежит в телефоне и уходит само.
// У каждого сообщения свой client_id: повторная отправка не создаёт дубль (сервер узнаёт то же сообщение).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase, rpc } from './supabase';
import { deviceId, getFix } from './device';
import { WEB } from './platform';
import { isNetErr } from './outbox';

const K = 'arev.pmq';
const subs = new Set();
export const onPq = (f) => { subs.add(f); return () => subs.delete(f); };
const emit = () => subs.forEach((f) => { try { f(); } catch (e) {} });

export const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

const read = async () => { try { return JSON.parse((await AsyncStorage.getItem(K)) || '[]'); } catch (e) { return []; } };
const write = async (q) => { try { await AsyncStorage.setItem(K, JSON.stringify(q)); } catch (e) {} emit(); };

export const pqAll = read;
export const pqCount = async () => (await read()).filter((x) => !x.dead).length;

const extOf = (it) => {
  const m = String(it.fname || '').match(/\.([A-Za-z0-9]{1,5})$/);
  if (m) return m[1].toLowerCase();
  return it.kind === 'photo' ? 'jpg' : it.kind === 'voice' ? 'm4a' : 'bin';
};
const mimeOf = (it) => it.mime || (it.kind === 'photo' ? 'image/jpeg' : it.kind === 'voice' ? 'audio/mp4' : 'application/octet-stream');

// item: {kind:'text'|'photo'|'file'|'voice', place, body?, uri?, fname?, mime?, size?, dur?, tag?, fix?, takenAt?}
export async function pqAdd(item) {
  const it = { ...item, id: uuid(), ts: Date.now(), n: 0 };
  // файл из телефона: запоминаем, где был телефон в момент загрузки (не дольше 4 секунд, без точки тоже отправим)
  if ((it.kind === 'file' || it.kind === 'voice') && it.uri && !it.fix && !WEB) {
    try { const f = await Promise.race([getFix(), new Promise((r) => setTimeout(() => r(null), 4000))]); if (f && f.lat != null && !f.mocked) it.fix = { lat: f.lat, lng: f.lng, acc: f.acc }; } catch (e) {}
  }
  if (it.uri) {
    const dir = FileSystem.documentDirectory + 'pmq/';
    try { await FileSystem.makeDirectoryAsync(dir, { intermediates: true }); } catch (e) {}
    const dest = dir + it.id + '.' + extOf(it);
    try { await FileSystem.copyAsync({ from: it.uri, to: dest }); it.uri = dest; } catch (e) { throw new Error('SAVE_FAILED'); }
  }
  const q = await read();
  q.push(it);
  await write(q);
  return it;
}

export async function pqRemove(id) {
  const q = await read();
  const it = q.find((x) => x.id === id);
  await write(q.filter((x) => x.id !== id));
  if (it && it.uri) { try { await FileSystem.deleteAsync(it.uri, { idempotent: true }); } catch (e) {} }
}

// Снова пробовать «мёртвое» сообщение
export async function pqRetry(id) {
  const q = await read();
  await write(q.map((x) => (x.id === id ? { ...x, dead: false, n: 0, err: null } : x)));
}

let running = false;
// Отправить очередь по порядку. Возвращает {sent, left}
export async function pqFlush(uid) {
  if (running || !uid) return { sent: 0, left: await pqCount() };
  running = true;
  let sent = 0;
  try {
    let q = await read();
    for (const it of q.slice()) {
      if (it.dead) continue;
      try {
        let path = null;
        if (it.uri) {
          const b64 = await FileSystem.readAsStringAsync(it.uri, { encoding: FileSystem.EncodingType.Base64 });
          // после неудачи грузим под новым именем: старый файл на сервере мог «устареть» для проверки фото
          path = uid + '/pm-' + it.id + (it.n ? '-' + it.n : '') + '.' + extOf(it);
          const up = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: mimeOf(it), upsert: false });
          if (up.error && !/exist|duplicate/i.test(String((up.error && up.error.message) || ''))) throw up.error;
        }
        if (it.kind === 'photo') {
          await rpc('place_photo_add', {
            p_place: it.place, p_client: it.id, p_path: path, p_tag: it.tag || 'stage', p_lat: it.fix ? it.fix.lat : null, p_lng: it.fix ? it.fix.lng : null,
            p_acc: it.fix ? it.fix.acc : null, p_mocked: false, p_device: deviceId(), p_taken_at: it.takenAt ? new Date(it.takenAt).toISOString() : null, p_note: it.body || null,
          });
          if (it.reply) { try { await supabase.rpc('place_msg_reply', { p_place: it.place, p_client: it.id, p_to: it.reply }); } catch (e) {} }
        } else {
          await rpc('place_msg_send', {
            p_place: it.place, p_client: it.id, p_kind: it.kind, p_body: it.body || null, p_path: path, p_name: it.fname || null,
            p_size: it.size || null, p_dur: it.dur ? Math.round(it.dur) : null, p_tag: it.tag || null, p_device: deviceId(),
          });
          // ответ на сообщение: сервер запоминает, на что отвечали (если база ещё не обновлена — сообщение всё равно ушло)
          if (it.reply) { try { await supabase.rpc('place_msg_reply', { p_place: it.place, p_client: it.id, p_to: it.reply }); } catch (e) {} }
          if ((it.kind === 'file' || it.kind === 'voice') && it.fix) { try { await supabase.rpc('place_msg_loc', { p_place: it.place, p_client: it.id, p_lat: it.fix.lat, p_lng: it.fix.lng }); } catch (e) {} }
        }
        sent++;
        q = (await read()).filter((x) => x.id !== it.id);
        await write(q);
        if (it.uri) { try { await FileSystem.deleteAsync(it.uri, { idempotent: true }); } catch (e) {} }
      } catch (e) {
        if (isNetErr(e)) break; // связи нет — попробуем позже
        const msg = String((e && (e.message || e.error)) || e);
        const code = (msg.match(/[A-Z][A-Z_]{3,}/) || [''])[0];
        // ответ сервера «нельзя» — повторять бессмысленно; прочие сбои пробуем до 3 раз
        const n = (it.n || 0) + 1;
        const dead = /^(NOT_HOLDER|NO_OPEN_SHIFT|PHOTO_|NEED_|WRONG_KIND|EMPTY|NOT_FOUND|NOT_APPROVED|OTHER_DEVICE|MOCK)/.test(code) || n >= 3;
        q = (await read()).map((x) => (x.id === it.id ? { ...x, n, dead, err: dead ? code || msg.slice(0, 120) : null } : x));
        await write(q);
      }
    }
    return { sent, left: (await read()).filter((x) => !x.dead).length };
  } finally {
    running = false;
  }
}
