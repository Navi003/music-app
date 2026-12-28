// The play queue. Android and iOS play the songs themselves (expo-audio's AudioPlaylist), which is
// what lets music continue on the lock screen. This class decides which songs they get.
//
// Only the next few songs are handed over at a time, because iOS prepares every song in the list
// and a library can hold thousands.
import type { AudioPlaylist, AudioPlaylistOptions, AudioPlaylistStatus } from 'expo-audio';
import type { Song } from './server';

export type Repeat = 'off' | 'all' | 'one';

export interface PlayerState {
  song: Song | null;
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
  private loaded: Song[] = [];
  private index = 0;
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

  /** Plays `song`, then the rest of `songs`. */
  play(songs: Song[], song: Song): void {
    this.source = songs;
    this.start(song);
  }

  playShuffled(songs: Song[]): void {
    if (songs.length === 0) return;
    this.update({ shuffle: true });
    this.play(songs, songs[Math.floor(this.random() * songs.length)]);
  }

  toggle(): void {
    const { song } = this.state;
    if (!this.playlist || !song) return;
    if (this.state.playing) {
      this.update({ playing: false });
      this.playlist.pause();
    } else if (this.finished || this.state.error) {
      this.start(this.finished ? this.order[0] : song);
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
    if (this.index === 0 || this.state.position > RESTART_AFTER_SECONDS) this.seek(0);
    else this.goTo(this.index - 1);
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
    this.update({ song: null, playing: false, buffering: false, position: 0, duration: 0, error: '' });
  }

  // -------------------------------------------------------------- queue

  private start(song: Song): void {
    this.release();
    this.arrange(song);
    this.loaded = [song];
    this.index = 0;
    this.finished = false;
    while (this.loaded.length <= SONGS_AHEAD) {
      const next = this.takeNext();
      if (!next) break;
      this.loaded.push(next);
    }

    const playlist = this.options.createPlaylist({
      sources: this.loaded.map((item) => ({ uri: this.options.songUrl(item) })),
      loop: this.state.repeat === 'one' ? 'single' : 'none',
      updateInterval: 500,
    });
    this.playlist = playlist;
    this.subscriptions = [
      playlist.addListener('playlistStatusUpdate', (status) => this.onStatus(status)),
      playlist.addListener('trackChanged', ({ currentIndex }) => this.onTrack(currentIndex)),
    ];
    this.update({ song, playing: true, buffering: true, position: 0, duration: song.duration, error: '' });
    playlist.setActiveForLockScreen(true, this.lockScreenInfo(song), { showNextTrack: true, showPreviousTrack: true });
    playlist.play();
    this.watchLoading();
  }

  /** Sets `order` and puts `cursor` right after `song`. */
  private arrange(song: Song): void {
    if (this.state.shuffle) {
      this.order = [song, ...this.shuffled(this.source.filter((item) => item !== song))];
      this.cursor = 1;
    } else {
      this.order = this.source;
      this.cursor = this.order.indexOf(song) + 1;
    }
  }

  private takeNext(): Song | undefined {
    if (this.cursor >= this.order.length && this.state.repeat === 'all') this.cursor = 0;
    return this.order[this.cursor++];
  }

  /** Replaces the upcoming songs without interrupting the current one. */
  private reorder(): void {
    const { playlist } = this;
    if (!playlist || this.finished) return;
    for (let i = this.loaded.length - 1; i > this.index; i--) playlist.remove(i);
    this.loaded.length = this.index + 1;
    this.arrange(this.loaded[this.index]);
    this.topUp();
  }

  private topUp(): void {
    while (this.playlist && this.loaded.length - this.index <= SONGS_AHEAD) {
      const next = this.takeNext();
      if (!next) return;
      this.loaded.push(next);
      this.playlist.add({ uri: this.options.songUrl(next) });
    }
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
    const song = this.loaded[index];
    if (!song || (index === this.index && song === this.state.song)) return;
    this.index = index;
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
