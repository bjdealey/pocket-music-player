// @ts-check
// Checks that the site's files, which .factory/product.json lists in `existing`, are as they are on
// origin/main, and names those that differ. The page is made from them and only reads them. The
// caller fetches main first.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..', '..');
const { existing = [] } = JSON.parse(readFileSync(join(root, '.factory', 'product.json'), 'utf8'));

/** @returns {string | undefined} what is wrong, if anything is */
function problem() {
  // With no path, git would compare the whole repo.
  if (!existing.length) return '.factory/product.json lists no file in `existing`';
  const { status, stdout, stderr, error } = spawnSync(
    'git',
    // The list holds names, not patterns.
    [
      '--literal-pathspecs',
      'diff',
      '--exit-code',
      '--name-only',
      '--no-renames',
      'origin/main',
    ].concat('--', existing),
    { cwd: root, encoding: 'utf8' },
  );
  if (status === 0) return undefined;
  if (status === 1) return `the site's files differ from main:\n${stdout}`;
  return `git could not compare with origin/main:\n${error?.message ?? stderr}`;
}

const found = problem();
if (found) {
  console.error(`check-site: ${found}`);
  process.exitCode = 1;
} else {
  console.log(`check-site: the site's ${existing.length} files are as on main.`);
}
