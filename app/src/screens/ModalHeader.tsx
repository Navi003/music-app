import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

/** `fullScreen` is for screens that reach under the status bar on iPhone too. */
export function ModalHeader({ title, left, right, fullScreen }: { title: string; left?: ReactNode; right?: ReactNode; fullScreen?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: Platform.OS === 'ios' && !fullScreen ? 12 : insets.top + 8 }]}>
      <View style={styles.side}>{left}</View>
      <Text style={styles.title} numberOfLines={1} role="heading">{title}</Text>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  side: { width: 88, minHeight: 44, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
});
