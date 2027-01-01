// The page's text, and what the app puts into it before it starts (spec/interfaces.md, "The page").
import type { FromApp } from '@pocket-music-player/shared';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import playerPage from '../../assets/player.html';
import { scriptJson } from './json';

let reading: Promise<string> | undefined;

/** The text of assets/player.html. It is read once, and again only after a read that failed. */
export function readPage(): Promise<string> {
  reading ??= read().catch((error: unknown) => {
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

// What a preview build on Android draws with less, and what it draws instead: a canvas of one pixel
// for each CSS pixel, without antialiasing. GitHub's emulator has no graphics chip, and drew the full
// canvas so slowly that the app stopped answering. Neither text is in a script that the content
// policy knows by its hash. Each is in the built page once (boot.test.ts).
const LIGHTER = [
  ["getContext('webgl', { antialias: true })", "getContext('webgl', { antialias: false })"],
  ['Math.round(size * devicePixelRatio * finer)', 'Math.round(size)'],
] as const;

/** Whether this is a preview build on Android, which GitHub's emulator runs: it draws with less. */
export const drawsLightly = (): boolean =>
  process.env.EXPO_PUBLIC_ENVIRONMENT === 'preview' && Platform.OS === 'android';

/** The page as this build draws it: as it was built, in all but a preview build on Android. */
function forThisBuild(page: string): string {
  if (!drawsLightly()) return page;
  return LIGHTER.reduce((text, [full, light]) => text.replace(full, light), page);
}

/**
 * The page with `fromApp` in a block of data before its first script. No browser runs such a block,
 * so the content policy needs no hash for it.
 */
export function withData(page: string, fromApp: FromApp): string {
  const json = scriptJson(fromApp);
  const block = `<script type="application/json" id="from-app">${json}</script>\n`;
  // From a function: in a replace pattern, the $ in a song's name would be read.
  // Made lighter before the block is in, so that nothing in the app's data is taken for the code.
  return forThisBuild(page).replace('<script', (first) => block + first);
}
