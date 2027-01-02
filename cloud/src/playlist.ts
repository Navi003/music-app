/** What the server keeps for each playlist. The app has its own copy of this type. */
export interface Playlist {
  /** "liked" is the list of liked songs. */
  id: string;
  name: string;
  /** Song ids, in playing order. They can name songs that were deleted since. */
  songs: string[];
  /** Unix milliseconds. */
  createdAt: number;
  updatedAt: number;
}
