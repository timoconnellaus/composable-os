// One number and what it counts, on a card: "2, sessions this week". Tiles sit side by side in a
// row (`NumberTiles`), each the same width. Written by hand from the agreed mock-up "Gym members'
// app in two themes" (ADR 1770).
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export function NumberTile({
  value,
  line,
  tone = "brand",
}: {
  /** The number as the screen writes it: "2", "43 min", "22 of 22". */
  value: string;
  /** What it counts: "sessions this week". */
  line: string;
  /** The number in the brand's colour, or the text's. */
  tone?: "brand" | "text";
}) {
  return (
    <View accessible accessibilityLabel={`${value} ${line}`} style={styles.tile}>
      <Text style={[styles.value, tone === "text" ? styles.plain : null]}>{value}</Text>
      <Text style={styles.line}>{line}</Text>
    </View>
  );
}

/** A row of tiles, each the same width. */
export function NumberTiles({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", alignSelf: "stretch", gap: theme.space.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    borderRadius: theme.radius * 1.5,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  value: {
    fontFamily: theme.font.family,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    color: theme.color.primaryText,
  },
  plain: { color: theme.color.text },
  line: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: theme.color.muted,
  },
});
