// Стикеры ленты объекта: иллюстрации с подписью (бригада, техника, материал, получил деньги, доп. работа).
// В ленте стикер крупный и без сумм; поля и суммы — в окне по нажатию. Суммы отдаёт сервер (sticker_detail)
// только директору, кассиру, ответственному за объект и автору записи.
import { PhotoPick, ReqPhotos, attachToReq } from './ReqPhotos';
import React, { useEffect, useState } from 'react';
import { View, Text, Image, Modal, Pressable, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { deviceId } from './device';
import { C, Tap, Icon, Muted, Btn, flash } from './ui';
import { tr } from './i18n';
import { kindsOf } from './office';

const p2 = (n) => String(n).padStart(2, '0');
const hm = (ts) => { const d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const money = (n) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU') + ' ֏');
const digits = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0;

// картинки стикеров (подпись уже нарисована на картинке)
export const IMG = {
  crew: require('../assets/stickers/crew.png'), mech: require('../assets/stickers/mech.png'), mat: require('../assets/stickers/mat.png'),
  cash: require('../assets/stickers/cash.png'), extra: require('../assets/stickers/extra.png'), fuel: require('../assets/stickers/fuel.png'),
  lead: require('../assets/stickers/lead.png'),
};
// пропорции картинок заданы числами: на телефоне расчёт по файлу давал картинку во весь экран
const RATIO = { crew: 1.62, mech: 1.241, mat: 1.07, cash: 1.218, extra: 1.07, fuel: 1.34, lead: 1.07 };
const SW = 190;
// какой стикер у записи ленты
export const stickerKey = (refKind, cat) => (refKind === 'hand' ? 'cash' : refKind === 'extra' ? 'extra' : refKind === 'lead' ? 'lead' : cat === 'crew' ? 'crew' : cat === 'machinery' ? 'mech' : cat === 'fuel' ? 'fuel' : 'mat');
// порядок в панели
export const PANEL = ['crew', 'mech', 'mat', 'cash', 'extra', 'lead'];
const PANEL_CAP = { fuel: 'Топливо', crew: 'Строительная бригада', mech: 'Механизм', mat: 'Не хватает материала', cash: 'Получил деньги', extra: 'Дополнительная работа', lead: 'Новая заявка' };
// текст стикера заявки хранится как «Նոր հայտ · …» (касса и старая админка показывают его строкой); под картинкой начало лишнее
export const leadTitle = (b) => String(b || '').replace(/^Նոր հայտ\s*·\s*/, '');

// состояния: [подпись, цвет точки]
const ST_REQ = {
  new: ['У кассира', C.info], forwarded: ['У директора', C.warn], waiting: ['Директор просит подождать', C.warn], approved: ['Одобрено', C.ok],
  rejected: ['Отклонено', C.bad], paid: ['Деньги выданы', C.ok], cancelled: ['Отменено', C.muted], noted: ['Записано в план объекта', C.info],
};
const ST_EXTRA = { request: ['Заявка', C.warn], doing: ['Выполняется', C.info], done: ['Сдано', C.ok] };
const ST_HAND = { held: ['Не сдано в кассу', C.warn], accepted: ['Принято кассой', C.ok], cancelled: ['Отметка снята', C.muted] };
// заявка из объекта: на каком она шаге (сервер отдаёт одним словом, без сумм — _lead_st)
const ST_LEAD = {
  meas: ['Ждёт замера', C.warn], sent: ['Замер сделан, у кассира', C.info], bank: ['Заявка в банке', C.info], confirm: ['Ждёт подтверждения работника', C.warn],
  fix: ['Исправляет кассир', C.warn], hold: ['Заявка отложена', C.muted], object: ['Стала объектом', C.ok], closed: ['Не состоялась', C.bad],
};
const stOf = (kind, st) => ((kind === 'lead' ? ST_LEAD : kind === 'req' ? ST_REQ : kind === 'hand' ? ST_HAND : ST_EXTRA)[st]) || [st || '', C.muted];

/* ---------- стикер в ленте ---------- */
export function StickerCard({ m, st, cat, me, onOpen }) {
  const k = stickerKey(m.ref_kind, cat);
  const [lbl, dot] = stOf(m.ref_kind, st);
  const title = m.ref_kind === 'hand' ? '' : m.ref_kind === 'lead' ? leadTitle(m.body) : m.body || '';
  return (
    <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={tr(PANEL_CAP[k]) + '. ' + title + '. ' + tr(lbl)}
      style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '88%', alignItems: me ? 'flex-end' : 'flex-start', gap: 4, paddingVertical: 4 }}>
      <Image source={IMG[k]} style={{ width: SW, height: Math.round(SW / (RATIO[k] || 1.2)) }} resizeMode="contain" />
      {title ? <Text numberOfLines={2} style={{ color: C.ink, fontWeight: '800', fontSize: 15.5 }}>{title}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} />
        <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13.5 }}>{tr(lbl)}</Text>
        <Icon name="chevron-forward" size={16} color={C.muted} />
      </View>
      <Text style={{ color: C.muted, fontSize: 11.5 }}>{m.by_name}{' · '}{hm(m.at)}</Text>
    </Tap>
  );
}

