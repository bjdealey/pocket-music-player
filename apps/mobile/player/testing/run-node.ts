import { spawnSync } from 'node:child_process';

/**
 * Runs `code` as a module in a Node process of its own: Jest can load neither .mjs files nor modules
 * with a top-level await. The code gets `input` from `JSON.parse(process.argv[1])`.
 */
export function runNode(code: string, input: Record<string, unknown>) {
  return spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', code, JSON.stringify(input)],
    { encoding: 'utf8' },
  );
}
