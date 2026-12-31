// By touch: the wheel, the buttons, Hold, turning the body and the plugs (spec R1.3), and the same on
// the picture that stands in without 3D graphics (R1.10). Also that less motion is heeded, and that a
// large library is taken quickly.
import type { Locator, Page } from '@playwright/test';
import { expect, type Finger, fingerOn, type InPage, open, test } from './open';

test.use({
  hasTouch: true,
  // At the phone's two pixels for one, drawing takes so long that a test could run out of time.
  deviceScaleFactor: 1,
});

/** A turning wheel, touch buttons and a click wheel. */
const MODELS = [1, 3, 5];

/** Degrees of the wheel: more than the 15 of one row, and fewer than two. */
const ROW = 17;
/** Milliseconds between the moves of a finger on the wheel, so slow that each row is one. */
const SLOWLY = 150;

const stageOf = (page: Page) => page.locator('.stage');
const posted = (page: Page) => page.evaluate(() => (globalThis as unknown as InPage).posted ?? []);
/** The message of a noise, with whatever else is asked of it. */
const noise = (name: string, also: object = {}) =>
  expect.objectContaining({ v: 1, type: 'noise', name, ...also }) as unknown;
const FELT = { felt: true };
const clicksOf = async (page: Page) =>
  (await posted(page)).filter((message) => 'name' in message && message.name === 'click').length;

/** What a screen reader is told of the player's screen: in a menu, its title and the marked row. */
const spokenOn = async (page: Page) => (await page.locator('.spoken').textContent()) ?? '';
const titleOn = async (page: Page) => (await spokenOn(page)).split(', ')[0];
const rowOn = async (page: Page) => (await spokenOn(page)).split(', ')[1];

