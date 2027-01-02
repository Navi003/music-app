import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { Engine, type PlayerState } from './engine';
import { artUrl, rememberPlayed, songUrl } from './library';

export const engine = new Engine({ createPlaylist: createAudioPlaylist, songUrl, artUrl });

export const usePlayer = <T,>(select: (state: PlayerState) => T): T =>
  useSyncExternalStore(engine.subscribe, () => select(engine.getState()));

let lastPlayed = '';
engine.subscribe(() => {
  const { song, playing, buffering } = engine.getState();
  // Skipped songs never get this far.
  if (!song || !playing || buffering || song.id === lastPlayed) return;
  lastPlayed = song.id;
  rememberPlayed(song.id);
});

setAudioModeAsync({
  playsInSilentMode: true,
  shouldPlayInBackground: true,
  // Lock screen controls need exclusive audio.
  interruptionMode: 'doNotMixPersistent',
}).catch((error) => console.warn('Could not set up background audio', error));
