// Настраиваемые плитки директора: своё название, порядок и свой ряд на главном экране.
// Настройка хранится на самом телефоне (решение пользователя 24.12): при переустановке вернётся стандартная.
// Ключи плиток: 'dec:<вид>' — плитка раздела решений, 'team:<вкладка>' — плитка команды, 'obj:<id>' — конкретный объект.
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Modal, Pressable } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, Tap, Icon, flash } from '../ui';
import { Icon3 } from '../icons3';
import { tr } from '../i18n';
import { Sheet, Pill } from './Sheet';

const KEY = 'dir_tiles_v1';
const DEF = { home: [], names: {}, order: {} };
let P = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f(P));
async function load() {
  try { const s = await AsyncStorage.getItem(KEY); const o = s ? JSON.parse(s) : {}; P = { home: Array.isArray(o.home) ? o.home : [], names: o.names || {}, order: o.order || {} }; }
  catch (e) { P = { ...DEF }; }
  emit();
}
const save = (next) => { P = next; emit(); AsyncStorage.setItem(KEY, JSON.stringify(P)).catch(() => {}); };
export function usePrefs() {
  const [p, setP] = useState(P || DEF);
  useEffect(() => { subs.add(setP); if (!P) load(); else setP(P); return () => { subs.delete(setP); }; }, []);
  return p;
}
const cur = () => P || DEF;
export const tileName = (p, key, def) => (p.names && p.names[key]) || def;
export const isPinned = (p, key) => (p.home || []).includes(key);
export const pinTile = (key, on) => { const p = cur(), h = (p.home || []).filter((k) => k !== key); save({ ...p, home: on ? h.concat([key]) : h }); };
export const renameTile = (key, name) => { const p = cur(), n = { ...(p.names || {}) }; if (name) n[key] = name; else delete n[key]; save({ ...p, names: n }); };
// порядок плиток в списке list ('dec' | 'home'): сохранённый порядок, новые ключи — в конец
export const ordered = (p, list, keys) => {
  if (list === 'home') return (p.home || []).filter((k) => keys.includes(k));
  const o = ((p.order || {})[list] || []).filter((k) => keys.includes(k));
  return o.concat(keys.filter((k) => !o.includes(k)));
};
export const moveTile = (list, key, dir, keys) => {
  const p = cur(), a = ordered(p, list, keys), i = a.indexOf(key), j = i + dir;
  if (i < 0 || j < 0 || j >= a.length) return;
  a.splice(j, 0, a.splice(i, 1)[0]);
  if (list === 'home') save({ ...p, home: a.concat((p.home || []).filter((k) => !a.includes(k))) });
  else save({ ...p, order: { ...(p.order || {}), [list]: a } });
};

// Плитки разделов, которые можно вынести на главный экран: значок и стандартное название
export const SECTION = {
  'dec:ci': ['coins', 'Выдачи без подтверждения'], 'dec:hd': ['walletin', 'Деньги у работника'], 'dec:er': ['folders', 'Сумма заказа'], 'dec:du': ['calendar', 'Просроченные оплаты'],
  'dec:ns': ['helmet', 'Новые работники'], 'dec:dy': ['warn', 'Отклонения'], 'dec:lv': ['clock', 'Отсутствия'], 'dec:ap': ['chat', 'Обращения'], 'dec:dn': ['tasks', 'Напоминания'], 'dec:lt': ['o_solar', 'Стадии'],
  'money:why': ['folders', 'Откуда число'], 'money:spent': ['coins', 'За месяц'], 'money:noobj': ['house', 'Без объекта'], 'money:nofirm': ['warn', 'Без фирмы'], 'team:leaves': ['calendar', 'Отсутствия'], 'team:regular': ['tasks', 'Регулярные'],
  'money:give': ['wallet', 'Выдать из кассы'], 'money:reqs': ['coins', 'Запросы денег'],
  'scr:omap': ['pin', 'Карта объектов'], 'money:prt': ['handshake', 'Партнёры'],
  'team:map': ['pin', 'Карта'], 'team:tasks': ['tasks', 'Задания'], 'team:stats': ['clock', 'Анализ'], 'team:fuel': ['fuel', 'Топливо'],
};

