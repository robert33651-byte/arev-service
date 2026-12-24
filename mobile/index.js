import 'react-native-url-polyfill/auto';
import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';

const isAdmin = !!(Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.adminApp);
if (isAdmin) {
  // dirApp: настоящее приложение директора; без него — прежняя «рамка» вокруг сайта
  const dir = !!Constants.expoConfig.extra.dirApp;
  registerRootComponent(dir ? require('./src/dir/DirApp').default : require('./AdminApp').default);
} else {
  const { defineTrackTask } = require('./src/track');
  // Фоновая задача записи маршрута должна быть объявлена до запуска интерфейса
  defineTrackTask();
  // служба «идёт запись» (микрофон при заблокированном экране) — есть только в новых сборках
  require('./src/talkfg').registerTalkFg();
  registerRootComponent(require('./App').default);
}
