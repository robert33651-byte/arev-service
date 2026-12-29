// Камера компьютера. Снимок делается только камерой, как и на телефоне: готовое фото прикладывают как файл.
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
export const useCameraPermissions = () => [{ granted: true, status: 'granted' }, async () => ({ granted: true })];
export const Camera = { getCameraPermissionsAsync: async () => ({ status: 'granted' }), requestCameraPermissionsAsync: async () => ({ status: 'granted' }) };
export const CameraView = forwardRef((_p, r) => {
  const v = useRef(null), [err, setErr] = useState(false);
  useEffect(() => {
    let s = null, off = false;
    (async () => {
      try {
        s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (off) return s.getTracks().forEach((t) => t.stop());
        v.current.srcObject = s; await v.current.play();
      } catch (e) { setErr(true); }
    })();
    return () => { off = true; if (s) s.getTracks().forEach((t) => t.stop()); };
  }, []);
  useImperativeHandle(r, () => ({ takePictureAsync: async () => {
    const x = v.current; if (err || !x || !x.videoWidth) throw new Error('Տեսախցիկը հասանելի չէ։ Լուսանկարը կցեք որպես ֆայլ։');
    const c = document.createElement('canvas'); c.width = x.videoWidth; c.height = x.videoHeight; c.getContext('2d').drawImage(x, 0, 0);
    const b = await new Promise((k) => c.toBlob(k, 'image/jpeg', 0.9)); return { uri: URL.createObjectURL(b), width: c.width, height: c.height };
  } }), [err]);
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
      {err ? <div style={{ color: '#fff', fontSize: 16, textAlign: 'center', padding: 24, maxWidth: 420, lineHeight: 1.5 }}>Այս համակարգչի տեսախցիկը հասանելի չէ։ Լուսանկարը կցեք որպես ֆայլ՝ «+» կոճակով։</div>
        : <video ref={v} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
    </div>
  );
});
