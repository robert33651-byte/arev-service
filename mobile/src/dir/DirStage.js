// Точки стадии объекта у директора. Если стадия просрочена, текущая точка и имя ответственного мигают.
import React, { useEffect, useRef } from 'react';
import { View, Text, Animated } from 'react-native';
import { C } from '../ui';
import { GREEN } from '../ui3';
import { tr } from '../i18n';
import { EARLY } from '../early';

// одно общее мигание на весь экран: все просроченные мигают в такт
export function useBlink(on) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!on) { v.setValue(1); return undefined; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.25, duration: 550, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 550, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [on, v]);
  return v;
}

export function DirDots({ sc, blink }) {
  if (!sc) return null;
  const { total, at, late, done, er } = sc;
  const col = late ? C.bad : GREEN;
  const out = [];
  const n = Math.min(total, 30);
  for (let i = 0; i < n; i++) {
    const past = done || i < at, cur = !done && i === at, ea = !cur && er && er[i];   // ea — сделана заранее, голубая
    const dot = <View style={{ width: cur ? 12 : 7, height: cur ? 12 : 7, borderRadius: 6, backgroundColor: cur ? col : ea ? EARLY : past ? col : 'rgba(18,58,51,0.18)', opacity: past && !cur && !ea ? 0.75 : 1 }} />;
    out.push(cur && late && blink ? <Animated.View key={i} style={{ opacity: blink }}>{dot}</Animated.View> : <View key={i}>{dot}</View>);
  }
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>{out}</View>;
}

// В чьём поле объект на текущей стадии: отдел из описания стадии (те же названия, что на сайте)
const ROLE = { meas: 'Замерщики', design: 'Проектировщик', office: 'Офис', supply: 'Снабжение', build: 'Строительство', qc: 'Контроль качества' };
export const stageRole = (sc) => (sc && !sc.done && sc.cur && ROLE[sc.cur.role] ? tr(ROLE[sc.cur.role]) : '');

// Кто сейчас отвечает за стадию (у кого спрашивать при просрочке).
// Arev Energy: люди отдела из таблицы stage_role_staff; если их несколько — тот, у кого объект на руках.
// Новые стадии Solar: закреплённых нет, передают кому хотят. EnergoBuild: чётких ролей пока нет — тот, у кого объект на руках. Нет ни того, ни другого — название отдела.
export function stageWho(sc, p, d) {
  if (!sc || sc.done) return '';
  const first = (id) => String(((d.staff || []).find((s) => s.id === id) || {}).name || '').split(' ')[0];
  const holder = p.holder_id ? first(p.holder_id) || String(p.holder_name || '').split(' ')[0] : '';
  const cand = p.firm === 'ae' && !p.hh && !sc.s17 ? ((d.roles || {}).ae || {})[sc.cur.role] || [] : [];
  if (cand.length) {
    if (p.holder_id && cand.includes(p.holder_id)) return holder;
    const names = cand.map(first).filter(Boolean);
    if (names.length) return names.join(', ');
  }
  return holder || stageRole(sc);
}

// подпись под точками: «6/26 · Монтаж · 10 дн.» и срок, если он задан
export function stageLine(sc) {
  if (!sc) return '';
  if (sc.done) return tr('Работа завершена');
  return sc.no + '/' + sc.of + ' · ' + String(sc.cur.name || '') + ' · ' + sc.daysIn + ' ' + tr('дн.') + (sc.lim ? ' / ' + sc.lim : '');
}

export function LateName({ name, late, blink, style }) {
  if (!name) return null;
  const t = <Text style={[{ color: late ? C.bad : C.muted, fontWeight: late ? '800' : '500', fontSize: 12.5 }, style]}>{name}</Text>;
  return late && blink ? <Animated.View style={{ opacity: blink }}>{t}</Animated.View> : t;
}
