import { beforeEach, expect, jest, test } from '@jest/globals';
import * as Sentry from '@sentry/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { models, reportPageFailed, reportProblem, tagPlayer, type Problem } from './report';

jest.mock('@sentry/react-native', () => ({ captureMessage: jest.fn(), setTag: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
});

const sent = () => JSON.stringify(jest.mocked(Sentry.captureMessage).mock.calls);
const tags = () => jest.mocked(Sentry.setTag).mock.calls;

test('reports a problem with its code and the kind of file', () => {
  reportProblem({ code: 'read-failed', format: 'mp3' });

  expect(jest.mocked(Sentry.captureMessage).mock.calls).toEqual([
    [
      'Problem read-failed (mp3)',
      { level: 'error', fingerprint: ['problem', 'read-failed', 'mp3'] },
    ],
  ]);
});

test('reports a tap that could not be given by its own code', () => {
  reportProblem({ code: 'haptics-failed', format: 'other' });

  expect(sent()).toContain('Problem haptics-failed (other)');
});

test('reports a permission question that could not be put', () => {
  reportProblem({ code: 'permission-failed', format: 'other' });

  expect(sent()).toContain('Problem permission-failed (other)');
});

test.each(['battery-failed', 'motion-failed'] as const)(
  'reports a sensor call that failed as %s',
  (code) => {
    reportProblem({ code, format: 'other' });

    expect(sent()).toContain(`Problem ${code} (other)`);
  },
);

test.each(['awake-failed', 'add-failed', 'accessibility-failed'] as const)(
  'reports %s by its code',
  (code) => {
    reportProblem({ code, format: 'other' });

    expect(sent()).toContain(`Problem ${code} (other)`);
  },
);

test('reports settings that can’t be read as settings-unreadable', () => {
  reportProblem({ code: 'settings-unreadable', format: 'json' });

  expect(sent()).toContain('Problem settings-unreadable (json)');
});

test('sends a problem that repeats only once, for each code and kind of file', () => {
  // As for each song of a folder that can't be written.
  for (let song = 0; song < 3; song++) reportProblem({ code: 'delete-failed', format: 'wav' });
  reportProblem({ code: 'delete-failed', format: 'flac' });
  reportProblem({ code: 'write-failed', format: 'wav' });

  expect(jest.mocked(Sentry.captureMessage).mock.calls.map(([text]) => text)).toEqual([
    'Problem delete-failed (wav)',
    'Problem delete-failed (flac)',
    'Problem write-failed (wav)',
  ]);
});

test('reports how many with a problem, and takes nothing but a count for it', () => {
  reportProblem({ code: 'song-unplayable', format: 'flac' }, 3);
  reportProblem({ code: 'song-unplayable', format: 'flac' }, 'My Song' as unknown as number);

  const [first, second] = jest.mocked(Sentry.captureMessage).mock.calls;
  expect(first?.[1]).toMatchObject({ tags: { count: 3 } });
  expect(second?.[1]).not.toHaveProperty('tags');
  expect(sent()).not.toContain('My Song');
});

test('takes, by its types, only codes and kinds of file from the lists', () => {
  // Each line stops the type check once any text is taken in its place.
  const code: string extends Problem['code'] ? never : true = true;
  const format: string extends Problem['format'] ? never : true = true;
  const taken: keyof Problem extends 'code' | 'format' ? true : never = true;

  expect([code, format, taken]).toEqual([true, true, true]);
});

test('takes, when it runs, only codes and kinds of file from the lists', () => {
  const problem = {
    code: 'My Song could not be read',
    format: '/music/My Song.mp3',
    name: 'My Song',
  };

  reportProblem(problem as unknown as Problem);

  expect(sent()).toContain('Problem unknown (other)');
  expect(sent()).not.toContain('My Song');
});

test('reports a failed page by its reason alone', () => {
  reportPageFailed('graphics');
  reportPageFailed('script');

  expect(jest.mocked(Sentry.captureMessage).mock.calls).toEqual([
    ['Page failed (graphics)', { level: 'error', fingerprint: ['page-failed', 'graphics'] }],
    ['Page failed (script)', { level: 'error', fingerprint: ['page-failed', 'script'] }],
  ]);
});

test('reports a lost page as a warning, and the giving up on it as an error', () => {
  reportPageFailed('lost');
  reportPageFailed('gave-up');

  expect(jest.mocked(Sentry.captureMessage).mock.calls).toEqual([
    ['Page failed (lost)', { level: 'warning', fingerprint: ['page-failed', 'lost'] }],
    ['Page failed (gave-up)', { level: 'error', fingerprint: ['page-failed', 'gave-up'] }],
  ]);
});

test('reports no text given as the reason of a failed page', () => {
  reportPageFailed('My Song' as 'script');

  expect(sent()).toContain('Page failed (unknown)');
  expect(sent()).not.toContain('My Song');
});

test('tags the model, whose songs they are, about how many, and the dropped messages', () => {
  tagPlayer({ model: 'nano3', own: true, songs: 437, dropped: 3 });

  expect(tags()).toEqual([
    ['model', 'nano3'],
    ['library', 'own'],
    ['songs', '400'],
    ['dropped_messages', 3],
  ]);
});

test('tags only what it is given', () => {
  tagPlayer({ own: false });

  expect(tags()).toEqual([['library', 'invented']]);
});

test.each([
  [0, '0'],
  [7, '10'],
  [43, '40'],
  [99, '100'],
  [1499, '1000'],
  [5432, '5000'],
])('tags %d songs as %s', (songs, rounded) => {
  tagPlayer({ songs });

  expect(tags()).toEqual([['songs', rounded]]);
});

test('tags nothing that is not a model, a yes or no, or a count', () => {
  tagPlayer({
    model: 'My Song',
    own: 'My Song' as unknown as boolean,
    songs: 'My Song' as unknown as number,
    dropped: -1,
  });
  tagPlayer({ songs: Number.NaN, dropped: 1.5 });

  expect(tags()).toEqual([]);
});

test("knows the models of the site, as the site's own list has them", () => {
  const site = readFileSync(join(__dirname, '../../../generation.js'), 'utf8');
  const list = /export const MODELS = \[([^\]]*)\]/.exec(site)?.[1] ?? '';

  expect(models).toEqual(list.split(',').map((model) => model.trim().replace(/'/g, '')));
});
