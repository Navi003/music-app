import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { engine, usePlayer } from '../player';

export function PlayButton({ size, color, style }: { size: number; color: string; style?: StyleProp<ViewStyle> }) {
  const playing = usePlayer((state) => state.playing);
  const buffering = usePlayer((state) => state.playing && state.buffering);
  return (
    <Pressable style={style} onPress={() => engine.toggle()} hitSlop={10} role="button" aria-label={playing ? 'Pause' : 'Play'}>
      {buffering ? (
        <ActivityIndicator color={color} style={{ width: size, height: size }} />
      ) : (
        <Ionicons name={playing ? 'pause' : 'play'} size={size} color={color} />
      )}
    </Pressable>
  );
}
