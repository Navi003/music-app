import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, PanResponder, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { moved, playlistCollection } from '../collections';
import { editPlaylist, getLibrary } from '../library';
import type { RootStack } from '../navigation';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { SongCover } from '../ui/Cover';
import { IconButton } from '../ui/IconButton';
import { ModalHeader } from './ModalHeader';
import { TextButton } from './TextButton';

const ROW_HEIGHT = 62;
/** Dragging this close to the edge of the list scrolls it. */
const EDGE = 70;

interface Drag {
  from: number;
  to: number;
  /** How far the song has been moved down, in points. */
  offset: number;
}

/** Rename a playlist, and drag its songs into another order. Nothing changes until Save. */
export function EditPlaylistScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'EditPlaylist'>) {
  const insets = useSafeAreaInsets();
  const { playlistId } = route.params;
  const [original] = useState(() => getLibrary().playlists.find((item) => item.id === playlistId));
  const [name, setName] = useState(original?.name ?? '');
  const [songs, setSongs] = useState<Song[]>(() =>
    original ? playlistCollection(original, new Map(getLibrary().songs?.map((song) => [song.id, song]))).songs : [],
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const frame = useRef<ComponentRef<typeof View>>(null);
  const view = useRef({ top: 0, height: 0, scrolled: 0 });

  function save() {
    editPlaylist(playlistId, { name: name.trim(), songs: songs.map((song) => song.id) });
    navigation.goBack();
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ModalHeader
        fullScreen
        title="Edit playlist"
        left={<TextButton quiet text="Cancel" onPress={() => navigation.goBack()} />}
        right={<TextButton text="Save" disabled={!name.trim()} onPress={save} />}
      />
      <TextInput
        style={styles.name}
        value={name}
        onChangeText={setName}
        placeholder="Playlist name"
        aria-label="Playlist name"
        placeholderTextColor={colors.muted}
        maxLength={100}
        returnKeyType="done"
      />
      <View
        ref={frame}
        style={styles.list}
        onLayout={() => frame.current?.measureInWindow((_x, y, _width, height) => Object.assign(view.current, { top: y, height }))}
      >
        <ScrollView
          ref={list}
          scrollEnabled={!drag}
          onScroll={(event) => (view.current.scrolled = event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          {songs.map((song, index) => (
            <View key={song.id} style={[styles.row, rowStyle(index, drag)]}>
              <IconButton icon="remove-circle" label={`Remove ${song.title}`} size={23} color={colors.error} onPress={() => setSongs(songs.filter((item) => item !== song))} />
              <SongCover song={song} size={44} />
              <View style={styles.text}>
                <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
                <Text style={styles.artist} numberOfLines={1}>{song.artist || 'Unknown artist'}</Text>
              </View>
              <Handle
                title={song.title}
                index={index}
                length={songs.length}
                view={view.current}
                scrollTo={(y) => list.current?.scrollTo({ y, animated: false })}
                onDrag={setDrag}
                onDrop={(from, to) => {
                  setDrag(null);
                  if (from !== to) setSongs((current) => moved(current, from, to));
                }}
              />
            </View>
          ))}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/** The dragged song follows the finger and the songs it passes make room. */
function rowStyle(index: number, drag: Drag | null) {
  if (!drag) return null;
  if (index === drag.from) return [styles.dragged, { transform: [{ translateY: drag.offset }] }];
  if (index > drag.from && index <= drag.to) return { transform: [{ translateY: -ROW_HEIGHT }] };
  if (index < drag.from && index >= drag.to) return { transform: [{ translateY: ROW_HEIGHT }] };
  return null;
}

interface HandleProps {
  title: string;
  index: number;
  length: number;
  view: { top: number; height: number; scrolled: number };
  scrollTo: (y: number) => void;
  onDrag: (drag: Drag) => void;
  onDrop: (from: number, to: number) => void;
}

function Handle(props: HandleProps) {
  const latest = useRef(props);
  latest.current = props;
  const [responder] = useState(() => {
    let startScroll = 0;
    let moved = 0;
    let finger = 0;
    let to = 0;
    let timer: ReturnType<typeof setInterval> | undefined;

    function show() {
      const { index, length, view, onDrag } = latest.current;
      const wanted = moved + view.scrolled - startScroll;
      const offset = Math.min((length - 1 - index) * ROW_HEIGHT, Math.max(-index * ROW_HEIGHT, wanted));
      to = index + Math.round(offset / ROW_HEIGHT);
      onDrag({ from: index, to, offset });
    }
    function scrollAtEdge() {
      const { view, length, scrollTo } = latest.current;
      const above = view.top + EDGE - finger;
      const below = finger - (view.top + view.height - EDGE);
      const speed = Math.min(14, Math.max(above, below) / 4);
      const most = Math.max(0, length * ROW_HEIGHT - view.height + EDGE);
      const next = Math.min(most, Math.max(0, view.scrolled + (above > 0 ? -speed : below > 0 ? speed : 0)));
      if (next === view.scrolled) return;
      view.scrolled = next;
      scrollTo(next);
      show();
    }
    function end() {
      clearInterval(timer);
      latest.current.onDrop(latest.current.index, to);
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        startScroll = latest.current.view.scrolled;
        moved = 0;
        finger = event.nativeEvent.pageY;
        show();
        timer = setInterval(scrollAtEdge, 16);
      },
      onPanResponderMove: (_, { dy, moveY }) => {
        moved = dy;
        finger = moveY;
        show();
      },
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  });

  const { title, index, length, onDrop } = props;
  return (
    <View
      {...responder.panHandlers}
      style={styles.handle}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Move ${title}`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        const to = nativeEvent.actionName === 'increment' ? index - 1 : index + 1;
        if (to >= 0 && to < length) onDrop(index, to);
      }}
    >
      <Ionicons name="reorder-three" size={28} color={colors.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  name: { color: colors.text, fontSize: 24, fontWeight: '800', marginHorizontal: GUTTER, paddingVertical: 12, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  list: { flex: 1, overflow: 'hidden' },
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: GUTTER - 12, backgroundColor: colors.background },
  dragged: { zIndex: 1, backgroundColor: colors.raised, borderRadius: 10, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, elevation: 8 },
  text: { flex: 1, minWidth: 0, gap: 3, marginLeft: 4 },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  artist: { color: colors.muted, fontSize: 14 },
  handle: { width: 48, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', touchAction: 'none' } as object,
});
