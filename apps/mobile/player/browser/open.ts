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
