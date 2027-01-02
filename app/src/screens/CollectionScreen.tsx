import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { count, totalTime } from '../collections';
import { useCollection } from '../library';
import { navigation as root, openSheet, type TabStack } from '../navigation';
import { engine, usePlayer } from '../player';
import type { Song } from '../server';
import { colors, GUTTER, tint } from '../theme';
import { Button } from '../ui/Button';
import { CollectionCover } from '../ui/Cover';
import { IconButton } from '../ui/IconButton';
import { SongRow } from '../ui/SongRow';
import { Empty, Problem } from '../ui/Status';
import { useRefresh } from '../ui/useRefresh';

const KIND = { liked: 'Playlist', playlist: 'Playlist', album: 'Album', artist: 'Artist', all: 'Your library' };
const BAR_HEIGHT = 48;

/** A playlist, album, artist or the liked songs. */
export function CollectionScreen({ route, navigation }: NativeStackScreenProps<TabStack, 'Collection'>) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const refreshControl = useRefresh();
  const scroll = useRef(new Animated.Value(0)).current;
  const collection = useCollection(route.params);
  const playing = usePlayer((state) => state.playing && collection !== null && state.from === collection.name);

  const latest = useRef(collection);
  latest.current = collection;
  const play = useCallback((song: Song) => engine.play(latest.current!.songs, song, latest.current!.name), []);

  const coverSize = Math.min(width * 0.52, 260);
  const top = insets.top + BAR_HEIGHT;
  const color = collection ? (collection.kind === 'liked' ? '#8d3f4e' : tint(collection.name, 34)) : colors.surface;
  const barOpacity = scroll.interpolate({ inputRange: [coverSize, coverSize + 50], outputRange: [0, 1], extrapolate: 'clamp' });
  const isPlaylist = collection?.kind === 'playlist';
  const songs = collection?.songs ?? [];

  const header = collection ? (
    <View style={{ paddingTop: top }}>
      {/* Reaches above the list, so pulling down doesn't show an edge. */}
      <LinearGradient colors={[color, color, colors.background]} locations={[0, 0.55, 1]} style={styles.glow} />
      <View style={[styles.cover, { borderRadius: collection.kind === 'artist' ? coverSize / 2 : 10 }]}>
        <CollectionCover collection={collection} size={coverSize} radius={10} />
      </View>
      <View style={styles.about}>
        <Text style={styles.name} role="heading">{collection.name}</Text>
        <Text style={styles.detail}>
          {[KIND[collection.kind], collection.kind === 'album' ? collection.detail : '', count(songs.length, 'song'), totalTime(songs)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <View style={styles.actions}>
        {isPlaylist ? (
          <>
            <IconButton icon="add-circle-outline" label="Add songs" size={27} onPress={() => root.navigate('AddSongs', { playlistId: collection.id })} />
            <IconButton icon="ellipsis-horizontal" label="More for this playlist" size={25} onPress={() => openSheet({ kind: 'playlist', playlistId: collection.id })} />
          </>
        ) : null}
        <View style={styles.spacer} />
        <IconButton icon="shuffle" label="Shuffle" size={28} color={colors.accent} disabled={songs.length === 0} onPress={() => engine.playShuffled(songs, collection.name)} />
        <Pressable
          style={({ pressed }) => [styles.play, pressed && styles.pressed, songs.length === 0 && styles.disabled]}
          disabled={songs.length === 0}
          onPress={() => {
            if (playing || (engine.getState().song && engine.getState().from === collection.name)) return engine.toggle();
            if (engine.getState().shuffle) engine.playShuffled(songs, collection.name);
            else engine.play(songs, songs[0], collection.name);
          }}
          role="button"
          aria-label={playing ? 'Pause' : `Play ${collection.name}`}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={27} color={colors.onAccent} style={playing ? null : styles.playIcon} />
        </Pressable>
      </View>
      <Problem />
    </View>
  ) : undefined;

  return (
    <View style={styles.screen}>
      <Animated.FlatList
        data={songs}
        keyExtractor={(song) => song.id}
        renderItem={({ item }) => <SongRow song={item} onPress={play} playlistId={isPlaylist ? collection.id : undefined} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !collection ? (
            <View style={{ paddingTop: top }}>
              <Empty icon="help-circle-outline" title="This list is gone" text="It was deleted, or none of its songs are left." />
            </View>
          ) : isPlaylist ? (
            <Empty icon="musical-notes-outline" title="Nothing here yet" text="Pick the first songs for this playlist.">
              <Button text="Add songs" icon="add" onPress={() => root.navigate('AddSongs', { playlistId: collection.id })} />
            </Empty>
          ) : (
            <Empty icon="heart-outline" title="Songs you like go here" text="Tap the heart while a song is playing." />
          )
        }
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        contentContainerStyle={styles.list}
        refreshControl={refreshControl}
      />
      <View style={[styles.bar, { height: top, paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: barOpacity, backgroundColor: colors.background }]} pointerEvents="none">
          <View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.55 }]} />
        </Animated.View>
        <IconButton icon="chevron-back" label="Back" size={27} onPress={() => navigation.goBack()} />
        <Animated.Text style={[styles.barTitle, { opacity: barOpacity }]} numberOfLines={1}>{collection?.name}</Animated.Text>
        <View style={styles.barEnd} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  glow: { position: 'absolute', top: -600, left: 0, right: 0, bottom: 0 },
  cover: { alignSelf: 'center', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
  about: { paddingHorizontal: GUTTER, marginTop: 22, gap: 6 },
  name: { color: colors.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 },
  detail: { color: 'rgba(255, 255, 255, 0.72)', fontSize: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: GUTTER - 10, paddingRight: GUTTER, marginTop: 6, marginBottom: 12 },
  spacer: { flex: 1 },
  play: { width: 54, height: 54, marginLeft: 8, borderRadius: 27, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  /** The triangle looks off-center when it is exactly centered. */
  playIcon: { marginLeft: 3 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.35 },
  list: { paddingBottom: 24 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 },
  barTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  barEnd: { width: 44 },
});
