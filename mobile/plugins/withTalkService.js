// Служба «идёт запись» (микрофон при заблокированном экране) на базе @notifee/react-native:
// 1) хранилище с ядром notifee для Gradle; 2) службе notifee — тип «microphone» вместо shortService.
const { withAndroidManifest, withProjectBuildGradle } = require('expo/config-plugins');

const REPO = 'maven { url "$rootDir/../node_modules/@notifee/react-native/android/libs" }';

module.exports = function withTalkService(config) {
  config = withProjectBuildGradle(config, (c) => {
    if (c.modResults.language === 'groovy' && c.modResults.contents.indexOf('@notifee/react-native/android/libs') < 0) {
      c.modResults.contents += '\nallprojects { repositories { ' + REPO + ' } }\n';
    }
    return c;
  });
  return withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    m.$ = m.$ || {};
    if (!m.$['xmlns:tools']) m.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = m.application[0];
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== 'app.notifee.core.ForegroundService');
    app.service.push({ $: {
      'android:name': 'app.notifee.core.ForegroundService',
      'android:exported': 'false',
      'android:foregroundServiceType': 'microphone',
      'tools:replace': 'android:foregroundServiceType',
    } });
    return c;
  });
};
