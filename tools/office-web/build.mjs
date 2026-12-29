// Сборка: node build.mjs [--dev] [выход]  → admin/kassa/office/
import esbuild from 'esbuild'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)), R = path.join(D, '../..'), S = path.join(D, 'shims');
const fake = process.argv.includes('--fake');   // проверочный сервер вместо настоящего (стенд)
const out = process.argv.slice(2).find((x) => !x.startsWith('--')) || path.join(R, 'admin/kassa/office');
const small = ['expo', 'expo-application', 'expo-device', 'expo-constants', 'expo-keep-awake', 'expo-screen-capture', 'expo-task-manager', 'expo-updates', 'expo-status-bar', 'expo-local-authentication', 'expo-background-fetch', '@react-native-community/netinfo', '@notifee/react-native', 'react-native-url-polyfill/auto'];
const map = Object.fromEntries(small.map((x) => [x, 'small.js']));
Object.assign(map, { 'react-native': 'rn.js', 'react-native-webview': 'webview.js', '@expo/vector-icons': 'icons.js', '@react-native-async-storage/async-storage': 'async-storage.js', 'expo-av': 'expo-av.js', 'expo-camera': 'expo-camera.js',
  'expo-document-picker': 'expo-document-picker.js', 'expo-file-system': 'expo-file-system.js', 'expo-image-manipulator': 'expo-image-manipulator.js', 'expo-intent-launcher': 'expo-intent-launcher.js', 'expo-location': 'expo-location.js', 'expo-notifications': 'expo-notifications.js',
  '@supabase/supabase-js': fake ? process.env.FAKE : 'supabase.js' });
const plug = { name: 'web', setup(b) {
  b.onResolve({ filter: /^[@a-z]/ }, (a) => (map[a.path] ? { path: path.resolve(S, map[a.path]) } : null));
  b.onResolve({ filter: /\/platform$/ }, (a) => (a.importer.startsWith(path.join(R, 'mobile')) ? { path: path.join(D, 'platform.jsx') } : null));
} };
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'a'), { recursive: true });
await esbuild.build({ entryPoints: { app: path.join(D, 'main.jsx') }, outdir: out, bundle: true, minify: !fake, plugins: [plug], nodePaths: [path.join(D, 'node_modules')], loader: { '.js': 'jsx', '.png': 'file', '.json': 'json' },
  assetNames: 'a/[name]-[hash]', publicPath: '.', target: 'es2020', define: { 'process.env.NODE_ENV': fake ? '"development"' : '"production"', __DEV__: 'false', global: 'window' }, logLevel: 'warning', charset: 'utf8', legalComments: 'none' });
for (const f of fs.readdirSync(path.join(D, 'fonts'))) fs.copyFileSync(path.join(D, 'fonts', f), path.join(out, 'a', f));
fs.copyFileSync(path.join(R, 'admin/icons/icon-192.png'), path.join(out, 'icon.png'));
for (const f of ['leaflet.js', 'leaflet.css']) fs.copyFileSync(path.join(D, 'node_modules/leaflet/dist', f), path.join(out, 'a', f));
const v = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, 'app.js'))).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(D, 'index.src.html'), 'utf8').replace('__V__', v));
console.log('готово', v, Math.round(fs.statSync(path.join(out, 'app.js')).size / 1024) + ' КБ');
