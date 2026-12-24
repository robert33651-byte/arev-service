// Сведения об объекте или клиенте: выезжают из-под шапки по нажатию на название.
// rows: [{ icon, label, value, onPress?, tone? }] — пустые значения не показываются.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { C, Tap, Icon } from '../ui';

export function InfoDrop({ open, rows, onClose, title }) {
  const H = useWindowDimensions().height;
  const [shown, setShown] = useState(open);
  const a = useRef(new Animated.Value(0)).current;
  const R = (rows || []).filter((r) => r && r.value != null && String(r.value).trim() !== '');
  const items = useRef([]).current;
  while (items.length < R.length) items.push(new Animated.Value(0));
  useEffect(() => {
    if (open) {
      setShown(true);
      items.forEach((v) => v.setValue(0));
      Animated.parallel([
        Animated.spring(a, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 190, mass: 0.9 }),
        Animated.stagger(35, items.slice(0, R.length).map((v) => Animated.timing(v, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }))),
      ]).start();
    } else {
      Animated.timing(a, { toValue: 0, duration: 170, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => { if (finished) setShown(false); });
    }
  }, [open, R.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null;
  return (
    <View style={{ height: 0, zIndex: 30, elevation: 30 }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: H, backgroundColor: 'rgba(16,48,42,0.38)', opacity: a }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="close" />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 8, right: 8, top: 0, maxHeight: H * 0.7, backgroundColor: '#fff', borderRadius: 24, borderTopLeftRadius: 8, borderTopRightRadius: 8, paddingVertical: 8, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-26, 6] }) }, { scaleY: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 6 }}>
          {title ? <Text style={{ color: C.ink, fontSize: 17, fontWeight: '800', paddingTop: 8, paddingBottom: 6 }}>{title}</Text> : null}
          {R.map((r, i) => {
            const v = items[i];
            const body = (
              <Animated.View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.line, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: r.tone === 'bad' ? '#fde8e6' : '#eef4f1', alignItems: 'center', justifyContent: 'center' }}><Icon name={r.icon || 'information-circle-outline'} size={18} color={r.tone === 'bad' ? C.bad : C.pine} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '700' }}>{r.label}</Text>
                  <Text style={{ color: r.tone === 'bad' ? C.bad : C.ink, fontSize: 15, fontWeight: '700' }}>{String(r.value)}</Text>
                </View>
                {r.onPress ? <Icon name="chevron-forward" size={17} color="#8a9893" style={{ marginTop: 9 }} /> : null}
              </Animated.View>
            );
            return r.onPress ? <Tap key={r.label} onPress={r.onPress} accessibilityRole="button">{body}</Tap> : <View key={r.label}>{body}</View>;
          })}
        </ScrollView>
        <Tap onPress={onClose} accessibilityRole="button" style={{ alignSelf: 'center', width: 64, height: 26, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: '#c3cdc9' }} /></Tap>
      </Animated.View>
    </View>
  );
}

// стрелочка рядом с названием: поворачивается при открытии
export function InfoChevron({ open }) {
  const a = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => { Animated.timing(a, { toValue: open ? 1 : 0, duration: 200, useNativeDriver: true }).start(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View style={{ transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}><Icon name="chevron-down" size={15} color={C.muted} /></Animated.View>;
}
