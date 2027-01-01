import { afterEach, expect, jest, test } from '@jest/globals';
import * as Sentry from '@sentry/react-native';
import { render } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Layout from './app/_layout';
import { startReport } from './factory/report';
import { library } from './library/library';

const DSN = 'https://key@example.com/1';
jest.mock('../../../sentry.config.json', () => ({ dsn: 'https://key@example.com/1' }));
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: jest.fn((root) => root) }));
jest.mock('./factory/report', () => ({ startReport: jest.fn() }));
/** What the layout says of each screen. */
const mockScreen = jest.fn<(props: { name: string; options: Record<string, unknown> }) => null>(
  () => null,
);
jest.mock('expo-router', () => ({
  Stack: Object.assign(({ children }: { children: ReactNode }) => children, {
    Screen: (props: { name: string; options: Record<string, unknown> }) => mockScreen(props),
  }),
}));
jest.mock('./library/library', () => ({ library: { start: jest.fn(async () => {}) } }));

test('the root layout starts Sentry with the committed DSN, then the preview report', () => {
  const init = jest.mocked(Sentry.init);
  const report = jest.mocked(startReport);
  expect(init).toHaveBeenCalledWith(expect.objectContaining({ dsn: DSN }));
  expect(report).toHaveBeenCalledTimes(1);
  // The report wraps the error handler that Sentry set.
  expect(init.mock.invocationCallOrder[0]).toBeLessThan(report.mock.invocationCallOrder[0] ?? 0);
});

test('the root layout has the library put right', () => {
  expect(jest.mocked(library.start)).toHaveBeenCalledTimes(1);
});

const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

afterEach(() => {
  jest.restoreAllMocks();
  mockScreen.mockClear();
  if (environment === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
  else process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
});

async function screensOn(os: 'android' | 'ios', name: string) {
  jest.replaceProperty(Platform, 'OS', os);
  process.env.EXPO_PUBLIC_ENVIRONMENT = name;
  await render(createElement(Layout));
  return Object.fromEntries(mockScreen.mock.calls.map(([props]) => [props.name, props.options]));
}

// On GitHub's emulator a transition draws the player's web view frame by frame (#156).
test('"Your music" opens without a transition in a preview build on Android', async () => {
  expect(await screensOn('android', 'preview')).toEqual({
    index: { headerShown: false },
    music: { headerShown: false, animation: 'none' },
  });
});

test.each([
  ['a production build on Android', 'android', 'production'],
  ['a preview build on iOS', 'ios', 'preview'],
  ['a production build on iOS', 'ios', 'production'],
] as const)('"Your music" has the system’s transition in %s', async (_, os, name) => {
  expect(await screensOn(os, name)).toEqual({
    index: { headerShown: false },
    music: { headerShown: false },
  });
});
