// A day's start times under Morning, Afternoon and Evening, three across, one of them chosen.
// Written by hand to match the owner's drawing (.kim/mockups/gym/plans/member.html, "room"). A
// price goes under a time only where the room does not cost the same at them all, and the places
// left only where it is shared.
import { formatClock } from "@composable-os/client";
import type { RoomTime } from "@composable-os/pack-bookings/client";
import { placesLeft, shortPrice, timesByPart } from "@composable-os/pack-bookings/client";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../native-base/theme.ts";

const ACROSS = 3;

export function RoomTimes({
  times,
  zone,
  chosen,
  onChoose,
  prices,
  currency,
}: {
  times: readonly RoomTime[];
  zone: string | null;
  chosen: string | null;
  onChoose: (startsAt: string) => void;
  /** Whether each says what it costs. */
  prices: boolean;
  currency: string | null;
}) {
  return (
    <>
      {timesByPart(times, zone).map((group) => (
        <View key={group.part} style={styles.group}>
          <Text style={styles.heading} accessibilityRole="header">
            {group.label}
          </Text>
          <View
            style={styles.times}
            accessibilityRole="radiogroup"
            accessibilityLabel={group.label}
          >
            {group.times.map((time) => {
              const on = time.startsAt === chosen;
              const line = [
                prices && time.price !== null ? shortPrice(time.price, currency) : "",
                placesLeft(time),
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <Pressable
                  key={time.startsAt}
                  accessibilityRole="radio"
                  aria-checked={on}
                  onPress={() => onChoose(time.startsAt)}
                  style={[styles.time, on ? styles.on : null]}
                >
                  <Text style={[styles.clock, on ? styles.onLabel : null]}>
                    {formatClock(time.startsAt, zone)}
                  </Text>
                  {line ? (
                    <Text style={[styles.line, on ? styles.onLabel : null]}>{line}</Text>
                  ) : null}
                </Pressable>
              );
            })}
            {/* The last ones keep their width. */}
            {[1, 2].slice(0, (ACROSS - (group.times.length % ACROSS)) % ACROSS).map((n) => (
              <View key={n} style={styles.space} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.space.sm },
  heading: { fontFamily: theme.font.family, fontSize: 14, color: theme.color.muted },
  times: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  time: {
    flexGrow: 1,
    flexBasis: "30%",
    minHeight: theme.target,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  space: { flexGrow: 1, flexBasis: "30%" },
  on: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  clock: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    textAlign: "center",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  line: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    color: theme.color.muted,
    textAlign: "center",
  },
  onLabel: { color: theme.color.onPrimary },
});
