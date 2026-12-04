import { join } from 'node:path';

export const APP_NAME = 'OpenSonicX';
/** Same as `build.appId` in package.json; never change it (updates and file associations depend on it). */
export const APP_ID = 'io.github.fgbona.pocketmastereditor';

/**
 * userData (localStorage, IndexedDB: preset backups, settings, API key) lives in the folder of the
 * app's ORIGINAL name, "Pocket Master Editor" (1.0.0 and later). Electron would derive
 * <appData>/OpenSonicX from the product name, which would orphan that data, so main pins this path
 * before the app is ready. Paths: ~/Library/Application Support/Pocket Master Editor (macOS),
 * %APPDATA%\Pocket Master Editor (Windows), ~/.config/Pocket Master Editor (Linux).
 */
export const LEGACY_USER_DATA_NAME = 'Pocket Master Editor';

export function userDataDir(appData: string): string {
  return join(appData, LEGACY_USER_DATA_NAME);
}
