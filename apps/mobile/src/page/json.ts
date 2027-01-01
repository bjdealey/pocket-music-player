import type { ToPage } from '@pocket-music-player/shared';

/**
 * `value` as JSON that may stand in a script of the page. It holds text of music files: with every
 * `<` escaped, none of it can end a script, and U+2028 and U+2029 can't end a line of one.
 */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** The script that hands `message` to the page, which makes `hear` when it starts. */
export const hearScript = (message: ToPage) =>
  `globalThis.hear?.(${scriptJson({ v: 1, ...message })});true;`;
