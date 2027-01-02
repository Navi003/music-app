import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** At least 44 points big, so it is easy to hit. */
export const IconButton = ({ icon, label, onPress, size = 24, color = colors.text, disabled, style }: Props) => (
  <Pressable
    style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled, style]}
    onPress={onPress}
    disabled={disabled}
    role="button"
    aria-label={label}
  >
    <Ionicons name={icon} size={size} color={color} />
  </Pressable>
);

const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.55, transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.35 },
});
