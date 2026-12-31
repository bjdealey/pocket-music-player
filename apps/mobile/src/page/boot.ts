// The page's text, and what the app puts into it before it starts (spec/interfaces.md, "The page").
import type { FromApp } from '@pocket-music-player/shared';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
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

/**
 * The page with `fromApp` in a block of data before its first script. No browser runs such a block,
 * so the content policy needs no hash for it.
 */
export function withData(page: string, fromApp: FromApp): string {
  const json = scriptJson(fromApp);
  const block = `<script type="application/json" id="from-app">${json}</script>\n`;
  // From a function: in a replace pattern, the $ in a song's name would be read.
  return page.replace('<script', (first) => block + first);
}
