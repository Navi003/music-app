import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { search } from '../collections';
import { toggleInPlaylist, useLibrary, useNewest } from '../library';
import type { RootStack } from '../navigation';
import { colors, GUTTER } from '../theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SongCover } from '../ui/Cover';
import { SearchField } from '../ui/SearchField';
import { Empty, NoSongs } from '../ui/Status';
import { ModalHeader } from './ModalHeader';
import { TextButton } from './TextButton';

export function AddSongsScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'AddSongs'>) {
  const { playlistId } = route.params;
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const songs = useNewest();
  const playlist = useLibrary((library) => library.playlists.find((item) => item.id === playlistId));
  const inPlaylist = useMemo(() => new Set(playlist?.songs), [playlist]);
  const shown = useMemo(
    () => (query.trim() ? search(songs, query, (song) => `${song.title} ${song.artist} ${song.album}`) : songs),
    [songs, query],
  );

  return (
    <View style={styles.screen}>
      <ModalHeader title={playlist ? `Add to ${playlist.name}` : 'Add songs'} right={<TextButton text="Done" onPress={() => navigation.goBack()} />} />
      <SearchField value={query} onChange={setQuery} placeholder="Find songs to add" />
      <FlatList
        style={styles.list}
        data={shown}
        extraData={inPlaylist}
        keyExtractor={(song) => song.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => {
          const added = inPlaylist.has(item.id);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => toggleInPlaylist(playlistId, item.id)}
              role="checkbox"
              aria-checked={added}
              aria-label={item.title}
            >
              <SongCover song={item} size={48} />
              <View style={styles.text}>
                <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.artist} numberOfLines={1}>{item.artist || 'Unknown artist'}</Text>
              </View>
              <Ionicons name={added ? 'checkmark-circle' : 'add-circle-outline'} size={27} color={added ? colors.accent : colors.muted} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          songs.length === 0 ? <NoSongs /> : <Empty icon="search" title="Nothing found" text="Check the spelling, or try fewer words." />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { flex: 1, marginTop: 10 },
  row: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: GUTTER },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  artist: { color: colors.muted, fontSize: 14 },
});
