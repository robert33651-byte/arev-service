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
