import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Collection } from '../collections';
import { openCollection, openSheet } from '../navigation';
import { colors, GUTTER } from '../theme';
import { CollectionCover } from './Cover';

const KIND = { liked: 'Playlist', playlist: 'Playlist', album: 'Album', artist: 'Artist', all: 'Playlist' };

export const CollectionRow = ({ collection }: { collection: Collection }) => (
  <Pressable
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    onPress={() => openCollection(collection)}
    onLongPress={collection.kind === 'playlist' ? () => openSheet({ kind: 'playlist', playlistId: collection.id }) : undefined}
    role="button"
    aria-label={`Open ${collection.name}`}
  >
    <CollectionCover collection={collection} size={60} />
    <View style={styles.text}>
      <Text style={styles.name} numberOfLines={1}>{collection.name}</Text>
      <Text style={styles.detail} numberOfLines={1}>{`${KIND[collection.kind]} · ${collection.detail}`}</Text>
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 7 },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 14 },
});
