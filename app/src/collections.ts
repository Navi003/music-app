// Groups the songs into the lists that the screens show.
import type { Playlist, Song } from './server';

export const LIKED = 'liked';

export type CollectionKind = 'liked' | 'playlist' | 'album' | 'artist' | 'all';
/** Names a list of songs, for navigating to it. `id` is a playlist id, or an album or artist key. */
export interface CollectionRef {
  kind: CollectionKind;
  id: string;
}

export interface Collection extends CollectionRef {
  name: string;
  detail: string;
  songs: Song[];
}

const key = (name: string) => name.trim().toLowerCase();
export const albumRef = (song: Song): CollectionRef => ({ kind: 'album', id: key(song.album) });
export const artistRef = (song: Song): CollectionRef => ({ kind: 'artist', id: key(song.artist) });

export const count = (amount: number, word: string) => `${amount.toLocaleString()} ${word}${amount === 1 ? '' : 's'}`;

export const byTitle = (a: Song, b: Song) => a.title.localeCompare(b.title, undefined, { numeric: true });
export const byNewest = (a: Song, b: Song) => b.addedAt - a.addedAt;
export const byArtist = (a: Song, b: Song) =>
  // Songs without an artist go last.
  Number(!a.artist) - Number(!b.artist) || a.artist.localeCompare(b.artist) || byTitle(a, b);

function group(songs: Song[], field: 'album' | 'artist'): Map<string, Song[]> {
  const groups = new Map<string, Song[]>();
  for (const song of songs) {
    const id = key(song[field]);
    if (!id) continue;
    const group = groups.get(id);
    if (group) group.push(song);
    else groups.set(id, [song]);
  }
  return groups;
}

const byName = (a: Collection, b: Collection) => a.name.localeCompare(b.name);

export function albums(songs: Song[]): Collection[] {
  return [...group(songs, 'album')]
    .map(([id, items]): Collection => {
      const artists = new Set(items.map((song) => key(song.artist)));
      return {
        kind: 'album',
        id,
        name: items[0].album,
        detail: artists.size > 1 ? 'Various artists' : items[0].artist || 'Unknown artist',
        // Songs are usually added in album order, and the server doesn't know track numbers.
        songs: items.sort((a, b) => a.addedAt - b.addedAt || byTitle(a, b)),
      };
    })
    .sort(byName);
}

export function artists(songs: Song[]): Collection[] {
  return [...group(songs, 'artist')]
    .map(
      ([id, items]): Collection => ({
        kind: 'artist',
        id,
        name: items[0].artist,
        detail: count(items.length, 'song'),
        songs: items.sort(byTitle),
      }),
    )
    .sort(byName);
}

/** Leaves out songs that were deleted from the library since they were added. */
export function playlistCollection(playlist: Playlist, songsById: Map<string, Song>): Collection {
  const songs = playlist.songs.flatMap((id) => songsById.get(id) ?? []);
  return {
    kind: playlist.id === LIKED ? 'liked' : 'playlist',
    id: playlist.id,
    name: playlist.name,
    detail: count(songs.length, 'song'),
    songs,
  };
}

export function search<T>(items: T[], query: string, text: (item: T) => string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return items.filter((item) => {
    const haystack = plain(text(item));
    return words.every((word) => haystack.includes(word));
  });
}

/** Lets "beyonce" find "Beyoncé". Only Latin accents go: in Hindi such marks are vowels. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function totalTime(songs: Song[]): string {
  const minutes = Math.round(songs.reduce((sum, song) => sum + song.duration, 0) / 60);
  if (minutes === 0) return '';
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

/** Moves one item, for dragging songs around in a playlist. */
export function moved<T>(items: T[], from: number, to: number): T[] {
  const result = [...items];
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}
