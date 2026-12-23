// A clock for a timed set: a ring that fills as the time runs, the seconds large in its middle
// and a line under them. Written by hand from the agreed mock-up "Gym members' app in two
// themes" (ADR 1770): a drawing, as the trend line is.
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { theme } from "./theme.ts";

const SIZE = 260;
const STROKE = 12;

/** The ring's radius and length, and how far its line is held back to show `share` (0 to 1). */
export function dialGeometry(
  share: number,
  size = SIZE,
  stroke = STROKE,
): { radius: number; length: number; offset: number } {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const shown = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
  return { radius, length, offset: length * (1 - shown) };
}

export function TimerDial({
  value,
  line,
  share,
  label,
}: {
  /** What the clock shows: "7". */
  value: string;
  /** Under it: "of 10 s". */
  line?: string;
  /** How far round the ring is filled, 0 to 1. */
  share: number;
  /** What a screen reader hears: "Hold, 7 of 10 seconds". */
  label: string;
}) {
  const { radius, length, offset } = dialGeometry(share);
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label} style={styles.dial}>
      <Svg width={SIZE} height={SIZE} style={styles.ring}>
        {/* The ring starts at the top and runs clockwise. */}
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke={theme.color.surface}
          strokeWidth={STROKE}
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke={theme.color.primary}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
      </Svg>
      <Text style={styles.value}>{value}</Text>
      {line ? <Text style={styles.line}>{line}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dial: { width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", left: 0, top: 0 },
  value: {
    fontFamily: theme.font.family,
    fontSize: 64,
    lineHeight: 68,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  line: { fontFamily: theme.font.family, fontSize: theme.font.small, color: theme.color.muted },
});
