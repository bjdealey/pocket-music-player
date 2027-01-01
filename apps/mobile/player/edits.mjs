// @ts-check
// The changes made to the site's code while the page is built. The site's files stay as they are.
// `find` has to be in its file exactly once, or the build stops and names it. Write `find` as the
// text is without the ?v= parts.

// The site's link from the song to Spotify, and what connects to it: all of it goes.
const SONG_LINK = `  // The song on the screen is a link to Spotify, underlined under a mouse. Nothing else says so.
  const songLink = document.querySelector('#song');
  const canHover = matchMedia('(hover: hover)');
  function linkSong(song) {
    const isShown = current(ipod).id === 'nowPlaying' && ipod.on && !ipod.booting && !cableMessage(ipod);
    const address = (isShown && song?.link) || '';
    songLink.hidden = !address;
    if (address && songLink.href !== address) songLink.href = address;
    simulator.underlined = Boolean(address) && songLink.matches(canHover.matches ? ':hover, :focus-visible' : ':focus-visible');
  }
  let pressedAt = [0, 0];
  songLink.addEventListener('pointerdown', (event) => { pressedAt = [event.clientX, event.clientY]; });
  songLink.addEventListener('mousedown', (event) => event.preventDefault()); // a click must not leave the keys on the link
  songLink.addEventListener('click', (event) => {
    if (event.detail && Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]) > 8) event.preventDefault(); // it turned the player
  });
  // Once connected, the player goes on for every model. These two reach the one that is shown.
  kept.fill = (songs) => act(() => changeLibrary(ipod, songs));
  kept.hearPlaying = (playing) => { if (ipod.queue) ipod.queue.playing = playing; };
  async function connectSpotify() {
    const state = simulator.spotify = { connected: false, ownApp: Boolean(ownApp()), note: 'Play your own songs here. Needs Spotify Premium.' };
    const tell = (text) => { state.note = text; };
    kept.spotifyPressed = () => {
      if (!state.connected) return signIn().catch(() => tell('This browser cannot connect.'));
      signOut();
      location.reload();
    };
    if (location.hostname === 'localhost') { // Spotify accepts only the number
      kept.spotifyPressed = () => {};
      return tell('Open this page at 127.0.0.1 to use Spotify.');
    }
    try {
      if (!(state.connected = await resume())) return;
      tell('Getting your songs...');
      const onChange = (playing) => kept.hearPlaying(playing);
      const [songs, player] = await Promise.all([loadLibrary(tell), createPlayer({ name: NAME, onChange, onProblem: tell })]);
      kept.fill(songs);
      kept.spotify = player;
      tell(\`Liked songs: \${songs.songs.length}. Playlists: \${songs.playlists.length}.\`);
    } catch (error) {
      tell(error.message);
    }
  }

`;

// The page of Settings, Simulator where one connects.
const SPOTIFY_PAGE = `  spotify: {
    title: 'Spotify',
    rows: ({ simulator: { spotify } }) => (spotify.connected
      ? [{ label: 'Disconnect', request: 'spotify' }]
      : [{ label: 'Connect', request: 'spotify' }, { label: 'My Own App', value: spotify.ownApp ? 'On' : 'Off', request: 'ownApp' }]),
    note: ({ simulator }) => simulator.spotify.note,
  },
`;

// The site's tilt, by the events of a browser. Android's web view sends them too.
const TILT_EVENTS = `  if (window.DeviceOrientationEvent && navigator.maxTouchPoints && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    simulator.tilt = saved.tilt ?? true;
    addEventListener('deviceorientation', (event) => {
      if (event.beta === null) return;
      const now = tilting.follow(event, screen.orientation?.angle ?? 0);
      const next = simulator.tilt ? now : { yaw: 0, pitch: 0 };
      if (next.yaw === tilt.yaw && next.pitch === tilt.pitch) return;
      tilt = next;
      aim();
    }, { signal });
  }
`;

// The same by the app's messages. There is no Tilt until the first one comes, or one was kept.
const TILT_MESSAGES = `  kept.tiltBy = null;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    simulator.tilt = saved.tilt ?? null;
    kept.tiltBy = ({ alpha, beta, gamma, at }) => {
      if (simulator.tilt === null) act(() => { simulator.tilt = true; });
      const now = tilting.follow({ alpha, beta, gamma, timeStamp: at }, screen.orientation?.angle ?? 0);
      const next = simulator.tilt ? now : { yaw: 0, pitch: 0 };
      if (next.yaw === tilt.yaw && next.pitch === tilt.pitch) return;
      tilt = next;
      aim();
    };
  }
`;

