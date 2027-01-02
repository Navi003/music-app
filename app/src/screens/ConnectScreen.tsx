import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { cleanAddress, type Connection } from '../server';
import { colors } from '../theme';

export function ConnectScreen({ onConnect }: { onConnect: (connection: Connection) => Promise<void> }) {
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    const cleaned = cleanAddress(address);
    if (!cleaned) return setError('Enter the address of your upload website, like music-app.name.workers.dev.');
    if (!password) return setError('Enter your password.');
    setBusy(true);
    setError('');
    try {
      await onConnect({ address: cleaned, password });
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={styles.heading}>My Music</Text>
      <Text style={styles.intro}>Use the same address and password as your upload website.</Text>
      <TextInput
        style={styles.input}
        placeholder="Website address"
        accessibilityLabel="Website address"
        placeholderTextColor={colors.muted}
        value={address}
        onChangeText={setAddress}
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
        returnKeyType="next"
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        accessibilityLabel="Password"
        placeholderTextColor={colors.muted}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={submit} disabled={busy} role="button">
        {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Open library</Text>}
      </Pressable>
      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, width: '100%', maxWidth: 460, alignSelf: 'center' },
  heading: { color: colors.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  intro: { color: colors.muted, fontSize: 16, lineHeight: 22, marginBottom: 12 },
  input: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 12, color: colors.text, fontSize: 17, padding: 14 },
  button: { backgroundColor: colors.accent, borderRadius: 12, minHeight: 50, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  pressed: { opacity: 0.8 },
  buttonText: { color: colors.onAccent, fontSize: 17, fontWeight: '600' },
  error: { color: colors.error, fontSize: 15, lineHeight: 21 },
});
