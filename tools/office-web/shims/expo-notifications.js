// Уведомления открытой страницы: окно браузера (если разрешено). Напоминания — таймером, пока вкладка открыта.
const taps = new Set(), plan = new Map(); let n = 0;
export const tap = (data) => { const id = 'w' + Date.now(); taps.forEach((f) => f({ notification: { date: Date.now(), request: { identifier: id, content: { data } } } })); };
export function pop(title, body, data) {
  try { if (window.Notification && Notification.permission === 'granted') { const x = new Notification(title, { body: body || '', icon: 'icon.png' }); x.onclick = () => { window.focus(); x.close(); if (data) tap(data); }; } } catch (e) {}
}
export const AndroidImportance = { HIGH: 4 };
export const setNotificationHandler = () => {}, setNotificationChannelAsync = async () => {};
const st = () => { const p = window.Notification ? Notification.permission : 'granted'; return { status: p === 'default' ? 'undetermined' : p, granted: p === 'granted', canAskAgain: p === 'default' }; };
export const getPermissionsAsync = async () => st();
export const requestPermissionsAsync = async () => { try { if (window.Notification) await Notification.requestPermission(); } catch (e) {} return st(); };
export const getExpoPushTokenAsync = async () => { throw new Error('web'); };
export const addNotificationResponseReceivedListener = (f) => { taps.add(f); return { remove: () => taps.delete(f) }; };
export const getLastNotificationResponseAsync = async () => null;
export async function scheduleNotificationAsync({ content, trigger }) {
  const id = 's' + ++n, d = trigger && trigger.date ? new Date(trigger.date).getTime() - Date.now() : 0;
  if (d > 20 * 3600000) return id;
  plan.set(id, { content, t: setTimeout(() => { plan.delete(id); pop(content.title, content.body); }, Math.max(0, d)) }); return id;
}
export const getAllScheduledNotificationsAsync = async () => [...plan].map(([identifier, x]) => ({ identifier, content: x.content }));
export const cancelScheduledNotificationAsync = async (id) => { const x = plan.get(id); if (x) { clearTimeout(x.t); plan.delete(id); } };