// What iPhones ask of a page before they tell it of a tilt.
const TILT_PERMISSION = `  // iPhones and iPads ask first, and only right after a touch.
  let isTiltAsked = false;
  if (window.DeviceOrientationEvent?.requestPermission) addEventListener('touchend', async () => {
    const ask = simulator.tilt && !isTiltAsked;
    isTiltAsked = Boolean(simulator.tilt); // switching it off and on asks again
    if (!ask) return;
    const answer = await DeviceOrientationEvent.requestPermission().catch(() => 'unanswered');
    if (answer === 'denied') act(() => { simulator.tilt = false; });
    if (answer === 'unanswered') isTiltAsked = false;
  }, { capture: true, signal });
`;

// The battery of a browser, which Android's web view has and the iPhone's hasn't.
const BROWSER_BATTERY = `  // Safari and Firefox do not offer this.
  navigator.getBattery?.().then((battery) => {
    const update = () => act(() => {
      ipod.battery = { level: battery.level, charging: battery.charging };
    });
    battery.addEventListener('levelchange', update, { signal });
    battery.addEventListener('chargingchange', update, { signal });
    if (!signal.aborted) update();
  }).catch(() => {});

`;

/**
 * @typedef {object} Edit
 * @property {string} file a file of the site's root: index.html or a module
 * @property {string} find
 * @property {string} [to] with it, all from `find` to the first `to` after it is replaced
 * @property {string} put
 * @property {string} why
 */

