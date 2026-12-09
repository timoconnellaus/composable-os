import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { theme } from "./theme.ts";

/**
 * A button: primary by default, or quiet; busy while its action runs. `size="large"` (56 high,
 * the web's `size="lg"`) is for a screen's main action, pressed with a glove or a thumb at the
 * bottom of the screen.
 */
export function Button({
  label,
  onPress,
  quiet,
  busy,
  disabled,
  size,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  busy?: boolean;
  disabled?: boolean;
  size?: "large";
}) {
  const large = size === "large";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        styles.button,
        large ? styles.large : null,
        quiet ? styles.quiet : styles.primary,
        disabled ? styles.off : null,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={quiet ? theme.color.text : theme.color.onPrimary} />
      ) : (
        <Text
          style={[
            styles.label,
            large ? styles.largeLabel : null,
            quiet ? styles.quietLabel : styles.primaryLabel,
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderRadius: theme.radius,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.space.md,
  },
  large: { minHeight: 56 },
  primary: { backgroundColor: theme.color.primary },
  quiet: { backgroundColor: theme.color.surface },
  off: { opacity: 0.5 },
  label: { fontSize: theme.font.body, fontWeight: "600" },
  largeLabel: { fontSize: theme.font.body + 1 },
  primaryLabel: { color: theme.color.onPrimary, fontFamily: theme.font.family },
  quietLabel: { color: theme.color.text, fontFamily: theme.font.family },
});
