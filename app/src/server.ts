// Talks to the server in ../cloud.

/** Keep in step with cloud/src/song.ts. */
export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  /** Seconds, 0 when unknown. */
  duration: number;
  /** Cover image id, or "" */
  art: string;
  size: number;
  addedAt: number;
}

export interface Connection {
  /** For example https://music-app.example.workers.dev */
  address: string;
  password: string;
}

/** Keep in step with cloud/src/playlist.ts. */
export interface Playlist {
  /** "liked" is the list of liked songs. */
  id: string;
  name: string;
  /** Song ids, in playing order. They can name songs that were deleted since. */
  songs: string[];
  createdAt: number;
  updatedAt: number;
}

export class WrongPassword extends Error {}
export class ServerError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Accepts what people paste: with or without https://, a path or a trailing slash. */
export function cleanAddress(text: string): string | null {
  const match = /^(https?:\/\/)?([^/\s?#]+)/i.exec(text.trim());
  if (!match || !/[.:]/.test(match[2])) return null;
  return `${(match[1] ?? 'https://').toLowerCase()}${match[2].toLowerCase()}`;
}

/** Links carry a token made from the password, because players can't send the password itself. */
export const songUrl = (address: string, token: string, song: Song) => `${address}/media/songs/${song.id}?t=${token}`;
export const artUrl = (address: string, token: string, song: Song) =>
  song.art ? `${address}/media/art/${song.art}?t=${token}` : undefined;

export async function loadSongs(connection: Connection): Promise<{ songs: Song[]; mediaToken: string }> {
  const songs: Song[] = [];
  let mediaToken = '';
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const page = await call(connection, `songs${query}`);
    if (!Array.isArray(page?.songs)) throw new Error("That address answered, but it isn't your music server.");
    songs.push(...page.songs);
    mediaToken = page.mediaToken;
    cursor = page.cursor;
  } while (cursor);
  return { songs, mediaToken };
}

export async function loadPlaylists(connection: Connection): Promise<Playlist[]> {
  try {
    return (await call(connection, 'playlists')).playlists;
  } catch (problem) {
    // A server from before playlists existed.
    if (problem instanceof ServerError && problem.status === 404) return [];
    throw problem;
  }
}

export const savePlaylist = (connection: Connection, { id, name, songs }: Playlist): Promise<Playlist> =>
  call(connection, `playlists/${id}`, 'PUT', { name, songs });

export const deletePlaylist = (connection: Connection, id: string): Promise<void> =>
  call(connection, `playlists/${id}`, 'DELETE');

async function call({ address, password }: Connection, path: string, method = 'GET', body?: object): Promise<any> {
  let response: Response;
  try {
    response = await fetch(`${address}/api/${path}`, {
      method,
      headers: { Authorization: `Bearer ${encodeURIComponent(password)}` },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach your music server. Check the address and your internet connection.");
  }
  if (response.status === 401) throw new WrongPassword('Wrong password.');
  if (response.status === 204) return undefined;
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) {
    throw new ServerError(response.status, answer?.error ?? "That address answered, but it isn't your music server.");
  }
  return answer;
}
