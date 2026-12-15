// Данные «как у Арсена» для стенда. Подключается через addInitScript.
(function () {
  const now = Date.now(), iso = (t) => new Date(t).toISOString(), H = 36e5, D = 864e5;
  window.__UID = 'u-arsen';
  window.__FX = {
    staff: [{ id: 'u-arsen', name: 'Արսեն Ղազարյան', phone: '37499111222', status: 'approved', kind: 'master', is_cashier: false, fuel_type: 'petrol', tank: 50, car_model: 'Niva', car_plate: '11AA111', device_id: 'stand-android-id' }],
    config: [{ id: 1, office_lat: 40.18, office_lng: 44.51, office_radius: 150, client_radius: 300, office_phone: '+37455000000', purchase_max_hours: 6 }],
    shifts: [], tickets: [], purchases: [], work_photos: [], equipment: [], fuel: [], talks: [], cash_ledger: [], cash_requests: [], leaves: [], leads: [],
    places: [
      { id: 'p1', name: 'Աբովյան 12', kind: 'client', lat: 40.2, lng: 44.6, radius: 200, client_name: 'Հաճախորդ Ա', phone: '099000111', address: 'Աբովյան, Կենտրոն 12', power_kw: 12, active: true },
      { id: 'p2', name: 'Մասիս 5', kind: 'client', lat: 40.07, lng: 44.43, radius: 200, client_name: 'Հաճախորդ Բ', phone: '099000222', address: 'Մասիս 5', power_kw: 8, active: true },
    ],
  };
  const R = (window.__RPCS = {});
  R.my_tasks = () => []; R.get_pool = () => []; R.exp_my2 = () => [];

  // --- объекты 3.0 ---
  window.__FX.stage_defs = [{"firm": "ae", "idx": 0, "name": "Չափագրում", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 1, "name": "3D մոդելավորում", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 2, "name": "Գնառաջարկ", "grp": null, "lim_days": 1}, {"firm": "ae", "idx": 3, "name": "Վարկավորում կամ կանխավճար", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 4, "name": "ՀԷՑ / տեխ. պայման", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 5, "name": "Շինապրանքի առաքում", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 6, "name": "Շինարարական փուլ", "grp": null, "lim_days": 3}, {"firm": "ae", "idx": 7, "name": "Որակի վերահսկում", "grp": null, "lim_days": 2}, {"firm": "ae", "idx": 8, "name": "Ավարտական փուլ", "grp": null, "lim_days": 0}, {"firm": "ae", "idx": 9, "name": "Ֆինանսական փուլ", "grp": null, "lim_days": 0}, {"firm": "eb", "idx": 0, "name": "Չափագրում", "grp": "Նախագծում", "lim_days": 2}, {"firm": "eb", "idx": 1, "name": "Տեխ. պայման", "grp": "Նախագծում", "lim_days": 0}, {"firm": "eb", "idx": 2, "name": "URBAN համաձայնություն", "grp": "Նախագծում", "lim_days": 0}, {"firm": "eb", "idx": 3, "name": "Պայմանագրային փուլ", "grp": "Նախագծում", "lim_days": 1}, {"firm": "eb", "idx": 4, "name": "Նախագիծ՝ ամբողջական", "grp": "Նախագծում", "lim_days": 5}, {"firm": "eb", "idx": 5, "name": "Գնառաջարկ / էսքիզ", "grp": "Նախագծում", "lim_days": 0}, {"firm": "eb", "idx": 6, "name": "ՀԷՑ համաձայնություն", "grp": "Նախագծում", "lim_days": 0}, {"firm": "eb", "idx": 7, "name": "Նախագծման ավարտ", "grp": "Նախագծում", "lim_days": 0}, {"firm": "eb", "idx": 8, "name": "Շին. պրոցեսի մեկնարկ", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 9, "name": "Տեխզննում և նոր օբյեկտի ձևավորում", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 10, "name": "Գնառաջարկ", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 11, "name": "Պայմանագիր", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 12, "name": "Ապրանքի գնում", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 13, "name": "Շին. խմբի բանակցություն", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 14, "name": "Շին. խմբի հրահանգավորում", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 15, "name": "Շին. աշխատանքների սկիզբ", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 16, "name": "Հիմնական ապրանքի մատակարարում", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 17, "name": "Ընթացիկ առաքում", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 18, "name": "Ավարտ", "grp": "Շինարարություն", "lim_days": 0}, {"firm": "eb", "idx": 19, "name": "7/9 արձանագրություն", "grp": "Հանձնում", "lim_days": 0}, {"firm": "eb", "idx": 20, "name": "Տեսչականի դիմում", "grp": "Հանձնում", "lim_days": 0}, {"firm": "eb", "idx": 21, "name": "Տեսչական կամ ԷլՏեխ", "grp": "Հանձնում", "lim_days": 0}, {"firm": "eb", "idx": 22, "name": "Տեսչական ստուգայց", "grp": "Հանձնում", "lim_days": 0}, {"firm": "eb", "idx": 23, "name": "Լարման տակ դնելու կարգադրություն", "grp": "Հանձնում", "lim_days": 0}, {"firm": "eb", "idx": 24, "name": "Հանձնված է", "grp": "Հանձնում", "lim_days": 0}];
  const pl = window.__FX.places;
  Object.assign(pl[0], { firm: 'ae', stage: 5, stage_at: iso(now - 1 * D), stage_done: false, holder_id: 'u-arsen', holder_name: 'Արսեն Ղազարյան' });
  Object.assign(pl[1], { firm: 'eb', stage: 15, stage_at: iso(now - 7 * D), stage_done: false, holder_id: 'u-arsen', holder_name: 'Արսեն Ղազարյան' });
  pl.push({ id: 'p3', name: 'Արթիկ', kind: 'client', lat: 40.6, lng: 43.9, radius: 200, client_name: 'Հաճախորդ Գ', phone: '099000333', address: 'Արթիկ 3', power_kw: 20, active: true, firm: 'ae', stage: 9, stage_at: iso(now - 2 * D), stage_done: false, holder_id: 'u-tamara', holder_name: 'Թամարա' });
  pl.push({ id: 'p4', name: 'Իջևան', kind: 'client', lat: 40.8, lng: 45.1, radius: 200, client_name: 'Հաճախորդ Դ', phone: '099000444', address: 'Իջևան 1', power_kw: 12, active: true, firm: 'ae', stage: 1, stage_at: iso(now - 4 * D), stage_done: false, holder_id: 'u-hayk', holder_name: 'Հայկ' });
  pl.push({ id: 'p5', name: 'Չարենցավան', kind: 'client', lat: 40.4, lng: 44.7, radius: 200, client_name: 'Հաճախորդ Ե', phone: '099000555', address: 'Չարենցավան 8', power_kw: 8, active: true, firm: 'ae', stage: 7, stage_at: iso(now - 1 * D), stage_done: false, holder_id: 'u-arsen', holder_name: 'Արսեն Ղազարյան' });
  window.__FX.place_msgs = [
    { id: 'm1', place_id: 'p3', at: iso(now - 3 * D), staff_id: 'u-arsen', by_name: 'Արսեն Ղազարյան', role: 'worker', kind: 'text', body: 'Վահանակները տեղադրված են', stage: 8 },
    { id: 'm2', place_id: 'p4', at: iso(now - 5 * D), staff_id: 'u-arsen', by_name: 'Արսեն Ղազարյան', role: 'worker', kind: 'text', body: 'Չափագրումը արված է', stage: 0 },
    { id: 'm3', place_id: 'p1', at: iso(now - 2 * H), staff_id: 'u-tamara', by_name: 'Թամարա', role: 'cashier', kind: 'text', body: 'Գնացեք վաղը առավոտյան', stage: 5 },
    { id: 'm4', place_id: 'p1', at: iso(now - 1 * D), staff_id: null, by_name: 'Համակարգ', role: 'system', kind: 'sys', body: 'Փոխանցվել է՝ Արսեն Ղազարյան · Թամարա', stage: 5 },
  ];

  // --- серверные функции объектов (как на сервере: проверка ответственного, идемпотентность по client_id) ---
  window.__FX.place_reads = [{ place_id: 'p1', staff_id: 'u-tamara', seen_at: iso(now - 30 * 60000) }];
  const PL = (id) => window.__FX.places.find((x) => x.id === id);
  const addMsg = (m) => { const row = Object.assign({ id: 'srv' + Math.random().toString(36).slice(2, 8), at: new Date().toISOString(), staff_id: window.__UID, by_name: 'Արսեն Ղազարյան', role: 'worker' }, m); window.__FX.place_msgs.push(row); return row; };
  R.place_msg_send = (a) => {
    const x = PL(a.p_place); if (!x) return { error: 'NOT_FOUND' };
    const ex = window.__FX.place_msgs.find((m) => m.place_id === a.p_place && m.client_id === a.p_client); if (ex) return ex;
    if (x.holder_id !== window.__UID) return { error: 'NOT_HOLDER' };
    if (a.p_kind === 'photo') return { error: 'WRONG_KIND' };
    if (a.p_kind === 'text' && !String(a.p_body || '').trim()) return { error: 'EMPTY' };
    if (a.p_kind !== 'text' && !(a.p_path || '').startsWith(window.__UID + '/')) return { error: 'NEED_FILE' };
    return addMsg({ place_id: a.p_place, client_id: a.p_client, kind: a.p_kind, body: a.p_body, path: a.p_path, fname: a.p_name, size_b: a.p_size, dur_s: a.p_dur, stage: x.stage, tag: a.p_tag || null });
  };
  R.place_photo_add = (a) => {
    const x = PL(a.p_place); if (!x) return { error: 'NOT_FOUND' };
    const ex = window.__FX.place_msgs.find((m) => m.place_id === a.p_place && m.client_id === a.p_client); if (ex) return ex;
    if (x.holder_id !== window.__UID) return { error: 'NOT_HOLDER' };
    if (!window.__FX.shifts.some((s) => !s.end_at)) return { error: 'NO_OPEN_SHIFT' };
    return addMsg({ place_id: a.p_place, client_id: a.p_client, kind: 'photo', path: a.p_path, stage: x.stage, tag: a.p_tag === 'qc' ? 'qc' : 'stage', body: a.p_note });
  };
  R.place_seen = (a) => { const r = window.__FX.place_reads.find((x) => x.place_id === a.p_place && x.staff_id === window.__UID); if (r) r.seen_at = new Date().toISOString(); else window.__FX.place_reads.push({ place_id: a.p_place, staff_id: window.__UID, seen_at: new Date().toISOString() }); return { ok: true }; };
  R.place_people = () => [{ id: 'u-arsen', name: 'Արսեն Ղազարյան', kind: 'master' }, { id: 'u-hayk', name: 'Հայկ Սարգսյան', kind: 'master' }, { id: 'u-vigen', name: 'Վիգեն Ավետիսյան', kind: 'master' }];
  R.place_pass = (a) => {
    const x = PL(a.p_place); if (!x) return { error: 'NOT_FOUND' };
    if (x.holder_id !== window.__UID) return { error: 'NOT_HOLDER' };
    if (!window.__FX.place_msgs.some((m) => m.place_id === x.id && m.kind === 'photo' && m.tag === 'stage' && m.stage === x.stage)) return { error: 'NEED_PHOTO' };
    const defs = window.__FX.stage_defs.filter((d) => d.firm === x.firm).sort((p, q) => p.idx - q.idx);
    const nxt = defs.find((d) => d.idx > x.stage);
    if (!nxt) { x.stage_done = true; return { ok: true, done: true }; }
    const who = R.place_people().find((p) => p.id === a.p_to); if (!who) return { error: 'NEED_STAFF' };
    x.stage = nxt.idx; x.stage_at = new Date().toISOString(); x.holder_id = who.id; x.holder_name = who.name; return { ok: true, stage: nxt.idx };
  };
  window.__FX.obj_reqs = window.__FX.obj_reqs || [{ id: 'rq1', place_id: 'p1', amount_asked: 40000, amount_approved: null, cat: 'materials', pay_how: 'cash', status: 'forwarded', by: 'Արսեն Ղազարյան', mine: true, at: new Date(Date.now() - 36e5).toISOString(), purpose: 'Նյութեր · Աբովյան' }];
  R.req_create_obj = (a) => {
    const x = PL(a.p_place); if (!x) return { error: 'NOT_FOUND' };
    if (!a.p_amount || a.p_amount <= 0) return { error: 'BAD_AMOUNT' };
    if (!['materials', 'machinery', 'crew', 'tool', 'fuel', 'other'].includes(a.p_cat)) return { error: 'BAD_KIND' };
    const r = { id: 'rq' + (window.__FX.obj_reqs.length + 1), place_id: x.id, amount_asked: a.p_amount, amount_approved: null, cat: a.p_cat, pay_how: a.p_how === 'transfer' ? 'transfer' : 'cash', status: 'new', by: 'Արսեն Ղազարյան', mine: true, at: new Date().toISOString(), purpose: a.p_cat };
    window.__FX.obj_reqs.unshift(r); return r;
  };
  R.place_reqs = (a) => window.__FX.obj_reqs.filter((r) => r.place_id === a.p_place);
  R.place_qc_ok = (a) => {
    const x = PL(a.p_place); if (!x) return { error: 'NOT_FOUND' };
    if (x.holder_id !== window.__UID) return { error: 'NOT_HOLDER' };
    if (!window.__FX.place_msgs.some((m) => m.place_id === x.id && m.tag === 'qc' && m.path && m.stage === x.stage)) return { error: 'NEED_PHOTO' };
    x.qc_at = new Date().toISOString(); x.qc_by = 'Արսեն Ղազարյան'; x.qc_stage = x.stage; return { ok: true };
  };
  R.place_unread = () => [{ place_id: 'p1', n: 1 }];
})();
