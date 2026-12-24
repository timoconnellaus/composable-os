import { Minus, Plus } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

/** The number a press of minus (`-1`) or plus (`1`) leaves, kept between `min` and `max`. */
export function stepperNext(
  value: number,
  direction: -1 | 1,
  { min = 0, max, step = 1 }: { min?: number; max?: number | undefined; step?: number } = {},
): number {
  const next = value + direction * step;
  if (next < min) return min;
  if (max !== undefined && next > max) return max;
  return next;
}

/**
 * A number set by pressing minus and plus, for how many: parts used, parts sent, a count. The
 * presses are large enough for a gloved hand: 44 in a row (`size` left out), 64 with the number
 * drawn large and an optional caption under it (`size="large"`, on a sheet or a screen of its
 * own). Minus stops at `min` (0 unless given) and plus at `max` when there is one. A screen
 * reader hears the label and the number, and swipes up or down to change it.
 */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  caption,
  text,
  size,
}: {
  /** What is counted, read with the number: "PVC trap 50 mm". */
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** The number as it is drawn and read, when it has a unit: "67.5 kg". */
  text?: string;
  /** Under a large number: "2 in Van 1". */
  caption?: string | null;
  size?: "large";
}) {
  const large = size === "large";
  const limits = { min, max, step };
  const atLeast = value <= min;
  const atMost = max !== undefined && value >= max;
  const press = (direction: -1 | 1) => {
    const next = stepperNext(value, direction, limits);
    if (next !== value) onChange(next);
  };
  const shown = text ?? String(value);
  const words = caption ? `${shown}, ${caption}` : shown;
  return (
    <View style={[styles.stepper, large ? styles.largeStepper : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label}`}
        aria-disabled={atLeast}
        disabled={atLeast}
        onPress={() => press(-1)}
        style={[styles.press, large ? styles.largePress : null, atLeast ? styles.off : null]}
      >
        <Icon icon={Minus} size={large ? 28 : 24} tone={atLeast ? "muted" : "text"} />
      </Pressable>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        // The web's slider needs a number, and a phone takes a whole one: the words say it exactly.
        // No least and most: with both, Android's screen reader may read a percentage too.
        aria-valuenow={Math.round(value)}
        aria-valuetext={words}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "increment") press(1);
          if (event.nativeEvent.actionName === "decrement") press(-1);
        }}
        style={[styles.number, large ? styles.largeNumber : null]}
      >
        <Text style={[styles.value, large ? styles.largeValue : null]}>{shown}</Text>
        {large && caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label}`}
        aria-disabled={atMost}
        disabled={atMost}
        onPress={() => press(1)}
        style={[styles.press, large ? styles.largePress : null, atMost ? styles.off : null]}
      >
        <Icon icon={Plus} size={large ? 28 : 24} tone={atMost ? "muted" : "text"} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", alignItems: "center", gap: theme.space.xs },
  largeStepper: { justifyContent: "space-between", gap: theme.space.md },
  press: {
    width: 44,
    height: 44,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.background,
    alignItems: "center",
    justifyContent: "center",
  },
  largePress: { width: 64, height: 64, borderRadius: theme.radius * 1.5 },
  off: { opacity: 0.5 },
  number: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  largeNumber: { flex: 1 },
  value: {
    fontSize: theme.font.body + 4,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  largeValue: { fontSize: theme.font.title * 2 },
  caption: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
});
