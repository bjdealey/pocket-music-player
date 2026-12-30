// Menu model for the first seven generations of the iPod, the iPod photo, both iPod minis and the first five iPod nanos. No drawing and no browser code here.
import { createGame, movePaddle, serve, step } from './brick.js?v=773474a659';
import { NAME, modelOf, serialOf } from './brands.js?v=773474a659';
import { CITIES, clockFor, homeClock, timeOn } from './cities.js?v=773474a659';
import { COLOR, COLORS, GENERATIONS, HAS_CLICK_WHEEL, HAS_COLOR, HAS_DOCK, HAS_METAL_FRONT, HAS_PHOTOS, IS_BLACK, IS_MINI, IS_MINI_2, IS_NANO, IS_NANO_2, IS_NANO_3, IS_NANO_5, IS_CURVED, IS_PHOTO, IS_RED, MODELS, SHOWN, setModel } from './generation.js?v=773474a659';
import { hasCover } from './covers.js?v=773474a659';
import { albumOrder, artists, freeSpace, groupBy, playlists, setLibrary, songs, sortKey } from './library.js?v=773474a659';
import { REGION_NAMES, WALK_CONTROLS, WEIGHT, createOwn, heldOwn, isBusy, keepOwn, openOwn, ownScreens, pauseRadio, pressOwn, setOwnEarphones, stopRadio, tickOwn, tuneRadio, turnOwn } from './nano5.js?v=773474a659';
import { ALBUMS, PHOTOS } from './photos.js?v=773474a659';
import { DOORS, RETURN_SECONDS, SWING } from './slide.js?v=773474a659';
import { CONTROLS, applyTuning, tuning } from './tuning.js?v=773474a659';

const HAS_LATER_NANO = IS_NANO_3 || IS_CURVED;
const EQUALIZERS = ['Off', 'Acoustic', 'Bass Booster', 'Bass Reducer', 'Classical', 'Dance', 'Deep', 'Electronic', 'Flat',
  'Hip Hop', 'Jazz', 'Latin', 'Loudness', 'Lounge', 'Piano', 'Pop', 'R & B', 'Rock', 'Small Speakers', 'Spoken Word',
  'Treble Booster', 'Treble Reducer', 'Vocal Booster'];

// The first value is the default. "inline" settings change in place; the others open a list.
const SETTINGS = {
  shuffle: { label: 'Shuffle', inline: true },
  repeat: { label: 'Repeat', inline: true, values: ['Off', 'One', 'All'] },
  soundCheck: { label: 'Sound Check', inline: true, values: ['Off', 'On'] },
  equalizer: { label: 'EQ', values: EQUALIZERS, valueInLabel: !IS_NANO_2 && !HAS_METAL_FRONT },
  backlight: { label: HAS_METAL_FRONT && (!IS_CURVED || IS_NANO_5) ? 'Backlight' : 'Backlight Timer', values: ['Off', '2 Seconds', '5 Seconds', '10 Seconds', 'Always On'] },
  readingSpeed: { label: 'Audiobooks', values: ['Normal', 'Slower', 'Faster'] },
  contrast: { label: 'Contrast', values: ['Normal', 'Darker', 'Lighter'] },
  clicker: { label: 'Clicker', inline: true, values: ['On', 'Off'] },
  sleep: { label: 'Sleep Timer', values: ['Off', '15 Minutes', '30 Minutes', '60 Minutes', '90 Minutes', '120 Minutes'] },
  startupVolume: { label: 'Startup Volume', values: ['Last Used', 'Low', 'Medium', 'High'] },
  language: { label: 'Language', values: ['English', 'Français', 'Deutsch', 'Japanese'] },
  compilations: { label: 'Compilations', inline: true, values: ['Off', 'On'] },
  time: { label: 'Time', inline: true, values: ['12-hour', '24-hour'] },
  timeInTitle: { label: 'Time in Title', inline: true, values: ['Off', 'On'] },
  slideTime: { label: 'Time Per Slide', values: ['3 Seconds', '5 Seconds', '10 Seconds', '20 Seconds', 'Manual'] },
  slideMusic: { label: 'Music', get values() { return ['Now Playing', ...playlists.map(([name]) => name)]; } },
  slideRepeat: { label: 'Repeat', inline: true, values: ['Off', 'On'] },
  slideShuffle: { label: 'Shuffle Photos', inline: true, values: ['Off', 'On'] },
  transitions: { label: 'Transitions', inline: !HAS_PHOTOS, values: ['On', 'Off'] },
  tvOut: { label: 'TV Out', inline: true, values: ['Off', 'Ask', 'On'] },
  tvSignal: { label: 'TV Signal', inline: true, values: ['NTSC', 'PAL'] },
  widescreen: { label: 'Widescreen', inline: true, values: ['Off', 'On'] },
  tvScreen: { label: 'TV Screen', inline: true, values: ['Standard', 'Widescreen'] },
  fitToScreen: { label: 'Fit to Screen', inline: true, values: ['Off', 'On'] },
  alternateAudio: { label: 'Alternate Audio', inline: true, values: ['Off', 'On'] },
  captions: { label: 'Captions', inline: true, values: ['Off', 'On'] },
  subtitles: { label: 'Subtitles', inline: true, values: ['Off', 'On'] },
  crossfade: { label: 'Audio Crossfade', inline: true, values: ['Off', 'On'] },
  shake: { label: 'Shake', inline: true, values: ['Shuffle', 'Off'] },
  energySaver: { label: 'Energy Saver', inline: true, values: ['On', 'Off'] },
  fontSize: { label: 'Font Size', inline: true, values: ['Standard', 'Large'] },
  rotation: { label: 'Rotate', inline: true, values: ['Cover Flow', 'Off'] },
  previewPanel: { label: 'Preview Panel', inline: true, values: ['On', 'Off'] },
  sortBy: { label: IS_NANO_5 ? 'Sort Contacts' : 'Sort By', inline: true, values: ['Last', 'First'] },
  monoAudio: { label: 'Mono Audio', inline: true, values: ['Off', 'On'] },
  spokenMenus: { label: 'Spoken Menus', inline: true, values: ['Off', 'On'] },
  radioRegion: { label: 'Radio Regions', values: REGION_NAMES },
  livePause: { label: 'Live Pause', inline: true, values: ['On', 'Off'] },
  sortNames: { label: 'Sort', inline: true, values: ['Last, First', 'First Last'] },
  displayNames: { label: 'Display', inline: true, values: ['First Last', 'Last, First'] },
};
// Between two slides. The photo's first software only turned them on or off.
const TRANSITIONS = ['Dissolve', 'Push Across', 'Push Down', 'Wipe Across', 'Wipe Down', 'Wipe From Center'];
const VIDEO_SETTINGS = ['tvOut', 'tvSignal', ...(HAS_LATER_NANO ? ['tvScreen', 'fitToScreen', 'alternateAudio', 'captions', 'subtitles'] : ['widescreen'])];
export const TRANSITION_SECONDS = 0.6; // estimated
const MORE_LANGUAGES = [...SETTINGS.language.values, 'Korean', 'Simplified Chinese', 'Traditional Chinese'];

// Everything that differs between software versions. Sources and gaps: docs/ipod-1g-spec.md, section 10, and in the same section of the later specs.
export const RELEASES = {
  '1.0': {
    main: ['playlists', 'artists', 'songs', 'settings', 'about'],
    settings: ['shuffle', 'repeat', 'backlight', 'contrast', 'clicker', 'sleep', 'startupVolume', 'language'],
    shuffle: ['Off', 'On'],
    holdSelectOnAbout: 'brick',
    selectOnNowPlaying: 'toggleTime',
    times: 'beside',
  },
  '1.1': {
    main: ['playlists', 'artists', 'songs', 'contacts', 'settings', 'about'],
    settings: ['shuffle', 'repeat', 'equalizer', 'backlight', 'contrast', 'clicker', 'sleep', 'startupVolume', 'language'],
    shuffle: ['Off', 'Songs', 'Albums'],
    language: MORE_LANGUAGES,
    holdSelectOnAbout: 'brick',
    selectOnNowPlaying: 'scrub',
    times: 'below',
  },
  '1.2': {
    main: ['playlists', 'browse', 'extras', 'settings', 'about'],
    settings: ['shuffle', 'repeat', 'soundCheck', 'equalizer', 'backlight', 'contrast', 'clicker', 'sleep', 'startupVolume', 'language'],
    shuffle: ['Off', 'Songs', 'Albums'],
    language: MORE_LANGUAGES,
    selectOnNowPlaying: 'scrub',
    times: 'below',
    cableMessages: true,
  },
};
RELEASES['1.3'] = {
  ...RELEASES['1.2'],
  main: ['playlists', 'browse', 'extras', 'settings', 'light'],
  settings: ['about', ...RELEASES['1.2'].settings],
  look: 'later',
};
RELEASES['1.5'] = { ...RELEASES['1.3'], main: ['music', 'extras', 'settings', 'shuffleSongs', 'light'], extras: ['clock', 'contacts', 'calendar'] };

// The third generation's own software. "timerInClock" and the rest are the ways it works differently.
RELEASES['2.0'] = {
  main: ['playlists', 'browse', 'extras', 'settings', 'light'],
  settings: ['about', 'mainMenu', 'shuffle', 'repeat', 'backlight', 'equalizer', 'soundCheck', 'contrast', 'clicker', 'language'],
  shuffle: ['Off', 'Songs', 'Albums'],
  language: ['English', 'Japanese', 'Dansk', 'Deutsch', 'Español', 'Français', 'Korean', 'Simplified Chinese', 'Traditional Chinese'],
  extras: ['contacts', 'calendar', 'clock', 'notes', 'games'],
  selectOnNowPlaying: 'scrub',
  times: 'below',
  cableMessages: true,
  look: 'later',
  timerInClock: true,
  showsLock: true,
  ratesSongs: true,
  queuesSongs: true,
  menuAfterUpdate: true,
};
RELEASES['2.1'] = { ...RELEASES['2.0'], solidBattery: true };
RELEASES['2.3'] = { ...RELEASES['2.1'], main: ['music', 'extras', 'settings', 'shuffleSongs', 'light'], extras: ['clock', 'contacts', 'calendar', 'notes', 'games'] };

// The click wheel's own software.
RELEASES['3.0'] = {
  ...RELEASES['2.3'],
  settings: ['about', 'mainMenu', 'shuffle', 'repeat', 'backlight', 'readingSpeed', 'equalizer', 'soundCheck', 'contrast', 'clicker', 'language'],
  clicker: ['Speaker', 'Both', 'Off', 'Headphones'],
  savesPlaylists: true,
};
RELEASES['3.1.1'] = { ...RELEASES['3.0'], hasPodcasts: true };

