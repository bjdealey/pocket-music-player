import type { Page } from '@playwright/test';
import { MODELS } from '../../../../generation.js';
import { expect, open, test, type InPage } from './open';

const stageOf = (page: Page) => page.locator('.stage');
const posted = (page: Page) => page.evaluate(() => (globalThis as unknown as InPage).posted);

test('a request, a page error and a policy violation are each noticed', async ({
  page,
  problems,
}) => {
  await open(page, 1);
  await expect(stageOf(page)).toContainClass('modelled');
  await page.evaluate(() => {
    const inPage = globalThis as unknown as {
      Image: new () => { src: string };
      location: { assign(address: string): void };
    };
    new inPage.Image().src = 'https://elsewhere.invalid/picture.png'; // the policy refuses it
    setTimeout(() => {
      throw new Error('from the test');
    });
    setTimeout(() => inPage.location.assign('own-app.html'), 100);
  });
  await expect
    .poll(() => [...problems].sort())
    .toEqual([
      'page error: from the test',
      'policy violation: img-src https://elsewhere.invalid/picture.png',
      'request: https://player.invalid/own-app.html',
    ]);
  problems.length = 0; // they were the test's own
});

for (const model of MODELS) {
  test(`model ${model} starts, draws and takes a press`, async ({ page }) => {
    await open(page, model);
    await expect.poll(() => posted(page)).toContainEqual({ v: 1, type: 'ready' });
    await expect(stageOf(page)).toContainClass('modelled');

    // What a screen reader is told of the player's screen.
    const spoken = page.locator('.spoken');
    await expect(spoken).not.toBeEmpty();
    const before = (await spoken.textContent()) ?? '';
    await page.locator('[data-button=select]').click();
    await expect(spoken).not.toHaveText(before);
    expect(await posted(page)).not.toContainEqual(expect.objectContaining({ type: 'failed' }));
  });
}

// The two ways the site has of changing the model: most need every module run again, and a pair
// with one body and screen turns into each other where it is.
const CHANGES = [
  { from: 'nano4', to: 'nano2', name: 'Nano 2', anew: true, how: 'with its modules loaded again' },
  { from: 'mini', to: 'mini2', name: 'Mini 2', anew: false, how: 'without loading modules again' },
];

for (const { from, to, name, anew, how } of CHANGES) {
  test(`${from} changes to ${to} on the open page, ${how}`, async ({ page }) => {
    const stage = stageOf(page);
    await open(page, from);
    await expect(stage).toContainClass('modelled');
    const old = await stage.screenshot();

    await page.evaluate((model) => {
      const inPage = globalThis as unknown as InPage & { first: InPage['host'] };
      const { host } = inPage;
      inPage.first = host;
      host.act(() => {
        host.ipod.simulator.request = { model };
      });
    }, name);
    // A start of the modules makes a new player. Without one, the first goes on.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const inPage = globalThis as unknown as InPage & { first: InPage['host'] };
          return inPage.host !== inPage.first;
        }),
      )
      .toBe(anew);

    await expect(page.locator('html')).toContainClass(to);
    await expect(stage).toContainClass('modelled');
    await expect(page.locator('.before')).toHaveCount(0); // the old model's picture has faded
    // It draws: the stage is not as it was, nor as it is with the model's canvas left out.
    await expect.poll(async () => old.equals(await stage.screenshot())).toBe(false);
    const shown = await stage.screenshot();
    const without = await stage.screenshot({ style: '.body { visibility: hidden }' });
    expect(shown.equals(without)).toBe(false);
  });
}
