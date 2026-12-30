import { afterAll, describe, expect, jest, test } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

jest.setTimeout(30_000); // each check is a few processes of its own

const root = join(__dirname, '..', '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

/** The workflow without its comments, which may name what it must not use. */
const workflow = () => read('.github/workflows/player-page.yml').replace(/^\s*#.*$/gm, '');

/** The lines under a key, up to the next that is no further in than the key is. */
function block(text: string, key: string, indent = 0) {
  const lines = text.split('\n');
  const at = lines.indexOf(`${' '.repeat(indent)}${key}:`);
  if (at < 0) return '';
  const after = lines.slice(at + 1);
  const end = after.findIndex((line) => line.trim() !== '' && line.search(/\S/) <= indent);
  return after
    .slice(0, end < 0 ? undefined : end)
    .filter((line) => line.trim() !== '')
    .join('\n');
}

/** Each action a workflow uses, with the versions of it. */
function actions(text: string) {
  const found: Record<string, Set<string>> = {};
  for (const [, name = '', version = ''] of text.matchAll(/uses: ([^@\s]+)@(\S+)/g)) {
    (found[name] ??= new Set()).add(version);
  }
  return found;
}

describe('player-page.yml', () => {
  test('runs for pull requests that touch the site or the page', () => {
    const paths = block(block(workflow(), 'on'), 'pull_request', 2);
    expect([...paths.matchAll(/^ {6}- '?([^'\n]+?)'?$/gm)].map(([, path]) => path)).toEqual([
      '*.js',
      'index.html',
      '*.webp',
      'apps/mobile/player/**',
      'apps/mobile/scripts/build-player.mjs',
      'packages/shared/src/bridge.ts',
      'pnpm-lock.yaml',
      '.github/workflows/player-page.yml',
    ]);
  });

  test('runs for each push to develop, and for nothing else', () => {
    const on = block(workflow(), 'on');
    expect(block(on, 'push', 2).trim()).toBe('branches: [develop]');
    expect([...on.matchAll(/^ {2}(\w+):/gm)].map(([, name]) => name)).toEqual([
      'pull_request',
      'push',
    ]);
    expect(workflow()).not.toContain('pull_request_target');
  });

  test('can only read the repository, and has no secret', () => {
    const text = workflow();
    expect(block(text, 'permissions').trim()).toBe('contents: read');
    expect(text.match(/permissions/g)).toHaveLength(1); // no job asks for more
    expect(text).not.toMatch(/secrets|github\.token|GITHUB_TOKEN/i);
  });

  test('limits the time of each job', () => {
    const jobs = block(workflow(), 'jobs');
    const names = [...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map(([, name = '']) => name);
    expect(names).toEqual(['site', 'browsers']);
    for (const name of names) {
      expect(block(jobs, name, 2)).toMatch(/^ {4}timeout-minutes: \d+$/m);
    }
  });

  test('tests the page in Chromium and in WebKit, each in a job of its own', () => {
    const job = block(block(workflow(), 'jobs'), 'browsers', 2);
    expect(job).toContain('browser: [chromium, webkit]');
    expect(job).toContain('fail-fast: false'); // one browser's failure doesn't hide the other's
    expect(job).toContain('playwright install --with-deps ${{ matrix.browser }}\n');
    expect(job).toContain('player:test --project=${{ matrix.browser }}\n');
  });

  test("uploads Playwright's pictures and report when a test fails", () => {
    const job = block(block(workflow(), 'jobs'), 'browsers', 2);
    const upload = job.slice(job.indexOf('actions/upload-artifact'));
    expect(job).toContain('if: failure()\n');
    expect(upload).toContain('name: playwright-${{ matrix.browser }}\n');
    expect(upload).toContain('apps/mobile/playwright-report\n'); // the report
    expect(upload).toContain('apps/mobile/test-results\n'); // the pictures
    // Playwright makes neither unless it is told to.
    const config = read('apps/mobile/player/browser/playwright.config.ts');
    expect(config).toContain("['html', { open: 'never' }]");
    expect(config).toContain("screenshot: 'only-on-failure'");
  });

  test('uses the versions of the actions that the other workflows use', () => {
    const ours = actions(workflow());
    const ci = actions(read('.github/workflows/ci.yml'));
    for (const [name, versions] of Object.entries(ci)) expect(ours[name]).toEqual(versions);
    // ci.yml uploads nothing: the version for that is the preview's.
    const preview = actions(read('.github/workflows/mobile-preview.yml'));
    expect(ours['actions/upload-artifact']).toEqual(preview['actions/upload-artifact']);
    expect(Object.keys(ours).sort()).toEqual(
      [...Object.keys(ci), 'actions/upload-artifact'].sort(),
    );
  });

  test("checks the site's files against main, but not for the owner's pull requests", () => {
    const job = block(block(workflow(), 'jobs'), 'site', 2);
    expect(job).toMatch(
      /^ {4}if: github\.event_name == 'push' \|\| github\.base_ref == 'develop'$/m,
    );
    const fetched = job.indexOf(
      'git fetch --no-tags --depth=1 origin +refs/heads/main:refs/remotes/origin/main\n',
    );
    expect(fetched).toBeGreaterThan(-1);
    expect(job.indexOf('run: node apps/mobile/scripts/check-site.mjs')).toBeGreaterThan(fetched);
  });
});

describe('check-site.mjs', () => {
  const made: string[] = [];
  afterAll(() => {
    for (const folder of made) rmSync(folder, { recursive: true, force: true });
  });

  // Nothing of the machine's git reaches the small repo: not its settings, and not GIT_DIR, which
  // would point these commands at this repo.
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
    NODE_ENV: 'test',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  };

  const git = (cwd: string, ...args: string[]) => {
    const ran = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (ran.status !== 0) throw new Error(`git ${args.join(' ')}: ${ran.stderr}`);
  };

  const write = (folder: string, path: string, text: string) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  };

  /** A repo with a small site, the script in its place, and main as it stands. */
  function small(existing = ['index.html', 'ipod.js', 'front[1].webp']) {
    const folder = mkdtempSync(join(tmpdir(), 'check-site-'));
    made.push(folder);
    write(folder, '.factory/product.json', JSON.stringify({ existing }));
    for (const name of ['index.html', 'ipod.js', 'front[1].webp', 'ours.js']) {
      write(folder, name, `${name}\n`);
    }
    mkdirSync(join(folder, 'apps/mobile/scripts'), { recursive: true });
    copyFileSync(
      join(__dirname, '..', 'scripts', 'check-site.mjs'),
      join(folder, 'apps/mobile/scripts/check-site.mjs'),
    );
    git(folder, 'init', '--quiet');
    git(folder, 'add', '.');
    git(folder, 'commit', '--quiet', '--message', 'the site');
    git(folder, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    return folder;
  }

  const commit = (folder: string) => {
    git(folder, 'add', '--all');
    git(folder, 'commit', '--quiet', '--message', 'a change');
  };

  // From another folder, so that the script has to find the repo by where it is itself.
  const check = (folder: string) =>
    spawnSync(process.execPath, [join(folder, 'apps/mobile/scripts/check-site.mjs')], {
      cwd: tmpdir(),
      env,
      encoding: 'utf8',
    });

  test("passes when the site's files are as on main, whatever else has changed", () => {
    const folder = small();
    write(folder, 'ours.js', 'changed\n');
    write(folder, 'apps/mobile/app.ts', 'new\n');
    commit(folder);
    const ran = check(folder);
    expect(ran.stderr).toBe('');
    expect(ran.stdout).toContain('as on main');
    expect(ran.status).toBe(0);
  });

  test('fails and names the files that differ', () => {
    const folder = small();
    write(folder, 'ipod.js', 'changed\n');
    rmSync(join(folder, 'front[1].webp')); // a name that git would take for a pattern
    commit(folder);
    const ran = check(folder);
    expect(ran.status).toBe(1);
    expect(ran.stderr).toContain('ipod.js');
    expect(ran.stderr).toContain('front[1].webp');
    expect(ran.stderr).not.toContain('index.html');
  });

  test("fails, rather than pass unchecked, when main wasn't fetched", () => {
    const folder = small();
    git(folder, 'update-ref', '-d', 'refs/remotes/origin/main');
    const ran = check(folder);
    expect(ran.status).toBe(1);
    expect(ran.stderr).toContain('origin/main');
    expect(ran.stdout).toBe('');
  });

  test('fails when no file is listed', () => {
    const ran = check(small([]));
    expect(ran.status).toBe(1);
    expect(ran.stderr).toContain('existing');
  });
});
