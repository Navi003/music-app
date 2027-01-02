import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { albumRef, artistRef, count, LIKED } from '../collections';
import {
  createPlaylist,
  disconnect,
  editPlaylist,
  notify,
  removePlaylist,
  toggleInPlaylist,
  toggleLiked,
  useCollection,
  useLibrary,
  useLiked,
  usePlaylists,
  useSong,
  useSongs,
} from '../library';
import { currentTab, navigation as root, openCollection, replaceSheet, type RootStack } from '../navigation';
import { engine } from '../player';
import type { Song } from '../server';
import { colors, GUTTER } from '../theme';
import { Button } from '../ui/Button';
import { CollectionCover, SongCover } from '../ui/Cover';

/** The menu that slides up for a song, a playlist or your account. */
export function SheetScreen({ route, navigation }: NativeStackScreenProps<RootStack, 'Sheet'>) {
  const content = route.params;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const slide = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(slide, { toValue: 0, duration: 220, useNativeDriver: true }).start();
  }, [slide]);
  const close = () => navigation.goBack();

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={styles.shade} onPress={close} role="button" aria-label="Close menu" />
      <Animated.View
        style={[
          styles.panel,
          { maxHeight: height * 0.85, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 320] }) }] },
        ]}
      >
        <View style={styles.grip} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 10 }} bounces={false}>
          {content.kind === 'song' ? <SongMenu songId={content.songId} playlistId={content.playlistId} close={close} /> : null}
          {content.kind === 'addToPlaylist' ? <PlaylistPicker songId={content.songId} close={close} /> : null}
          {content.kind === 'playlist' ? <PlaylistMenu id={content.playlistId} close={close} /> : null}
          {content.kind === 'newPlaylist' ? <NewPlaylist onDone={(id) => openCollection({ kind: 'playlist', id })} /> : null}
          {content.kind === 'account' ? <Account /> : null}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

function SongMenu({ songId, playlistId, close }: { songId: string; playlistId?: string; close: () => void }) {
  const song = useSong(songId);
  const liked = useLiked(songId);
  const [picking, setPicking] = useState(false);
  if (!song) return <Text style={styles.gone}>This song is no longer in your library.</Text>;
  if (picking) return <PlaylistPicker songId={songId} close={close} />;
  const then = (action: () => void, notice?: string) => () => {
    close();
    action();
    if (notice) notify(notice);
  };
  return (
    <>
      <Heading cover={<SongCover song={song} size={52} />} title={song.title} detail={[song.artist || 'Unknown artist', song.album].filter(Boolean).join(' · ')} />
      <Item icon={liked ? 'heart' : 'heart-outline'} accent={liked} text={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'} onPress={then(() => toggleLiked(songId))} />
      <Item icon="add-circle-outline" text="Add to playlist" onPress={() => setPicking(true)} />
      {playlistId ? (
        <Item icon="remove-circle-outline" text="Remove from this playlist" onPress={then(() => toggleInPlaylist(playlistId, songId), 'Removed from playlist')} />
      ) : null}
      <Item icon="play-forward-outline" text="Play next" onPress={then(() => engine.playNext(song), 'Plays next')} />
      <Item icon="list" text="Add to queue" onPress={then(() => engine.addToQueue(song), 'Added to queue')} />
      {song.artist ? <Item icon="person-outline" text="Go to artist" onPress={() => openCollection(artistRef(song))} /> : null}
      {song.album ? <Item icon="disc-outline" text="Go to album" onPress={() => openCollection(albumRef(song))} /> : null}
    </>
  );
}

function PlaylistPicker({ songId, close }: { songId: string; close: () => void }) {
  const playlists = usePlaylists();
  const raw = useLibrary((library) => library.playlists);
  const [creating, setCreating] = useState(false);
  if (creating || playlists.length === 0) {
    return (
      <NewPlaylist
        songs={[songId]}
        onDone={(_, name) => {
          close();
          notify(`Added to ${name}`);
        }}
      />
    );
  }
  return (
    <>
      <Text style={styles.title} role="heading">Add to playlist</Text>
      <Item icon="add" accent text="New playlist" onPress={() => setCreating(true)} />
      {playlists.map((playlist) => {
        const added = raw.find((item) => item.id === playlist.id)!.songs.includes(songId);
        return (
          <Pressable
            key={playlist.id}
            style={({ pressed }) => [styles.playlist, pressed && styles.pressed]}
            onPress={() => {
              toggleInPlaylist(playlist.id, songId);
              close();
              notify(added ? `Removed from ${playlist.name}` : `Added to ${playlist.name}`);
            }}
            role="checkbox"
            aria-checked={added}
            aria-label={playlist.name}
          >
            <CollectionCover collection={playlist} size={48} />
            <View style={styles.texts}>
              <Text style={styles.name} numberOfLines={1}>{playlist.name}</Text>
              <Text style={styles.detail}>{playlist.detail}</Text>
            </View>
            <Ionicons name={added ? 'checkmark-circle' : 'ellipse-outline'} size={25} color={added ? colors.accent : colors.muted} />
          </Pressable>
        );
      })}
    </>
  );
}

function NewPlaylist({ songs, onDone }: { songs?: string[]; onDone: (id: string, name: string) => void }) {
  const [name, setName] = useState('');
  const create = () => name.trim() && onDone(createPlaylist(name, songs), name.trim());
  return (
    <View style={styles.form}>
      <Text style={[styles.title, styles.formTitle]} role="heading">Name your playlist</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="For example, Road trip"
        aria-label="Playlist name"
        placeholderTextColor={colors.muted}
        maxLength={100}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={create}
      />
      <Button text="Create playlist" disabled={!name.trim()} onPress={create} />
    </View>
  );
}

function PlaylistMenu({ id, close }: { id: string; close: () => void }) {
  const playlist = useCollection({ kind: 'playlist', id });
  if (!playlist) return <Text style={styles.gone}>This playlist was deleted.</Text>;
  const { name, songs } = playlist;
  function remove() {
    // The playlist's own screen may be open underneath.
    const { top } = currentTab();
    close();
    if (top?.name === 'Collection' && (top.params as { id?: string }).id === id) root.goBack();
    removePlaylist(id);
    notify(`Deleted ${name}`);
  }
  function confirmRemove() {
    if (Platform.OS === 'web') return remove();
    Alert.alert(`Delete ${name}?`, 'The songs stay in your library.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete playlist', style: 'destructive', onPress: remove },
    ]);
  }
  return (
    <>
      <Heading cover={<CollectionCover collection={playlist} size={52} />} title={name} detail={playlist.detail} />
      <Item
        icon="add-circle-outline"
        text="Add songs"
        onPress={() => replaceSheet('AddSongs', id)}
      />
      <Item icon="create-outline" text="Rename or reorder" onPress={() => replaceSheet('EditPlaylist', id)} />
      {songs.length > 0 ? (
        <Item
          icon="list"
          text="Add to queue"
          onPress={() => {
            close();
            queueAll(songs);
            notify(`${count(songs.length, 'song')} added to queue`);
          }}
        />
      ) : null}
      <Item icon="trash-outline" danger text="Delete playlist" onPress={confirmRemove} />
    </>
  );
}

