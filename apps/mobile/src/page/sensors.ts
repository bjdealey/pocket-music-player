// The phone's tilt and battery, from its own sensors, told to the player's page (spec/SPEC.md, R1.4
// and R1.5). Only this file uses expo-sensors and expo-battery, and nothing here asks for a permission.
import type { FromPage, ToPage } from '@pocket-music-player/shared';
import {
  addBatteryLevelListener,
  addBatteryStateListener,
  BatteryState,
  getBatteryLevelAsync,
  getBatteryStateAsync,
} from 'expo-battery';
import { DeviceMotion, type DeviceMotionMeasurement } from 'expo-sensors';
import { AccessibilityInfo, AppState } from 'react-native';
import { type Problem, reportProblem } from '../report';
import { hearScript } from './json';

export type Sensors = {
  /** A message of the page: `ready` starts the telling, and `save` says whether Tilt is on. */
  hear(message: FromPage): void;
  /** Stops reading the phone, for a screen that goes. */
  stop(): void;
};

/** Milliseconds from one tilt to the next: about 60 a second, as a browser tells of it. */
const EVERY_MS = 16;
const DEGREES = 180 / Math.PI;

/** What has been reported since the app started: the phone and the page are read again and again. */
const reported = new Set<Problem['code']>();

/** Reports what failed, the first time alone, and goes on with `fallback`. */
function failed<T>(code: Problem['code'], fallback: T, format: Problem['format'] = 'other'): T {
  if (!reported.has(code)) {
    reported.add(code);
    reportProblem({ code, format });
  }
  return fallback;
}

/** Tilt as the site's settings have it: on until the listener turns it off. */
function isTiltOn(site: string): boolean {
  try {
    return JSON.parse(site)?.tilt !== false;
  } catch {
    // The site writes them as JSON, so others are a fault. Tilt is then as the site starts it.
    return failed('settings-unreadable', true, 'json');
  }
}

/** `run` has the page run a script. */
export function createSensors(run: (script: string) => void): Sensors {
  let ready = false;
  let inFront = AppState.currentState !== 'background';
  let tiltOn = true;
  // Until the phone has said otherwise, there is no sensor, and less motion is wanted.
  let hasSensor = false;
  let lessMotion = true;
  let stopped = false;
  let motion: { remove(): void } | undefined;
  /** The sensor's time of the last tilt told. */
  let at: number | undefined;
  /** What the page was last told of the battery. */
  let battery: string | undefined;

  const post = (message: ToPage) => run(hearScript(message));

  // `rotation` has the angles of a web deviceorientation event, about the same axes and in the same
  // directions, but in radians: CoreMotion's attitude on iOS, and on Android what expo-sensors makes
  // of the rotation vector. Android has none until that sensor has spoken.
  function tellMotion({ rotation }: DeviceMotionMeasurement): void {
    // Android repeats the last reading between two of the sensor's.
    if (!rotation || rotation.timestamp === at) return;
    at = rotation.timestamp;
    post({
      type: 'motion',
      alpha: rotation.alpha * DEGREES,
      beta: rotation.beta * DEGREES,
      gamma: rotation.gamma * DEGREES,
      at: rotation.timestamp * 1000,
    });
  }

  /** Listens to the motion sensor just while its readings are wanted. */
  function follow(): void {
    const wanted = !stopped && ready && inFront && tiltOn && hasSensor && !lessMotion;
    if (wanted && !motion) {
      DeviceMotion.setUpdateInterval(EVERY_MS);
      motion = DeviceMotion.addListener(tellMotion);
    } else if (!wanted && motion) {
      motion.remove();
      motion = undefined;
    }
  }

  async function tellBattery(): Promise<void> {
    const [level, state] = await Promise.all([
      getBatteryLevelAsync().catch(() => failed('battery-failed', -1)),
      getBatteryStateAsync().catch(() => failed('battery-failed', BatteryState.UNKNOWN)),
    ]);
    // -1: the phone doesn't know, and the page keeps what it shows.
    if (level < 0 || stopped || !ready || !inFront) return;
    const charging = state === BatteryState.CHARGING || state === BatteryState.FULL;
    const told = `${level} ${charging}`;
    if (told === battery) return;
    battery = told;
    post({ type: 'battery', level, charging });
  }

  // Never rejects: both reads have their own fallback.
  const onBattery = () => void tellBattery();

  // Android tells of a level only when it gets low or well again, and of its state at each change.
  const listening = [
    addBatteryLevelListener(onBattery),
    addBatteryStateListener(onBattery),
    AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
      lessMotion = on;
      follow();
    }),
    AppState.addEventListener('change', (state) => {
      inFront = state === 'active';
      follow();
      // What changed while the app was away may not have been told.
      if (inFront) onBattery();
    }),
  ];

  void AccessibilityInfo.isReduceMotionEnabled().then(
    (on) => {
      lessMotion = on;
      follow();
    },
    // Less motion stays wanted.
    () => failed('accessibility-failed', undefined),
  );
  void DeviceMotion.isAvailableAsync()
    .catch(() => failed('motion-failed', false))
    .then((available) => {
      hasSensor = available;
      follow();
    });

  return {
    hear(message) {
      if (message.type === 'save') tiltOn = isTiltOn(message.site);
      else if (message.type === 'ready') {
        ready = true;
        // A page that has started anew knows nothing yet.
        battery = undefined;
        onBattery();
      } else return;
      follow();
    },
    stop() {
      stopped = true;
      for (const each of listening) each.remove();
      follow();
    },
  };
}
