// Everything the screens show: songs, playlists and what was played. A copy stays on the phone, so
// the app opens at once and then catches up with the server.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo, useSyncExternalStore } from 'react';
import {
  albums,
  artists,
  byNewest,
  LIKED,
  playlistCollection,
  type Collection,
  type CollectionRef,
} from './collections';
import { forgetConnection, readConnection, saveConnection } from './credentials';
import * as server from './server';
import type { Connection, Playlist, Song } from './server';

interface LibraryState {
  /** False until the saved sign-in has been read. */
  ready: boolean;
  connection: Connection | null;
  mediaToken: string;
  /** Null until they have been loaded once. */
  songs: Song[] | null;
  playlists: Playlist[];
  /** Song ids, last played first. */
  recent: string[];
  error: string;
  /** A short confirmation at the bottom of the screen. */
  notice: { text: string; id: number } | null;
}

const EMPTY: LibraryState = {
  ready: true,
  connection: null,
  mediaToken: '',
  songs: null,
  playlists: [],
  recent: [],
  error: '',
  notice: null,
};
const COPY_KEY = 'library';
const RECENT_KEY = 'recent';
const MAX_RECENT = 30;

let state: LibraryState = { ...EMPTY, ready: false };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function update(changes: Partial<LibraryState>): void {
  state = { ...state, ...changes };
  for (const listener of listeners) listener();
}

export const getLibrary = () => state;
export const useLibrary = <T,>(select: (state: LibraryState) => T): T =>
  useSyncExternalStore(subscribe, () => select(state), () => select(state));

// ---------------------------------------------------------------- start, sign in, refresh

export async function openLibrary(): Promise<void> {
  const connection = await readConnection();
  if (connection) {
    const [copy, recent] = await Promise.all([readStored(COPY_KEY), readStored(RECENT_KEY)]);
    const usable = copy?.address === connection.address;
    update({
      connection,
      ...(usable ? { mediaToken: copy.mediaToken, songs: copy.songs, playlists: copy.playlists } : {}),
      recent: recent ?? [],
    });
  }
  update({ ready: true });
  await refresh();
}

/** Throws if the address or password is wrong. */
export async function connect(connection: Connection): Promise<void> {
  const loaded = await load(connection);
  await saveConnection(connection);
  update({ ...loaded, connection, error: '' });
  keepCopy();
}

export async function disconnect(): Promise<void> {
  await forgetConnection();
  await AsyncStorage.multiRemove([COPY_KEY, RECENT_KEY]).catch(() => {});
  update(EMPTY);
}

export async function refresh(): Promise<void> {
  const { connection } = state;
  if (!connection) return;
  // A playlist being saved would be overwritten by the older version from the server.
  await saving;
  const before = changes;
  try {
    const loaded = await load(connection);
    if (state.connection !== connection) return;
    if (before !== changes) delete (loaded as Partial<typeof loaded>).playlists;
    update({ ...loaded, error: '' });
    keepCopy();
  } catch (problem) {
    if (state.connection !== connection) return;
    if (problem instanceof server.WrongPassword) update({ connection: null });
    else update({ error: (problem as Error).message });
  }
}

async function load(connection: Connection) {
  const [{ songs, mediaToken }, playlists] = await Promise.all([
    server.loadSongs(connection),
    server.loadPlaylists(connection),
  ]);
  return { songs, mediaToken, playlists };
}

function keepCopy(): void {
  const { connection, mediaToken, songs, playlists } = state;
  if (connection) store(COPY_KEY, { address: connection.address, mediaToken, songs, playlists });
}

async function readStored(key: string): Promise<any> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
  } catch {
    return null;
  }
}
/** Losing a copy only costs a slower start, so problems are ignored. */
const store = (key: string, value: unknown) => void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

// ---------------------------------------------------------------- playlists

let saving: Promise<unknown> = Promise.resolve();
let changes = 0;

/** Shows the change at once and saves it after any earlier ones. */
function change(playlists: Playlist[], save: (connection: Connection) => Promise<unknown>): void {
  const { connection } = state;
  if (!connection) return;
  changes++;
  const mine = changes;
  const before = state.playlists;
  update({ playlists });
  saving = saving.then(async () => {
    try {
      await save(connection);
      keepCopy();
    } catch (problem) {
      notify(`Not saved. ${(problem as Error).message}`);
      // Go back to what the server has, unless a newer change is still on its way.
      const actual = await server.loadPlaylists(connection).catch(() => null);
      if (mine === changes && state.connection === connection) update({ playlists: actual ?? before });
    }
  });
}