// The photo's own software: the click wheel's, in color, with photos. Its version numbers start again from 1.0, so on that model these
// take the place of the first ones. The later color models do the same below.
if (IS_PHOTO) {
  RELEASES['1.0'] = {
    ...RELEASES['3.0'],
    main: ['music', 'photos', 'extras', 'settings', 'shuffleSongs', 'light'],
    menuChoices: ['music', 'playlists', 'artists', 'albums', 'songs', 'genres', 'composers', 'photos', 'extras', 'clock', 'contacts', 'calendar', 'notes', 'games', 'settings', 'shuffleSongs', 'light'],
    settings: ['about', 'mainMenu', 'shuffle', 'repeat', 'backlight', 'readingSpeed', 'equalizer', 'soundCheck', 'clicker', 'dateTime', 'language'],
    subSettings: ['time', 'timeInTitle', 'slideTime', 'slideMusic', 'slideRepeat', 'slideShuffle', 'transitions', 'tvOut', 'tvSignal'],
    showsArt: true,
    artFirst: true,
  };
  RELEASES['1.1'] = { ...RELEASES['1.0'], transitions: ['Off', 'Random', ...TRANSITIONS], chosen: { transitions: 'Random' } };
  RELEASES['1.2.1'] = { ...RELEASES['1.1'], hasPodcasts: true };
} else if (IS_MINI) {
  // The minis' own, which also starts from 1.0: that of the third generation, and then of the fourth. Apple lists the audiobooks' speed
  // and clicks in the headphones only for the second mini.
  RELEASES['1.0'] = RELEASES['2.1'];
  RELEASES['1.2'] = { ...RELEASES['1.0'], main: RELEASES['2.3'].main, extras: RELEASES['2.3'].extras, savesPlaylists: true, title: `${NAME} mini` };
  RELEASES['1.3'] = { ...RELEASES['3.0'], title: `${NAME} mini` };
  const [first, second] = ['1.2', '1.3'].map((version) => ({ ...RELEASES[version], hasPodcasts: true }));
  Object.defineProperty(RELEASES, '1.4.1', { enumerable: true, get: () => (IS_MINI_2 ? second : first) });
} else if (HAS_COLOR) {
  RELEASES['1.0'] = {
    ...RELEASES['3.1.1'],
    main: ['music', 'photos', 'videos', 'extras', 'settings', 'shuffleSongs'],
    menuChoices: ['music', 'playlists', 'artists', 'albums', 'songs', 'podcasts', 'genres', 'composers', 'photos', 'videos', 'extras', 'clock', 'games', 'contacts', 'calendar', 'notes', 'settings', 'shuffleSongs'],
    settings: ['about', 'mainMenu', 'shuffle', 'repeat', 'backlight', 'readingSpeed', 'equalizer', 'compilations', 'soundCheck', 'clicker', 'dateTime', 'language'],
    subSettings: ['time', 'timeInTitle', 'slideTime', 'slideRepeat', 'slideShuffle', 'transitions', 'tvOut', 'tvSignal', 'widescreen'],
    extras: ['clock', 'games', 'contacts', 'calendar', 'notes'],
    backlight: ['Off', '2 Seconds', '5 Seconds', '10 Seconds', '15 Seconds', '20 Seconds', '30 Seconds', 'Always On'],
    chosen: { backlight: '10 Seconds' },
    showsArt: true,
    menuHoldGoesHome: true,
  };
  RELEASES['1.1.1'] = { ...RELEASES['1.0'], settings: RELEASES['1.0'].settings.toSpliced(4, 0, 'volumeLimit') };
  RELEASES['1.2'] = { ...RELEASES['1.1.1'], showsLetter: true };
  RELEASES['1.3'] = RELEASES['1.2'];
}
// The nano's is the fifth's without video and with photos, and with tools of its own. The fifth had them too, but they are not modeled there.
// Its later updates are not known to have changed a menu.
if (IS_NANO) {
  const fifth = RELEASES['1.0'];
  RELEASES['1.0'] = {
    ...fifth,
    main: fifth.main.filter((id) => id !== 'videos'),
    menuChoices: [...fifth.menuChoices.filter((id) => id !== 'videos').toSpliced(-2, 0, 'stopwatch', 'screenLock'), 'light'],
    settings: fifth.settings.toSpliced(-1, 0, 'contactSettings'),
    subSettings: ['sortNames', 'displayNames', 'time', 'timeInTitle', 'slideTime', 'slideMusic', 'slideRepeat', 'slideShuffle', 'transitions'],
    extras: [...fifth.extras, 'stopwatch', 'screenLock'],
    transitions: ['Off', 'Random', ...TRANSITIONS],
    chosen: { ...fifth.chosen, transitions: 'Random' },
  };
  RELEASES['1.1.1'] = { ...RELEASES['1.0'], settings: RELEASES['1.0'].settings.toSpliced(4, 0, 'volumeLimit') };
  for (const version of ['1.2', '1.3.1']) RELEASES[version] = RELEASES['1.1.1'];
}
// The second nano's starts from 1.0 again, with Search and with the letters over long lists.
if (IS_NANO_2) {
  const { menuChoices } = RELEASES['1.1.1'];
  RELEASES['1.0'] = {
    ...RELEASES['1.1.1'],
    music: ['playlists', 'artists', 'albums', 'songs', 'podcasts', 'genres', 'composers', 'audiobooks', 'search'],
    menuChoices: menuChoices.toSpliced(menuChoices.indexOf('photos'), 0, 'search'),
    showsLetter: true,
  };
  for (const version of ['1.1', '1.1.3']) RELEASES[version] = RELEASES['1.0'];
}
// The metal front's software. Its numbers start from 1.0 once more, and no update is known to have changed its menus.
if (HAS_METAL_FRONT) {
  RELEASES['1.0'] = {
    ...RELEASES['1.2'],
    main: ['music', 'videos', 'photos', 'podcasts', 'extras', 'settings', 'shuffleSongs'],
    menuChoices: ['music', 'coverFlow', 'playlists', 'artists', 'albums', 'compilations', 'songs', 'genres', 'composers', 'audiobooks', 'videos', 'photos', 'podcasts', 'extras', 'clock', 'calendar', 'contacts', 'alarms', 'games', 'notes', 'settings', 'shuffleSongs'],
    music: ['coverFlow', 'playlists', 'artists', 'albums', 'songs', 'genres', 'composers', 'audiobooks'],
    musicChoices: ['coverFlow', 'playlists', 'artists', 'albums', 'compilations', 'songs', 'genres', 'composers', 'audiobooks'],
    settings: ['about', 'shuffle', 'repeat', 'mainMenu', 'musicMenu', 'volumeLimit', 'backlight', 'brightness', 'readingSpeed', 'equalizer', 'soundCheck', 'clicker', 'dateTime', 'sortBy', 'language'],
    extras: ['clock', 'calendar', 'contacts', 'alarms', 'games', 'notes'],
    showsArt: false, // it is always there
    choosesShuffle: true,
  };
  if (HAS_LATER_NANO) {
    const sixth = RELEASES['1.0'];
    Object.assign(sixth, {
      music: sixth.musicChoices, settings: [...sixth.settings, 'legal'],
      subSettings: ['time', 'timeInTitle', 'slideTime', 'slideMusic', 'slideRepeat', 'slideShuffle', 'transitions', ...VIDEO_SETTINGS],
      transitions: ['Off', 'Random', ...TRANSITIONS], chosen: { ...sixth.chosen, transitions: 'Random' },
    });
  }
  for (const version of ['1.0.1', '1.0.2', '1.0.3', '1.1', '1.1.1', '1.1.2', '1.1.3']) RELEASES[version] = RELEASES['1.0'];
}
// The last model's software. Holding Select brings up a menu, where the earlier ones add to the On-The-Go playlist at once.
if (HAS_METAL_FRONT && !HAS_LATER_NANO) {
  const { music, musicChoices, menuChoices } = RELEASES['1.0'];
  const withMixes = (ids) => ids.toSpliced(ids.indexOf('coverFlow') + 1, 0, 'geniusMixes');
  RELEASES['2.0.2'] = { ...RELEASES['1.0'], music: [...music, 'search'], musicChoices: [...musicChoices, 'search'], menuChoices: menuChoices.toSpliced(menuChoices.indexOf('videos'), 0, 'search'), hasGenius: true };
  RELEASES['2.0.3'] = { ...RELEASES['2.0.2'] };
  for (const menu of ['music', 'musicChoices', 'menuChoices']) RELEASES['2.0.3'][menu] = withMixes(RELEASES['2.0.2'][menu]);
  for (const version of ['2.0.4', '2.0.5']) RELEASES[version] = RELEASES['2.0.3'];
}

// The fourth nano's, with Genius and Search, and with some of the settings on two pages of their own. The first update brought Cover Flow
// into the menu, where before only turning the iPod sideways opened it. What the last one changed is not known.
if (IS_CURVED) {
  const { menuChoices, subSettings, ...third } = RELEASES['1.0'];
  const music = ['genius', 'playlists', 'artists', 'albums', 'compilations', 'songs', 'genres', 'composers', 'audiobooks', 'search'];
  const extras = ['alarms', 'calendar', 'clock', 'contacts', 'games', 'notes'];
  const pages = { playback: ['equalizer', 'soundCheck', 'volumeLimit', 'crossfade', 'readingSpeed', 'shake', 'energySaver'], general: ['mainMenu', 'musicMenu', 'backlight', 'brightness', 'fontSize', 'clicker', 'sortBy'] };
  RELEASES['1.0.2'] = {
    ...third, music, musicChoices: music, extras, pages, menuChoices: ['music', ...music, 'videos', 'photos', 'podcasts', 'extras', ...extras, 'settings', 'shuffleSongs'],
    settings: ['about', 'shuffle', 'repeat', 'playback', 'general', 'dateTime', 'language', 'legal'],
    subSettings: [...pages.playback, ...pages.general, 'previewPanel', ...subSettings], hasGenius: true,
  };
  const withFlow = ['coverFlow', ...music];
  RELEASES['1.0.3'] = {
    ...RELEASES['1.0.2'], music: withFlow, musicChoices: withFlow, menuChoices: ['music', 'coverFlow', ...RELEASES['1.0.2'].menuChoices.slice(1)],
    pages: { ...pages, general: pages.general.toSpliced(4, 0, 'rotation') }, subSettings: [...RELEASES['1.0.2'].subSettings, 'rotation'],
  };
  RELEASES['1.0.4'] = RELEASES['1.0.3'];
}
// The fifth nano's is the fourth's with what its new parts can do. Its update changed nothing in the menus.
if (IS_NANO_5) {
  const { main, menuChoices, music, settings, subSettings, pages, extras, chosen, ...fourth } = RELEASES['1.0.3'];
  const after = (list, id, ...more) => list.toSpliced(list.indexOf(id) + 1, 0, ...more);
  const withMixes = after(music, 'coverFlow', 'geniusMixes');
  const allExtras = [...after(extras, 'contacts', 'fitness'), 'screenLock', 'voiceMemos'];
  RELEASES['1.0.1'] = RELEASES['1.0.2'] = {
    ...fourth, music: withMixes, musicChoices: withMixes, main: after(main, 'podcasts', 'radio', 'camera'), extras: allExtras,
    menuChoices: ['music', ...withMixes, 'videos', 'photos', 'podcasts', 'radio', 'camera', 'extras', ...allExtras, 'settings', 'shuffleSongs'],
    settings: after(settings, 'general', 'radioRegion'), subSettings: [...subSettings, 'monoAudio', 'spokenMenus', 'livePause'], chosen: { ...chosen, backlight: '10 Seconds' },
    pages: { playback: [...pages.playback, 'monoAudio'], general: [...pages.general, 'spokenMenus'] },
  };
}

// What each generation came with, and what it could be updated to.
const VERSIONS_OF = { 1: ['1.0', '1.1', '1.2', '1.3', '1.5'], 2: ['1.2', '1.3', '1.5'], 3: ['2.0', '2.1', '2.3'], 4: ['3.0', '3.1.1'], photo: ['1.0', '1.1', '1.2.1'], 5: ['1.0', '1.1.1', '1.2', '1.3'], 6: ['1.0', '1.0.1', '1.1', '1.1.1', '1.1.2'], 7: ['2.0.2', '2.0.3', '2.0.4', '2.0.5'], mini: ['1.0', '1.2', '1.4.1'], mini2: ['1.3', '1.4.1'], nano: ['1.0', '1.1.1', '1.2', '1.3.1'], nano2: ['1.0', '1.1', '1.1.3'], nano3: ['1.0', '1.0.1', '1.0.2', '1.0.3', '1.1', '1.1.2', '1.1.3'], nano4: ['1.0.2', '1.0.3', '1.0.4'], nano5: ['1.0.1', '1.0.2'] };
export let VERSIONS = VERSIONS_OF[SHOWN];
// What Settings, then Main Menu can put on the main menu, in this order. Settings always stays there.
const MENU_CHOICES = ['music', 'playlists', 'browse', 'artists', 'albums', 'songs', 'genres', 'composers', 'extras', 'clock', 'contacts', 'calendar', 'notes', 'games', 'settings', 'shuffleSongs', 'light'];
const menuChoices = (version) => RELEASES[version].menuChoices ?? MENU_CHOICES;

export const PHOTOS_ACROSS = IS_CURVED ? 4 : 5; // small ones in a row
export const PHOTOS_DOWN = IS_NANO ? 4 : IS_NANO_5 ? 7 : IS_CURVED ? 6 : 5; // and rows of them on the screen
export const VISIBLE_CLOCKS = 2;
const BOOT_SECONDS = 2;
const UPDATE_SECONDS = 4;
export const VISIBLE_ROWS = IS_NANO_5 ? 11 : IS_CURVED ? 10 : IS_NANO ? 6 : IS_MINI ? 5 : IS_PHOTO ? 7 : HAS_METAL_FRONT && !IS_NANO_3 ? 8 : HAS_COLOR ? 9 : 6;

export const VISIBLE_SONGS = IS_NANO_5 ? 7 : 6;
const CARD_ROWS = 7; // on the back of an album in Cover Flow
const HAS_SONGS = ['songs', 'list', 'onTheGo', 'genius', 'albums', 'compilations'];
// On the fourth and the fifth nano songs and albums take two lines, the main menu leaves room for pictures, and an album in Cover Flow lies on its side.
export const isTall = ({ id, card }) => IS_CURVED && !card && HAS_SONGS.includes(id);
export const rowsShown = (screen) => (screen.card ? CARD_ROWS : IS_NANO && screen.id === 'clock' ? VISIBLE_CLOCKS : !IS_CURVED ? VISIBLE_ROWS : isTall(screen) ? VISIBLE_SONGS : screen.id === 'main' ? (IS_NANO_5 ? 9 : 7) : screen.id === 'effects' ? 16 : VISIBLE_ROWS);

