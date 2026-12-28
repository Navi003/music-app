// Keeps the address and password in the iPhone Keychain or Android Keystore.
import * as SecureStore from 'expo-secure-store';
import type { Connection } from './server';

const KEY = 'connection';

export async function readConnection(): Promise<Connection | null> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(KEY)) ?? 'null');
  } catch {
    return null;
  }
}
export const saveConnection = (connection: Connection) => SecureStore.setItemAsync(KEY, JSON.stringify(connection));
export const forgetConnection = () => SecureStore.deleteItemAsync(KEY);
