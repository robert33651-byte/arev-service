// Окно с вопросом (на телефоне — системное). Весь текст ставится как текст, не как разметка.
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const queue = []; let open = false;
function next() {
  const q = queue.shift(); if (!q) { open = false; return; }
  open = true;
  const prev = document.activeElement;
  const wrap = el('div', 'al'), box = el('div', 'alb'); wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-modal', 'true');
  if (q.title) box.appendChild(el('div', 'alt', q.title));
  if (q.msg) box.appendChild(el('div', 'alm', q.msg));
  const row = el('div', 'alr'); const L = q.btns && q.btns.length ? q.btns : [{ text: 'Լավ' }];
  const done = (b) => { document.removeEventListener('keydown', key, true); wrap.remove(); try { if (prev && prev.focus) prev.focus(); } catch (e) {} next(); if (b && b.onPress) b.onPress(); };
  const cancel = L.find((b) => b.style === 'cancel') || (L.length === 1 ? L[0] : null);
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (cancel) done(cancel); } };
  if (L.length > 2) row.classList.add('col');
  L.forEach((b) => { const n = el('button', 'albtn' + (b.style ? ' ' + b.style : ''), b.text || 'Լավ'); n.type = 'button'; n.onclick = () => done(b); row.appendChild(n); });
  box.appendChild(row); wrap.appendChild(box); document.body.appendChild(wrap);
  document.addEventListener('keydown', key, true);
  const f = row.querySelector('.albtn:not(.cancel):not(.destructive)') || row.querySelector('.albtn'); if (f) f.focus();
}
export const Alert = { alert: (title, msg, btns) => { queue.push({ title, msg, btns }); if (!open) next(); }, prompt() {} };
