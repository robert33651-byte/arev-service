// Новые 17 стадий Solar (записи 828, 836–840): что сделать на стадии, передача кому угодно, история каждой стадии.
// Стадии 20–25 проходит заявка, 26 — превращение в объект, 27–36 проходит объект. Правила — в базе (32v): stage_card, step_set, step_del, stage_pass.
// Пока переход не сделан (32w), stage_card отвечает on=false и экраны работают по-старому.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ScrollView, Modal, Pressable, Image, Alert, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Muted, Tap, Icon, flash, Skeleton } from './ui';
import { Icon3 } from './icons3';
import { StageDots } from './ui3';
import { tr } from './i18n';
import { hy } from './dir/hyname';
import { deviceId } from './device';
import { CameraSheet, uploadPhoto } from './photo';
import { openGallery, openFile } from './FileView';
import { MeasRow } from './MeasForm';

export const S0 = 20, S_OBJ = 26, S_END = 36;
export const isNew17 = (x) => !!x && x.firm === 'ae' && ((x.stage >= S0 && x.stage <= S_END) || (x.work_stage >= S0 && x.work_stage <= S_END));
// переход уже сделан: в справочнике есть новые стадии (st.obj из loadObjData)
export const isNewOn = (obj) => !!(obj && obj.defs && (obj.defs.ae || []).some((d) => d.idx === S0));
export const no17 = (idx) => idx - S0 + 1;
// название стадии по номеру; у Solar номера до 20 — прежние стадии
export function stageName(defsAll, p, i) {
  const a = defsAll || {}, k = p.hh || i >= 100 ? 'hh' : p.firm, L = (k === 'ae' && i < 20 && (a.ae0 || []).length ? a.ae0 : a[k]) || [];
  return (L.find((x) => x.idx === i) || {}).name || '';
}

