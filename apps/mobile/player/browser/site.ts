// The owner's site as it is at the repo's root, for the built page to be compared with. Its files are
// read and never written.
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { keep } from './open';

const ROOT = join(__dirname, '..', '..', '..', '..');
/** Where the test serves the site from. Nothing is there. */
const SITE = 'https://site.invalid/';

/** Opens the site as `open` opens the page. */
export async function openSite(page: Page, model: string | number, kept: object = {}) {
  // A route of the page's own comes before the one that refuses all requests.
  await page.route(`${SITE}**`, (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ path: join(ROOT, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });
  await keep(page, SITE, { model, ...kept });
  await page.goto(SITE);
}

// The list of each model's colors is not exported, and the module works out the colors of one model
// as it loads. So it is run anew for each model, as plain script: it imports nothing.
const GENERATION = readFileSync(join(ROOT, 'generation.js'), 'utf8').replace(/^export /gm, '');

/** The colors that the site's module gives a model. */
export function colorsOf(model: string | number): string[] {
  const localStorage = { getItem: () => JSON.stringify({ model }) };
  return runInNewContext(`${GENERATION}\nCOLORS`, { localStorage }) as string[];
}
