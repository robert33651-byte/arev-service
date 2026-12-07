// Язык админки: русский (по умолчанию) или армянский. Переключатель — в «Настройках».
// Исходные тексты в коде русские; при армянском языке все тексты на странице
// (включая окна, уведомления и подсказки) переводятся по словарю hy.js сразу после появления.
(function () {
  var KEY = 'arevadm.lang';
  var lang = 'ru';
  try { var v = JSON.parse(localStorage.getItem(KEY)); if (v === 'hy' || v === 'ru') lang = v; } catch (e) {}
  window.ARLANG = lang;
  window.setAdminLang = function (l) {
    if (l !== 'ru' && l !== 'hy') return;
    try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    location.reload();
  };
  if (lang !== 'hy') return;
  document.documentElement.lang = 'hy';
  var D = window.HY_DICT || {};
  var CY = /[А-Яа-яЁё]/, WORD = /[А-Яа-яЁё]+/g;
  function letters(k) { return k.replace(/[^А-Яа-яЁё]/g, '').length; }
  // Индекс: первое русское слово фразы → фразы (длинные вперёд). Поиск идёт по словам текста,
  // а не одним огромным регулярным выражением: на телефоне это в десятки раз быстрее.
  var IDX = Object.create(null);
  Object.keys(D).forEach(function (k) {
    if (!k || !D[k] || !CY.test(k)) return;
    var L = letters(k);
    if (L === 1 && k === k.toUpperCase() && k.length === 1) return;   // буквы-метки на карте: только точное совпадение
    var m = /[А-Яа-яЁё]+/.exec(k);
    (IDX[m[0]] = IDX[m[0]] || []).push({ k: k, pre: m.index, short: L <= 3, b0: CY.test(k[0]), b1: CY.test(k[k.length - 1]) });
  });
  Object.keys(IDX).forEach(function (w) { IDX[w].sort(function (a, b) { return b.k.length - a.k.length; }); });
  // Длинные фразы переводятся всегда. Короткие слова (в, с, из, мин, км…) — только рядом с цифрами
  // или в тексте, где уже нашлась фраза интерфейса: иначе они портили бы имена и тексты сотрудников.
  // Все подходящие фразы собираются сразу, затем выбирается набор без пересечений, который покрывает
  // больше всего русского текста. Иначе короткая фраза («мин назад») съедала начало длинной
  // («назад, новых данных с телефона нет»), и остаток переводился по словам — получалась каша.
  function pass(s, shortOk) {
    var C = [], m, i, c, st, en;
    WORD.lastIndex = 0;
    while ((m = WORD.exec(s))) {
      var list = IDX[m[0]]; if (!list) continue;
      for (i = 0; i < list.length; i++) {
        c = list[i]; if (c.short !== shortOk) continue;
        st = m.index - c.pre; if (st < 0) continue;
        if (!s.startsWith(c.k, st)) continue;
        en = st + c.k.length;
        if (c.b0 && st > 0 && CY.test(s[st - 1])) continue;
        if (c.b1 && en < s.length && CY.test(s[en])) continue;
        C.push({ st: st, en: en, w: letters(c.k) * 100 - 1, r: D[c.k] });
      }
    }
    if (!C.length) return s;
    C.sort(function (a, b) { return a.en - b.en || a.st - b.st; });
    // best[j] — лучший вес среди первых j кандидатов; pick — как к нему пришли
    var n = C.length, best = [0], pick = [null], j, k, lo, hi, take;
    for (j = 1; j <= n; j++) {
      c = C[j - 1]; lo = 0; hi = j - 1;
      while (lo < hi) { k = (lo + hi + 1) >> 1; if (C[k - 1].en <= c.st) lo = k; else hi = k - 1; }
      take = best[lo] + c.w;
      if (take > best[j - 1]) { best[j] = take; pick[j] = [lo, c]; } else { best[j] = best[j - 1]; pick[j] = null; }
    }
    var chosen = []; j = n;
    while (j > 0) { if (pick[j]) { chosen.push(pick[j][1]); j = pick[j][0]; } else j--; }
    chosen.reverse();
    var out = '', last = 0;
    for (i = 0; i < chosen.length; i++) { out += s.slice(last, chosen[i].st) + chosen[i].r; last = chosen[i].en; }
    return out + s.slice(last);
  }
  var cache = Object.create(null), cacheN = 0;
  function t(s) {
    if (!s || !CY.test(s)) return s;
    var c = cache[s]; if (c !== undefined) return c;
    var out, m2 = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (D[m2[2]]) out = m2[1] + D[m2[2]] + m2[3];   // текст целиком есть в словаре
    else {
      out = pass(s, false);
      if (out !== s || /\d/.test(s)) out = pass(out, true);
      else { var o2 = pass(out, true); if (!CY.test(o2)) out = o2; }   // короткая подпись целиком из коротких слов («по GPS», «— нет —»)
      if (out !== s) out = out.replace(/([^\s]) {2,}/g, '$1 ');
    }
    if (++cacheN > 5000) { cache = Object.create(null); cacheN = 0; }
    cache[s] = out; return out;
  }
  window.tr = t;
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function node(n) {
    if (n.nodeType === 3) {
      var pe = n.parentNode, p = pe && pe.nodeName;
      if (p === 'SCRIPT' || p === 'STYLE' || p === 'TEXTAREA') return;
      if (pe && pe.closest && pe.closest('[data-noi18n]')) return;
      var v = n.nodeValue, o = t(v); if (o !== v) n.nodeValue = o;
    } else if (n.nodeType === 1) {
      var nm = n.nodeName; if (nm === 'SCRIPT' || nm === 'STYLE') return;
      // то, что ввёл человек (заметки, расшифровки, названия задач), не переводим
      if (n.hasAttribute('data-noi18n') || n.isContentEditable) return;
      for (var i = 0; i < ATTRS.length; i++) {
        var a = n.getAttribute(ATTRS[i]);
        if (a) { var b = t(a); if (b !== a) n.setAttribute(ATTRS[i], b); }
      }
      if (nm === 'INPUT' && (n.type === 'button' || n.type === 'submit') && n.value) n.value = t(n.value);
      if (nm === 'TEXTAREA') return;   // подсказку (placeholder) перевели выше, а введённый текст не трогаем
      for (var c = n.firstChild; c; c = c.nextSibling) node(c);
    }
  }
  var obs = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') node(m.target);
      else if (m.type === 'attributes') { if (m.target.closest && m.target.closest('[data-noi18n]')) continue; var a = m.target.getAttribute(m.attributeName); if (a) { var b = t(a); if (b !== a) m.target.setAttribute(m.attributeName, b); } }
      else for (var j = 0; j < m.addedNodes.length; j++) node(m.addedNodes[j]);
    }
  });
  function start() {
    document.title = t(document.title);
    node(document.body);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

// ---------- календарь: дата всегда в виде дд/мм/гг (а не как в языке браузера) ----------
// Работает в Chrome / Edge / Android / Safari: родной текст поля скрыт, поверх показан наш формат; клик открывает календарь.
(function () {
  var ok = false;
  try { ok = !!(window.CSS && CSS.supports && CSS.supports('selector(::-webkit-datetime-edit)')); } catch (e) {}
  if (!ok) return;
  var PH = window.ARLANG === 'hy' ? 'օր/ամիս/տարի' : 'дд/мм/гг';
  // Справа — зона значка: нажатие открывает штатный календарь браузера. Остальное поле — для ввода с клавиатуры:
  // цифры подряд, дд мм гг (071226 → 07/12/26); можно и с четырьмя цифрами года (07122026).
  var css = 'input[type=date][data-dmy]::-webkit-datetime-edit{display:none}' +
    'input[type=date][data-dmy]{position:relative;min-width:172px;min-height:2.6em;cursor:pointer;display:inline-flex;align-items:center;' +
      'background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%238a9a95%27 stroke-width=%272%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Crect x=%273%27 y=%275%27 width=%2718%27 height=%2716%27 rx=%272%27/%3E%3Cpath d=%27M3 10h18M8 3v4M16 3v4%27/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 12px center!important;background-size:16px 16px!important}' +
    'input[type=date][data-dmy]::before{content:attr(data-dmy);position:absolute;left:14px;right:36px;top:50%;transform:translateY(-50%);white-space:nowrap;overflow:hidden;font-variant-numeric:tabular-nums;pointer-events:none}' +
    'input[type=date][data-dmy]::-webkit-calendar-picker-indicator{position:absolute;right:0;top:0;width:44px;height:100%;margin:0;padding:0;opacity:0;cursor:pointer}' +
    'input[type=date][data-dmy]{cursor:text}input[type=date][data-dmy][data-typing]::before{opacity:1}' +
    'input[type=date][data-dmy][data-empty]::before{opacity:.5}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function fmtBuf(b) { var s = b.slice(0, 2); if (b.length > 2) s += '/' + b.slice(2, 4); if (b.length > 4) s += '/' + b.slice(4); return s + (b.length < 6 ? '_' : ''); }
  function upd(el) {
    if (el.__buf) { el.setAttribute('data-dmy', fmtBuf(el.__buf)); el.setAttribute('data-typing', ''); el.removeAttribute('data-empty'); return; }
    if (el.hasAttribute('data-typing')) el.removeAttribute('data-typing');
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(el.value || '');
    var t = m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) : PH;
    if (el.getAttribute('data-dmy') !== t) el.setAttribute('data-dmy', t);
    if (m) { if (el.hasAttribute('data-empty')) el.removeAttribute('data-empty'); } else if (!el.hasAttribute('data-empty')) el.setAttribute('data-empty', '');
  }
  function fire(el) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  // ввод даты цифрами с клавиатуры
  function key(e) {
    var el = e.target; if (!el || !el.matches || !el.matches('input[type=date]') || el.disabled || el.readOnly || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key, b = el.__buf || '';
    if (/^\d$/.test(k)) {
      e.preventDefault(); if (b.length >= 8) return; b += k; el.__buf = b;
      var full = b.length === 8 || (b.length === 6 && b.slice(4) !== '20' && b.slice(4) !== '19');
      if (full) {
        var d = +b.slice(0, 2), mo = +b.slice(2, 4), y = b.length === 8 ? +b.slice(4) : 2000 + +b.slice(4), dt = new Date(y, mo - 1, d);
        if (mo >= 1 && mo <= 12 && d >= 1 && dt.getDate() === d && y >= 2000 && y <= 2099) {
          var v = y + '-' + b.slice(2, 4) + '-' + b.slice(0, 2);
          if ((!el.max || v <= el.max) && (!el.min || v >= el.min)) { el.__buf = ''; el.value = v; upd(el); fire(el); return; }
        }
        el.__buf = ''; upd(el); el.style.outline = '2px solid #c23d2c'; setTimeout(function () { el.style.outline = ''; }, 900); return;   // такой даты нет — начать заново
      }
      upd(el);
    } else if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault();
      if (b) { el.__buf = b.slice(0, -1); upd(el); } else if (el.value) { el.value = ''; upd(el); fire(el); }
    } else if (k === '/' || k === '.' || k === '-' || k === ' ') { e.preventDefault(); if (b.length === 1 || b.length === 3) { el.__buf = b.slice(0, -1) + '0' + b.slice(-1); upd(el); } }
    else if (k === 'Escape' && b) { el.__buf = ''; upd(el); }
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches('input[type=date]')) upd(root);
    var L = root.querySelectorAll ? root.querySelectorAll('input[type=date]') : [];
    for (var i = 0; i < L.length; i++) upd(L[i]);
  }
  function go() {
    scan(document.body);
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) scan(ms[i].addedNodes[j]); })
      .observe(document.body, { childList: true, subtree: true });
    var h = function (e) { var t = e.target; if (t && t.matches && t.matches('input[type=date]')) upd(t); };
    document.addEventListener('input', h, true); document.addEventListener('change', h, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('blur', function (e) { var t = e.target; if (t && t.__buf) { t.__buf = ''; upd(t); } }, true);
  }
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
