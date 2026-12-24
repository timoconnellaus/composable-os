import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

interface SegmentsLookProps {
  count?: "2" | "3";
  current?: "1" | "2" | "3";
  segment1Press?: Omit<PressableProps, "style" | "children">;
  label1: string;
  segment2Press?: Omit<PressableProps, "style" | "children">;
  label2: string;
  segment3Press?: Omit<PressableProps, "style" | "children">;
  label3?: string;
}

function SegmentsLook({
  count = "2",
  current = "1",
  segment1Press,
  label1,
  segment2Press,
  label2,
  segment3Press,
  label3,
}: SegmentsLookProps) {
  return (
    <View accessibilityRole="tablist" style={styles.root}>
      <Pressable
        hitSlop={SLOP}
        style={[styles.segment1, current === "1" && styles.segment12]}
        {...segment1Press}
      >
        <Text style={[styles.label1, current !== "1" && styles.label12]}>{label1}</Text>
      </Pressable>
      <Pressable
        hitSlop={SLOP}
        style={[styles.segment2, current === "2" && styles.segment22]}
        {...segment2Press}
      >
        <Text style={[styles.label2, current === "2" && styles.label22]}>{label2}</Text>
      </Pressable>
      {count === "3" && (
        <Pressable
          hitSlop={SLOP}
          style={[styles.segment3, current === "3" && styles.segment32]}
          {...segment3Press}
        >
          <Text style={[styles.label3, current === "3" && styles.label32]}>{label3}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** A press lands on the tray's own padding too: 44 high for a segment drawn 40. */
const SLOP = { top: 2, bottom: 2 };

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.xs,
    padding: theme.space.xs,
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderRadius: 8,
  },
  segment1: {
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
  segment12: { backgroundColor: theme.color.background, boxShadow: theme.shadow.segment },
  label1: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "600",
    color: theme.color.text,
    textAlign: "center",
  },
  label12: { fontWeight: "500", color: theme.color.muted },
  segment2: {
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
  segment22: { backgroundColor: theme.color.background, boxShadow: theme.shadow.segment },
  label2: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "500",
    color: theme.color.muted,
    textAlign: "center",
  },
  label22: { fontWeight: "600", color: theme.color.text },
  segment3: {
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
  segment32: { backgroundColor: theme.color.background, boxShadow: theme.shadow.segment },
  label3: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "500",
    color: theme.color.muted,
    textAlign: "center",
  },
  label32: { fontWeight: "600", color: theme.color.text },
});

/** One view of a screen that Segments switches between: its key, and its words ("All parts 15"). */
export interface Segment<K extends string = string> {
  key: K;
  label: string;
}

/**
 * A switch between two or three views of one screen. The current one is raised and heavier. A
 * screen reader hears tabs, one of them selected.
 */
export function Segments<K extends string>({
  segments,
  current,
  onChange,
}: {
  segments: readonly [Segment<K>, Segment<K>] | readonly [Segment<K>, Segment<K>, Segment<K>];
  current: K;
  onChange: (key: K) => void;
}) {
  const [first, second, third] = segments;
  const press = (segment: Segment<K>) => ({
    accessibilityRole: "tab" as const,
    "aria-selected": segment.key === current,
    onPress: () => {
      if (segment.key !== current) onChange(segment.key);
    },
  });
  return (
    <SegmentsLook
      count={third ? "3" : "2"}
      current={third?.key === current ? "3" : second.key === current ? "2" : "1"}
      label1={first.label}
      label2={second.label}
      label3={third?.label ?? ""}
      segment1Press={press(first)}
      segment2Press={press(second)}
      {...(third ? { segment3Press: press(third) } : {})}
    />
  );
}