// Меню плитки по долгому нажатию: на главный экран, переименовать, передвинуть.
// m: { key, def (стандартное название), list ('dec' | 'home' | null), keys (все ключи списка), noRename }
export function TileMenu({ m, onClose }) {
  const p = usePrefs();
  const [ren, setRen] = useState(false);
  const [txt, setTxt] = useState('');
  useEffect(() => { setRen(false); }, [m && m.key]);
  if (!m) return null;
  const name = tileName(p, m.key, m.def), pinned = isPinned(p, m.key);
  const a = m.list ? ordered(p, m.list, m.keys || []) : [], i = a.indexOf(m.key);
  if (ren) {
    const ok = () => { renameTile(m.key, txt.trim() && txt.trim() !== m.def ? txt.trim().slice(0, 40) : ''); setRen(false); onClose(); flash(tr('Название изменено')); };
    return (
      <Modal visible transparent animationType="fade" onRequestClose={() => setRen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', paddingHorizontal: 18, paddingTop: 90 }}>
          <Pressable onPress={() => setRen(false)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 16, gap: 10 }}>
            <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800' }}>{tr('Своё название')}</Text>
            <TextInput value={txt} onChangeText={setTxt} autoFocus maxLength={40} placeholder={m.def} placeholderTextColor={C.muted} onSubmitEditing={ok} style={{ minHeight: 48, borderRadius: 16, backgroundColor: '#f3f6f5', paddingHorizontal: 14, fontSize: 15.5, color: C.ink }} />
            <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Стандартное название')}: {m.def}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pill flex kind="plain" title={tr('Как было')} onPress={() => { renameTile(m.key, ''); setRen(false); onClose(); }} />
              <Pill flex kind="ok" title={tr('Сохранить')} onPress={ok} />
            </View>
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Sheet open title={name} sub={name !== m.def ? m.def : ''} onClose={onClose}>
      <Pill kind={pinned ? 'plain' : 'dark'} icon={pinned ? 'remove-circle-outline' : 'home'} title={pinned ? tr('Убрать с главного экрана') : tr('На главный экран')} onPress={() => { pinTile(m.key, !pinned); onClose(); flash(pinned ? tr('Убрано с главного экрана') : tr('Добавлено на главный экран')); }} />
      {m.noRename ? null : <Pill kind="plain" icon="create-outline" title={tr('Переименовать')} onPress={() => { setTxt(name === m.def ? '' : name); setRen(true); }} />}
      {m.list && i >= 0 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pill flex kind="plain" icon="arrow-back" title={tr('К началу')} disabled={i === 0} onPress={() => moveTile(m.list, m.key, -1, m.keys)} />
          <Pill flex kind="plain" icon="arrow-forward" title={tr('К концу')} disabled={i === a.length - 1} onPress={() => moveTile(m.list, m.key, 1, m.keys)} />
        </View>
      ) : null}
    </Sheet>
  );
}

// Свой ряд плиток на главном экране. count(key) — число на значке, objName(id) — название объекта, go(key) — переход.
export function HomeTiles({ go, count, objName }) {
  const p = usePrefs();
  const [menu, setMenu] = useState(null);
  const keys = (p.home || []).filter((k) => SECTION[k] || (k.startsWith('obj:') && objName(k.slice(4))));
  if (!keys.length) return null;
  const def = (k) => (SECTION[k] ? tr(SECTION[k][1]) : objName(k.slice(4)));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {keys.map((k) => {
          const n = count ? count(k) : 0;
          return (
            <Tap key={k} onPress={() => go(k)} onLongPress={() => setMenu({ key: k, def: def(k), list: 'home', keys })} delayLongPress={350} accessibilityRole="button" accessibilityLabel={tileName(p, k, def(k))} accessibilityHint={tr('Удерживайте, чтобы настроить')}
              style={{ width: '32%', minHeight: 84, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4, paddingVertical: 8 }}>
              <Icon3 name={SECTION[k] ? SECTION[k][0] : 'house'} size={32} />
              <Text numberOfLines={2} style={{ color: C.pine, fontWeight: '800', fontSize: 11.5, alignSelf: 'stretch', textAlign: 'center' }}>{tileName(p, k, def(k))}</Text>
              {n ? <View style={{ position: 'absolute', top: 6, right: 6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{n}</Text></View> : null}
            </Tap>
          );
        })}
      </View>
      <TileMenu m={menu} onClose={() => setMenu(null)} />
    </View>
  );
}

export const Hint = () => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
    <Icon name="hand-left-outline" size={15} color={C.muted} />
    <Text style={{ flex: 1, color: C.muted, fontSize: 12 }}>{tr('Удерживайте плитку, чтобы переименовать, передвинуть или вынести на главный экран.')}</Text>
  </View>
);
