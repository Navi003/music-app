import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { Engine, type PlayerState } from './engine';
import type { Library } from './server';

let library: Library | null = null;

/** Tells the player where songs come from. Links change when the password does. */
export function setPlayerLibrary(next: Library | null): void {
  library = next;
}

export const engine = new Engine({
  createPlaylist: createAudioPlaylist,
  songUrl: (song) => library!.songUrl(song),
  artUrl: (song) => library?.artUrl(song),
});

export const usePlayer = <T,>(select: (state: PlayerState) => T): T =>
  useSyncExternalStore(engine.subscribe, () => select(engine.getState()));

setAudioModeAsync({
  playsInSilentMode: true,
  shouldPlayInBackground: true,
  // Lock screen controls need exclusive audio.
  interruptionMode: 'doNotMixPersistent',
}).catch((error) => console.warn('Could not set up background audio', error));
