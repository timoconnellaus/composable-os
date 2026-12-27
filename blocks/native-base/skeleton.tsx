import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

/**
 * What a screen, or a part of one, shows while it loads: grey blocks in the shape of what is
 * coming, never waiting words (docs/ui-rules.md U54, ADR 2900). `cards` for a feed, each somebody's
 * face and name over a few lines; `rows` for a list. They hold still, and a screen reader hears
 * "Loading" and the label alone.
 */
export function Skeleton({
  label,
  shape = "rows",
  count = 3,
}: {
  /** What is coming: "posts". */
  label: string;
  shape?: "rows" | "cards";
  count?: number;
}) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Loading ${label}`}
      style={shape === "cards" ? styles.cards : styles.list}
    >
      {times(count).map((i) =>
        shape === "cards" ? (
          <View key={i} style={styles.card}>
            <View style={styles.top}>
              <View style={styles.face} />
              <View style={styles.words}>
                <View style={[styles.line, styles.short]} />
                <View style={[styles.line, styles.shorter]} />
              </View>
            </View>
            <View style={styles.line} />
            <View style={[styles.line, styles.long]} />
          </View>
        ) : (
          <View key={i} style={[styles.row, i > 0 ? styles.divided : null]}>
            <View style={[styles.line, styles.short]} />
            <View style={[styles.line, styles.long]} />
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: theme.space.md },
  card: {
    gap: 12,
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  face: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.color.border },
  words: { flex: 1, gap: 8 },
  list: { borderRadius: 12, backgroundColor: theme.color.surface },
  row: { gap: 8, padding: theme.space.md, minHeight: theme.target, justifyContent: "center" },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  line: { height: 12, borderRadius: 6, backgroundColor: theme.color.border },
  long: { width: "70%" },
  short: { width: "45%" },
  shorter: { width: "28%" },
});
