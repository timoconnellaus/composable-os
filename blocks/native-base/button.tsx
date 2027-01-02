import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useFormSubmit } from "./field.tsx";
import { theme } from "./theme.ts";

/**
 * A button: primary by default, quiet, or destructive (what removes or cannot be undone); busy
 * while its action runs, when a screen reader still hears its words (the spinner has none). `size="large"` (56 high,
 * the web's `size="lg"`) is for a screen's main action, pressed with a glove or a thumb at the
 * bottom of the screen. `submit` makes it its Form's button (field.tsx): pressing it checks the
 * form's fields and runs the Form's `onSubmit` when nothing is missing, so it is never disabled
 * for a missing field.
 */
export function Button({
  label,
  onPress,
  quiet,
  destructive,
  busy,
  disabled,
  size,
  submit,
}: {
  label: string;
  /** What pressing it does; a Form's `submit` button may leave it out. */
  onPress?: () => void;
  submit?: boolean;
  quiet?: boolean;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
  size?: "large";
}) {
  const large = size === "large";
  const form = useFormSubmit();
  const press = submit && form ? form : onPress;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={Boolean(disabled || busy)}
      aria-busy={Boolean(busy)}
      disabled={disabled || busy}
      onPress={press}
      style={[
        styles.button,
        large ? styles.large : null,
        destructive ? styles.destructive : quiet ? styles.quiet : styles.primary,
        disabled ? styles.off : null,
      ]}
    >
      {busy ? (
        // The button says it is busy: its spinner would be read as a progress bar with no name.
        <View aria-hidden>
          <ActivityIndicator
            color={
              destructive
                ? theme.color.dangerText
                : quiet
                  ? theme.color.text
                  : theme.color.onPrimary
            }
          />
        </View>
      ) : (
        <Text
          style={[
            styles.label,
            large ? styles.largeLabel : null,
            destructive ? styles.destructiveLabel : quiet ? styles.quietLabel : styles.primaryLabel,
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
    borderRadius: theme.buttonRadius,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.space.md,
  },
  large: { minHeight: 56 },
  primary: { backgroundColor: theme.color.primary },
  quiet: {
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.buttonBorder,
  },
  destructive: {
    backgroundColor: theme.color.dangerSurface,
    borderWidth: 1,
    borderColor: theme.color.danger,
  },
  off: { opacity: 0.5 },
  label: { fontSize: theme.font.body, fontWeight: "600", textAlign: "center" },
  largeLabel: { fontSize: theme.font.body + 1 },
  primaryLabel: { color: theme.color.onPrimary, fontFamily: theme.font.family },
  quietLabel: { color: theme.color.text, fontFamily: theme.font.family },
  destructiveLabel: { color: theme.color.dangerText, fontFamily: theme.font.family },
});
