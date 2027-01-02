import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { byArtist, byNewest, byTitle, LIKED, type Collection } from '../collections';
import { useAlbums, useArtists, useCollection, useLibrary, usePlaylists, useSongs } from '../library';
import { openSheet } from '../navigation';
import { engine } from '../player';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { Button } from '../ui/Button';
import { CollectionRow } from '../ui/CollectionRow';
import { IconButton } from '../ui/IconButton';
import { SONG_ROW_HEIGHT, SongRow } from '../ui/SongRow';
import { Empty, Loading, NoSongs, Problem } from '../ui/Status';
import { useRefresh } from '../ui/useRefresh';

const VIEWS = ['Playlists', 'Songs', 'Artists', 'Albums'] as const;
const SORTS = { 'Recently added': byNewest, Title: byTitle, Artist: byArtist };
const SORT_NAMES = Object.keys(SORTS) as (keyof typeof SORTS)[];

export function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Playlists');
  const loaded = useLibrary((library) => library.songs !== null);
  const empty = useSongs().length === 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 10 }]}>
      <View style={styles.header}>
        <Text style={styles.heading} role="heading">Your Library</Text>
        <IconButton icon="add" label="New playlist" size={30} onPress={() => openSheet({ kind: 'newPlaylist' })} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {VIEWS.map((name) => (
            <Pressable
              key={name}
              style={[styles.chip, view === name && styles.chipActive]}
              onPress={() => setView(name)}
              hitSlop={6}
              role="button"
              aria-selected={view === name}
            >
              <Text style={[styles.chipText, view === name && styles.chipTextActive]}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <Problem />
      {!loaded ? <Loading /> : view === 'Playlists' ? <Playlists /> : empty ? <NoSongs /> : view === 'Songs' ? (
        <Songs />
      ) : view === 'Artists' ? <Artists /> : <Albums />}
    </View>
  );
}

function Collections({ items, footer }: { items: Collection[]; footer?: React.JSX.Element }) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => `${item.kind} ${item.id}`}
      renderItem={({ item }) => <CollectionRow collection={item} />}
      contentContainerStyle={styles.list}
      refreshControl={useRefresh()}
      ListFooterComponent={footer}
    />
  );
}

function Playlists() {
  const liked = useCollection({ kind: 'liked', id: LIKED })!;
  const playlists = usePlaylists();
  return (
    <Collections
      items={[liked, ...playlists]}
      footer={
        playlists.length > 0 ? undefined : (
          <Empty icon="list" title="Make your first playlist" text="Put songs together for the gym, the car or a quiet evening.">
            <Button text="New playlist" icon="add" onPress={() => openSheet({ kind: 'newPlaylist' })} />
          </Empty>
        )
      }
    />
  );
}

const Artists = () => <Collections items={useArtists()} />;

function Albums() {
  const albums = useAlbums();
  return (
    <Collections
      items={albums}
      footer={albums.length > 0 ? undefined : <Empty icon="disc-outline" title="No albums" text="None of your songs name an album. You can add one with Edit on your upload website." />}
    />
  );
}

function Songs() {
  const songs = useSongs();
  const [sort, setSort] = useState(SORT_NAMES[0]);
  const sorted = useMemo(() => [...songs].sort(SORTS[sort]), [songs, sort]);
  const play = useMemo(() => (song: Song) => engine.play(sorted, song, 'All songs'), [sorted]);
  return (
    <FlatList
      data={sorted}
      keyExtractor={(song) => song.id}
      renderItem={({ item }) => <SongRow song={item} onPress={play} />}
      contentContainerStyle={styles.list}
      refreshControl={useRefresh()}
      ListHeaderComponent={
        <View style={styles.toolbar}>
          <Pressable
            style={styles.sort}
            onPress={() => setSort(SORT_NAMES[(SORT_NAMES.indexOf(sort) + 1) % SORT_NAMES.length])}
            hitSlop={10}
            role="button"
            aria-label={`Sorted by ${sort.toLowerCase()}. Change`}
          >
            <Ionicons name="swap-vertical" size={18} color={colors.text} />
            <Text style={styles.sortText}>{sort}</Text>
          </Pressable>
          <IconButton icon="shuffle" label="Shuffle all songs" color={colors.accent} size={26} onPress={() => engine.playShuffled(sorted, 'All songs')} />
        </View>
      }
      // The header is as high as its largest button.
      getItemLayout={(_, index) => ({ length: SONG_ROW_HEIGHT, offset: 44 + SONG_ROW_HEIGHT * index, index })}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: GUTTER, paddingRight: GUTTER - 10, marginBottom: 8 },
  heading: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  chips: { gap: 8, paddingHorizontal: GUTTER, paddingBottom: 14 },
  chip: { minHeight: 34, paddingHorizontal: 15, justifyContent: 'center', borderRadius: 17, backgroundColor: colors.raised },
  chipActive: { backgroundColor: colors.accent },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '500' },
  chipTextActive: { color: colors.onAccent, fontWeight: '700' },
  list: { paddingBottom: 24 },
  toolbar: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: GUTTER, paddingRight: GUTTER - 10 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sortText: { color: colors.text, fontSize: 14, fontWeight: '600' },
});
