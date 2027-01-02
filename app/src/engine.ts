// The play queue. Android and iOS play the songs themselves (expo-audio's AudioPlaylist), which is
// what lets music continue on the lock screen. This class decides which songs they get.
//
// Only the next few songs are handed over at a time, because iOS prepares every song in the list
// and a library can hold thousands.
import type { AudioPlaylist, AudioPlaylistOptions, AudioPlaylistStatus } from 'expo-audio';
import type { Song } from './server';

export type Repeat = 'off' | 'all' | 'one';

export interface QueueItem {
  song: Song;
  /** Added to the queue by hand, so it plays before the rest and survives shuffling. */
  queued: boolean;
}

export interface PlayerState {
  song: Song | null;
  /** Where the music was started, such as a playlist's name. */
  from: string;
  /** What plays after this song, as far as it has been worked out. */
  upcoming: QueueItem[];
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  shuffle: boolean;
  repeat: Repeat;
  error: string;
}

export interface EngineOptions {
  createPlaylist(options: AudioPlaylistOptions): AudioPlaylist;
  songUrl(song: Song): string;
  artUrl(song: Song): string | undefined;
  random?: () => number;
}

export const SONGS_AHEAD = 30;
/** Pressing "previous" later than this restarts the song instead. */
const RESTART_AFTER_SECONDS = 3;
const LOADING_TIMEOUT_MS = 25_000;

export class Engine {
  state: PlayerState = {
    song: null,
    from: '',
    upcoming: [],
    playing: false,
    buffering: false,
    position: 0,
    duration: 0,
    shuffle: false,
    repeat: 'off',
    error: '',
  };

