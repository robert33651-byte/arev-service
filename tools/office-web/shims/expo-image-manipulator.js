import { memUrl } from './expo-file-system';
export const SaveFormat = { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' };
export async function manipulateAsync(uri, acts, o = {}) {
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = memUrl(uri); await im.decode();
  const rs = (acts || []).map((a) => a.resize).find(Boolean) || {};
  const w = Math.min(rs.width || im.naturalWidth, im.naturalWidth), h = Math.round(im.naturalHeight * w / im.naturalWidth);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
  const type = 'image/' + (o.format || 'jpeg');
  const b = await new Promise((r) => c.toBlob(r, type, o.compress == null ? 0.9 : o.compress));
  const base64 = o.base64 ? c.toDataURL(type, o.compress == null ? 0.9 : o.compress).split(',')[1] : undefined;
  return { uri: URL.createObjectURL(b), width: w, height: h, base64 };
}
