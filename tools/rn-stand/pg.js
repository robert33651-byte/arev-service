// Настоящая база под экраном: серверные функции стенда уходят в локальный Postgres (копия с миграциями), таблицы возвращаются в __FX.
const { execFileSync } = require('child_process');
const DB = process.env.E2E || 'e2e', q = (sql) => execFileSync('psql', ['-h', '/tmp/pgrun', '-p', '5433', '-U', 'pgtest', '-d', DB, '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
exports.q = q;
const lit = (v) => (v === null || v === undefined ? 'null' : typeof v === 'object' ? "'" + JSON.stringify(v).replace(/'/g, "''") + "'" : "'" + String(v).replace(/'/g, "''") + "'");
exports.rpc = (uid, n, a) => { try { const r = q(`begin; set local role authenticated; select set_config('request.jwt.claim.sub','${uid}',true); select set_config('request.jwt.claims','{"sub":"${uid}","role":"authenticated"}',true); select '@@'||coalesce(to_jsonb(x)::text,'null') from public.${n}(${Object.entries(a || {}).map(([k, v]) => k + ' => ' + lit(v)).join(', ')}) x; commit;`); const t = r.split('\n').find((x) => x.startsWith('@@')); return JSON.parse(t.slice(2)); } catch (e) { return { __error: String(e.stderr || e.message).slice(0, 400) }; } };
exports.tables = () => Object.fromEntries(['leads', 'places', 'place_msgs', 'stage_defs', 'staff'].map((t) => [t, JSON.parse(q(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.${t} x`))]));
// fns — какие функции брать из базы
exports.attach = async (p, uid, fns) => { await p.exposeFunction('__pg', (n, a) => { const r = exports.rpc(uid, n, a); return { r, T: exports.tables() }; }); };
