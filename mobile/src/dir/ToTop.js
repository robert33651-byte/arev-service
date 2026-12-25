// Кнопка «наверх» для длинных списков: появляется, когда список прокручен далеко вниз.
import React, { useRef, useState } from 'react';
import { C, Tap, Icon } from '../ui';
import { tr } from '../i18n';

export function useToTop() {
  const ref = useRef(null), on = useRef(false);
  const [show, setShow] = useState(false);
  const onScroll = (e) => { const s = e.nativeEvent.contentOffset.y > 700; if (s !== on.current) { on.current = s; setShow(s); } };
  const up = () => { const r = ref.current; if (!r) return; if (r.scrollToOffset) r.scrollToOffset({ offset: 0, animated: true }); else if (r.scrollTo) r.scrollTo({ y: 0, animated: true }); };
  const btn = show ? (
    <Tap onPress={up} accessibilityRole="button" accessibilityLabel={tr('Наверх')} style={{ position: 'absolute', right: 14, bottom: 14, width: 48, height: 48, borderRadius: 24, backgroundColor: C.pine, alignItems: 'center', justifyContent: 'center', elevation: 5 }}>
      <Icon name="arrow-up" size={24} color="#fff" />
    </Tap>
  ) : null;
  return { props: { ref, onScroll, scrollEventThrottle: 64 }, btn, up };
}
