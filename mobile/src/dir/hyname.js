// Армянские падежи для имён в фразах — те же правила, что в базе (функция _hy, миграция 31v).
// c: 'dat' — кому (Արսենին), 'abl' — от кого (Արսենից), 'gen' — чей, у кого (Արսենի), 'nom' — определённая форма (Արսենը), 'nomv' — перед гласной (Արսենն)
export function hy(name, c) {
  const n = String(name || '').trim();
  if (!n) return '—';
  const ch = n.slice(-1).toLowerCase();
  if (!/[ա-ֆև]/.test(ch)) return n + (c === 'gen' ? '-ի' : c === 'dat' ? '-ին' : c === 'abl' ? '-ից' : c === 'nomv' ? '-ն' : '-ը');
  const v = 'աեէըիոօ'.includes(ch) || n.slice(-2).toLowerCase() === 'ու';
  if (c === 'gen') return n + ('աո'.includes(ch) ? 'յի' : ch === 'ը' ? '' : 'ի');   // чей, у кого (Արսենի մոտ)
  if (c === 'dat') return n + ('աո'.includes(ch) ? 'յին' : ch === 'ը' ? '' : 'ին');
  if (c === 'abl') return n + ('աո'.includes(ch) ? 'յից' : ch === 'ը' ? '' : 'ից');
  return n + (ch === 'ը' ? '' : v || c === 'nomv' ? 'ն' : 'ը');
}

// Служебные строки «кому передали · кто передал» одной фразой с падежами: «Թամարան փոխանցել է Վարդանին».
// Старые записи хранят имя получателя в именительном («Փոխանցվել է՝ Վարդան Սարգսյան»), новые — уже в дательном.
// Возвращает null, если строка не про передачу: тогда её показывают как есть.
const f1 = (n) => String(n || '').trim().split(' ')[0];
export function logPhrase(text, by) {
  const t = String(text || '').trim(), b = f1(by);
  if (!b) return null;
  const m = /^(Չափագրման հայտը փոխանցվել է|Փոխանցվել է)(՝?)\s+([^·]+?)\s*(·.*)?$/.exec(t);
  if (m) {
    const words = m[3].trim().split(' ');
    const to = m[2] || words.length > 1 ? hy(words[0], 'dat') : words[0];   // одно слово без «՝» — уже в дательном
    return hy(b, 'nom') + (m[1].startsWith('Չափ') ? ' չափագրման հայտը' : '') + ' փոխանցել է ' + to + (m[4] ? ' ' + m[4] : '');
  }
  if (t === 'Վերադարձվել է դրամարկղ') return hy(b, 'nom') + ' վերադարձրել է դրամարկղ';
  return null;
}
// То же для старых строк ленты объекта: «Փոխանցվել է՝ Վիգեն · Թամարա · …» → «Թամարան օբյեկտը փոխանցել է Վիգենին · …»
export function feedPhrase(text) {
  const p = String(text || '').split(' · ');
  const m = /^Փոխանցվել է՝\s*(.+)$/.exec(p[0] || '');
  if (!m || !p[1]) return String(text || '');
  return [hy(f1(p[1]), 'nomv') + ' օբյեկտը փոխանցել է ' + hy(f1(m[1]), 'dat')].concat(p.slice(2)).join(' · ');
}
