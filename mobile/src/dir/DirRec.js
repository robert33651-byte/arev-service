// Одна запись о деньгах (приход или расход) листом снизу: сумма, дата, кто, за что, объект, комментарии и фото.
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Modal, Pressable } from 'react-native';
import { supabase } from '../supabase';
import { C, Tap, Icon } from '../ui';
import { FIRM } from '../ui3';
import { Thumbs } from '../Thumbs';
import { tr } from '../i18n';
import { money } from './DirReqCard';

const p2 = (n) => String(n).padStart(2, '0');
const full = (t) => { if (!t) return ''; const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() + ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const how = (h) => (h === 'bank' ? tr('перевод') : h === 'cash' ? tr('оплата') : '');
const firmName = (f) => (FIRM[f] || {}).name || '';
const rows = (a) => a.filter((x) => x[1]);

// расход: оплаченный запрос денег
export const recOut = (r, pn) => ({
  k: 'o' + r.id, title: String(r.purpose || '').split(' · ')[0] || tr('Расход'), amount: +r.amount_approved || +r.amount_asked || 0, out: true, reqId: r.id, placeId: r.place_id,
  rows: rows([[tr('Выдано'), full(r.paid_at)], [tr('Запрошено'), full(r.created_at)], [tr('Кто просил'), r.requester_name], [tr('Одобрил'), r.decided_by], [tr('Объект'), pn(r.place_id)], [tr('Фирма'), firmName(r.firm)], [tr('Способ'), how(r.pay_how)]]),
  note: String(r.purpose || ''),
});
// приход: оплата клиента
export const recIn = (l, pn) => ({
  k: 'i' + l.id, title: tr('Оплата клиента'), amount: +l.amount || 0, out: false, placeId: l.place_id,
  rows: rows([[tr('Дата'), full(l.at || l.t)], [tr('Объект'), pn(l.place_id)], [tr('Источник'), l.source], [tr('Способ'), how(l.how)], [tr('Принял'), l.by_name], [tr('Фирма'), firmName(l.firm)]]),
  note: String(l.note || ''),
});
// запись кассы: приход в кассу или выдача из неё
export const recCash = (x, pn) => ({
  k: 'c' + x.id, title: String(x.purpose || x.partner || (x.kind === 'topup' ? tr('Приход') : tr('Выдача'))), amount: +x.amount || 0, out: x.kind !== 'topup', placeId: x.place_id,
  rows: rows([[tr('Дата'), full(x.at || x.t)], [x.kind === 'topup' ? tr('От кого') : tr('Кому'), x.staff_name], [tr('Записал'), x.by_name], [tr('Партнёр'), x.partner], [tr('Объект'), pn(x.place_id)], [tr('Фирма'), x.firm === 'common' ? tr('Общее') : firmName(x.firm)]]),
  note: String(x.note || ''),
});

export function RecSheet({ rec, onClose, onObj }) {
  const [log, setLog] = useState(null);
  useEffect(() => {
    setLog(null);
    if (!rec || !rec.reqId) return undefined;
    let on = true;
    supabase.from('cash_request_log').select('kind,body,path,actor_name,at').eq('request_id', rec.reqId).in('kind', ['text', 'photo']).order('at', { ascending: true }).limit(60)
      .then((q) => { if (on) setLog(q.error ? [] : (q.data || [])); });
    return () => { on = false; };
  }, [rec && rec.k]);
  if (!rec) return null;
  const notes = (log || []).filter((e) => e.kind === 'text' && e.body), photos = (log || []).filter((e) => e.kind === 'photo' && e.path).map((e) => ({ path: e.path, kind: 'photo', by: e.actor_name, at: e.at }));
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <View onStartShouldSetResponder={() => true} style={{ maxHeight: '86%', backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d5ddd9', marginBottom: 8 }} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 18, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <Text style={{ flex: 1, color: C.ink, fontSize: 17, fontWeight: '800' }}>{rec.title}</Text>
              <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Закрыть')}><Icon name="close" size={24} color={C.muted} /></Tap>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: rec.out ? C.bad : C.ok, fontSize: 28, fontWeight: '800' }}>{(rec.out ? '− ' : '+ ') + money(rec.amount)} ֏</Text>
            <View style={{ backgroundColor: '#f3f6f5', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 4 }}>
              {rec.rows.map(([l, v], i) => (
                <View key={l} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: i === rec.rows.length - 1 ? 0 : 1, borderBottomColor: '#e3e9e6' }}>
                  <Text style={{ color: C.muted, fontSize: 13, width: 104 }}>{l}</Text>
                  <Text style={{ flex: 1, color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{String(v)}</Text>
                </View>
              ))}
            </View>
            {rec.note && rec.note !== rec.title ? <Text style={{ color: C.ink, fontSize: 14 }}>{rec.note}</Text> : null}
            {notes.map((e, i) => (
              <View key={i} style={{ backgroundColor: '#f3f6f5', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '700' }}>{String(e.actor_name || '').split(' ')[0]}</Text>
                <Text style={{ color: C.ink, fontSize: 14 }}>{String(e.body)}</Text>
              </View>
            ))}
            {photos.length ? <Thumbs files={photos} size={72} gap={6} /> : null}
            {rec.placeId && onObj ? (
              <Tap onPress={() => { onClose(); onObj(rec.placeId); }} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 24, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14.5 }}>{tr('Открыть объект')}</Text>
              </Tap>
            ) : null}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}
