// Главная директора: объекты и клиенты раздельно, свои фильтры, фирмы с логотипами, поиск.
// Объекты, по которым ждут решения директора, стоят первыми и не прячутся фильтром по фирме.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, FlatList, Image, Alert, RefreshControl, Modal, Pressable, ScrollView, Linking, useWindowDimensions, Animated, PanResponder } from 'react-native';
import { supabase } from '../supabase';
import { Thumbs } from '../Thumbs';
import { C, Tap, Icon, Muted, Skeleton } from '../ui';
import { Icon3 } from '../icons3';
import { ObjAvatar, objWho } from '../ObjectsScreen';
import { FIRM } from '../ui3';
import { tr } from '../i18n';
import { money } from './DirReqCard';

const FIRM_LOGO = { ae: require('../../assets/firm-ae.png'), eb: require('../../assets/firm-eb.png') };
const low = (v) => String(v || '').toLowerCase();

const Chip = ({ t, bg = '#eef2f0', fg = C.muted }) => (
  <View style={{ backgroundColor: bg, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4, maxWidth: '100%' }}>
    <Text style={{ color: fg, fontWeight: '800', fontSize: 12 }}>{t}</Text>
  </View>
);
const Badge = ({ n }) => (n ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{n}</Text></View> : null);

function Seg({ items, on, onPick, small }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 22, backgroundColor: 'rgba(18,58,51,0.09)' }}>
      {items.map(([k, t]) => (
        <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} style={{ flex: 1, minHeight: 40, borderRadius: 18, backgroundColor: on === k ? C.pine : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on === k ? '#fff' : C.pine, fontWeight: '800', fontSize: small ? 12 : 13, alignSelf: 'stretch', textAlign: 'center' }}>{t}</Text>
        </Tap>
      ))}
    </View>
  );
}

function FirmSwitch({ on, onPick }) {
  const b = (k, inner) => (
    <Tap key={k || 'all'} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} accessibilityLabel={k ? FIRM[k].name : tr('Все')}
      style={{ flex: 1, height: 44, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: on === k ? C.sun : 'transparent', opacity: on === k ? 1 : 0.75 }}>{inner}</Tap>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 24, backgroundColor: 'rgba(18,58,51,0.09)' }}>
      {b('', <Text style={{ color: C.pine, fontWeight: '800', fontSize: 13.5 }}>{tr('Все')}</Text>)}
      {b('ae', <Image source={FIRM_LOGO.ae} style={{ height: 26, width: 78 }} resizeMode="contain" />)}
      {b('eb', <Image source={FIRM_LOGO.eb} style={{ height: 26, width: 78 }} resizeMode="contain" />)}
    </View>
  );
}

function Big({ on, onPick, nObj, nCl }) {
  const f = (k, ic, t, n) => (
    <Tap key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityState={{ selected: on === k }} style={{ flex: 1, minHeight: 72, borderRadius: 20, backgroundColor: on === k ? C.pine : '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 }}>
      <Icon3 name={ic} size={32} />
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on === k ? '#fff' : C.pine, fontWeight: '800', fontSize: 13.5 }}>{t}</Text>
        <Text style={{ color: on === k ? 'rgba(255,255,255,0.75)' : C.muted, fontWeight: '700', fontSize: 12 }}>{n}</Text>
      </View>
    </Tap>
  );
  return <View style={{ flexDirection: 'row', gap: 8 }}>{f('obj', 'house', tr('Объекты'), nObj)}{f('cl', 'handshake', tr('Клиенты'), nCl)}</View>;
}

