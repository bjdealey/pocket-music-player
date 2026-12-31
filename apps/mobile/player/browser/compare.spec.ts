// Each model in each of its colors: the built page's picture is the site's own, in the same browser.
import type { Page } from '@playwright/test';
import { colorKeyOf, MODELS } from '../../../../generation.js';
import { expect, type InPage, open, test } from './open';
import { colorsOf, openSite } from './site';

/** How many of 255 one channel of a pixel may be apart before the pixel differs. */
const APART = 16;
/** How many of the pixels may differ, in percent. */
const MOST = 0.5;

test.use({
  // At the phone's two pixels for one, drawing all of them takes longer than player-page.yml allows.
  deviceScaleFactor: 1,
  colorScheme: 'light',
  contextOptions: { reducedMotion: 'reduce' },
});

type Box = { x: number; y: number; width: number; height: number };

/** What reading and counting pictures uses of a browser. This project has no types of its globals. */
type InBrowser = {
  document: {
    createElement(name: 'img'): {
      src: string;
      naturalWidth: number;
      naturalHeight: number;
      decode(): Promise<void>;
    };
    createElement(name: 'canvas'): {
      width: number;
      height: number;
      toDataURL(): string;
      getContext(type: '2d'): {
        fillStyle: string;
        fillRect(x: number, y: number, width: number, height: number): void;
        drawImage(image: unknown, x: number, y: number): void;
        getImageData(x: number, y: number, width: number, height: number): { data: Uint8Array };
      };
    };
  };
};

/**
 * How many percent of the pixels differ between two PNGs in base64, not counting those inside `skip`.
 * A canvas in the browser reads them. Pictures of different sizes differ altogether.
 */
function differing(page: Page, one: string, other: string, skip: Box | null = null) {
  return page.evaluate(
    async ({ one, other, skip, apart }) => {
      const { document } = globalThis as unknown as InBrowser;
      const read = async (base64: string) => {
        const picture = document.createElement('img');
        picture.src = `data:image/png;base64,${base64}`;
        await picture.decode();
        const { naturalWidth: width, naturalHeight: height } = picture;
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const context = canvas.getContext('2d');
        context.drawImage(picture, 0, 0);
        return { width, height, data: context.getImageData(0, 0, width, height).data };
      };
      const [a, b] = [await read(one), await read(other)];
      if (a.width !== b.width || a.height !== b.height) return 100;
      let compared = 0;
      let differ = 0;
      for (let y = 0; y < a.height; y++) {
        for (let x = 0; x < a.width; x++) {
          // A pixel that the box covers only in part is left out too.
          const isLeftOut =
            skip &&
            x + 1 > skip.x &&
            x < skip.x + skip.width &&
            y + 1 > skip.y &&
            y < skip.y + skip.height;
          if (isLeftOut) continue;
          compared++;
          const at = 4 * (y * a.width + x);
          for (let channel = at; channel < at + 3; channel++) {
            if (Math.abs((a.data[channel] ?? 0) - (b.data[channel] ?? 0)) <= apart) continue;
            differ++;
            break;
          }
        }
      }
      return (100 * differ) / compared;
    },
    { one, other, skip, apart: APART },
  );
}

/** The site's battery: half full, so that it is seen. WebKit has none of its own. */
function battery() {
  const half = Object.assign(new EventTarget(), { level: 0.5, charging: false });
  const { navigator } = globalThis as unknown as { navigator: object };
  Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(half) });
}

test('a pixel differs from 17 of 255 apart, and none inside the left out box', async ({ page }) => {
  // Ten pixels by ten of one gray, and the same with one channel of one pixel changed.
  const gray = (changed?: { x: number; y: number; to: number }) =>
    page.evaluate((changed) => {
      const { document } = globalThis as unknown as InBrowser;
      const canvas = Object.assign(document.createElement('canvas'), { width: 10, height: 10 });
      const context = canvas.getContext('2d');
      context.fillStyle = 'rgb(100, 100, 100)';
      context.fillRect(0, 0, 10, 10);
      if (changed) {
        context.fillStyle = `rgb(100, ${changed.to}, 100)`;
        context.fillRect(changed.x, changed.y, 1, 1);
      }
      return canvas.toDataURL().split(',')[1] ?? '';
    }, changed);
  const plain = await gray();
  const share = async (other: string, skip?: Box) => differing(page, plain, other, skip);

  expect(await share(plain)).toBe(0);
  expect(await share(await gray({ x: 2, y: 3, to: 116 }))).toBe(0); // 16 apart is not more than 16
  expect(await share(await gray({ x: 2, y: 3, to: 117 }))).toBe(1);
  expect(await share(await gray({ x: 2, y: 3, to: 83 }))).toBe(1); // darker as well
  // Left out, a pixel counts neither as one that differs nor as one that was compared.
  const skip = { x: 0, y: 5, width: 10, height: 5 };
  expect(await share(await gray({ x: 2, y: 7, to: 200 }), skip)).toBe(0);
  expect(await share(await gray({ x: 2, y: 3, to: 200 }), skip)).toBe(2);
});

for (const model of MODELS) {
  for (const color of colorsOf(model)) {
    test(`model ${model} in ${color} looks as on the site: at most ${MOST}% of pixels differ`, async ({
      context,
      page,
    }) => {
      // One clock for both, which stands still until the test moves it.
      await context.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
      await context.clock.pauseAt(new Date('2026-01-01T12:01:00Z'));
      await context.addInitScript(battery);
      const site = await context.newPage();
      const both = [site, page] as const;

      // Without the app's own data: only what the site itself keeps.
      const kept = { [colorKeyOf(model)]: color };
      await Promise.all([openSite(site, model, kept), open(page, model, kept)]);
      // Drawn, not the picture that stands in until it is.
      for (const each of both) await expect(each.locator('.stage')).toContainClass('modelled');
      // The site knows the color by this name: it would show its first in place of one it didn't.
      const shown = await site.evaluate(async () => {
        const address = './generation.js';
        return ((await import(address)) as { COLOR: string }).COLOR;
      });
      expect(shown).toBe(color);
      // The same for the page, which has its battery from the app.
      await page.evaluate(() => {
        const inPage = globalThis as unknown as InPage;
        inPage.hear({ v: 1, type: 'battery', level: 0.5, charging: false });
      });

      // The screen follows the battery and wakes, in steps as short as the page's clock takes.
      for (let step = 0; step < 3; step++) await context.clock.fastForward(200);

      // The captions are left out: where the site has them.
      const captions = await site.locator('.captions').boundingBox();
      expect(captions).not.toBeNull();
      const picture = async (of: Page) => (await of.screenshot()).toString('base64');
      const share = await differing(site, await picture(site), await picture(page), captions);
      test.info().annotations.push({ type: 'pixels that differ', description: `${share}%` });
      expect(share, 'percent of the pixels that differ').toBeLessThanOrEqual(MOST);

      // A press of Select: the screen reader is told the same, and something new.
      const before = (await site.locator('.spoken').textContent()) ?? '';
      await expect(page.locator('.spoken')).toHaveText(before);
      for (const each of both) await each.locator('[data-button=select]').click();
      await expect(site.locator('.spoken')).not.toHaveText(before);
      const after = (await site.locator('.spoken').textContent()) ?? '';
      await expect(page.locator('.spoken')).toHaveText(after);
    });
  }
}
