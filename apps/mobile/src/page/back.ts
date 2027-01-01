// Android's Back does what Menu does (spec/SPEC.md, R1.8). The app sends it to the page as a press of
// Menu that says it is Back. On the main menu the page answers `atHome`, and the app leaves. It goes
// to the background, as the system's own Back does with an app's first screen, so the music goes on.
import type { FromPage, ToPage } from '@pocket-music-player/shared';
import { BackHandler } from 'react-native';

/** How long the page has to answer a Back, so that one that hangs doesn't keep the listener in. */
const PATIENCE = 1_000;

export type Back = {
  /** Back was pressed on the player. */
  press(): void;
  /** Each good message of the page: any of them shows that it is there. */
  hear(message: FromPage): void;
  /** For a player that is left or lost. */
  stop(): void;
};

export function createBack(send: (message: ToPage) => void): Back {
  /** Whether an `atHome` may still come, of a Back that the app has not left by. */
  let asked = false;
  /** Runs out when the page has said nothing since the first Back that it has not answered. */
  let waiting: ReturnType<typeof setTimeout> | undefined;

  function answered(): void {
    clearTimeout(waiting);
    waiting = undefined;
  }

  function stop(): void {
    answered();
    asked = false;
  }

  function leave(): void {
    stop();
    BackHandler.exitApp();
  }

  return {
    press() {
      asked = true;
      send({ type: 'press', button: 'menu', down: true, back: true });
      send({ type: 'press', button: 'menu', down: false, back: true });
      waiting ??= setTimeout(leave, PATIENCE);
    },
    hear(message) {
      // Other messages of the page may come before its `atHome`, so only that one ends the asking.
      answered();
      if (message.type === 'atHome' && asked) leave();
    },
    stop,
  };
}