// From Rockbox. The rest of the wheel's feel is in tuning.js.
export const COUNTS_PER_TURN = 96;
const HOLD_SELECT_SECONDS = 5;
const QUEUE_SECONDS = 1; // Select held this long adds a song to the On-The-Go playlist; estimated
const FLASH_SECONDS = 0.8;
const DAY_MINUTES = 24 * 60;
const RING_SECONDS = 20; // how long an alarm beeps, and how often: estimated
const BEEPS_PER_SECOND = 4;
const SEEK_RATE = 10;
const RESTART_AFTER = 3;
const VOLUME_BAR_SECONDS = 2;
const LETTER_ROWS = 20; // how long a list must be to show letters, and for how long: estimated
const LETTER_SECONDS = 0.7;
// Cover Flow, measured frame by frame in films of real ones. Everything starts fast and slows down with the fifth power of what is left.
const FLIP_SECONDS = { open: IS_CURVED ? 0.93 : 0.47, close: 1 }; // an album turning round to its songs, and back
const GLIDE_SECONDS = 0.95; // to the next album
const ROLLED_SECONDS = 0.6; // how long the bar beside the songs stays: estimated
const TURN_SECONDS = 0.32; // one page of the menus sliding out and the next one in
const SIDE_WAIT = IS_CURVED ? 0.45 : 0.68; // how long the wheel rests before the picture beside a menu follows it, or the one under it
const slowing = (seconds, all) => Math.max(1 - seconds / all, 0) ** 5; // the part that is left
const GENIUS_SONGS = 25; // in a list that Genius makes, the usual number in iTunes
const GENIUS_LEAST = 10; // other songs it needs; the real one wants them to be alike
const MOST_MIXES = 12;
export const SEARCH_KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', ...(IS_NANO_2 ? ['Delete', 'Done'] : [])];
const MOST_TYPED = 20;

// The disk spins up to fill the memory, then stops. Waits come from reviews of the launch model.
const BUFFERED_SONGS = 7;
const SPIN_UP_SECONDS = 4.5;
const REFILL_SECONDS = 2.5;
const IDLE_OFF_SECONDS = 120;
const STARTUP_VOLUMES = { Low: 25, Medium: 50, High: 75 };

const valuesOf = (ipod, key) => RELEASES[ipod.version][key] ?? SETTINGS[key].values;
const defaults = (version) => ({
  sleep: 'Off',
  ...Object.fromEntries([...RELEASES[version].settings, ...(RELEASES[version].subSettings ?? [])].filter((key) => SETTINGS[key]).map((key) => [key, RELEASES[version].chosen?.[key] ?? valuesOf({ version }, key)[0]])),
});

const link = (id) => ({ label: SCREENS[id].title, open: { id } });
// Built once: with a full iPod these lists are too long to rebuild for every frame.
const groups = (lists) => lists.map(([name, list]) => ({ label: name, open: { id: 'list', title: name, songs: list }, play: list }));
const songRows = (list) => list.map((song) => ({ label: song.title, start: { list, song } }));
// The largest genres. Songs from elsewhere may come without any; then each mix is four albums.
function mixesOf(byAlbum) {
  const genres = groupBy(albumOrder, 'genre').sort(([, a], [, b]) => b.length - a.length);
  const byFour = Array.from({ length: Math.ceil(byAlbum.length / 4) }, (_, i) => [`Mix ${i + 1}`, byAlbum.slice(i * 4, i * 4 + 4).flatMap(([, list]) => list)]);
  return (genres.length ? genres : byFour).slice(0, MOST_MIXES).map(([label, play]) => ({ label, play }));
}
const buildLists = () => {
  const byAlbum = groupBy(albumOrder, 'album');
  return {
    songs: songRows(songs), playlists: groups(playlists), artists: groups(artists), albums: groups(byAlbum),
    ...Object.fromEntries(['genre', 'composer'].map((field) => [`${field}s`, groups(groupBy(albumOrder, field))])),
    coverFlow: byAlbum.map(([name, list]) => ({ label: name, open: { id: 'list', title: 'Cover Flow', songs: list, card: name, turned: 0, from: 0, seconds: 0 }, play: list })),
    compilations: groups(byAlbum.filter(([, list]) => list.some(({ artist }) => artist !== list[0].artist))),
    mixes: mixesOf(byAlbum),
    withCovers: byAlbum.map(([, [song]]) => song).filter(hasCover),
  };
};
let lists = buildLists();

// Fills the iPod with other songs. It stops playing and goes back to the main menu, as after a real sync.
export function changeLibrary(ipod, library) {
  setLibrary(library);
  lists = buildLists();
  Object.assign(ipod, { queue: null, buffer: [], onTheGo: [], savedLists: [], stack: [mainOf(ipod.version)] });
}

// What Search finds, kept until something else is typed: a full iPod has too many songs to look through for every frame.
const folded = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
let found = {};
function find(typed, saved) {
  if (found.typed !== typed || found.lists !== lists || found.saved !== saved) {
    const kinds = { artist: lists.artists, album: lists.albums, song: lists.songs, playlist: [...lists.playlists, ...savedRows(saved)] };
    const rows = typed ? Object.entries(kinds).flatMap(([sign, all]) => all.filter(({ label }) => folded(label).includes(typed)).map((row) => (IS_NANO_2 && sign === 'song' ? row : { ...row, sign }))) : [];
    found = { typed, lists, saved, rows };
  }
  return found.rows;
}

// Playlists made on the iPod. One made by Genius keeps the song it came from, so that it can be made anew.
const savedRows = (saved) => saved.map(([name, list, seed]) => (seed ? { label: name, open: { id: 'genius', title: name, songs: list, seed, saved: true }, play: list } : groups([[name, list]])[0]));

// One song of every album that has a cover, for the pictures beside the menus.
export const songsWithCovers = () => lists.withCovers;

// Rows of the main menu that act at once instead of opening a screen.
const ACTIONS = { light: { label: 'Backlight', light: true }, shuffleSongs: { label: 'Shuffle Songs', shuffleSongs: true } };

// This simulator's own settings, on a page apart from the real ones. What only the browser page can do goes into
// "simulator.request", which the page carries out.
export const SIZES = ['Fit Window', 'Large', 'Actual Size', 'Fill Screen'];
export const VIEWS = ['Front', 'Angle', 'Side', 'Top', 'Back', ...(HAS_DOCK ? ['Bottom'] : [])];
const OPTIONS = {
  model: { title: 'Model', values: GENERATIONS, now: () => GENERATIONS[MODELS.indexOf(SHOWN)] },
  color: { title: 'Color', get values() { return COLORS; }, now: () => COLOR },
  software: { title: 'Software', get values() { return VERSIONS; }, now: (ipod) => ipod.version },
  size: { title: 'Size', values: SIZES, now: ({ simulator }) => simulator.size },
  view: { title: 'View', values: VIEWS, now: ({ simulator }) => simulator.view },
};
const optionRow = (option) => ({ label: OPTIONS[option].title, open: { id: 'option', title: OPTIONS[option].title, option } });
const CARD_MM = 85.6;
const DENSITY = { key: 'density', label: 'Actual Size', min: 2, max: 10, step: 0.02, show: (v) => `${Math.round(v * CARD_MM)} px` };
// The loudest that the wheel can make it.
const VOLUME_LIMIT = { key: 'volumeLimit', min: 10, max: 100, step: 2, show: (v) => (v === 100 ? 'No Limit' : `${v}%`) };
const BRIGHTNESS = { key: 'brightness', min: 0, max: 100, step: 4, show: (v) => `${v}%` };
const holderOf = (ipod, control) => (control === DENSITY ? ipod.simulator : WALK_CONTROLS.includes(control) ? ipod.walk : [VOLUME_LIMIT, BRIGHTNESS].includes(control) ? ipod : tuning);
// The control a "tune" screen changes: its value in words, and how far along its range it is.
export function tuned(ipod, { control } = current(ipod)) {
  const value = holderOf(ipod, control)[control.key];
  return { text: control.show(value), part: (value - control.min) / (control.max - control.min) };
}
const KEYS = [['Turn', 'Up, Down'], ['Select', 'Enter'], ['Menu', 'Escape'], ['Play', 'Space'], ['Skip', 'Left, Right']].map(([label, value]) => ({ label, value }));

