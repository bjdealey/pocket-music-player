// @ts-check
import { fileURLToPath } from 'node:url';
import expoPreset from 'jest-expo/jest-preset.js';

// The tags' parser and what it uses are ES modules, which Jest loads only once Babel has read them.
// Everything else stays as jest-expo has it.
const esModules = [
  'music-metadata',
  'strtok3',
  'token-types',
  '@tokenizer',
  '@borewit',
  'media-typer',
  'win-guid',
];
const transformIgnorePatterns = expoPreset.transformIgnorePatterns.map((pattern) =>
  pattern.replace('(?!(', `(?!(${esModules.join('|')}|`),
);
// music-metadata loads each parser with import(), which Metro takes as it is but Jest can't run.
const [babelJest, babelOptions] = expoPreset.transform['\\.[jt]sx?$'];
const dynamicImport = fileURLToPath(import.meta.resolve('@babel/plugin-transform-dynamic-import'));
const transform = {
  '/node_modules/music-metadata/.+\\.js$': [
    babelJest,
    { ...babelOptions, plugins: [dynamicImport] },
  ],
};

/** @type {import('jest').Config} */
export default {
  // The player page is not committed, so it is made before the tests: build-player.mjs's default export.
  globalSetup: '<rootDir>/scripts/build-player.mjs',
  projects: [
    {
      displayName: 'app',
      preset: 'jest-expo',
      transformIgnorePatterns,
      transform,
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
