import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/**
 * Something that is on or off, in a list: its name, an optional line under it, and a switch. The
 * whole row is the press, and a screen reader hears one switch, on or off. The screen holds which
 * it is: a press asks (`onChange`), and the switch moves when the screen says so.
 */
export function SwitchRow({
  label,
  detail,
  on,
  onChange,
  disabled = false,
  divider = false,
}: {
  label: string;
  detail?: string | null;
  on: boolean;
  onChange: (on: boolean) => void;
  /** While the answer to the last press is on its way. */
  disabled?: boolean;
  divider?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      aria-checked={on}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!on)}
      style={styles.root}
    >
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.label}>{label}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        <View style={[styles.track, on ? styles.trackOn : null, disabled ? styles.off : null]}>
          <View style={[styles.thumb, on ? styles.thumbOn : null]} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start" },
  divider: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: theme.space.md,
    paddingVertical: 10,
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 52,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    color: theme.color.text,
  },
  detail: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  track: {
    width: 52,
    height: 32,
    flexShrink: 0,
    justifyContent: "center",
    alignItems: "flex-start",
    padding: 2,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: theme.color.muted,
    backgroundColor: theme.color.background,
  },
  trackOn: {
    alignItems: "flex-end",
    borderColor: theme.color.primary,
    backgroundColor: theme.color.primary,
  },
  thumb: { width: 20, height: 20, margin: 2, borderRadius: 10, backgroundColor: theme.color.muted },
  thumbOn: { backgroundColor: theme.color.onPrimary },
  off: { opacity: 0.5 },
});
