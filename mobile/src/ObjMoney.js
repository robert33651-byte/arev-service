// Деньги по объекту и проверка качества: окно запроса денег с видом расхода, список заявок объекта, «Որակի ստուգում».
import { PhotoPick, attachToReq } from './ReqPhotos';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, ScrollView, TextInput, Alert, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, rpc, errText } from './supabase';
import { deviceId, getFix } from './device';
import { CameraSheet, preparePhoto } from './photo';
import { pqAdd, pqAll, pqFlush, onPq } from './placeq';
import { C, Card, Tap, Icon, Muted, Btn, Chip, flash } from './ui';
import { GREEN } from './ui3';
import { tr, loc } from './i18n';
import { isOffice } from './office';

const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');
const p2 = (n) => String(n).padStart(2, '0');
const dt = (iso) => { const d = new Date(iso); return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };

export const CATS = [
  ['materials', 'Материалы', 'cube'], ['machinery', 'Техника', 'bus'], ['crew', 'Строительная бригада', 'people'],
  ['tool', 'Инструмент', 'hammer'], ['fuel', 'Топливо', 'water'], ['other', 'Другое', 'ellipsis-horizontal'],
];
const catName = (k) => { const c = CATS.find((x) => x[0] === k); return c ? tr(c[1]) : ''; };
const ASKS_HOW = { machinery: 1, crew: 1, materials: 1 }; // способ выдачи спрашиваем только тут
const ST = {
  new: ['У кассира', 'info'], forwarded: ['У директора', 'warn'], waiting: ['Директор просит подождать', 'warn'],
  approved: ['Одобрено: получите у кассира', 'ok'], rejected: ['Отклонено директором', 'bad'], paid: ['Деньги выданы', 'ok'], cancelled: ['Отменено', 'note'],
};

