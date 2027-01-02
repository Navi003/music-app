import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { albumRef, artistRef } from '../collections';
import type { Repeat } from '../engine';
import { artUrl } from '../library';
import { navigation, openCollection, openSheet } from '../navigation';
import { engine, usePlayer } from '../player';
import { colors, tint } from '../theme';
import { SongCover } from '../ui/Cover';
import { IconButton } from '../ui/IconButton';
import { LikeButton } from '../ui/LikeButton';
import { Notice } from '../ui/Notice';
import { PlayButton } from '../ui/PlayButton';

const NEXT_REPEAT: Record<Repeat, Repeat> = { off: 'all', all: 'one', one: 'off' };
const REPEAT_LABEL: Record<Repeat, string> = { off: 'Repeat is off', all: 'Repeating all songs', one: 'Repeating this song' };
const SIDE = 26;

export function PlayerScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const song = usePlayer((state) => state.song);
  const from = usePlayer((state) => state.from);
  const error = usePlayer((state) => state.error);
  const shuffle = usePlayer((state) => state.shuffle);
  const repeat = usePlayer((state) => state.repeat);

  useEffect(() => {
    if (!song && navigation.canGoBack()) navigation.goBack();
  }, [song]);
  if (!song) return null;

  const art = artUrl(song);
  const color = tint(song.album || song.artist || song.title, 32);
  return (
    // On an iPhone this is a card that already starts below the status bar.
    <View style={[styles.screen, { paddingTop: Platform.OS === 'ios' ? 12 : insets.top + 4, paddingBottom: insets.bottom + 10 }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
      {art ? <Image source={{ uri: art }} style={[StyleSheet.absoluteFill, styles.backdrop]} blurRadius={70} resizeMode="cover" /> : null}
      <LinearGradient colors={['rgba(16, 17, 23, 0.35)', 'rgba(16, 17, 23, 0.72)', colors.background]} style={StyleSheet.absoluteFill} />

      <View style={styles.top}>
        <IconButton icon="chevron-down" label="Close player" size={28} onPress={() => navigation.goBack()} />
        <View style={styles.from}>
          <Text style={styles.fromLabel}>Playing from</Text>
          <Text style={styles.fromName} numberOfLines={1}>{from || 'Your library'}</Text>
        </View>
        <IconButton icon="ellipsis-horizontal" label="More" onPress={() => openSheet({ kind: 'song', songId: song.id })} />
      </View>

      <View style={styles.art}>
        <SongCover song={song} size={Math.min(width - 2 * SIDE, height * 0.43, 460)} radius={12} />
      </View>

      <View style={styles.titleRow}>
        <View style={styles.titles}>
          <Pressable onPress={() => openCollection(albumRef(song))} disabled={!song.album} role="button" aria-label={song.album ? `Open the album ${song.album}` : song.title}>
            <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
          </Pressable>
          <Pressable onPress={() => openCollection(artistRef(song))} disabled={!song.artist} hitSlop={6} role="button" aria-label={song.artist ? `Open the artist ${song.artist}` : 'Unknown artist'}>
            <Text style={styles.artist} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
          </Pressable>
        </View>
        <LikeButton songId={song.id} size={29} />
      </View>
      {error ? <Text style={styles.error} role="alert">{error}</Text> : null}

      <Seek />

      <View style={styles.controls}>
        <IconButton icon="shuffle" label={shuffle ? 'Shuffle is on' : 'Shuffle is off'} size={27} color={shuffle ? colors.accent : colors.text} onPress={() => engine.setShuffle(!shuffle)} />
        <IconButton icon="play-skip-back" label="Previous song" size={34} onPress={() => engine.previous()} />
        <PlayButton size={34} color={colors.onAccent} style={styles.play} />
        <IconButton icon="play-skip-forward" label="Next song" size={34} onPress={() => engine.next()} />
        <Pressable style={styles.repeat} onPress={() => engine.setRepeat(NEXT_REPEAT[repeat])} role="button" aria-label={REPEAT_LABEL[repeat]}>
          <Ionicons name="repeat" size={27} color={repeat === 'off' ? colors.text : colors.accent} />
          {repeat === 'one' ? <Text style={styles.one}>1</Text> : null}
        </Pressable>
      </View>

      <View style={styles.bottom}>
        <IconButton icon="add-circle-outline" label="Add to playlist" size={26} onPress={() => openSheet({ kind: 'addToPlaylist', songId: song.id })} />
        <IconButton icon="list" label="Queue" size={27} onPress={() => navigation.navigate('Queue')} />
      </View>
      {/* Over the cover, away from the buttons. */}
      <Notice style={{ top: (Platform.OS === 'ios' ? 12 : insets.top + 4) + 56 }} />
    </View>
  );
}

function Seek() {
  const position = usePlayer((state) => state.position);
  const duration = usePlayer((state) => state.duration);
  // While dragging, the slider follows the finger instead of the music.
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? position;
  return (
    <View>
      <Slider
        value={shown}
        minimumValue={0}
        maximumValue={Math.max(duration, 1)}
        onValueChange={(value) => dragged !== null && setDragged(value)}
        onSlidingStart={setDragged}
        onSlidingComplete={(value) => {
          setDragged(null);
          engine.seek(value);
        }}
        minimumTrackTintColor={colors.text}
        maximumTrackTintColor="rgba(255, 255, 255, 0.28)"
        thumbTintColor={colors.text}
        accessibilityLabel="Position in song"
      />
      <View style={styles.times}>
        <Text style={styles.time}>{clock(shown)}</Text>
        <Text style={styles.time}>{clock(duration)}</Text>
      </View>
    </View>
  );
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: SIDE, justifyContent: 'space-between', overflow: 'hidden' },
  backdrop: { opacity: 0.85, transform: [{ scale: 1.2 }] },
  top: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -10 },
  from: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  fromLabel: { color: 'rgba(255, 255, 255, 0.7)', fontSize: 12 },
  fromName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  art: { alignSelf: 'center', borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 28, shadowOffset: { width: 0, height: 14 } },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: -8 },
  titles: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  artist: { color: 'rgba(255, 255, 255, 0.72)', fontSize: 17 },
  error: { color: colors.error, fontSize: 14, lineHeight: 20 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  time: { color: 'rgba(255, 255, 255, 0.72)', fontSize: 12.5, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -8 },
  play: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  repeat: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  one: { position: 'absolute', right: 3, top: 3, color: colors.accent, fontSize: 12, fontWeight: '800' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -8 },
});
