const toAsset = (f) => ({ uri: URL.createObjectURL(f), name: f.name || 'file', mimeType: f.type || undefined, size: f.size, file: f });
export const assetsOf = (files) => [...files].map(toAsset);
export function getDocumentAsync(o = {}) {
  return new Promise((ok) => {
    const i = document.createElement('input'); i.type = 'file'; i.multiple = !!o.multiple;
    const t = [].concat(o.type || []).filter((x) => x && x !== '*/*'); if (t.length && ![].concat(o.type).includes('*/*')) i.accept = t.join(',');
    i.style.display = 'none'; document.body.appendChild(i);
    let fin = false; const end = (r) => { if (fin) return; fin = true; i.remove(); ok(r); };
    i.onchange = () => end(i.files.length ? { canceled: false, assets: assetsOf(i.files) } : { canceled: true, assets: null });
    i.addEventListener('cancel', () => end({ canceled: true, assets: null }));
    i.click();
  });
}