/* ---------- окно запроса ---------- */
export function ReqSheet({ open, onClose, p, onDone }) {
  const [cat, setCat] = useState(null);
  const [amount, setAmount] = useState('');
  const [how, setHow] = useState('cash');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const narrow = useWindowDimensions().width < 360;
  const [pics, setPics] = useState([]);
  useEffect(() => { if (open) { setCat(null); setAmount(''); setHow('cash'); setNote(''); setPics([]); } }, [open]);
  const sum = parseInt(String(amount).replace(/\D/g, ''), 10) || 0;
  const go = async () => {
    if (busy) return;
    if (!cat) return Alert.alert(tr('На что нужны деньги'), tr('Выберите, на что нужны деньги'));
    if (!sum) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    setBusy(true);
    try {
      const made = await rpc('req_create_obj', { p_place: p.id, p_cat: cat, p_amount: sum, p_how: ASKS_HOW[cat] ? how : 'cash', p_note: note.trim() || null, p_device: deviceId(), p_voice: null });
      if (pics.length && made && made.id) { try { await attachToReq(made.id, pics); } catch (e) { Alert.alert(tr('Запрос отправлен'), tr('Но фото прикрепить не получилось. Откройте запрос и прикрепите ещё раз.')); } }
      onClose(); flash(tr('Запрос отправлен кассиру')); onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '92%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr('На что нужны деньги')}</Text>
            <Muted>{p.name}</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {CATS.filter(([k]) => (k === 'fuel' ? isOffice(p) : p.dir_own || k !== 'tool' && k !== 'other')).map(([k, l, ic]) => {
                const on = cat === k;
                return (
                  <Tap key={k} onPress={() => setCat(k)} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ width: narrow ? '100%' : '48%', flexGrow: 1, minHeight: narrow ? 50 : 56, borderRadius: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: on ? C.pine : '#fff' }}>
                    <Icon name={ic} size={22} color={on ? '#fff' : C.pine} />
                    <Text numberOfLines={2} style={{ flex: 1, color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 14.5 }}>{tr(l)}</Text>
                  </Tap>
                );
              })}
            </View>
            <View style={{ minHeight: 56, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={tr('Сумма, ֏')} placeholderTextColor={C.muted} accessibilityLabel={tr('Сумма, ֏')} style={{ flex: 1, color: C.ink, fontSize: 20, fontWeight: '800', paddingVertical: 10 }} />
              <Text style={{ color: C.muted, fontWeight: '800', fontSize: 18 }}>֏</Text>
            </View>
            {cat && ASKS_HOW[cat] ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[['cash', 'Из рук в руки'], ['transfer', 'Переводом на карту']].map(([k, l]) => (
                  <Tap key={k} onPress={() => setHow(k)} accessibilityRole="button" accessibilityState={{ selected: how === k }} style={{ flex: 1, minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: how === k ? C.pine : '#fff', paddingHorizontal: 8 }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: how === k ? '#fff' : C.ink, fontWeight: '700', fontSize: 15 }}>{tr(l)}</Text>
                  </Tap>
                ))}
              </View>
            ) : null}
            <View style={{ minHeight: 46, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}>
              <TextInput value={note} onChangeText={setNote} placeholder={tr('Комментарий')} placeholderTextColor={C.muted} maxLength={500} style={{ color: C.ink, fontSize: 15, paddingVertical: 8 }} />
            </View>
            <PhotoPick items={pics} setItems={setPics} busy={busy} />
            <Btn big title={tr('Отправить запрос')} onPress={go} busy={busy} disabled={!cat || !sum} />
            <Muted style={{ textAlign: 'center' }}>{tr('Запрос идёт кассиру, затем директору. Вы увидите каждый этап и получите уведомление.')}</Muted>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- дополнительная работа за деньги: «+ столько-то» к деньгам объекта ---------- */
const XERR = { NOT_FOUND: 'Объект не найден', BAD_AMOUNT: 'Проверьте сумму', NEED_NOTE: 'Напишите, какая работа', FORBIDDEN: 'Отметить деньги может тот, кто работает с этим объектом', DUPLICATE: 'Такую запись вы только что уже отправили' };
const xText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(XERR)) if (m.includes(k)) return tr(XERR[k]); return errText(e); };
export function ExtraSheet({ open, onClose, p, onDone }) {
  const [what, setWhat] = useState('');
  const [amount, setAmount] = useState('');
  const [how, setHow] = useState('cash');
  const [cost, setCost] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setWhat(''); setAmount(''); setHow('cash'); setCost(''); } }, [open]);
  const sum = parseInt(String(amount).replace(/\D/g, ''), 10) || 0;
  const exp = parseInt(String(cost).replace(/\D/g, ''), 10) || 0;
  const go = () => {
    if (busy) return;
    if (!what.trim()) return Alert.alert(tr('Дополнительная работа'), tr('Напишите, какая работа'));
    if (!sum) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    Alert.alert(tr('Добавить к объекту') + ' +' + money(sum) + '?', p.name + ' · ' + what.trim() + (exp ? '\n' + tr('Затраты') + ': ' + money(exp) : ''), [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Добавить'), onPress: async () => {
        setBusy(true);
        try { await rpc('exp_worker_add_obj', exp ? { p_place: p.id, p_amount: sum, p_what: what.trim(), p_kind: how, p_cost: exp } : { p_place: p.id, p_amount: sum, p_what: what.trim(), p_kind: how }); onClose(); flash(tr('Добавлено') + ': +' + money(sum)); onDone(); }
        catch (e) { Alert.alert(tr('Не получилось'), xText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '92%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr('Дополнительная работа')}</Text>
            <Muted>{p.name}</Muted>
            <Muted>{tr('Какая работа')}</Muted>
            <View style={{ minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}>
              <TextInput value={what} onChangeText={setWhat} placeholder={tr('Какая работа, например: прокладка кабеля')} placeholderTextColor={C.muted} maxLength={120} accessibilityLabel={tr('Какая работа')} style={{ color: C.ink, fontSize: 16, paddingVertical: 10 }} />
            </View>
            <View style={{ minHeight: 56, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: GREEN, fontWeight: '800', fontSize: 22 }}>+</Text>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={tr('Сумма, ֏')} placeholderTextColor={C.muted} accessibilityLabel={tr('Сумма, ֏')} style={{ flex: 1, color: C.ink, fontSize: 20, fontWeight: '800', paddingVertical: 10 }} />
              <Text style={{ color: C.muted, fontWeight: '800', fontSize: 18 }}>֏</Text>
            </View>
            <Muted>{tr('Сколько это прибавит к затратам (материалы и прочее)')}</Muted>
            <View style={{ minHeight: 52, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: C.bad || '#b3261e', fontWeight: '800', fontSize: 20 }}>−</Text>
              <TextInput value={cost} onChangeText={setCost} keyboardType="numeric" placeholder={tr('Затраты, ֏ (если есть)')} placeholderTextColor={C.muted} accessibilityLabel={tr('Затраты, ֏ (если есть)')} style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '700', paddingVertical: 10 }} />
              <Text style={{ color: C.muted, fontWeight: '800', fontSize: 16 }}>֏</Text>
            </View>
            {sum && exp ? <Muted>{tr('Останется')}{': '}<Text style={{ fontWeight: '800', color: C.ink }}>{money(sum - exp)}</Text></Muted> : null}
            <Muted>{tr('Как клиент заплатит')}</Muted>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['cash', 'Из рук в руки'], ['bank', 'Переводом на карту']].map(([k, l]) => (
                <Tap key={k} onPress={() => setHow(k)} accessibilityRole="button" accessibilityState={{ selected: how === k }} style={{ flex: 1, minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: how === k ? C.pine : '#fff', paddingHorizontal: 8 }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: how === k ? '#fff' : C.ink, fontWeight: '700', fontSize: 15 }}>{tr(l)}</Text>
                </Tap>
              ))}
            </View>
            <Btn big title={tr('Добавить к объекту')} onPress={go} busy={busy} disabled={!what.trim() || !sum} />
            <Muted style={{ textAlign: 'center' }}>{tr('Сумму сразу увидят директор и кассир. Когда клиент заплатит, оплату отметит кассир.')}</Muted>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- деньги по объекту ---------- */
// «Ստացա գումար»: работник отмечает деньги, полученные от клиента по объекту. Касса принимает их отдельно.
export function HandSheet({ open, onClose, p, onDone }) {
  const [amount, setAmount] = useState('');
  const [how, setHow] = useState('cash');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setAmount(''); setHow('cash'); setNote(''); } }, [open]);
  const sum = parseInt(String(amount).replace(/\D/g, ''), 10) || 0;
  const go = () => {
    if (busy || !sum) return;
    Alert.alert(tr('Получил деньги') + ': ' + money(sum) + '?', p.name + ' · ' + tr(how === 'bank' ? 'Переводом на карту' : 'Из рук в руки'), [
      { text: tr('Отмена'), style: 'cancel' },
      { text: tr('Отметить'), onPress: async () => {
        setBusy(true);
        try { await rpc('cash_hand_add', { p_place: p.id, p_amount: sum, p_how: how, p_note: note.trim() || null, p_device: deviceId() }); onClose(); flash(tr('Отмечено') + ': ' + money(sum)); onDone(); }
        catch (e) { Alert.alert(tr('Не получилось'), xText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '92%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr('Получил деньги')}</Text>
            <Muted>{p.name}</Muted>
            <View style={{ minHeight: 56, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={tr('Сумма, ֏')} placeholderTextColor={C.muted} accessibilityLabel={tr('Сумма, ֏')} style={{ flex: 1, color: C.ink, fontSize: 20, fontWeight: '800', paddingVertical: 10 }} />
              <Text style={{ color: C.muted, fontWeight: '800', fontSize: 18 }}>֏</Text>
            </View>
            <Muted>{tr('Как клиент заплатил')}</Muted>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['cash', 'Из рук в руки'], ['bank', 'Переводом на карту']].map(([k, l]) => (
                <Tap key={k} onPress={() => setHow(k)} accessibilityRole="button" accessibilityState={{ selected: how === k }} style={{ flex: 1, minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: how === k ? C.pine : '#fff', paddingHorizontal: 8 }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: how === k ? '#fff' : C.ink, fontWeight: '700', fontSize: 15 }}>{tr(l)}</Text>
                </Tap>
              ))}
            </View>
            <View style={{ minHeight: 48, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, justifyContent: 'center' }}>
              <TextInput value={note} onChangeText={setNote} placeholder={tr('Комментарий')} placeholderTextColor={C.muted} maxLength={200} style={{ color: C.ink, fontSize: 15, paddingVertical: 8 }} />
            </View>
            <Btn big title={tr('Отметить')} onPress={go} busy={busy} disabled={!sum} />
            <Muted style={{ textAlign: 'center' }}>{how === 'bank' ? tr('Кассир проверит перевод и отметит оплату.') : tr('Деньги числятся за вами, пока кассир не примет их в кассу.')}</Muted>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const dmH = (ts) => { const d = new Date(ts); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1); };
export function ObjMoney({ p, isMine, tick }) {
  const [uid, setUid] = useState(null);
  useEffect(() => { supabase.auth.getUser().then((r) => setUid(r && r.data && r.data.user ? r.data.user.id : null), () => {}); }, []);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(null);
  const [xo, setXo] = useState(false);
  const [extras, setExtras] = useState([]);
  const [hand, setHand] = useState(false);
  const [hands, setHands] = useState([]);
  const load = useCallback(async () => {
    supabase.from('place_cash_hand').select('id,staff_id,staff_name,amount,how,note,at,status').eq('place_id', p.id).neq('status', 'cancelled').order('at', { ascending: false }).limit(20).then((x) => setHands(x.data || []), () => {});
    supabase.rpc('place_extras', { p_place: p.id }).then((x) => setExtras(Array.isArray(x.data) ? x.data : []), () => {});
    const r = await supabase.rpc('place_reqs', { p_place: p.id });
    setRows(Array.isArray(r.data) ? r.data : []);
  }, [p.id]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load, tick]);
  const live = (rows || []).filter((r) => ['new', 'forwarded', 'waiting', 'approved'].includes(r.status));
  const total = live.reduce((a, r) => a + (r.amount_approved || r.amount_asked || 0), 0);
  return (
    <>
      <View style={{ gap: 2 }}>
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18 }}>{tr('Деньги по объекту')}</Text>
        {live.length ? <Muted>{tr('в ожидании')}{': '}{money(total)}</Muted> : null}
      </View>
      <Btn kind="dark" icon="wallet" title={tr('Попросить деньги')} onPress={() => setOpen(true)} />
      <Btn kind="ghost" icon="add-circle" title={tr('Дополнительная работа за деньги')} onPress={() => setXo(true)} />
      <Btn kind="ghost" i3="walletin" title={tr('Получил деньги')} onPress={() => setHand(true)} />
      {hands.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {hands.slice(0, 6).map((r, i) => { const held = r.status === 'held'; return (
            <View key={r.id} style={{ paddingVertical: 10, gap: 3, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(18,58,51,0.1)' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14.5 }} numberOfLines={2}>{r.how === 'bank' ? tr('Клиент перевёл') : tr('Получено от клиента')}{r.staff_name ? ' · ' + r.staff_name : ''}</Text>
                <Text style={{ color: C.ink, fontWeight: '800', fontSize: 15 }}>{money(r.amount)}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Chip kind={held ? 'warn' : 'ok'}>{held ? (r.how === 'bank' ? tr('ждёт проверки кассира') : tr('ещё не сдано в кассу')) : tr('принято кассой')}</Chip>
                <Text style={{ color: C.muted, fontSize: 12.5 }}>{dmH(r.at)}{r.note ? ' · ' + r.note : ''}</Text>
                {held && r.staff_id === uid ? <Tap onPress={() => Alert.alert(tr('Убрать отметку?'), money(r.amount), [{ text: tr('Нет'), style: 'cancel' }, { text: tr('Убрать'), style: 'destructive', onPress: async () => { try { await rpc('cash_hand_cancel', { p_id: r.id }); load(); } catch (e) { Alert.alert(tr('Не получилось'), xText(e)); } } }])} hitSlop={8} accessibilityRole="button"><Text style={{ color: '#b3261e', fontWeight: '700', fontSize: 13 }}>{tr('Убрать')}</Text></Tap> : null}
              </View>
            </View>); })}
        </Card>) : null}
      <HandSheet open={hand} onClose={() => setHand(false)} p={p} onDone={load} />
      {extras.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {extras.slice(0, 6).map((r, i) => (
            <View key={r.id} style={{ paddingVertical: 10, gap: 3, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(18,58,51,0.1)' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: GREEN, fontWeight: '800', fontSize: 16 }}>+{money(r.total)}</Text>
                <Text style={{ color: C.muted, fontSize: 12.5 }}>{dt(r.at)}</Text>
              </View>
              <Text style={{ color: C.ink, fontSize: 14 }}>{String(r.what || '').split('՝ ').slice(1).join('՝ ') || r.what}</Text>
              {r.cost ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Затраты')}{': '}{money(r.cost)}{' · '}{tr('Останется')}{': '}{money(r.total - r.cost)}</Text> : null}
              <Text style={{ color: C.muted, fontSize: 12.5 }}>{r.by_name}{' · '}{r.status === 'received' ? tr('Оплачено полностью') : r.left < r.total ? tr('Получено') + ' ' + money(r.total - r.left) : tr('Ожидается оплата')}</Text>
            </View>
          ))}
        </Card>
      ) : null}
      {rows && rows.length ? (
        <Card style={{ paddingVertical: 4 }}>
          {rows.slice(0, 6).map((r, i) => {
            const s = ST[r.status] || [r.status, 'note'];
            const a = r.amount_approved || r.amount_asked;
            return (
              <View key={r.id} style={{ paddingVertical: 10, gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(18,58,51,0.1)' }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{a == null ? (catName(r.cat) || r.purpose || tr('Запрос денег')) : money(a)}</Text>
                  <Text style={{ color: C.muted, fontSize: 12.5 }}>{dt(r.at)}</Text>
                </View>
                <Text style={{ color: C.muted, fontSize: 13.5 }}>{[a == null ? '' : (catName(r.cat) || r.purpose), ASKS_HOW[r.cat] ? (r.pay_how === 'transfer' ? tr('Переводом на карту') : tr('Из рук в руки')) : '', r.mine ? '' : tr(r.by || '')].filter(Boolean).join(' · ')}</Text>
                <Chip kind={s[1]}>{tr(s[0])}</Chip>
              </View>
            );
          })}
        </Card>
      ) : rows ? <Muted>{tr('По этому объекту запросов денег пока нет.')}</Muted> : null}
      <ReqSheet open={open} onClose={() => setOpen(false)} p={p} onDone={load} />
      <ExtraSheet open={xo} onClose={() => setXo(false)} p={p} onDone={load} />
    </>
  );
}

/* ---------- проверка качества и объёма ---------- */
export function QcCard({ ctx, p, msgs, reload }) {
  const { uid, st } = ctx;
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pend, setPend] = useState(0);
  const loadPend = useCallback(async () => { setPend((await pqAll()).filter((x) => x.place === p.id && x.tag === 'qc').length); }, [p.id]);
  useEffect(() => { loadPend(); return onPq(loadPend); }, [loadPend]);
  const have = (msgs || []).filter((m) => m.tag === 'qc' && m.path && m.stage === p.stage).length;
  const ok = p.qc_at && p.qc_stage === p.stage;
  const flush = async () => { try { const r = await pqFlush(uid); if (r.sent) await reload(); } catch (e) {} ctx.syncBox && ctx.syncBox(); };
  const add = async (item) => {
    try { await pqAdd({ place: p.id, tag: 'qc', ...item }); } catch (e) { return Alert.alert(tr('Не получилось'), tr('Не удалось сохранить. Попробуйте ещё раз.')); }
    flush();
  };
  const openCam = () => { if (!st.open) return Alert.alert(tr('Рабочий день'), tr('Сначала отметьте начало рабочего дня.')); setCam(true); };
  const onShot = async (uri) => {
    try {
      const fix = await getFix();
      let takenAt = Date.now();
      if (fix.t && fix.t > 1704067200000) takenAt = Math.round(fix.t);
      if (fix.mocked) { setCam(false); return Alert.alert(tr('Подмена местоположения'), tr('Отключите подмену местоположения и сфотографируйте снова.')); }
      const img = await preparePhoto(uri);
      setCam(false);
      await add({ kind: 'photo', uri: img.uri, mime: 'image/jpeg', fix, takenAt });
    } catch (e) { setCam(false); Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const pickFile = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true });
      if (r.canceled || !r.assets) return;
      for (const a of r.assets.slice(0, 5)) {
        if (a.size && a.size > 25 * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); continue; }
        await add({ kind: 'file', uri: a.uri, fname: a.name, mime: a.mimeType, size: a.size });
      }
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try { await rpc('place_qc_ok', { p_place: p.id, p_device: deviceId() }); flash(tr('Качество и объём подтверждены')); await reload(); ctx.load(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  if (ok) {
    return (
      <View style={{ borderRadius: 24, backgroundColor: C.okSoft, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="shield-checkmark" size={26} color={GREEN} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Качество и объём подтверждены')}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>{p.qc_by}{p.qc_at ? ' · ' + dt(p.qc_at) : ''}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={{ borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: C.glassLine, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.infoSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="shield-checkmark-outline" size={22} color={C.info} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr('Проверка качества и объёма')}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>{have ? tr('Приложено') + ': ' + have : pend ? tr('Ждёт связи') + ': ' + pend : tr('Приложите фото или акт, затем подтвердите')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn kind="ghost" icon="camera" title={tr('Фото')} onPress={openCam} style={{ flex: 1 }} />
        <Btn kind="ghost" icon="attach" title={tr('Файл')} onPress={pickFile} style={{ flex: 1 }} />
      </View>
      <Btn kind="dark" title={tr('Подтвердить качество и объём')} onPress={confirm} busy={busy} disabled={!have} />
      <CameraSheet visible={cam} title={tr('Фото для проверки')} onClose={() => setCam(false)} onShot={onShot} />
    </View>
  );
}
