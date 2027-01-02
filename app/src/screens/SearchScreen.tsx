import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { search, type Collection } from '../collections';
import { useAlbums, useArtists, useLibrary, usePlaylists, useSongs } from '../library';
import { openCollection } from '../navigation';
import { engine } from '../player';
import { colors, GUTTER, tint } from '../theme';
import { CollectionRow } from '../ui/CollectionRow';
import { CollectionCover } from '../ui/Cover';
import { SearchField } from '../ui/SearchField';
import { SongRow } from '../ui/SongRow';
import { Empty, Loading, NoSongs, Problem } from '../ui/Status';

const MAX_SONGS = 50;
const MAX_OTHERS = 4;
const MAX_TILES = 30;

export function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const loaded = useLibrary((library) => library.songs !== null);
  const [query, setQuery] = useState('');
  const songs = useSongs();
  const artists = useArtists();
  const albums = useAlbums();
  const playlists = usePlaylists();

  const found = useMemo(() => {
    const name = (item: Collection) => item.name;
    return {
      songs: search(songs, query, (song) => `${song.title} ${song.artist} ${song.album}`).slice(0, MAX_SONGS),
      others: [
        ...search(artists, query, name).slice(0, MAX_OTHERS),
        ...search(albums, query, name).slice(0, MAX_OTHERS),
        ...search(playlists, query, name).slice(0, MAX_OTHERS),
      ],
    };
  }, [query, songs, artists, albums, playlists]);

  const columns = Math.max(2, Math.floor(width / 260));
  const tileWidth = (width - 2 * GUTTER - 12 * (columns - 1)) / columns - 0.5;
  const searching = query.trim() !== '';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 10 }]}>
      <Text style={styles.heading} role="heading">Search</Text>
      <SearchField value={query} onChange={setQuery} placeholder="Songs, artists, albums or playlists" />
      <ScrollView
        style={styles.results}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Problem />
        {!loaded ? <Loading /> : songs.length === 0 ? <NoSongs /> : searching ? (
          <>
            {found.others.map((item) => <CollectionRow key={`${item.kind} ${item.id}`} collection={item} />)}
            {found.songs.length > 0 && found.others.length > 0 ? <Text style={styles.title}>Songs</Text> : null}
            {found.songs.map((song) => (
              <SongRow key={song.id} song={song} onPress={(item) => engine.play(found.songs, item, `“${query.trim()}” in Search`)} />
            ))}
            {found.songs.length + found.others.length === 0 ? (
              <Empty icon="search" title={`Nothing found for “${query.trim()}”`} text="Check the spelling, or try fewer words." />
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.title} role="heading">Browse your music</Text>
            <View style={styles.tiles}>
              {[...artists, ...albums].slice(0, MAX_TILES).map((item) => (
                <Pressable
                  key={`${item.kind} ${item.id}`}
                  style={({ pressed }) => [styles.tile, { width: tileWidth }, pressed && styles.pressed]}
                  onPress={() => openCollection(item)}
                  role="button"
                  aria-label={`Open ${item.name}`}
                >
                  <LinearGradient colors={[tint(item.name, 40), tint(item.name, 26)]} style={StyleSheet.absoluteFill} />
                  <Text style={styles.tileName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.tileKind}>{item.kind === 'artist' ? 'Artist' : 'Album'}</Text>
                  <View style={styles.tileCover}>
                    <CollectionCover collection={item} size={68} />
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  heading: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, paddingHorizontal: GUTTER, marginBottom: 14 },
  results: { flex: 1, marginTop: 10 },
  content: { paddingTop: 8, paddingBottom: 24 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', paddingHorizontal: GUTTER, marginTop: 10, marginBottom: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: GUTTER },
  tile: { height: 104, borderRadius: 8, overflow: 'hidden', padding: 12 },
  tileName: { color: '#fff', fontSize: 16, fontWeight: '700', maxWidth: '68%' },
  tileKind: { color: 'rgba(255, 255, 255, 0.75)', fontSize: 13, marginTop: 3 },
  tileCover: { position: 'absolute', right: -14, bottom: -6, transform: [{ rotate: '22deg' }] },
  pressed: { opacity: 0.7 },
});
