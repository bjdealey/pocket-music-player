// What is kept of the player when the app closes or the page loads again (spec/SPEC.md, R5): the
// page's `save` goes into player.json, and a page that starts is given it back, with the place in
// the queue (spec/interfaces.md, "What is stored").
import type { FromApp, SavedPlayer } from '@pocket-music-player/shared';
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

export function createSaved(store: Store) {
  /** The switches of "Your music": whether clicks are felt, and whether the buttons show. */
  let switches = { feel: true, buttons: false };
  let reported = false;

  return {
    /** Whether "Show buttons" is on, as last read. */
    showsButtons: () => switches.buttons,

    /** What a page that is about to start is given of what was kept. */
    async read(): Promise<Pick<FromApp, 'site' | 'saved' | 'place'>> {
      const found = await store.read('player');
      if (!found) {
        return { site: store.unreadable('player') ? AS_NEW : null, saved: null, place: null };
      }
      const { site, player, feel, buttons } = found.value;
      switches = { feel, buttons };
      return { site, saved: player, place: await keptPlace(store, player?.queue ?? null) };
    },

    /** The page's `save`. A write that fails is left to the next one, and the first is reported. */
    keep(site: string, player: SavedPlayer): void {
      void store.save('player', { version: 1, site, player, ...switches }).then(({ ok }) => {
        if (ok || reported) return;
        reported = true;
        reportProblem({ code: 'write-failed', format: 'json' });
      });
    },
  };
}
