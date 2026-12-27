// One class to pick by its time: when, what is said under it, and one press at the end. The page
// "Change to" lists the other times of a class with it, and a make-up the classes that take it.
import { ActivityIndicator, Pressable, StyleSheet, View, Text as Words } from "react-native";
import { theme } from "../native-base/theme.ts";

export function TimeRow({
  when,
  detail,
  action,
  said,
  busy,
  disabled,
  onPress,
}: {
  when: string;
  detail: string;
  /** The words of the press at the end; none for a row that cannot be pressed yet. */
  action?: string | undefined;
  /** What a screen reader hears: "Change to Fri 5 Feb, 6:00 am, 3 places left". */
  said: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      aria-busy={busy}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.words}>
        <Words style={styles.when}>{when}</Words>
        <Words style={styles.detail}>{detail}</Words>
      </View>
      {action ? (
        <View style={[styles.pill, disabled && !busy ? styles.off : null]}>
          {busy ? (
            <View aria-hidden>
              <ActivityIndicator color={theme.color.onPrimary} />
            </View>
          ) : (
            <Words style={styles.action}>{action}</Words>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingLeft: theme.space.md,
    paddingRight: 12,
    paddingVertical: 12,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  when: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  detail: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  pill: {
    minWidth: 84,
    minHeight: 40,
    paddingHorizontal: theme.space.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: theme.color.primary,
  },
  action: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.onPrimary,
  },
  off: { opacity: 0.5 },
});
