// A small trend: one line over a floor, its latest point marked (a member's progress, at a glance).
// Written by hand from the gym file's drawing (design/apps/gym.figcraft, "TrendLine"): a drawing has
// no layout for the generator to read.

import { useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { theme } from "./theme.ts";

/** The plot in the design: 96 high, the line from 12 down to 84, the floor at 95. */
const HEIGHT = 96;
const TOP = 12;
const SPAN = 72;
/** The latest point's dot is 12 across; the line stops at its middle. */
const DOT = 6;

/** Where each value sits in a plot `width` wide: the first at the left, the latest 8 from the right. */
export function trendGeometry(
  values: readonly number[],
  width: number,
): { x: number; y: number }[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const run = Math.max(0, width - 8);
  return values.map((v, i) => ({
    x: values.length > 1 ? (i / (values.length - 1)) * run : run,
    y: TOP + (max === min ? SPAN / 2 : (1 - (v - min) / (max - min)) * SPAN),
  }));
}

export interface TrendLineProps {
  /** The values, oldest first. */
  values: readonly number[];
  /** What the trend says, for a screen reader: "Bodyweight squat, up from 60 to 85 kg". */
  label: string;
}

export function TrendLine({ values, label }: TrendLineProps) {
  const [width, setWidth] = useState(0);
  const at = width ? trendGeometry(values, width) : [];
  const latest = at.at(-1);
  return (
    <View style={styles.root} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View
        style={styles.plot}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      >
        {width ? (
          <Svg width={width} height={HEIGHT}>
            <Line
              x1={0}
              y1={HEIGHT - 1}
              x2={width}
              y2={HEIGHT - 1}
              stroke={theme.color.border}
              strokeWidth={1}
            />
            <Polyline
              points={at.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={theme.color.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {latest ? (
              <Circle cx={latest.x} cy={latest.y} r={DOT} fill={theme.color.primary} />
            ) : null}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: "stretch",
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  plot: { alignSelf: "stretch", height: HEIGHT },
});
