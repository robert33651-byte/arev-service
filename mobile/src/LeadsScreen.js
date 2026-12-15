// «Замер»: работник отправляет замер объекта (клиент, место, фото, оборудование, цена) → кассир → банк →
// работник подтверждает цену и оборудование → заявка становится объектом и ожидаемой суммой.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View, Text, Pressable, RefreshControl, Alert, Image, Linking } from 'react-native';
import { supabase, rpc, errText } from './supabase';
import { C, Btn, Card, H2, Label, Muted, T, Field, Chip } from './ui';
import { tr, loc } from './i18n';
import { CameraSheet, uploadPhoto } from './photo';
import { getFix } from './device';
import { MapPicker } from './MapPicker';

const money = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏';
const fmt = (iso) => { const d = new Date(iso); return d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const ST = {
  new: ['у кассира', 'info'], fix: ['кассир исправляет', 'warn'], bank: ['в банке', 'info'], confirm: ['подтвердите цену и оборудование', 'warn'],
  object: ['стала объектом', 'ok'], closed: ['не состоялась', 'note'],
};
const ERR = { NEED_CLIENT: 'Впишите клиента', BAD_AMOUNT: 'Проверьте цену', NEED_NOTE: 'Напишите, что не совпадает', BAD_STAGE: 'Заявка уже на другой стадии', NEED_PRICE: 'В заявке нет цены' };
const eText = (e) => { const m = (e && (e.error || e.message)) || ''; for (const k of Object.keys(ERR)) if (m.includes(k)) return tr(ERR[k]); return errText(e); };

// подтверждение: что предлагал работник и что стоит в заявке сейчас
function ConfirmBox({ r, onDone }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const pDiff = r.price0 != null && r.price0 !== r.price, eDiff = (r.equipment0 || '') !== (r.equipment || '');
  const go = async (ok) => {
    if (!ok && !note.trim()) return Alert.alert(tr('Не совпадает'), tr('Напишите, что не совпадает'));
    setBusy(true);
    try { await rpc('lead_confirm', { p_id: r.id, p_ok: ok, p_note: note.trim() || null }); await onDone(); if (ok) Alert.alert(tr('Готово'), tr('Заявка стала объектом. Сумма появилась в ожидаемых.')); }
    catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ backgroundColor: C.sunSoft, borderRadius: 12, padding: 12, gap: 8 }}>
      <T style={{ fontWeight: '700' }}>{tr('Проверьте: это то, что вы предлагали клиенту?')}</T>
      <T>{tr('Цена')}: <Text style={{ fontWeight: '700' }}>{money(r.price)}</Text></T>
      {pDiff ? <T style={{ color: C.warn }}>{tr('Вы предлагали')}: {money(r.price0)}</T> : null}
      {r.credit && r.bank_amount ? <Muted>{tr('Банк одобрил')}: {money(r.bank_amount)}{r.bank_amount < r.price ? ' · ' + tr('остаток клиент доплатит сам') + ': ' + money(r.price - r.bank_amount) : ''}</Muted> : null}
      <T>{tr('Оборудование')}:</T>
      <T>{r.equipment || '—'}</T>
      {eDiff ? <View><T style={{ color: C.warn }}>{tr('Вы предлагали')}:</T><T style={{ color: C.warn }}>{r.equipment0 || '—'}</T></View> : null}
      <Btn title={tr('Подтверждаю')} onPress={() => go(true)} busy={busy} big />
      <Field label={tr('Если не совпадает — напишите, что именно')} value={note} onChangeText={setNote} maxLength={500} multiline />
      <Btn title={tr('Не совпадает')} kind="danger" onPress={() => go(false)} busy={busy} />
    </View>
  );
}

