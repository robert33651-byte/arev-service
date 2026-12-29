// Подменяет mobile/src/platform.js в сборке для браузера: оболочка для компьютера, уведомления, перетаскивание файлов, просмотр фото.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { supabase } from '../../mobile/src/supabase';
import { signOutHere } from '../../mobile/src/tasks';
import { C, Icon, Tap } from '../../mobile/src/ui';
import { tr } from '../../mobile/src/i18n';
import { assetsOf } from 'expo-document-picker';
import { pop, tap } from 'expo-notifications';
import { saveAs } from 'expo-file-system';

export const WEB = true;
const WIDE = 1000, LOGO = '../../icons/arev-energy.png';
export function useWide() {
  const [w, setW] = useState(window.innerWidth >= WIDE);
  useEffect(() => { const f = () => setW(window.innerWidth >= WIDE); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return w;
}

// ---------- перетащить или вставить файл ----------
const drops = [];
let dragOn = null;
export function useFileDrop(cb) {
  const r = useRef(cb); r.current = cb;
  const on = !!cb;
  useEffect(() => { if (!on) return undefined; drops.push(r); return () => { const i = drops.indexOf(r); if (i >= 0) drops.splice(i, 1); }; }, [on]);
}
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
const topDrop = () => (drops.length ? drops[drops.length - 1].current : null);
const named = (f) => (/^image\.(png|jpe?g)$/i.test(f.name || '') ? new File([f], 'screenshot-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.' + (f.type.split('/')[1] || 'png'), { type: f.type }) : f);
let depth = 0;
window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; if (dragOn) dragOn(topDrop() ? 1 : 2); });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth && dragOn) dragOn(0); });
window.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; if (dragOn) dragOn(0); const f = topDrop(); if (f && e.dataTransfer.files.length) f(assetsOf(e.dataTransfer.files)); });
window.addEventListener('paste', (e) => { const L = e.clipboardData ? [...e.clipboardData.files] : []; const f = topDrop(); if (L.length && f) { e.preventDefault(); f(assetsOf(L.map(named))); } });

// ---------- ответ на сообщение мышью ----------
export function WebReply({ onReply, label, children }) {
  const box = useRef(null), btn = useRef(null);
  // кнопка встаёт сразу за сообщением: у чужих справа, у своих слева
  const place = () => {
    const w = box.current, m = w && w.firstElementChild; if (!m || !btn.current) return;
    const a = w.getBoundingClientRect(), b = m.getBoundingClientRect(), right = a.right - b.right, left = b.left - a.left;
    btn.current.style.left = (right >= left ? Math.min(b.right - a.left + 8, a.width - 36) : Math.max(left - 42, 0)) + 'px';
  };
  return (
    <div className="wr" ref={box} onMouseEnter={place} onFocus={place} onTouchStart={place}>
      {children}
      <button type="button" className="wrb" ref={btn} title={label} aria-label={label} onClick={onReply}><Icon name="arrow-undo" size={16} color={C.pine} /></button>
    </div>
  );
}

