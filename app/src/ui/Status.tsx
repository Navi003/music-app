import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLibrary } from '../library';
import { colors, GUTTER } from '../theme';

/** Says that the server can't be reached. Shows nothing when all is well. */
export function Problem() {
  const error = useLibrary((library) => library.error);
  return error ? <Text style={styles.error} role="alert">{error}</Text> : null;
}

interface EmptyProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  children?: React.ReactNode;
}

export const Empty = ({ icon, title, text, children }: EmptyProps) => (
  <View style={styles.empty}>
    <Ionicons name={icon} size={44} color={colors.muted} />
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.text}>{text}</Text>
    {children}
  </View>
);

export const NoSongs = () => (
  <Empty icon="cloud-upload-outline" title="No songs yet" text="Add some on your upload website, then pull down here to refresh." />
);

export function Loading() {
  const failed = useLibrary((library) => library.error !== '');
  return <ActivityIndicator style={styles.empty} color={colors.accent} animating={!failed} />;
}

const styles = StyleSheet.create({
  error: { color: colors.error, fontSize: 15, lineHeight: 21, paddingHorizontal: GUTTER, paddingBottom: 12 },
  empty: { alignItems: 'center', gap: 10, paddingHorizontal: 40, paddingVertical: 56 },
  title: { color: colors.text, fontSize: 19, fontWeight: '700', textAlign: 'center' },
  text: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 8 },
});
