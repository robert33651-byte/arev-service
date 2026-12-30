#!/bin/bash
# Сборка стенда: bash build.sh [путь_к_mobile] [выход.js]
M=${1:-/home/claude/arev-service/mobile}; OUT=${2:-/home/claude/rn-stand/out/app.js}
S=/home/claude/rn-stand/shim
mkdir -p $(dirname $OUT)
sed "s#../arev-service/mobile/App.js#$M/App.js#" /home/claude/rn-stand/main.jsx > /home/claude/rn-stand/main.build.jsx
NODE_PATH=/opt/npm-tools/node_modules /opt/npm-tools/node_modules/esbuild/bin/esbuild /home/claude/rn-stand/main.build.jsx --bundle --outfile=$OUT --loader:.js=jsx --jsx=transform \
 --define:process.env.NODE_ENV='"development"' --define:__DEV__=false --log-level=warning --log-limit=0 --loader:.png=dataurl --alias:expo-updates=$S/expo-updates.js --alias:expo-intent-launcher=$S/intent.js --alias:expo-screen-capture=$S/capture.js --alias:@notifee/react-native=$S/notifee.js \
 --alias:react-native=$S/rn.js --alias:react-native-webview=/home/claude/arev-stadii/tools/office-web/shims/webview.js --alias:@expo/vector-icons=$S/icons.js --alias:@supabase/supabase-js=$S/supabase.js \
 --alias:@react-native-async-storage/async-storage=$S/async-storage.js --alias:@react-native-community/netinfo=$S/netinfo.js \
 --alias:expo-application=$S/expo-application.js --alias:expo-device=$S/expo-device.js --alias:expo-document-picker=$S/expo-document-picker.js \
 --alias:expo-file-system=$S/expo-file-system.js --alias:expo-location=$S/expo-location.js --alias:expo-notifications=$S/expo-notifications.js \
 --alias:expo-task-manager=$S/expo-task-manager.js --alias:expo-constants=$S/expo-constants.js --alias:expo-av=$S/expo-av.js --alias:expo-camera=$S/expo-camera.js \
 --alias:expo-image-manipulator=$S/expo-image-manipulator.js --alias:expo-keep-awake=$S/expo-keep-awake.js --alias:base64-arraybuffer=$S/base64.js \
 --alias:expo-local-authentication=$S/expo-local-authentication.js --alias:expo-status-bar=$S/expo-status-bar.js --alias:react-native-url-polyfill/auto=$S/polyfill.js
