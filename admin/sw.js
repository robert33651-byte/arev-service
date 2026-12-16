// Հին ադմինի service worker-ը այլևս պետք չէ. այս տարբերակը ջնջում է հին քեշը և հանում ինքն իրեն,
// որ հեռախոսներում և բրաուզերներում պահված հին էջը այլևս չբացվի։
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => /^arev-admin/.test(k)).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((cs) => cs.forEach((c) => { try { c.navigate(c.url); } catch (_) {} }))
      .catch(() => {})
  );
});
