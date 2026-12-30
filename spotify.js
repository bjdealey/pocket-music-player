// Plays the listener's own Spotify songs. Needs Spotify Premium, and a listener whom the app's owner has added on Spotify's
// site. Anyone else can use a Spotify app of their own: own-app.html.
// Spotify's audio may not be mixed with other sound, so sound.js stays silent while it plays.
import { groupBy, sortedByTitle } from './library.js?v=b11d7318af';

// From developer.spotify.com/dashboard. Not a secret: every visitor's browser sends it. Empty hides everything about Spotify.
export const CLIENT_ID = 'b3cba2a6e8994eec849cd17ead0592b0';
const SCOPES = 'streaming user-read-email user-read-private user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-read';
const ACCOUNTS = 'https://accounts.spotify.com';
const API = 'https://api.spotify.com/v1';
const STORED = 'ipod-1g-spotify';
const STORED_APP = 'ipod-1g-spotify-app';
const STORED_LIBRARY = 'ipod-1g-spotify-library'; // { at, liked, playlists }, because every change of model or color loads the page again
const STORED_WAIT = 'ipod-1g-spotify-wait'; // when Spotify may be asked again
const LIBRARY_FRESH_MS = 3600000;
const MOST_SONGS = 1000; // shortcut: newest liked songs, and first songs of a playlist; raise it if someone needs more
const LONGEST_WAIT_SECONDS = 10;
const DRIFT_SECONDS = 1.5;
const END_SECONDS = 3;
const START_MS = 15000; // longer than this, and the song will not play at all
const COVER_PIXELS = 200;
const SETTLE_MS = 1500; // Spotify's reports lag behind our commands

const read = (store, key = STORED) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const write = (store, value, key = STORED) => { try { value ? store.setItem(key, JSON.stringify(value)) : store.removeItem(key); } catch { /* not saved */ } };

let session = null; // { access, refresh, until }
// Where Spotify sends the listener back to: the iPod's page, also when asked from own-app.html.
export const pageAddress = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const base64url = (data) => btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(48)));

// The Client ID of the listener's own Spotify app, if they gave one.
export const ownApp = () => read(localStorage, STORED_APP);
export function useOwnApp(id) {
  if (id !== ownApp()) signOut(); // a sign-in belongs to the app it was made with
  write(localStorage, id, STORED_APP);
}

export async function signIn() {
  const [verifier, state] = [random(), random()];
  write(sessionStorage, { verifier, state });
  const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.assign(`${ACCOUNTS}/authorize?${new URLSearchParams({
    client_id: ownApp() ?? CLIENT_ID, response_type: 'code', redirect_uri: pageAddress(), scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge,
  })}`);
}

export function signOut() {
  session = null;
  for (const key of [STORED, STORED_LIBRARY, STORED_WAIT]) write(localStorage, null, key);
}

async function requestToken(fields) {
  const response = await fetch(`${ACCOUNTS}/api/token`, { method: 'POST', body: new URLSearchParams({ client_id: ownApp() ?? CLIENT_ID, ...fields }) });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (answer.error === 'invalid_grant') signOut(); // the sign-in has run out; anything else may work later
    throw new Error(answer.error === 'invalid_grant' ? 'Please connect again.' : 'Spotify did not answer.');
  }
  session = { access: answer.access_token, refresh: answer.refresh_token ?? session.refresh, until: Date.now() + (answer.expires_in - 60) * 1000 };
  write(localStorage, session);
}

// Finishes a sign-in when Spotify has just sent the listener back, or picks up an earlier one. Resolves to whether there is one.
export async function resume() {
  const query = new URLSearchParams(location.search);
  session = read(localStorage);
  if (!query.has('state')) return Boolean(session);
  const asked = read(sessionStorage);
  write(sessionStorage, null);
  history.replaceState(null, '', location.pathname);
  if (!asked || asked.state !== query.get('state')) return Boolean(session); // not the answer to our question
  if (!query.has('code')) throw new Error('Spotify was not connected.');
  await requestToken({ grant_type: 'authorization_code', code: query.get('code'), redirect_uri: pageAddress(), code_verifier: asked.verifier });
  return true;
}

let refreshing = null;
async function accessToken() {
  if (!session) throw new Error('Please connect again.');
  if (Date.now() > session.until) await (refreshing ??= requestToken({ grant_type: 'refresh_token', refresh_token: session.refresh }).finally(() => { refreshing = null; }));
  return session.access;
}

