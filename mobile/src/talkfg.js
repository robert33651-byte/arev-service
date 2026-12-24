// Служба «идёт запись»: пока она запущена, Android не отключает микрофон при заблокированном экране.
// Есть только в сборках с @notifee/react-native (с 3.3.4 (45)); в старых сборках всё молча пропускается.
import { NativeModules } from 'react-native';
import Constants from 'expo-constants';
import { tr } from './i18n';

let nf = null;
function lib() {
  if (nf !== null) return nf;
  // только приложение работников: у вариантов директора нет разрешения на службу с микрофоном
  const ex = (Constants.expoConfig && Constants.expoConfig.extra) || {};
  if (ex.adminApp) { nf = false; return nf; }
  try { nf = NativeModules.NotifeeApiModule ? require('@notifee/react-native') : false; } catch (e) { nf = false; }
  return nf;
}
export const talkFgOk = () => !!lib();

// Вызывается один раз при запуске приложения (до интерфейса)
export function registerTalkFg() {
  const m = lib();
  if (!m) return;
  try { m.default.registerForegroundService(() => new Promise(() => {})); } catch (e) {}
}

let on = false;
export async function startTalkFg() {
  const m = lib();
  if (!m) return false;
  try {
    const channelId = await m.default.createChannel({ id: 'talk', name: tr('Запись звука'), importance: m.AndroidImportance.LOW });
    await m.default.displayNotification({
      id: 'talk',
      title: tr('Идёт запись'),
      body: tr('Откройте приложение, чтобы остановить.'),
      android: {
        channelId, asForegroundService: true, ongoing: true, onlyAlertOnce: true, color: '#123a33',
        foregroundServiceTypes: [m.AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MICROPHONE],
        pressAction: { id: 'default' },
      },
    });
    on = true;
    return true;
  } catch (e) { return false; }
}
export async function stopTalkFg() {
  const m = lib();
  if (!m || !on) return;
  on = false;
  try { await m.default.stopForegroundService(); } catch (e) {}
  try { await m.default.cancelNotification('talk'); } catch (e) {}
}
export const talkFgOn = () => on;