  private readonly options: EngineOptions;
  private playlist: AudioPlaylist | null = null;
  private subscriptions: { remove(): void }[] = [];
  /** The songs handed to the phone, in the same order as in `playlist`. */
  private loaded: QueueItem[] = [];
  private index = 0;
  /** The last song that came from `source`. Playback goes on from there after queued songs. */
  private anchor: Song | null = null;
  /** The songs as the person saw them when they pressed play. */
  private source: Song[] = [];
  /** `source`, shuffled if shuffle is on. */
  private order: Song[] = [];
  /** Where in `order` the next song to hand over is. */
  private cursor = 0;
  private finished = false;
  private loadingTimer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  constructor(options: EngineOptions) {
    this.options = options;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getState = (): PlayerState => this.state;

  /** Plays `song`, then the rest of `songs`. Songs queued by hand stay next in line. */
  play(songs: Song[], song: Song, from = ''): void {
    this.source = songs;
    this.update({ from });
    this.start({ song, queued: false });
  }

  playShuffled(songs: Song[], from = ''): void {
    if (songs.length === 0) return;
    this.update({ shuffle: true });
    this.play(songs, songs[Math.floor(this.random() * songs.length)], from);
  }

  /** Plays `song` right after the current one. */
  playNext(song: Song): void {
    this.enqueue(song, 0);
  }

  /** Plays `song` after the current one and everything else queued by hand. */
  addToQueue(song: Song): void {
    this.enqueue(song, this.queuedByHand().length);
  }

  /** `position` counts from the next song, as in `state.upcoming`. */
  removeUpcoming(position: number): void {
    const upcoming = this.state.upcoming.filter((_, i) => i !== position);
    this.replaceUpcoming(upcoming);
    this.topUp();
  }

  clearQueue(): void {
    this.replaceUpcoming(this.state.upcoming.filter((item) => !item.queued));
    this.topUp();
  }

  skipToUpcoming(position: number): void {
    if (position < this.state.upcoming.length) this.goTo(this.index + 1 + position);
  }

  toggle(): void {
    const { song } = this.state;
    if (!this.playlist || !song) return;
    if (this.state.playing) {
      this.update({ playing: false });
      this.playlist.pause();
    } else if (this.finished || this.state.error) {
      this.start(this.finished && this.order[0] ? { song: this.order[0], queued: false } : this.loaded[this.index]);
    } else {
      this.update({ playing: true });
      this.playlist.play();
    }
    this.watchLoading();
  }

  next(): void {
    if (this.index + 1 < this.loaded.length) this.goTo(this.index + 1);
  }

  previous(): void {
    if (this.state.position > RESTART_AFTER_SECONDS) return this.seek(0);
    if (this.index > 0) return this.goTo(this.index - 1);
    // Started in the middle of a list: the songs before it were never handed over.
    const current = this.loaded[0];
    const earlier = current && !current.queued ? this.order[this.order.indexOf(current.song) - 1] : undefined;
    if (earlier) this.start({ song: earlier, queued: false });
    else this.seek(0);
  }

  seek(seconds: number): void {
    this.update({ position: seconds });
    void this.playlist?.seekTo(seconds);
  }

  setShuffle(shuffle: boolean): void {
    this.update({ shuffle });
    this.reorder();
  }

  setRepeat(repeat: Repeat): void {
    this.update({ repeat });
    if (this.playlist) this.playlist.loop = repeat === 'one' ? 'single' : 'none';
    this.reorder();
  }

  stop(): void {
    this.release();
    this.loaded = [];
    this.source = [];
    this.order = [];
    this.index = 0;
    this.anchor = null;
    this.update({ song: null, from: '', upcoming: [], playing: false, buffering: false, position: 0, duration: 0, error: '' });
  }

  // -------------------------------------------------------------- queue

  private start(item: QueueItem): void {
    const { song } = item;
    const queued = this.queuedByHand();
    this.release();
    if (!item.queued) this.anchor = song;
    this.arrange();
    this.loaded = [item, ...queued];
    this.index = 0;
    this.finished = false;
    while (this.loaded.length <= SONGS_AHEAD) {
      const next = this.takeNext();
      if (!next) break;
      this.loaded.push({ song: next, queued: false });
    }

    const playlist = this.options.createPlaylist({
      sources: this.loaded.map((entry) => ({ uri: this.options.songUrl(entry.song) })),
      loop: this.state.repeat === 'one' ? 'single' : 'none',
      updateInterval: 500,
    });
    this.playlist = playlist;
    this.subscriptions = [
      playlist.addListener('playlistStatusUpdate', (status) => this.onStatus(status)),
      playlist.addListener('trackChanged', ({ currentIndex }) => this.onTrack(currentIndex)),
    ];
    this.update({ song, upcoming: this.loaded.slice(1), playing: true, buffering: true, position: 0, duration: song.duration, error: '' });
    playlist.setActiveForLockScreen(true, this.lockScreenInfo(song), { showNextTrack: true, showPreviousTrack: true });
    playlist.play();
    this.watchLoading();
  }

  /** Sets `order` and puts `cursor` right after the last song that came from it. */
  private arrange(): void {
    const { anchor } = this;
    if (this.state.shuffle && anchor) {
      this.order = [anchor, ...this.shuffled(this.source.filter((song) => song !== anchor))];
      this.cursor = 1;
    } else {
      this.order = this.source;
      this.cursor = anchor ? this.order.indexOf(anchor) + 1 : 0;
    }
  }

  private takeNext(): Song | undefined {
    if (this.cursor >= this.order.length && this.state.repeat === 'all') this.cursor = 0;
    return this.order[this.cursor++];
  }

  /** Works out the upcoming songs again without interrupting the current one. */
  private reorder(): void {
    if (!this.playlist || this.finished) return;
    this.replaceUpcoming(this.queuedByHand());
    this.arrange();
    this.topUp();
  }

  private enqueue(song: Song, position: number): void {
    if (!this.playlist || this.finished) {
      this.play([song], song);
      return;
    }
    const upcoming = [...this.state.upcoming];
    upcoming.splice(position, 0, { song, queued: true });
    this.replaceUpcoming(upcoming);
  }

  private queuedByHand(): QueueItem[] {
    return this.loaded.slice(this.index + 1).filter((item) => item.queued);
  }

  /**
   * Takes songs off the end and adds the new ones there. The phone's own "insert" would restart
   * the current song on iOS.
   */
  private replaceUpcoming(upcoming: QueueItem[]): void {
    const { playlist } = this;
    if (!playlist) return;
    const first = this.index + 1;
    let same = 0;
    while (same < upcoming.length && this.loaded[first + same]?.song === upcoming[same].song) same++;
    for (let i = this.loaded.length - 1; i >= first + same; i--) playlist.remove(i);
    for (const { song } of upcoming.slice(same)) playlist.add({ uri: this.options.songUrl(song) });
    this.loaded = [...this.loaded.slice(0, first), ...upcoming];
    this.update({ upcoming });
  }

  private topUp(): void {
    if (!this.playlist) return;
    while (this.loaded.length - this.index <= SONGS_AHEAD) {
      const next = this.takeNext();
      if (!next) break;
      this.loaded.push({ song: next, queued: false });
      this.playlist.add({ uri: this.options.songUrl(next) });
    }
    this.update({ upcoming: this.loaded.slice(this.index + 1) });
  }

  private goTo(index: number): void {
    if (!this.playlist) return;
    this.finished = false;
    this.playlist.skipTo(index);
    this.onTrack(index);
    // iOS doesn't carry on by itself if the previous song was still loading.
    if (this.state.playing) this.playlist.play();
  }

  private release(): void {
    clearTimeout(this.loadingTimer);
    for (const subscription of this.subscriptions) subscription.remove();
    this.subscriptions = [];
    // destroy() alone doesn't stop the sound on iOS.
    this.playlist?.pause();
    this.playlist?.destroy();
    this.playlist = null;
  }

  // -------------------------------------------------------------- events from the phone

  private onTrack(index: number): void {
    const song = this.loaded[index]?.song;
    if (!song || (index === this.index && song === this.state.song)) return;
    this.index = index;
    this.anchor = this.loaded.slice(0, index + 1).findLast((item) => !item.queued)?.song ?? this.anchor;
    this.update({ song, position: 0, duration: song.duration, buffering: true, error: '' });
    this.playlist?.updateLockScreenMetadata(this.lockScreenInfo(song));
    this.topUp();
    this.watchLoading();
  }

  private onStatus(status: AudioPlaylistStatus & { error?: unknown }): void {
    if (status.currentIndex !== this.index) this.onTrack(status.currentIndex);
    if (status.error) {
      this.fail();
      return;
    }
    if (status.didJustFinish && this.index === this.loaded.length - 1 && this.state.repeat !== 'one') {
      this.finished = true;
      this.update({ playing: false, buffering: false, position: 0 });
      return;
    }
    // While a song loads the phone reports "not playing", although it will play as soon as it can.
    const settled = status.playing || (status.isLoaded && !status.isBuffering);
    this.update({
      playing: this.finished ? false : settled ? status.playing : this.state.playing,
      buffering: !this.finished && !settled,
      position: this.finished ? 0 : status.currentTime,
      duration: status.duration || this.state.duration,
    });
    this.watchLoading();
  }

  /** iOS never reports a song that can't load, so give up after a while. */
  private watchLoading(): void {
    if (!this.state.playing || !this.state.buffering) {
      clearTimeout(this.loadingTimer);
      this.loadingTimer = undefined;
    } else {
      this.loadingTimer ??= setTimeout(() => this.fail(), LOADING_TIMEOUT_MS);
    }
  }

  private fail(): void {
    clearTimeout(this.loadingTimer);
    this.loadingTimer = undefined;
    this.playlist?.pause();
    this.update({
      playing: false,
      buffering: false,
      error: "This song couldn't be loaded. Check your internet connection, then press play to try again.",
    });
  }

  // -------------------------------------------------------------- helpers

  private lockScreenInfo(song: Song) {
    return {
      title: song.title,
      artist: song.artist || undefined,
      albumTitle: song.album || undefined,
      artworkUrl: this.options.artUrl(song),
    };
  }

  private random(): number {
    return (this.options.random ?? Math.random)();
  }

  private shuffled(songs: Song[]): Song[] {
    const result = [...songs];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  private update(changes: Partial<PlayerState>): void {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }
}
