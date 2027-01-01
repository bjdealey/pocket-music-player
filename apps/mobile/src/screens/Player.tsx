// The app's first screen: the player's page in a web view (spec/interfaces.md, "The page"), and below
// it, when they are wanted, what its screen says and the app's own buttons, and the way to "Your
// music". In Fill Screen the way is gone, and the page has the rest of the screen. The web view's
// limits are a security boundary: the page is all it shows, and every message is checked. A page that
// ends, doesn't start or can't be read is replaced by a new one, in a web view of its own
// (page/watch.ts). When that one fails too, the screen says so (PlayerFailed.tsx).
import { readFromPage, type ToPage } from '@pocket-music-player/shared';
import { setStringAsync } from 'expo-clipboard';
import { router, Stack, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { createBack } from '../page/back';
import { drawsLightly, isPreview, readPage, withData } from '../page/boot';
import { controller } from '../page/controller';
import { hearScript } from '../page/json';
import { failsAsRehearsed, onRehearsal } from '../page/rehearsal';
import { createSensors, type Sensors } from '../page/sensors';
import { createWatch, FIRST_PAGE, type Watch, type Watched } from '../page/watch';
import { reportPageFailed, reportProblem, tagPlayer } from '../report';
import { Buttons } from './Buttons';
import { COLORS } from './colors';
import { PlayerFailed } from './PlayerFailed';
import { Said } from './Said';

/** Gives the page an origin of its own. Nothing is loaded from it: .invalid names no host. */
const BASE_URL = 'https://player.invalid/';

// The library hands an address that its list doesn't pass to the system, which opens it. So the list
// passes all of them, and mayLoad decides. iOS asks it about the page's own address at the start.
const EVERY_ADDRESS = ['*'];
const mayLoad = ({ url }: { url: string }) => url === BASE_URL;

// With a handler of the app's own, the library opens no window that the page asks for.
const openNoWindow = () => {};

/** In Fill Screen the page goes on under the system's bars and the notch. */
const NO_EDGES: readonly Edge[] = [];
/** The app's buttons stay clear of them also then. */
const EDGES_BY_BUTTONS: readonly Edge[] = ['bottom', 'left', 'right'];

/** How long the page is given to say that it draws no more, before "Your music" opens anyway. */
const STOP_MS = 2000;

/**
 * Into the device's log, which a preview run keeps: which of these came first, beside Android's own
 * lines about its frames. Never a name of a song or a file.
 */
function noteDrawing(what: string) {
  if (drawsLightly()) console.log(`drawing: ${what}`);
}

/** For the player's Copy Values. */
function copy(text: string) {
  // The error is not passed on: its text could hold what was to be copied.
  setStringAsync(text).catch(() => reportProblem({ code: 'write-failed', format: 'other' }));
}

function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setOn, () =>
      reportProblem({ code: 'accessibility-failed', format: 'other' }),
    );
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => subscription.remove();
  }, []);
  return on;
}

