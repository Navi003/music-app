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

export interface Library {
  songs: Song[];
  songUrl(song: Song): string;
  artUrl(song: Song): string | undefined;
}

export class WrongPassword extends Error {}

/** Accepts what people paste: with or without https://, a path or a trailing slash. */
export function cleanAddress(text: string): string | null {
  const match = /^(https?:\/\/)?([^/\s?#]+)/i.exec(text.trim());
  if (!match || !/[.:]/.test(match[2])) return null;
  return `${(match[1] ?? 'https://').toLowerCase()}${match[2].toLowerCase()}`;
}

export async function loadLibrary({ address, password }: Connection): Promise<Library> {
  const songs: Song[] = [];
  let mediaToken = '';
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const page = await getPage(`${address}/api/songs${query}`, password);
    songs.push(...page.songs);
    mediaToken = page.mediaToken;
    cursor = page.cursor;
  } while (cursor);

  return {
    songs,
    songUrl: (song) => `${address}/media/songs/${song.id}?t=${mediaToken}`,
    artUrl: (song) => (song.art ? `${address}/media/art/${song.art}?t=${mediaToken}` : undefined),
  };
}

async function getPage(
  url: string,
  password: string,
): Promise<{ songs: Song[]; mediaToken: string; cursor: string | null }> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Authorization: `Bearer ${encodeURIComponent(password)}` } });
  } catch {
    throw new Error("Can't reach your music server. Check the address and your internet connection.");
  }
  if (response.status === 401) throw new WrongPassword('Wrong password.');
  const body = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(body?.songs)) {
    throw new Error(body?.error ?? "That address answered, but it isn't your music server.");
  }
  return body;
}
