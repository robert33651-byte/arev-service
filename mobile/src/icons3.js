// Объёмные иконки версии 3.0.1 (сгенерированы для приложения, лежат в assets/i3)
import React from 'react';
import { Image } from 'react-native';

export const I3 = {
  wallet: require('../assets/i3/wallet.png'),
  o_solar: require('../assets/i3/o_solar.png'),
  o_electro: require('../assets/i3/o_electro.png'),
  o_newclient: require('../assets/i3/o_newclient.png'),
  o_meas: require('../assets/i3/o_meas.png'),
  o_service: require('../assets/i3/o_service.png'),
  o_project: require('../assets/i3/o_project.png'),
  cart: require('../assets/i3/cart.png'),
  tape: require('../assets/i3/tape.png'),
  wrench: require('../assets/i3/wrench.png'),
  box: require('../assets/i3/box.png'),
  calendar: require('../assets/i3/calendar.png'),
  chat: require('../assets/i3/chat.png'),
  fuel: require('../assets/i3/fuel.png'),
  house: require('../assets/i3/house.png'),
  tasks: require('../assets/i3/tasks.png'),
  camera: require('../assets/i3/camera.png'),
  pin: require('../assets/i3/pin.png'),
  bell: require('../assets/i3/bell.png'),
  helmet: require('../assets/i3/helmet.png'),
  coins: require('../assets/i3/coins.png'),
  doc: require('../assets/i3/doc.png'),
  mic: require('../assets/i3/mic.png'),
  ok: require('../assets/i3/ok.png'),
  warn: require('../assets/i3/warn.png'),
  speedo: require('../assets/i3/speedo.png'),
  car: require('../assets/i3/car.png'),
  handshake: require('../assets/i3/handshake.png'),
  client: require('../assets/i3/client.png'),
  inspect: require('../assets/i3/inspect.png'),
  walk: require('../assets/i3/walk.png'),
  handover: require('../assets/i3/handover.png'),
  docwarn: require('../assets/i3/docwarn.png'),
  blueprint: require('../assets/i3/blueprint.png'),
  walletin: require('../assets/i3/walletin.png'),
  clock: require('../assets/i3/clock.png'),
  offer: require('../assets/i3/offer.png'),
  megaphone: require('../assets/i3/megaphone.png'),
  folders: require('../assets/i3/folders.png'),
};

export function Icon3({ name, size = 44, style }) {
  const src = I3[name];
  if (!src) return null;
  return <Image source={src} style={[{ width: size, height: size }, style]} resizeMode="contain" />;
}