// ---------- фото и чертежи: колесо увеличивает, мышь двигает, стрелки листают ----------
export function WebGallery({ view, onClose }) {
  const L = view.list, [i, setI] = useState(view.index || 0), [z, setZ] = useState({ k: 1, x: 0, y: 0 });
  const box = useRef(null), drag = useRef(null), cur = L[i] || L[0];
  const go = (d) => { setI((n) => Math.max(0, Math.min(L.length - 1, n + d))); setZ({ k: 1, x: 0, y: 0 }); };
  useEffect(() => { const h = (e) => { if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  const zoom = (f, cx, cy) => setZ((o) => { const k = Math.max(1, Math.min(8, o.k * f)); if (k === 1) return { k: 1, x: 0, y: 0 }; const r = k / o.k; return { k, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r }; });
  useEffect(() => { const n = box.current; const h = (e) => { e.preventDefault(); const b = n.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2); }; n.addEventListener('wheel', h, { passive: false }); return () => n.removeEventListener('wheel', h); }, []);
  const save = async () => { try { const b = await (await fetch(cur.url)).blob(); saveAs(URL.createObjectURL(b), 'arev-' + (cur.at ? String(cur.at).slice(0, 10) : 'photo') + '-' + (i + 1) + '.' + ((b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'))); } catch (e) { window.open(cur.url, '_blank', 'noopener'); } };
  const B = ({ ic, l, on, dis }) => <button type="button" className="gb" aria-label={l} title={l} disabled={dis} onClick={on}><Icon name={ic} size={22} color="#fff" /></button>;
  const at = cur.at ? new Date(cur.at) : null, p2 = (n) => String(n).padStart(2, '0');
  return (
    <div className="gal">
      <div className="gt"><span>{[cur.by, at ? p2(at.getDate()) + '.' + p2(at.getMonth() + 1) + ' ' + p2(at.getHours()) + ':' + p2(at.getMinutes()) : '', L.length > 1 ? i + 1 + ' / ' + L.length : ''].filter(Boolean).join(' · ')}</span>
        <B ic="remove" l="Փոքրացնել" on={() => zoom(1 / 1.5, 0, 0)} /><B ic="add" l="Մեծացնել" on={() => zoom(1.5, 0, 0)} /><B ic="m:download" l="Ներբեռնել" on={save} /><B ic="close" l="Փակել" on={onClose} /></div>
      <div className="gi" ref={box} style={{ cursor: z.k > 1 ? 'grab' : 'zoom-in' }}
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, ox: z.x, oy: z.y, m: 0 }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; d.m = Math.max(d.m, Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y)); if (z.k > 1) setZ((o) => ({ ...o, x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })); }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && d.m < 5 && z.k === 1) { const b = e.currentTarget.getBoundingClientRect(); zoom(2.5, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2); } }}>
        <img src={cur.url} alt="" draggable={false} style={{ transform: `translate(${z.x}px,${z.y}px) scale(${z.k})` }} />
      </div>
      {L.length > 1 ? <><div className="gn l"><B ic="chevron-back" l="Նախորդը" dis={!i} on={() => go(-1)} /></div><div className="gn r"><B ic="chevron-forward" l="Հաջորդը" dis={i === L.length - 1} on={() => go(1)} /></div></> : null}
    </div>
  );
}

// ---------- уведомления: те же, что приходят на телефон ----------
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.06; o.start(); setTimeout(() => { o.stop(); c.close(); }, 220); } catch (e) {} }
const dataOf = (n) => ({ taskId: n.task_id || null, link: n.link || null });
function useNotices(uid, onNew) {
  const [list, setList] = useState([]), [seen, setSeen] = useState(0);
  const last = useRef(null), base = useRef(document.title), K = 'o:note.' + uid;
  useEffect(() => {
    let off = false;
    try { setSeen(+localStorage.getItem(K) || 0); } catch (e) {}
    const poll = async () => {
      const r = await supabase.rpc('my_notices', { p_after: last.current }); if (off || r.error || !Array.isArray(r.data)) return;
      const first = last.current == null, L = r.data;
      if (first) last.current = 0;
      if (!L.length) return;
      last.current = L[L.length - 1].id;
      setList((o) => o.concat(L).slice(-30));
      if (!first) { L.forEach((n) => { pop(n.title, n.body, dataOf(n)); onNew(n); }); beep(); }
    };
    poll(); const t = setInterval(poll, 30000); return () => { off = true; clearInterval(t); };
  }, [uid]);
  const n = list.filter((x) => x.id > seen).length;
  useEffect(() => { document.title = (n ? '(' + n + ') ' : '') + base.current; }, [n]);
  const read = () => { const m = last.current || 0; setSeen(m); try { localStorage.setItem(K, String(m)); } catch (e) {} };
  return { list, n, seen, read };
}

