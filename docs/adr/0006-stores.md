# 0006: Testers only, through TestFlight and Google Play's internal testing

Status: accepted. Date: 2026-12-30.

## Context

The app is for its owner and a few friends. The models look much like iPods.

## Decision

The identifier is `com.bjdealey.pocketmusicplayer` in both stores, and can never change. Expo builds and sends each release to TestFlight's internal group and to Play's internal testing track. No public listing, and no names, logos or pictures of other companies.

## Alternatives

- **A public listing:** it could well be rejected for the look, and would need body designs of its own.
- **Installing files by hand:** not possible for most iPhones.

## Consequences

- A TestFlight build ends after 90 days, so an everyday player needs a release at least that often. From day 75 the iPhone app says so on "Your music".
- Internal testers of TestFlight must be members of the owner's App Store Connect team. The owner adds friends to it, with the least access. The other way, an external group, would have Apple review the first build, where the look could be refused.
- Google allows up to 100 internal testers.
