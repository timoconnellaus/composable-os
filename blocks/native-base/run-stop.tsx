import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { theme } from "./theme.ts";

export interface DriveLegProps {
  drive: string;
}

export function DriveLeg({ drive }: DriveLegProps) {
  return (
    <View style={driveLegStyles.root}>
      <View style={driveLegStyles.rail}>
        <View style={driveLegStyles.line} />
      </View>
      <Text style={driveLegStyles.drive}>{drive}</Text>
    </View>
  );
}

const driveLegStyles = StyleSheet.create({
  root: { flexDirection: "row", gap: 12, alignItems: "center" },
  rail: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    width: 28,
    flexShrink: 0,
    height: 22,
  },
  line: {
    width: 2,
    flexShrink: 0,
    height: 22,
    backgroundColor: theme.color.border,
    borderRadius: 1,
  },
  drive: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});

/**
 * A stop of the day's run, in the list under the map: its badge (a tick once done, else its number,
 * as its pin on the map shows it), the place, the time, what the job is and where it is up to. The
 * next stop is drawn strongest and the done ones quietly.
 */
export function RunStop({
  state = "done",
  number = "",
  place,
  time,
  detail,
  status,
  onPress,
}: {
  state?: "done" | "next" | "later";
  /** The stop's place in the run, drawn until it is done. */
  number?: string;
  place: string;
  time: string;
  detail: string;
  status: string;
  /** Opens the stop. */
  onPress?: () => void;
}) {
  const done = state === "done";
  const next = state === "next";
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={!onPress}
      disabled={!onPress}
      onPress={onPress}
      style={runStopStyles.root}
    >
      <View
        style={[
          runStopStyles.badge,
          done && runStopStyles.badgeDone,
          next && runStopStyles.badgeNext,
        ]}
      >
        {done ? (
          <Svg width={10} height={7.6} viewBox="-0.9 -0.9 10 7.6">
            <Path
              d="M0 3L2.8 5.8L8.2 0"
              fill="none"
              stroke={theme.map.pinDoneInk}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : (
          <Text style={[runStopStyles.number, next && runStopStyles.numberNext]}>{number}</Text>
        )}
      </View>
      <View style={runStopStyles.main}>
        <View style={runStopStyles.top}>
          <Text style={[runStopStyles.place, done && runStopStyles.quiet]}>{place}</Text>
          <Text
            style={[runStopStyles.time, done && runStopStyles.quiet, next && runStopStyles.strong]}
          >
            {time}
          </Text>
        </View>
        <Text style={runStopStyles.line}>{detail}</Text>
        <Text style={[runStopStyles.line, next && runStopStyles.current]}>{status}</Text>
      </View>
    </Pressable>
  );
}

const runStopStyles = StyleSheet.create({
  root: { flexDirection: "row", gap: 12, paddingVertical: 10, alignItems: "flex-start" },
  badge: {
    width: 28,
    height: 28,
    flexShrink: 0,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.color.background,
    borderWidth: 1.5,
    borderColor: theme.color.text,
  },
  badgeDone: { backgroundColor: theme.map.pinDone, borderWidth: 0 },
  badgeNext: {
    backgroundColor: theme.map.route,
    borderWidth: 2,
    borderColor: theme.map.routeCasing,
  },
  number: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.text,
    textAlign: "center",
  },
  numberNext: { fontWeight: "700", color: theme.map.routeCasing },
  main: { flex: 1, minWidth: 0, gap: 3 },
  top: { flexDirection: "row", gap: theme.space.xs, alignItems: "center" },
  place: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.text,
  },
  time: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    color: theme.color.text,
    textAlign: "right",
  },
  line: { fontFamily: theme.font.family, fontSize: 14, lineHeight: 17, color: theme.color.muted },
  quiet: { color: theme.color.muted },
  strong: { fontWeight: "600" },
  current: { color: theme.color.text },
});