export function Player() {
  const [watched, setWatched] = useState<Watched>(FIRST_PAGE);
  const [loaded, setLoaded] = useState<{ page: number; html: string } | null>(null);
  const [ready, setReady] = useState(false);
  /** Whether the page's model is drawn, or it has no 3D graphics to draw it with. */
  const [drawn, setDrawn] = useState(false);
  const [full, setFull] = useState(false);
  /** The switch "Show buttons" of "Your music", which lies over this screen. */
  const switchedOn = useSyncExternalStore(controller.switches.subscribe, controller.showsButtons);
  const screenReader = useScreenReader();
  const buttons = screenReader || switchedOn;
  /** What the player's screen says, as the page last told it. It has song names. */
  const [said, setSaid] = useState('');
  const dropped = useRef(0);
  // Left at its default, the library's type parameter makes every prop of a web view with a ref wrong.
  const web = useRef<WebView<object>>(null);
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];

  const send = useCallback((message: ToPage) => {
    web.current?.injectJavaScript(hearScript(message));
  }, []);

  // A preview build on Android draws no web view from when "Your music" is opened until the player
  // is in front again: GitHub's emulator can take over 10 s for one frame that has it, and Android
  // then closes the app. It keeps its size, so the page is not laid out anew. Before that, the page
  // is told to stop its own drawing, which goes on in a web view that isn't seen, and is waited for.
  const [covered, setCovered] = useState(false);
  /** Whether the page was told to stop drawing, and not since to start again. */
  const stopped = useRef(false);
  /** The limit for the page's answer, while "Your music" waits for it. */
  const limit = useRef<ReturnType<typeof setTimeout>>(null);
  const endWait = useCallback(() => {
    if (limit.current !== null) clearTimeout(limit.current);
    limit.current = null;
  }, []);
  useEffect(() => endWait, [endWait]);
  useFocusEffect(
    useCallback(() => {
      setCovered(false);
      if (!stopped.current) return;
      stopped.current = false;
      // With still no page, there is none to tell.
      if (!web.current) return;
      noteDrawing('page told to start again');
      send({ type: 'drawing', on: true });
    }, [send]),
  );
  function showMusic() {
    endWait();
    if (drawsLightly()) setCovered(true);
    noteDrawing('"Your music" opened');
    // `navigate`, so that a second press opens no second screen.
    router.navigate('/music');
  }
  function stopDrawing() {
    stopped.current = true;
    noteDrawing('page told to stop');
    send({ type: 'drawing', on: false });
  }
  function openMusic() {
    if (!drawsLightly()) return showMusic();
    // No page to tell: the first or the next one is still being read, or the player can't start.
    // Nothing is waited for, and a page that becomes ready behind "Your music" is told then.
    if (!web.current) {
      stopped.current = true;
      return showMusic();
    }
    // Already waiting: one limit, and one screen.
    if (limit.current !== null) return;
    stopDrawing();
    limit.current = setTimeout(showMusic, STOP_MS);
  }

  const watch = useRef<Watch>(null);
  useEffect(() => {
    const started = createWatch((next) => {
      setWatched(next);
      // The page that was lost shows nothing, so it says nothing and fills no screen either.
      setReady(false);
      setDrawn(false);
      setFull(false);
      setSaid('');
    });
    watch.current = started;
    const unheard = onRehearsal(started.restart);
    return () => {
      unheard();
      started.stop();
    };
  }, []);

  useEffect(() => {
    if (typeof watched !== 'number') return;
    // The page starts with the library and what was kept in it, so it waits for all, and each new
    // page is given them as they are by then. A reading that fails, or never ends, loses the page as
    // any other failure does. The error is not passed on: its text could name a file.
    watch.current?.reading(watched);
    Promise.all([readPage(), controller.fromApp()]).then(
      ([text, fromApp]) => {
        // One that was given up meanwhile must not take the new page's place.
        if (!watch.current?.has(watched)) return;
        // A rehearsed start fails before there is a web view.
        if (failsAsRehearsed()) return watch.current.lost(watched);
        setLoaded({ page: watched, html: withData(text, fromApp) });
        watch.current.loading(watched);
      },
      () => {
        reportProblem({ code: 'read-failed', format: 'other' });
        watch.current?.lost(watched);
      },
    );
  }, [watched]);
  // None while the next page is read, and none once the player can't start.
  const shown = loaded?.page === watched ? loaded : null;

  // The music lives outside the screen. It only needs a way to the page.
  useEffect(() => controller.connect((script) => web.current?.injectJavaScript(script)), []);

  // The phone's tilt and battery are read for as long as there is a screen to show them.
  const sensors = useRef<Sensors>(null);
  useEffect(() => {
    const started = createSensors((script) => web.current?.injectJavaScript(script));
    sensors.current = started;
    return () => started.stop();
  }, []);

  // Android's Back is the player's while it is in front and its page runs. Until then, on another
  // screen and once the player can't start, it is the system's.
  const [back] = useState(() => createBack(send));
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        back.press();
        return true;
      });
      return () => {
        subscription.remove();
        back.stop();
      };
    }, [ready, back]),
  );

  function hear(page: number, { nativeEvent }: WebViewMessageEvent) {
    // What a page before this one still says is dropped.
    if (!watch.current?.has(page)) return;
    const message = readFromPage(nativeEvent.data);
    if (!message) {
      // Only the count is told: a bad message could hold a song's name.
      dropped.current += 1;
      tagPlayer({ dropped: dropped.current });
    } else {
      switch (message.type) {
        case 'ready':
          noteDrawing('page ready');
          setReady(true);
          watch.current.ready(page);
          // A page that was still loading, or a new one behind "Your music", has not heard it.
          if (stopped.current) stopDrawing();
          break;
        case 'failed':
          reportPageFailed(message.reason);
          if (message.reason === 'graphics') setDrawn(true);
          // Without 3D graphics the page shows the site's picture and works, so it stays.
          if (message.reason === 'script') watch.current.lost(page);
          break;
        case 'size':
          setFull(message.full);
          break;
        case 'said':
          setSaid(message.text);
          break;
        case 'yourMusic':
          openMusic();
          break;
        case 'firstDrawing':
          noteDrawing(`first drawing of the model ${message.done ? 'ends' : 'begins'}`);
          if (message.done) setDrawn(true);
          break;
        case 'drawingStopped':
          noteDrawing('page stopped');
          if (limit.current !== null) showMusic();
          break;
        case 'copy':
          copy(message.text);
      }
      controller.hear(message);
      sensors.current?.hear(message);
      back.hear(message);
    }
  }

  if (watched === 'failed') {
    return (
      <>
        <StatusBar style="auto" />
        {/* The player may have filled the screen. */}
        <Stack.Screen options={{ statusBarHidden: false }} />
        <PlayerFailed onTryAgain={() => watch.current?.restart()} onYourMusic={openMusic} />
      </>
    );
  }

  return (
    <SafeAreaView
      edges={full ? (buttons ? EDGES_BY_BUTTONS : NO_EDGES) : undefined}
      style={[styles.fill, { backgroundColor: colors.background }]}
      testID="player"
    >
      <StatusBar style="auto" />
      {/* By the screen's own option: the system asks the screen in front, so "Your music" has a
          status bar over a player that fills the screen. */}
      <Stack.Screen options={{ statusBarHidden: full }} />
      {/* A screen reader can't use the wheel. It gets native buttons in the page's place. */}
      <View
        style={[styles.model, covered && styles.covered]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="model"
      >
        {shown !== null && (
          <WebView
            // A web view whose process has ended can't be used again, so each page has its own.
            key={shown.page}
            ref={web}
            source={{ html: shown.html, baseUrl: BASE_URL }}
            originWhitelist={EVERY_ADDRESS}
            onShouldStartLoadWithRequest={mayLoad}
            onOpenWindow={openNoWindow}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            textZoom={100}
            onMessage={(event) => hear(shown.page, event)}
            // The process's end, as iOS and as Android tell it.
            onContentProcessDidTerminate={() => watch.current?.lost(shown.page)}
            onRenderProcessGone={() => watch.current?.lost(shown.page)}
            // A drag on the player turns it: the whole page must not rubber-band with it.
            bounces={false}
            overScrollMode="never"
            style={styles.web}
          />
        )}
      </View>
      {buttons && <Said text={said} />}
      {buttons && <Buttons send={send} />}
      {!full && (
        <Pressable
          accessibilityRole="button"
          onPress={openMusic}
          // A press that shows would have the web view drawn again (above).
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.surface },
            pressed && !drawsLightly() && styles.pressed,
          ]}
          testID="open-music"
        >
          <Text style={[styles.buttonText, { color: colors.text }]}>Your music</Text>
        </Pressable>
      )}
      {/* What the smoke flows wait for. It lies over the page and lets every touch through. In a
          preview build they also wait for the model, and so photograph it and not the site's picture. */}
      {ready && (drawn || !isPreview()) && (
        <View testID="player-ready" style={styles.marker} collapsable={false} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The model gets what the buttons leave, and they leave it this much at any text size.
  model: { flex: 1, minHeight: '30%' },
  covered: { opacity: 0 },
  // Until the page has drawn, the screen's color shows through it.
  web: { backgroundColor: 'transparent' },
  button: {
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
    marginVertical: 8,
    marginHorizontal: 16,
    paddingHorizontal: 24,
    paddingVertical: 8,
    borderRadius: 24,
  },
  pressed: { opacity: 0.6 },
  buttonText: { fontSize: 17, textAlign: 'center' },
  marker: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    pointerEvents: 'none',
  },
});