/* ---------- панель выбора стикера ---------- */
// fuel: топливо просят только через офис, поэтому стикер есть только в нём и стоит первым
// own: «наш объект» — клиента нет, новой заявки от него быть не может
export function StickerPanel({ open, onClose, onPick, fuel, own }) {
  return (
    <Modal visible={!!open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 20, maxHeight: '86%' }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(18,58,51,0.2)', marginBottom: 8 }} />
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 18, paddingHorizontal: 4, paddingBottom: 6 }}>{tr('Стикеры')}</Text>
          <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, paddingBottom: 6 }}>
            {(fuel ? ['fuel', ...PANEL] : PANEL).filter((k) => k !== 'lead' || !own).map((k) => (
              <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityLabel={tr(PANEL_CAP[k])} style={{ width: '48.5%', backgroundColor: '#fff', borderRadius: 20, padding: 8, alignItems: 'center', justifyContent: 'center', minHeight: 130 }}>
                <Image source={IMG[k]} style={{ width: '100%', height: 118 }} resizeMode="contain" />
              </Tap>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- вид расхода теми же картинками: выдача из кассы и задание с деньгами (директор) ---------- */
const KCAP = { crew: 'Работа бригады', machinery: 'Техника', materials: 'Материалы', fuel: 'Топливо', '': 'Другое' };
// подпись нарисована на самой картинке: в маленькой плитке показываем только рисунок (PART — его доля по высоте)
const PART = { crew: 0.655, mech: 0.76, mat: 0.66, fuel: 0.79 };
const Pic = ({ k, w }) => { const h = w / RATIO[k], q = Math.min(1, (w * 0.59) / (h * PART[k])); return <View style={{ height: h * PART[k] * q, overflow: 'hidden' }}><Image source={IMG[k]} style={{ width: w * q, height: h * q }} resizeMode="contain" /></View>; };
export function KindRow({ p, value, onChange, small }) {
  const L = kindsOf(p);
  if (!L.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {L.map((k) => { const on = (value || '') === k && (value != null); return (
        <Tap key={k || 'x'} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(KCAP[k])} style={{ flex: 1, minWidth: 0, minHeight: small ? 74 : 92, borderRadius: 18, borderWidth: 2, borderColor: on ? C.pine : 'transparent', backgroundColor: on ? '#e3f0e8' : '#f3f6f5', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 3 }}>
          <View style={{ height: small ? 38 : 52, justifyContent: 'center', alignItems: 'center' }}>{k ? <Pic k={stickerKey('req', k)} w={small ? 66 : 88} /> : <Icon name="ellipsis-horizontal" size={small ? 24 : 30} color={C.pine} />}</View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: C.ink, fontWeight: '800', fontSize: 12.5 }}>{tr(KCAP[k])}</Text>
        </Tap>); })}
    </View>
  );
}

