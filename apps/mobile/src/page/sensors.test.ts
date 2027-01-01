// The phone's tilt and battery reach the page, with fakes in the sensors' places and a fake page that
// checks each message as the real one does.
import { type FromPage, readToPage, type ToPage } from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import {
  addBatteryLevelListener,
  addBatteryStateListener,
  BatteryState,
  getBatteryLevelAsync,
  getBatteryStateAsync,
} from 'expo-battery';
import { DeviceMotion, type DeviceMotionMeasurement } from 'expo-sensors';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { runInNewContext } from 'node:vm';
import { reportProblem } from '../report';
import { createSensors } from './sensors';

jest.mock('../report', () => ({ reportProblem: jest.fn() }));

jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: jest.fn(),
    addListener: jest.fn(),
    setUpdateInterval: jest.fn(),
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
  },
}));
jest.mock('expo-battery', () => ({
  ...(jest.requireActual('expo-battery') as object),
  getBatteryLevelAsync: jest.fn(),
  getBatteryStateAsync: jest.fn(),
  addBatteryLevelListener: jest.fn(),
  addBatteryStateListener: jest.fn(),
}));

/** Those who listen to one thing of the phone. */
function listeners<T>() {
  const all = new Set<(value: T) => void>();
  return {
    all,
    add(listener: (value: T) => void) {
      all.add(listener);
      return { remove: () => void all.delete(listener) };
    },
    tell(value: T) {
      for (const listener of [...all]) listener(value);
    },
  };
}

let motion = listeners<DeviceMotionMeasurement>();
let levels = listeners<{ batteryLevel: number }>();
let states = listeners<{ batteryState: BatteryState }>();
let apps = listeners<AppStateStatus>();
let lessMotion = listeners<boolean>();
let battery = { level: 0.5, state: BatteryState.UNPLUGGED };
let sent: ToPage[] = [];