// Карточка клиента: лист снизу, устроен как остальное приложение — шапка, две метки, переключатель «заметки / файлы».
// Заметки идут перепиской; файлы — ровной сеткой по три. Одно и то же фото не показывается дважды на одном экране.
function LeadSheet({ l, who, onClose, onOpenObj }) {
  const [v, setV] = useState(null);
  const [tab, setTab] = useState('notes');
  const W = useWindowDimensions().width;
  // лист тянется вниз за шапку и закрывается; содержимое под шапкой листается пальцем
  const ty = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { ty.setValue(Math.max(0, g.dy)); },
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 90 || g.vy > 0.8) closeRef.current && closeRef.current();
      else Animated.spring(ty, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    },
    onPanResponderTerminate: () => { Animated.spring(ty, { toValue: 0, useNativeDriver: true }).start(); },
  })).current;
  useEffect(() => {
    ty.setValue(0);
    setV(null); setTab('notes');
    if (!l) return;
    supabase.rpc('lead_view', { p_id: l.id }).then((r) => { if (r.data && !r.data.error) setV(r.data); }, () => {});
  }, [l && l.id]);
  if (!l) return null;
  const x = v || l;
  const clean = (t) => String(t || '').replace(/^\s*📎\s*[×x]?\s*\d*\s*/u, '').trim();   // служебная пометка «📎 ×2» вместо текста
  const notes = ((v && v.log) || []).map((e) => ({ ...e, t: clean(e.body || e.text) })).filter((e) => e.t || (e.files && e.files.length));
  const files = (v && v.photos) || [];
  const p2 = (n) => String(n).padStart(2, '0');
  const when = (at) => { const d = new Date(at); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + ' · ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const cell = Math.floor((W - 32 - 16) / 3);          // три в ряд: поля листа 16+16, два промежутка по 8
  const inb = Math.floor((W - 32 - 24 - 8) / 3);       // внутри заметки
  const line = (ic, t) => (t ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={ic} size={17} color={C.muted} /><Text style={{ color: C.ink, fontSize: 14, flex: 1 }}>{t}</Text></View> : null);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(16,48,42,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Animated.View onStartShouldSetResponder={() => true} style={{ backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingBottom: 16, height: '88%', transform: [{ translateY: ty }] }}>
          <View {...pan.panHandlers}>
          <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 12 }}><View style={{ width: 48, height: 5, borderRadius: 3, backgroundColor: '#c3cdc9' }} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon3 name={x.stage === 'new' ? 'o_newclient' : 'o_meas'} size={48} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }}>{String(x.client_name || '—')}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{(FIRM[x.firm] || {}).name || ''}</Text>
            </View>
            {x.phone ? <Tap onPress={() => Linking.openURL('tel:' + String(x.phone).replace(/[^\d+]/g, ''))} accessibilityLabel={tr('Позвонить')} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center' }}><Icon name="call" size={21} color="#fff" /></Tap> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 10 }}>
            <Chip t={x.stage === 'new' ? tr('Новая заявка') : tr('Замер')} bg={C.sunSoft} fg={C.warn} />
            <Chip t={who || tr('Не назначен')} />
          </View>
          <View style={{ gap: 6, paddingTop: 10, paddingBottom: 12 }}>
            {line('location-outline', x.address)}
            {line('call-outline', x.phone)}
          </View>
          </View>
          <Seg on={tab} onPick={setTab} items={[['notes', tr('Заметки') + ' · ' + notes.length], ['files', tr('Файлы') + ' · ' + files.length]]} />
          <ScrollView style={{ flex: 1, marginTop: 10 }} contentContainerStyle={{ gap: 8, paddingBottom: 12 }} showsVerticalScrollIndicator nestedScrollEnabled>
            {!v ? <Skeleton rows={2} /> : tab === 'files' ? (
              files.length ? <Thumbs files={files} size={cell} gap={8} /> : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Файлов пока нет.')}</Muted>
            ) : notes.length ? notes.map((e, i) => (
              <View key={i} style={{ alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: '#f3f6f5', borderRadius: 18, borderBottomLeftRadius: 6, padding: 12, gap: 8 }}>
                <Text style={{ color: C.info, fontSize: 12.5, fontWeight: '800' }}>{String(e.by || '')}</Text>
                {e.t ? <Text style={{ color: C.ink, fontSize: 14.5 }}>{e.t}</Text> : null}
                {e.files && e.files.length ? <Thumbs files={e.files} size={inb} gap={4} /> : null}
                <Text style={{ color: C.muted, fontSize: 11.5, alignSelf: 'flex-end' }}>{when(e.at)}</Text>
              </View>
            )) : <Muted style={{ textAlign: 'center', padding: 18 }}>{tr('Заметок пока нет')}</Muted>}
          </ScrollView>
          {x.place_id ? (
            <Tap onPress={() => { onClose(); onOpenObj(x.place_id); }} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{tr('Открыть объект')}</Text>
            </Tap>
          ) : null}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

export function DirObjects({ ctx, loading, onSignOut }) {
  const { d } = ctx;
  const [side, setSide] = useState('obj');
  const [flt, setFlt] = useState('all');     // all | wait | done
  const [clf, setClf] = useState('all');     // all | new | meas
  const [firm, setFirm] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lead, setLead] = useState(null);

  const byPlace = useMemo(() => {
    const o = {};
    (d.reqs || []).forEach((r) => { if (r.place_id) { const x = o[r.place_id] || (o[r.place_id] = { n: 0, sum: 0 }); x.n += 1; x.sum += +r.amount_asked || 0; } });
    return o;
  }, [d.reqs]);
  const stageOf = (p) => {
    if (p.stage == null) return '';
    const L = (d.defs || []).filter((x) => x.firm === (p.hh || p.stage >= 100 ? 'hh' : p.firm));
    const i = L.findIndex((x) => x.idx === p.stage);
    return i < 0 ? '' : String(L[i].name || '') + ' · ' + (i + 1) + '/' + L.length;
  };
  const staffName = (id) => { const s = (d.staff || []).find((x) => x.id === id); return s ? String(s.name || '').split(' ')[0] : ''; };

  const live = (d.places || []).filter((p) => p.active !== false && (p.kind === 'client' || !p.kind));
  const cur = live.filter((p) => !p.stage_done), done = live.filter((p) => p.stage_done);
  const waitL = cur.filter((p) => byPlace[p.id]);
  const leads = d.leads || [];
  const s = low(q.trim());
  const hit = (...a) => !s || a.some((v) => low(v).includes(s));

  let rows;
  if (side === 'obj') {
    const base = flt === 'done' ? done : flt === 'wait' ? waitL : cur;
    rows = base.filter((p) => hit(p.name, p.client_name, p.address, p.phone, p.holder_name))
      // фирма не прячет то, что ждёт решения директора
      .filter((p) => !firm || p.firm === firm || byPlace[p.id])
      .sort((a, b) => (byPlace[b.id] ? 1 : 0) - (byPlace[a.id] ? 1 : 0) || String(objWho(a)).localeCompare(String(objWho(b))))
      .map((p) => ({ k: 'p' + p.id, p }));
  } else {
    rows = leads.filter((l) => (clf === 'new' ? l.stage === 'new' : clf === 'meas' ? l.stage !== 'new' : true))
      .filter((l) => !firm || l.firm === firm).filter((l) => hit(l.client_name, l.address, l.phone))
      .map((l) => ({ k: 'l' + l.id, l }));
  }

  const profile = () => Alert.alert(tr('Выйти из приложения?'), '', [{ text: tr('Отмена'), style: 'cancel' }, { text: tr('Выйти'), style: 'destructive', onPress: onSignOut }]);
  const refresh = async () => { setBusy(true); await ctx.load(); setBusy(false); };

  const head = (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon3 name="o_solar" size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800' }}>{tr('Объекты')}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{tr('Директор')}</Text>
        </View>
        <Tap onPress={profile} accessibilityLabel={tr('Профиль')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="person-outline" size={21} color={C.pine} /></Tap>
      </View>
      <View style={{ minHeight: 46, borderRadius: 24, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 }}>
        <Icon name="search" size={19} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('Имя, адрес или телефон')} placeholderTextColor={C.muted} style={{ flex: 1, color: C.ink, fontSize: 15, paddingVertical: 8 }} />
        {q ? <Tap onPress={() => setQ('')} hitSlop={10} accessibilityLabel={tr('Очистить')}><Icon name="close-circle" size={20} color={C.muted} /></Tap> : null}
      </View>
      <Big on={side} onPick={setSide} nObj={cur.length} nCl={leads.length} />
      {side === 'obj'
        ? <Seg small on={flt} onPick={setFlt} items={[['all', tr('Все') + ' · ' + cur.length], ['wait', tr('Ждут') + ' · ' + waitL.length], ['done', tr('Завершённые') + ' · ' + done.length]]} />
        : <Seg small on={clf} onPick={setClf} items={[['all', tr('Все') + ' · ' + leads.length], ['new', tr('Новые') + ' · ' + leads.filter((l) => l.stage === 'new').length], ['meas', tr('Замер') + ' · ' + leads.filter((l) => l.stage !== 'new').length]]} />}
      <FirmSwitch on={firm} onPick={setFirm} />
      {d.err ? <Text style={{ color: C.bad, fontWeight: '700' }}>{d.err}</Text> : null}
    </View>
  );

  const card = { backgroundColor: '#fff', borderRadius: 22, paddingHorizontal: 13, paddingVertical: 12, gap: 7 };
  const item = ({ item: it }) => {
    if (it.p) {
      const p = it.p, w = byPlace[p.id], st = stageOf(p);
      return (
        <Tap onPress={() => ctx.openObj(p.id)} accessibilityRole="button" style={card}>
          <View style={{ flexDirection: 'row', gap: 11, alignItems: 'flex-start' }}>
            <ObjAvatar p={p} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{objWho(p)}</Text>
              <Text style={{ color: C.muted, fontSize: 12.5 }}>{[(FIRM[p.firm] || {}).name, p.holder_name ? String(p.holder_name).split(' ')[0] : ''].filter(Boolean).join(' · ')}</Text>
            </View>
            <Badge n={w ? w.n : 0} />
          </View>
          {st || w ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {st ? <Chip t={st} /> : null}
              {w ? <Chip t={tr('Запрос денег') + ' · ' + money(w.sum) + ' ֏'} bg={C.badSoft} fg={C.bad} /> : null}
            </View>
          ) : null}
        </Tap>
      );
    }
    const l = it.l, who = staffName(l.holder_id || l.staff_id);
    return (
      <Tap onPress={() => setLead(l)} accessibilityRole="button" style={card}>
        <View style={{ flexDirection: 'row', gap: 11, alignItems: 'flex-start' }}>
          <Icon3 name={l.stage === 'new' ? 'o_newclient' : 'o_meas'} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{String(l.client_name || '—')}</Text>
            {l.address ? <Text style={{ color: C.muted, fontSize: 12.5 }}>{String(l.address)}</Text> : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Chip t={l.stage === 'new' ? tr('Новая заявка') : tr('Замер')} bg={C.sunSoft} fg={C.warn} />
          <Chip t={who || tr('Не назначен')} />
        </View>
      </Tap>
    );
  };

  return (
    <View style={{ flex: 1 }}>
    <LeadSheet l={lead} who={lead ? staffName(lead.holder_id || lead.staff_id) : ''} onClose={() => setLead(null)} onOpenObj={ctx.openObj} />
    <FlatList
      data={loading ? [] : rows} keyExtractor={(x) => x.k} renderItem={item}
      ListHeaderComponent={head}
      ListEmptyComponent={loading ? <Skeleton rows={4} /> : <Muted style={{ textAlign: 'center', padding: 24 }}>{s ? tr('Ничего не найдено.') : tr('Здесь пока пусто.')}</Muted>}
      contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 16, gap: 8 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} />}
    />
    </View>
  );
}
