import { test as base, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export { expect };

/** The address the app gives the page. Nothing is there: the test answers it with the built page. */
const ADDRESS = 'https://player.invalid/';
const PAGE = join(__dirname, '..', '..', 'assets', 'player.html');

/** What the listener for violations uses in the page. */
type Violations = {
  violated(what: string): void;
  document: {
    addEventListener(
      type: 'securitypolicyviolation',
      listener: (event: { violatedDirective: string; blockedURI: string }) => void,
    ): void;
  };
};

/** What putting the settings in place uses in the page. */
type Settings = {
  location: { href: string };
  localStorage: { setItem(key: string, value: string): void };
};

/** What a test uses of the page's globals. This project has no types of a browser's. */
export type InPage = {
  /** What the page would send the app: page.js keeps it here where there is no app. */
  posted?: { type: string }[];
  /** The app's way to the page. */
  hear(message: object): void;
  /** The running player, which host.js takes its messages to. */
  host: {
    act(change: () => void): void;
    ipod: { simulator: { request: { model: string } | null } };
  };
};

/**
 * Playwright's test, failing over anything that the page must not do: ask for something from anywhere,
 * end in an error of its own, or try what its content policy refuses.
 */
export const test = base.extend<{ problems: string[] }>({
  // What it did of those. Only the test of these checks themselves empties the list.
  problems: [
    async ({ context }, use) => {
      const problems: string[] = [];
      let served = false;
      // Every request but the first for the page: a second one would be the page loading itself again.
      await context.route('**/*', (route) => {
        const address = route.request().url();
        // The page's own modules, in its memory. Chromium doesn't bring them here, but WebKit does.
        if (address.startsWith('blob:')) return route.continue();
        if (address === ADDRESS && !served) {
          served = true;
          return route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: readFileSync(PAGE, 'utf8'),
          });
        }
        problems.push(`request: ${address}`);
        return route.abort();
      });
      context.on('weberror', (found) => problems.push(`page error: ${found.error().message}`));
      await context.exposeFunction('violated', (what: string) =>
        problems.push(`policy violation: ${what}`),
      );
      await context.addInitScript(() => {
        const inPage = globalThis as unknown as Violations;
        inPage.document.addEventListener('securitypolicyviolation', (event) => {
          inPage.violated(`${event.violatedDirective} ${event.blockedURI}`);
        });
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true }, // for every test, whether it names them or not
  ],
});

/** One finger on the glass, which can stay there and move: Playwright itself only taps. */
export type Finger = {
  down(x: number, y: number): Promise<void>;
  move(x: number, y: number): Promise<void>;
  up(): Promise<void>;
};

/** What a finger made in the page uses of it. */
type Glass = {
  document: { elementFromPoint(x: number, y: number): Touched | null };
  Element: { prototype: { setPointerCapture(this: Touched, id: number): void } };
  PointerEvent: new (type: string, init: object) => object;
  /** What the finger is on, and where. */
  touching?: { on: Touched; x: number; y: number } | undefined;
};
type Touched = { dispatchEvent(event: object): boolean };

/** A number that no finger or mouse of the browser's own has. */
const FINGER = 7;

export async function fingerOn(page: Page): Promise<Finger> {
  if (page.context().browser()?.browserType().name() === 'chromium') {
    // Chromium takes touches by its own protocol, and does with them what it does with a screen's.
    const protocol = await page.context().newCDPSession(page);
    const touch = async (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      touchPoints: { x: number; y: number }[],
    ) => {
      await protocol.send('Input.dispatchTouchEvent', { type, touchPoints });
    };
    return {
      down: (x, y) => touch('touchStart', [{ x, y }]),
      move: (x, y) => touch('touchMove', [{ x, y }]),
      up: () => touch('touchEnd', []),
    };
  }

  // WebKit has no such way in: the pointer events of a finger are made in the page. As with a real
  // one, they go to what is under it when it comes down, until an element takes them for itself.
  await page.evaluate((id) => {
    const inPage = globalThis as unknown as Glass;
    const { prototype } = inPage.Element;
    const capture = prototype.setPointerCapture;
    // The browser knows no finger of this number, and would refuse to give it to an element.
    prototype.setPointerCapture = function (pointerId) {
      if (pointerId !== id) capture.call(this, pointerId);
      else if (inPage.touching) inPage.touching.on = this;
    };
  }, FINGER);
  const event = (type: 'pointerdown' | 'pointermove' | 'pointerup', to?: [number, number]) =>
    page.evaluate(
      ({ type, to, id }) => {
        const inPage = globalThis as unknown as Glass;
        if (type === 'pointerdown' && to) {
          const on = inPage.document.elementFromPoint(...to);
          if (!on) throw new Error(`nothing to touch at ${to.join(', ')}`);
          inPage.touching = { on, x: to[0], y: to[1] };
        }
        const touching = inPage.touching;
        if (!touching) throw new Error(`${type} without a finger down`);
        if (to) [touching.x, touching.y] = to;
        touching.on.dispatchEvent(
          new inPage.PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: id,
            pointerType: 'touch',
            isPrimary: true,
            button: type === 'pointermove' ? -1 : 0,
            buttons: type === 'pointerup' ? 0 : 1,
            clientX: touching.x,
            clientY: touching.y,
          }),
        );
        if (type === 'pointerup') inPage.touching = undefined;
      },
      { type, to, id: FINGER },
    );
  return {
    down: (x, y) => event('pointerdown', [x, y]),
    move: (x, y) => event('pointermove', [x, y]),
    up: () => event('pointerup'),
  };
}

/** Gives the page at `address` this as the site's settings, before its first script reads them. */
export async function keep(page: Page, address: string, settings: object) {
  await page.addInitScript(
    ({ address, settings }) => {
      // Not on the browser's own page for an address it could not load, which has no storage.
      const inPage = globalThis as unknown as Settings;
      if (inPage.location.href === address) inPage.localStorage.setItem('ipod-1g', settings);
    },
    { address, settings: JSON.stringify(settings) },
  );
}

/** Opens the page as a phone would that last showed this model, with whatever else it had kept. */
export async function open(page: Page, model: string | number, kept: object = {}) {
  await keep(page, ADDRESS, { model, ...kept });
  await page.goto(ADDRESS);
}
