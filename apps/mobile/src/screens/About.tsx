// What "Your music" says about the app: what is kept and sent (spec R6.3), and when a TestFlight
// build ends (spec, Assumptions).
import Constants from 'expo-constants';
import { Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { COLORS } from './colors';

const DAY = 24 * 60 * 60 * 1000;

function useSubtle() {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return [styles.text, { color: colors.subtle }];
}

export function About() {
  const subtle = useSubtle();
  return (
    <View style={styles.about}>
      <Text style={subtle}>Your music and settings stay on this phone. There is no account.</Text>
      <Text style={subtle}>
        If something goes wrong, the app sends a crash report to Sentry. It says what failed and
        where in the app, with the phone’s model and system and the app’s version. It may also say
        which player was shown and roughly how many songs there are. It has no names of songs or
        files.
      </Text>
      <Text style={subtle}>Alarms ring only while the app is open.</Text>
    </View>
  );
}

/** From day 75 of a build on iPhone: TestFlight stops it after 90 days. */
export function BuildEnds() {
  const subtle = useSubtle();
  // When the build was made (app.config.ts).
  const built = Date.parse(String(Constants.expoConfig?.extra?.builtAt));
  // Also no line for a build without that time, whose age is not a number.
  if (Platform.OS !== 'ios' || !(Date.now() - built >= 75 * DAY)) return null;
  const end = new Date(built + 90 * DAY).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return <Text style={subtle}>This TestFlight build stops after 90 days, on {end}.</Text>;
}

const styles = StyleSheet.create({
  about: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 16, gap: 8 },
  text: { fontSize: 17 },
});
