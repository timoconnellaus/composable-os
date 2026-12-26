// The rest after a set, counting down along the foot of a session: a bar that empties as the rest
// runs, the time left, and its two presses (more time, skip). Written by hand from the agreed
// mock-up "Gym members' app in two themes" (ADR 1770).
import { Pressable, StyleSheet, Text, View } from "react-native";
import { alpha, theme } from "./theme.ts";

/** How much of a rest is left, 0 (over) to 1 (just begun), for a bar's fill. */
export function restShare(left: number, length: number): number {
  if (!(length > 0) || !Number.isFinite(left)) return 0;
  return Math.min(1, Math.max(0, left / length));
}

export interface RestBarAction {
  label: string;
  onPress: () => void;
}

export function RestBar({
  label,
  clock,
  share,
  actions,
}: {
  /** What is counting: "Rest". */
  label: string;
  /** The time left, as the screen writes it: "2:30". */
  clock: string;
  /** How much is left, 0 to 1 (`restShare`). */
  share: number;
  /** Its presses, in order: "+15 s", "Skip". */
  actions: RestBarAction[];
}) {
  return (
    <View style={styles.bar}>
      <View style={[styles.fill, { width: `${Math.round(restShare(share, 1) * 100)}%` }]} />
      <View
        accessible
        accessibilityRole="timer"
        accessibilityLabel={`${label} ${clock}`}
        style={styles.time}
      >
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.clock}>{clock}</Text>
      </View>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={(theme.target - CHIP) / 2}
          onPress={action.onPress}
          style={styles.chip}
        >
          <Text style={styles.chipLabel}>{action.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A chip's height; its press reaches the theme's target through its hit slop. */
const CHIP = 36;

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    paddingVertical: theme.space.sm,
    paddingLeft: theme.space.md,
    paddingRight: theme.space.sm,
    borderRadius: theme.radius * 1.5,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    overflow: "hidden",
  },
  fill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: alpha(theme.color.primary, 0.22),
  },
  time: { flex: 1, flexDirection: "row", alignItems: "center", gap: theme.space.sm },
  label: {
    fontFamily: theme.font.family,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    // On the filled part muted words are too faint to read.
    color: theme.color.text,
  },
  clock: {
    fontFamily: theme.font.family,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  chip: {
    height: CHIP,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.background,
    alignItems: "center",
    justifyContent: "center",
  },
  chipLabel: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    fontWeight: "700",
    color: theme.color.text,
  },
});