function put(playlist: Playlist): void {
  const next = { ...playlist, updatedAt: Date.now() };
  const others = state.playlists.filter((item) => item.id !== playlist.id);
  change([...others, next], (connection) => server.savePlaylist(connection, next));
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Returns the new playlist's id. */
export function createPlaylist(name: string, songs: string[] = []): string {
  const now = Date.now();
  const id = newId();
  put({ id, name: name.trim(), songs, createdAt: now, updatedAt: now });
  return id;
}

export function editPlaylist(id: string, edit: Partial<Pick<Playlist, 'name' | 'songs'>>): void {
  const playlist = state.playlists.find((item) => item.id === id);
  if (playlist) put({ ...playlist, ...edit });
}

export function removePlaylist(id: string): void {
  change(
    state.playlists.filter((item) => item.id !== id),
    (connection) => server.deletePlaylist(connection, id),
  );
}

/** Adds the song to the playlist, or takes it out. */
export function toggleInPlaylist(id: string, songId: string): void {
  const playlist = state.playlists.find((item) => item.id === id);
  if (!playlist) return;
  const has = playlist.songs.includes(songId);
  put({ ...playlist, songs: has ? playlist.songs.filter((item) => item !== songId) : [...playlist.songs, songId] });
}

/** Newly liked songs go on top. */
export function toggleLiked(songId: string): void {
  const now = Date.now();
  const liked = state.playlists.find((item) => item.id === LIKED) ?? {
    id: LIKED,
    name: 'Liked Songs',
    songs: [],
    createdAt: now,
    updatedAt: now,
  };
  const has = liked.songs.includes(songId);
  put({ ...liked, songs: has ? liked.songs.filter((item) => item !== songId) : [songId, ...liked.songs] });
  notify(has ? 'Removed from Liked Songs' : 'Added to Liked Songs');
}

// ---------------------------------------------------------------- recently played, notices

export function rememberPlayed(songId: string): void {
  if (state.recent[0] === songId) return;
  const recent = [songId, ...state.recent.filter((id) => id !== songId)].slice(0, MAX_RECENT);
  update({ recent });
  store(RECENT_KEY, recent);
}

let notices = 0;
export const notify = (text: string) => update({ notice: { text, id: ++notices } });

// ---------------------------------------------------------------- what the screens read

const NO_SONGS: Song[] = [];
export const useSongs = () => useLibrary((library) => library.songs ?? NO_SONGS);

export const songUrl = (song: Song) => server.songUrl(state.connection?.address ?? '', state.mediaToken, song);
export const artUrl = (song: Song) =>
  state.connection ? server.artUrl(state.connection.address, state.mediaToken, song) : undefined;

/** The last result is kept, because several screens ask for the same thing. */
function memo<A extends unknown[], R>(work: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | undefined;
  return (...args) => {
    if (!last || args.some((arg, i) => arg !== last!.args[i])) last = { args, result: work(...args) };
    return last.result;
  };
}
const songsById = memo((songs: Song[]) => new Map(songs.map((song) => [song.id, song])));
const allAlbums = memo(albums);
const allArtists = memo(artists);
const allRecent = memo((recent: string[], songs: Song[]) => recent.flatMap((id) => songsById(songs).get(id) ?? []));
const allNewest = memo((songs: Song[]) => [...songs].sort(byNewest));
const allPlaylists = memo((playlists: Playlist[], songs: Song[]) =>
  playlists
    .filter((playlist) => playlist.id !== LIKED)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((playlist) => playlistCollection(playlist, songsById(songs))),
);
const likedIds = memo((playlists: Playlist[]) => new Set(playlists.find((item) => item.id === LIKED)?.songs));

export const useSong = (id: string) => songsById(useSongs()).get(id);
export const useAlbums = () => allAlbums(useSongs());
export const useArtists = () => allArtists(useSongs());
export const useNewest = () => allNewest(useSongs());
export const useRecent = () => allRecent(useLibrary((library) => library.recent), useSongs());
/** Your playlists, last changed first, without the liked songs. */
export const usePlaylists = () => allPlaylists(useLibrary((library) => library.playlists), useSongs());
export const useLiked = (songId: string) => useLibrary((library) => likedIds(library.playlists).has(songId));

/** Null if it no longer exists. */
export function useCollection({ kind, id }: CollectionRef): Collection | null {
  const songs = useSongs();
  const playlists = useLibrary((library) => library.playlists);
  return useMemo(() => {
    if (kind === 'album') return allAlbums(songs).find((item) => item.id === id) ?? null;
    if (kind === 'artist') return allArtists(songs).find((item) => item.id === id) ?? null;
    if (kind === 'all') {
      return { kind, id, name: 'All songs', detail: '', songs: allNewest(songs) };
    }
    const playlist = playlists.find((item) => item.id === (kind === 'liked' ? LIKED : id));
    if (playlist) return playlistCollection(playlist, songsById(songs));
    return kind === 'liked' ? { kind, id: LIKED, name: 'Liked Songs', detail: '0 songs', songs: [] } : null;
  }, [kind, id, songs, playlists]);
}
