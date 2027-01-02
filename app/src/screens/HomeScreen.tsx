import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LIKED, type Collection } from '../collections';
import { useAlbums, useArtists, useCollection, useLibrary, useNewest, usePlaylists, useRecent, useSongs } from '../library';
import { openCollection, openSheet } from '../navigation';
import { engine } from '../player';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { CollectionCover, SongCover } from '../ui/Cover';
import { IconButton } from '../ui/IconButton';
import { Loading, NoSongs, Problem } from '../ui/Status';
import { useRefresh } from '../ui/useRefresh';

const SHELF_LENGTH = 12;
const CARD = 148;

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const refreshControl = useRefresh();
  const loaded = useLibrary((library) => library.songs !== null);
  const songs = useSongs();
  const newest = useNewest();
  const recent = useRecent();
  const playlists = usePlaylists();
  const albums = useAlbums();
  const artists = useArtists();
  const liked = useCollection({ kind: 'liked', id: LIKED })!;
  const all = useCollection({ kind: 'all', id: 'all' })!;
  const tiles = [liked, all, ...playlists.slice(0, 4), ...albums].slice(0, 6);

  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#4a3350', '#2b2135', colors.background]} style={styles.glow} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 24 }}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.greeting} role="heading">{greeting()}</Text>
          <IconButton icon="person-circle-outline" label="Account" size={30} onPress={() => openSheet({ kind: 'account' })} />
        </View>
        <Problem />
        {!loaded ? <Loading /> : songs.length === 0 ? <NoSongs /> : (
          <>
            <View style={styles.tiles}>
              {tiles.map((tile) => <Tile key={`${tile.kind} ${tile.id}`} collection={tile} />)}
            </View>
            {recent.length > 0 ? (
              <Shelf title="Recently played">
                {recent.slice(0, SHELF_LENGTH).map((song) => (
                  <SongCard key={song.id} song={song} onPress={() => engine.play(recent, song, 'Recently played')} />
                ))}
              </Shelf>
            ) : null}
            {playlists.length > 0 ? (
              <Shelf title="Your playlists">
                {playlists.slice(0, SHELF_LENGTH).map((item) => <CollectionCard key={item.id} collection={item} />)}
              </Shelf>
            ) : null}
            <Shelf title="New in your library">
              {newest.slice(0, SHELF_LENGTH).map((song) => (
                <SongCard key={song.id} song={song} onPress={() => engine.play(newest, song, 'New in your library')} />
              ))}
            </Shelf>
            {albums.length > 0 ? (
              <Shelf title="Albums">
                {albums.slice(0, SHELF_LENGTH).map((item) => <CollectionCard key={item.id} collection={item} />)}
              </Shelf>
            ) : null}
            {artists.length > 0 ? (
              <Shelf title="Artists">
                {artists.slice(0, SHELF_LENGTH).map((item) => <CollectionCard key={item.id} collection={item} />)}
              </Shelf>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Tile({ collection }: { collection: Collection }) {
  const { width } = useWindowDimensions();
  const columns = width > 700 ? 3 : 2;
  return (
    <Pressable
      style={({ pressed }) => [styles.tile, { width: (width - 2 * GUTTER - 8 * (columns - 1)) / columns - 0.5 }, pressed && styles.pressed]}
      onPress={() => openCollection(collection)}
      role="button"
      aria-label={`Open ${collection.name}`}
    >
      <CollectionCover collection={collection} size={56} radius={0} />
      <Text style={styles.tileName} numberOfLines={2}>{collection.name}</Text>
    </Pressable>
  );
}

const Shelf = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={styles.shelf}>
    <Text style={styles.shelfTitle} role="heading">{title}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
      {children}
    </ScrollView>
  </View>
);

const SongCard = ({ song, onPress }: { song: Song; onPress: () => void }) => (
  <Pressable
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    onPress={onPress}
    onLongPress={() => openSheet({ kind: 'song', songId: song.id })}
    role="button"
    aria-label={`Play ${song.title}`}
  >
    <SongCover song={song} size={CARD} radius={8} />
    <Text style={styles.cardName} numberOfLines={1}>{song.title}</Text>
    <Text style={styles.cardDetail} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
  </Pressable>
);

const CollectionCard = ({ collection }: { collection: Collection }) => (
  <Pressable
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    onPress={() => openCollection(collection)}
    role="button"
    aria-label={`Open ${collection.name}`}
  >
    <CollectionCover collection={collection} size={CARD} radius={8} />
    <Text style={[styles.cardName, collection.kind === 'artist' && styles.centered]} numberOfLines={1}>{collection.name}</Text>
    <Text style={[styles.cardDetail, collection.kind === 'artist' && styles.centered]} numberOfLines={1}>{collection.detail}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 320 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: GUTTER, paddingRight: GUTTER - 8, marginBottom: 12 },
  greeting: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, paddingRight: 8, borderRadius: 7, overflow: 'hidden', backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  tileName: { flex: 1, color: colors.text, fontSize: 13.5, fontWeight: '700' },
  pressed: { opacity: 0.65 },
  shelf: { marginTop: 32 },
  shelfTitle: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.4, paddingHorizontal: GUTTER, marginBottom: 14 },
  cards: { paddingHorizontal: GUTTER, gap: 16 },
  card: { width: CARD },
  cardName: { color: colors.text, fontSize: 14.5, fontWeight: '600', marginTop: 9 },
  cardDetail: { color: colors.muted, fontSize: 13.5, marginTop: 2 },
  centered: { textAlign: 'center' },
});
