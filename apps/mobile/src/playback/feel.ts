// The taps in the hand (spec/SPEC.md, R2.2 and R2.3): a light one for a click of the wheel and a
// stronger one for the rest, at most 20 a second. Only this file uses expo-haptics.
import type { FromPage } from '@pocket-music-player/shared';
import {
  AndroidHaptics,
  ImpactFeedbackStyle,
  impactAsync,
  performAndroidHapticsAsync,
} from 'expo-haptics';
import { Platform } from 'react-native';
import { reportProblem } from '../report';

/** The page's message. What is felt doesn't depend on `heard`: Clicker "Off" clicks are felt. */
type Noise = Pick<Extract<FromPage, { type: 'noise' }>, 'name' | 'heard' | 'felt'>;

export type Feel = {
  tap(noise: Noise): void;
  /** The listener's switch on "Your music". */
  setOn(on: boolean): void;
};

/** Milliseconds from one tap to the next, which makes 20 a second. */
const GAP = 50;

// expo-haptics advises Android's own feedback over its Vibrator, which impactAsync uses there.
function give(click: boolean): Promise<void> {
  if (Platform.OS === 'android') {
    return performAndroidHapticsAsync(
      click ? AndroidHaptics.Clock_Tick : AndroidHaptics.Virtual_Key,
    );
  }
  return impactAsync(click ? ImpactFeedbackStyle.Light : ImpactFeedbackStyle.Medium);
}

export function createFeel(now: () => number = () => performance.now()): Feel {
  let on = true;
  /** Set when the phone couldn't give a tap: it isn't asked again. */
  let none = false;
  /** The earliest time of the next tap. */
  let free = 0;

  function send(click: boolean): void {
    if (!on || none) return;
    void give(click).catch(() => {
      // A tap that was already on its way can fail too: one report says it.
      if (!none) reportProblem({ code: 'haptics-failed', format: 'other' });
      none = true;
    });
  }

  return {
    tap({ name, felt }) {
      if (!felt || !on) return;
      const click = name === 'click';
      const time = now();
      // A click that comes too soon is left out. Every press is felt, so it waits its turn.
      if (click && time < free) return;
      const at = Math.max(time, free);
      free = at + GAP;
      if (at === time) send(click);
      else setTimeout(() => send(click), at - time);
    },
    setOn(value) {
      on = value;
    },
  };
}
