// @ts-check
/** @type {import('jest').Config} */
export default {
  // The player page is not committed, so it is made before the tests: build-player.mjs's default export.
  globalSetup: '<rootDir>/scripts/build-player.mjs',
  projects: [
    {
      displayName: 'app',
      preset: 'jest-expo',
      // The shared code is a root too, so that a change there runs the app tests that use it. Its own
      // tests run on Vitest. Keep a setup file out of src/ (say, jest.setup.ts beside this file): then a
      // change to it runs every test.
      roots: ['<rootDir>/src', '<rootDir>/../../packages'],
      testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
    },
    {
      // What makes the player page, and what goes into it. Plain Node, without React Native.
      displayName: 'page',
      testEnvironment: 'node',
      roots: ['<rootDir>/player', '<rootDir>/scripts'],
      testMatch: ['<rootDir>/{player,scripts}/**/*.test.ts'],
      transform: { '\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
    },
  ],
};
