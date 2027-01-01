// The two switches of "Your music": "Show buttons" (spec R7.1) and "Feel clicks" (R2.3). Each row is
// one switch for a finger and for a screen reader, at least 48 high, and its name wraps at any text
// size. What they are set to is kept in player.json (page/saved.ts).
import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Switch, Text, useColorScheme } from 'react-native';
import { controller } from '../page/controller';
import { COLORS } from './colors';

type RowProps = {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  testID: string;
};

function Row({ label, on, onChange, testID }: RowProps) {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <Pressable
      accessible
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={testID}
    >
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {/* The system's switch shows the state. The row is what a screen reader reads. */}
      <Switch
        value={on}
        onValueChange={onChange}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

export function Switches() {
  const { switches } = controller;
  const { feel, buttons } = useSyncExternalStore(switches.subscribe, switches.get);

  // This screen can be there without the player, which else reads what was kept.
  useEffect(() => switches.load(), [switches]);

  return (
    <>
      <Row
        label="Show buttons"
        on={buttons}
        onChange={(on) => switches.set({ buttons: on })}
        testID="show-buttons"
      />
      <Row
        label="Feel clicks"
        on={feel}
        onChange={(on) => switches.set({ feel: on })}
        testID="feel-clicks"
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    minHeight: 48,
    paddingVertical: 8,
  },
  pressed: { opacity: 0.6 },
  label: { flexShrink: 1, fontSize: 17 },
});
