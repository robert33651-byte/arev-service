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
})();
