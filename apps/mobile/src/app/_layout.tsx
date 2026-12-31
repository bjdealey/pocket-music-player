import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { productName } from '@pocket-music-player/shared';
import { startReport } from '../factory/report';
import { library } from '../library/library';
import { initSentry } from '../sentry';

initSentry();
startReport();
// At each start, before a picker can be opened: see library/start.ts.
void library.start();

const screenOptions = { title: productName };
// The player fills the room between the system bars. "Your music" has a way back of its own,
// which wraps at any text size, as a system header does not.
const ownHeader = { headerShown: false };

function Layout() {
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={ownHeader} />
      <Stack.Screen name="music" options={ownHeader} />
    </Stack>
  );
}

export default Sentry.wrap(Layout);
