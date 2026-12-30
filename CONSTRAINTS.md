# Constraints: Pocket Music Player

Every change must respect these. A change that can't is blocked and explained, not worked around.
Last reviewed: 2026-12-30, by the owner's merge of the spec PR.

## Floor

- No new `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or skipped test without the reason beside it.
- No stub that throws "not implemented", and no empty `catch`.
- No test deleted or made easier to get to green.
- No secrets in the repo; only `.env.example` is committed.
- This file isn't loosened to make a change pass.

## Platform

- Node.js 22 or later, TypeScript strict, pnpm workspaces.
- Packages for the app are the versions its Expo SDK expects (`expo install`).
- No native code of our own: only Expo's config and published packages.

## The owner's site

- No file listed under `existing` in `.factory/product.json` changes. `git diff --exit-code origin/main -- <those files>` is empty.
- Every edit made to the site's code while the page is built finds its place exactly once, or the build fails.

## Enforced with numbers

| What                                     | Limit                                        | Why this number                                | Checked by               | Runs             |
| ---------------------------------------- | -------------------------------------------- | ---------------------------------------------- | ------------------------ | ---------------- |
| Types, lint, format                      | 0 errors                                     | the floor                                      | `pnpm factory:check`     | every change, CI |
| Player page                              | at most 7 MB                                 | 5.2 MB in the trial; room for the site to grow | a test on the built page | every change, CI |
| Addresses in the page                    | 0 that it could load from                    | it must work offline                           | a test on the built page | every change, CI |
| Bridge validation and queue window       | every message type has a good and a bad case | the page is a boundary                         | Vitest                   | every change, CI |
| Sorting and grouping 5,000 songs         | under 500 ms in Node                         | about 2 s on a slow phone                      | Vitest                   | every change, CI |
| Library as sent to the page, 5,000 songs | at most 3 MB                                 | about 600 bytes a song                         | Vitest                   | every change, CI |

The page is also compared with the site in Chromium and WebKit, for every model and color, by `player-page.yml`: at most 0.5% of the pixels may differ. The workflow has read-only permissions and no secrets.

## Checked on a phone

These can't be measured in CI. They are lines in `docs/device-check.md`, for a phone about four years old.

| What                                             | Limit                                          |
| ------------------------------------------------ | ---------------------------------------------- |
| Start to a player that answers, with 5,000 songs | 4 s                                            |
| Turning the wheel or the body                    | no visible stutter; aim for 50 frames a second |
| Press to a noise and a tap that is felt          | under 100 ms                                   |
| Coming back to the app to the right song showing | 1 s                                            |
| Adding 100 files of 8 MB                         | 5 minutes, and the player stays usable         |
| Battery, playing locked for an hour              | at most 5%                                     |

## Coverage

Changed lines in `packages/shared` and `apps/mobile/src/{playback,library}` are at least 80% covered. Reviewers judge this
from the tests in the change; nothing in CI measures it yet.

## Accessibility

WCAG 2.2 AA for native screens. Every native control has a role, a name and a state. Touch targets are at least 44 pt on
iOS and 48 dp on Android.

## Security and privacy

- The page may load nothing from a network: its content security policy allows its own inline code by hash, `data:` and `blob:`, and no address, and the web view refuses to go anywhere else.
- Messages from the page are checked before use. The page never sends a path or an address, only song IDs that the app looks up.
- Text from music files is data: it is never put into HTML or into code as is.
- A tag parser reads at most 32 MB of tags and one cover of at most 20 MB from a file, and a file that breaks it is skipped or added without tags.
- Sentry gets no song names, file names, paths or bridge messages; `sendDefaultPii` is off, and so are screenshots and view hierarchies.
- The app asks for no permission but Android's notification one, which it needs to show its controls. It works if that is refused. In particular `expo-audio`'s microphone and recording settings are off, and a test checks the permissions in the config that Expo makes.
- No dependency with a known vulnerability of high or above in what the app ships (`pnpm audit --prod --audit-level high`), checked at review and before a release.

## Cost

- No server, and nothing that is paid for by use. Expo's and Sentry's free plans are enough; Apple's and Google's fees are the owner's.

## Exceptions

None. Each needs a rule, a path, a reason, an owner and a date it ends.
