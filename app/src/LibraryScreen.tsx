import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover } from './Cover';
import { MiniPlayer } from './MiniPlayer';
import { engine, usePlayer } from './player';
import { PlayerScreen } from './PlayerScreen';
import type { Library, Song } from './server';
import { colors } from './theme';

const ROW_HEIGHT = 64;
const SORTS = {
  Recent: (a: Song, b: Song) => b.addedAt - a.addedAt,
  Title: (a: Song, b: Song) => a.title.localeCompare(b.title),
  Artist: (a: Song, b: Song) =>
    // Songs without an artist go last.
    Number(!a.artist) - Number(!b.artist) || a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
};
type Sort = keyof typeof SORTS;

interface Props {
  library: Library | null;
  error: string;
  onRefresh: () => Promise<void>;
  onDisconnect: () => void;
}

export function LibraryScreen({ library, error, onRefresh, onDisconnect }: Props) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('Recent');
  const [refreshing, setRefreshing] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const currentId = usePlayer((state) => state.song?.id);

  const sorted = useMemo(() => [...(library?.songs ?? [])].sort(SORTS[sort]), [library, sort]);
  const visible = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return wanted
      ? sorted.filter((song) => `${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(wanted))
      : sorted;
  }, [sorted, query]);

  // Rows keep the same callback while the list changes, so they don't all redraw.
  const latest = useRef(visible);
  latest.current = visible;
  const play = useCallback((song: Song) => engine.play(latest.current, song), []);

  async function pullToRefresh() {
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
  }

  function confirmDisconnect() {
    if (Platform.OS === 'web') return onDisconnect();
    Alert.alert('Sign out?', 'Your songs stay in your cloud storage.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: onDisconnect },
    ]);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Text style={styles.heading}>My Music</Text>
        <Pressable onPress={confirmDisconnect} hitSlop={12} role="button" aria-label="Sign out">
          <Ionicons name="log-out-outline" size={24} color={colors.muted} />
        </Pressable>
      </View>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search songs, artists or albums"
          aria-label="Search songs, artists or albums"
          placeholderTextColor={colors.muted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={12} role="button" aria-label="Clear search">
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.toolbar}>
        {(Object.keys(SORTS) as Sort[]).map((name) => (
          <Pressable
            key={name}
            style={[styles.sort, sort === name && styles.sortActive]}
            onPress={() => setSort(name)}
            role="button"
            aria-label={`Sort by ${name.toLowerCase()}`}
            aria-selected={sort === name}
          >
            <Text style={[styles.sortText, sort === name && styles.sortTextActive]}>{name}</Text>
          </Pressable>
        ))}
        <Pressable
          style={[styles.shuffle, visible.length === 0 && styles.disabled]}
          onPress={() => engine.playShuffled(visible)}
          disabled={visible.length === 0}
          role="button"
          aria-label="Shuffle songs"
        >
          <Ionicons name="shuffle" size={18} color={colors.onAccent} />
          <Text style={styles.shuffleText}>Shuffle</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}

      <FlatList
        style={styles.list}
        data={visible}
        keyExtractor={(song) => song.id}
        renderItem={({ item }) => (
          <Row song={item} art={library?.artUrl(item)} current={item.id === currentId} onPress={play} />
        )}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor={colors.accent} />}
        ListEmptyComponent={
          library ? (
            <Text style={styles.empty}>
              {query ? 'No songs match your search.' : 'No songs yet. Add some on your upload website, then pull down to refresh.'}
            </Text>
          ) : (
            <ActivityIndicator style={styles.empty} color={colors.accent} animating={!error} />
          )
        }
      />

      <MiniPlayer library={library} bottomInset={insets.bottom} onOpen={() => setPlayerOpen(true)} />
      <PlayerScreen library={library} visible={playerOpen} onClose={() => setPlayerOpen(false)} />
    </View>
  );
}

interface RowProps {
  song: Song;
  art: string | undefined;
  current: boolean;
  onPress: (song: Song) => void;
}

const Row = memo(function Row({ song, art, current, onPress }: RowProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onPress(song)}
      role="button"
      aria-label={`Play ${song.title}`}
    >
      <Cover url={art} size={48} />
      <View style={styles.rowText}>
        <Text style={[styles.title, current && styles.current]} numberOfLines={1}>{song.title}</Text>
        <Text style={styles.artist} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
      </View>
      {current ? <Ionicons name="volume-medium" size={18} color={colors.accent} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 },
  heading: { color: colors.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 12, marginHorizontal: 20, paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, color: colors.text, fontSize: 16, paddingVertical: 12 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, marginVertical: 12 },
  sort: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 18 },
  sortActive: { backgroundColor: colors.surface },
  sortText: { color: colors.muted, fontSize: 15 },
  sortTextActive: { color: colors.text, fontWeight: '600' },
  shuffle: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, borderRadius: 18, paddingHorizontal: 14, minHeight: 36 },
  shuffleText: { color: colors.onAccent, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  error: { color: colors.error, fontSize: 15, lineHeight: 21, paddingHorizontal: 20, paddingBottom: 10 },
  list: { flex: 1 },
  empty: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center', paddingHorizontal: 40, marginTop: 60 },
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20 },
  rowPressed: { backgroundColor: colors.surface },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  current: { color: colors.accent },
  artist: { color: colors.muted, fontSize: 14 },
});
