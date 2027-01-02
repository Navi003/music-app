import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { navigation } from '../navigation';
import { engine, usePlayer } from '../player';
import { colors, tint } from '../theme';
import { SongCover } from './Cover';
import { IconButton } from './IconButton';
import { LikeButton } from './LikeButton';
import { PlayButton } from './PlayButton';

export function MiniPlayer() {
  const song = usePlayer((state) => state.song);
  const error = usePlayer((state) => state.error);
  if (!song) return null;
  return (
    <View style={[styles.bar, { backgroundColor: tint(song.album || song.artist || song.title, 20) }]}>
      <Pressable style={styles.song} onPress={() => navigation.navigate('Player')} role="button" aria-label={`Open player, ${song.title}`}>
        <SongCover song={song} size={42} />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
          <Text style={[styles.artist, error ? styles.error : null]} numberOfLines={1}>
            {error ? "Couldn't load this song" : song.artist || 'Unknown artist'}
          </Text>
        </View>
      </Pressable>
      <LikeButton songId={song.id} size={22} />
      <PlayButton size={26} color={colors.text} style={styles.play} />
      <IconButton icon="play-skip-forward" label="Next song" size={21} onPress={() => engine.next()} />
      <Progress />
    </View>
  );
}

function Progress() {
  const percent = usePlayer(({ position, duration }) => (duration ? Math.min(100, (position / duration) * 100) : 0));
  return (
    <View style={styles.track}>
      <View style={[styles.progress, { width: `${percent}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, height: 60, marginHorizontal: 8, marginBottom: 4, paddingLeft: 9, paddingRight: 2, overflow: 'hidden' },
  song: { flex: 1, minWidth: 0, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.text, fontSize: 14, fontWeight: '600' },
  artist: { color: 'rgba(255, 255, 255, 0.72)', fontSize: 13 },
  error: { color: colors.error },
  play: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', left: 9, right: 9, bottom: 0, height: 2, borderRadius: 1, backgroundColor: 'rgba(255, 255, 255, 0.18)' },
  progress: { height: 2, borderRadius: 1, backgroundColor: colors.text },
});
