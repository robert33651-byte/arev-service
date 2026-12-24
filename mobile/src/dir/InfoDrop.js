// Сведения об объекте или клиенте: выезжают из-под шапки по нажатию на название.
// rows: [{ icon, label, value, onPress?, tone? }] — пустые значения не показываются.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing, Pressable, ScrollView, PanResponder, useWindowDimensions } from 'react-native';
import { C, Tap, Icon } from '../ui';

// top — высота шапки: карточка лежит поверх экрана (последним ребёнком корня), иначе на Android её не прокрутить и не смахнуть
export function InfoDrop({ open, rows, onClose, title, top = 0 }) {
  const H = useWindowDimensions().height;
  const [shown, setShown] = useState(open);
  const a = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  // смахнуть вверх: карточка идёт за пальцем и закрывается
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => g.dy < -6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => drag.setValue(Math.min(0, g.dy)),
    onPanResponderRelease: (_e, g) => {
      if (g.dy < -40 || g.vy < -0.5 || (Math.abs(g.dy) < 5 && Math.abs(g.dx) < 5)) closeRef.current && closeRef.current();
      else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const R = (rows || []).filter((r) => r && r.value != null && String(r.value).trim() !== '');
  const items = useRef([]).current;
  while (items.length < R.length) items.push(new Animated.Value(0));
  useEffect(() => {
    if (open) {
      setShown(true); drag.setValue(0);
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
    <View style={{ position: 'absolute', left: 0, right: 0, top, bottom: 0, zIndex: 30, elevation: 30 }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(16,48,42,0.38)', opacity: a }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="close" />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 8, right: 8, top: 0, backgroundColor: '#fff', borderRadius: 24, borderTopLeftRadius: 8, borderTopRightRadius: 8, paddingTop: 8, opacity: a, transform: [{ translateY: Animated.add(a.interpolate({ inputRange: [0, 1], outputRange: [-26, 6] }), drag) }, { scaleY: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }], shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <ScrollView style={{ maxHeight: Math.max(220, H - top - 200) }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 6 }} showsVerticalScrollIndicator>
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
        <View {...pan.panHandlers} accessibilityRole="button" style={{ alignSelf: 'stretch', height: 40, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: '#c3cdc9' }} /></View>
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