const p2 = (n) => String(n).padStart(2, '0');
const dm = (at) => { const d = new Date(at); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2); };
const first = (n) => String(n || '').trim().split(' ')[0] || '—';
const isImg = (p) => /\.(jpe?g|png|webp|heic|gif)$/i.test(p || '');
const YN = [['yes', 'Нужна'], ['no', 'Не нужна']];
// t: c — выбор, t — текст, f — фото или файл, price — цена, meas — бланк, paid — деньги получены. if: показывать, когда выбрано
export const BLOCKS = {
  20: [{ k: 'src', t: 't', l: 'Откуда пришёл клиент', chips: ['Через знакомого', 'Реклама', 'Прежний клиент', 'Сам обратился'] }],
  21: [{ k: 'meas', t: 'meas', l: 'Бланк замера' }],
  22: [{ k: 'd3', t: 'c', s: '3D', l: 'Нужна 3D-модель?', o: YN }, { k: 'd3file', t: 'f', l: '3D-модель', if: ['d3', ['yes']] }, { k: 'price', t: 'price', l: 'Цена для клиента' }, { k: 'offer', t: 'f', l: 'Предложение клиенту', opt: 1 }],
  23: [{ k: 'pay', t: 'c', s: 'Как платит', l: 'Как платит клиент?', o: [['contract', 'По договору'], ['credit', 'В кредит']] }, { k: 'doc', t: 'f', l: 'Договор или бумага по кредиту' }],
  24: [{ k: 'tp', t: 'c', l: 'ՏՊ от ՀԷՑ', o: [['has', 'Уже есть'], ['apply', 'Подаём мы']] }, { k: 'tpfile', t: 'f', l: 'Документ ՏՊ', if: ['tp', ['has']] }, { k: 'app', t: 'f', l: 'Заявление в ՀԷՑ', opt: 1, if: ['tp', ['apply']] }],
  25: [{ k: 'fin', t: 'c', s: 'Поступление денег', l: 'Что получено?', o: [['advance', 'Предоплата'], ['credit', 'Кредит одобрен']] }],
  27: [{ k: 'crew', t: 'c', s: 'Визит', l: 'Как был визит?', o: [['yes', 'С бригадой'], ['no', 'Без бригады']] }, { k: 'photo', t: 'f', l: 'Фото с визита' }],
  28: [{ k: 'd3f', t: 'c', s: 'Полная 3D', l: 'Нужна полная 3D-модель?', o: YN }, { k: 'd3ffile', t: 'f', l: 'Полная 3D-модель', if: ['d3f', ['yes']] }],
  29: [{ k: 'mat', t: 't', l: 'Список материалов', multi: 1, or: 'matfile' }, { k: 'matfile', t: 'f', l: 'Или файл со списком', or: 'mat' }],
  30: [{ k: 'tpfile', t: 'f', l: 'Документ ՏՊ' }],
  31: [{ k: 'label', t: 'f', l: 'Фото этикетки панели' }, { k: 'photo', t: 'f', l: 'Фото товара', opt: 1 }],
  32: [{ k: 'photo', t: 'f', l: 'Фото работы' }],
  33: [{ k: 'photo', t: 'f', l: 'Фото проверки' }],
  34: [{ k: 'fdoc', t: 'c', s: 'Какие документы', l: 'Кому нужны документы?', o: [['hec', 'ՀԷՑ'], ['bank', 'Банку'], ['both', 'Обоим']] }, { k: 'hecfile', t: 'f', l: 'Документы для ՀԷՑ', if: ['fdoc', ['hec', 'both']] }, { k: 'bankfile', t: 'f', l: 'Документы для банка', if: ['fdoc', ['bank', 'both']] }],
  35: [{ k: 'inv', t: 'f', l: 'Фото инвертора' }, { k: 'mppt', t: 'f', l: 'Фото MPPT string' }, { k: 'login', t: 't', l: 'Логин инвертора', plain: 1 }, { k: 'pass', t: 't', l: 'Пароль инвертора', plain: 1 }, { k: 'final', t: 'f', l: 'Итоговое фото' }],
  36: [{ k: 'paid', t: 'paid', l: 'Все деньги получены', m: 'получить все деньги' }],
};
const LBL = {}; Object.keys(BLOCKS).forEach((s) => BLOCKS[s].forEach((b) => { LBL[s + b.k] = b; }));
export const missText = (card) => (card.miss || []).map((k) => { const b = LBL[card.stage + k]; return b ? tr(b.m || b.s || b.l).replace(/[?՞]/g, '') : k; }).join(', ');
const err = (e) => { const m = String((e && (e.error || e.message)) || e || ''); const T = { NEED_STEPS: 'Не всё заполнено на этой стадии.', NEED_TP: 'Без ՏՊ дальше нельзя. Исключение разрешает только директор.', NOT_HOLDER: 'Завершить стадию может только тот, у кого она сейчас.', NEED_PRICE: 'Сначала укажите цену для клиента.', STAGE_DONE: 'Стадия уже завершена, менять её нельзя.', TOO_MANY: 'Слишком много файлов.', NEED_STAFF: 'Выберите, кому передать.', BAD_AMOUNT: 'Неверная сумма.' }; const k = Object.keys(T).find((x) => m.includes(x)); return k ? tr(T[k]) : errText(e); };