/* ---------- общие кусочки окон ---------- */
const Sheet = ({ open, onClose, children }) => (
  <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
      <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '92%' }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>{children}</ScrollView>
      </Pressable>
    </Pressable>
  </Modal>
);
const Head = ({ k, sub }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Image source={IMG[k]} style={{ width: 84, height: 68 }} resizeMode="contain" />
    <View style={{ flex: 1 }}>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{tr(PANEL_CAP[k])}</Text>
      {sub ? <Muted numberOfLines={1}>{sub}</Muted> : null}
    </View>
  </View>
);
const Fld = ({ label, value, onChangeText, numeric, multiline, placeholder, suffix }) => (
  <View style={{ gap: 4 }}>
    <Text style={{ color: C.muted, fontSize: 13 }}>{label}</Text>
    <View style={{ minHeight: numeric ? 52 : 48, borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TextInput value={value} onChangeText={onChangeText} keyboardType={numeric ? 'numeric' : 'default'} multiline={!!multiline} placeholder={placeholder || (numeric ? '0' : '')} placeholderTextColor={C.muted} accessibilityLabel={label}
        style={{ flex: 1, color: C.ink, fontSize: numeric ? 19 : 15.5, fontWeight: numeric ? '800' : '600', paddingVertical: 8, maxHeight: 100 }} />
      {suffix ? <Text style={{ color: C.muted, fontWeight: '800', fontSize: 17 }}>{suffix}</Text> : null}
    </View>
  </View>
);
const HowRow = ({ how, setHow }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {[['cash', 'Из рук в руки'], ['transfer', 'Переводом на карту']].map(([k, l]) => (
      <Tap key={k} onPress={() => setHow(k)} accessibilityRole="button" accessibilityState={{ selected: how === k }} style={{ flex: 1, minHeight: 48, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: how === k ? C.pine : '#fff', paddingHorizontal: 8 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: how === k ? '#fff' : C.ink, fontWeight: '700', fontSize: 15 }}>{tr(l)}</Text>
      </Tap>
    ))}
  </View>
);

/* ---------- окно нового стикера: бригада, механизм, материал (запрос денег по объекту) ---------- */
const FORM = {
  crew: { cat: 'crew', who: 'Кто бригада', more: 'Какие работы', how: true },
  mech: { cat: 'machinery', who: 'Какая техника', more: 'Сколько дней или часов', how: true },
  mat: { cat: 'materials', who: 'Что нужно', more: null, how: true },
  fuel: { cat: 'fuel', who: null, more: null, how: false },
};
export function StickerForm({ kind, p, onClose, onDone }) {
  const cfg = FORM[kind];
  const [who, setWho] = useState('');
  const [more, setMore] = useState('');
  const [amount, setAmount] = useState('');
  const [how, setHow] = useState('cash');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [pics, setPics] = useState([]);
  useEffect(() => { if (kind) { setWho(''); setMore(''); setAmount(''); setHow('cash'); setNote(''); setPics([]); } }, [kind]);
  if (!cfg) return null;
  const sum = digits(amount);
  const go = async () => {
    if (busy) return;
    if (cfg.who && !who.trim()) return Alert.alert(tr(cfg.who), tr('Заполните это поле'));
    if (!sum) return Alert.alert(tr('Сумма'), tr('Укажите сумму'));
    setBusy(true);
    try {
      const parts = [more.trim() && (tr(cfg.more) + ': ' + more.trim()), note.trim()].filter(Boolean).join(' · ');
      const made = await rpc('req_create_obj', { p_place: p.id, p_cat: cfg.cat, p_amount: sum, p_how: cfg.how ? how : 'cash', p_note: parts || null, p_device: deviceId(), p_voice: null, p_title: who.trim() });
      if (pics.length && made && made.id) { try { await attachToReq(made.id, pics); } catch (e) { Alert.alert(tr('Запрос отправлен'), tr('Но фото прикрепить не получилось. Откройте запрос и прикрепите ещё раз.')); } }
      onClose(); flash(tr(cfg.how && how === 'transfer' ? 'Записано в план объекта' : 'Запрос отправлен кассиру')); onDone();
    } catch (e) { Alert.alert(tr('Не получилось'), errText(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!kind} onClose={onClose}>
      <Head k={kind} sub={p.name} />
      {cfg.who ? <Fld label={tr(cfg.who)} value={who} onChangeText={setWho} multiline={kind === 'mat'} /> : null}
      {cfg.more ? <Fld label={tr(cfg.more)} value={more} onChangeText={setMore} /> : null}
      <Fld label={tr(kind === 'mat' || kind === 'fuel' ? 'Сколько денег нужно' : 'Планируемая сумма')} value={amount} onChangeText={setAmount} numeric suffix={'֏'} />
      {cfg.how ? <HowRow how={how} setHow={setHow} /> : null}
      <Fld label={tr('Комментарий')} value={note} onChangeText={setNote} />
      <PhotoPick items={pics} setItems={setPics} busy={busy} />
      <Btn big title={tr('Отправить')} onPress={go} busy={busy} disabled={(!!cfg.who && !who.trim()) || !sum} />
      <Muted style={{ textAlign: 'center' }}>{cfg.how && how === 'transfer' ? tr('Перевод записывается в план объекта, подтверждение не нужно.') : tr('Запрос идёт кассиру, затем директору. Вы увидите каждый этап и получите уведомление.')}</Muted>
    </Sheet>
  );
}

/* ---------- окно стикера из ленты ---------- */
const XERR = { FORBIDDEN: 'Изменить может ответственный, кассир или директор', BAD_STATE: 'Неверное состояние', BAD_COST: 'Проверьте сумму', BAD_AMOUNT: 'Проверьте сумму', NOT_FOUND: 'Запись не найдена', NOT_EDITABLE: 'Эту запись уже нельзя менять' };
const xText = (e) => { const t = (e && (e.error || e.message)) || ''; for (const k of Object.keys(XERR)) if (t.includes(k)) return tr(XERR[k]); return errText(e); };
const CATN = { crew: 'Строительная бригада', machinery: 'Механизм', materials: 'Не хватает материала', fuel: 'Топливо' };

export function StickerSheet({ m, cat, onClose, onChanged, onLead }) {
  const [d, setD] = useState(null);
  const [bad, setBad] = useState(false);
  const [state, setState] = useState(null);
  const [a, setA] = useState('');      // ожидаемые затраты (доп. работа) или планируемая сумма (запись в плане)
  const [b, setB] = useState('');      // фактические затраты
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!m) return undefined;
    let on = true; setD(null); setBad(false);
    supabase.rpc('sticker_detail', { p_msg: m.id }).then((r) => {
      if (!on) return;
      if (r.error || !r.data || r.data.error) { setBad(true); return; }
      const x = r.data; setD(x); setState(x.st);
      if (x.kind === 'extra') { setA(x.cost ? String(x.cost) : ''); setB(x.fact ? String(x.fact) : ''); }
      else { setA(x.asked ? String(x.asked) : ''); setB(x.fact ? String(x.fact) : ''); }
    }, () => { if (on) setBad(true); });
    return () => { on = false; };
  }, [m && m.id]);
  const k = m ? stickerKey(m.ref_kind, cat) : 'mat';
  const save = async () => {
    if (!d || busy) return;
    setBusy(true);
    try {
      if (d.kind === 'extra') {
        const x = { p_id: m.ref_id };
        if (state !== d.st) x.p_state = state;
        if (digits(a) !== (d.cost || 0)) x.p_cost = digits(a);
        if (digits(b) !== (d.fact || 0)) x.p_fact = digits(b);
        if (Object.keys(x).length > 1) await rpc('extra_update', x);
      } else {
        const x = { p_id: m.ref_id };
        if (digits(a) !== (d.asked || 0)) x.p_plan = digits(a);
        if (digits(b) !== (d.fact || 0)) x.p_fact = digits(b);
        if (Object.keys(x).length > 1) await rpc('req_note_update', x);
      }
      flash(tr('Сохранено')); onChanged && onChanged(); onClose();
    } catch (e) { Alert.alert(tr('Не получилось'), xText(e)); } finally { setBusy(false); }
  };
  const line = (label, val) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38, gap: 10 }}>
      <Text style={{ flex: 1, color: C.muted, fontSize: 14 }}>{label}</Text>
      <Text style={{ color: C.ink, fontWeight: '800', fontSize: d && d.kind === 'lead' ? 15 : 17, flexShrink: 1, textAlign: 'right' }}>{val}</Text>
    </View>
  );
  const box = (c) => <View style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 4 }}>{c}</View>;
  return (
    <Sheet open={!!m} onClose={onClose}>
      {m ? <Head k={k} sub={d && d.kind === 'req' && CATN[d.cat] && tr(CATN[d.cat]) !== tr(PANEL_CAP[k]) ? tr(CATN[d.cat]) : ''} /> : null}
      {m && m.ref_kind !== 'hand' ? <Text numberOfLines={3} style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>{m.ref_kind === 'lead' ? leadTitle(m.body) : m.body}</Text> : null}
      {bad ? <Muted>{tr('Не удалось открыть. Проверьте связь и попробуйте ещё раз.')}</Muted> : !d ? <ActivityIndicator color={C.pine} style={{ paddingVertical: 24 }} /> : (
        <>
          <Muted>{d.by}{' · '}{String(new Date(d.at).getDate()).padStart(2, '0') + '.' + String(new Date(d.at).getMonth() + 1).padStart(2, '0')}{', '}{hm(d.at)}</Muted>
          {d.kind === 'extra' && d.can_edit ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {Object.keys(ST_EXTRA).map((s) => (
                <Tap key={s} onPress={() => setState(s)} accessibilityRole="button" accessibilityState={{ selected: state === s }} style={{ flex: 1, minHeight: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: state === s ? C.pine : '#fff' }}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: state === s ? '#fff' : C.ink, fontWeight: '800', fontSize: 14.5 }}>{tr(ST_EXTRA[s][0])}</Text>
                </Tap>
              ))}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: stOf(d.kind, d.st)[1] }} />
              <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{tr(stOf(d.kind, d.st)[0])}</Text>
            </View>
          )}
          {d.kind === 'lead' ? box(<>{line(tr('Клиент'), d.client_name || '—')}{d.phone ? line(tr('Телефон'), d.phone) : null}{d.address ? line(tr('Адрес'), d.address) : null}{d.holder_name ? line(tr('На руках у'), String(d.holder_name).split(' ')[0]) : null}</>) : null}
          {d.kind === 'lead' && onLead ? <Btn big title={d.place_id ? tr('Открыть новый объект') : tr('Открыть заявку')} onPress={() => { onClose(); onLead(d); }} /> : null}
          {!d.can_money ? null : d.kind === 'hand' ? (
            box(<>{line(tr('Сумма'), money(d.amount))}{line(tr('Способ'), d.how === 'bank' ? tr('Переводом на карту') : tr('Из рук в руки'))}{d.note ? line(tr('Комментарий'), d.note) : null}</>)
          ) : d.kind === 'req' && !d.can_edit ? (
            box(<>{line(tr('Запрошено'), money(d.asked))}{d.approved != null ? line(tr('Одобрено'), money(d.approved)) : null}{d.fact != null ? line(tr('Выдано'), money(d.fact)) : null}{d.how === 'transfer' ? line(tr('Способ'), tr('Переводом на карту')) : null}</>)
          ) : d.kind === 'req' ? (
            <>
              <Fld label={tr('Планируемая сумма')} value={a} onChangeText={setA} numeric suffix={'֏'} />
              <Fld label={tr('Фактически потрачено')} value={b} onChangeText={setB} numeric suffix={'֏'} />
            </>
          ) : (
            <>
              {box(line(tr('Цена для клиента'), money(d.price)))}
              {d.can_edit ? <Fld label={tr('Ожидаемые затраты')} value={a} onChangeText={setA} numeric suffix={'֏'} /> : line(tr('Ожидаемые затраты'), money(d.cost))}
              {d.can_edit ? <Fld label={tr('Фактические затраты')} value={b} onChangeText={setB} numeric suffix={'֏'} /> : line(tr('Фактические затраты'), money(d.fact))}
            </>
          )}
          {d.kind === 'req' && m && m.ref_id ? <ReqPhotos reqId={m.ref_id} ownerId={m.staff_id} canAdd={d.st !== 'cancelled' && d.st !== 'rejected'} /> : null}
          {d.can_edit ? <Btn big title={tr('Сохранить')} onPress={save} busy={busy} /> : <Btn big kind="ghost" title={tr('Закрыть')} onPress={onClose} />}
        </>
      )}
    </Sheet>
  );
}
