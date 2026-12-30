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

function Layout() {
  return <Stack screenOptions={screenOptions} />;
}

export default Sentry.wrap(Layout);