const ITEMS = [['home', 'Сегодня', 'm:home-variant'], ['objects', 'Объекты', 'm:home-city'], ['tasks', 'Задачи', 'm:clipboard-check'], ['profile', 'Профиль', 'm:account']];
export function WebShell({ ctx, tab, view, onTab, onPlus, badges, side, children }) {
  const wide = useWide();
  const [bell, setBell] = useState(false), [toasts, setToasts] = useState([]), [drag, setDrag] = useState(0);
  dragOn = setDrag;
  const N = useNotices(ctx.uid, (n) => { setToasts((o) => o.concat(n).slice(-3)); setTimeout(() => setToasts((o) => o.filter((x) => x.id !== n.id)), 12000); ctx.load && ctx.load(); });
  const open = (n) => { setBell(false); N.read(); setToasts((o) => o.filter((x) => x.id !== n.id)); tap(dataOf(n)); };
  const showBell = () => { setBell((x) => !x); if (!bell) setTimeout(N.read, 1500); };
  const st = ctx.st, empty = side && view.name === 'home';
  const cur = view.name === 'home' ? tab : view.name === 'obj' || view.name === 'leadchat' ? 'objects' : null;
  const row = (k, ic, l, on, press, b) => (
    <Tap key={k} onPress={press} accessibilityRole="button" accessibilityLabel={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 16, paddingHorizontal: 12, backgroundColor: on ? 'rgba(255,255,255,0.14)' : 'transparent' }}>
      <Icon name={ic} size={22} color={on ? '#fff' : 'rgba(232,241,237,0.78)'} />
      <Text numberOfLines={1} style={{ flex: 1, color: on ? '#fff' : 'rgba(232,241,237,0.86)', fontSize: 14.5, letterSpacing: -0.2, fontWeight: on ? '700' : '600' }}>{l}</Text>
      {b ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: k === 'bell' ? C.bad : C.sun, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: k === 'bell' ? '#fff' : C.sunInk, fontSize: 12, fontWeight: '800' }}>{b}</Text></View> : null}
    </Tap>
  );
  const hhmm = (t) => { const d = new Date(t), p = (x) => String(x).padStart(2, '0'); return (d.toDateString() === new Date().toDateString() ? '' : p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ') + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const note = (n, fresh) => (
    <Tap key={n.id} onPress={() => open(n)} accessibilityRole="button" style={{ borderRadius: 16, backgroundColor: fresh ? C.sunSoft : '#f3f6f5', padding: 12, gap: 2 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}><Text style={{ flex: 1, color: C.ink, fontWeight: '800', fontSize: 14.5 }}>{n.title}</Text><Text style={{ color: C.muted, fontSize: 12 }}>{hhmm(n.at)}</Text></View>
      {n.body ? <Text style={{ color: C.muted, fontSize: 13.5 }}>{n.body}</Text> : null}
    </Tap>);
  return (
    <View style={{ flex: 1, flexDirection: 'row', minHeight: 0 }}>
      {wide ? (
        <View style={{ width: 232, backgroundColor: C.pine, paddingHorizontal: 12, paddingTop: 16, paddingBottom: 14, gap: 4 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10, alignItems: 'center' }}><img src={LOGO} alt="Arev Energy" style={{ height: 34, maxWidth: '100%', objectFit: 'contain' }} /></View>
          <Tap onPress={onPlus} accessibilityRole="button" accessibilityLabel={tr('Новое')} style={{ minHeight: 48, borderRadius: 16, backgroundColor: C.sun, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
            <Icon name="add" size={24} color={C.sunInk} /><Text style={{ color: C.sunInk, fontWeight: '800', fontSize: 15.5 }}>{tr('Новое')}</Text>
          </Tap>
          {ITEMS.map(([k, l, ic]) => row(k, cur === k ? ic : ic + '-outline', tr(l), cur === k, () => onTab(k), badges && badges[k]))}
          <View style={{ flex: 1 }} />
          {row('bell', 'm:bell-outline', 'Ծանուցումներ', bell, showBell, N.n)}
          {row('out', 'log-out-outline', tr('Выйти'), false, () => signOutHere())}
          <Text numberOfLines={1} style={{ color: 'rgba(232,241,237,0.7)', fontSize: 12.5, paddingHorizontal: 14, paddingTop: 6 }}>{st.staff && st.staff.name}</Text>
        </View>
      ) : null}
      {side ? <View key="side" style={{ width: 364, borderRightWidth: 1, borderRightColor: C.line, minHeight: 0 }}>{side}</View> : null}
      <View key="main" style={{ flex: 1, minWidth: 0, minHeight: 0, alignItems: 'center' }}>
        {empty ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }}>
            <Icon name="m:home-city-outline" size={56} color="rgba(18,58,51,0.35)" />
            <Text style={{ color: C.muted, fontSize: 16, fontWeight: '600', textAlign: 'center' }}>Ընտրեք օբյեկտը կամ հաճախորդին ձախ ցանկից</Text>
          </View>
        ) : <View style={{ flex: 1, width: '100%', maxWidth: 860, minHeight: 0 }}>{children}</View>}
      </View>
      {bell ? (
        <Pressable onPress={() => setBell(false)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <Pressable onPress={() => {}} style={{ position: 'absolute', left: wide ? 244 : 12, bottom: wide ? 16 : 100, width: 380, maxWidth: '94%', maxHeight: '78%', backgroundColor: '#fff', borderRadius: 22, padding: 14, gap: 10, boxShadow: '0 18px 50px rgba(8,30,26,.3)' }}>
            <Text style={{ color: C.ink, fontWeight: '800', fontSize: 17 }}>Ծանուցումներ</Text>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {window.Notification && Notification.permission === 'default' ? <Tap onPress={() => Notification.requestPermission()} style={{ borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 12 }}><Text style={{ color: C.pine, fontWeight: '700' }}>Թույլատրել ծանուցումները, երբ այլ էջում եք</Text></Tap> : null}
              {N.list.length ? N.list.slice().reverse().map((n) => note(n, n.id > N.seen)) : <Text style={{ color: C.muted }}>Վերջին երեք օրվա ընթացքում ծանուցումներ չկան։</Text>}
            </ScrollView>
          </Pressable>
        </Pressable>
      ) : null}
      {wide ? null : <Tap onPress={showBell} accessibilityRole="button" accessibilityLabel="Ծանուցումներ" style={{ position: 'absolute', right: 64, top: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.8)', alignItems: 'center', justifyContent: 'center', display: view.name === 'home' && tab === 'home' ? 'flex' : 'none' }}><Icon name="m:bell-outline" size={22} color={C.pine} />{N.n ? <View style={{ position: 'absolute', top: 4, right: 4, width: 11, height: 11, borderRadius: 6, backgroundColor: C.bad }} /> : null}</Tap>}
      {toasts.length ? <View pointerEvents="box-none" style={{ position: 'absolute', right: 16, top: 16, width: 360, maxWidth: '92%', gap: 8 }}>{toasts.map((n) => <View key={n.id} style={{ borderRadius: 18, backgroundColor: '#fff', padding: 4, boxShadow: '0 12px 36px rgba(8,30,26,.28)' }}>{note(n, true)}</View>)}</View> : null}
      {drag ? <div className="drop"><div>{drag === 1 ? 'Գցեք ֆայլն այստեղ՝ կցելու համար' : 'Նախ բացեք օբյեկտը, որին պետք է կցել ֆայլը'}</div></div> : null}
    </View>
  );
}
