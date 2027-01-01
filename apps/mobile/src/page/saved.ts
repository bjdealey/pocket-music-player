// What is kept of the player when the app closes or the page loads again (spec/SPEC.md, R5): the
// page's `save` goes into player.json, and a page that starts is given it back, with the place in
// the queue (spec/interfaces.md, "What is stored").
import type { FromApp, PlayerFile, SavedPlayer } from '@pocket-music-player/shared';
import type { documents } from '../library/documents';
import { keptPlace } from '../playback/place';
import { reportProblem } from '../report';

type Store = Pick<typeof documents, 'read' | 'save' | 'unreadable'>;

/**
 * The site's own settings of a new player, for a player.json that can't be read. A page that is
 * given this puts it over what its web view kept, so that it starts as new. One that is given null
 * keeps that: nothing was stored yet, and it is all there is (player/page.js).
 */
const AS_NEW = '{}';

/** The switches of "Your music": whether clicks are felt, and whether the buttons show. */
type On = Pick<PlayerFile, 'feel' | 'buttons'>;

export type Switches = {
  /** As kept, or as they start until that is read. The same object until one changes. */
  get(): On;
  /** Hears of each change, until the function given back is called. */
  subscribe(hear: () => void): () => void;
  /** Reads what was kept, for a screen that may be there before the player is. */
  load(): void;
  /** Shows the change and keeps it. */
  set(change: Partial<On>): void;
};

export function createSaved(store: Store) {
  let on: On = { feel: true, buttons: false };
  /** What player.json has of the page, or is about to have: a switch is written beside it. */
  let ofPage: Pick<PlayerFile, 'site' | 'player'> = { site: null, player: null };
  /**
   * Whether the two above were taken from the file. From then on the app's own are the newest: a
   * later read does not put back what a write that failed has left there.
   */
  let taken = false;
  let reported = false;
  const hearers = new Set<() => void>();

  function turn(next: On): void {
    if (next.feel === on.feel && next.buttons === on.buttons) return;
    on = next;
    for (const hear of hearers) hear();
  }

  /**
   * For a read that fails where nothing else waits for it. The words are those of the player, which
   * reports the same failure of its own read (Player.tsx), so that it is sent once.
   */
  const unread = () => reportProblem({ code: 'read-failed', format: 'other' });

  /** A write that fails is left to the next one, and the first is reported. */
  function write(): void {
    // Never rejects: a save that fails answers `ok: false`.
    void store.save('player', { version: 1, ...ofPage, ...on }).then(({ ok }) => {
      if (ok || reported) return;
      reported = true;
      reportProblem({ code: 'write-failed', format: 'json' });
    });
  }

  /** What player.json holds. The first time, the app takes it as its own. */
  async function look() {
    const found = await store.read('player');
    const lost = !found && store.unreadable('player');
    if (!taken) {
      taken = true;
      if (found) {
        const { site, player, feel, buttons } = found.value;
        ofPage = { site, player };
        turn({ feel, buttons });
      } else if (lost) {
        // So that a switch written before the page saves leaves the player new too.
        ofPage = { site: AS_NEW, player: null };
      }
    }
    return { found, lost };
  }

  const switches: Switches = {
    get: () => on,
    subscribe(hear) {
      hearers.add(hear);
      return () => void hearers.delete(hear);
    },
    load() {
      if (!taken) void look().catch(unread);
    },
    set(change) {
      const apply = () => {
        turn({ ...on, ...change });
        write();
      };
      if (taken) apply();
      // Read first, or the write would take the place of what the page had saved.
      else void look().then(apply, unread);
    },
  };

  return {
    switches,

    /** Whether "Show buttons" is on. */
    showsButtons: () => on.buttons,

    /** What a page that is about to start is given of what was kept. */
    async read(): Promise<Pick<FromApp, 'site' | 'saved' | 'place'>> {
      const { found, lost } = await look();
      if (!found) return { site: lost ? AS_NEW : null, saved: null, place: null };
      const { site, player } = found.value;
      return { site, saved: player, place: await keptPlace(store, player?.queue ?? null) };
    },

    /** The page's `save`. */
    keep(site: string, player: SavedPlayer): void {
      ofPage = { site, player };
      write();
    },
  };
}
