// Те же значки, что в телефоне: шрифты Ionicons и MaterialCommunityIcons.
import React from 'react';
import { Text } from 'react-native';
import ion from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import mdi from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';
const mk = (map, font) => ({ name, size = 24, color, style }) => (
  <Text selectable={false} aria-hidden style={[{ fontFamily: font, fontSize: size, lineHeight: size, color, fontWeight: 'normal', fontStyle: 'normal' }, style]}>{map[name] ? String.fromCodePoint(map[name]) : ''}</Text>
);
export const Ionicons = mk(ion, 'ionicons'), MaterialCommunityIcons = mk(mdi, 'mdi');
