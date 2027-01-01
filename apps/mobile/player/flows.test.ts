// The smoke flows that GitHub runs on each push to develop (apps/mobile/.maestro/), read as the
// preview reads them. No flow can run here, so what the songs' flow presses and waits for is tried
// against the built page. See spec/SPEC.md, "Testing strategy".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pageLibrary } from '../../../packages/shared/src/library';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // each reading and each start of the page is a Node process of its own

const app = join(__dirname, '..');
const script = join(app, 'scripts', 'preview-report.mjs');
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;

type Flow = {
  name: string;
  text: string;
  screens: string[];
  smoke: boolean;
  /** Its tags can't be told apart, which the preview counts against it. */
  unsure: boolean;
  problems: string[];
};

let flows: Flow[] = [];

beforeAll(() => {
  const ran = runNode(
    `
      const { script, folder } = JSON.parse(process.argv[1]);
      const { readFlow, readFlows, readTags } = await import(script);
      const flows = [...readFlows(folder)].map(([name, text]) =>
        ({ name, text, ...readFlow(text), unsure: readTags(text).unsure }));
      process.stdout.write(JSON.stringify(flows));
    `,
    { script: pathToFileURL(script).href, folder: join(app, '.maestro') },
  );
  expect(ran.stderr).toBe('');
  flows = JSON.parse(ran.stdout) as Flow[];
});

