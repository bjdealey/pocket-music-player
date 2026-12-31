import { beforeAll, describe, expect, test } from '@jest/globals';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * What the phones get to see: the config Expo makes from app.config.ts and the packages' plugins.
 * It doesn't hold what a library's own Android manifest adds in a native build, so a permission such
 * a manifest asks for has to be blocked in app.config.ts, and is named here.
 */
type Permission = { $: { 'android:name': string; 'tools:node'?: string } };
type Introspection = {
  orientation: string;
  ios: { supportsTablet: boolean };
  extra: { builtAt?: string };
  _internal: {
    modResults: {
      ios: { infoPlist: Record<string, unknown> };
      android: {
        manifest: {
          manifest: {
            'uses-permission': Permission[];
            application: {
              $: { 'android:allowBackup': string };
              activity: { $: { 'android:name': string; 'android:screenOrientation'?: string } }[];
            }[];
          };
        };
      };
    };
  };
};

/** Android gives these without asking anyone. Any other permission is one a person is asked for. */
const GIVEN_WITHOUT_ASKING = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.INTERNET',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.VIBRATE',
];

let config: Introspection;
let asked: number;

beforeAll(() => {
  asked = Date.now();
  const output = execFileSync(
    process.execPath,
    [require.resolve('expo/bin/cli'), 'config', '--type', 'introspect', '--json'],
    { cwd: resolve(__dirname, '..'), encoding: 'utf8' },
  );
  config = JSON.parse(output) as Introspection;
}, 60_000);

const permissions = () =>
  config._internal.modResults.android.manifest.manifest['uses-permission'].map(({ $ }) => ({
    name: $['android:name'],
    blocked: $['tools:node'] === 'remove',
  }));

describe('Android', () => {
  test('a person is asked for the notification permission only', () => {
    const asked = permissions()
      .filter(({ name, blocked }) => !blocked && !GIVEN_WITHOUT_ASKING.includes(name))
      .map(({ name }) => name);
    expect(asked).toEqual(['android.permission.POST_NOTIFICATIONS']);
  });

  test.each([
    'android.permission.RECORD_AUDIO',
    'android.permission.ACTIVITY_RECOGNITION',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.SYSTEM_ALERT_WINDOW',
  ])('%s is blocked', (name) => {
    expect(permissions()).toContainEqual({ name, blocked: true });
  });

  test('the app is not backed up and stays upright', () => {
    const [application] = config._internal.modResults.android.manifest.manifest.application;
    const main = application?.activity.find(({ $ }) => $['android:name'] === '.MainActivity');
    expect(application?.$['android:allowBackup']).toBe('false');
    expect(main?.$['android:screenOrientation']).toBe('portrait');
  });
});

describe('iOS', () => {
  const infoPlist = () => config._internal.modResults.ios.infoPlist;

  // The player's Fill Screen hides the status bar by an option of its screen.
  test('each screen has its say about the status bar', () => {
    expect(infoPlist().UIViewControllerBasedStatusBarAppearance).toBe(true);
  });

  test('the only thing in the background is audio', () => {
    expect(infoPlist().UIBackgroundModes).toEqual(['audio']);
  });

  test('there is no text to ask for the microphone, or for anything but motion', () => {
    expect(infoPlist()).not.toHaveProperty('NSMicrophoneUsageDescription');
    // The one exception: Apple may want a motion text for expo-sensors at upload. The app never asks.
    const texts = Object.keys(infoPlist()).filter((key) => key.endsWith('UsageDescription'));
    expect(texts.filter((key) => key !== 'NSMotionUsageDescription')).toEqual([]);
  });

  test('the app is for upright iPhones', () => {
    expect(config.orientation).toBe('portrait');
    expect(config.ios.supportsTablet).toBe(false);
    expect(infoPlist().UISupportedInterfaceOrientations).toEqual([
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
    ]);
  });
});

test('the config holds the time at which it was made for the build', () => {
  const builtAt = config.extra.builtAt ?? '';
  expect(builtAt).toBe(new Date(builtAt || 0).toISOString());
  expect(Date.parse(builtAt)).toBeGreaterThanOrEqual(asked);
  expect(Date.parse(builtAt)).toBeLessThanOrEqual(Date.now());
});
