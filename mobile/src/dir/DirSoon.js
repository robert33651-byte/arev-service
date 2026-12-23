// Разделы, которые появятся следующими шагами. Честная заглушка: что здесь будет и что уже работает.
import React from 'react';
import { View, Text } from 'react-native';
import { C, Muted } from '../ui';
import { Icon3 } from '../icons3';
import { tr } from '../i18n';

const WHAT = {
  team: ['helmet', 'Команда', 'Кто где и чем занят, карта, маршрут дня, табель и километры.'],
  money: ['coins', 'Деньги', 'Состояние фирмы, восемь окон и все запросы денег.'],
  alerts: ['warn', 'Нарушения', 'Серьёзные нарушения и вопрос работнику.'],
  tasks: ['tasks', 'Задания', 'Задания объекта: дать, принять отчёт, вернуть.'],
  omoney: ['coins', 'Деньги объекта', 'Договор, приходы, расходы и запросы по объекту.'],
  files: ['folders', 'Файлы', 'Фото и документы объекта.'],
};

export function DirSoon({ tab }) {
  const w = WHAT[tab] || WHAT.team;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 }}>
      <Icon3 name={w[0]} size={72} />
      <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{tr(w[1])}</Text>
      <Muted style={{ textAlign: 'center' }}>{tr(w[2])}</Muted>
      <View style={{ backgroundColor: C.sunSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, marginTop: 6 }}>
        <Text style={{ color: C.warn, fontWeight: '800', textAlign: 'center' }}>{tr('Появится в следующем обновлении.')}</Text>
      </View>
    </View>
  );
}
