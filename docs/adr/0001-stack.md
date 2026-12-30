# 0001: Expo app and shared package

Status: accepted. Date: 2026-12-30.

## Context

One app for iPhone and Android, built and released by the factory, without a Mac and with no server.

## Decision

Expo SDK 58 with TypeScript and Expo Router in `apps/mobile`, and UI-free code in `packages/shared`. Only published packages, no native code of our own.
Builds by Expo, crashes to Sentry.

## Alternatives

- **Native Swift and Kotlin:** best control of audio, but two apps, and no use of the site's code.
- **Capacitor around the site:** closest to the site, but the factory's template, preview and release are made for Expo.

## Consequences

What Expo's packages can't do, the app can't. Audio is the main case: see 0003.
