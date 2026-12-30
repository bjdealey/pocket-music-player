# 0002: The site's page runs in a web view

Status: accepted. Date: 2026-12-30.

## Context

The models must stay true to the site, its files must not change, and all 15 must work in V1. The site is about 9,000 lines of plain modules that draw with WebGL
and 2D canvas and take most sizes from the chosen model when they load. The page's own script, about 850 lines, joins them to touch and drawing.

## Decision

A script builds one HTML file from the site's files, with four modules replaced and a short list of edits, each of which must find its place exactly once. It runs in
`react-native-webview`, offline. Modules are loaded from memory as `blob:` addresses, which is how the site itself already changes models.

A trial in Chromium on 2026-12-30 drew three models, changed one into another, and ran a queue from a library of 5,000 songs.

## Alternatives

- **`expo-gl` and Skia, with the modules in React Native:** no web view, but the page's script, the 2D canvas and model changing have to be written
  again, and would drift from the site.
- **Loading the live site:** needs a network, and could change under the app.
- **Copying the site into `apps/`:** two copies to keep the same.
- **Committing the built page:** 5 MB in history at each change, and it could be out of date.

## Consequences

- A change of the site reaches the app at the next build, and breaks the build if it touches a place that is edited.
- A web view uses more memory. The system may end its process, so the app must be able to start it again: see 0003 and 0004.
- Phones stop the page in the background, so nothing that must go on may live there.
- Screen readers get native buttons, since the wheel means nothing to them.
