// Топливо за месяц глазами работника: сколько получил на топливо, сколько израсходовал по пробегу, запас или перерасход.
// Расчёт тот же, что у директора в админке: положено = пробег × ставка машины (֏ на 100 км); получено = выдачи из кассы,
// в назначении которых указано топливо. Пробег дня — меньшее из GPS и одометра; день без одометра не считается.
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { supabase } from './supabase';
import { C, Card, Icon, Muted } from './ui';
import { tr } from './i18n';

const FUEL_RE = /топлив|бензин|заправ|газ|дизел|пропан|метан|վառել|բենզ|լիցք|գազ|դիզել|պրոպան|մեթան|benzin|gaz|fuel/i;
const money = (n) => String(Math.round(Math.abs(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ֏';
const dmS = (v) => { const x = new Date(v); return String(x.getDate()).padStart(2, '0') + '.' + String(x.getMonth() + 1).padStart(2, '0'); };
const ms = (v) => (v ? new Date(v).getTime() : 0);

export function fuelCalc(staff, cfg, shifts, vehicles, issues) {
  const price = (t) => +((cfg || {})['price_' + (t || 'petrol')]) || 0;
  const rateM = +staff.fuel_rate || ((+staff.norm_approved && price(staff.fuel_type)) ? Math.round(+staff.norm_approved * price(staff.fuel_type)) : 0);
  const rateS = (z) => { const v = z.vehicle_id ? (vehicles || []).find((x) => x.id === z.vehicle_id) : null; return v ? (+v.fuel_rate || ((+v.norm && price(v.fuel_type)) ? Math.round(+v.norm * price(v.fuel_type)) : 0) || rateM) : rateM; };
  const odo = (z) => (z.ride_with ? null : z.end_at && z.end_odo != null && z.start_odo != null ? z.end_odo - z.start_odo : null);
  const km = (z) => {
    if (z.ride_with || z.no_car) return 0;
    const o = odo(z);
    if (z.end_at && !(o != null && o >= 0)) return 0;           // день без одометра не считается
    const g = z.gps_km != null ? +z.gps_km : null;
    let k = g != null && g >= 1 ? g : (z.route_km != null ? +z.route_km : 0);
    if (o != null && o >= 0 && (o < k || !k)) k = o;
    return k;
  };
  let kms = 0, due = 0, hasRate = false;
  (shifts || []).forEach((z) => { const k = km(z), r = rateS(z); kms += k; if (r) { hasRate = true; due += k * r / 100; } });
  const got = (issues || []).filter((x) => !x.voided_at && FUEL_RE.test(x.purpose || '')).reduce((a, x) => a + (+x.amount || 0), 0);
  return { km: Math.round(kms), due: hasRate ? Math.round(due) : null, got, diff: hasRate ? got - Math.round(due) : null };
}

export function FuelCard({ ctx }) {
  const { uid, st } = ctx;
  const [d, setD] = useState(null);
  const load = useCallback(async () => {
    try {
      // запас «на сейчас» считает сервер: с последней выдачи на топливо, сегодняшний пробег включён; то же число видит директор
      try {
        const r = await supabase.rpc('fuel_bal_my');
        if (!r.error && r.data && r.data.from) { const b = r.data, rate = +b.rate || 0; setD({ km: +b.km || 0, due: rate || +b.due ? +b.due || 0 : null, got: +b.got || 0, diff: rate || +b.due ? +b.left || 0 : null, since: b.from }); return; }
      } catch (e) {}
      const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
      const [sh, vh, cs] = await Promise.all([
        supabase.from('shifts').select('start_at,end_at,start_odo,end_odo,gps_km,route_km,ride_with,no_car,vehicle_id').eq('staff_id', uid).gte('start_at', m0.toISOString()).limit(200),
        supabase.from('vehicles').select('id,fuel_rate,norm,fuel_type').eq('staff_id', uid).limit(50),
        supabase.from('cash_ledger').select('amount,purpose,voided_at,at').eq('kind', 'issue').eq('staff_id', uid).gte('at', m0.toISOString()).limit(300),
      ]);
      if (sh.error || cs.error) return;
      setD(fuelCalc(st.staff, st.cfg, sh.data || [], vh.error ? [] : vh.data || [], cs.data || []));
    } catch (e) {}
  }, [uid, st.staff, st.cfg]);
  useEffect(() => { load(); const t = setInterval(load, 120000); return () => clearInterval(t); }, [load, st.open && st.open.id]);
  if (!d || (d.due == null && !d.got) || (!d.km && !d.got)) return null;
  const noRate = d.due == null, ok = noRate || d.diff >= 0, col = ok ? C.ok : C.bad;
  const tot = Math.max(d.got, d.due || 0, 1), a = Math.min(d.got, d.due || 0) / tot, b = Math.abs(d.got - (d.due || 0)) / tot;
  const cell = (l, v) => (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: 'rgba(18,58,51,0.06)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, gap: 2 }}>
      <Text style={{ color: C.muted, fontSize: 12 }}>{l}</Text>
      <Text style={{ color: C.ink, fontSize: 15, fontWeight: '700' }}>{v}</Text>
    </View>);
  return (
    <Card style={{ gap: 10, borderRadius: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: ok ? C.okSoft : C.badSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="m:gas-station" size={22} color={col} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: C.ink, fontWeight: '700', fontSize: 15 }}>{d.since ? tr('Топливо · запас на сейчас') : tr('Топливо · этот месяц')}</Text>
          <Text style={{ color: C.muted, fontSize: 12.5 }}>{noRate ? tr('ставка машины ещё не задана') : d.diff === 0 ? tr('получено и израсходовано поровну') : ok ? tr('у вас ещё есть запас') : tr('израсходовано больше, чем получено')}</Text>
        </View>
        {noRate ? null : (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: col, fontSize: 12, fontWeight: '800' }}>{d.diff === 0 ? tr('Баланс') : ok ? tr('Запас') : tr('Перерасход')}</Text>
            <Text style={{ color: col, fontSize: 21, fontWeight: '800' }}>{d.diff === 0 ? '0 ֏' : (ok ? '+ ' : '− ') + money(d.diff)}</Text>
          </View>)}
      </View>
      {noRate ? null : (
        <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: 'rgba(18,58,51,0.1)' }}>
          <View style={{ width: Math.round(a * 100) + '%', backgroundColor: C.pine }} /><View style={{ width: Math.round(b * 100) + '%', backgroundColor: col }} />
        </View>)}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {cell(tr('Получил на топливо') + (d.since ? ' · ' + dmS(d.since) + tr('-го') : ''), money(d.got))}
        {cell(tr('Израсходовал по пробегу') + ' · ' + d.km + ' ' + tr('км'), noRate ? '—' : money(d.due))}
      </View>
      {noRate ? <Muted>{tr('Попросите директора указать ставку вашей машины — тогда здесь появится запас или перерасход.')}</Muted> : null}
    </Card>
  );
}
