// The page as a preview build on Android has it (#169): its changes to the site's shader still make
// one that the browser takes, and the page says when the model is drawn. The app's tests see only the
// texts (src/page/boot.test.ts).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIGHTER, TELLS } from '../../src/page/preview';
import { expect, open, test, type InPage } from './open';

const built = () => readFileSync(join(__dirname, '..', '..', 'assets', 'player.html'), 'utf8');

// One of each front: ring buttons around the wheel, a row of buttons above it, and the click wheel.
for (const model of [1, 3, 5]) {
  test(`model ${model} is drawn, and said to be, as a preview build on Android has it`, async ({
    page,
  }) => {
    const changed = [...TELLS, ...LIGHTER].reduce(
      (text, [from, to]) => text.replace(from, () => to),
      built(),
    );
    await page.route('https://player.invalid/', (route) =>
      route.fulfill({ contentType: 'text/html; charset=utf-8', body: changed }),
    );
    await open(page, model);

    const posted = () => page.evaluate(() => (globalThis as unknown as InPage).posted);
    await expect.poll(posted).toContainEqual({ v: 1, type: 'firstDrawing', done: true });
    await expect(page.locator('.stage')).toContainClass('modelled');
    expect(await posted()).not.toContainEqual(expect.objectContaining({ type: 'failed' }));
  });
}
