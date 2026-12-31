// What the player's screen says (spec R7.1), above the app's buttons, for a listener who can't see it.
// A text is shown and read out once it has stood for a moment, so that a quick turn of the wheel reads
// the last row and not each one. Android reads a live region by itself, iOS is asked to. The text has
// song names: it is only shown and read, never logged or reported.
import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
} from 'react-native';
import { COLORS } from './colors';

/** How long a text has to stand before it is read: longer than between two rows of a turn. */
const PAUSE_MS = 300;

export function Said({ text }: { text: string }) {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const navigation = useNavigation();
  // Empty at first: Android's live region reads what changes in it, not what it comes with.
  const [standing, setStanding] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setStanding(text), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    // Behind "Your music" the player is not read out, as Android's live region isn't.
    if (standing && Platform.OS === 'ios' && navigation.isFocused()) {
      AccessibilityInfo.announceForAccessibility(standing);
    }
  }, [standing, navigation]);

  return (
    <ScrollView style={styles.scroll} alwaysBounceVertical={false} testID="said-scroll">
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.text, { color: colors.text }]}
        testID="said"
      >
        {standing}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // As high as its text. A long one at a large size scrolls, and leaves the buttons their room.
  scroll: { flexGrow: 0, flexShrink: 1, maxHeight: '25%' },
  text: { fontSize: 17, textAlign: 'center', paddingHorizontal: 16, paddingTop: 8 },
});
