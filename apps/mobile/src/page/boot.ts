// The page's text, and what the app puts into it before it starts (spec/interfaces.md, "The page").
import type { FromApp } from '@pocket-music-player/shared';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import playerPage from '../../assets/player.html';
import { scriptJson } from './json';
import { LIGHTER, TELLS } from './preview';

let reading: Promise<string> | undefined;

/** The text of assets/player.html. It is read once, and again only after a read that failed. */
export function readPage(): Promise<string> {
  reading ??= read().catch((error: unknown) => {
    // Passed on to the caller, which reports it (Player.tsx).
    reading = undefined;
    throw error;
  });
  return reading;
}

async function read() {
  const asset = await Asset.fromModule(playerPage).downloadAsync();
  // localUri is the file on the phone, which downloadAsync has set. Its type also allows none.
  return new File(asset.localUri ?? asset.uri).text();
}

/** Whether this is a preview build, which GitHub makes for the smoke flows. */
export const isPreview = (): boolean => process.env.EXPO_PUBLIC_ENVIRONMENT === 'preview';

/** Whether this is a preview build on Android, which GitHub's emulator runs: it draws with less. */
export const drawsLightly = (): boolean => isPreview() && Platform.OS === 'android';

/** The page as this build has it: as it was built, in all but a preview build (preview.ts). */
function forThisBuild(page: string): string {
  if (!isPreview()) return page;
  const changes = drawsLightly() ? [...TELLS, ...LIGHTER] : TELLS;
  // From a function: in a replace pattern, a $ would be read.
  return changes.reduce((text, [from, to]) => text.replace(from, () => to), page);
}

/**
 * The page with `fromApp` in a block of data before its first script. No browser runs such a block,
 * so the content policy needs no hash for it.
 */
export function withData(page: string, fromApp: FromApp): string {
  const json = scriptJson(fromApp);
  const block = `<script type="application/json" id="from-app">${json}</script>\n`;
  // From a function: in a replace pattern, the $ in a song's name would be read.
  // Changed before the block is in, so that nothing in the app's data is taken for the code.
  return forThisBuild(page).replace('<script', (first) => block + first);
}
