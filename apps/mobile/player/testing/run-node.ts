import { spawnSync } from 'node:child_process';

/**
 * Runs `code` as a module in a Node process of its own: Jest can load neither .mjs files nor modules
 * with a top-level await. The code gets `input` from `JSON.parse(process.argv[1])`, and `env` on top
 * of this process's environment.
 */
export function runNode(
  code: string,
  input: Record<string, unknown>,
  env: Record<string, string> = {},
) {
  return spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', code, JSON.stringify(input)],
    { encoding: 'utf8', env: { ...process.env, ...env } },
  );
}
