import { SectionList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { QueueItem } from '../engine';
import { navigation } from '../navigation';
import { engine, usePlayer } from '../player';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { SongCover } from '../ui/Cover';
import { IconButton } from '../ui/IconButton';
import { Empty } from '../ui/Status';
import { ModalHeader } from './ModalHeader';

interface Entry extends QueueItem {
  position: number;
}

export function QueueScreen() {
  const insets = useSafeAreaInsets();
  const song = usePlayer((state) => state.song);
  const upcoming = usePlayer((state) => state.upcoming);
  const from = usePlayer((state) => state.from);
  const entries = upcoming.map((item, position): Entry => ({ ...item, position }));
  const queued = entries.filter((item) => item.queued);
  const rest = entries.filter((item) => !item.queued);
  const sections = [
    { title: 'Next in queue', data: queued, clear: true },
    { title: `Next from ${from || 'your library'}`, data: rest, clear: false },
  ].filter((section) => section.data.length > 0);

  return (
    <View style={styles.screen}>
      <ModalHeader title="Queue" left={<IconButton icon="chevron-down" label="Close queue" size={27} onPress={() => navigation.goBack()} />} />
      <SectionList
        sections={sections}
        keyExtractor={(item) => `${item.position} ${item.song.id}`}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          song ? (
            <>
              <Text style={styles.title}>Now playing</Text>
              <View style={styles.row}><Info song={song} current /></View>
            </>
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={styles.title} numberOfLines={1}>{section.title}</Text>
            {section.clear ? (
              <Pressable onPress={() => engine.clearQueue()} hitSlop={12} role="button">
                <Text style={styles.clear}>Clear queue</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable style={({ pressed }) => [styles.main, pressed && styles.pressed]} onPress={() => engine.skipToUpcoming(item.position)} role="button" aria-label={`Play ${item.song.title}`}>
              <Info song={item.song} />
            </Pressable>
            <IconButton icon="remove-circle-outline" label={`Remove ${item.song.title} from the queue`} size={22} color={colors.muted} onPress={() => engine.removeUpcoming(item.position)} />
          </View>
        )}
        ListFooterComponent={
          upcoming.length === 0 ? (
            <Empty icon="list" title="Nothing after this song" text="Open the menu next to any song and choose Add to queue." />
          ) : undefined
        }
      />
    </View>
  );
}

const Info = ({ song, current }: { song: Song; current?: boolean }) => (
  <View style={styles.info}>
    <SongCover song={song} size={46} />
    <View style={styles.text}>
      <Text style={[styles.name, current && styles.current]} numberOfLines={1}>{song.title}</Text>
      <Text style={styles.artist} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: GUTTER },
  title: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: '700', paddingHorizontal: GUTTER, marginTop: 18, marginBottom: 6 },
  clear: { color: colors.accent, fontSize: 14, fontWeight: '600', marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingLeft: GUTTER, paddingRight: GUTTER - 11 },
  main: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  info: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: '500' },
  current: { color: colors.accent },
  artist: { color: colors.muted, fontSize: 14 },
});
