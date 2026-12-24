// Красная строка «место не указано · указать на карте»: карта открывается на месте телефона, точку можно подвинуть.
// fn — имя серверной функции, args(pt) — её аргументы; после успеха вызывается onDone.
import React, { useState } from 'react';
import { Text, Alert } from 'react-native';
import { rpc, errText } from './supabase';
import { getFix } from './device';
import { MapPicker } from './MapPicker';
import { C, Tap, Icon, flash } from './ui';
import { tr } from './i18n';

export function SetLoc({ fn, args, onDone }) {
  const [map, setMap] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    try { const f = await getFix(); setMap({ gps: true, start: f }); } catch (e) { setMap({ gps: false, start: null }); } finally { setBusy(false); }
  };
  const save = async (pt) => {
    try { await rpc(fn, args(pt)); flash(tr('Место указано')); onDone && onDone(); }
    catch (e) { Alert.alert(tr('Не получилось'), errText(e)); }
  };
  return (
    <>
      <Tap onPress={open} disabled={busy} accessibilityRole="button" style={{ backgroundColor: C.badSoft, minHeight: 46, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="location" size={20} color={C.bad} />
        <Text style={{ flex: 1, color: C.bad, fontWeight: '800', fontSize: 13.5 }}>{tr('Место не указано')} · {tr('указать на карте')}</Text>
        <Icon name="chevron-forward" size={17} color={C.bad} />
      </Tap>
      <MapPicker open={!!map} gps={!!(map && map.gps)} start={map ? map.start : null} onClose={() => setMap(null)} onPick={save} />
    </>
  );
}
