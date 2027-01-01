// What the app tells Sentry about itself (spec/interfaces.md#sentry). Only words from the lists
// here and counts: no name, no path and no message, which a text from outside could hold. So every
// caught error about files, tags and sound is reported with reportProblem, never sent as it is.
import type { FromPage } from '@pocket-music-player/shared';
import * as Sentry from '@sentry/react-native';

const problemCodes = [
  'read-failed',
  'write-failed',
  'delete-failed',
  'tags-unreadable',
  'cover-failed',
  'sound-failed',
  'song-unplayable',
  'haptics-failed',
  'permission-failed',
  'battery-failed',
  'motion-failed',
  'awake-failed',
  'add-failed',
  'accessibility-failed',
  'settings-unreadable',
] as const;
/** Songs, covers, and what is stored. */
const fileKinds = ['mp3', 'm4a', 'flac', 'wav', 'jpg', 'json', 'other'] as const;
/** The page's own reasons, and the app's: a page was `lost`, or the app `gave-up` on the next too. */
type PageFailure = Extract<FromPage, { type: 'failed' }>['reason'] | 'lost' | 'gave-up';
const pageFailures: readonly PageFailure[] = ['script', 'graphics', 'lost', 'gave-up'];
/** The site's models (generation.js). */
export const models = [
  ...['1', '2', '3', 'mini', '4', 'photo', 'mini2', 'nano'],
  ...['5', 'nano2', '6', 'nano3', 'nano4', '7', 'nano5'],
];

export type Problem = {
  code: (typeof problemCodes)[number];
  format: (typeof fileKinds)[number];
};

/** The word as the list has it: the types don't hold for what comes in while the app runs. */
function listed(list: readonly string[], word: unknown): string | undefined {
  return list.find((item) => item === word);
}

/** The problems sent since the app started, by code and kind of file. */
const sent = new Set<string>();

/**
 * A problem can repeat, as for each song, and Sentry takes all of one code and kind of file for the
 * same. So only the first is sent. With a count it is sent each time: its caller has added them up,
 * and says when to send.
 */
export function reportProblem({ code, format }: Problem, count?: number): void {
  const what = listed(problemCodes, code) ?? 'unknown';
  const kind = listed(fileKinds, format) ?? 'other';
  if (count === undefined) {
    if (sent.has(`${what} ${kind}`)) return;
    sent.add(`${what} ${kind}`);
  }
  Sentry.captureMessage(`Problem ${what} (${kind})`, {
    level: 'error',
    fingerprint: ['problem', what, kind],
    // A tag, as `beforeSend` takes all that is extra from an event.
    ...(isCount(count) && { tags: { count } }),
  });
}

/** For each failure of the page. A lost page is loaded again, so its report is only a warning. */
export function reportPageFailed(reason: PageFailure): void {
  const why = listed(pageFailures, reason) ?? 'unknown';
  Sentry.captureMessage(`Page failed (${why})`, {
    level: why === 'lost' ? 'warning' : 'error',
    fingerprint: ['page-failed', why],
  });
}

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

/** A number of songs to the nearest ten, hundred or thousand. */
function roughly(songs: number): string {
  const unit = songs < 100 ? 10 : songs < 1000 ? 100 : 1000;
  return String(Math.round(songs / unit) * unit);
}

/** The only tags the app adds to reports. What isn't given stays as it was. */
export function tagPlayer({
  model,
  own,
  songs,
  dropped,
}: {
  model?: string;
  /** Whether the songs are the listener's own or the invented ones. */
  own?: boolean;
  songs?: number;
  /** How many messages of the bridge were dropped. */
  dropped?: number;
}): void {
  const known = listed(models, model);
  if (known) Sentry.setTag('model', known);
  if (typeof own === 'boolean') Sentry.setTag('library', own ? 'own' : 'invented');
  if (isCount(songs)) Sentry.setTag('songs', roughly(songs));
  if (isCount(dropped)) Sentry.setTag('dropped_messages', dropped);
}