// Contact cards and help: bold lines stand out, "space" leaves a gap above, a value stands at the right.
const CONTACTS = {
  Instructions: ['Your player can hold up', 'to 1,000 contacts.', 'Turn on disk use, then', 'drag contacts from your', 'address book into its', 'Contacts folder.', 'Eject it, and find them', 'on this screen.'].map((label) => ({ label })),
  Sample: [
    { label: 'Sample', bold: true }, { label: 'Accountant', space: true }, { label: 'Sample Company, Inc.' },
    { label: 'Phone', bold: true, space: true }, { label: 'Home:', value: '408-555-9292' }, { label: 'Work:', value: '408-555-3131' },
    { label: 'Mobile:', value: '408-555-1010' },
  ],
};
const NOTES = {
  Instructions: ['Your player can show', 'plain text files.', 'Turn on disk use, then', 'drag the files into its', 'Notes folder.', 'Eject it, and read them', 'on this screen.'].map((label) => ({ label })),
};
const textRows = (title, texts) => Object.keys(texts).map((label) => ({ label, open: { id: 'contact', title, lines: texts[label] } }));
export const VISIBLE_LINES = IS_MINI || IS_NANO ? 6 : HAS_COLOR && !IS_PHOTO ? (IS_NANO_5 ? 16 : IS_CURVED ? 13 : 10) : 8;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dateText = (date) => `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;

export function timeText({ settings }, date) {
  const minutes = String(date.getMinutes()).padStart(2, '0');
  if (settings.time === '24-hour') return `${date.getHours()}:${minutes}`;
  return `${date.getHours() % 12 || 12}:${minutes} ${date.getHours() < 12 ? 'AM' : 'PM'}`;
}
const dayMinutes = (date) => date.getHours() * 60 + date.getMinutes();
const alarmTime = (ipod, { alarm }) => timeText(ipod, new Date(2005, 0, 1, 0, alarm.minutes));

// The seconds on the stopwatch, in all and since the last lap.
export function stopwatchOf({ stopwatch: { seconds, laps, since }, now }) {
  const total = seconds + (since === null ? 0 : (now() - since) / 1000);
  return { total, lap: total - sumOf(laps) };
}
const inTenths = (seconds) => `${Math.floor(seconds / 60)}:${(Math.floor(seconds * 10) % 600 / 10).toFixed(1).padStart(4, '0')}`;
const sumOf = (laps) => laps.reduce((sum, lap) => sum + lap, 0);
const sessionLines = ({ began, laps }) => [
  { label: began, bold: true }, { label: 'Total', value: inTenths(sumOf(laps)), space: true },
  { label: 'Shortest', value: inTenths(Math.min(...laps)) }, { label: 'Longest', value: inTenths(Math.max(...laps)) }, { label: 'Average', value: inTenths(sumOf(laps) / laps.length) },
  ...laps.map((lap, i) => ({ label: `Lap ${i + 1}`, value: inTenths(lap) })),
];
// The combination, one number at a time. The screen stays there while the iPod is locked.
const codeScreen = (title, more) => ({ id: 'code', title, digits: [0, 0, 0, 0], at: 0, ...more });
const lockedScreen = () => codeScreen('Enter Code', { locks: true });
const newCodeScreen = () => codeScreen('Enter New Code', { isNew: true });
const isScreenLocked = ({ stack }) => stack.some(({ locks }) => locks);

// The rows that change settings, or open the page a key names.
const settingRows = (ipod, keys) => keys.map((key) => {
  if (!SETTINGS[key]) return link(key);
  const { label, inline, valueInLabel } = SETTINGS[key];
  const value = ipod.settings[key];
  if (inline) return { label, value, cycle: key };
  return { label: valueInLabel ? `${label} - ${value}` : label, open: { id: 'choice', title: label, setting: key } };
});
const photoRows = (ipod, { photos }) => photos.map((photo) => ({ label: photo.name }));
const emptyList = (label) => ({ label, open: { id: 'list', title: label, songs: [] } });
const dated = (ipod, date) => `${dateText(date)} ${timeText(ipod, date)}`;
const SCREENS = {
  main: {
    title: NAME,
    rows: (ipod) => [
      ...ipod.main.map((id) => ACTIONS[id] ?? link(id)),
      ...(ipod.walk?.on && !ipod.main.includes('pedometer') ? [link('pedometer')] : []),
      ...(ipod.queue ? [{ label: 'Now Playing', open: { id: 'nowPlaying' } }] : []),
    ],
  },
  playlists: { title: 'Playlists', rows: ({ version, savedLists }) => (RELEASES[version].queuesSongs ? [...lists.playlists, ...savedRows(savedLists), link('onTheGo')] : lists.playlists) },
  onTheGo: { title: 'On-The-Go', rows: ({ version, onTheGo }) => [...songRows(onTheGo), ...(RELEASES[version].savesPlaylists ? [link('savePlaylist')] : []), { label: 'Clear Playlist', clear: true }] },
  savePlaylist: { title: 'Save Playlist', rows: () => [{ label: 'Cancel', back: true }, { label: 'Save Playlist', save: true }] },
  music: {
    title: 'Music',
    rows: ({ version, music }) => music?.map(link) ?? [...['playlists', 'artists', 'albums', 'songs', ...(RELEASES[version].hasPodcasts ? ['podcasts'] : []), 'genres', 'composers'].map(link), emptyList('Audiobooks')],
  },
  browse: { title: 'Browse', rows: () => ['artists', 'albums', 'songs', 'genres', 'composers'].map(link) },
  artists: { title: 'Artists', rows: () => lists.artists },
  albums: { title: 'Albums', rows: () => lists.albums },
  coverFlow: { title: 'Cover Flow', rows: () => lists.coverFlow },
  geniusMixes: { title: 'Genius Mixes', rows: () => lists.mixes },
  genius: { title: 'Genius', note: (ipod, { seed }) => (seed ? '' : 'Hold Select on a song, then choose Start Genius.'), rows: (ipod, { songs: list, saved }) => !list ? [] : [...(saved ? [] : [{ label: 'Save Playlist', keep: true }]), { label: 'Refresh', refresh: true }, ...songRows(list)] },
  // Typing: the results so far, and no selected row. Then the results as a list, whose first row goes back to typing.
  search: { title: 'Search', rows: ({ savedLists }, { typed, typing }) => [...(typing || IS_NANO_2 ? [] : [{ label: 'Search', type: true }]), ...find(typed ?? '', savedLists)] },
  // What holding Select on a row or on Now Playing offers.
  commands: {
    title: 'Options',
    rows: (ipod, { songs: list, song, isPlaying }) => [
      ...(song && canGenius() ? [{ label: 'Start Genius', genius: song }] : []),
      { label: `${ipod.stack.at(-2)?.id === 'onTheGo' ? 'Remove from' : 'Add to'} On-The-Go`, queue: list },
      ...(isPlaying ? ['album', 'artist'].map((field) => ({ label: `Browse ${field === 'album' ? 'Album' : 'Artist'}`, open: { id: 'list', title: song[field], songs: like(ipod, song, field) } })) : []),
      { label: 'Cancel' },
    ],
  },
  compilations: { title: 'Compilations', rows: () => lists.compilations },
  audiobooks: { title: 'Audiobooks', rows: () => [] },
  genres: { title: 'Genres', rows: () => lists.genres },
  composers: { title: 'Composers', rows: () => lists.composers },
  songs: { title: 'Songs', rows: () => lists.songs },
  podcasts: { title: 'Podcasts', rows: () => [] },
  list: { rows: (ipod, screen) => songRows(screen.songs) },
  extras: { title: 'Extras', rows: (ipod) => [...(RELEASES[ipod.version].extras ?? ['contacts', 'calendar', 'clock']).map(link), ...(RELEASES[ipod.version].extras?.includes('games') ? [] : [{ label: 'Game', open: { id: 'brick' } }])] },
  games: { title: 'Games', rows: () => [link('brick')] },
  notes: { title: 'Notes', rows: () => textRows('Notes', NOTES) },
  mainMenu: { title: 'Main Menu', rows: ({ main, version, settings }) => [...(settings.previewPanel ? [{ label: SETTINGS.previewPanel.label, value: settings.previewPanel, cycle: 'previewPanel' }] : []), ...menuChoices(version).filter((id) => id !== 'settings').map((id) => ({ label: ACTIONS[id]?.label ?? SCREENS[id].title, value: main.includes(id) ? 'On' : 'Off', onMenu: id }))] },
  musicMenu: { title: 'Music Menu', rows: ({ music, version }) => RELEASES[version].musicChoices.map((id) => ({ label: SCREENS[id].title, value: music.includes(id) ? 'On' : 'Off', onMusicMenu: id })) },
  contacts: { title: 'Contacts', rows: () => textRows('Contacts', CONTACTS) },
  contact: { plain: true, rows: (ipod, screen) => screen.lines },
  calendar: { title: HAS_METAL_FRONT ? 'Calendars' : 'Calendar', plain: true, rows: (ipod, screen) => [{ label: dateText(screen.day) }] },
  alarms: { title: 'Alarms', rows: () => [{ label: SETTINGS.sleep.label, open: { id: 'choice', title: SETTINGS.sleep.label, setting: 'sleep' } }] },
  clock: HAS_METAL_FRONT ? { title: 'Clocks', rows: () => [] } : IS_NANO
    ? { title: 'Clock', rows: (ipod) => [...ipod.clocks.map((clock) => ({ label: clock.city, value: timeText(ipod, timeOn(clock, ipod.now())), clock, open: { id: 'city', title: clock.city, clock } })), { label: 'New Clock', open: { id: 'regions' } }] }
    : HAS_DOCK
    ? { title: 'Clock', rows: () => [{ label: SETTINGS.sleep.label, open: { id: 'choice', title: SETTINGS.sleep.label, setting: 'sleep' } }] }
    : { title: 'Clock', plain: true, rows: (ipod) => [{ label: dateText(ipod.now()) }] },
  city: { rows: (ipod, { clock }) => [
    { label: 'Alarm Clock', open: { id: 'alarm', clock } },
    { label: 'Change City', open: { id: 'regions', clock } },
    { label: 'Daylight Saving Time', value: clock.isSummer ? 'On' : 'Off', summer: clock },
    { label: 'Delete This Clock', open: { id: 'deleteClock', clock } },
    { label: SETTINGS.sleep.label, open: { id: 'choice', title: SETTINGS.sleep.label, setting: 'sleep' }, apart: true },
  ] },
  deleteClock: { title: 'Delete Clock', rows: (ipod, { clock }) => [{ label: 'Cancel', back: true }, { label: 'Delete', removes: clock }] },
  regions: { title: 'Region', rows: (ipod, { clock }) => Object.keys(CITIES).map((region) => ({ label: region, open: { id: 'cities', title: region, clock } })) },
  cities: { rows: (ipod, { title }) => CITIES[title].map((place) => ({ label: place[0], place })) },
  alarm: { title: 'Alarm Clock', rows: (ipod, { clock }) => [
    { label: 'Alarm', value: clock.alarm.on ? 'On' : 'Off', alarm: { on: !clock.alarm.on } },
    { label: 'Time', open: { id: 'alarmTime', clock } },
    { label: 'Sound', open: { id: 'alarmSound', clock } },
  ] },
  alarmTime: { title: 'Alarm Time', rows: () => [], says: (ipod, { clock }) => alarmTime(ipod, clock) },
  alarmSound: { title: 'Sound', rows: () => ['Beep', ...playlists.map(([name]) => name)].map((sound) => ({ label: sound, alarm: { sound } })) },
  stopwatch: { title: 'Stopwatch', rows: ({ sessions }) => [{ label: 'Timer', open: { id: 'timer' } }, ...sessions.map((session) => ({ label: session.began, open: { id: 'contact', title: 'Session', lines: sessionLines(session), session } }))] },
  deleteSession: { title: 'Delete Session', rows: (ipod, { session }) => [{ label: 'Cancel', back: true }, { label: 'Delete', drops: session }] },
  timer: { title: 'Stopwatch', rows: (ipod) => (ipod.stopwatch.since !== null ? ['Pause', 'Lap'] : stopwatchOf(ipod).total ? ['Resume', 'Done'] : ['Start']).map((label) => ({ label, times: label })) },
  screenLock: { title: 'Screen Lock', rows: ({ combination }) => [
    combination ? { label: 'Change Combination', open: codeScreen('Enter Old Code') } : { label: 'Set Combination', open: newCodeScreen() },
    { label: 'Turn Screen Lock On', open: { id: 'lockScreen' } },
  ] },
  lockScreen: { title: 'Screen Lock', rows: () => [{ label: 'Lock', locksScreen: true }, { label: 'Cancel', back: true }] },
  code: { rows: () => [], says: (ipod, { digits, at }) => `${digits.join(' ')}, number ${at + 1} of 4` },
  contactSettings: { title: 'Contacts', rows: (ipod) => settingRows(ipod, ['sortNames', 'displayNames']) },
  settings: {
    title: 'Settings',
    rows: (ipod) => [
      ...settingRows(ipod, RELEASES[ipod.version].settings),
      link('reset'),
      link('simulator'),
    ],
  },
  playback: { title: 'Playback', rows: (ipod) => settingRows(ipod, RELEASES[ipod.version].pages.playback) },
  general: { title: 'General', rows: (ipod) => settingRows(ipod, RELEASES[ipod.version].pages.general) },
  photos: { title: 'Photos', rows: () => {
    const isLate = HAS_METAL_FRONT && !IS_CURVED;
    const name = isLate || IS_NANO_5 ? 'All Photos' : 'Photo Library';
    const [all, ...albums] = HAS_PHOTOS ? [[name, PHOTOS], ...ALBUMS].map(([label, photos]) => ({ label, photos, open: { id: 'thumbs', title: label, photos } })) : [emptyList(name)];
    return isLate ? [all, link('slideshow'), ...albums] : [link('slideshow'), all, ...albums];
  } },
  thumbs: { rows: photoRows }, // small, five in a row
  photo: { rows: photoRows }, // one alone
  slides: { rows: photoRows },
  slideshow: { title: IS_NANO_5 || HAS_METAL_FRONT && !IS_CURVED ? 'Settings' : 'Slideshow Settings', rows: (ipod) => settingRows(ipod, ['slideTime', ...(HAS_PHOTOS ? ['slideMusic'] : []), 'slideRepeat', 'slideShuffle', 'transitions', ...(IS_NANO ? [] : ['tvOut', 'tvSignal'])]) },
  videos: { title: 'Videos', rows: ({ version }) => [...(HAS_METAL_FRONT ? ['Movies', ...(version === '1.0' ? [] : ['Rentals']), 'TV Shows', 'Music Videos', 'Video Playlists'] : ['Video Playlists', 'Movies', 'Music Videos', 'TV Shows', 'Video Podcasts']).map(emptyList), ...(IS_NANO_5 ? [{ label: 'Camera Videos', open: { id: 'cameraRoll' } }] : []), link('videoSettings')] },
  videoSettings: { title: HAS_METAL_FRONT ? 'Settings' : 'Video Settings', rows: (ipod) => settingRows(ipod, VIDEO_SETTINGS) },
  dateTime: { title: 'Date & Time', rows: (ipod) => settingRows(ipod, ['time', 'timeInTitle']) },
  volumeLimit: { title: 'Volume Limit', rows: (ipod) => [{ label: 'Limit', value: VOLUME_LIMIT.show(ipod.volumeLimit), tune: VOLUME_LIMIT }] },
  brightness: { title: 'Brightness', rows: (ipod) => [{ label: 'Brightness', value: BRIGHTNESS.show(ipod.brightness), tune: BRIGHTNESS }] },
  simulator: {
    title: 'Simulator',
    rows: (ipod, { said }) => [
      optionRow('model'),
      ...(COLORS.length > 1 ? [optionRow('color')] : []),
      optionRow('software'),
      optionRow('size'),
      ...(ipod.simulator.size === 'Fill Screen' ? [] : [optionRow('view')]),
      ...(IS_CURVED ? [{ label: 'Turn Sideways', open: { id: 'coverFlow' } }] : []), // which opens it on the real one
      ...(ipod.simulator.tilt === null ? [] : [{ label: 'Tilt', value: ipod.simulator.tilt ? 'On' : 'Off', tilt: true }]), // null: a device without it
      { label: 'Wheel', open: { id: 'tunings', title: 'Wheel', group: 'wheel' } },
      { label: 'Hold Times', open: { id: 'tunings', title: 'Hold Times', group: 'hold' } },
      ...(ipod.simulator.spotify ? [link('spotify')] : []),
      { label: 'Keys', open: { id: 'contact', title: 'Keys', lines: KEYS } },
      { label: 'Computer Cable', value: ipod.cable === null ? 'Out' : 'In', cable: true },
      { label: 'Copy Values', value: said?.copy, request: 'copy' },
      { label: 'Reset Values', value: said?.reset, resetValues: true },
    ],
  },
  option: { rows: (ipod, { option }) => OPTIONS[option].values.map((value) => ({ label: value, pick: value })) },
  tunings: { rows: (ipod, { group }) => CONTROLS.filter((control) => control.group === group).map((control) => ({ label: control.label, value: control.show(tuning[control.key]), tune: control })) },
  tune: {
    rows: () => [],
    note: (ipod, { control }) => {
      if (control === DENSITY) return 'Turn the wheel until the gray bar on the page is as wide as a bank card.';
      return control.group === 'wheel' && ipod.simulator.speed ? `Your last turn: ${Math.round(ipod.simulator.speed)}°/s` : '';
    },
  },
  spotify: {
    title: 'Spotify',
    rows: ({ simulator: { spotify } }) => (spotify.connected
      ? [{ label: 'Disconnect', request: 'spotify' }]
      : [{ label: 'Connect', request: 'spotify' }, { label: 'My Own App', value: spotify.ownApp ? 'On' : 'Off', request: 'ownApp' }]),
    note: ({ simulator }) => simulator.spotify.note,
  },
  choice: { rows: (ipod, screen) => valuesOf(ipod, screen.setting).map((value) => ({ label: value, choose: value })) },
  legal: { title: 'Legal', plain: true, rows: () => ['The real player shows its', 'copyright and license', 'notices here.'].map((label) => ({ label })) },
  reset: { title: HAS_LATER_NANO ? 'Reset Settings' : 'Reset All Settings', rows: () => [{ label: 'Cancel', back: true }, { label: 'Reset', reset: true }] },
  about: {
    title: 'About',
    plain: true,
    // The sixth shows this on two screens, which Select changes, and the later nanos on three. What goes on the sixth's is a guess.
    rows: (ipod, { page = 0 }) => (HAS_LATER_NANO ? [{ label: titleOf(ipod.stack[0]), centered: true }, ...ABOUT_PAGES[page](ipod)] : HAS_METAL_FRONT ? [ABOUT(ipod).slice(0, 4), [...ABOUT(ipod).slice(0, 1), ...ABOUT(ipod).slice(4)]][page] : ABOUT(ipod)),
  },
  nowPlaying: { title: 'Now Playing', rows: () => [] },
  brick: { title: 'Brick', rows: () => [] },
};
if (IS_NANO_5) Object.assign(SCREENS, ownScreens({ link, emptyList, settingRows, dated }));
const capacity = () => ({ 1: '4.6 GB', 2: '9.2 GB', 3: '13.9 GB', 4: '18.6 GB', photo: IS_RED ? '18.6 GB' : '55.8 GB', 5: '27.9 GB', 6: '74.4 GB', 7: '148.8 GB', mini: '3.7 GB', mini2: '5.6 GB', nano: '3.7 GB', nano2: IS_BLACK ? '7.4 GB' : '3.7 GB', nano3: COLOR === 'Silver' ? '3.7 GB' : '7.4 GB', nano4: '7.4 GB', nano5: '7.4 GB' })[SHOWN];
// What the metal fronts say and show of their memory: "part" of it is used.
export function storage() {
  const all = parseFloat(capacity());
  // Music is counted on a player of 4.6 GB, and takes as much on the large ones.
  const free = HAS_METAL_FRONT && !HAS_LATER_NANO ? all - 4.6 + parseFloat(freeSpace()) : Math.min(parseFloat(freeSpace()), all);
  return { used: `${(all - free).toFixed(1)} GB`, free: `${free.toFixed(1)} GB`, part: 1 - free / all };
}
const ABOUT_PAGES = [
  () => (IS_CURVED ? Object.entries({ Audio: storage().used, Video: '0 KB', Photos: '0 KB', Other: '0 KB', 'Free Space': storage().free }).map(([label, value]) => ({ label, value })) : [{ label: 'Used', value: storage().used }, { label: 'Free', value: storage().free }]),
  () => Object.entries({ Songs: songs.length, Videos: 0, Podcasts: 0, ...(IS_NANO_5 ? { 'iTunes U': 0 } : {}), Photos: PHOTOS.length, Games: 1, Contacts: Object.keys(CONTACTS).length - 1 }).map(([label, count]) => ({ label, value: String(count) })),
  ({ version }) => [{ label: 'Serial Number', value: serialOf() }, { label: 'Model', value: modelOf().replace(/LL$/, '') }, { label: 'Version', value: `${version} Mac` }],
];
const ABOUT = (ipod) => [
  { label: RELEASES[ipod.version].title ?? NAME, centered: true },
  { label: 'Songs', value: String(songs.length) },
  ...(HAS_PHOTOS ? [{ label: 'Photos', value: String(PHOTOS.length) }] : HAS_COLOR ? [{ label: 'Videos', value: '0' }, { label: 'Photos', value: '0' }] : []),
  { label: 'Capacity', value: capacity() },
  { label: 'Available', value: HAS_METAL_FRONT ? storage().free : freeSpace() },
  { label: 'Version', value: ipod.version },
  { label: 'S/N', value: serialOf() },
  ...(HAS_DOCK ? [{ label: 'Model', value: modelOf() }] : []),
  ...(IS_PHOTO ? [{ label: 'Format', value: 'Windows' }] : []),
];

export function createIpod(version = VERSIONS[0], random = Math.random) {
  return {
    version, settings: defaults(version), main: RELEASES[version].main, music: RELEASES[version].music, onTheGo: [], savedLists: [], ratings: new Map(), flash: 0, stack: [mainOf(version)], queue: null, booting: 0,
    on: true, locked: false, lit: false, litSeconds: 0, volume: 50, volumeBar: 0, volumeLimit: 100, brightness: 100, artSeconds: 0, artWas: 0, letter: null, // { text, seconds }: the big one over a list that rushes by
    battery: { level: 1, charging: false },
    animated: false, slide: null, // whether pages slide, and the one that does: { from, way, seconds, all }, "from" being the iPod before it
    clocks: [homeClock()], stopwatch: { seconds: 0, laps: [], since: null }, sessions: [], combination: null, ringing: 0,
    cable: null, // seconds since the FireWire cable went in
    held: {}, // button -> { seconds, used }: "used" means a hold already acted, so release does nothing
    carry: 0, // wheel counts not yet worth a full row
    buffer: [], // songs already read from the disk
    // spotify is { connected, ownApp, note } once the page offers it; view is null when turned by hand.
    simulator: { size: SIZES[0], view: VIEWS[0], density: 96 / 25.4, speed: 0, tilt: null, spotify: null, underlined: false, request: null },
    idle: 0, sleepLeft: 0, clicks: 0, random, now: () => new Date(),
    ...(IS_NANO_5 ? createOwn() : {}),
  };
}

const entry = (screen) => ({ ...screen, selected: 0, top: 0 });
const mainOf = (version) => entry({ id: 'main', title: RELEASES[version].title ?? NAME });
export const current = (ipod) => ipod.stack.at(-1);
export const titleOf = (screen) => screen.title ?? SCREENS[screen.id].title;
export const rowsOf = (ipod, screen = current(ipod)) => SCREENS[screen.id].rows(ipod, screen);
// Plain screens show text without a selected row.
export const isPlain = (screen) => Boolean(SCREENS[screen.id].plain);
export const noteOf = (ipod, screen = current(ipod)) => SCREENS[screen.id].note?.(ipod, screen);
// What only a screen's drawing tells, in words.
export const sayingOf = (ipod, screen = current(ipod)) => SCREENS[screen.id].says?.(ipod, screen);
export const nowPlaying = ({ queue }) => queue.list[queue.index];

function select(screen, index) {
  screen.selected = index;
  if (screen.id === 'thumbs') {
    const row = index - (index % PHOTOS_ACROSS);
    screen.top = Math.min(Math.max(screen.top, row - (PHOTOS_DOWN - 1) * PHOTOS_ACROSS), row);
    return;
  }
  const visible = rowsShown(screen);
  screen.top = Math.min(Math.max(screen.top, index - visible + 1), index);
}

function open(ipod, screen) {
  ipod.stack.push(entry(screen));
  screen.songs?.load?.();
  if (IS_NANO_5) openOwn(ipod, screen);
  if (screen.id === 'pedometer' && !ipod.walk.weight) { // it asks once
    ipod.walk.weight = 150;
    open(ipod, { id: 'tune', title: 'Weight', control: WEIGHT });
  }
  if (screen.id === 'genius' && !screen.songs) Object.assign(current(ipod), ipod.genius); // the last one it made
  if (screen.id === 'brick') current(ipod).game = createGame();
  if (screen.id === 'coverFlow') current(ipod).at = 0; // the album in the middle, which glides to the selected one
  if (screen.card) { // an album that was still turning back turns round again from there
    const albums = ipod.stack.at(-2);
    current(ipod).from = current(ipod).turned = albums.closing?.turned ?? 0;
    albums.closing = null;
  }
  if (screen.id === 'search') Object.assign(current(ipod), { typed: '', typing: true, at: 0 }); // "at" is the letter it is on
  if (screen.id === 'calendar') showDay(current(ipod), ipod.now());
  if (screen.id === 'alarmSound') select(current(ipod), Math.max(rowsOf(ipod).findIndex(({ label }) => label === screen.clock.alarm.sound), 0));
  if (screen.setting) select(current(ipod), Math.max(valuesOf(ipod, screen.setting).indexOf(ipod.settings[screen.setting]), 0));
  if (screen.option) select(current(ipod), Math.max(OPTIONS[screen.option].values.indexOf(OPTIONS[screen.option].now(ipod)), 0));
}

// Shows a list of photos one after the other, from this one on.
function startSlides(ipod, photos, from = 0) {
  if (ipod.settings.slideShuffle === 'On') {
    const others = shuffled(ipod, photos.filter((photo, i) => i !== from));
    [photos, from] = [[photos[from], ...others], 0];
  }
  const music = playlists.find(([name]) => name === ipod.settings.slideMusic)?.[1];
  if (music?.length) {
    start(ipod, music);
    ipod.stack.pop(); // Now Playing, which that opened
  } else music?.load?.();
  open(ipod, { id: 'slides', title: 'Slideshow', photos, seconds: 0, playing: true });
  current(ipod).selected = from;
}

function nextSlide(ipod, screen, direction) {
  const { photos, selected } = screen;
  const last = photos.length - 1;
  const next = selected + direction;
  if (next > last && ipod.settings.slideRepeat === 'Off') return ipod.stack.pop();
  const kind = ipod.settings.transitions;
  Object.assign(screen, {
    selected: next > last ? 0 : Math.max(next, 0), seconds: 0, before: kind === 'Off' || !screen.playing ? null : photos[selected],
    transition: kind === 'Random' ? TRANSITIONS[Math.floor(ipod.random() * TRANSITIONS.length)] : kind === 'On' ? 'Wipe Across' : kind,
  });
}

function pressOnPhotos(ipod, screen, button) {
  const { photos, selected } = screen;
  const direction = { next: 1, previous: -1 }[button];
  if (screen.id === 'slides') {
    if (direction) nextSlide(ipod, screen, direction);
    else if (button === 'play') {
      screen.playing = !screen.playing;
      if (ipod.queue && ipod.queue.playing !== screen.playing) ipod.queue.playing = screen.playing;
    }
  } else if (direction) select(screen, clamp(selected + direction * (screen.id === 'thumbs' ? PHOTOS_DOWN * PHOTOS_ACROSS : 1), photos.length - 1));
  else if (button === 'select' && screen.id === 'thumbs') {
    open(ipod, { id: 'photo', title: screen.title, photos });
    current(ipod).selected = selected;
  } else startSlides(ipod, photos, selected);
}

function showDay(screen, day) {
  screen.day = day;
  screen.title = `${MONTHS[day.getMonth()]} ${day.getFullYear()}`;
}

// Another month keeps the day, or takes the last one the month has.
function turnMonth(screen, months) {
  const { day } = screen;
  const last = new Date(day.getFullYear(), day.getMonth() + months + 1, 0);
  last.setDate(Math.min(day.getDate(), last.getDate()));
  showDay(screen, last);
}

function shuffled(ipod, items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(ipod.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Puts the source list in playing order. With no song given, shuffle also picks where to start.
function arrange(ipod, source, song) {
  const mode = ipod.settings.shuffle;
  if (mode === 'Off') return { list: source, index: song ? source.indexOf(song) : 0 };
  if (mode === 'Albums') {
    const albums = shuffled(ipod, new Set(source.map(({ album }) => album)));
    if (song) albums.sort((a, b) => (b === song.album) - (a === song.album));
    const list = albums.flatMap((album) => source.filter((other) => other.album === album));
    return { list, index: song ? list.indexOf(song) : 0 };
  }
  const list = shuffled(ipod, source);
  if (song) list.sort((a, b) => (b === song) - (a === song));
  return { list, index: 0 };
}

function rearrange(ipod) {
  if (ipod.queue) Object.assign(ipod.queue, arrange(ipod, ipod.queue.source, nowPlaying(ipod)));
}

function start(ipod, source, song) {
  if (!source.length) {
    // Songs that are still to be fetched. Starts them once they are here, unless something else plays by then.
    const { stack, queue } = ipod;
    source.load?.().then(() => { if (source.length && ipod.queue === queue && ipod.stack === stack) start(ipod, source); });
    return;
  }
  if (IS_NANO_5) stopRadio(ipod);
  ipod.queue = { source, ...arrange(ipod, source, song), seconds: 0, shownFor: 0, wait: 0, playing: true, showRemaining: false, scrubbing: false, art: false, rating: false, shuffling: false };
  readDisk(ipod);
  if (!isScreenLocked(ipod)) open(ipod, { id: 'nowPlaying' });
}

function readDisk(ipod) {
  const { queue, buffer } = ipod;
  queue.wait = 0;
  if (buffer.includes(nowPlaying(ipod))) return;
  queue.wait = buffer.length ? REFILL_SECONDS : SPIN_UP_SECONDS;
  fillBuffer(ipod);
}

function fillBuffer({ buffer, queue }) {
  buffer.splice(0, buffer.length, ...queue.list.slice(queue.index, queue.index + BUFFERED_SONGS));
}

export const isAudible = ({ on, queue, held }) =>
  Boolean(on && queue?.playing && !queue.wait && !queue.scrubbing && !held.next?.used && !held.previous?.used);

// Real iPods were updated from a computer. Switching here is this simulator's own addition.
// The settings that another version has too stay as they are.
function settingsFor(ipod, version) {
  const settings = defaults(version);
  for (const key in settings) {
    if (valuesOf({ version }, key).includes(ipod.settings[key])) settings[key] = ipod.settings[key];
  }
  return settings;
}
export const switchVersion = (ipod, version) => restart(ipod, version, settingsFor(ipod, version));

// Turns this iPod into another model with the same body, and its software with it. The song goes on, and the menu stays on the same row.
export function changeModel(ipod, model, color, wanted) {
  const labels = pathOf(ipod);
  setModel(model, color);
  VERSIONS = VERSIONS_OF[model];
  const version = VERSIONS.includes(wanted) ? wanted : VERSIONS[0];
  Object.assign(ipod, { version, settings: settingsFor(ipod, version), main: RELEASES[version].main, music: RELEASES[version].music });
  ipod.stack[0].title = mainOf(version).title;
  ipod.stack.forEach((screen, i) => select(screen, Math.max(rowsOf(ipod, screen).findIndex(({ label }) => label === labels[i]), 0)));
}

// The label of the chosen row on each page that is open.
export const pathOf = (ipod) => ipod.stack.map((screen) => rowsOf(ipod, screen)[screen.selected]?.label);

// A new iPod that goes on where one of another model was, after the modules have loaded again. The old one came from the modules before,
// so of its pages only the path is of use, and it leads as far as this model has them.
export function takeOver(old, path, songs, version = VERSIONS[0]) {
  const ipod = createIpod(version);
  changeLibrary(ipod, songs);
  Object.assign(ipod, keptOf(old), { queue: old.queue, buffer: old.buffer, settings: settingsFor(old, version) });
  if (ipod.queue) showTime(ipod.queue);
  path.every((label, i) => {
    const rows = rowsOf(ipod);
    const at = rows.findIndex((row) => row.label === label);
    if (at < 0) return false;
    select(current(ipod), at);
    if (i === path.length - 1 || !rows[at].open) return false;
    open(ipod, rows[at].open);
    return true;
  });
  return ipod;
}

const KEPT = ['volume', 'volumeLimit', 'brightness', 'locked', 'lit', 'litSeconds', 'held', 'clicks', 'random', 'now', 'battery', 'cable', 'simulator', 'onTheGo', 'savedLists', 'ratings', 'clocks', 'stopwatch', 'sessions', 'combination'];
const keptOf = (ipod) => Object.fromEntries(KEPT.map((name) => [name, ipod[name]]));

function restart(ipod, version, settings) {
  const { main, music } = version === ipod.version ? ipod : RELEASES[version];
  const own = IS_NANO_5 ? keepOwn(ipod) : {};
  Object.assign(ipod, createIpod(version), keptOf(ipod), { settings, booting: BOOT_SECONDS, main, music, ...own, stack: [mainOf(version), ...(isScreenLocked(ipod) ? [entry(lockedScreen())] : [])] });
  settings.sleep = 'Off';
  setStartupVolume(ipod);
}

function setStartupVolume(ipod) {
  ipod.volume = STARTUP_VOLUMES[ipod.settings.startupVolume] ?? ipod.volume;
}

function click(ipod) {
  if (ipod.settings.clicker !== 'Off') ipod.clicks += 1;
}

function touchBacklight(ipod) {
  const choice = ipod.settings.backlight;
  if (choice === 'Off') return;
  ipod.lit = true;
  ipod.litSeconds = choice === 'Always On' ? Infinity : parseInt(choice, 10);
}

function switchLight(ipod) {
  ipod.lit = !ipod.lit;
  ipod.litSeconds = Infinity;
}

function powerOff(ipod) {
  ipod.on = false;
  ipod.lit = false;
  ipod.settings.sleep = 'Off';
  ipod.sleepLeft = 0;
  ipod.buffer = [];
  if (IS_NANO_5) stopRadio(ipod);
  if (ipod.queue) Object.assign(ipod.queue, { playing: false, scrubbing: false });
}

// Since 1.2 a connected iPod says when the cable may come out, and does nothing else. With a dock connector it goes back to its menu then.
export function cableMessage({ version, cable }) {
  const { cableMessages, menuAfterUpdate } = RELEASES[version];
  if (cable === null || !cableMessages) return null;
  if (menuAfterUpdate) return cable < UPDATE_SECONDS ? HAS_METAL_FRONT ? { heading: 'Synchronizing', text: IS_CURVED ? 'Do not disconnect.' : 'Do not disconnect' } : { text: 'Do not disconnect.' } : null;
  return cable < UPDATE_SECONDS ? { text: 'Do not disconnect' } : { text: 'OK to disconnect', safe: true };
}

// Only the fifth nano has something to do with them: its radio needs them.
export const setEarphones = (ipod, isIn) => IS_NANO_5 && setOwnEarphones(ipod, isIn, current(ipod));

export function setCable(ipod, plugged) {
  const blocked = cableMessage(ipod);
  ipod.cable = plugged ? 0 : null;
  if (blocked) return restart(ipod, ipod.version, ipod.settings);
  if (!cableMessage(ipod)) return;
  releaseAll(ipod);
  if (IS_NANO_5) {
    stopRadio(ipod);
    ipod.recording = null;
  }
  ipod.on = true;
  if (RELEASES[ipod.version].menuAfterUpdate) ipod.stack = [mainOf(ipod.version)];
  if (ipod.queue) Object.assign(ipod.queue, { playing: false, scrubbing: false });
}

export function setLocked(ipod, locked) {
  ipod.locked = locked;
  ipod.held = {};
}

export function buttonDown(ipod, button) {
  // A connected iPod ignores its buttons. Here Menu pulls the cable out, because its switch is in a menu out of reach.
  if (cableMessage(ipod)) return button === 'menu' ? setCable(ipod, false) : undefined;
  if (ipod.locked || ipod.held[button]) return;
  ipod.held[button] = { seconds: 0, used: !ipod.on || ipod.ringing > 0 };
  ipod.ringing = 0;
  ipod.idle = 0;
  click(ipod);
  if (ipod.on) return;
  ipod.on = true;
  setStartupVolume(ipod);
  touchBacklight(ipod);
}

export function buttonUp(ipod, button) {
  const hold = ipod.held[button];
  delete ipod.held[button];
  if (!hold || hold.used || !ipod.on) return;
  const switchesLight = !ipod.booting && button === 'select' && rowsOf(ipod)[current(ipod).selected]?.light;
  turnPage(ipod, () => press(ipod, button));
  if (!switchesLight) touchBacklight(ipod);
}

// Does what may open or leave a page, and starts the motion between the two.
function turnPage(ipod, run) {
  const from = ipod.animated && ipod.on && !ipod.booting && { ...ipod, stack: [...ipod.stack], slide: null };
  run();
  if (!from || current(from) === current(ipod)) return;
  const all = ipod.on && !ipod.booting ? turnSeconds(current(from), current(ipod)) : 0;
  ipod.slide = all ? { from, way: ipod.stack.length < from.stack.length ? -1 : 1, seconds: 0, all } : null;
}
const IN_PLACE = ['photo', 'slides', 'commands', 'radioChoices', 'memoChoices']; // they fill the screen, or lie over the page
function turnSeconds(before, after) {
  if (before.card && after.id === 'nowPlaying' && !IS_CURVED) return SWING.all;
  if (before.id === 'nowPlaying' && after.id === 'coverFlow') return RETURN_SECONDS;
  if (before.id === 'music' && after.id === 'coverFlow' && !IS_CURVED) return DOORS.all;
  if (before.id === 'coverFlow' && after.id === 'music' && !IS_CURVED) return DOORS.closed;
  return [before, after].some((screen) => screen.card || screen.id === 'coverFlow' || IN_PLACE.includes(screen.id)) ? 0 : TURN_SECONDS;
}

// Lets go of every button without pressing it, for example when the window loses focus.
export function releaseAll(ipod) {
  ipod.held = {};
}

function tickHolds(ipod, seconds) {
  const { held } = ipod;
  for (const button in held) held[button].seconds += seconds;

  const other = held[HAS_CLICK_WHEEL ? 'select' : 'play']; // held with Menu, it restarts the iPod
  if (held.menu && other) {
    const together = Math.min(held.menu.seconds, other.seconds);
    if (together >= tuning.reset && !(held.menu.used && other.used)) {
      restart(ipod, ipod.version, ipod.settings);
      held.menu.used = other.used = true;
    }
    return;
  }
  for (const button of ['menu', 'play', 'select']) {
    const hold = held[button];
    const songs = button === 'select' && !ipod.booting && queueable(ipod);
    const own = IS_NANO_5 && button === 'select' && heldOwn(ipod, current(ipod));
    if (!hold || hold.used || ipod.booting || hold.seconds < (songs || own ? QUEUE_SECONDS : tuning[button] ?? HOLD_SELECT_SECONDS)) continue;
    const secret = button === 'select' && current(ipod).id === 'about' && RELEASES[ipod.version].holdSelectOnAbout;
    if (button === 'select' && !secret && !songs && !own) continue;
    hold.used = true;
    if (own) open(ipod, own);
    else if (songs && RELEASES[ipod.version].hasGenius) {
      const isPlaying = current(ipod).id === 'nowPlaying';
      open(ipod, { id: 'commands', songs, song: isPlaying ? songs[0] : rowsOf(ipod)[current(ipod).selected].start?.song, isPlaying });
    } else if (songs) queueSongs(ipod, songs);
    else if (secret) open(ipod, { id: secret });
    else if (button === 'play') powerOff(ipod);
    else if (RELEASES[ipod.version].menuHoldGoesHome) ipod.stack = isScreenLocked(ipod) ? ipod.stack : [mainOf(ipod.version)];
    else switchLight(ipod);
  }
}

function queueSongs(ipod, songs) {
  const screen = current(ipod);
  const isRemoving = screen.id === 'onTheGo' && RELEASES[ipod.version].savesPlaylists;
  if (isRemoving) ipod.onTheGo = ipod.onTheGo.filter((song, i) => i !== screen.selected);
  else Object.assign(ipod, { onTheGo: [...ipod.onTheGo, ...songs], flash: FLASH_SECONDS });
}

// The songs that holding Select on this row adds to the On-The-Go playlist.
function queueable(ipod) {
  if (!RELEASES[ipod.version].queuesSongs) return null;
  const screen = current(ipod);
  if (RELEASES[ipod.version].hasGenius && screen.id === 'nowPlaying') return [nowPlaying(ipod)];
  if (screen.typing || screen.id === 'geniusMixes') return null;
  const row = rowsOf(ipod)[screen.selected];
  return row?.start ? [row.start.song] : row?.play ?? null;
}

// Songs of the same album or artist, from the whole iPod, or from the list that plays when the song is only there.
const like = ({ queue }, song, field) => (albumOrder.includes(song) ? albumOrder : queue.list).filter((other) => other[field] === song[field]);

const canGenius = () => songs.length > GENIUS_LEAST;
// Our stand-in for Genius: the song, then others of its artist and genre first, and any others after them.
function geniusSongs(ipod, song) {
  const likeness = (other) => (other.artist === song.artist) + Boolean(song.genre && other.genre === song.genre);
  const others = shuffled(ipod, songs.filter((other) => other !== song)).sort((a, b) => likeness(b) - likeness(a));
  return [song, ...shuffled(ipod, others.slice(0, GENIUS_SONGS - 1))];
}
const openGenius = (ipod, seed) => {
  ipod.genius = { seed, songs: geniusSongs(ipod, seed) };
  open(ipod, { id: 'genius', ...ipod.genius });
};

function startMix(ipod, { label, play }) {
  start(ipod, shuffled(ipod, play));
  ipod.queue.mix = label;
}

function seekDirection({ held, queue, booting, radio }) {
  if (!queue || booting || radio?.on) return 0;
  const active = (button) => {
    const hold = held[button];
    if (!hold || hold.seconds < tuning.skip) return 0;
    hold.used = true;
    return 1;
  };
  return active('next') - active('previous');
}

const showTime = (queue) => Object.assign(queue, { scrubbing: false, genius: false, art: false, rating: false, shuffling: false });

function skip(ipod, direction) {
  const { queue } = ipod;
  if (!queue) return;
  showTime(queue);
  if (direction < 0 && (queue.seconds > RESTART_AFTER || queue.index === 0)) queue.seconds = 0;
  else if (moveTo(ipod, queue.index + direction)) readDisk(ipod);
}

// Returns false when the list is over and the queue has ended.
function moveTo(ipod, index) {
  const { queue } = ipod;
  const past = index >= queue.list.length;
  if (past && ipod.settings.repeat !== 'All') {
    endQueue(ipod);
    return false;
  }
  Object.assign(queue, { index: past ? 0 : index, seconds: 0, shownFor: 0 });
  return true;
}

// The next song is read ahead of time, so there is no wait between songs.
function finishSong(ipod) {
  const { queue } = ipod;
  if (ipod.settings.repeat === 'One') queue.seconds = 0;
  else if (moveTo(ipod, queue.index + 1) && !ipod.buffer.includes(nowPlaying(ipod))) fillBuffer(ipod);
}

function endQueue(ipod) {
  ipod.queue = null;
  ipod.stack = ipod.stack.filter((screen) => screen.id !== 'nowPlaying');
  const { selected } = current(ipod);
  select(current(ipod), Math.max(Math.min(selected, rowsOf(ipod).length - 1), 0));
  // The main menu has just lost its Now Playing row, so it may be scrolled too far.
  const main = ipod.stack[0];
  main.top = Math.min(main.top, Math.max(rowsOf(ipod, main).length - rowsShown(main), 0));
}

// Leaves a screen and opens another, as nano5.js says.
function follow(ipod, { back, open: next }) {
  if (back) ipod.stack.pop();
  const { length } = rowsOf(ipod);
  if (current(ipod).selected >= length) select(current(ipod), Math.max(length - 1, 0));
  if (next) open(ipod, next);
}

export function press(ipod, button) {
  if (ipod.booting) return;
  const screen = current(ipod);

  if (screen.typing) return type(ipod, screen, button);
  const answer = IS_NANO_5 && pressOwn(ipod, screen, button);
  if (answer) return follow(ipod, answer);

  if (button === 'menu') {
    if (screen.locks) return;
    if (screen.id === 'search' && IS_NANO_2) {
      screen.typing = true;
      return;
    }
    if (ipod.queue) showTime(ipod.queue);
    if (ipod.stack.length > 1) ipod.stack.pop();
    if (screen.id === 'nowPlaying' && current(ipod).card) {
      // Past the album's songs to the albums, and on an upright screen past these too, which are only for one on its side.
      ipod.stack.splice(IS_CURVED ? -2 : -1);
      if (current(ipod).id === 'coverFlow') current(ipod).shown = 0;
    }
    if (screen.card) Object.assign(current(ipod), { closing: { card: screen, turned: screen.turned, from: screen.turned, seconds: 0 }, shown: 0 });
    if (screen.id === 'photo') select(current(ipod), screen.selected);
    return;
  }

  if (screen.photos) return pressOnPhotos(ipod, screen, button);
  if (button === 'next' || button === 'previous') {
    const direction = button === 'next' ? 1 : -1;
    if (screen.id === 'code') {
      screen.at = clamp(screen.at + direction, 3);
      return;
    }
    if (['coverFlow', 'geniusMixes'].includes(screen.id)) return turn(ipod, direction);
    return screen.day ? turnMonth(screen, direction) : skip(ipod, direction);
  }

  const row = rowsOf(ipod)[screen.selected];
  if (screen.id === 'geniusMixes') return row && startMix(ipod, row);
  if (button === 'play') {
    if (row?.play) start(ipod, row.play);
    else if (row?.photos) startSlides(ipod, row.photos);
    else if (ipod.radio?.on) pauseRadio(ipod);
    else if (ipod.queue) {
      ipod.queue.playing = !ipod.queue.playing;
      if (ipod.queue.playing) readDisk(ipod);
    }
    return;
  }

  if (row?.act) {
    follow(ipod, row.act());
  } else if (screen.id === 'brick') {
    serve(screen.game);
  } else if (screen.id === 'code') {
    enterNumber(ipod, screen);
  } else if (screen.id === 'alarmTime') {
    ipod.stack.pop();
  } else if (row?.times) {
    useStopwatch(ipod, screen, row.times);
  } else if (row?.summer) {
    row.summer.isSummer = !row.summer.isSummer;
  } else if (row?.removes) {
    ipod.clocks = ipod.clocks.filter((clock) => clock !== row.removes);
    ipod.stack.splice(-2); // this page and the clock's
    select(current(ipod), 0);
  } else if (screen.id === 'contact' && screen.session) {
    open(ipod, { id: 'deleteSession', session: screen.session });
  } else if (row?.drops) {
    ipod.sessions = ipod.sessions.filter((session) => session !== row.drops);
    ipod.stack.splice(-2);
    select(current(ipod), 0);
  } else if (row?.locksScreen) {
    ipod.stack.pop();
    open(ipod, lockedScreen());
  } else if (row?.place) {
    chooseCity(ipod, screen, row.place);
  } else if (row?.alarm) {
    setAlarm(ipod, screen.clock, row.alarm);
    if (row.alarm.sound) ipod.stack.pop();
  } else if (screen.id === 'nowPlaying') {
    const field = RELEASES[ipod.version].selectOnNowPlaying === 'scrub' ? 'scrubbing' : 'showRemaining';
    const { queue } = ipod;
    if (RELEASES[ipod.version].ratesSongs) {
      // Each press shows the next of these, and one more brings back the time.
      const { showsArt, artFirst } = RELEASES[ipod.version];
      const art = showsArt && hasCover(nowPlaying(ipod)) ? ['art'] : [];
      const steps = RELEASES[ipod.version].hasGenius ? ['scrubbing', ...(canGenius() ? ['genius'] : []), 'shuffling', 'rating'] : [...(artFirst ? art : []), 'scrubbing', ...(artFirst ? [] : art), 'rating', ...(RELEASES[ipod.version].choosesShuffle ? ['shuffling'] : [])];
      const next = steps.findIndex((name) => queue[name]) + 1;
      steps.forEach((name, i) => { queue[name] = i === next; });
    }
    else queue[field] = !queue[field];
  } else if (screen.id === 'tune') {
    ipod.stack.pop();
  } else if (screen.id === 'commands') {
    ipod.stack.pop();
    if (row.genius) openGenius(ipod, row.genius);
    else if (row.queue) queueSongs(ipod, row.queue);
    else if (row.open) open(ipod, row.open);
  } else if (row?.keep) {
    const { title, artist } = screen.seed;
    Object.assign(screen, { title: `${title} - ${artist}`, saved: true });
    ipod.savedLists = [...ipod.savedLists, [screen.title, screen.songs, screen.seed]];
  } else if (row?.refresh) {
    const made = geniusSongs(ipod, screen.seed);
    ipod.savedLists = ipod.savedLists.map((list) => (list[1] === screen.songs ? list.with(1, made) : list));
    screen.songs = made;
  } else if (row?.type) {
    screen.typing = true;
  } else if (row?.pick) {
    pick(ipod, screen.option, row.pick);
  } else if (row?.tune) {
    open(ipod, { id: 'tune', title: row.label, control: row.tune });
  } else if (row?.request) {
    ipod.simulator.request = { [row.request]: true };
  } else if (row?.cable) {
    setCable(ipod, ipod.cable === null);
  } else if (row?.tilt) {
    ipod.simulator.tilt = !ipod.simulator.tilt;
  } else if (row?.resetValues) {
    applyTuning();
    screen.said = { reset: 'Done' };
  } else if (row?.light) {
    switchLight(ipod);
  } else if (row?.clear) {
    ipod.onTheGo = [];
    select(screen, 0);
  } else if (row?.save) {
    // Saving nothing would leave an empty playlist behind.
    if (ipod.onTheGo.length) ipod.savedLists = [...ipod.savedLists, [`New Playlist ${ipod.savedLists.filter(([, , seed]) => !seed).length + 1}`, ipod.onTheGo]];
    ipod.onTheGo = [];
    ipod.stack.pop();
    select(current(ipod), 0);
  } else if (row?.onMenu) {
    ipod.main = menuChoices(ipod.version).filter((id) => ipod.main.includes(id) !== (id === row.onMenu));
  } else if (row?.onMusicMenu) {
    ipod.music = RELEASES[ipod.version].musicChoices.filter((id) => ipod.music.includes(id) !== (id === row.onMusicMenu));
  } else if (screen.id === 'about' && HAS_METAL_FRONT) {
    screen.page = ((screen.page ?? 0) + 1) % (HAS_LATER_NANO ? ABOUT_PAGES.length : 2);
  } else if (row?.shuffleSongs) {
    ipod.settings.shuffle = 'Songs';
    start(ipod, songs);
  } else if (row?.open) {
    open(ipod, row.open);
  } else if (row?.start) {
    start(ipod, row.start.list, row.start.song);
  } else if (row?.cycle) {
    const values = valuesOf(ipod, row.cycle);
    ipod.settings[row.cycle] = values[(values.indexOf(row.value) + 1) % values.length];
    if (row.cycle === 'shuffle') rearrange(ipod);
  } else if (row?.choose) {
    ipod.settings[screen.setting] = row.choose;
    if (screen.setting === 'radioRegion') tuneRadio(ipod, ipod.radio.at);
    if (screen.setting === 'backlight' && row.choose === 'Off') ipod.lit = false;
    if (screen.setting === 'sleep') ipod.sleepLeft = (parseInt(row.choose, 10) || 0) * 60;
    ipod.stack.pop();
  } else if (row?.back || row?.reset) {
    if (row.reset) {
      ipod.settings = defaults(ipod.version);
      Object.assign(ipod, { main: RELEASES[ipod.version].main, music: RELEASES[ipod.version].music, brightness: 100 });
      ipod.sleepLeft = 0;
      if (IS_NANO_5) tuneRadio(ipod, ipod.radio.at);
      rearrange(ipod);
    }
    ipod.stack.pop();
  }
}

function chooseCity(ipod, { clock }, place) {
  ipod.stack.splice(-2); // the city and its region
  if (!clock) {
    ipod.clocks = [...ipod.clocks, clockFor(place)];
    return select(current(ipod), ipod.clocks.length - 1);
  }
  [clock.city, clock.hours] = place;
  current(ipod).title = clock.city;
}

// An alarm that is set for this very minute waits for tomorrow.
const minuteOf = (ipod) => Math.floor(ipod.now() / 60000);
const setAlarm = (ipod, { alarm }, change) => Object.assign(alarm, change, { rangAt: minuteOf(ipod) });

function ring(ipod) {
  for (const { alarm, ...clock } of ipod.clocks) {
    if (!alarm.on || alarm.rangAt === minuteOf(ipod) || dayMinutes(timeOn(clock, ipod.now())) !== alarm.minutes) continue;
    alarm.rangAt = minuteOf(ipod);
    ipod.on = true;
    touchBacklight(ipod);
    const list = playlists.find(([name]) => name === alarm.sound)?.[1];
    if (list) start(ipod, list);
    else ipod.ringing = RING_SECONDS;
  }
}

function useStopwatch(ipod, screen, action) {
  const { stopwatch } = ipod;
  const { total, lap } = stopwatchOf(ipod);
  if (action === 'Lap') return stopwatch.laps.push(lap);
  screen.selected = 0;
  if (action === 'Pause') return Object.assign(stopwatch, { seconds: total, since: null });
  if (action !== 'Done') {
    stopwatch.began ??= `${dateText(ipod.now())} ${timeText(ipod, ipod.now())}`;
    stopwatch.since = Number(ipod.now());
    return;
  }
  ipod.sessions = [{ began: stopwatch.began, laps: [...stopwatch.laps, lap] }, ...ipod.sessions];
  ipod.stopwatch = { seconds: 0, laps: [], since: null };
}

function enterNumber(ipod, screen) {
  if (screen.at < 3) {
    screen.at += 1;
  } else if (screen.isNew) {
    ipod.combination = screen.digits;
    ipod.stack.pop();
  } else if (screen.digits.join() === (ipod.combination ?? [0, 0, 0, 0]).join()) {
    ipod.stack.pop();
    if (!screen.locks) open(ipod, newCodeScreen());
  } else { // it turns red for a moment and starts again
    Object.assign(screen, { digits: [0, 0, 0, 0], at: 0 });
    ipod.flash = FLASH_SECONDS;
  }
}

// The buttons while Search takes letters: Next adds a space, Previous takes the last letter back, and Menu goes to the results. On the
// nano, which has a key for that, Menu leaves.
function type(ipod, screen, button) {
  const key = button === 'select' ? SEARCH_KEYS[screen.at] : button;
  if (key === 'menu' || key === 'Done') {
    if (!screen.typed || IS_NANO_2 && key === 'menu') return ipod.stack.pop();
    screen.typing = false;
    return select(screen, IS_NANO_2 ? 0 : Math.min(1, rowsOf(ipod).length - 1));
  }
  if (key === 'previous' || key === 'Delete') screen.typed = screen.typed.slice(0, -1);
  else if (key !== 'play' && screen.typed.length < MOST_TYPED) screen.typed += key === 'next' ? ' ' : key;
}

function pick(ipod, option, value) {
  ipod.stack.pop();
  if (option !== 'software') ipod.simulator.request = { [option]: value };
  else if (value !== ipod.version) switchVersion(ipod, value);
  if (value === 'Actual Size') open(ipod, { id: 'tune', title: DENSITY.label, control: DENSITY });
}

// Moves the selection by rows. On Now Playing, one step is a wheel count of volume or 1 second of seeking.
export function turn(ipod, steps) {
  if (ipod.booting) return;
  const screen = current(ipod);
  if (screen.id === 'brick') return movePaddle(screen.game, steps);
  if (screen.id === 'slides' || IS_NANO_5 && turnOwn(ipod, screen, steps)) return;
  if (screen.id === 'code') {
    screen.digits[screen.at] = (((screen.digits[screen.at] + steps) % 10) + 10) % 10;
    return;
  }
  if (screen.id === 'alarmTime') return setAlarm(ipod, screen.clock, { minutes: (((screen.clock.alarm.minutes + steps) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES });
  if (screen.id === 'nowPlaying') {
    const { queue } = ipod;
    if (queue.rating || queue.shuffling || queue.genius) {
      ipod.carry += steps;
      const rows = Math.trunc(ipod.carry / tuning.countsPerRow);
      ipod.carry -= rows * tuning.countsPerRow;
      if (!rows) return;
      if (queue.genius) {
        if (rows < 0) return;
        queue.genius = false;
        return openGenius(ipod, nowPlaying(ipod));
      }
      if (queue.shuffling) {
        const values = valuesOf(ipod, 'shuffle');
        ipod.settings.shuffle = values[clamp(values.indexOf(ipod.settings.shuffle) + rows, values.length - 1)];
        return rearrange(ipod);
      }
      const song = nowPlaying(ipod);
      ipod.ratings.set(song, clamp((ipod.ratings.get(song) ?? 0) + rows, 5));
    } else if (queue.scrubbing) queue.seconds = clamp(queue.seconds + steps, nowPlaying(ipod).seconds);
    else {
      ipod.volume = clamp(ipod.volume + (steps * tuning.volumePerTurn) / COUNTS_PER_TURN, ipod.volumeLimit);
      ipod.volumeBar = VOLUME_BAR_SECONDS;
    }
    return;
  }
  if (screen.id === 'tune') {
    const { key, min, max, step } = screen.control;
    const holder = holderOf(ipod, screen.control);
    holder[key] = Number(Math.min(Math.max(holder[key] + steps * step, min), max).toFixed(2));
    ipod.volume = Math.min(ipod.volume, ipod.volumeLimit);
    return;
  }
  if (screen.day) {
    const { day } = screen;
    return showDay(screen, new Date(day.getFullYear(), day.getMonth(), day.getDate() + steps));
  }
  if (screen.typing) {
    screen.at = clamp(screen.at + steps, SEARCH_KEYS.length - 1);
    return;
  }
  if (isPlain(screen)) {
    screen.top = clamp(screen.top + steps, Math.max(rowsOf(ipod).length - (screen.id === 'contact' ? VISIBLE_LINES : VISIBLE_ROWS), 0));
    return;
  }
  const last = rowsOf(ipod).length - 1;
  if (screen.card) screen.rolled = ROLLED_SECONDS;
  if (last >= 0) select(screen, clamp(screen.selected + steps, last));
}

const clamp = (value, most) => Math.min(Math.max(value, 0), most);

export const rowsPerStep = (speed) =>
  speed < tuning.fastFrom ? 1 : Math.min(2 + Math.floor((speed - tuning.fastFrom) / tuning.fastEvery), tuning.fastMost);

// Takes raw wheel counts, clockwise positive, and the turning speed in degrees per second.
export function rotate(ipod, counts, speed = 0) {
  if (ipod.locked || !ipod.on || !counts || cableMessage(ipod)) return;
  touchBacklight(ipod);
  ipod.idle = 0;
  if (speed) ipod.simulator.speed = speed;
  if (['nowPlaying', 'brick'].includes(current(ipod).id)) return turn(ipod, counts);
  if (Math.sign(counts) !== Math.sign(ipod.carry)) ipod.carry = 0;
  ipod.carry += counts;
  const rows = Math.trunc(ipod.carry / tuning.countsPerRow);
  ipod.carry -= rows * tuning.countsPerRow;
  if (!rows) return;
  // These ranges are short, so a fast turn would overshoot. The bank card's is long.
  const evenly = current(ipod).digits || current(ipod).control && current(ipod).control !== DENSITY;
  turn(ipod, rows * (evenly ? 1 : rowsPerStep(speed)));
  if (RELEASES[ipod.version].showsLetter && rowsPerStep(speed) > 1) showLetter(ipod);
  click(ipod);
}

// From 1.2 on, a fast turn through a long list shows the letter it has come to.
function showLetter(ipod) {
  const row = rowsOf(ipod)[current(ipod).selected];
  const rows = rowsOf(ipod).length;
  if (current(ipod).typing || rows < LETTER_ROWS || !(row?.start || row?.play)) return;
  const [first] = sortKey(row.label);
  ipod.letter = { text: first === '~' ? '#' : first.toUpperCase(), seconds: LETTER_SECONDS };
}

// How long a name has been shown, which starts it moving when it is too long.
function show(screen, index, seconds) {
  screen.shown = screen.showing === index ? screen.shown + seconds : 0;
  screen.showing = index;
}

// The albums glide to the selected one, and the last one opened turns back.
function flow(screen, seconds) {
  if (screen.glide?.to !== screen.selected) {
    const gap = Math.min(Math.max(screen.at - screen.selected, -6), 6); // from further away it starts nearer
    screen.glide = { to: screen.selected, gap, seconds: 0 };
  }
  screen.glide.seconds += seconds;
  screen.at = screen.selected + screen.glide.gap * slowing(screen.glide.seconds, GLIDE_SECONDS);
  show(screen, Math.round(screen.at), seconds);
  const { closing } = screen;
  if (!closing) return;
  closing.seconds += seconds;
  closing.turned = closing.from * slowing(closing.seconds, FLIP_SECONDS.close);
  if (!closing.turned) screen.closing = null;
}

// Whether a menu keeps to the left half of the screen, or on the fourth and the fifth nano to the upper part, with something beside or under it.
export function hasSide({ stack, settings }) {
  const { id } = stack.at(-1);
  if (IS_CURVED) return id === 'main' && settings.previewPanel !== 'Off';
  if (id === 'choice') return ['settings', 'dateTime', 'alarms'].includes(stack.at(-2)?.id);
  return HAS_METAL_FRONT && ['main', 'music', 'videos', 'photos', 'extras', 'alarms', 'settings', 'mainMenu', 'musicMenu', 'dateTime', 'reset'].includes(id);
}
// What that is: "songs" and "photos" are pictures that move on, and the rest are signs with some words. It belongs to the row where the wheel
// rested, or on a page of Settings to the row that opened it.
const SIDES = Object.fromEntries(['videos', 'photos', 'podcasts', 'audiobooks', 'clock', 'calendar', 'contacts', 'alarms', 'games', 'notes', 'shuffleSongs'].map((id) => [id, id]));
Object.assign(SIDES, { extras: IS_CURVED ? 'games' : 'clock', settings: 'memory', about: 'memory' }, IS_CURVED && { radio: 'radio', camera: 'camera', pedometer: 'pedometer', nowPlaying: 'nowPlaying' });
export function sideOf(ipod) {
  const { stack } = ipod;
  const isPage = !['main', 'music', 'videos', 'photos', 'extras', 'alarms', 'settings'].includes(current(ipod).id);
  const screen = isPage && stack.at(-2) || current(ipod);
  const rows = rowsOf(ipod, screen);
  const row = rows[(ipod.animated && !isPage && screen.side?.at) ?? screen.selected] ?? rows[screen.selected] ?? {};
  const id = row.shuffleSongs ? 'shuffleSongs' : row.open?.id;
  if (screen.id === 'photos' || id === 'photos') return { kind: HAS_PHOTOS ? 'photos' : 'noPhotos', label: 'Photos' };
  if (screen.id === 'videos') return { kind: /Playlists|Music/.test(row.label) ? 'videoLists' : 'videos', label: id === 'list' ? row.label.replace('Video ', '') : 'Videos' };
  if (screen.id === 'alarms') return { kind: 'alarms', value: ipod.settings.sleep === 'Off' ? 'Inactive' : ipod.settings.sleep };
  if (screen.id !== 'settings' && screen.id !== 'dateTime' || id === 'about') return { kind: SIDES[id] ?? 'songs', label: row.label };
  const key = row.cycle ?? row.open?.setting ?? id;
  const values = { mainMenu: 'Customize Main Menu', musicMenu: 'Customize Music Menu', volumeLimit: VOLUME_LIMIT.show(ipod.volumeLimit), brightness: BRIGHTNESS.show(ipod.brightness), dateTime: timeText(ipod, ipod.now()), reset: 'Reset All Settings' };
  return { kind: 'setting', key, label: row.open?.title ?? row.label, value: values[key] ?? row.value ?? ipod.settings[key] };
}
// Pictures start from the first one whenever they come back.
function restartPictures(ipod) {
  const kind = hasSide(ipod) ? sideOf(ipod).kind : undefined;
  if (kind !== ipod.sideKind) Object.assign(ipod, { sideKind: kind, artWas: ipod.artSeconds, artSeconds: 0 });
}

// What is beside a menu waits until the wheel rests. "at" is the row it belongs to and "was" the one before that.
function restSide(screen, seconds) {
  const { side } = screen;
  if (!side) screen.side = { at: screen.selected, was: screen.selected, seconds: 0, next: screen.selected, rested: 0 };
  else if (side.next !== screen.selected) Object.assign(side, { next: screen.selected, rested: 0, seconds: side.seconds + seconds });
  else {
    side.seconds += seconds;
    side.rested += seconds;
    if (side.at !== side.next && side.rested >= SIDE_WAIT) Object.assign(side, { was: side.at, at: side.next, seconds: 0 });
  }
}

export function tick(ipod, seconds) {
  if (ipod.slide && (ipod.slide.seconds += seconds) >= ipod.slide.all) ipod.slide = null;
  turnPage(ipod, () => tickHolds(ipod, seconds));
  if (!ipod.booting && !cableMessage(ipod)) ring(ipod);
  if (!ipod.on) return;
  if (ipod.booting) {
    ipod.booting = Math.max(ipod.booting - seconds, 0);
    return;
  }
  if (ipod.cable !== null) ipod.cable += seconds;
  if (cableMessage(ipod)) return;
  ipod.volumeBar = Math.max(ipod.volumeBar - seconds, 0);
  ipod.flash = Math.max(ipod.flash - seconds, 0);
  if (ipod.letter && (ipod.letter.seconds -= seconds) <= 0) ipod.letter = null;
  ipod.litSeconds -= seconds;
  if (ipod.litSeconds <= 0) ipod.lit = false;

  if (ipod.ringing) {
    const beeps = () => Math.ceil(ipod.ringing * BEEPS_PER_SECOND);
    const before = beeps();
    ipod.ringing = Math.max(ipod.ringing - seconds, 0);
    if (beeps() < before) ipod.clicks += 1;
  }

  const screen = current(ipod);
  const { game } = screen;
  if (game) step(game, seconds);
  if (screen.id === 'slides' && screen.playing) {
    screen.seconds += seconds;
    if (ipod.lit) ipod.litSeconds = Math.max(ipod.litSeconds, 1); // it stays lit; estimated
    if (screen.seconds >= parseInt(ipod.settings.slideTime, 10)) nextSlide(ipod, screen, 1); // never when set to Manual
  }
  if (screen.id === 'coverFlow') flow(screen, seconds);
  if (ipod.animated && HAS_METAL_FRONT) {
    restSide(screen, seconds);
    restartPictures(ipod);
  }
  if (screen.card) {
    screen.seconds += seconds;
    screen.turned = 1 - (1 - screen.from) * slowing(screen.seconds, FLIP_SECONDS.open);
    screen.rolled = Math.max((screen.rolled ?? 0) - seconds, 0);
    show(screen, screen.selected, seconds);
  }
  if (ipod.lit) ipod.artSeconds += seconds; // the pictures beside the menus keep still in the dark

  if (ipod.sleepLeft && (ipod.sleepLeft -= seconds) <= 0) return powerOff(ipod);
  ipod.idle = IS_NANO_5 && isBusy(ipod) || ipod.queue?.playing || game?.moving || screen.playing || ipod.ringing || screen.id === 'timer' && ipod.stopwatch.since !== null ? 0 : ipod.idle + seconds;
  if (ipod.idle >= IDLE_OFF_SECONDS) return powerOff(ipod);

  if (IS_NANO_5 && tickOwn(ipod, seconds, screen, tuning.skip)) return powerOff(ipod);
  tickSong(ipod, seconds);
}

function tickSong(ipod, seconds) {
  const { queue } = ipod;
  if (queue) queue.shownFor += seconds; // long names scroll by this
  const direction = seekDirection(ipod);
  if (direction) {
    queue.seconds = clamp(queue.seconds + direction * SEEK_RATE * seconds, nowPlaying(ipod).seconds);
    return;
  }
  if (!queue?.playing || queue.scrubbing) return;
  const waited = Math.min(queue.wait, seconds);
  queue.wait -= waited;
  queue.seconds += seconds - waited;
  if (queue.seconds >= nowPlaying(ipod).seconds) finishSong(ipod);
}
