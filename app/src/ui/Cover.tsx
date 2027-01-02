import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { Collection } from '../collections';
import { artUrl } from '../library';
import type { Song } from '../server';
import { colors, tint } from '../theme';

interface CoverProps {
  url: string | undefined;
  size: number;
  radius?: number;
  /** Picks the color when there is no picture. */
  name?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function Cover({ url, size, radius = 6, name = '', icon = 'musical-notes' }: CoverProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  return (
    <View style={[styles.cover, { width: size, height: size, borderRadius: radius }]}>
      {url && url !== failedUrl ? (
        <Image source={{ uri: url }} style={{ width: size, height: size }} onError={() => setFailedUrl(url)} />
      ) : (
        <LinearGradient
          colors={[tint(name, 42), tint(name, 20)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, styles.center]}
        >
          <Ionicons name={icon} size={size * 0.42} color="rgba(255, 255, 255, 0.75)" />
        </LinearGradient>
      )}
    </View>
  );
}

export const SongCover = ({ song, size, radius }: { song: Song; size: number; radius?: number }) => (
  <Cover url={artUrl(song)} size={size} radius={radius} name={song.album || song.artist || song.title} />
);

/** Artists are round, liked songs are a heart, and playlists show up to four of their covers. */
export function CollectionCover({ collection, size, radius = 6 }: { collection: Collection; size: number; radius?: number }) {
  const { kind, name, songs } = collection;
  if (kind === 'liked') {
    return (
      <LinearGradient
        colors={['#ffcf87', '#f0743e', '#8d2f5d']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.cover, styles.center, { width: size, height: size, borderRadius: radius }]}
      >
        <Ionicons name="heart" size={size * 0.46} color="#fff" />
      </LinearGradient>
    );
  }
  const covers = new Map<string, Song>();
  for (const song of songs) {
    if (song.art && !covers.has(song.art)) covers.set(song.art, song);
    if (covers.size === 4) break;
  }
  const pictures = [...covers.values()];
  if (pictures.length === 4 && (kind === 'playlist' || kind === 'all')) {
    return (
      <View style={[styles.cover, styles.mosaic, { width: size, height: size, borderRadius: radius }]}>
        {pictures.map((song) => (
          <SongCover key={song.id} song={song} size={size / 2} radius={0} />
        ))}
      </View>
    );
  }
  return (
    <Cover
      url={pictures[0] && artUrl(pictures[0])}
      size={size}
      radius={kind === 'artist' ? size / 2 : radius}
      name={name}
      icon={kind === 'artist' ? 'person' : kind === 'album' ? 'disc' : 'musical-notes'}
    />
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.raised, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  mosaic: { flexDirection: 'row', flexWrap: 'wrap' },
});
