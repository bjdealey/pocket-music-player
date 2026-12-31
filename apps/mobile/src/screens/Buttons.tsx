// The app's buttons for all that the wheel and its buttons do (spec R7.1), below the player: for a
// screen reader, which can't use the wheel, and for anyone who has "Show buttons" on. Each is at
// least 48 high and wide, they wrap at any text size, and they scroll when there are more of them
// than there is room for. What they send, player/controls.js does in the page.
import type { Button, ToPage } from '@pocket-music-player/shared';
import { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  type GestureResponderEvent,
} from 'react-native';
import { COLORS } from './colors';

/** How long a finger rests before a button goes down, so that one that scrolls presses nothing. */
const PRESS_DELAY_MS = 100;

type Step = Extract<ToPage, { type: 'turn' | 'volume' }>;

/** One of the model's five buttons, which goes down and up, or a step of the wheel or the volume. */
type Key = { label: string } & ({ button: Button } | { step: Step });

const KEYS: readonly Key[] = [
  { label: 'Up', step: { type: 'turn', rows: -1 } },
  { label: 'Down', step: { type: 'turn', rows: 1 } },
  { label: 'Select', button: 'select' },
  { label: 'Menu', button: 'menu' },
  { label: 'Previous', button: 'previous' },
  { label: 'Play or pause', button: 'play' },
  { label: 'Next', button: 'next' },
  { label: 'Volume up', step: { type: 'volume', steps: 1 } },
  { label: 'Volume down', step: { type: 'volume', steps: -1 } },
];

/** A click with no finger on the screen, as TalkBack's double tap is, comes without touches. */
const isTouch = (event?: GestureResponderEvent) => Boolean(event?.nativeEvent?.changedTouches);

/** `send` has to stay the same function: what is held is let go when it changes. */
export function Buttons({ send }: { send: (message: ToPage) => void }) {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const held = useRef(new Set<Button>());

  function hold(button: Button, down: boolean) {
    // The page ignores a second down, so a button that is still held comes up first.
    if (down) release(button);
    if (down) held.current.add(button);
    else held.current.delete(button);
    send({ type: 'press', button, down });
  }

  /**
   * Lets a button go if it is still held. React Native tells of a release up to 130 ms late, and a
   * new touch of the button in that time drops it: a finger that then scrolls would leave it held.
   */
  function release(button: Button) {
    if (held.current.has(button)) hold(button, false);
  }

  /** Down and up at once, as a screen reader's double tap asks for. */
  function tap(button: Button) {
    hold(button, true);
    hold(button, false);
  }

  // A button that is taken away while it is down never hears the finger come up.
  useEffect(() => {
    const down = held.current;
    return () => {
      down.forEach((button) => send({ type: 'press', button, down: false }));
      down.clear();
    };
  }, [send]);

  const handlers = (key: Key) =>
    'step' in key
      ? { onPress: () => send(key.step) }
      : {
          onPressIn: () => hold(key.button, true),
          onPressOut: () => hold(key.button, false),
          onTouchStart: () => release(key.button),
          // A finger's release is told here too, after it went down and up.
          onPress: (event?: GestureResponderEvent) => {
            if (!isTouch(event)) tap(key.button);
          },
          // VoiceOver's double tap: with this, iOS makes no touch of it.
          onAccessibilityTap: () => tap(key.button),
        };

  return (
    <ScrollView
      style={styles.list}
      contentContainerStyle={styles.keys}
      alwaysBounceVertical={false}
      testID="buttons"
    >
      {KEYS.map((key) => (
        <Pressable
          key={key.label}
          {...handlers(key)}
          accessibilityRole="button"
          unstable_pressDelay={PRESS_DELAY_MS}
          style={({ pressed }) => [
            styles.key,
            { backgroundColor: colors.surface },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.label, { color: colors.text }]}>{key.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // As high as its buttons, and no higher than what is left.
  list: { flexGrow: 0, flexShrink: 1 },
  keys: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 64,
    maxWidth: '100%',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 17, textAlign: 'center' },
});
