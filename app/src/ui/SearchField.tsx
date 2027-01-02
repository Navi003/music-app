import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { colors, GUTTER } from '../theme';

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

export const SearchField = ({ value, onChange, placeholder }: Props) => (
  <View style={styles.field}>
    <Ionicons name="search" size={20} color={colors.muted} />
    <TextInput
      style={styles.input}
      placeholder={placeholder}
      aria-label={placeholder}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={onChange}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="search"
    />
    {value ? (
      <Pressable onPress={() => onChange('')} hitSlop={14} role="button" aria-label="Clear search">
        <Ionicons name="close-circle" size={20} color={colors.muted} />
      </Pressable>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.raised, borderRadius: 10, marginHorizontal: GUTTER, paddingHorizontal: 12 },
  input: { flex: 1, minWidth: 0, color: colors.text, fontSize: 16, paddingVertical: 12 },
});