/** A flow's steps, each as it is written, without the comments. */
const stepsOf = (text: string) =>
  (text.split(/^---$/m)[1] ?? '')
    .replace(/^\s*#.*\n/gm, '')
    .split(/^(?=- )/m)
    .map((step) => step.trim())
    .filter(Boolean);

/** A step that names no time: Maestro looks 17 seconds for what isn't there. */
const otherStep = 20_000;

/** The longest these steps may take. A `retry` may run its own steps again, each time in full. */
const longestOf = (steps: string[]): number =>
  steps.reduce((sum, step) => {
    const retry = /^- retry:\n {4}maxRetries: (\d+)\n {4}commands:\n/.exec(step);
    if (!retry) return sum + Number(/^ +timeout: (\d+)$/m.exec(step)?.[1] ?? otherStep);
    const own = step.slice(retry[0].length).replace(/^ {6}/gm, '');
    return sum + (1 + Number(retry[1])) * longestOf(stepsOf(`---\n${own}`));
  }, 0);

describe('the smoke flows', () => {
  test('have no problem', () => {
    expect(flows.map(({ name, problems, unsure }) => ({ name, problems, unsure }))).toEqual(
      flows.map(({ name }) => ({ name, problems: [], unsure: false })),
    );
  });

  test.each(['player', 'music', 'adding', 'player-failed'])('open the screen "%s"', (screen) => {
    expect(flows.filter((f) => f.smoke && f.screens.includes(screen))).not.toEqual([]);
  });

  test('each end within the time the preview gives them', () => {
    const given = /const FLOW_MINUTES = (\d+);/.exec(readFileSync(script, 'utf8'))?.[1];
    expect(given).toBeDefined();
    for (const { name, text } of flows) {
      const longest = longestOf(stepsOf(text));
      expect({ name, within: longest <= Number(given) * 60_000 }).toEqual({ name, within: true });
    }
  });
});

/** What a step does with the player: presses one of the app's buttons, or waits for a text. */
const buttonOf = (step: string) =>
  /^- tapOn:\n {4}text: (.+)\n {4}childOf:\n {6}id: buttons$/.exec(step)?.[1];
const saidOf = (step: string) =>
  /^- extendedWaitUntil:\n {4}visible:\n {6}id: said\n {6}text: '(.+)'/.exec(step)?.[1];

/** As Maestro matches a text: the whole of it, without case. */
const matches = (pattern: string, text: string) => new RegExp(`^(?:${pattern})$`, 'ims').test(text);

/** What the screen says at the start and after each of these buttons, on the page as the app has it. */
function says(buttons: string[]): string[] {
  const fromApp = {
    library: pageLibrary([], '1 GB'),
    site: null,
    saved: null,
    place: null,
    now: null,
  };
  const ran = runNode(
    `
      const { harness, options, buttons } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      await openPage(options);
      const hear = (type, more) => globalThis.hear({ v: 1, type, ...more });
      const press = (button) => {
        hear('press', { button, down: true });
        hear('press', { button, down: false });
      };
      const keys = {
        Up: () => hear('turn', { rows: -1 }),
        Down: () => hear('turn', { rows: 1 }),
        Select: () => press('select'),
        Menu: () => press('menu'),
      };
      const said = () => globalThis.posted.findLast(({ type }) => type === 'said').text;
      const texts = [said()];
      for (const button of buttons) {
        keys[button]();
        texts.push(said());
      }
      process.stdout.write(JSON.stringify(texts));
    `,
    { harness, options: { out: join(app, 'assets', 'player.html'), fromApp }, buttons },
  );
  expect(ran.stderr).toBe('');
  return JSON.parse(ran.stdout) as string[];
}

describe('"Your music"', () => {
  // On a busy simulator, the first tap after a launch can be lost: iOS cancels it (#145).
  const settles = '- waitForAnimationToEnd:\n    timeout: 15000';
  // A still screen doesn't always save the tap, so it is made once more if nothing opened (#148).
  const opens = [
    '- retry:',
    '    maxRetries: 1',
    '    commands:',
    '      - tapOn:',
    '          id: open-music',
    '      - assertVisible:',
    '          id: music',
  ].join('\n');
  // The preview counts a screen only for a step outside the `retry`.
  const shown = '- assertVisible:\n    id: music';

  test('is tapped once the screen has settled, and once more if it stayed shut', () => {
    const taps = flows.flatMap(({ name, text }) => {
      const steps = stepsOf(text);
      return steps.flatMap((step, at) =>
        step.includes('id: open-music')
          ? [{ name, before: steps[at - 1], step, after: steps[at + 1] }]
          : [],
      );
    });
    expect(taps.map(({ name }) => name).sort()).toEqual([
      'adding.yaml',
      'music.yaml',
      'play.yaml',
      'player-failed.yaml',
    ]);
    expect(taps).toEqual(
      taps.map(({ name }) => ({ name, before: settles, step: opens, after: shown })),
    );
  });
});

describe('player-failed.yaml', () => {
  const steps = () => stepsOf(flows.find((f) => f.name === 'player-failed.yaml')?.text ?? '');
  // A simulator can be so slow to start the page's process that both of the app's tries end first,
  // and the failed screen comes back. So "Try again" is tapped once more (#173).
  const tries = [
    '- retry:',
    '    maxRetries: 1',
    '    commands:',
    '      - tapOn:',
    '          id: try-again',
    '      - extendedWaitUntil:',
    '          visible:',
    '            id: player-ready',
    '          timeout: 60000',
  ].join('\n');

  test('taps "Try again", and once more if the player has not started', () => {
    expect(steps().filter((step) => step.includes('try-again'))).toEqual([tries]);
  });

  test('sees the failed screen before the two tries, and the player after them', () => {
    expect(steps().slice(-4)).toEqual([
      '- extendedWaitUntil:\n    visible:\n      id: player-failed\n    timeout: 60000',
      '- takeScreenshot: player-failed',
      tries,
      // The preview counts a screen only for a step outside the `retry`.
      '- assertVisible:\n    id: player-ready',
    ]);
  });

  // The second tap needs its button: the failed screen must be back when the first wait ends.
  test("waits longer for the player than the app's two tries take", () => {
    const watch = readFileSync(join(app, 'src', 'page', 'watch.ts'), 'utf8');
    const patience = /^const PATIENCE = ([\d_]+);$/m.exec(watch)?.[1]?.replaceAll('_', '');
    expect(patience).toBeDefined();
    const retry = steps().find((step) => step.startsWith('- retry:') && step.includes('try-again'));
    const wait = /^ +timeout: (\d+)$/m.exec(retry ?? '')?.[1];
    expect(Number(wait)).toBeGreaterThan(2 * Number(patience));
  });
});

describe('play.yaml', () => {
  const play = () => flows.find((f) => f.name === 'play.yaml');
  const steps = () => stepsOf(play()?.text ?? '');

  test('is a smoke flow of the player and "Your music"', () => {
    expect(play()).toMatchObject({ smoke: true, screens: ['player', 'music'] });
  });

  test('starts from a cleared state, with notifications allowed', () => {
    expect(steps()[0]).toBe(
      '- launchApp:\n    clearState: true\n    permissions:\n      notifications: allow',
    );
  });

  test('waits for the player, turns "Show buttons" on and goes back', () => {
    const before = steps().slice(1, steps().findIndex(saidOf));
    const named = before.map((step) => (/^ +id: (.+)$/m.exec(step) ?? /^- (\w+)/.exec(step))?.[1]);
    expect(named).toEqual([
      'player-ready',
      'waitForAnimationToEnd',
      'open-music',
      'music',
      'show-buttons',
      'close-music',
      'player',
    ]);
  });

  test("chooses a song with the app's buttons, and sees it named as playing", () => {
    const after = steps().slice(steps().findIndex(saidOf));
    const buttons = after.map(buttonOf).filter((button) => button !== undefined);
    const waits = after.map(saidOf).filter((pattern) => pattern !== undefined);
    expect(buttons.at(-1)).toBe('Select');
    // One wait before the first button, and one after each.
    expect(waits).toHaveLength(buttons.length + 1);

    const texts = says(buttons);
    waits.forEach((pattern, at) => {
      const text = texts[at] ?? '';
      expect({ pattern, text, seen: matches(pattern, text) }).toMatchObject({ seen: true });
    });

    const last = waits.at(-1) ?? '';
    const [, title] = /^Now Playing, (.+?), .+, playing/.exec(texts.at(-1) ?? '') ?? [];
    expect(title).toBeDefined();
    expect(last).toContain(title);
    // Maestro takes no note of case, so "Now Playing" alone must not pass for a song that plays.
    expect(matches(last, (texts.at(-1) ?? '').replace(/, playing/, ', paused'))).toBe(false);
  });
});
