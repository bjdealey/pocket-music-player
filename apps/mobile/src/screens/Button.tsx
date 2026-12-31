// A button of the native screens: at least 48 high and wide, and its label wraps at any text size.
import { Pressable, StyleSheet, Text, useColorScheme } from 'react-native';
import { COLORS } from './colors';

type Props = {
  label: string;
  /** What a screen reader calls it, where the label alone says too little. */
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
};

export function Button({ label, disabled = false, ...rest }: Props) {
  const colors = COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.surface },
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 17 },
});
