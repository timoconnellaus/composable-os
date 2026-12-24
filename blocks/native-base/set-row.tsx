import { Check } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface SetRowLookProps {
  state?: "todo" | "next" | "done";
  set: string;
  targetPress?: Omit<PressableProps, "style" | "children">;
  value: string;
  unit: string;
  hasEffort?: boolean;
  effort?: string;
  tickPress?: Omit<PressableProps, "style" | "children">;
}

function SetRowLook({
  state = "todo",
  set,
  targetPress,
  value,
  unit,
  hasEffort = false,
  effort,
  tickPress,
}: SetRowLookProps) {
  return (
    <View style={styles.root}>
      <Text style={[styles.set, state === "next" && styles.set2]}>{set}</Text>
      <Pressable style={[styles.target, state === "next" && styles.target2]} {...targetPress}>
        <Text style={[styles.value, state === "done" && styles.value2]}>{value}</Text>
        <Text style={styles.unit}>{unit}</Text>
      </Pressable>
      {hasEffort && <Text style={styles.effort}>{effort}</Text>}
      <View style={styles.spacer} />
      <Pressable
        style={[
          styles.tick,
          state !== "done" && styles.tick2,
          state === "todo" && styles.tick3,
          state === "next" && styles.tick4,
          state === "done" && styles.tick5,
        ]}
        {...tickPress}
      >
        {state === "done" && <Icon icon={Check} tone="text" />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "row", gap: 12, paddingVertical: 6, alignItems: "center" },
  set: {
    width: 20,
    flexShrink: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.muted,
  },
  set2: { color: theme.color.text },
  target: {
    flexDirection: "row",
    gap: theme.space.xs,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: "center",
    alignItems: "baseline",
    width: 104,
    flexShrink: 0,
    backgroundColor: theme.color.background,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 8,
  },
  target2: { borderColor: theme.color.text },
  value: {
    fontFamily: theme.font.family,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.muted,
  },
  value2: { color: theme.color.text },
  unit: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  effort: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  spacer: { flex: 1, minWidth: 0, height: 1 },
  tick: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    width: 44,
    flexShrink: 0,
    height: 44,
    backgroundColor: theme.color.background,
    borderRadius: 8,
  },
  tick2: { borderWidth: 2 },
  tick3: { borderColor: theme.color.border },
  tick4: { borderColor: theme.color.text },
  tick5: { backgroundColor: theme.color.primary },
});

/**
 * One set to log: its number, the target (a value and its unit: "8 s") and a box to tick when it
 * is done. The next set is drawn in the text's colour, the ones after it quietly. A press on the
 * target changes what was done (`onTarget`); a press on the box logs the set (`onTick`).
 */
export function SetRow({
  tickLabel,
  targetLabel,
  onTick,
  onTarget,
  ...look
}: Omit<SetRowLookProps, "tickPress" | "targetPress"> & {
  /** What the box says to a screen reader: "Set 1 done". */
  tickLabel: string;
  /** What a press on the target does, read after its value and unit: "Change set 1". */
  targetLabel?: string;
  onTick?: () => void;
  onTarget?: () => void;
}) {
  return (
    <SetRowLook
      {...look}
      targetPress={{
        accessibilityRole: "button",
        accessibilityLabel: targetLabel ? `${look.value} ${look.unit}, ${targetLabel}` : undefined,
        "aria-disabled": !onTarget,
        disabled: !onTarget,
        onPress: onTarget,
      }}
      tickPress={{
        accessibilityRole: "checkbox",
        accessibilityLabel: tickLabel,
        "aria-checked": look.state === "done",
        "aria-disabled": !onTick,
        disabled: !onTick,
        onPress: onTick,
      }}
    />
  );
}
