import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StackActions } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { MiniPlayer } from './MiniPlayer';
import { Notice } from './Notice';

const ICONS = { Home: 'home', Search: 'search', Library: 'library' } as const;

export function TabBar({ state, navigation, insets }: BottomTabBarProps) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom - 6, 6) }]}>
      <MiniPlayer />
      <View style={styles.tabs} role="tablist">
        {state.routes.map((route, index) => {
          const active = index === state.index;
          const icon = ICONS[route.name as keyof typeof ICONS];
          const color = active ? colors.text : colors.muted;
          function press() {
            if (!active) return navigation.navigate(route.name);
            // Pressing the open tab goes back to its first screen.
            if (route.state?.index) navigation.dispatch({ ...StackActions.popToTop(), target: route.state.key });
          }
          return (
            <Pressable key={route.key} style={styles.tab} onPress={press} role="tab" aria-label={route.name} aria-selected={active}>
              <Ionicons name={active ? icon : `${icon}-outline`} size={24} color={color} />
              <Text style={[styles.label, { color }]}>{route.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Notice style={{ bottom: insets.bottom + 126 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.background, paddingTop: 4 },
  tabs: { flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 50 },
  label: { fontSize: 11, fontWeight: '500' },
});
