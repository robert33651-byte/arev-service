// Календарь в виде дд/мм/гг с вводом с клавиатуры — та же логика, что в i18n.js (касса); отдельным файлом для новой админки,
// чтобы не подключать туда перевод целиком.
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
