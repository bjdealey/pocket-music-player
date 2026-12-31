// When the player can't start, even the second time (spec/SPEC.md, R1.9 and "Key screens"). The
// music is the app's, and goes on.
import { type ComponentRef, useEffect, useRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './Button';
import { COLORS } from './colors';

type Props = {
  onTryAgain: () => void;
  onYourMusic: () => void;
};

export function PlayerFailed({ onTryAgain, onYourMusic }: Props) {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const text = [styles.text, { color: colors.text }];
  const title = useRef<ComponentRef<typeof Text>>(null);

  // This screen takes the player's place without a change of route, so a screen reader is sent to
  // its title.
  useEffect(() => {
    if (title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
  }, []);

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: colors.background }]}
      testID="player-failed"
    >
      {/* All of it scrolls: at the largest text size it is higher than the screen. */}
      <ScrollView contentContainerStyle={styles.content}>
        <Text
          ref={title}
          accessibilityRole="header"
          style={[styles.heading, { color: colors.text }]}
        >
          The player can’t start
        </Text>
        <Text style={text}>
          It was tried twice and didn’t start. Music that is playing goes on.
        </Text>
        <Button label="Try again" onPress={onTryAgain} testID="try-again" />
        <Button label="Your music" onPress={onYourMusic} testID="open-music" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 16, gap: 12 },
  heading: { fontSize: 28, fontWeight: 'bold' },
  text: { fontSize: 17 },
});
