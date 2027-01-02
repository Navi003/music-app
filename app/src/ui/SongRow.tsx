import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLiked } from '../library';
import { openSheet } from '../navigation';
import { usePlayer } from '../player';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { SongCover } from './Cover';
import { IconButton } from './IconButton';

export const SONG_ROW_HEIGHT = 64;

interface Props {
  song: Song;
  onPress: (song: Song) => void;
  /** Lets the menu offer to take the song out of this playlist. */
  playlistId?: string;
}

export const SongRow = memo(function SongRow({ song, onPress, playlistId }: Props) {
  const current = usePlayer((state) => state.song?.id === song.id);
  const liked = useLiked(song.id);
  const openMenu = () => openSheet({ kind: 'song', songId: song.id, playlistId });
  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        onPress={() => onPress(song)}
        onLongPress={openMenu}
        role="button"
        aria-label={`Play ${song.title}`}
      >
        <SongCover song={song} size={48} />
        <View style={styles.text}>
          <Text style={[styles.title, current && styles.current]} numberOfLines={1}>{song.title}</Text>
          <View style={styles.byline}>
            {current ? <Ionicons name="volume-medium" size={14} color={colors.accent} /> : null}
            {liked ? <Ionicons name="heart" size={12} color={colors.accent} /> : null}
            <Text style={styles.artist} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
          </View>
        </View>
      </Pressable>
      <IconButton icon="ellipsis-horizontal" label={`More for ${song.title}`} size={20} color={colors.muted} onPress={openMenu} />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { height: SONG_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingRight: GUTTER - 12 },
  main: { flex: 1, minWidth: 0, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: GUTTER },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  current: { color: colors.accent },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  artist: { flexShrink: 1, color: colors.muted, fontSize: 14 },
});
