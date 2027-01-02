import { createNavigationContainerRef, StackActions, type NavigatorScreenParams } from '@react-navigation/native';
import type { CollectionRef } from './collections';

/** Each tab keeps its own history. */
export type TabStack = {
  Root: undefined;
  Collection: CollectionRef;
};
export type Tabs = {
  Home: NavigatorScreenParams<TabStack>;
  Search: NavigatorScreenParams<TabStack>;
  Library: NavigatorScreenParams<TabStack>;
};
export type SheetContent =
  | { kind: 'song'; songId: string; playlistId?: string }
  | { kind: 'addToPlaylist'; songId: string }
  | { kind: 'playlist'; playlistId: string }
  | { kind: 'newPlaylist' }
  | { kind: 'account' };
export type RootStack = {
  Main: NavigatorScreenParams<Tabs> | undefined;
  Player: undefined;
  Queue: undefined;
  Sheet: SheetContent;
  AddSongs: { playlistId: string };
  EditPlaylist: { playlistId: string };
};

export const navigation = createNavigationContainerRef<RootStack>();

export const openSheet = (content: SheetContent) => navigation.navigate('Sheet', content);

/** Puts a full screen in place of the open menu, so closing it doesn't bring the menu back. */
export const replaceSheet = (name: 'AddSongs' | 'EditPlaylist', playlistId: string) =>
  navigation.dispatch(StackActions.replace(name, { playlistId }));

/** What is open in the current tab, underneath any player or menu. */
export function currentTab() {
  const main = navigation.getRootState()?.routes.find((route) => route.name === 'Main')?.state;
  const tab = main?.routes[main.index ?? 0];
  return { name: (tab?.name ?? 'Home') as keyof Tabs, top: tab?.state?.routes[tab.state.index ?? 0] };
}

/** Opens a list of songs in the current tab, closing the player or menu above it. */
export function openCollection({ kind, id }: CollectionRef): void {
  if (!navigation.isReady()) return;
  const collection = { screen: 'Collection', params: { kind, id }, initial: false } as const;
  const inMain = { screen: currentTab().name, params: collection } as RootStack['Main'];
  if (navigation.getRootState()?.index === 0) navigation.navigate('Main', inMain!);
  else navigation.dispatch(StackActions.popTo('Main', inMain));
}
