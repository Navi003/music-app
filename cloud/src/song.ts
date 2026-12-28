/** What the server sends to the website for each song. The app has its own copy of this type. */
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
  /** Unix milliseconds. */
  addedAt: number;
}