export function useStageCard(lead, place, tick) {
  const [card, setCard] = useState(null);
  const load = useCallback(async () => { if (!lead && !place) return null; try { const r = await supabase.rpc('stage_card', { p_lead: lead || null, p_place: place || null }); const d = r && r.data && !r.data.error && r.data.on ? r.data : null; if (!r.error) setCard(d); return d; } catch (e) { return null; } }, [lead, place]);
  useEffect(() => { load(); }, [load, tick]);
  return [card, load];
}
// полоска: у заявки шесть стадий, у объекта одиннадцать; номера общие 1–17
export function StageLine({ card, name, onOpen, uid }) {
  const obj = card.stage >= S_OBJ, a = obj ? S_OBJ : S0, n = obj ? 11 : 6, mine = card.holder_id === uid, left = (card.miss || []).length;
  return (
    <View style={{ backgroundColor: '#fff', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <StageDots total={n} at={card.done ? n : card.stage - a} done={card.done} er={Array.from({ length: n }, (_, i) => !!(card.early || {})[a + i])} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Tap onPress={onOpen} accessibilityRole="button" accessibilityLabel={tr('Стадии')} style={{ flex: 1, minWidth: 0, gap: 2, minHeight: 44, justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{card.done ? tr('Работа завершена') : no17(card.stage) + '/17 · ' + name(card.stage)}</Text>
          {card.done ? null : <Text numberOfLines={1} style={{ color: mine && left ? C.warn : C.muted, fontSize: 12.5, fontWeight: mine ? '700' : '500' }}>{mine ? (left ? tr('Не хватает на стадии') + '՝ ' + missText(card) : tr('Можно завершать')) : tr('Сейчас стадия у') + ' ' + (card.role === 'worker' ? card.holder || tr('кассира') : first(card.holder || tr('кассира')) + (left ? ', ' + tr('не хватает на стадии') + '՝ ' + missText(card) : ''))}</Text>}
        </Tap>
        {card.done ? null : <Tap onPress={onOpen} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 15, borderRadius: 16, backgroundColor: mine ? C.sun : '#e8efeb', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: mine ? C.sunInk : C.pine, fontWeight: '800', fontSize: 14 }}>{mine ? (left ? tr('Заполнить') : tr('Завершить')) : tr('Открыть')}</Text></Tap>}
      </View>
    </View>
  );
}

/* ---------- один пункт стадии ---------- */
const Box = ({ done, opt, title, children }) => (
  <View style={{ backgroundColor: '#fff', borderRadius: 22, padding: 13, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={done ? C.ok : opt ? C.muted : C.warn} />
      <Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 16 }}>{title}</Text>
      {opt && !done ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('по желанию')}</Text> : null}
    </View>
    {children}
  </View>
);
const inp = { minHeight: 48, borderRadius: 14, backgroundColor: '#f1f5f3', paddingHorizontal: 12, paddingVertical: 10, color: C.ink, fontSize: 16 };
function TextBlock({ b, val, save, busy }) {
  const [v, setV] = useState(val || '');
  useEffect(() => { setV(val || ''); }, [val]);
  const ch = v.trim() !== String(val || '').trim();
  return (
    <View style={{ gap: 8 }}>
      {b.chips ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{b.chips.map((c) => { const t = tr(c), on = v.trim() === t; return <Tap key={c} onPress={() => { setV(t); save(t); }} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flexBasis: '47%', flexGrow: 1, minHeight: 46, borderRadius: 15, backgroundColor: on ? C.pine : '#f1f5f3', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 13.5, textAlign: 'center' }}>{t}</Text></Tap>; })}</View> : null}
      <TextInput value={v} onChangeText={setV} multiline={!!b.multi} maxLength={2000} autoCapitalize={b.plain ? 'none' : 'sentences'} autoCorrect={!b.plain} accessibilityLabel={tr(b.l)} placeholder={b.chips ? tr('или напишите сами') : tr('Напишите здесь')} placeholderTextColor="#7b8d87" style={[inp, b.multi && { minHeight: 110, textAlignVertical: 'top' }]} />
      {ch && v.trim() ? <Btn kind="dark" title={tr('Сохранить')} busy={busy} onPress={() => save(v.trim())} /> : null}
    </View>
  );
}
function PriceBlock({ has, can, save, busy }) {
  const [v, setV] = useState('');
  const n = parseInt(v, 10) || 0;
  if (!can) return <Muted>{has ? tr('Цена указана.') : tr('Цену укажет тот, у кого сейчас заявка.')}</Muted>;
  return (
    <View style={{ gap: 8 }}>
      {has ? <Muted>{tr('Цена указана. Чтобы изменить, впишите новую.')}</Muted> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><TextInput value={v.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} onChangeText={(t) => setV(t.replace(/\D/g, '').slice(0, 9))} keyboardType="number-pad" accessibilityLabel={tr('Цена для клиента')} placeholder="0" placeholderTextColor="#7b8d87" style={[inp, { flex: 1, minWidth: 0, fontSize: 20, fontWeight: '800' }]} /><Text style={{ color: C.muted, fontSize: 18 }}>֏</Text></View>
      {n > 0 ? <Btn kind="dark" title={tr('Сохранить')} busy={busy} onPress={() => save(String(n), () => setV(''))} /> : null}
    </View>
  );
}
function Files({ L, urls, del }) {
  const im = L.filter((x) => isImg(x.path)), rest = L.filter((x) => !isImg(x.path)), G = im.map((x) => ({ path: x.path, name: x.name, url: urls[x.path] }));
  const kill = (x) => del && x.mine && x.id ? <Tap onPress={() => del(x)} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr('Убрать файл')} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(16,48,42,0.74)', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={17} color="#fff" /></Tap> : null;
  return (
    <View style={{ gap: 8 }}>
      {im.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{im.map((x, i) => <View key={x.path}><Tap onPress={() => openGallery(G, i)} accessibilityRole="button" accessibilityLabel={tr('Открыть фото')} style={{ width: 84, height: 84, borderRadius: 15, overflow: 'hidden', backgroundColor: '#dbe5e0' }}>{urls[x.path] ? <Image source={{ uri: urls[x.path] }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}</Tap><View style={{ position: 'absolute', right: 4, top: 4 }}>{kill(x)}</View></View>)}</View> : null}
      {rest.map((x) => <View key={x.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Tap onPress={() => openFile({ path: x.path, name: x.name })} accessibilityRole="button" style={{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 14, backgroundColor: '#f1f5f3', flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12 }}><Icon name="document-text" size={20} color={C.info} /><Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14 }}>{x.name || tr('Файл')}</Text></Tap>{kill(x)}</View>)}
    </View>
  );
}