export default function LeadsScreen({ ctx }) {
  const { uid } = ctx;
  const [rows, setRows] = useState(null);
  const [client, setClient] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [equip, setEquip] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState([]);   // uri снимков (ещё не загружены)
  const [fix, setFix] = useState(null);
  const [cam, setCam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [map, setMap] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    const r = await supabase.from('leads').select('*').eq('staff_id', uid).order('created_at', { ascending: false }).limit(60);
    const list = r.error ? [] : r.data || [];
    setRows(list.slice().sort((a, b) => (b.stage === 'confirm') - (a.stage === 'confirm')));
  }, [uid]);
  useEffect(() => { refresh(); }, [refresh]);
  const takeGeo = async () => { setGeoBusy(true); try { setFix(await getFix()); } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setGeoBusy(false); } };
  useEffect(() => { takeGeo(); }, []);
  const pr = parseInt(String(price).replace(/\D/g, ''), 10) || 0;
  const send = () => {
    if (!client.trim()) return Alert.alert(tr('Клиент'), tr('Впишите клиента'));
    Alert.alert(tr('Отправить замер кассиру?'), client.trim() + (pr ? '\n' + money(pr) : ''), [
      { text: tr('Нет'), style: 'cancel' },
      { text: tr('Отправить'), onPress: async () => {
        setBusy(true);
        try {
          const up = [];
          for (const u of photos) up.push({ path: (await uploadPhoto(u, uid, 'lead')).path });
          await rpc('lead_add', { p_client: client.trim(), p_phone: phone.trim() || null, p_address: address.trim() || null, p_lat: fix ? fix.lat : null, p_lng: fix ? fix.lng : null,
            p_note: note.trim() || null, p_equipment: equip.trim() || null, p_price: pr || null, p_photos: up.length ? up : null });
          setClient(''); setPhone(''); setAddress(''); setEquip(''); setPrice(''); setNote(''); setPhotos([]);
          await refresh();
          Alert.alert(tr('Замер отправлен'), tr('Кассир и директор уже видят его. Когда всё будет готово, вам придёт просьба подтвердить цену и оборудование.'));
        } catch (e) { Alert.alert(tr('Не получилось'), eText(e)); } finally { setBusy(false); }
      } },
    ]);
  };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <Card>
        <H2>{tr('Новый замер')}</H2>
        <Field label={tr('Клиент')} value={client} onChangeText={setClient} maxLength={120} />
        <Field label={tr('Телефон')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={40} />
        <Field label={tr('Адрес')} value={address} onChangeText={setAddress} maxLength={300} />
        <Field label={tr('Оборудование, которое предложили')} value={equip} onChangeText={setEquip} maxLength={2000} multiline placeholder={tr('Например: инвертор 10 кВт, 18 панелей')} />
        <Field label={tr('Цена, которую назвали клиенту, ֏')} value={price} onChangeText={setPrice} keyboardType="number-pad" placeholder="2500000" />
        {pr > 0 ? <Muted>{money(pr)}</Muted> : null}
        <Field label={tr('Заметки по замеру')} value={note} onChangeText={setNote} maxLength={2000} multiline placeholder={tr('Крыша, площадь, счётчик…')} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn title={'📷 ' + tr('Добавить фото') + (photos.length ? ' (' + photos.length + ')' : '')} kind="ghost" onPress={() => setCam(true)} />
          <Btn title={(fix ? '✓ ' : '📍 ') + (fix ? tr('Место добавлено') : tr('Добавить место'))} kind="ghost" busy={geoBusy} onPress={takeGeo} />
          <Btn title={'🗺 ' + tr('На карте')} kind="ghost" onPress={() => setMap(true)} />
        </View>
        {photos.length ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {photos.map((u, i) => (
              <Pressable key={u} onPress={() => setPhotos(photos.filter((_, j) => j !== i))} accessibilityLabel={tr('Убрать фото')}>
                <Image source={{ uri: u }} style={{ width: 84, height: 84, borderRadius: 10 }} />
                <Text style={{ position: 'absolute', right: 4, top: 2, color: '#fff', fontWeight: '700' }}>✕</Text>
              </Pressable>))}
          </View>) : null}
        {fix ? <Muted>{'📍 ' + fix.lat.toFixed(5) + ', ' + fix.lng.toFixed(5)}</Muted> : null}
        <Btn title={tr('Отправить замер')} onPress={send} busy={busy} big />
        <MapPicker open={map} start={fix} onClose={() => setMap(false)} onPick={(p) => setFix({ ...(fix || {}), lat: p.lat, lng: p.lng, manual: true })} />
        <Muted>{tr('Замер получит кассир. После банка вам придёт просьба подтвердить цену и оборудование — только после этого заявка станет объектом.')}</Muted>
      </Card>
      <H2>{tr('Мои замеры')}</H2>
      {rows === null ? <Muted>{tr('Загрузка…')}</Muted> : rows.length === 0 ? <Muted>{tr('Замеров пока нет.')}</Muted> : rows.map((r) => {
        const s = ST[r.stage] || ST.new;
        return (
          <Card key={r.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: C.ink, flex: 1 }}>{r.client_name}</Text>
              <Chip kind={s[1]}>{tr(s[0])}</Chip>
            </View>
            <Muted>{fmt(r.created_at)}{r.price ? ' · ' + money(r.price) : ''}</Muted>
            {r.stage === 'confirm' ? <ConfirmBox r={r} onDone={refresh} /> : r.equipment ? <T>{r.equipment}</T> : null}
            {r.stage === 'closed' && r.closed_reason ? <Muted>{r.closed_reason}</Muted> : null}
            {r.stage === 'fix' && r.fix_note ? <Muted>{tr('Вы написали')}: {r.fix_note}</Muted> : null}
            {r.lat != null ? <Btn title={'📍 ' + tr('Место на карте')} kind="ghost" onPress={() => Linking.openURL('https://www.google.com/maps?q=' + r.lat + ',' + r.lng).catch(() => {})} /> : null}
          </Card>
        );
      })}
      <CameraSheet visible={cam} title={tr('Фото замера')} onClose={() => setCam(false)} onShot={(uri) => { setCam(false); setPhotos([...photos, uri].slice(0, 12)); }} />
    </ScrollView>
  );
}
