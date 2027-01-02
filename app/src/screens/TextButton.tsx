import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

export const TextButton = ({ text, onPress, quiet, disabled }: { text: string; onPress: () => void; quiet?: boolean; disabled?: boolean }) => (
  <Pressable style={({ pressed }) => [styles.button, (pressed || disabled) && styles.faded]} onPress={onPress} disabled={disabled} role="button">
    <Text style={[styles.text, quiet && styles.quiet]}>{text}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  button: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  faded: { opacity: 0.5 },
  text: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  quiet: { color: colors.text, fontWeight: '500' },
});
