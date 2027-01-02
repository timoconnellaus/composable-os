import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/** A press lands on the tray's own padding too: 44 high for a segment drawn 40. */
const SLOP = { top: 2, bottom: 2 };

/** One view of a screen that Segments switches between: its key, and its words ("All parts 15"). */
export interface Segment<K extends string = string> {
  key: K;
  label: string;
}

/**
 * A switch between two to four views of one screen. The current one is raised and heavier. A
 * screen reader hears tabs, one of them selected. Four fit a small phone only with a word each.
 */
export function Segments<K extends string>({
  segments,
  current,
  onChange,
}: {
  segments: readonly Segment<K>[];
  current: K;
  onChange: (key: K) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.root}>
      {segments.map((segment) => {
        const chosen = segment.key === current;
        return (
          <Pressable
            key={segment.key}
            accessibilityRole="tab"
            aria-selected={chosen}
            hitSlop={SLOP}
            style={[styles.segment, chosen && styles.raised]}
            onPress={() => {
              if (!chosen) onChange(segment.key);
            }}
          >
            {/* The parts share one row, so their words grow only as far as the row lets them. */}
            <Text style={[styles.label, chosen && styles.chosen]} maxFontSizeMultiplier={1.3}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.xs,
    padding: theme.space.xs,
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderRadius: 8,
  },
  segment: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.sm,
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    borderRadius: 6,
  },
  raised: { backgroundColor: theme.color.background, boxShadow: theme.shadow.segment },
  label: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "500",
    color: theme.color.muted,
    textAlign: "center",
  },
  chosen: { fontWeight: "600", color: theme.color.text },
});
