// The app's side of the player's page (spec/interfaces.md, "The bridge" and "Who decides"): what
// the page's messages ask of the music is done by the Player, and what the app plays is told to the
// page. The page's noises are made and felt here too, its songs' covers are given to it, what it
// saves is kept, and a page that starts is given it back. It lives outside the screens, so that the
// music goes on when a screen or the page is made again.
import type { FromApp, FromPage, SongId, ToPage } from '@pocket-music-player/shared';
import { AppState } from 'react-native';
import { documents } from '../library/documents';
import { library } from '../library/library';
import { createFeel, type Feel } from '../playback/feel';
import { createInvented, type Invented } from '../playback/invented';
import { createNoises, type Noises } from '../playback/noises';
import { askToNotify } from '../playback/notify';
import { createPlaceKeeper } from '../playback/place';
import { createPlayer, type Marks, type Player, type PlayerStatus } from '../playback/player';
import { createPlaylist, type Playlist } from '../playback/playlist';
import { reportProblem } from '../report';
import { coverData } from './covers';
import { hearScript } from './json';
import { createShelf, type Songs } from './library';
import { createSaved, type Switches } from './saved';

/** The page's messages that are for the Player. */
type Command = Extract<FromPage, { type: 'play' | 'move' | 'stop' | 'loudness' | 'sleep' }>;
/** Has the page run a script. */
type Run = (script: string) => void;

export type Controller = {
  /** Sends to this page from now on, until the function given back is called. */
  connect(run: Run): () => void;
  /** What a page is given before it starts, once the library and what was kept are read. */
  fromApp(): Promise<FromApp>;
  /** A message of the page. Those that are for the screen are left alone. */
  hear(message: FromPage): void;
  /** The switches of "Your music". */
  switches: Switches;
  /** Whether "Show buttons" is on, as `switches` has it. */
  showsButtons(): boolean;
};

type Parts = {
  /** Made when the page first asks something of the music. */
  playlist: () => Playlist;
  /** Asked once, before the first song plays. Music plays however it ends. */
  askToNotify: () => Promise<void>;
  /** The listener's own songs, and where the Player marks those that can't be played. */
  library: Songs & Marks;
  noises: Noises;
  feel: Feel;
};

const isInvented = (id: SongId) => id.startsWith('demo:');

