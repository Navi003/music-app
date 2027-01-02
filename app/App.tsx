import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ComponentType } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { connect, openLibrary, refresh, useLibrary } from './src/library';
import { navigation, type RootStack, type Tabs, type TabStack } from './src/navigation';
import { engine } from './src/player';
import { AddSongsScreen } from './src/screens/AddSongsScreen';
import { CollectionScreen } from './src/screens/CollectionScreen';
import { ConnectScreen } from './src/screens/ConnectScreen';
import { EditPlaylistScreen } from './src/screens/EditPlaylistScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { QueueScreen } from './src/screens/QueueScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { SheetScreen } from './src/screens/SheetScreen';
import { colors } from './src/theme';
import { TabBar } from './src/ui/TabBar';

const Root = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator<Tabs>();
const Stack = createNativeStackNavigator<TabStack>();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.background, card: colors.background, text: colors.text, primary: colors.accent },
};

const tabScreen = (First: ComponentType) =>
  function TabScreen() {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Root" component={First} />
        {/* Going from a song to its album opens a new screen instead of changing this one. */}
        <Stack.Screen name="Collection" component={CollectionScreen} getId={({ params }) => `${params.kind} ${params.id}`} />
      </Stack.Navigator>
    );
  };
const HomeTab = tabScreen(HomeScreen);
const SearchTab = tabScreen(SearchScreen);
const LibraryTab = tabScreen(LibraryScreen);

const Main = () => (
  <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
    <Tab.Screen name="Home" component={HomeTab} />
    <Tab.Screen name="Search" component={SearchTab} />
    <Tab.Screen name="Library" component={LibraryTab} />
  </Tab.Navigator>
);

export default function App() {
  const ready = useLibrary((library) => library.ready);
  const connected = useLibrary((library) => library.connection !== null);

  useEffect(() => {
    void openLibrary();
    // Also reload when the app is opened again, so songs just added on the computer show up.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (ready && !connected) engine.stop();
  }, [ready, connected]);

  return (
    <SafeAreaProvider style={styles.app}>
      <StatusBar style="light" />
      {!ready ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : connected ? (
        <NavigationContainer ref={navigation} theme={theme} documentTitle={{ enabled: false }}>
          <Root.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            <Root.Screen name="Main" component={Main} />
            <Root.Screen name="Player" component={PlayerScreen} options={{ presentation: 'modal' }} />
            <Root.Screen name="Queue" component={QueueScreen} options={{ presentation: 'modal' }} />
            <Root.Screen name="AddSongs" component={AddSongsScreen} options={{ presentation: 'modal' }} />
            {/* Swiping down would get in the way of dragging songs. */}
            <Root.Screen name="EditPlaylist" component={EditPlaylistScreen} options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
            <Root.Screen
              name="Sheet"
              component={SheetScreen}
              options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
            />
          </Root.Navigator>
        </NavigationContainer>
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
