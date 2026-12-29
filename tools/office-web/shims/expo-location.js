const ok = async () => ({ status: 'granted', granted: true });
export const Accuracy = { Balanced: 3, High: 4 };
export const getForegroundPermissionsAsync = ok, requestForegroundPermissionsAsync = ok, getBackgroundPermissionsAsync = ok, requestBackgroundPermissionsAsync = ok;
export const hasServicesEnabledAsync = async () => true, hasStartedLocationUpdatesAsync = async () => false, startLocationUpdatesAsync = async () => {}, stopLocationUpdatesAsync = async () => {};
export const getCurrentPositionAsync = () => new Promise((y, n) => {
  if (!navigator.geolocation) return n(new Error('Համակարգչի տեղը հասանելի չէ։'));
  navigator.geolocation.getCurrentPosition((p) => y({ coords: p.coords, timestamp: p.timestamp, mocked: false }), () => n(new Error('Համակարգչի տեղը հասանելի չէ։ Տեղը նշեք քարտեզի վրա։')), { enableHighAccuracy: true, timeout: 15000 });
});