export function createController(parts: Parts): Controller {
  let page: Run | undefined;
  let inFront = true;
  let player: Player | undefined;
  let invented: Invented | undefined;
  /** Whether the page has sent its invented songs: until then they have no files. */
  let hasInvented = false;
  let asked: 'no' | 'now' | 'yes' = 'no';
  /** What the Player has yet to be given, in the page's order. */
  const waiting: Command[] = [];
  let last: PlayerStatus | undefined;
  const kept = createSaved(documents);
  // What is felt follows the listener's switch, from the first time it is read.
  kept.switches.subscribe(() => parts.feel.setOn(kept.switches.get().feel));
  /**
   * Whether the page was given the library. One that wasn't has left out of what it was given all
   * that is of the listener's own songs, so its `save` must not be written over that.
   */
  let hasLibrary = false;

  const songs = () => (invented ??= createInvented());
  const own = createShelf(
    parts.library,
    (next) => post({ type: 'library', library: next }),
    silence,
    (ids) => player?.forget(ids),
  );

  function post(message: ToPage): void {
    page?.(hearScript(message));
  }

  function tell({ ended, ...status }: PlayerStatus): void {
    if (!inFront) return;
    post(ended ? { type: 'ended', seq: status.seq } : { type: 'status', ...status });
  }

  function music(): Player {
    if (!player) {
      player = createPlayer(
        (id) => (isInvented(id) ? songs().source(id) : own.source(id)),
        parts.playlist(),
        (ids) => songs().hold(ids),
        (id) => (isInvented(id) ? songs().details(id) : own.details(id)),
        parts.library,
      );
      // Whatever the page does: it sleeps while the phone is locked.
      player.subscribe(createPlaceKeeper(documents));
      player.subscribe((status) => {
        last = status;
        tell(status);
      });
    }
    return player;
  }

  function give(command: Command): void {
    switch (command.type) {
      case 'play':
        music().play(command.seq, command, command.index, command);
        break;
      case 'move':
        music().move(command.seq, command.index, command.id, command);
        break;
      case 'stop':
        music().stop(command.seq);
        break;
      case 'loudness':
        music().setLoudness(command.value);
        break;
      case 'sleep':
        music().setSleep(command.at);
    }
  }

  /** Whether this command is for songs that have no files yet. */
  const lacksSongs = (command: Command) =>
    command.type === 'play' && !hasInvented && command.list.some(isInvented);

  /** Gives the Player what waits, up to what can't be given yet. */
  function drain(): void {
    for (let next = waiting[0]; next; next = waiting[0]) {
      if (lacksSongs(next)) return;
      const sounds = (next.type === 'play' || next.type === 'move') && next.playing;
      if (sounds && asked !== 'yes') {
        if (asked === 'no') {
          asked = 'now';
          const goOn = () => {
            asked = 'yes';
            drain();
          };
          // Refused, or not to be asked: the music plays all the same.
          void parts.askToNotify().then(goOn, () => {
            reportProblem({ code: 'permission-failed', format: 'other' });
            goOn();
          });
        }
        return;
      }
      waiting.shift();
      give(next);
    }
  }

  /**
   * The first own song is there, or the last one is gone: what plays or is held is of the other
   * kind, so it stops, and what still waits to be played is not (spec R3.9).
   */
  function silence(): void {
    const stays = waiting.filter(({ type }) => type === 'loudness' || type === 'sleep');
    waiting.splice(0, waiting.length, ...stays);
    last = undefined;
    player?.drop();
    drain();
  }

  AppState.addEventListener('change', (state) => {
    const front = state === 'active';
    if (front === inFront) return;
    inFront = front;
    // A page that was sent away holds its messages until it hears where the music is. One that
    // still owes the songs for that music is not sent away, or neither would ever get on.
    if (!front && waiting.some(lacksSongs)) return;
    post({ type: 'active', active: front });
    if (!front) return;
    // At once, so that the page is right without waiting for the phone's next report.
    const now = player?.now();
    if (now) post({ type: 'status', ...now.status });
    else if (last?.ended) post({ type: 'ended', seq: last.seq });
  });

  return {
    switches: kept.switches,
    showsButtons: kept.showsButtons,
    connect(run) {
      page = run;
      return () => {
        if (page === run) page = undefined;
      };
    },
    async fromApp() {
      const given = await own.give();
      const isRead = parts.library.isRead();
      const saved = await kept.read();
      hasLibrary = isRead;
      // Asked last, so that it is the music as it is now.
      return { library: given, ...saved, now: player?.now() ?? null };
    },
    hear(message) {
      switch (message.type) {
        case 'ready':
          own.ready();
          return;
        case 'cover': {
          const { id, ask } = message;
          // An invented song isn't among one's own: the page paints its cover itself.
          // Never rejects: a cover that can't be read is reported there, and is null.
          void coverData(own.details(id)?.cover).then((data) => post({ type: 'cover', ask, data }));
          return;
        }
        case 'save':
          if (hasLibrary) kept.keep(message.site, message.state);
          return;
        case 'invented':
          // The songs are there at once; only their covers take a while. Never rejects: a cover
          // that can't be written is reported there.
          void songs().take(message.songs, message.covers);
          hasInvented = true;
          break;
        case 'play':
        case 'move':
        case 'stop':
        case 'loudness':
        case 'sleep':
          waiting.push(message);
          break;
        case 'noises':
          // Never rejects: sounds that can't be made ready are reported there.
          void parts.noises.load(message.model, message.wavs);
          return;
        case 'noise':
          if (message.heard) parts.noises.make(message.name);
          parts.feel.tap(message); // it leaves out what is not to be felt
          return;
        default:
          return;
      }
      drain();
    },
  };
}

/** The app's one, so that there is one Player. */
export const controller = createController({
  playlist: createPlaylist,
  askToNotify,
  library,
  noises: createNoises(),
  feel: createFeel(),
});
