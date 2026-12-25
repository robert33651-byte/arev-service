// Фото работ без интернета: снимок сохраняется в телефоне и уходит сам, когда появится связь.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { supabase, rpc } from './supabase';
import { deviceId } from './device';

const K = 'arev.outbox';
const K_ERR = 'arev.outboxErr';
const read = async () => { try { return JSON.parse((await AsyncStorage.getItem(K)) || '[]'); } catch (e) { return []; } };
const write = (q) => AsyncStorage.setItem(K, JSON.stringify(q));   // ошибку записи не прячем: работник должен знать, что фото не сохранилось

export const isNetErr = (e) => /Network request failed|network|fetch|timeout|Failed to fetch|Load failed/i.test(String((e && (e.message || e.error)) || e || ''));

// Очередь меняем только целиком «прочитать → изменить → записать» и по одному: иначе фото, снятое во время отправки
// других, терялось — отправка записывала поверх него свой старый список.
let lock = Promise.resolve();
const change = (fn) => { const p = lock.then(async () => { const q = await fn(await read()); await write(q); return q; }); lock = p.catch(() => {}); return p; };

// dead — сервер отказал 8 раз: само больше не отправляется, но фото остаётся в телефоне, пока работник не решит
export async function boxCount() { return (await read()).filter((x) => !x.dead).length; }
export async function boxDead() { return (await read()).filter((x) => x.dead); }
export async function boxDrop() { const d = await boxDead(); await change((q) => q.filter((x) => !d.some((y) => y.id === x.id))); for (const it of d) { try { await FileSystem.deleteAsync(it.uri, { idempotent: true }); } catch (e) {} } }
export async function boxRetry() { await change((q) => q.map((x) => (x.dead ? { ...x, dead: false, n: 0 } : x))); }

// item: {uri, kind, object, note, ticket, fix:{lat,lng,acc,mocked}, takenAt}
export async function addToBox(item) {
  const dir = FileSystem.documentDirectory + 'outbox/';
  try { await FileSystem.makeDirectoryAsync(dir, { intermediates: true }); } catch (e) {}
  const id = String(Date.now()) + Math.floor(Math.random() * 1000);
  const dest = dir + id + '.jpg';
  await FileSystem.copyAsync({ from: item.uri, to: dest });
  const q = await change((x) => x.concat([{ ...item, uri: dest, id }]));
  return q.filter((x) => !x.dead).length;
}

let running = false;
// Отправить очередь. Возвращает {sent, left, failed}.
export async function flushBox(uid) {
  if (running || !uid) return { sent: 0, left: await boxCount(), failed: 0 };
  running = true;
  let sent = 0, failed = 0;
  try {
    for (const it of await read()) {
      if (it.dead) continue;
      try {
        const b64 = await FileSystem.readAsStringAsync(it.uri, { encoding: FileSystem.EncodingType.Base64 });
        // после неудачной попытки грузим под новым именем: старый файл на сервере мог «устареть» для проверки
        const path = uid + '/work-' + it.kind + '-' + it.id + (it.n ? '-' + it.n : '') + '.jpg';
        const up = await supabase.storage.from('photos').upload(path, decode(b64), { contentType: 'image/jpeg', upsert: false });
        if (up.error && !/exist|duplicate/i.test(String(up.error && up.error['message'] || ''))) throw up.error;
        await rpc('add_work_photo', {
          p_path: path, p_kind: it.kind, p_object: it.object, p_note: it.note, p_lat: it.fix.lat, p_lng: it.fix.lng,
          p_acc: it.fix.acc, p_mocked: it.fix.mocked, p_device: deviceId(), p_ticket: it.ticket || null, p_taken_at: new Date(it.takenAt).toISOString(),
        });
        sent++;
      } catch (e) {
        if (isNetErr(e)) break; // связи нет — попробуем позже
        failed++;
        const err = String((e && e.message) || e).slice(0, 200);
        try { await AsyncStorage.setItem(K_ERR, err); } catch (x) {}
        // фото не удаляем никогда: после 8 отказов только перестаём пробовать сами
        const n = (it.n || 0) + 1;
        await change((q) => q.map((x) => (x.id === it.id ? { ...x, n, err, dead: n >= 8 } : x)));
        continue;
      }
      await change((q) => q.filter((x) => x.id !== it.id));
      try { await FileSystem.deleteAsync(it.uri, { idempotent: true }); } catch (e) {}
    }
    return { sent, left: await boxCount(), failed };
  } finally {
    running = false;
  }
}
