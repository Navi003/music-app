// Only for previewing the app in a browser, where there is no Keychain. Forgets on reload.
import type { Connection } from './server';

let saved: Connection | null = null;
export const readConnection = async () => saved;
export const saveConnection = async (connection: Connection) => void (saved = connection);
export const forgetConnection = async () => void (saved = null);
