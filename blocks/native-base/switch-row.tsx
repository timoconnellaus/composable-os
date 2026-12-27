// A setting that is on or off, with its words: the whole row is the press, and the switch beside
// them is drawn in the brand's colour when on. A screen reader hears a switch. Written by hand
// from the agreed gym mock-ups (.kim/mockups/gym/own-workouts, "Keep it to do again"; ADR 1770).
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export function SwitchRow({
  label,
  detail,
  on,
  onChange,
  disabled = false,
  divider = false,
}: {
  /** What it does when on: "Keep it to do again". */
  label: string;
  detail?: string | null;
  on: boolean;
  onChange: (on: boolean) => void;
  /** While the answer to the last press is on its way. */
  disabled?: boolean;
  /** A line above it, in a list of rows. */
  divider?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      aria-checked={on}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!on)}
      style={[styles.row, divider ? styles.divided : null]}
    >
      <View style={styles.words}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <View style={[styles.track, on ? styles.trackOn : null, disabled ? styles.off : null]}>
        <View style={[styles.thumb, on ? styles.thumbOn : null]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    gap: 12,
    minHeight: 56,
    paddingVertical: theme.space.sm,
    paddingHorizontal: theme.space.md,
  },
  divided: { borderTopWidth: 1, borderColor: theme.color.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 20,
    fontWeight: "600",
    color: theme.color.text,
  },
  detail: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: theme.color.muted,
  },
  track: {
    width: 48,
    height: 28,
    flexShrink: 0,
    padding: 2,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.color.muted,
    backgroundColor: theme.color.background,
    justifyContent: "center",
  },
  trackOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: theme.color.muted },
  off: { opacity: 0.5 },
  // Its place says it as well as its colour.
  thumbOn: { alignSelf: "flex-end", backgroundColor: theme.color.onPrimary },
});
