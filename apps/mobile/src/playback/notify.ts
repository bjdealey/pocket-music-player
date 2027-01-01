// Android's permission to show notifications, which the music's controls are in (spec/SPEC.md, R4.2
// and CONSTRAINTS.md). It is the one permission the app asks for, and music plays without it.
import { requestNotificationPermissionsAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { reportProblem } from '../report';

/** There once the question has been put: Android would put it a second time to who refused it. */
const ASKED = 'asked-to-notify';

/** Asks, on Android, if it never has. Rejects if the question can't be put. */
export async function askToNotify(): Promise<void> {
  // iPhone shows the controls of what plays without asking.
  if (Platform.OS !== 'android') return;
  const asked = new File(Paths.document, ASKED);
  if (asked.exists) return;
  await requestNotificationPermissionsAsync();
  try {
    await asked.write('');
  } catch {
    reportProblem({ code: 'write-failed', format: 'other' });
  }
}
