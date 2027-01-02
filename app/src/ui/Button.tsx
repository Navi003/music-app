import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '../theme';

interface Props {
  text: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  quiet?: boolean;
  disabled?: boolean;
  busy?: boolean;
}

export function Button({ text, onPress, icon, quiet, disabled, busy }: Props) {
  const color = quiet ? colors.text : colors.onAccent;
  return (
    <Pressable
      style={({ pressed }) => [styles.button, quiet && styles.quiet, pressed && styles.pressed, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled || busy}
      role="button"
      aria-label={text}
    >
      {busy ? <ActivityIndicator color={color} /> : null}
      {icon && !busy ? <Ionicons name={icon} size={19} color={color} /> : null}
      {busy ? null : <Text style={[styles.text, { color }]}>{text}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 46, paddingHorizontal: 22, borderRadius: 23, backgroundColor: colors.accent },
  quiet: { backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.4 },
  text: { fontSize: 16, fontWeight: '700' },
});