async function boxOf(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not shown`);
  return { ...box, middle: [box.x + box.width / 2, box.y + box.height / 2] as const };
}

/** Puts the finger down, takes it through the places one after another, and lifts it. */
async function drag(
  page: Page,
  finger: Finger,
  [start, ...places]: (readonly [number, number])[],
  pause: number,
) {
  if (!start) return;
  await finger.down(...start);
  for (const place of places) {
    await finger.move(...place);
    await page.waitForTimeout(pause);
  }
  await finger.up();
}

/** Draws the finger round the wheel, clockwise from its top, so many rows, one move for each. */
async function turn(page: Page, finger: Finger, rows = 1) {
  const select = await boxOf(page, '[data-button=select]');
  const wheel = await boxOf(page, '.wheel');
  const [x, y] = select.middle;
  const radius = (select.width + wheel.width) / 4; // half way from Select to the wheel's edge
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)] as const;
  };
  const places = Array.from({ length: rows + 1 }, (_, moved) => at(-90 + ROW * moved));
  await drag(page, finger, places, SLOWLY);
}

/** Turns row by row until this one is marked. */
async function turnTo(page: Page, finger: Finger, row: string) {
  for (let turns = 0; turns < 12 && (await rowOn(page)) !== row; turns++) await turn(page, finger);
  expect(await rowOn(page)).toBe(row);
}

const tapSelect = (page: Page) => page.locator('[data-button=select]').tap();

/** Menu is at the top of its button, which on most models goes all round the wheel. */
async function tapMenu(page: Page) {
  const { width, height } = await boxOf(page, '[data-button=menu]');
  await page.locator('[data-button=menu]').tap({ position: { x: width / 2, y: height * 0.08 } });
}

/** A turn moves the row, Select opens it and Menu goes back, each with its noise. */
async function turnsAndPresses(page: Page) {
  const finger = await fingerOn(page);
  const main = await titleOn(page);
  const first = await rowOn(page);

  // Two rows: on a slow machine a click wheel can take the finger, before its first move, for one
  // that presses, and the noise of that press is then in place of the first row's click.
  await turn(page, finger, 2);
  const second = await rowOn(page);
  expect(second).not.toBe(first);
  expect(await posted(page)).toContainEqual(noise('click', FELT));

  await tapSelect(page);
  await expect.poll(() => titleOn(page)).toBe(second);
  expect(await posted(page)).toContainEqual(noise('selectDown', FELT));

  await tapMenu(page);
  await expect.poll(() => titleOn(page)).toBe(main);
  expect(await posted(page)).toContainEqual(noise('menuDown', FELT));
}

/** A place on the body with no control on it, facing front or turned a little. */
async function bodyOf(page: Page) {
  const { middle, height } = await boxOf(page, '.grab');
  return [middle[0], middle[1] - 0.1 * height] as const;
}

/** Drags the body by so many pixels, and holds still before lifting, so that it doesn't run on. */
async function dragBody(page: Page, finger: Finger, across: number, down: number) {
  const [x, y] = await bodyOf(page);
  // Few moves, since the model is drawn anew after each.
  const places = [0, 0.5, 1, 1].map((part) => [x + across * part, y + down * part] as const);
  await drag(page, finger, places, 100);
}

/** Far enough down to see the top edge, where the first model's switch and ports are. */
const showTop = (page: Page, finger: Finger) => dragBody(page, finger, 0, 125);

async function tapBodyTwice(page: Page) {
  const [x, y] = await bodyOf(page);
  // Sent together: a model can take so long to draw that a second tap sent after it comes too late.
  await Promise.all([page.touchscreen.tap(x, y), page.touchscreen.tap(x, y)]);
}

/** How far the body is turned one way, in degrees. */
const turnedBy = async (page: Page, way: 'yaw' | 'pitch') =>
  Number(new RegExp(`--${way}: (-?[\\d.]+)deg`).exec(await styleOf(page.locator('.ipod')))?.[1]);
const styleOf = async (element: Locator) => (await element.getAttribute('style')) ?? '';

/** The model is drawn, so a finger can turn it. */
async function start(page: Page, model: number) {
  await open(page, model);
  await expect(stageOf(page)).toContainClass('modelled');
}

for (const model of MODELS) {
  test(`model ${model}: a turn moves the row and a press opens it, with their noises`, async ({
    page,
  }) => {
    await start(page, model);
    await turnsAndPresses(page);
  });
}

test('dragging the body turns it, and two taps bring back the front', async ({ page }) => {
  await start(page, 1);
  const finger = await fingerOn(page);

  await dragBody(page, finger, 100, 0);
  await expect(stageOf(page)).not.toContainClass('square');
  expect(await turnedBy(page, 'yaw')).toBeGreaterThan(30);

  await tapBodyTwice(page);
  await expect(stageOf(page)).toContainClass('square');

  await showTop(page, finger);
  await expect(stageOf(page)).not.toContainClass('square');
  expect(await turnedBy(page, 'pitch')).toBeLessThan(-40);

  await tapBodyTwice(page);
  await expect(stageOf(page)).toContainClass('square');
});

test('Hold stops the wheel', async ({ page }) => {
  test.slow(); // the body is turned there and back twice, and drawn all the way
  await start(page, 1);
  const finger = await fingerOn(page);
  const hold = page.locator('#hold');
  const switchHold = async () => {
    await showTop(page, finger);
    await hold.tap();
    await tapBodyTwice(page);
    await expect(stageOf(page)).toContainClass('square');
  };

  await switchHold();
  await expect(hold).toHaveAttribute('aria-checked', 'true');
  const spoken = await spokenOn(page);
  const clicks = await clicksOf(page);
  await turn(page, finger);
  await turn(page, finger);
  expect(await spokenOn(page)).toBe(spoken);
  expect(await clicksOf(page)).toBe(clicks);

  // Let go of, the same turn moves the row.
  await switchHold();
  await expect(hold).toHaveAttribute('aria-checked', 'false');
  await turn(page, finger);
  expect(await spokenOn(page)).not.toBe(spoken);
});

test('a tap on the port puts the cable in, and pulling takes it out', async ({ page }) => {
  test.slow(); // a cord swings until it hangs still, and every frame of that is drawn
  await start(page, 1);
  const finger = await fingerOn(page);
  const port = page.locator('.port[data-plug=cable]');
  const plug = page.locator('.plug[data-plug=cable]');
  await showTop(page, finger);

  await port.tap();
  await expect(port).toHaveAttribute('aria-checked', 'true');
  await expect(plug).toBeVisible();
  await expect.poll(() => posted(page)).toContainEqual(noise('cableIn'));
  await page.waitForTimeout(500); // the rest of its way in

  // Pulls up, the way out of the top edge.
  const pull = async (pixels: number) => {
    const [x, y] = (await boxOf(page, '.plug[data-plug=cable]')).middle;
    const places = [0, 0.5, 1].map((part) => [x, y - pixels * part] as const);
    await drag(page, finger, places, 100);
  };
  // A short tug is no tap, and the plug goes back in.
  await pull(12);
  await expect(port).toHaveAttribute('aria-checked', 'true');

  await pull(150);
  await expect(port).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => posted(page)).toContainEqual(noise('cableOut'));
  await expect(plug).toBeHidden();
});

/** Has the page's canvases refuse 3D graphics, as a phone without them does. */
function withoutWebGL() {
  type Canvas = { getContext(type: string, ...rest: unknown[]): unknown };
  const { prototype } = (globalThis as unknown as { HTMLCanvasElement: { prototype: Canvas } })
    .HTMLCanvasElement;
  const get = prototype.getContext;
  prototype.getContext = function (type, ...rest) {
    return type.includes('webgl') ? null : get.call(this, type, ...rest);
  };
}

for (const model of MODELS) {
  test(`without 3D graphics model ${model} shows its picture, and its wheel and Select work`, async ({
    page,
  }) => {
    await page.addInitScript(withoutWebGL);
    await open(page, model);
    await expect
      .poll(() => posted(page))
      .toContainEqual({ v: 1, type: 'failed', reason: 'graphics' });
    await expect(stageOf(page)).not.toContainClass('modelled');

    const front = page.locator('.front');
    await expect(front).toHaveCSS('background-image', /^url\("data:image\/webp;base64,/);
    // It is seen: the front is not as it is with the picture taken from it.
    const shown = await front.screenshot();
    const without = await front.screenshot({ style: '.front { background: none !important }' });
    expect(shown.equals(without)).toBe(false);

    await turnsAndPresses(page);
  });
}

test.describe('with less motion asked for', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('a turn to another view and a change of size are there at once', async ({ page }) => {
    await start(page, 1);

    // All in one go in the page, so that no frame comes between the asking and the looking.
    const after = await page.evaluate(() => {
      type Shown = { style: { getPropertyValue(name: string): string } };
      const { document, host } = globalThis as unknown as InPage & {
        document: {
          body: Shown;
          querySelector(selector: string): Shown;
          querySelectorAll(selector: string): { length: number };
          getAnimations(): unknown[];
        };
      };
      const ask = (request: object) =>
        host.act(() => Object.assign(host.ipod.simulator, { request }));
      const yaw = () => document.querySelector('.ipod').style.getPropertyValue('--yaw');
      const size = () => document.body.style.getPropertyValue('--mm');

      ask({ view: 'Back' });
      const turned = yaw();
      const before = size();
      ask({ size: 'Fill Screen' });
      return {
        turned,
        front: yaw(),
        grew: parseFloat(size()) > parseFloat(before),
        // The picture of how it was, and what would move it and the model.
        pictures: document.querySelectorAll('.before').length,
        animations: document.getAnimations().length,
      };
    });

    // Fill Screen shows the front, so the player is turned once more, also at once.
    expect(after).toEqual({
      turned: '-180deg',
      front: '0deg',
      grew: true,
      pictures: 0,
      animations: 0,
    });
  });
});

/** As the app does: at `ready` it sends the library, here of so many songs of the listener's own. */
function appWithSongs(count: number) {
  const digits = (n: number, length: number) => String(n).padStart(length, '0');
  const songs = Array.from({ length: count }, (_, n) => ({
    id: `00000000-0000-4000-8000-${digits(n, 12)}`,
    title: `Song ${digits(n, 4)}`,
    artist: `Artist ${digits(Math.floor(n / 25), 3)}`,
    mainArtist: `Artist ${digits(Math.floor(n / 25), 3)}`,
    album: `Album ${digits(Math.floor(n / 10), 3)}`,
    seconds: 200,
    hasCover: false,
  }));
  const library = { own: true, songs, recent: songs.slice(0, 50).map(({ id }) => id) };
  const inPage = globalThis as unknown as InPage & {
    ReactNativeWebView: { postMessage(json: string): void };
    performance: { now(): number };
    /** Milliseconds from `ready` until the page had the library. */
    took?: number;
  };
  inPage.posted = [];
  inPage.ReactNativeWebView = {
    postMessage(json) {
      const message = JSON.parse(json) as { type: string };
      inPage.posted?.push(message);
      if (message.type !== 'ready') return;
      const at = inPage.performance.now();
      // Not from inside the page's own call: the app answers later.
      setTimeout(() => {
        inPage.hear({ v: 1, type: 'library', library: { ...library, available: '12.3 GB' } });
        inPage.took = inPage.performance.now() - at;
      });
    },
  };
}

test('5,000 songs are there within 2 seconds of ready, and Songs opens', async ({ page }) => {
  // Without a model: GitHub's machines have no graphics chip, and take seconds to draw its first
  // picture, which would be counted with the songs.
  await page.addInitScript(withoutWebGL);
  await page.addInitScript(appWithSongs, 5000);
  await open(page, 1);
  const took = () => page.evaluate(() => (globalThis as unknown as { took?: number }).took);
  await expect.poll(took).toBeDefined();
  expect(await took()).toBeLessThanOrEqual(2000);

  const finger = await fingerOn(page);
  await turnTo(page, finger, 'Songs');
  await tapSelect(page);
  await expect.poll(() => titleOn(page)).toBe('Songs');
  expect(await rowOn(page)).toBe('Song 0000');

  // All of them are there, as About counts them.
  await tapMenu(page);
  await turnTo(page, finger, 'About');
  await tapSelect(page);
  await expect.poll(() => spokenOn(page)).toContain('Songs, 5000');
});