/** @type {readonly Edit[]} */
export default [
  {
    file: 'brands.js',
    find: 'export async function loadSongs() {}',
    // With no songs from here, library.js uses the invented ones.
    put: "export { loadSongs } from './own-songs.js';",
    why: "the library is made of the app's songs",
  },
  {
    file: 'library.js',
    find: '(await loadSongs()) ??',
    put: '(await loadSongs({ groupBy, sortedByTitle })) ??',
    why: "the app's songs are sorted and grouped as the site's are",
  },
  {
    file: 'covers.js',
    find: 'export const hasCover = ({ cover, album }) => Boolean(cover ?? PAINTED[album]);',
    // Only the invented songs have no ID. Every object answers to names such as `constructor`.
    put: 'export const hasCover = ({ cover, album, id }) => Boolean(cover ?? (!id && Object.hasOwn(PAINTED, album)));',
    why: "the painted covers are the invented songs' alone, whatever an album's tag says",
  },
  {
    file: 'index.html',
    find: "document.querySelector('script[type=module]')",
    put: "document.querySelector('script[data-host]')",
    why: "a model change starts the site's script from the text in the page",
  },
  {
    file: 'index.html',
    find: '<script type="module">',
    put: "<script type=\"module\">\n  import {} from './host.js';\n  import {} from './invented.js';\n  import { watch } from './playing.js';\n  import { takeNow } from './following.js';\n  import { keepSaved, restore } from './saved.js';\n  import { copyValues, openYourMusic, tellSize } from './asks.js';\n  import { drawingBegins, drawingDone } from './drawn.js';",
    why: 'the app is heard, and told the invented songs, what plays and what is to be kept, by modules of ours, made anew at each start',
  },
  {
    file: 'library.js',
    find: 'function invented() {',
    put: 'export function invented() {',
    why: 'the app is told the invented songs, and they come back, when the library shown is another',
  },
  {
    file: 'index.html',
    find: 'if (CLIENT_ID && !before) connectSpotify();',
    // For still.js: what waits for WebGL, and what draws the player as it is by now, at once.
    put: 'function drawNow() {\n    act();\n    panel.jump();\n    paintScreen();\n    cancelAnimationFrame(waiting);\n    paintBody();\n  }\n  globalThis.host = { ipod, act, down, up, letGo, turnWheel, rotate, kept, drawNow, finishDrawing: () => body?.finish() };\n  if (!before) {\n    restore();\n    takeNow();\n  }\n  keepSaved();',
    why: 'the running player is handed to the bridge, where Spotify would start. At the first start it gets back what was kept, and takes over what the app plays',
  },
  {
    file: 'index.html',
    find: 'turnTo(before?.view.yaw ?? 0, before?.view.pitch ?? 0);\n  render();\n  paintScreen();',
    put: 'turnTo(before?.view.yaw ?? 0, before?.view.pitch ?? 0);\n  render();\n  paintScreen();\n  globalThis.page.ready();\n  tellSize(isFull());',
    why: 'the app is told that the software runs, before the model is drawn, and the size that it starts in',
  },
  {
    file: 'index.html',
    find: "console.warn('3D model not shown:', error.message);",
    put: "console.warn('3D model not shown:', error.message);\n    globalThis.page.failed('graphics');",
    why: 'the app is told that there are no 3D graphics',
  },
  {
    file: 'index.html',
    find: "console.warn('Loading the page again:', error.message);\n      location.reload();",
    put: "console.warn('Loading the page again:', error.message);\n      globalThis.page.failed('script');",
    why: 'the page has no address to load again from: the app loads it',
  },
  {
    file: 'index.html',
    find: 'const passed = (now - last) / 1000;',
    put: 'const passed = Math.min((now - last) / 1000, 0.25);',
    why: 'a gap is one short step: it ends no song, switches nothing off and moves no page or game',
  },
  {
    file: 'index.html',
    find: 'tick(ipod, passed);\n    run?.();\n    render();',
    put: 'const tell = watch(ipod);\n    if (!globalThis.page.away) tick(ipod, passed);\n    run?.();\n    render();\n    tell();',
    why: 'the app is told of whatever changed the music: the clock, what was pressed or what the screen asked for. The clock stands while the app is away and until it has said where the music is',
  },
  {
    file: 'ipod.js',
    find: '  queue.wait = buffer.length ? REFILL_SECONDS : SPIN_UP_SECONDS;\n',
    put: '',
    why: 'the phone has no disk to wait for: a song starts at once',
  },
  {
    file: 'ipod.js',
    find: 'queue.seconds += seconds - waited;\n  if (queue.seconds >= nowPlaying(ipod).seconds) finishSong(ipod);',
    put: 'queue.seconds = Math.min(queue.seconds + seconds - waited, nowPlaying(ipod).seconds);',
    why: "a song's time stops at its end: the app's audio says which song comes next",
  },
  {
    file: 'ipod.js',
    find: 'if (ipod.sleepLeft && (ipod.sleepLeft -= seconds) <= 0) return powerOff(ipod);',
    put: 'if (ipod.sleepLeft) ipod.sleepLeft = Math.max(ipod.sleepLeft - seconds, 0);',
    why: "the Sleep Timer is the app's to fire: the page only counts down",
  },

  {
    file: 'ipod.js',
    find: 'function endQueue(ipod) {',
    put: 'export function endQueue(ipod) {',
    why: "the app says when the queue is over, and it ends as at the site's last song",
  },
  {
    file: 'ipod.js',
    find: 'function powerOff(ipod) {',
    put: 'export function powerOff(ipod) {',
    why: 'the player is switched off when the app has paused for the Sleep Timer',
  },

  {
    file: 'ipod.js',
    find: 'const valuesOf = (ipod, key) =>',
    put: 'export const valuesOf = (ipod, key) =>',
    why: 'a saved setting is put back only where it still has that value',
  },
  {
    file: 'ipod.js',
    find: 'const menuChoices = (version) =>',
    put: 'export const menuChoices = (version) =>',
    why: 'a saved row of the main menu is put back only where the menu still offers it',
  },

  // The volume buttons of the app change the volume as the wheel does (controls.js).
  {
    file: 'ipod.js',
    find: 'const VOLUME_BAR_SECONDS = 2;',
    put: 'export const VOLUME_BAR_SECONDS = 2;',
    why: 'the volume bar shows for as long after a volume button as after the wheel',
  },
  {
    file: 'ipod.js',
    find: 'function touchBacklight(ipod) {',
    put: 'export function touchBacklight(ipod) {',
    why: 'a volume button lights the screen, as the wheel does',
  },

  // What the screen says, for a listener who can't see it: the app reads it out (spec R7.1).
  {
    file: 'index.html',
    find: 'if (status.textContent !== spoken) status.textContent = spoken;',
    put: "if (status.textContent !== spoken) {\n      status.textContent = spoken;\n      globalThis.page.post({ type: 'said', text: spoken });\n    }",
    why: 'the app is told each change of what the screen says, for its screen reader',
  },

  // When the model's first drawing begins and ends, which a preview build's app is told (drawn.js).
  {
    file: 'index.html',
    find: 'createBody(bodyCanvas).then((made) => {',
    put: 'drawingBegins();\n  createBody(bodyCanvas).then((made) => {',
    why: 'the setup of WebGL is a part of the first drawing, and comes with the call',
  },
  {
    file: 'index.html',
    find: 'below: below / millimetre(), cords });',
    put: 'below: below / millimetre(), cords });\n    drawingDone(body);',
    why: 'after a drawing of the model, not while there is none or the drawing is stopped',
  },

  // The phone's sensors are the app's to read.
  {
    file: 'index.html',
    find: TILT_EVENTS,
    put: TILT_MESSAGES,
    why: "the model turns by the app's `motion`, at its time, and not by the web view's events",
  },
  {
    file: 'index.html',
    find: '    const chosen = { [versionKeyOf(SHOWN)]: ipod.version,',
    put: '    if ((!simulator.tilt || isStill()) && (tilt.yaw || tilt.pitch)) {\n      tilt = { yaw: 0, pitch: 0 };\n      aim();\n    }\n    const chosen = { [versionKeyOf(SHOWN)]: ipod.version,',
    why: 'the app sends no tilt once Tilt is off or less motion is asked for, so the model is put square without one',
  },
  { file: 'index.html', find: TILT_PERMISSION, put: '', why: 'nothing asks for a permission' },
  { file: 'index.html', find: BROWSER_BATTERY, put: '', why: 'the battery comes from the app' },

  // What the player asks of the app (asks.js).
  {
    file: 'index.html',
    find: 'if (request?.copy) copyValues(current(ipod));',
    put: 'if (request?.yourMusic) openYourMusic();\n    if (request?.copy) copyValues(current(ipod));',
    why: 'the app opens "Your music" when its row is chosen',
  },
  {
    file: 'index.html',
    find: `  async function copyValues(screen) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(tuning, null, 2));
      screen.said = { copy: 'Copied' };
    } catch {
      screen.said = { copy: 'Blocked' };
    }
  }

`,
    put: '',
    why: 'the app has the clipboard: the values are copied by asks.js',
  },
  {
    file: 'index.html',
    find: `        document.documentElement.requestFullscreen?.().catch(() => {}); // iPhones do not offer it
      } else if (document.fullscreenElement) document.exitFullscreen();
      changeSize();
`,
    put: `      }
      changeSize();
      tellSize(isFull());
`,
    why: 'the app fills the screen, by hiding its bar: a web view would answer in its own way. It is told each change of size',
  },

  // The clicks of the wheel are felt, also with the Clicker off, when the site counts none.
  {
    file: 'ipod.js',
    find: 'function click(ipod) {\n',
    put: 'function click(ipod, byWheel) {\n  if (byWheel) ipod.wheelClicks = (ipod.wheelClicks ?? 0) + 1;\n',
    why: 'the clicks of the wheel are counted apart from those the clicker sounds',
  },
  {
    file: 'ipod.js',
    find: 'showLetter(ipod);\n  click(ipod);',
    put: 'showLetter(ipod);\n  click(ipod, true);',
    why: 'the turning of the wheel says that the click is its own',
  },
  {
    file: 'index.html',
    find: 'volume: ipod.volume, clicks: ipod.clicks };',
    put: 'volume: ipod.volume, clicks: ipod.clicks, wheelClicks: ipod.wheelClicks };',
    why: 'the sound is told of the clicks of the wheel',
  },

  // The app has no Spotify.
  {
    file: 'index.html',
    find: '  <a id="song" target="_blank" rel="noopener" draggable="false" aria-label="Open this song in Spotify" hidden></a>\n',
    put: '',
    why: 'no link from the song to Spotify',
  },
  {
    file: 'index.html',
    find: 'sound: createSound(), spotify: null, spotifyPressed: null };',
    put: 'sound: createSound() };',
    why: 'no player of Spotify is kept',
  },
  {
    file: 'index.html',
    find: "    if (request?.spotify) kept.spotifyPressed();\n    if (request?.ownApp) location.assign('own-app.html');\n",
    put: '',
    why: 'no row connects, and the page has no other page to go to',
  },
  {
    file: 'index.html',
    find: '[sound.update(playing), kept.spotify?.update(playing)].some(Boolean) && ipod.queue;\n    if (kept.spotify) linkSong(song);',
    put: 'sound.update(playing) && ipod.queue;',
    why: 'the song waits for no Spotify, and links to none',
  },
  {
    file: 'index.html',
    find: '{ sound.unlock(); kept.spotify?.unlock(); }',
    put: 'sound.unlock()',
    why: 'no player of Spotify to unlock',
  },
  { file: 'index.html', find: SONG_LINK, put: '', why: 'the song link and the connecting go' },
  {
    file: 'ipod.js',
    find: "      ...(ipod.simulator.spotify ? [link('spotify')] : []),\n",
    put: "      { label: 'Your Music', request: 'yourMusic' },\n",
    why: "in place of the row for Spotify, the one that opens the app's screen of one's own songs",
  },
  { file: 'ipod.js', find: SPOTIFY_PAGE, put: '', why: 'no page for Spotify' },
  {
    file: 'ipod.js',
    find: 'spotify: null, underlined: false',
    put: 'underlined: false',
    why: 'no state for Spotify',
  },
  // As a range, so that the logo's pixels are not written here too.
  {
    file: 'screen.js',
    find: "// Spotify's own logo file, brought down to this screen's pixels.\nexport const SPOTIFY_LOGO = [\n",
    to: '\n];\n',
    put: '',
    why: 'no logo of Spotify',
  },
  {
    file: 'screen.js',
    find: "  if (!message && screen.id === 'spotify') bitmap(SPOTIFY_LOGO, Math.round((WIDTH - SPOTIFY_LOGO[0].length) / 2), IS_MINI ? 85 : 95);\n",
    put: '',
    why: 'no logo to draw on a gray screen',
  },
  {
    file: 'screen5.js',
    find: 'import { BOLT, LOCK, SPOTIFY_LOGO, clock }',
    put: 'import { BOLT, LOCK, clock }',
    why: 'screen.js has no logo to give',
  },
  {
    file: 'screen5.js',
    find: "  if (!message && screen.id === 'spotify') enlarged(SPOTIFY_LOGO, WIDTH / 2 - (IS_NANO ? 40 : 60), HEIGHT - (IS_NANO ? 30 : 54), IS_NANO ? 1 : 1.5, BLACK);\n",
    put: '',
    why: 'no logo to draw on a color screen',
  },

  // While the app has the drawing stop, for another screen that lies over the player's (still.js).
  // The clock, the sound and the messages go on: only the drawing is left out.
  {
    file: 'body.js',
    find: 'latest = request;',
    put: 'latest = request;\n    if (globalThis.page.still) return;',
    why: 'no drawing of the model, also after the graphics are given back',
  },
  {
    file: 'body.js',
    find: 'pixels = image;',
    put: 'pixels = image;\n    if (globalThis.page.still) return;',
    why: 'no picture of the screen is handed to WebGL',
  },
  {
    file: 'body.js',
    find: 'return { draw, setScreen, repaint };',
    put: 'const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));\n  return { draw, setScreen, repaint, finish };',
    why: 'reading a pixel waits until all that was asked of WebGL is done',
  },
  {
    file: 'index.html',
    find: 'const box = stage.getBoundingClientRect();\n    const isPlugged',
    put: 'if (globalThis.page.still) return;\n    const box = stage.getBoundingClientRect();\n    const isPlugged',
    why: 'the canvas is not sized or drawn, and the cords are not moved: their noises are still heard',
  },
  {
    file: 'index.html',
    find: 'function paintScreen() {',
    put: 'function paintScreen() {\n    if (globalThis.page.still) return;',
    why: "nothing is put on the screen's canvas",
  },
  {
    file: 'index.html',
    find: 'const picture = HAS_COLOR ? draw(ipod) : colored(draw(ipod));\n    if (panel.offer(picture)) {',
    put: 'const picture = !globalThis.page.still && (HAS_COLOR ? draw(ipod) : colored(draw(ipod)));\n    if (picture && panel.offer(picture)) {',
    why: "the screen's picture is not made: making it can shrink a cover on a canvas",
  },
  {
    file: 'panel.js',
    find: 'step(seconds) {',
    put: 'jump() {\n      target.set(drawn);\n      levels.set(goal);\n      bytes.set(levels);\n      isSent = isStill = true;\n      isWoken = false;\n    },\n    step(seconds) {',
    why: 'after a stop the screen shows the picture of now at once, not one that fades in from the one before',
  },
];
