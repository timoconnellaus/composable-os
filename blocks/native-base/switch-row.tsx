import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./text.tsx";
import { theme } from "./theme.ts";

/**
 * A choice that is on or off and takes effect at the press: its words, an optional line under
 * them, and the switch. The whole row is the press, and a screen reader hears a switch.
 */
export function SwitchRow({
  label,
  line,
  on,
  onChange,
  divider = false,
}: {
  label: string;
  line?: string | null;
  on: boolean;
  onChange: (on: boolean) => void;
  /** A line over it, for every row of a list but the first. */
  divider?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={on}
      onPress={() => onChange(!on)}
      style={[styles.row, divider ? styles.divider : null]}
    >
      <View style={styles.words}>
        <Text size="body">{label}</Text>
        {line ? (
          <Text tone="muted" size="small">
            {line}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, on ? styles.trackOn : null]}>
        <View style={[styles.knob, on ? styles.knobOn : null]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: theme.space.sm,
  },
  divider: { borderTopWidth: 1, borderTopColor: theme.color.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  // Off is an outline and on is filled, so the two differ by more than their colour.
  track: {
    width: 50,
    height: 30,
    flexShrink: 0,
    justifyContent: "center",
    paddingHorizontal: 3,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: theme.color.muted,
  },
  trackOn: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: theme.color.muted },
  knobOn: { alignSelf: "flex-end", backgroundColor: theme.color.onPrimary },
});