const waitText = (until) => `Spotify asks to wait until ${new Date(until).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`;

async function call(path, options, tries = 3) {
  const response = await fetch(path.startsWith(API) ? path : API + path, { ...options, headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' } });
  if (response.status === 429 && tries > 1) {
    const seconds = Number(response.headers.get('Retry-After')) || 1;
    if (seconds > LONGEST_WAIT_SECONDS) {
      const until = Date.now() + seconds * 1000;
      write(localStorage, until, STORED_WAIT);
      throw new Error(waitText(until));
    }
    await new Promise((done) => setTimeout(done, seconds * 1000));
    return call(path, options, tries - 1);
  }
  if (response.status === 429) throw new Error('Spotify asks to wait. Try later.');
  if (response.status === 403) throw new Error('Spotify refused. Disconnect, then try My Own App. Needs Premium.');
  if (!response.ok) throw new Error('Spotify did not answer.');
  return response.status === 204 ? null : response.json().catch(() => null);
}

async function* pages(path) {
  const until = read(localStorage, STORED_WAIT);
  if (Date.now() < until) throw new Error(waitText(until)); // asking again could make the wait longer
  for (let next = path; next;) {
    const page = await call(next);
    yield page.items;
    next = page.next;
  }
}

// Leaves out podcasts, files from the listener's computer, and songs that are gone.
export const songsOf = (entries) => entries.map((entry) => entry?.item ?? entry?.track)
  .filter((track) => track?.type === 'track' && !track.is_local && track.is_playable !== false)
  .map(({ name, artists, album, duration_ms, uri, external_urls }) => ({
    title: name, artist: artists.map((artist) => artist.name).join(', '), mainArtist: artists[0]?.name, album: album.name, seconds: duration_ms / 1000, uri, link: external_urls.spotify,
    ...(album.images?.length && { cover: (album.images.findLast(({ width }) => width >= COVER_PIXELS) ?? album.images[0]).url }), // widest first
  }));

// A playlist's songs are fetched when it is first opened or played, so that a page load does not cost hundreds of requests.
function playlistSongs({ id }, report) {
  const list = [];
  let loading = null;
  list.load = () => (loading ??= (async () => {
    for await (const entries of pages(`/playlists/${encodeURIComponent(id)}/items?limit=100`)) {
      list.push(...songsOf(entries));
      if (list.length >= MOST_SONGS) break;
    }
  })().catch((error) => { list.length = 0; loading = null; report(error.message); }));
  return list;
}

async function fetchLibrary() {
  const [liked, playlists] = await Promise.all([
    (async () => {
      const found = [];
      for await (const entries of pages('/me/tracks?limit=50')) if (found.push(...songsOf(entries)) >= MOST_SONGS) break;
      return found;
    })(),
    (async () => {
      const found = [];
      for await (const lists of pages('/me/playlists?limit=50')) found.push(...lists.filter(Boolean).map(({ id, name }) => ({ id, name })));
      return found;
    })(),
  ]);
  const library = { at: Date.now(), liked, playlists };
  write(localStorage, library, STORED_LIBRARY);
  return library;
}

// Uses the library as last fetched while it is fresh, and also later when Spotify does not give a new one.
export async function loadLibrary(report) {
  const saved = read(localStorage, STORED_LIBRARY);
  const isFresh = saved && Date.now() - saved.at < LIBRARY_FRESH_MS;
  const { liked, playlists } = isFresh ? saved : await fetchLibrary().catch((error) => {
    if (!saved || !session) throw error;
    return saved;
  });
  return {
    albumOrder: liked,
    songs: sortedByTitle(liked),
    artists: groupBy(liked, 'mainArtist'),
    playlists: playlists.map((playlist) => [playlist.name, playlistSongs(playlist, report)]),
    available: `${Math.max(4.6 - liked.length * 0.0045, 0).toFixed(1)} GB`,
  };
}

// Makes Spotify's player follow the iPod's clock. onChange(playing) tells of a pause or start that came from elsewhere, such as a phone.
export function createFollower({ player, start, onChange, onProblem, now = () => performance.now() }) {
  let song = null; // the one Spotify was last told to play
  let starting = false;
  let over = false; // Spotify reached the end before the iPod's clock did
  let heard = { playing: false, seconds: 0, at: 0 };
  let wanted = false;
  let toldAt = -Infinity;
  let loudness = null;

  const settled = () => now() - toldAt > SETTLE_MS;
  const place = () => heard.seconds + (heard.playing ? (now() - heard.at) / 1000 : 0);
  const tell = (playing, seconds, run) => {
    [wanted, toldAt, heard] = [playing, now(), { playing, seconds, at: now() }];
    Promise.resolve(run()).catch(fail);
  };
  function fail(error) {
    [song, starting, over, wanted] = [null, false, false, false];
    onChange(false);
    onProblem(error?.message ?? 'Spotify cannot play this song.');
  }

  function waiting() {
    if (now() - toldAt > START_MS) fail();
    return starting;
  }

  return {
    fail,
    // What Spotify's player says about itself; null once another device has taken over.
    hear(state) {
      if (!state) {
        if (!starting) [song, heard] = [null, { playing: false, seconds: 0, at: now() }];
        return;
      }
      const seconds = state.position / 1000;
      if (starting) {
        if (state.paused || Math.abs(seconds - heard.seconds) > 3) return; // still about the song before
        starting = false;
      } else if (state.paused && wanted && song && place() > song.seconds - END_SECONDS) over = true;
      heard = { playing: !state.paused, seconds, at: now() };
    },
    // Returns true while the song should play but does not yet.
    update({ song: next, seconds, audible, volume }) {
      if (volume !== loudness) player.setVolume(loudness = volume);
      if (!starting && !over && heard.playing !== wanted && settled()) {
        onChange(wanted = heard.playing);
        if (!wanted) return false;
      }
      if (!audible || !next?.uri) {
        if (starting && next === song) return waiting(); // while a song loads the iPod's clock waits, which also counts as not audible
        if (starting) [song, starting] = [null, false];
        if (wanted) tell(false, place(), () => player.pause());
        return false;
      }
      if (over && next === song && seconds > song.seconds - END_SECONDS) return false; // the iPod's own clock moves on to the next song
      if (next !== song || over) {
        [song, starting, over] = [next, true, false];
        tell(true, seconds, () => start(next, seconds));
        return true;
      }
      if (starting) return waiting();
      if (!wanted) {
        if (Math.abs(place() - seconds) > DRIFT_SECONDS) tell(true, seconds, async () => { await player.seek(Math.round(seconds * 1000)); await player.resume(); });
        else tell(true, seconds, () => player.resume());
      } else if (settled() && Math.abs(place() - seconds) > DRIFT_SECONDS) {
        tell(true, seconds, () => player.seek(Math.round(seconds * 1000)));
      }
      return false;
    },
  };
}

// Loads Spotify's own player into the page. Resolves once it is ready to be told what to play.
export function createPlayer({ name, onChange, onProblem }) {
  return new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => {
      let device = null;
      const player = new window.Spotify.Player({ name, getOAuthToken: (give) => { accessToken().then(give, (error) => onProblem(error.message)); } });
      const start = async (song, seconds) => {
        if (!device) throw new Error('Spotify is not ready. Try again.');
        await call(`/me/player/play?device_id=${device}`, { method: 'PUT', body: JSON.stringify({ uris: [song.uri], position_ms: Math.round(seconds * 1000) }) });
      };
      const follower = createFollower({ player, start, onChange, onProblem });
      player.addListener('player_state_changed', follower.hear);
      player.addListener('playback_error', () => follower.fail());
      player.addListener('autoplay_failed', () => follower.fail(new Error('Press Play once more.')));
      player.addListener('not_ready', () => { device = null; });
      player.addListener('ready', ({ device_id }) => {
        device = device_id;
        resolve({ update: follower.update, unlock: () => player.activateElement() });
      });
      for (const [event, text] of Object.entries({
        initialization_error: 'This browser cannot play Spotify.', authentication_error: 'Please connect again.', account_error: 'Spotify Premium is needed.',
      })) player.addListener(event, () => { reject(new Error(text)); follower.fail(new Error(text)); });
      player.connect();
    };
    const script = Object.assign(document.createElement('script'), { src: 'https://sdk.scdn.co/spotify-player.js' });
    script.onerror = () => reject(new Error('Spotify did not answer.'));
    document.head.append(script);
  });
}
