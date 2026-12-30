// `player:test`: the built player page in the two browser engines, Chromium for Android's web view
// and WebKit for the iPhone's.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  // The page is not committed, so it is made before the tests: build-player.mjs's default export.
  globalSetup: '../../scripts/build-player.mjs',
  fullyParallel: true,
  // One at a time on GitHub's machines, which have no graphics chip either: two pages drawing at once
  // took so long that one test ran out of time. https://playwright.dev/docs/ci#workers
  workers: process.env.CI ? 1 : undefined,
  // Without a graphics chip a model takes seconds to draw, and holds up all else in its page.
  timeout: 120_000,
  expect: { timeout: 45_000 },
  forbidOnly: Boolean(process.env.CI),
  // What player-page.yml uploads when a test fails: a report, with a picture of each failed page.
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    viewport: { width: 390, height: 800 }, // a phone's
    deviceScaleFactor: 2,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        // 3D graphics drawn by the processor, for machines without a graphics chip.
        launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] },
      },
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
});