function queueAll(songs: Song[]): void {
  for (const song of songs) engine.addToQueue(song);
}

function Account() {
  const address = useLibrary((library) => library.connection?.address ?? '');
  const songs = useSongs();
  function signOut() {
    engine.stop();
    void disconnect();
  }
  function confirmSignOut() {
    if (Platform.OS === 'web') return signOut();
    Alert.alert('Sign out?', 'Your songs and playlists stay in your cloud storage.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  }
  const gigabytes = songs.reduce((sum, song) => sum + song.size, 0) / 1e9;
  const size = gigabytes < 1 ? `${Math.ceil(gigabytes * 1000)} MB` : `${gigabytes.toFixed(1)} GB`;
  return (
    <>
      <Text style={styles.title} role="heading">Your music server</Text>
      <Text style={styles.about}>{address.replace('https://', '')}</Text>
      <Text style={styles.about}>{`${count(songs.length, 'song')}, ${size} in your cloud storage`}</Text>
      <Item icon="log-out-outline" danger text="Sign out" onPress={confirmSignOut} />
    </>
  );
}

const Heading = ({ cover, title, detail }: { cover: ReactNode; title: string; detail: string }) => (
  <View style={styles.heading}>
    {cover}
    <View style={styles.texts}>
      <Text style={styles.name} numberOfLines={1}>{title}</Text>
      <Text style={styles.detail} numberOfLines={1}>{detail}</Text>
    </View>
  </View>
);

interface ItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  onPress: () => void;
  accent?: boolean;
  danger?: boolean;
}

const Item = ({ icon, text, onPress, accent, danger }: ItemProps) => (
  <Pressable style={({ pressed }) => [styles.item, pressed && styles.pressed]} onPress={onPress} role="button">
    <Ionicons name={icon} size={24} color={danger ? colors.error : accent ? colors.accent : colors.text} />
    <Text style={[styles.itemText, danger && styles.danger]}>{text}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  panel: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  grip: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.line, marginVertical: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: GUTTER, paddingBottom: 14, marginBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  texts: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 14 },
  title: { color: colors.text, fontSize: 19, fontWeight: '800', paddingHorizontal: GUTTER, paddingVertical: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingHorizontal: GUTTER },
  itemText: { color: colors.text, fontSize: 16, fontWeight: '500' },
  danger: { color: colors.error },
  pressed: { backgroundColor: colors.raised },
  playlist: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: GUTTER, paddingVertical: 7 },
  form: { paddingHorizontal: GUTTER, paddingBottom: 12, gap: 16 },
  formTitle: { paddingHorizontal: 0, textAlign: 'center' },
  input: { color: colors.text, fontSize: 20, fontWeight: '600', textAlign: 'center', borderBottomWidth: 1, borderBottomColor: colors.muted, paddingVertical: 10 },
  about: { color: colors.muted, fontSize: 15, lineHeight: 22, paddingHorizontal: GUTTER },
  gone: { color: colors.muted, fontSize: 16, padding: GUTTER },
});
