// Chrome не знает армянских названий месяцев и дней (подставляет английские) — пишем их сами.
const M = ['հունվար', 'փետրվար', 'մարտ', 'ապրիլ', 'մայիս', 'հունիս', 'հուլիս', 'օգոստոս', 'սեպտեմբեր', 'հոկտեմբեր', 'նոյեմբեր', 'դեկտեմբեր'];
const MG = ['հունվարի', 'փետրվարի', 'մարտի', 'ապրիլի', 'մայիսի', 'հունիսի', 'հուլիսի', 'օգոստոսի', 'սեպտեմբերի', 'հոկտեմբերի', 'նոյեմբերի', 'դեկտեմբերի'];
const MS = ['հնվ', 'փտվ', 'մրտ', 'ապր', 'մյս', 'հնս', 'հլս', 'օգս', 'սեպ', 'հոկ', 'նոյ', 'դեկ'];
const W = ['կիրակի', 'երկուշաբթի', 'երեքշաբթի', 'չորեքշաբթի', 'հինգշաբթի', 'ուրբաթ', 'շաբաթ'], WS = ['կիր', 'երկ', 'երք', 'չրք', 'հնգ', 'ուր', 'շբթ'];
const old = Date.prototype.toLocaleDateString, p2 = (n) => String(n).padStart(2, '0');
// eslint-disable-next-line no-extend-native
Date.prototype.toLocaleDateString = function (l, o) {
  if (l !== 'hy-AM') return old.call(this, l, o);
  const x = o || { day: '2-digit', month: '2-digit', year: 'numeric' }, d = this.getDate(), m = this.getMonth(), out = [];
  if (x.weekday) out.push((x.weekday === 'long' ? W : WS)[this.getDay()]);
  if (x.month === 'long' || x.month === 'short') {
    const name = x.month === 'short' ? MS[m] : x.day ? MG[m] : M[m];
    out.push((x.year ? this.getFullYear() + ' թ. ' : '') + name + (x.day ? ' ' + d : ''));
  } else if (x.month || x.day || x.year) out.push([x.day ? p2(d) : '', x.month ? p2(m + 1) : '', x.year ? this.getFullYear() : ''].filter(Boolean).join('.'));
  return out.join(', ');
};
