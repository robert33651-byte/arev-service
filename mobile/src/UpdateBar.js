// Обновления «по воздуху» (EAS Update).
// Приложение само проверяет новую версию при запуске и при возврате из фона, скачивает её
// и показывает полоску «Նոր տարբերակը պատրաստ է» с кнопкой. Без нажатия обновление применится при следующем запуске.
import React, { useEffect, useRef } from 'react';
import { AppState, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import { C, Tap, Icon } from './ui';
import { tr } from './i18n';

const GAP = 10 * 60 * 1000;   // проверять не чаще раза в 10 минут

export function UpdateBar() {
  const { isUpdatePending } = Updates.useUpdates();
  const last = useRef(0);
  useEffect(() => {
    if (!Updates.isEnabled) return undefined;
    const check = async () => {
      if (Date.now() - last.current < GAP) return;
      last.current = Date.now();
      try { const r = await Updates.checkForUpdateAsync(); if (r && r.isAvailable) await Updates.fetchUpdateAsync(); } catch (e) {}
    };
    check();
    const sub = AppState.addEventListener('change', (a) => { if (a === 'active') check(); });
    return () => sub.remove();
  }, []);
  if (!Updates.isEnabled || !isUpdatePending) return null;
  return (
    <Tap onPress={() => { Updates.reloadAsync().catch(() => {}); }} accessibilityRole="button" accessibilityLabel={tr('Новая версия готова') + '. ' + tr('Обновить')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, backgroundColor: C.sun }}>
      <Icon name="cloud-download" size={20} color={C.sunInk} />
      <Text style={{ flex: 1, color: C.sunInk, fontWeight: '800', fontSize: 14.5 }} numberOfLines={1}>{tr('Новая версия готова')}</Text>
      <View style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.pine, justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13.5 }}>{tr('Обновить')}</Text>
      </View>
    </Tap>
  );
}

// подпись для профиля: какое обновление сейчас работает
export function updateLabel() {
  try {
    if (!Updates.isEnabled) return '';
    if (Updates.isEmbeddedLaunch || !Updates.createdAt) return '';
    const d = Updates.createdAt, p = (n) => String(n).padStart(2, '0');
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  } catch (e) { return ''; }
}
