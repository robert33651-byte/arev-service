// Arev Service — серверная функция для админки.
// Как развернуть: Supabase → Edge Functions → Deploy a new function → Via Editor,
// имя функции: admin-tools, вставить этот файл целиком → Deploy.
// Секрет: Edge Functions → Secrets → ANTHROPIC_API_KEY = ваш ключ Claude API.
//
// Что умеет:
//   action "ai"        — ИИ проверяет фото одометров, чеков АЗС и чеков закупок, которые ещё не проверены
//   action "reset_pin" — новый PIN-код сотруднику, который его забыл
//   action "rename_staff" — изменить имя сотрудника
//   action "delete_staff" — убрать сотрудника (archive — закрыть вход, full — удалить со всей историей)
//   action "restore_staff" — вернуть архивного сотрудника
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANTHROPIC = Deno.env.get('ANTHROPIC_API_KEY') || '';
const MODEL = Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5';

const PROMPT_ODO = 'Это фото приборной панели автомобиля, которое сотрудник сделал для отметки пробега в начале или конце смены. Определи: 1) общий пробег на одометре в километрах (ODO, не суточный TRIP); 2) похоже ли, что это фотография экрана телефона, монитора или распечатанного снимка, а не реальной панели; 3) видна ли вообще приборная панель. Ответь только JSON: {"odo": число или null, "isScreen": true или false, "isDashboard": true или false, "note": "коротко по-русски, если что-то подозрительно, иначе пустая строка"}';
const PROMPT_RCPT = 'Это фото кассового чека с автозаправки, сделанное сотрудником. Извлеки данные чека и ответь только JSON: {"isReceipt": true или false, "date": "ДД.ММ.ГГГГ" или null, "time": "ЧЧ:ММ" или null, "liters": число или null (литры или кубометры топлива), "sum": число или null (итоговая сумма), "fuel": "вид топлива" или null, "station": "название АЗС" или null, "nonFuel": true или false (есть ли в чеке товары или услуги кроме топлива), "isScreen": true или false (фото экрана или снимка вместо бумажного чека), "note": "коротко по-русски, если что-то подозрительно, иначе пустая строка"}';

const PROMPT_BUY = 'Это фото чека, накладной или счёта на покупку товара (материалы для монтажа солнечных станций), которое сотрудник сделал при закупке. Извлеки данные и ответь только JSON: {"isReceipt": true или false (это чек, накладная или счёт), "date": "ДД.ММ.ГГГГ" или null, "sum": число или null (итоговая сумма к оплате), "seller": "продавец" или null, "items": [{"name": "товар", "qty": число или null, "unit": "ед." или null, "price": число или null}], "handwritten": true или false (написано от руки, без печати или кассовых данных), "isScreen": true или false (фото экрана или снимка вместо бумажного документа), "note": "коротко по-русски, если что-то подозрительно (исправления, разные почерки, сумма не сходится с позициями), иначе пустая строка"}';

function b64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function parseJson(t: string) {
  try { return JSON.parse(t); } catch (_) { /* ниже */ }
  const m = t.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (_) { /* */ } }
  return { note: 'Не удалось разобрать ответ ИИ' };
}

