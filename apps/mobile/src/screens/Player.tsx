// The app's first screen: the player's page in a web view (spec/interfaces.md, "The page"). The web
// view's limits are a security boundary: the page is all it shows, and every message is checked.
import { readFromPage } from '@pocket-music-player/shared';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { readPage } from '../page/boot';
import { controller } from '../page/controller';
import { reportProblem, tagPlayer } from '../report';

/** Gives the page an origin of its own. Nothing is loaded from it: .invalid names no host. */
const BASE_URL = 'https://player.invalid/';

// The library hands an address that its list doesn't pass to the system, which opens it. So the list
// passes all of them, and mayLoad decides. iOS asks it about the page's own address at the start.
const EVERY_ADDRESS = ['*'];
const mayLoad = ({ url }: { url: string }) => url === BASE_URL;

// With a handler of the app's own, the library opens no window that the page asks for.
const openNoWindow = () => {};

/** The background of the site's page (index.html), so that the screen around it is the same. */
const BACKGROUNDS = { light: '#e4e5e7', dark: '#121212' };

export function Player() {
  const [page, setPage] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const dropped = useRef(0);
  // Left at its default, the library's type parameter makes every prop of a web view with a ref wrong.
  const web = useRef<WebView<object>>(null);
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    // The error is not passed on: its text could name a file.
    readPage().then(setPage, () => reportProblem({ code: 'read-failed', format: 'other' }));
  }, []);

  // The music lives outside the screen. It only needs a way to the page.
  useEffect(() => controller.connect((script) => web.current?.injectJavaScript(script)), []);

  function hear({ nativeEvent }: WebViewMessageEvent) {
    const message = readFromPage(nativeEvent.data);
    if (!message) {
      // Only the count is told: a bad message could hold a song's name.
      dropped.current += 1;
      tagPlayer({ dropped: dropped.current });
    } else {
      if (message.type === 'ready') setReady(true);
      controller.hear(message);
    }
  }

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: BACKGROUNDS[scheme] }]} testID="player">
      <StatusBar style="auto" />
      {/* A screen reader can't use the wheel. It gets native buttons in the page's place. */}
      <View
        style={styles.fill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {page !== null && (
          <WebView
            ref={web}
            source={{ html: page, baseUrl: BASE_URL }}
            originWhitelist={EVERY_ADDRESS}
            onShouldStartLoadWithRequest={mayLoad}
            onOpenWindow={openNoWindow}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            textZoom={100}
            onMessage={hear}
            // A drag on the player turns it: the whole page must not rubber-band with it.
            bounces={false}
            overScrollMode="never"
            style={styles.web}
          />
        )}
      </View>
      {/* What the smoke flows wait for. It lies over the page and lets every touch through. */}
      {ready && <View testID="player-ready" style={styles.marker} collapsable={false} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Until the page has drawn, the screen's color shows through it.
  web: { backgroundColor: 'transparent' },
  marker: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    pointerEvents: 'none',
  },
});
