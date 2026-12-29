// «Память телефона» в браузере: файлы лежат в памяти вкладки, пока не уйдут на сервер.
const F = new Map();   // путь → { blob, url }
export const documentDirectory = 'mem:///doc/', cacheDirectory = 'mem:///cache/';
export const EncodingType = { Base64: 'base64', UTF8: 'utf8' };
export const put = (path, blob) => { const o = F.get(path); if (o) URL.revokeObjectURL(o.url); F.set(path, { blob, url: URL.createObjectURL(blob) }); return path; };
export const memUrl = (u) => (F.has(u) ? F.get(u).url : u);
export const unsent = () => [...F.keys()].filter((k) => k.startsWith(documentDirectory)).length;
const blobOf = async (u) => { if (F.has(u)) return F.get(u).blob; const r = await fetch(u); if (!r.ok) throw new Error('fetch ' + r.status); return r.blob(); };
const b64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function readAsStringAsync(u, o) { const b = await blobOf(u); return o && o.encoding === 'base64' ? (b.size ? b64(b) : '') : b.text(); }
export async function copyAsync({ from, to }) { put(to, await blobOf(from)); }
export async function deleteAsync(u) { const o = F.get(u); if (o) { URL.revokeObjectURL(o.url); F.delete(u); } }
export async function makeDirectoryAsync() {}
export async function getInfoAsync(u) { return { exists: F.has(u) || /^blob:/.test(u), size: F.has(u) ? F.get(u).blob.size : 0 }; }
export async function downloadAsync(url, dest) { put(dest, await blobOf(url)); return { uri: dest, status: 200 }; }
export async function getContentUriAsync(u) { return u; }
// сохранить на компьютер под настоящим именем
export function saveAs(u, name) {
  const a = document.createElement('a'); a.href = memUrl(u); a.download = name || String(u).split('/').pop().replace(/^(open|carry)-\d+-/, ''); document.body.appendChild(a); a.click(); a.remove();
}