beforeEach(() => {
  motion = listeners();
  levels = listeners();
  states = listeners();
  apps = listeners();
  lessMotion = listeners();
  battery = { level: 0.5, state: BatteryState.UNPLUGGED };
  sent = [];
  jest.clearAllMocks();
  jest.mocked(DeviceMotion.isAvailableAsync).mockResolvedValue(true);
  jest.mocked(DeviceMotion.addListener).mockImplementation((listener) => motion.add(listener));
  jest.mocked(getBatteryLevelAsync).mockImplementation(async () => battery.level);
  jest.mocked(getBatteryStateAsync).mockImplementation(async () => battery.state);
  jest.mocked(addBatteryLevelListener).mockImplementation((listener) => levels.add(listener));
  jest.mocked(addBatteryStateListener).mockImplementation((listener) => states.add(listener));
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest
    .mocked(AccessibilityInfo.addEventListener)
    .mockImplementation(((_: string, listener: (on: boolean) => void) =>
      lessMotion.add(listener)) as never);
  jest
    .mocked(AppState.addEventListener)
    .mockImplementation(((_: string, listener: (state: AppStateStatus) => void) =>
      apps.add(listener)) as never);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The page: it takes what the script hands to `hear`, and refuses what the real page would. */
function run(script: string) {
  runInNewContext(script, {
    hear(message: unknown) {
      const found = readToPage(message);
      if (!found) throw new Error(`The page refuses ${JSON.stringify(message)}`);
      sent.push(found);
    },
  });
}

const ready: FromPage = { type: 'ready' };
const save = (site: object | string) =>
  ({ type: 'save', site: typeof site === 'string' ? site : JSON.stringify(site) }) as FromPage;

async function start() {
  const sensors = createSensors(run);
  sensors.hear(ready);
  await settle();
  return sensors;
}

/** What the phone's motion sensor tells: angles in radians, and seconds of its own clock. */
function read(alpha: number, beta: number, gamma: number, timestamp = 12.5) {
  motion.tell({ rotation: { alpha, beta, gamma, timestamp } } as DeviceMotionMeasurement);
}

const of = <T extends ToPage['type']>(type: T) =>
  sent.filter((message): message is Extract<ToPage, { type: T }> => message.type === type);

async function goTo(state: AppStateStatus) {
  apps.tell(state);
  await settle();
}

describe('motion', () => {
  test('goes to the page in degrees, at the sensor’s time in milliseconds', async () => {
    await start();
    read(Math.PI / 2, -Math.PI / 6, Math.PI);
    const [message] = of('motion');
    expect(message?.alpha).toBeCloseTo(90, 9);
    expect(message?.beta).toBeCloseTo(-30, 9);
    expect(message?.gamma).toBeCloseTo(180, 9);
    expect(message?.at).toBe(12_500);
  });

  test('is asked for as often as a browser tells of it', async () => {
    await start();
    expect(DeviceMotion.setUpdateInterval).toHaveBeenCalledWith(16);
  });

  // Android repeats its last reading between two of the sensor's.
  test('is not sent twice for one reading', async () => {
    await start();
    read(0, 1, 0, 3);
    read(0, 1, 0, 3);
    read(0, 1, 0, 3.2);
    expect(of('motion').map(({ at }) => at)).toEqual([3000, 3200]);
  });

  test('is not sent while the sensor has no rotation yet', async () => {
    await start();
    motion.tell({} as DeviceMotionMeasurement);
    expect(of('motion')).toEqual([]);
  });

  test('is not read before the page is ready', async () => {
    createSensors(run);
    await settle();
    expect(motion.all.size).toBe(0);
  });

  test('is read only while the app is in front', async () => {
    await start();
    for (const state of ['inactive', 'background'] as const) {
      await goTo(state);
      expect(motion.all.size).toBe(0);
    }
    await goTo('active');
    expect(motion.all.size).toBe(1);
    read(0, 1, 0);
    expect(of('motion')).toHaveLength(1);
  });

  test('is read only while Tilt is on', async () => {
    const sensors = await start();
    sensors.hear(save({ tilt: false }));
    expect(motion.all.size).toBe(0);
    sensors.hear(save({ tilt: true }));
    expect(motion.all.size).toBe(1);
  });

  test('is not read for a page that says, before it is ready, that Tilt is off', async () => {
    const sensors = createSensors(run);
    sensors.hear(save({ tilt: false }));
    sensors.hear(ready);
    await settle();
    expect(DeviceMotion.addListener).not.toHaveBeenCalled();
  });

  test.each(['{}', '{"tilt":null}', 'null', 'not JSON'])(
    'takes Tilt for on with the settings %s',
    async (site) => {
      const sensors = await start();
      sensors.hear(save(site));
      expect(motion.all.size).toBe(1);
    },
  );

  test('is not read while the system asks for less motion, as it may at any time', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await start();
    expect(motion.all.size).toBe(0);
    lessMotion.tell(false);
    expect(motion.all.size).toBe(1);
    lessMotion.tell(true);
    expect(motion.all.size).toBe(0);
    expect(AccessibilityInfo.addEventListener).toHaveBeenCalledWith(
      'reduceMotionChanged',
      expect.any(Function),
    );
  });

  test.each([
    ['has no sensor', () => Promise.resolve(false)],
    ['can’t say', () => Promise.reject(new Error('unavailable'))],
  ])('is not read on a phone that %s, which shows its battery all the same', async (_, answer) => {
    jest.mocked(DeviceMotion.isAvailableAsync).mockImplementation(answer);
    await start();
    expect(DeviceMotion.addListener).not.toHaveBeenCalled();
    expect(of('battery')).toHaveLength(1);
  });

  test('asks for no permission', async () => {
    await start();
    await goTo('background');
    await goTo('active');
    expect(DeviceMotion.getPermissionsAsync).not.toHaveBeenCalled();
    expect(DeviceMotion.requestPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('battery', () => {
  test.each([
    [BatteryState.UNPLUGGED, false],
    [BatteryState.CHARGING, true],
    [BatteryState.FULL, true],
    [BatteryState.NOT_CHARGING, false],
    [BatteryState.UNKNOWN, false],
  ])('is told at the start, in the state %s as charging: %s', async (state, charging) => {
    battery = { level: 0.42, state };
    await start();
    expect(of('battery')).toEqual([{ type: 'battery', level: 0.42, charging }]);
  });

  test('is told at each change of its level and of its state', async () => {
    await start();
    battery.level = 0.49;
    levels.tell({ batteryLevel: 0.49 });
    await settle();
    battery.state = BatteryState.CHARGING;
    states.tell({ batteryState: BatteryState.CHARGING });
    await settle();
    expect(of('battery')).toEqual([
      { type: 'battery', level: 0.5, charging: false },
      { type: 'battery', level: 0.49, charging: false },
      { type: 'battery', level: 0.49, charging: true },
    ]);
  });

  // Android tells of its battery's state at each change of its temperature too.
  test('is not told again while it is the same', async () => {
    await start();
    states.tell({ batteryState: BatteryState.UNPLUGGED });
    await settle();
    expect(of('battery')).toHaveLength(1);
  });

  test('is told again to a page that started again', async () => {
    const sensors = await start();
    sensors.hear(ready);
    await settle();
    expect(of('battery')).toHaveLength(2);
  });

  test('is told of its change once the app is in front again', async () => {
    await start();
    await goTo('background');
    battery.level = 0.3;
    levels.tell({ batteryLevel: 0.3 });
    await settle();
    expect(of('battery')).toHaveLength(1);
    await goTo('active');
    expect(of('battery').at(-1)?.level).toBe(0.3);
  });

  test('says nothing while its level isn’t known', async () => {
    battery.level = -1;
    await start();
    levels.tell({ batteryLevel: -1 });
    await settle();
    expect(of('battery')).toEqual([]);
  });

  test('says nothing when it can’t be read', async () => {
    jest.mocked(getBatteryLevelAsync).mockRejectedValue(new Error('unavailable'));
    await start();
    expect(of('battery')).toEqual([]);
  });

  test('with a state that can’t be read is told as not charging', async () => {
    jest.mocked(getBatteryStateAsync).mockRejectedValue(new Error('unavailable'));
    await start();
    expect(of('battery')).toEqual([{ type: 'battery', level: 0.5, charging: false }]);
  });
});

describe('a call that fails', () => {
  type Answers = {
    level?: () => Promise<number>;
    state?: () => Promise<BatteryState>;
    available?: () => Promise<boolean>;
    lessMotion?: () => Promise<boolean>;
  };

  const rejects = () => Promise.reject(new Error('the text of /private/var/error'));

  /**
   * A start of the app: the modules are loaded anew, so nothing has been reported yet. The phone
   * answers as given, and otherwise as one with a battery and a motion sensor.
   */
  function startApp({
    level = async () => 0.5,
    state = async () => BatteryState.UNPLUGGED,
    available = async () => true,
    lessMotion = async () => false,
  }: Answers) {
    let found:
      | {
          create: typeof createSensors;
          report: typeof reportProblem;
          listen: typeof DeviceMotion.addListener;
        }
      | undefined;
    jest.isolateModules(() => {
      const phone = jest.requireMock<typeof import('expo-battery')>('expo-battery');
      jest.mocked(phone.getBatteryLevelAsync).mockImplementation(level);
      jest.mocked(phone.getBatteryStateAsync).mockImplementation(state);
      const { DeviceMotion: sensor } =
        jest.requireMock<typeof import('expo-sensors')>('expo-sensors');
      jest.mocked(sensor.isAvailableAsync).mockImplementation(available);
      jest.mocked(sensor.addListener).mockReturnValue({ remove: () => {} });
      const { AccessibilityInfo: system } =
        jest.requireActual<typeof import('react-native')>('react-native');
      jest.mocked(system.isReduceMotionEnabled).mockImplementation(lessMotion);
      found = {
        listen: sensor.addListener,
        create: jest.requireActual<typeof import('./sensors')>('./sensors').createSensors,
        report: jest.requireMock<typeof import('../report')>('../report').reportProblem,
      };
    });
    const { create, report, listen } = found!;

    return {
      create: () => create(run),
      /** How often the motion sensor was listened to. */
      listened: () => jest.mocked(listen).mock.calls.length,
      /** A screen with a page that starts over and over, so the battery is read each time. */
      async screen() {
        const sensors = create(run);
        for (let times = 0; times < 3; times++) {
          sensors.hear(ready);
          await settle();
        }
      },
      reports: () => jest.mocked(report).mock.calls,
    };
  }

  test.each([
    ['the battery’s level', { level: rejects }, 'battery-failed'],
    ['the battery’s state', { state: rejects }, 'battery-failed'],
    ['whether there is a motion sensor', { available: rejects }, 'motion-failed'],
    ['whether less motion is wanted', { lessMotion: rejects }, 'accessibility-failed'],
  ])('to tell %s is reported once, without its text', async (_, answers, code) => {
    const app = startApp(answers);
    await app.screen();
    await app.screen();
    expect(app.reports()).toEqual([[{ code, format: 'other' }]]);
  });

  test('is reported once for each code, whichever calls fail', async () => {
    const app = startApp({ level: rejects, state: rejects, available: rejects });
    await app.screen();
    await app.screen();
    expect(app.reports().map(([problem]) => problem.code)).toEqual(
      expect.arrayContaining(['battery-failed', 'motion-failed']),
    );
    expect(app.reports()).toHaveLength(2);
  });

  test('to tell whether less motion is wanted leaves the model still', async () => {
    const app = startApp({ lessMotion: rejects });
    await app.screen();
    expect(app.listened()).toBe(0);
  });

  test('to read the saved settings is reported once, though each save brings them', async () => {
    const app = startApp({});
    for (let screens = 0; screens < 2; screens++) {
      const sensors = app.create();
      sensors.hear(ready);
      sensors.hear(save('{"tilt": secret name'));
      sensors.hear(save('{"tilt": secret name'));
      await settle();
    }
    expect(app.reports()).toEqual([[{ code: 'settings-unreadable', format: 'json' }]]);
    // Tilt is then as the site starts it: on.
    expect(app.listened()).toBe(2);
  });

  test.each([
    ['doesn’t know its battery’s level', { level: async () => -1 }],
    ['doesn’t know its battery’s state', { state: async () => BatteryState.UNKNOWN }],
    ['has no motion sensor', { available: async () => false }],
  ])('is not what a phone that %s answers: nothing is reported', async (_, answers) => {
    const app = startApp(answers);
    await app.screen();
    expect(app.reports()).toEqual([]);
  });
});

test('stop leaves nothing that listens, whenever it comes', async () => {
  const sensors = await start();
  sensors.stop();
  for (const each of [motion, levels, states, apps, lessMotion]) expect(each.all.size).toBe(0);
  const early = createSensors(run);
  early.hear(ready);
  early.stop();
  await settle();
  expect(motion.all.size).toBe(0);
  expect(of('battery')).toHaveLength(1);
});
