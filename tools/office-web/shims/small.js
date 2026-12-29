// Мелкие части телефона, которым в браузере делать нечего.
import React from 'react';
import app from '../../../mobile/app.json';
const none = async () => {}; const off = () => {};
export default { expoConfig: { version: app.expo.version, extra: {} }, addEventListener: (f) => { const h = () => f({ isConnected: navigator.onLine }); window.addEventListener('online', h); window.addEventListener('offline', h); return () => { window.removeEventListener('online', h); window.removeEventListener('offline', h); }; }, configure: off, fetch: async () => ({ isConnected: navigator.onLine, details: {} }) };
export const getAndroidId = () => 'web', androidId = 'web', nativeApplicationVersion = app.expo.version;
export const isDevice = false, modelName = 'web', osVersion = '', brand = '';
export const activateKeepAwakeAsync = none, deactivateKeepAwake = off;
export const preventScreenCaptureAsync = none, allowScreenCaptureAsync = none;
export const defineTask = off, isTaskDefined = () => true, isTaskRegisteredAsync = async () => false;
export const isEnabled = false, isEmbeddedLaunch = true, createdAt = null, useUpdates = () => ({ isUpdatePending: false }), checkForUpdateAsync = none, fetchUpdateAsync = none, reloadAsync = none;
export const StatusBar = () => null;
export const SecurityLevel = { NONE: 0 }, getEnrolledLevelAsync = async () => 0, authenticateAsync = async () => ({ success: false });
export const registerRootComponent = off;