/* ---------- кому передать: любой, в том числе сам ---------- */
export function WhoSheet({ open, uid, title, next, btn, onClose, onGo, self = true }) {
  const [L, setL] = useState(null);
  const [pick, setPick] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) return; setPick(null); setNote(''); setL(null); supabase.rpc('place_people').then((r) => { const a = Array.isArray(r.data) ? r.data : []; const me = self ? [{ id: uid, name: tr('Оставить у себя'), me: 1 }] : []; setL(me.concat(a.filter((x) => x.id !== uid))); }, () => setL(self ? [{ id: uid, name: tr('Оставить у себя'), me: 1 }] : [])); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={!!open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,30,26,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: '#f4f8f6', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 10, maxHeight: '88%' }}>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 19 }}>{title}</Text>
          {next ? <Muted>{tr('Следующая стадия')}{'՝ '}{next}</Muted> : null}
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 6 }}>
            {!L ? <Skeleton rows={3} /> : L.map((x) => { const on = pick === x.id; return (
              <Tap key={x.id} onPress={() => setPick(x.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={x.name} style={{ minHeight: 52, borderRadius: 18, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: on ? C.pine : '#fff' }}>
                <Icon name={on ? 'checkmark-circle' : x.me ? 'person' : 'person-circle-outline'} size={24} color={on ? '#fff' : C.pine} /><Text style={{ flex: 1, color: on ? '#fff' : C.ink, fontWeight: '700', fontSize: 16 }}>{x.name}</Text>
              </Tap>); })}
          </ScrollView>
          <TextInput value={note} onChangeText={setNote} maxLength={300} placeholder={tr('Комментарий')} placeholderTextColor={C.muted} accessibilityLabel={tr('Комментарий')} style={[inp, { backgroundColor: '#fff' }]} />
          <Btn big title={btn} disabled={!pick} busy={busy} onPress={async () => { setBusy(true); try { await onGo(pick, note.trim() || null); } finally { setBusy(false); } }} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ---------- история стадии словами ---------- */
const VAL = { yes: 'нужна', no: 'не нужна', contract: 'по договору', credit: 'в кредит', has: 'уже есть', apply: 'подаём мы', advance: 'предоплата', hec: 'ՀԷՑ', bank: 'банку', both: 'обоим' };
export function stepText(s) {
  const b = LBL[s.stage + s.key], v = s.val || {};
  if (s.key === '_done') return s.stage === S_OBJ ? tr('Заявка стала объектом') : hy(first(s.by), 'nom') + ' ' + tr('завершил стадию') + (v.to ? (first(v.to) === first(s.by) ? '' : ', ' + tr('передал стадию') + ' ' + hy(first(v.to), 'dat')) : '') + (v.note ? ' «' + v.note + '»' : '');
  if (s.key === 'tp_ok') return hy(first(s.by), 'nom') + ' ' + tr('разрешил продолжить без ՏՊ');
  if (!b) return '';
  const val = b.t === 'c' ? (b.k === 'crew' ? (v.v === 'yes' ? tr('С бригадой') : tr('Без бригады')) : b.k === 'fin' ? tr(v.v === 'credit' ? 'Кредит одобрен' : 'Предоплата') : tr(VAL[v.v] || v.v)) + (v.to ? ', ' + tr('сделает') + ' ' + hy(first(v.to), 'nom') : '') : b.t === 't' ? v.v : '';
  return tr(b.s || b.l).replace(/[?՞]/g, '') + (val ? '՝ ' + val : '');
}
function History({ card, name, urls, lead, place, uid }) {
  const [op, setOp] = useState(null);
  const S = Array.from({ length: 17 }, (_, i) => S0 + i);
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 22, paddingVertical: 4, paddingHorizontal: 12 }}>
      {S.map((i) => { const L = (card.steps || []).filter((s) => s.stage === i), P = (card.pics || []).filter((x) => x.stage === i), past = card.done || i < card.stage || (card.early || {})[i], now = !card.done && i === card.stage, dn = L.filter((x) => x.key === '_done').at(-1), on = op === i, has = L.length || P.length || (i === 21 && card.meas);
        return (
          <View key={i} style={{ borderTopWidth: i > S0 ? 1 : 0, borderTopColor: C.line }}>
            <Tap onPress={() => setOp(on ? null : i)} disabled={!has} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={no17(i) + '. ' + name(i)} style={{ minHeight: 48, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: past ? (i < S_OBJ && card.stage >= S_OBJ ? '#a2b1aa' : C.ok) : now ? C.sun : '#eef3f0' }}>{past ? <Icon name="checkmark" size={16} color="#fff" /> : <Text style={{ color: now ? C.sunInk : C.muted, fontWeight: '800', fontSize: 12.5 }}>{no17(i)}</Text>}</View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: past || now ? C.ink : C.muted, fontWeight: now ? '800' : '600', fontSize: 14.5 }}>{name(i)}</Text>{dn ? <Text style={{ color: C.muted, fontSize: 12 }}>{dm(dn.at)}, {first(dn.by)}</Text> : null}</View>
              {has ? <Icon name={on ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} /> : null}
            </Tap>
            {on ? <View style={{ gap: 9, paddingBottom: 12, paddingLeft: 38 }}>
              {i === 21 ? <MeasRow lead={lead} place={place} uid={uid} canFill={false} style={{ backgroundColor: '#f1f5f3' }} /> : null}
              {L.filter((x) => !(x.val && x.val.path)).map((s) => <View key={s.id} style={{ gap: 1 }}><Text style={{ color: C.ink, fontSize: 14 }}>{stepText(s)}</Text><Text style={{ color: C.muted, fontSize: 11.5 }}>{dm(s.at)}, {first(s.by)}</Text></View>)}
              <Files urls={urls} L={L.filter((x) => x.val && x.val.path).map((x) => ({ path: x.val.path, name: x.val.name || tr((LBL[i + x.key] || {}).l || 'Файл') })).concat(P)} />
            </View> : null}
          </View>); })}
    </View>
  );
}

