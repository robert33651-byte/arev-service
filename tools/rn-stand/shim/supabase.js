// Фальшивый Supabase для стенда: таблицы лежат в window.__FX, серверные функции — в window.__RPCS (по имени).
const FX = () => (window.__FX = window.__FX || {});
const LISTY = /^(get_pool|my_tasks|exp_my2|order_bringers|cash_people)$/;
function Q(t) {
  let rows = (FX()[t] || []).slice(), op = null, payload = null, single = false;
  const apply = () => {
    const tab = FX()[t] || (FX()[t] = []);
    if (op === 'insert') { const arr = Array.isArray(payload) ? payload : [payload]; const out = arr.map((r) => Object.assign({ id: r.id || 'n' + Math.random().toString(36).slice(2, 8), created_at: new Date().toISOString() }, r)); out.forEach((r) => tab.push(r)); window.__WRITES = (window.__WRITES || []).concat([{ t, op, payload }]); return out; }
    if (op === 'update') { rows.forEach((r) => Object.assign(r, payload)); window.__WRITES = (window.__WRITES || []).concat([{ t, op, payload }]); return rows; }
    if (op === 'delete') { FX()[t] = tab.filter((r) => !rows.includes(r)); window.__WRITES = (window.__WRITES || []).concat([{ t, op }]); return rows; }
    if (op === 'upsert') { const r = payload; const ex = tab.find((x) => x.id && x.id === r.id); if (ex) Object.assign(ex, r); else tab.push(r); return [r]; }
    return rows;
  };
  const res = () => { const d = apply(); if (window.__FAIL && window.__FAIL[t]) return { data: null, error: { message: window.__FAIL[t] } }; return { data: single ? (d[0] || null) : d, error: null }; };
  const q = {
    select: () => q, order: (c, o) => { const asc = !o || o.ascending !== false; rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)); return q; },
    limit: (n) => { rows = rows.slice(0, n); return q; }, range: (a, b) => { rows = rows.slice(a, b + 1); return q; },
    eq: (c, v) => { rows = rows.filter((r) => r[c] === v); return q; }, neq: (c, v) => { rows = rows.filter((r) => r[c] !== v); return q; },
    in: (c, a) => { rows = rows.filter((r) => a.includes(r[c])); return q; },
    is: (c, v) => { rows = rows.filter((r) => (v === null ? r[c] == null : r[c] === v)); return q; },
    gte: (c, v) => { rows = rows.filter((r) => r[c] >= v); return q; }, lte: (c, v) => { rows = rows.filter((r) => r[c] <= v); return q; }, gt: (c, v) => { rows = rows.filter((r) => r[c] > v); return q; }, lt: (c, v) => { rows = rows.filter((r) => r[c] < v); return q; },
    or: () => q, not: () => q, ilike: () => q, like: () => q,
    insert: (p) => { op = 'insert'; payload = p; return q; }, update: (p) => { op = 'update'; payload = p; return q; }, delete: () => { op = 'delete'; return q; }, upsert: (p) => { op = 'upsert'; payload = p; return q; },
    maybeSingle: () => { single = true; return Promise.resolve(res()); }, single: () => { single = true; return Promise.resolve(res()); },
    then: (f, r) => Promise.resolve(res()).then(f, r),
  };
  return q;
}
const auth = { listeners: [] };
export function createClient() {
  const sess = () => (window.__NOSESSION ? null : { user: { id: window.__UID || 'u-arsen', email: 'x@staff.arevservice.app' }, access_token: 'tok' });
  return {
    from: Q,
    rpc: async (n, a) => {
      (window.__RPC = window.__RPC || []).push({ n, a });
      if (window.__OFFLINE) return { data: null, error: { message: 'Network request failed' } };
      const h = (window.__RPCS || {})[n];
      if (h) { try { const d = await h(a); if (d && d.__error) return { data: null, error: { message: d.__error } }; return { data: d, error: null }; } catch (e) { return { data: null, error: { message: String(e.message || e) } }; } }
      return { data: LISTY.test(n) ? [] : null, error: null };
    },
    auth: {
      getSession: async () => ({ data: { session: sess() } }),
      onAuthStateChange: (f) => { auth.listeners.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
      signInWithPassword: async (c) => { window.__SIGNIN = c; if (window.__LOGINFAIL) return { data: null, error: { message: 'Invalid login credentials' } }; window.__NOSESSION = false; return { data: { session: sess() }, error: null }; },
      signUp: async (c) => { window.__SIGNUP = c; return { data: { session: sess() }, error: null }; },
      signOut: async () => { window.__NOSESSION = true; auth.listeners.forEach((f) => f('SIGNED_OUT', null)); return { error: null }; },
      startAutoRefresh() {}, stopAutoRefresh() {}, getUser: async () => ({ data: { user: sess() && sess().user } }),
    },
    storage: { from: (b) => ({
      upload: async (p, body, o) => { (window.__UP = window.__UP || []).push({ b, p, o }); if (window.__UPFAIL) return { data: null, error: { message: 'Network request failed' } }; return { data: { path: p }, error: null }; },
      createSignedUrl: async (p) => ({ data: { signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, error: null }),
      getPublicUrl: (p) => ({ data: { publicUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' } }),
      remove: async () => ({ data: [], error: null }) }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; }, unsubscribe() {} }), removeChannel() {},
  };
}
