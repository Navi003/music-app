import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Cover } from './Cover';
import { PlayButton } from './PlayButton';
import { engine, usePlayer } from './player';
import type { Library } from './server';
import { colors } from './theme';

export function MiniPlayer({ library, bottomInset, onOpen }: { library: Library | null; bottomInset: number; onOpen: () => void }) {
  const song = usePlayer((state) => state.song);
  const error = usePlayer((state) => state.error);
  if (!song) return null;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottomInset, 10) }]}>
      <Progress />
      <Pressable style={styles.song} onPress={onOpen} role="button" aria-label={`Open player, ${song.title}`}>
        <Cover url={library?.artUrl(song)} size={44} />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
          <Text style={[styles.artist, error ? styles.error : null]} numberOfLines={1}>
            {error ? "Couldn't load this song" : song.artist || 'Unknown artist'}
          </Text>
        </View>
      </Pressable>
      <PlayButton size={28} color={colors.text} />
      <Pressable onPress={() => engine.next()} hitSlop={10} role="button" aria-label="Next song">
        <Ionicons name="play-skip-forward" size={24} color={colors.text} />
      </Pressable>
    </View>
  );
}

function Progress() {
  const percent = usePlayer(({ position, duration }) => (duration ? Math.min(100, (position / duration) * 100) : 0));
  return <View style={[styles.progress, { width: `${percent}%` }]} />;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 18, backgroundColor: colors.surface, paddingTop: 10, paddingHorizontal: 20 },
  progress: { position: 'absolute', top: 0, left: 0, height: 2, backgroundColor: colors.accent },
  song: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  artist: { color: colors.muted, fontSize: 13 },
  error: { color: colors.error },
});
