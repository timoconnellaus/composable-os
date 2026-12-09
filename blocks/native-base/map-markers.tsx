import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { theme } from "./theme.ts";

// The marks a map of the day's run carries, written by hand: they are drawings (the generator
// does not draw), each in the map's colours (theme.map). A map draws each at its place; alone,
// each says nothing to a screen reader unless given a label, since the list under the map says it.

/** Where the van is: the van from above on its halo, 52 across. */
export function VanMarker({ label }: { label?: string }) {
  return (
    <View style={styles.van} {...said(label)}>
      <Svg width={52} height={52} viewBox="0 0 52 52">
        <Circle cx={26} cy={26} r={25} fill={theme.map.vanHalo} fillOpacity={0.3} />
        <Rect x={15.5} y={16.8} width={3} height={4} rx={1} fill={theme.map.routeCasing} />
        <Rect x={33.5} y={16.8} width={3} height={4} rx={1} fill={theme.map.routeCasing} />
        <Path
          d="M17.5 14.5C17.5 10.5 20 8.5 26 8.5C32 8.5 34.5 10.5 34.5 14.5L34.5 40C34.5 42 33 43.5 31 43.5L21 43.5C19 43.5 17.5 42 17.5 40Z"
          fill={theme.map.route}
          stroke={theme.map.routeCasing}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        <Path
          d="M20 16.5C20 14 22 13 26 13C30 13 32 14 32 16.5L31.4 20L20.6 20Z"
          fill={theme.map.routeCasing}
        />
        <Path
          d="M23 24.5L23 39.5M29 24.5L29 39.5M23 28L29 28M23 32L29 32M23 36L29 36"
          fill="none"
          stroke={theme.map.routeCasing}
          strokeWidth={1.15}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

const PIN = {
  done: { box: 24, disc: 20, stroke: 2 },
  next: { box: 34, disc: 30, stroke: 2.2 },
  later: { box: 26, disc: 23, stroke: 1.8 },
} as const;

/**
 * A stop on the map: ticked once done, the next one largest and in the route's colour, the ones
 * after it plain. `number` is the stop's place in the run, drawn until it is done.
 */
export function StopPin({
  state = "done",
  number = "",
  label,
}: {
  state?: "done" | "next" | "later";
  number?: string;
  label?: string;
}) {
  const { box, disc, stroke } = PIN[state];
  const fill =
    state === "done" ? theme.map.pinDone : state === "next" ? theme.map.route : theme.map.pin;
  const line =
    state === "done" ? theme.map.land : state === "next" ? theme.map.routeCasing : theme.map.pinInk;
  const centre = box / 2;
  const inset = (box - disc) / 2;
  return (
    <View style={[styles.pin, { width: box, height: box }]} {...said(label)}>
      <Svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} style={styles.under}>
        <Circle
          cx={centre}
          cy={centre}
          r={disc / 2}
          fill={fill}
          stroke={line}
          strokeWidth={stroke}
        />
        {state === "done" ? (
          <Path
            d="M8 12.2L10.8 15L16.2 9.2"
            fill="none"
            stroke={theme.map.pinDoneInk}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </Svg>
      {state === "done" ? null : (
        <View style={[styles.numberBox, { left: inset, top: inset, width: disc, height: disc }]}>
          <Text style={state === "next" ? styles.numberNext : styles.numberLater}>{number}</Text>
        </View>
      )}
    </View>
  );
}

/** Where the run starts and ends: the depot, a warehouse on a plate, 26 across. */
export function DepotMarker({ label }: { label?: string }) {
  return (
    <View style={styles.depot} {...said(label)}>
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Rect
          x={2}
          y={2}
          width={22}
          height={22}
          rx={6}
          fill={theme.map.pinInk}
          stroke={theme.map.land}
          strokeWidth={2}
        />
        <Path
          d="M7.5 18L7.5 11.5L13 8L18.5 11.5L18.5 18L15 18L15 14L11 14L11 18Z"
          fill={theme.map.land}
        />
      </Svg>
    </View>
  );
}

/** A mark's accessibility: an image with its label, or hidden when the list beside it says it. */
function said(label: string | undefined) {
  return label
    ? ({ accessible: true, accessibilityRole: "image", accessibilityLabel: label } as const)
    : ({
        accessibilityElementsHidden: true,
        importantForAccessibility: "no-hide-descendants",
      } as const);
}

const styles = StyleSheet.create({
  van: { width: 52, height: 52 },
  depot: { width: 26, height: 26 },
  pin: {},
  under: { position: "absolute", left: 0, top: 0 },
  numberBox: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
  },
  numberNext: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "700",
    color: theme.map.routeCasing,
    textAlign: "center",
  },
  numberLater: {
    fontFamily: theme.font.family,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "600",
    color: theme.map.pinInk,
    textAlign: "center",
  },
});
