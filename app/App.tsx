import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConnectScreen } from './src/ConnectScreen';
import { forgetConnection, readConnection, saveConnection } from './src/credentials';
import { LibraryScreen } from './src/LibraryScreen';
import { engine, setPlayerLibrary } from './src/player';
import { loadLibrary, WrongPassword, type Connection, type Library } from './src/server';
import { colors } from './src/theme';

export default function App() {
  const [ready, setReady] = useState(false);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    readConnection().then((saved) => {
      setConnection(saved);
      setReady(true);
    });
  }, []);

  const refresh = useCallback(async () => {
    if (!connection) return;
    try {
      const next = await loadLibrary(connection);
      setPlayerLibrary(next);
      setLibrary(next);
      setError('');
    } catch (problem) {
      if (problem instanceof WrongPassword) setConnection(null);
      else setError((problem as Error).message);
    }
  }, [connection]);

  // Also reload when the app is opened again, so songs just added on the computer show up.
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  async function connect(next: Connection) {
    const loaded = await loadLibrary(next);
    await saveConnection(next);
    setPlayerLibrary(loaded);
    setLibrary(loaded);
    setError('');
    setConnection(next);
  }

  async function disconnect() {
    engine.stop();
    await forgetConnection();
    setPlayerLibrary(null);
    setLibrary(null);
    setConnection(null);
  }

  return (
    <SafeAreaProvider style={styles.app}>
      <StatusBar style="light" />
      {!ready ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : connection ? (
        <LibraryScreen library={library} error={error} onRefresh={refresh} onDisconnect={disconnect} />
      ) : (
        <ConnectScreen onConnect={connect} />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center' },
});
