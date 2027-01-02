import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, type ViewStyle } from 'react-native';
import { useLibrary } from '../library';

const SHOWN_MS = 2400;

/** A short confirmation that goes away by itself. Every full screen has its own. */
export function Notice({ style }: { style: ViewStyle }) {
  const notice = useLibrary((library) => library.notice);
  const seen = useRef(notice?.id);
  const [text, setText] = useState('');
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notice || notice.id === seen.current) return;
    seen.current = notice.id;
    setText(notice.text);
    const fade = (toValue: number) => Animated.timing(opacity, { toValue, duration: 180, useNativeDriver: true });
    const animation = Animated.sequence([fade(1), Animated.delay(SHOWN_MS), fade(0)]);
    animation.start(({ finished }) => finished && setText(''));
    return () => animation.stop();
  }, [notice, opacity]);

  if (!text) return null;
  return (
    <Animated.View style={[styles.notice, style, { opacity }]} pointerEvents="none" role="status">
      <Text style={styles.text}>{text}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  notice: { position: 'absolute', left: 16, right: 16, backgroundColor: '#f5f3f7', borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16 },
  text: { color: '#14151d', fontSize: 15, fontWeight: '600' },
});
