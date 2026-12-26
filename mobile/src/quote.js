// Ответ на конкретное сообщение там, где у сообщений нет своего номера в базе (чат задания, переписка клиента,
// запросы без стикера): цитата идёт первой строкой самого текста — «↪ Имя: начало сообщения». Старые версии
// приложения и сайт покажут её обычной строкой, новые — рамкой-цитатой.
import React from 'react';
import { View, Text } from 'react-native';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';
import { hy } from './dir/hyname';

const MARK = '↪ ';
const one = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
export const mkQuote = (by, text) => MARK + (one(String(by || '').split(' ')[0], 24) || '—') + ': ' + one(text, 90) + '\n';
export function splitQuote(t) {
  const s = String(t || '');
  const m = /^↪ ([^:\n]{0,40}): ?([^\n]*)(?:\n([\s\S]*))?$/.exec(s);
  return m ? { q: { by: m[1], text: m[2] }, text: (m[3] || '').trim() } : { q: null, text: s };
}

// рамка-цитата внутри сообщения
export function QuoteBox({ q }) {
  if (!q) return null;
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: C.pine, backgroundColor: 'rgba(18,58,51,0.07)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 }}>
      <Text numberOfLines={1} style={{ color: C.pine, fontSize: 12, fontWeight: '800' }}>{q.by || tr('Сообщение')}</Text>
      <Text numberOfLines={2} style={{ color: C.muted, fontSize: 13 }}>{q.text}</Text>
    </View>
  );
}

// полоска «Ответ · имя · текст» над полем ввода
export function ReplyStrip({ by, text, onClose, plain }) {
  return (
    <View style={{ backgroundColor: plain ? 'transparent' : '#fff', borderTopWidth: plain ? 0 : 1, borderTopColor: C.line, paddingHorizontal: plain ? 0 : 12, paddingTop: plain ? 0 : 8, paddingBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name="arrow-undo" size={18} color={C.pine} />
      <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 3, borderLeftColor: C.pine, paddingLeft: 8 }}>
        <Text numberOfLines={1} style={{ color: C.pine, fontWeight: '800', fontSize: 12.5 }}>{tr('Ответ')}{by ? ' ' + hy(String(by).split(' ')[0], 'dat') : ''}</Text>
        <Text numberOfLines={1} style={{ color: C.muted, fontSize: 13 }}>{text}</Text>
      </View>
      <Tap onPress={onClose} hitSlop={10} accessibilityLabel={tr('Отмена')}><Icon name="close" size={22} color={C.muted} /></Tap>
    </View>
  );
}
