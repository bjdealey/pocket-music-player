import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { productName } from '@pocket-music-player/shared';
import { useColorScheme } from 'react-native';
import { startReport } from '../factory/report';
import { library } from '../library/library';
import { drawsLightly } from '../page/boot';
import { initSentry } from '../sentry';

initSentry();
startReport();
// At each start, before a picker can be opened: see library/start.ts. It never rejects for a file:
// the library reports a start that fails.
void library.start();

// The player fills the room between the system bars. "Your music" has a way back of its own,
// which wraps at any text size, as a system header does not.
const ownHeader = { headerShown: false };

function Layout() {
  // Said for every screen: once one screen hides the status bar, Android draws it with white icons
  // over any screen that says none.
  const statusBarStyle = useColorScheme() === 'dark' ? 'light' : 'dark';
  // A transition draws the player's web view once for each of its frames, which GitHub's emulator
  // is too slow for (page/boot.ts).
  const musicOptions = drawsLightly() ? { ...ownHeader, animation: 'none' as const } : ownHeader;
  return (
    <Stack screenOptions={{ title: productName, statusBarStyle }}>
      <Stack.Screen name="index" options={ownHeader} />
      <Stack.Screen name="music" options={musicOptions} />
    </Stack>
  );
}

export default Sentry.wrap(Layout);
