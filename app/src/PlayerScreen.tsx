import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Cover } from './Cover';
import type { Repeat } from './engine';
import { PlayButton } from './PlayButton';
import { engine, usePlayer } from './player';
import type { Library } from './server';
import { colors } from './theme';

const NEXT_REPEAT: Record<Repeat, Repeat> = { off: 'all', all: 'one', one: 'off' };
const REPEAT_LABEL: Record<Repeat, string> = { off: 'Repeat is off', all: 'Repeating all songs', one: 'Repeating this song' };

export function PlayerScreen({ library, visible, onClose }: { library: Library | null; visible: boolean; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const song = usePlayer((state) => state.song);
  const error = usePlayer((state) => state.error);
  const shuffle = usePlayer((state) => state.shuffle);
  const repeat = usePlayer((state) => state.repeat);
  if (!song) return null;

  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <Pressable style={styles.close} onPress={onClose} hitSlop={12} role="button" aria-label="Close player">
            <Ionicons name="chevron-down" size={28} color={colors.muted} />
          </Pressable>

          <View style={styles.art}>
            <Cover url={library?.artUrl(song)} size={Math.min(width - 56, height * 0.42, 420)} radius={14} />
          </View>

          <View>
            <Text style={styles.title} numberOfLines={2}>{song.title}</Text>
            <Text style={styles.artist} numberOfLines={1}>
              {[song.artist || 'Unknown artist', song.album].filter(Boolean).join(' · ')}
            </Text>
            {error ? <Text style={styles.error} role="alert">{error}</Text> : null}
          </View>

          <Seek />

          <View style={styles.controls}>
            <Pressable onPress={() => engine.setShuffle(!shuffle)} hitSlop={10} role="button" aria-label={shuffle ? 'Shuffle is on' : 'Shuffle is off'}>
              <Ionicons name="shuffle" size={26} color={shuffle ? colors.accent : colors.muted} />
            </Pressable>
            <Pressable onPress={() => engine.previous()} hitSlop={10} role="button" aria-label="Previous song">
              <Ionicons name="play-skip-back" size={32} color={colors.text} />
            </Pressable>
            <PlayButton size={34} color={colors.onAccent} style={styles.play} />
            <Pressable onPress={() => engine.next()} hitSlop={10} role="button" aria-label="Next song">
              <Ionicons name="play-skip-forward" size={32} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => engine.setRepeat(NEXT_REPEAT[repeat])} hitSlop={10} role="button" aria-label={REPEAT_LABEL[repeat]}>
              <Ionicons name="repeat" size={26} color={repeat === 'off' ? colors.muted : colors.accent} />
              {repeat === 'one' ? <Text style={styles.one}>1</Text> : null}
            </Pressable>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function Seek() {
  const position = usePlayer((state) => state.position);
  const duration = usePlayer((state) => state.duration);
  // While dragging, the slider follows the finger instead of the music.
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? position;
  return (
    <View>
      <Slider
        value={shown}
        minimumValue={0}
        maximumValue={Math.max(duration, 1)}
        onValueChange={(value) => dragged !== null && setDragged(value)}
        onSlidingStart={setDragged}
        onSlidingComplete={(value) => {
          setDragged(null);
          engine.seek(value);
        }}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.line}
        thumbTintColor={colors.accent}
        accessibilityLabel="Position in song"
      />
      <View style={styles.times}>
        <Text style={styles.time}>{clock(shown)}</Text>
        <Text style={styles.time}>{clock(duration)}</Text>
      </View>
    </View>
  );
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 28, justifyContent: 'space-evenly' },
  close: { position: 'absolute', top: 16, left: 20, zIndex: 1 },
  art: { alignItems: 'center', marginTop: 40 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  artist: { color: colors.muted, fontSize: 17, marginTop: 4 },
  error: { color: colors.error, fontSize: 14, lineHeight: 20, marginTop: 8 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  time: { color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  play: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  one: { position: 'absolute', right: -6, top: -6, color: colors.accent, fontSize: 12, fontWeight: '700' },
});
