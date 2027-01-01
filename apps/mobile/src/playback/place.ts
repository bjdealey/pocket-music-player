// The place in the queue, kept in place.json so that it is known after the app was ended, also after
// hours with the phone locked (spec/SPEC.md, R5.1). The page can't keep it: it sleeps while the
// phone is locked. The Player's statuses drive it, as timers of JavaScript stop in the background.
import type { FromApp, SavedPlayer } from '@pocket-music-player/shared';
import type { documents } from '../library/documents';
import { reportProblem } from '../report';
import type { PlayerStatus } from './player';

/**
 * How far the song may get from the place kept before it is written again. Statuses come twice a
 * second, so no more than 15 seconds of a song pass between two writes.
 */
const SECONDS_APART = 14.5;

type Place = NonNullable<FromApp['place']>;

/**
 * Hears the Player and writes place.json: at each new song, at each pause and as the song goes on.
 * A status has the queue's place, not the window's. A write that fails is left to the next one, and
 * only the first is reported.
 */
export function createPlaceKeeper(store: Pick<typeof documents, 'save'>) {
  let kept: Place | undefined;
  let reported = false;

  return ({ index, id, seconds, playing }: PlayerStatus): void => {
    const isDue =
      index !== kept?.index ||
      id !== kept.id ||
      (!playing && seconds !== kept.seconds) ||
      // Also a jump, back or forward.
      Math.abs(seconds - kept.seconds) >= SECONDS_APART;
    if (!isDue) return;
    kept = { index, id, seconds };
    // Never rejects: a save that fails answers `ok: false`.
    void store.save('place', { version: 1, ...kept }).then(({ ok }) => {
      if (ok || reported) return;
      reported = true;
      reportProblem({ code: 'write-failed', format: 'json' });
    });
  };
}

/** `FromApp['place']`: the place kept, if the queue still has that song there. */
export async function keptPlace(
  store: Pick<typeof documents, 'read'>,
  queue: SavedPlayer['queue'],
): Promise<FromApp['place']> {
  const found = await store.read('place');
  if (!found) return null;
  const { index, id, seconds } = found.value;
  return queue?.list[index] === id ? { index, id, seconds } : null;
}