async function askClaude(prompt: string, imageB64: string) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': ANTHROPIC, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 900,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageB64 } },
        { type: 'text', text: prompt },
      ] }],
    }),
  });
  if (!r.ok) throw new Error('Claude API ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const d = await r.json();
  const text = (d.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('');
  return parseJson(text);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    // проверяем, что вызывает администратор
    const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: isAdmin } = await userClient.rpc('is_admin');
    if (!isAdmin) return json({ error: 'Только для администратора' }, 403);
    const admin = createClient(URL_, SERVICE);
    const { data: who } = await userClient.auth.getUser();
    const callerId = who && who.user ? who.user.id : null;
    const logIt = async (action: string, tbl: string, rowId: string | null, title: string | null, changes: unknown) => {
      try { await admin.rpc('admin_log_write', { p_uid: callerId, p_action: action, p_tbl: tbl, p_row_id: rowId, p_title: title, p_changes: changes }); } catch (_) { /* журнал может быть ещё не включён */ }
    };
    const staffName = async (id: string) => { const { data } = await admin.from('staff').select('name').eq('id', id).maybeSingle(); return data ? data.name : null; };
    const body = await req.json().catch(() => ({}));

    if (body.action === 'reset_pin') {
      const pin = String(body.pin || '');
      if (!/^\d{6,12}$/.test(pin)) return json({ error: 'PIN-код — от 6 до 12 цифр' }, 400);
      const { error } = await admin.auth.admin.updateUserById(String(body.staff_id), { password: pin });
      if (error) return json({ error: error.message }, 400);
      await logIt('reset_pin', 'staff', String(body.staff_id), await staffName(String(body.staff_id)), null);
      return json({ ok: true });
    }

    // переименовать сотрудника: имя в анкете и в уже написанной переписке по задачам
    if (body.action === 'rename_staff') {
      const id = String(body.staff_id || ''); const name = String(body.name || '').trim();
      if (!id || name.length < 2) return json({ error: 'Укажите имя' }, 400);
      const old = await staffName(id);
      const { error } = await admin.from('staff').update({ name }).eq('id', id);
      if (error) return json({ error: error.message }, 400);
      await logIt('rename', 'staff', id, name, { name: { from: old, to: name } });
      await admin.from('task_log').update({ actor_name: name }).eq('actor_id', id); // таблица может отсутствовать — не страшно
      return json({ ok: true });
    }

    // убрать сотрудника: archive — закрыть вход, история остаётся; full — удалить аккаунт со всей историей и файлами
    if (body.action === 'delete_staff') {
      const id = String(body.staff_id || ''); const mode = body.mode === 'full' ? 'full' : 'archive';
      if (!id) return json({ error: 'Нет сотрудника' }, 400);
      if (mode === 'archive') {
        const { error } = await admin.from('staff').update({ status: 'blocked', note: 'Удалён из штата' }).eq('id', id);
        if (error) return json({ error: error.message }, 400);
        await admin.from('shifts').update({ end_at: new Date().toISOString() }).eq('staff_id', id).is('end_at', null);
        const b = await admin.auth.admin.updateUserById(id, { ban_duration: '876000h' });
        if (b.error) return json({ error: b.error.message }, 400);
        await logIt('archive', 'staff', id, await staffName(id), null);
        return json({ ok: true, mode });
      }
      // полное удаление. Сначала проверяем, что база его разрешит, потом удаляем вход и только в конце — файлы:
      // раньше файлы стирались первыми, и при отказе базы (за сотрудником клиент) фото пропадали, а сотрудник оставался.
      // Отказ отдаём со статусом 200: иначе админка покажет общую ошибку вместо причины.
      const ld = await admin.from('leads').select('id', { count: 'exact', head: true }).or(`staff_id.eq.${id},holder_id.eq.${id}`);
      if (ld.error) return json({ error: ld.error.message });
      if (ld.count) return json({ error: `Նրա վրա կա ${ld.count} հաճախորդ, դրա համար ամբողջությամբ չի ջնջվում։ Ոչինչ չի փոխվել։ Տեղափոխեք արխիվ։` });
      const hd = await admin.from('place_cash_hand').select('id', { count: 'exact', head: true }).eq('staff_id', id).eq('status', 'held');
      if (hd.error) return json({ error: hd.error.message });
      if (hd.count) return json({ error: 'Նրա մոտ հաճախորդի գումար կա, որը դրամարկղ չի հանձնվել։ Ոչինչ չի փոխվել։' });

      const delName = await staffName(id);
      // список его файлов; то, что видно в ленте объекта, в запросах и оплатах, не трогаем: эти записи остаются
      const paths: string[] = [];
      for (let off = 0; off < 100000; off += 1000) {
        const { data: files, error } = await admin.storage.from('photos').list(id, { limit: 1000, offset: off });
        if (error) return json({ error: error.message });
        (files || []).forEach((f: { name: string }) => paths.push(id + '/' + f.name));
        if (!files || files.length < 1000) break;
      }
      const keep = new Set<string>();
      for (const [tbl, col] of [['place_msgs', 'path'], ['place_files', 'path'], ['cash_request_log', 'path'], ['cash_expected', 'photo'], ['cash_requests', 'photo']]) {
        for (let off = 0; off < 100000; off += 1000) {
          const { data, error } = await admin.from(tbl).select(col).like(col, id + '/%').order(col).range(off, off + 999);
          if (error) return json({ error: error.message });
          // deno-lint-ignore no-explicit-any
          (data || []).forEach((x: any) => keep.add(x[col]));
          if (!data || data.length < 1000) break;
        }
      }

      const tk = await admin.from('tickets').update({ staff_id: null }).eq('staff_id', id).select('id');
      const tp = await admin.from('ticket_photos').update({ staff_id: null }).eq('staff_id', id).select('id');
      const d = await admin.auth.admin.deleteUser(id);
      if (d.error) { // не удалился — возвращаем заказы на место, файлы целы
        const back = async (tbl: string, rows: { id: string }[] | null) => { if (rows && rows.length) await admin.from(tbl).update({ staff_id: id }).in('id', rows.map((x) => x.id)); };
        await back('tickets', tk.data); await back('ticket_photos', tp.data);
        return json({ error: d.error.message });
      }
      await admin.from('staff').delete().eq('id', id); // на случай, если каскад не сработал
      let removed = 0;
      const drop = paths.filter((x) => !keep.has(x));
      for (let i = 0; i < drop.length; i += 100) {
        const r = await admin.storage.from('photos').remove(drop.slice(i, i + 100));
        if (r.error) break;
        removed += Math.min(100, drop.length - i);
      }
      await logIt('delete_full', 'staff', id, delName, { files: removed, kept: paths.length - drop.length });
      return json({ ok: true, mode, files: removed });
    }

    // вернуть архивного сотрудника: снять запрет входа
    if (body.action === 'restore_staff') {
      const id = String(body.staff_id || '');
      const b = await admin.auth.admin.updateUserById(id, { ban_duration: 'none' });
      if (b.error) return json({ error: b.error.message }, 400);
      const { error } = await admin.from('staff').update({ status: 'approved', note: null }).eq('id', id);
      if (error) return json({ error: error.message }, 400);
      await logIt('restore', 'staff', id, await staffName(id), null);
      return json({ ok: true });
    }

    if (body.action === 'cleanup') {
      // удаляем файлы старше срока из настроек (keep_photo_months; 0 — не удалять). Записи в базе остаются, пропадает только сам файл.
      const { data: cfg } = await admin.from('config').select('keep_photo_months,cleaned_until').eq('id', 1).maybeSingle();
      const months = Number(cfg?.keep_photo_months) || 0;
      if (months < 3) return json({ ok: true, removed: 0, off: true });
      const cut = new Date(Date.now() - months * 30.5 * 864e5).toISOString();
      const from = cfg?.cleaned_until || '2000-01-01T00:00:00Z';   // до этой даты уже очищено
      if (from >= cut) return json({ ok: true, removed: 0 });
      const paths = new Set<string>();
      const take = async (table: string, cols: string, timeCol: string) => {
        for (let p = 0; p < 50; p++) {
          const { data, error } = await admin.from(table).select(cols).gte(timeCol, from).lt(timeCol, cut).order(timeCol).range(p * 1000, p * 1000 + 999);
          if (error) throw error;
          (data || []).forEach((r: Record<string, string | null>) => cols.split(',').forEach((c) => { if (r[c]) paths.add(r[c] as string); }));
          if (!data || data.length < 1000) break;
        }
      };
      await take('shifts', 'start_photo,end_photo', 'start_at'); await take('fuel', 'photo', 'at');
      await take('purchases', 'photo,delivered_photo,left_photo', 'created_at'); await take('work_photos', 'path', 'at');
      await take('ticket_photos', 'path', 'at'); await take('talks', 'path', 'at');
      try { await take('task_log', 'path', 'at'); } catch (_) { /* задачи могут быть не включены */ }
      const all = [...paths]; let removed = 0; const t0 = Date.now(); let done = true;
      for (let i = 0; i < all.length; i += 100) {
        if (Date.now() - t0 > 90000) { done = false; break; }   // не успели за один вызов — продолжим в следующий раз
        const { data } = await admin.storage.from('photos').remove(all.slice(i, i + 100));
        removed += (data || []).length;
      }
      if (done) await admin.from('config').update({ cleaned_until: cut }).eq('id', 1);
      if (removed) await logIt('cleanup', 'storage', null, 'файлы старше ' + months + ' мес.', { removed: { from: null, to: removed } });
      return json({ ok: true, removed, more: !done });
    }

    if (body.action === 'ai') {
      if (!ANTHROPIC) return json({ error: 'Не задан секрет ANTHROPIC_API_KEY' }, 400);
      const since = new Date(Date.now() - 31 * 864e5).toISOString();
      const limit = Math.min(Number(body.limit) || 15, 30);
      const [sh, fu, bu] = await Promise.all([
        admin.from('shifts').select('start_photo,end_photo').gte('start_at', since).limit(5000),
        admin.from('fuel').select('photo').gte('at', since).limit(5000),
        admin.from('purchases').select('photo').eq('source', 'shop').gte('created_at', since).limit(5000),
      ]);
      // уже проверенные фото читаем постранично: за один запрос база отдаёт не больше 1000 строк,
      // иначе после тысячи проверок старые фото проверялись бы (и оплачивались) заново
      const checked = new Set<string>();
      for (let from = 0; from < 200000; from += 1000) {
        const { data: part } = await admin.from('ai_checks').select('photo').order('photo').range(from, from + 999);
        (part || []).forEach((x: { photo: string }) => checked.add(x.photo));
        if (!part || part.length < 1000) break;
      }
      const todo: { photo: string; kind: 'odo' | 'receipt' | 'purchase' }[] = [];
      (sh.data || []).forEach((s: { start_photo: string; end_photo: string }) => {
        if (s.start_photo && !checked.has(s.start_photo)) todo.push({ photo: s.start_photo, kind: 'odo' });
        if (s.end_photo && !checked.has(s.end_photo)) todo.push({ photo: s.end_photo, kind: 'odo' });
      });
      (fu.data || []).forEach((f: { photo: string }) => { if (f.photo && !checked.has(f.photo)) todo.push({ photo: f.photo, kind: 'receipt' }); });
      (bu.data || []).forEach((b: { photo: string }) => { if (b.photo && !checked.has(b.photo)) todo.push({ photo: b.photo, kind: 'purchase' }); });
      const batch = todo.slice(0, limit);
      let ok = 0; const errors: string[] = [];
      for (const it of batch) {
        try {
          const { data: file, error } = await admin.storage.from('photos').download(it.photo);
          if (error || !file) throw new Error('фото не найдено');
          const result = await askClaude(it.kind === 'odo' ? PROMPT_ODO : it.kind === 'purchase' ? PROMPT_BUY : PROMPT_RCPT, b64(await file.arrayBuffer()));
          await admin.from('ai_checks').upsert({ photo: it.photo, kind: it.kind, result });
          ok++;
        } catch (e) {
          const msg = String((e as Error).message || e);
          errors.push(msg);
          // фото нет или ИИ не принимает этот файл — запоминаем, чтобы оно не блокировало очередь и не оплачивалось повторно
          if (/фото не найдено|Claude API 400|Claude API 413/.test(msg)) {
            await admin.from('ai_checks').upsert({ photo: it.photo, kind: it.kind, result: { error: msg.slice(0, 200) } });
          }
        }
      }
      return json({ ok: true, checked: ok, left: Math.max(0, todo.length - batch.length), errors: errors.slice(0, 3) });
    }
    return json({ error: 'Неизвестное действие' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