/* ---------- экран стадии ---------- */
export function StageWork({ ctx, lead, place, card, reload, name, onMoved, onManual }) {
  const { uid } = ctx;
  const [cam, setCam] = useState(null);
  const [busy, setBusy] = useState('');
  const [who, setWho] = useState(false);
  const [urls, setUrls] = useState({});
  const paths = card ? (card.steps || []).map((s) => s.val && s.val.path).concat((card.pics || []).map((x) => x.path)).filter((x) => x && isImg(x)).join('|') : '';
  useEffect(() => { const P = paths ? paths.split('|').filter((x) => !urls[x]) : []; if (!P.length) return undefined; let on = true; supabase.storage.from('photos').createSignedUrls(P, 3600).then((u) => { if (!on) return; const o = {}; ((u && u.data) || []).forEach((x) => { if (x && x.signedUrl && !x.error) o[x.path] = x.signedUrl; }); setUrls((p) => ({ ...p, ...o })); }, () => {}); return () => { on = false; }; }, [paths]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!card) return <Skeleton rows={4} />;
  const st = card.stage, cur = {}; (card.steps || []).forEach((s) => { if (s.stage === st && s.key !== '_done') (cur[s.key] || (cur[s.key] = [])).push(s); });
  const val = (k) => (cur[k] ? cur[k][cur[k].length - 1].val.v : undefined);
  const set = async (k, v, ok) => { setBusy(k); try { await rpc('step_set', { p_lead: lead && !place ? lead : null, p_place: place || null, p_stage: st, p_key: k, p_val: v }); if (ok) ok(); await reload(); } catch (e) { Alert.alert(tr('Не получилось'), err(e)); } finally { setBusy(''); } };
  const shot = async (uri) => { const k = cam; setCam(null); setBusy(k); try { const p = (await uploadPhoto(uri, uid, 'stage')).path; await set(k, { path: p }); } catch (e) { Alert.alert(tr('Не получилось'), err(e)); setBusy(''); } };
  const file = async (k) => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['*/*'], multiple: true, copyToCacheDirectory: true }); if (r.canceled || !r.assets) return;
      const { upFile, extOf } = require('./LeadsScreen'); let n = 0;
      for (const a of r.assets.slice(0, 6)) { if (a.size && a.size > 25 * 1024 * 1024) { Alert.alert(tr('Файл слишком большой'), tr('Можно до 25 МБ')); continue; } setBusy(k); const p = await upFile(a.uri, uid, 's' + (n++), extOf(a.name, 'bin'), a.mimeType); await set(k, { path: p, name: a.name }); }
    } catch (e) { Alert.alert(tr('Не получилось'), err(e)); } finally { setBusy(''); }
  };
  const del = (x) => Alert.alert(tr('Убрать файл?'), x.name || '', [{ text: tr('Нет'), style: 'cancel' }, { text: tr('Убрать'), style: 'destructive', onPress: async () => { try { await rpc('step_del', { p_id: x.id }); await reload(); } catch (e) { Alert.alert(tr('Не получилось'), err(e)); } } }]);
  const go = async (to, note) => {
    try { const r = await rpc('stage_pass', { p_lead: place ? null : lead, p_place: place || null, p_to: to, p_note: note, p_device: deviceId() }); setWho(false); flash(r && r.place_id ? tr('Заявка стала объектом') : r && r.done ? tr('Работа завершена') : tr('Готово')); await reload(); if (onMoved) onMoved(r || {}, to); }
    catch (e) { Alert.alert(tr('Не получилось'), err(e)); }
  };
  const miss = card.miss || [], mine = card.can, last = st === S_END, toObj = st === 25;
  const block = (b) => {
    if (b.if && !b.if[1].includes(val(b.if[0]))) return null;
    if (b.t === 'meas') return <MeasRow key="meas" lead={card.lead_id} uid={uid} onSaved={reload} style={{ borderRadius: 22 }} />;
    const fs = b.t === 'f' ? (cur[b.k] || []).map((s) => ({ id: s.id, path: s.val.path, name: s.val.name || tr(b.l), mine: s.mine })).concat(b.k === 'photo' ? (card.pics || []).filter((x) => x.stage === st) : []) : null;
    const done = b.t === 'f' ? fs.length > 0 : b.t === 'price' ? card.price : b.t === 'paid' ? !miss.includes('paid') : val(b.k) !== undefined, okOr = b.or && !done && (cur[b.or] || []).length > 0, okTp = st === 30 && !done && card.tp;
    return (
      <Box key={b.k} title={tr(b.l)} done={done} opt={b.opt || okOr || okTp}>
        {okTp ? <Muted>{tr('Разрешено продолжить без ՏՊ. Документ можно приложить позже.')}</Muted> : null}
        {b.t === 'c' ? <View style={{ flexDirection: 'row', gap: 8 }}>{b.o.map(([v, l]) => { const on = val(b.k) === v; return <Tap key={v} onPress={() => (on ? null : set(b.k, { v }))} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(l)} style={{ flex: 1, minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: on ? C.pine : '#f1f5f3' }}><Text style={{ color: on ? '#fff' : C.ink, fontWeight: '800', fontSize: 14, textAlign: 'center' }}>{tr(l)}</Text></Tap>; })}</View> : null}
        {b.k === 'd3' && val('d3') === 'yes' && cur.d3.at(-1).val.to ? <Muted>{tr('Уведомление отправлено')}{'՝ '}{cur.d3.at(-1).val.to}</Muted> : null}
        {b.t === 't' ? <TextBlock b={b} val={val(b.k)} busy={busy === b.k} save={(v) => set(b.k, { v })} /> : null}
        {b.t === 'price' ? <PriceBlock has={card.price} can={mine} busy={busy === 'price'} save={(v, ok) => set('price', { v }, ok)} /> : null}
        {b.t === 'paid' ? <Muted>{done ? tr('Ожидаемых оплат не осталось.') : tr('Ещё есть неполученная оплата. Как только касса отметит её, стадию можно закрыть.')}</Muted> : null}
        {b.t === 'f' ? <>
          <Files L={fs} urls={urls} del={del} />
          <View style={{ flexDirection: 'row', gap: 8 }}>{[['camera', 'Сфотографировать', () => setCam(b.k)], ['attach', 'Файл', () => file(b.k)]].map(([ic, l, on]) => <Tap key={ic} onPress={on} disabled={!!busy} accessibilityRole="button" accessibilityLabel={tr(l) + ': ' + tr(b.l)} style={{ flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: '#e8efeb', flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, opacity: busy && busy !== b.k ? 0.5 : 1 }}>{busy === b.k && ic === 'camera' ? <ActivityIndicator color={C.pine} /> : <Icon name={ic} size={20} color={C.pine} />}<Text numberOfLines={1} style={{ color: C.pine, fontWeight: '800', fontSize: 13.5, flexShrink: 1 }}>{tr(l)}</Text></Tap>)}</View>
        </> : null}
      </Box>);
  };
  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }}>
        <View style={{ gap: 2, paddingHorizontal: 2 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>{card.done ? tr('Готово') : tr('Стадия') + ' ' + no17(st) + '/17'}{card.num ? ' · ' + tr('заявка') + ' № ' + card.num : ''}</Text>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 21 }}>{card.done ? tr('Работа завершена') : name(st)}</Text>
          <Muted>{card.done || !card.holder ? '' : tr('Сейчас стадия у') + ' ' + card.holder}{card.src ? (card.done || !card.holder ? '' : ' · ') + tr('клиент пришёл') + '՝ ' + card.src : ''}</Muted>
        </View>
        {card.done ? null : (BLOCKS[st] || []).map(block)}
        {!card.done && st === 30 && miss.length ? <View style={{ backgroundColor: C.sunSoft, borderRadius: 18, padding: 12 }}><Text style={{ color: C.ink, fontSize: 13.5, lineHeight: 19 }}>{tr('Без ՏՊ доставка и стройка не откроются. Исключение может разрешить только директор.')}</Text>{card.role === 'admin' ? <Btn style={{ marginTop: 10 }} kind="dark" title={tr('Разрешить без ՏՊ')} busy={busy === 'tp_ok'} onPress={() => Alert.alert(tr('Разрешить продолжить без ՏՊ?'), tr('Откроются доставка и следующие стадии.'), [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Разрешаю'), onPress: () => set('tp_ok', {}) }])} /> : null}</View> : null}
        <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16.5, marginTop: 6, paddingHorizontal: 2 }}>{tr('Все стадии')}</Text>
        <History card={card} name={name} urls={urls} lead={card.lead_id} place={place} uid={uid} />
        {onManual ? <Btn kind="ghost" title={tr('Поставить другую стадию вручную')} onPress={onManual} /> : null}
      </ScrollView>
      {card.done ? null : <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 6, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: C.line }}>
        {!mine ? <Muted style={{ textAlign: 'center' }}>{tr('Завершить стадию может только тот, у кого она сейчас.')}</Muted> : <>
          {miss.length ? <Text style={{ color: C.warn, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>{tr('Не хватает на стадии')}{'՝ '}{missText(card)}</Text> : null}
          <Btn big title={last ? tr('Завершить работу') : toObj ? tr('Сделать объектом') : tr('Завершить стадию')} disabled={miss.length > 0} busy={busy === '_go'} onPress={() => (last ? Alert.alert(tr('Завершить работу по объекту?'), '', [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Завершить работу'), onPress: () => go(null, null) }]) : setWho(true))} />
        </>}
      </View>}
      <WhoSheet open={who} uid={uid} self={card.role !== 'admin'} title={toObj ? tr('Кто поведёт объект?') : tr('Кому передать?')} next={toObj ? name(27) : name(Array.from({ length: 16 }, (_, i) => S0 + 1 + i).find((i) => i > st && !(card.early || {})[i]) || S_END)} btn={toObj ? tr('Сделать объектом') : tr('Завершить стадию')} onClose={() => setWho(false)} onGo={go} />
      <CameraSheet visible={!!cam} title={cam ? tr((LBL[st + cam] || {}).l || 'Фото') : ''} onClose={() => setCam(null)} onShot={shot} />
    </View>
  );
}
export function StageSheet17({ open, onClose, title, ...p }) {
  return (
    <Modal visible={!!open} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#eef4f1' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff' }}>
          <Tap onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('Закрыть')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={26} color={C.ink} /></Tap>
          <Text numberOfLines={1} style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 18 }}>{title}</Text>
        </View>
        {open ? <StageWork {...p} /> : null}
      </View>
    </Modal>
  );
}
